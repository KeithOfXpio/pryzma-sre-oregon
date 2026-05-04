// Pryzma SRE Oregon - PostgreSQL Database Connection
// All query objects for ROADS-specific tables

import { Pool, QueryResult } from 'pg';

// ============================================
// Connection Pool
// ============================================

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
  max: 10,
});

export { pool };

export async function query(text: string, params?: unknown[]): Promise<QueryResult> {
  return pool.query(text, params);
}

// ============================================
// Provider Queries
// ============================================

export const providerQueries = {
  async getAll() {
    const result = await query('SELECT * FROM providers WHERE active = true ORDER BY agency_name');
    return result.rows;
  },

  async getById(id: number) {
    const result = await query('SELECT * FROM providers WHERE id = $1', [id]);
    return result.rows[0] || null;
  },

  async getByFacilityId(facilityId: string) {
    const result = await query('SELECT * FROM providers WHERE facility_id = $1', [facilityId]);
    return result.rows[0] || null;
  },

  async getByRoadsId(roadsId: string) {
    const result = await query('SELECT * FROM providers WHERE roads_id = $1', [roadsId]);
    return result.rows[0] || null;
  },

  async updateCertificationStatus(id: number, status: string) {
    const result = await query(
      'UPDATE providers SET certification_status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [status, id]
    );
    return result.rows[0];
  },

  async getByEhrSystem(ehrSystem: string) {
    const result = await query(
      'SELECT * FROM providers WHERE ehr_system = $1 AND active = true ORDER BY agency_name',
      [ehrSystem]
    );
    return result.rows;
  },

  async updateConfigJson(id: number, patch: Record<string, unknown>) {
    const result = await query(
      `UPDATE providers SET config_json = COALESCE(config_json, '{}'::jsonb) || $2::jsonb, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id, JSON.stringify(patch)]
    );
    return result.rows[0];
  },

  /**
   * Atomically acquire a sync lock for a provider. Returns true if acquired,
   * false if another sync is already in progress (and not stale).
   *
   * Stale locks (older than staleMinutes) are force-acquired — handles the
   * crash-during-sync case where the previous run never released. 30 minutes
   * is well past the 99th-percentile sync duration; tune if real syncs
   * legitimately exceed it.
   */
  async acquireSyncLock(id: number, staleMinutes = 30): Promise<boolean> {
    const result = await query(
      `UPDATE providers
         SET config_json = jsonb_set(
               jsonb_set(COALESCE(config_json, '{}'::jsonb), '{amd_sync_in_progress}', 'true'::jsonb),
               '{amd_sync_started_at}', to_jsonb(NOW()::text)
             ),
             updated_at = NOW()
       WHERE id = $1
         AND (
           COALESCE(config_json->>'amd_sync_in_progress', 'false') = 'false'
           OR (config_json->>'amd_sync_started_at')::timestamptz < NOW() - ($2 || ' minutes')::interval
         )
       RETURNING id`,
      [id, String(staleMinutes)]
    );
    return (result.rowCount || 0) > 0;
  },

  async releaseSyncLock(id: number) {
    await query(
      `UPDATE providers
         SET config_json = jsonb_set(
               jsonb_set(COALESCE(config_json, '{}'::jsonb), '{amd_sync_in_progress}', 'false'::jsonb),
               '{amd_sync_completed_at}', to_jsonb(NOW()::text)
             ),
             updated_at = NOW()
       WHERE id = $1`,
      [id]
    );
  },
};

// ============================================
// EHR API Key Queries
// ============================================

export const ehrApiKeyQueries = {
  async getByApiKey(apiKey: string) {
    const result = await query(
      'SELECT * FROM ehr_api_keys WHERE api_key = $1 AND enabled = true',
      [apiKey]
    );
    return result.rows[0] || null;
  },

  async updateLastUsed(id: number) {
    return query('UPDATE ehr_api_keys SET last_used_at = NOW() WHERE id = $1', [id]);
  },
};

// ============================================
// Client Profile Queries
// ============================================

export const clientProfileQueries = {
  async getAll(providerId?: number, limit = 100) {
    if (providerId) {
      const result = await query(
        'SELECT * FROM client_profiles WHERE provider_id = $1 ORDER BY updated_at DESC LIMIT $2',
        [providerId, limit]
      );
      return result.rows;
    }
    const result = await query(
      'SELECT * FROM client_profiles ORDER BY updated_at DESC LIMIT $1',
      [limit]
    );
    return result.rows;
  },

  async getByClientId(facilityId: string, clientId: string) {
    const result = await query(
      'SELECT * FROM client_profiles WHERE facility_id = $1 AND client_id = $2',
      [facilityId, clientId]
    );
    return result.rows[0] || null;
  },

  async getById(id: number) {
    const result = await query('SELECT * FROM client_profiles WHERE id = $1', [id]);
    return result.rows[0] || null;
  },

  /**
   * Per EDI Spec v1.52 p.17: "An error-free status transaction must be received
   * before ROADS can accept an NMS record for an individual." Returns true if
   * the client has had at least one accepted STATUS file processed by OHA.
   *
   * Use this as a precondition gate when the NMS pipeline / extract endpoint
   * is built — submitting NMS for an ineligible client will get the whole
   * batch rejected by OHA.
   */
  async isNmsEligible(clientProfileId: number): Promise<boolean> {
    const result = await query(
      `SELECT nms_eligible_at FROM client_profiles WHERE id = $1`,
      [clientProfileId]
    );
    return result.rows[0]?.nms_eligible_at != null;
  },

  /** Clients in this facility currently blocked from NMS — for ops dashboards. */
  async getNmsBlockedByFacility(facilityId: string) {
    const result = await query(
      `SELECT id, client_id, last_name, first_name, submission_status
       FROM client_profiles
       WHERE facility_id = $1 AND nms_eligible_at IS NULL
       ORDER BY updated_at DESC`,
      [facilityId]
    );
    return result.rows;
  },

  async upsert(data: Record<string, unknown>) {
    const result = await query(`
      INSERT INTO client_profiles (
        provider_id, facility_id, roads_id, client_id, client_medicaid_id,
        last_name, first_name, middle_name, last_name_at_birth, suffix, aliases,
        date_of_birth, ssn, county_of_residence, county_of_responsibility,
        zip_code_of_residence, gender_identity, gender_identity_specified,
        marital_status, primary_race_ethnicity, open_race_ethnicity,
        race_ethnicity_identity, other_specified_race_ethnicity, veteran,
        client_tx_status, competitive_employment, living_arrangement,
        date_changed_living_arrangement, assessment_screening_date,
        screening_time, treatment_type
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
        $12, $13, $14, $15, $16, $17, $18, $19, $20, $21,
        $22, $23, $24, $25, $26, $27, $28, $29, $30, $31
      )
      ON CONFLICT (facility_id, client_id) DO UPDATE SET
        last_name = EXCLUDED.last_name,
        first_name = EXCLUDED.first_name,
        middle_name = EXCLUDED.middle_name,
        date_of_birth = EXCLUDED.date_of_birth,
        ssn = EXCLUDED.ssn,
        client_medicaid_id = EXCLUDED.client_medicaid_id,
        county_of_residence = EXCLUDED.county_of_residence,
        county_of_responsibility = EXCLUDED.county_of_responsibility,
        zip_code_of_residence = EXCLUDED.zip_code_of_residence,
        gender_identity = EXCLUDED.gender_identity,
        gender_identity_specified = EXCLUDED.gender_identity_specified,
        marital_status = EXCLUDED.marital_status,
        primary_race_ethnicity = EXCLUDED.primary_race_ethnicity,
        open_race_ethnicity = EXCLUDED.open_race_ethnicity,
        race_ethnicity_identity = EXCLUDED.race_ethnicity_identity,
        other_specified_race_ethnicity = EXCLUDED.other_specified_race_ethnicity,
        veteran = EXCLUDED.veteran,
        client_tx_status = EXCLUDED.client_tx_status,
        competitive_employment = EXCLUDED.competitive_employment,
        living_arrangement = EXCLUDED.living_arrangement,
        date_changed_living_arrangement = EXCLUDED.date_changed_living_arrangement,
        assessment_screening_date = EXCLUDED.assessment_screening_date,
        screening_time = EXCLUDED.screening_time,
        treatment_type = EXCLUDED.treatment_type,
        updated_at = NOW()
      RETURNING *
    `, [
      data.provider_id, data.facility_id, data.roads_id, data.client_id,
      data.client_medicaid_id, data.last_name, data.first_name, data.middle_name,
      data.last_name_at_birth, data.suffix, JSON.stringify(data.aliases || []),
      data.date_of_birth, data.ssn, data.county_of_residence,
      data.county_of_responsibility, data.zip_code_of_residence,
      data.gender_identity, data.gender_identity_specified, data.marital_status,
      data.primary_race_ethnicity, data.open_race_ethnicity,
      data.race_ethnicity_identity, data.other_specified_race_ethnicity,
      data.veteran, data.client_tx_status, data.competitive_employment,
      data.living_arrangement, data.date_changed_living_arrangement,
      data.assessment_screening_date, data.screening_time, data.treatment_type,
    ]);
    return result.rows[0];
  },
};

// ============================================
// Client Submission Status Queries
// ============================================

export const submissionQueries = {
  async getByStatus(statuses: string[], providerId?: number) {
    if (providerId) {
      const result = await query(
        `SELECT * FROM client_profiles
         WHERE submission_status = ANY($1::text[]) AND provider_id = $2
         ORDER BY updated_at DESC`,
        [statuses, providerId]
      );
      return result.rows;
    }
    const result = await query(
      'SELECT * FROM client_profiles WHERE submission_status = ANY($1::text[]) ORDER BY updated_at DESC',
      [statuses]
    );
    return result.rows;
  },

  async getStatusCounts(providerId?: number) {
    const sql = providerId
      ? 'SELECT submission_status, COUNT(*) as count FROM client_profiles WHERE provider_id = $1 GROUP BY submission_status'
      : 'SELECT submission_status, COUNT(*) as count FROM client_profiles GROUP BY submission_status';
    const result = await query(sql, providerId ? [providerId] : []);
    return result.rows;
  },

  async updateStatus(clientProfileId: number, status: string, extras?: Record<string, unknown>) {
    const sets = ['submission_status = $1', 'updated_at = NOW()'];
    const params: unknown[] = [status];
    let idx = 2;

    if (extras) {
      for (const [key, value] of Object.entries(extras)) {
        sets.push(`${key} = $${idx}`);
        params.push(value);
        idx++;
      }
    }

    params.push(clientProfileId);
    const result = await query(
      `UPDATE client_profiles SET ${sets.join(', ')} WHERE id = $${idx} RETURNING *`,
      params
    );
    return result.rows[0];
  },
};

// ============================================
// NextGen Feedback Queries
// ============================================

export const feedbackQueries = {
  async getPending(limit = 100) {
    const result = await query(
      "SELECT * FROM nextgen_feedback WHERE status = 'pending' ORDER BY created_at LIMIT $1",
      [limit]
    );
    return result.rows;
  },

  async markSent(ids: number[]) {
    const result = await query(
      "UPDATE nextgen_feedback SET status = 'sent', sent_at = NOW() WHERE id = ANY($1::int[]) RETURNING *",
      [ids]
    );
    return result.rows;
  },
};

// ============================================
// BHD Queries
// ============================================

export const bhdQueries = {
  async getByClientProfileId(clientProfileId: number) {
    const result = await query(
      'SELECT * FROM behavioral_health_data WHERE client_profile_id = $1 ORDER BY created_at DESC LIMIT 1',
      [clientProfileId]
    );
    return result.rows[0] || null;
  },

  async insert(data: Record<string, unknown>) {
    const result = await query(`
      INSERT INTO behavioral_health_data (
        client_profile_id, sid_number, odl_oi_number, state_of_residence,
        tribal_affiliation, bh_date_of_admission, total_dependents, child_dependents,
        treatment_plan_indicators, source_of_income, estimated_gross_monthly_income,
        legal_status, referred_from, referred_to, primary_health_insurance,
        expected_source_of_payment, tobacco_use, pregnant, arrests_past_month,
        total_arrests, total_duii_arrests, peer_delivered_services, years_of_education,
        diagnosis, gaf_score, bh_discharge_date, last_seen_date,
        substance_use_reported, last_date_substance_use, treatment_service_setting,
        treatment_type_code, service_elements, rendering_provider_id,
        community_restoration_start, community_restoration_end, duii_service_type
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
        $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28,
        $29, $30, $31, $32, $33, $34, $35, $36
      ) RETURNING *
    `, [
      data.client_profile_id, data.sid_number, data.odl_oi_number,
      data.state_of_residence, data.tribal_affiliation, data.bh_date_of_admission,
      data.total_dependents, data.child_dependents, data.treatment_plan_indicators,
      data.source_of_income, data.estimated_gross_monthly_income, data.legal_status,
      data.referred_from, data.referred_to, data.primary_health_insurance,
      data.expected_source_of_payment, data.tobacco_use, data.pregnant,
      data.arrests_past_month, data.total_arrests, data.total_duii_arrests,
      data.peer_delivered_services, data.years_of_education, data.diagnosis,
      data.gaf_score, data.bh_discharge_date, data.last_seen_date,
      data.substance_use_reported, data.last_date_substance_use,
      data.treatment_service_setting, data.treatment_type_code,
      JSON.stringify(data.service_elements || []), data.rendering_provider_id,
      data.community_restoration_start, data.community_restoration_end,
      data.duii_service_type,
    ]);
    return result.rows[0];
  },
};

// ============================================
// ADD Queries
// ============================================

export const addQueries = {
  async getByClientProfileId(clientProfileId: number) {
    const result = await query(
      'SELECT * FROM addiction_details WHERE client_profile_id = $1 ORDER BY created_at DESC LIMIT 1',
      [clientProfileId]
    );
    return result.rows[0] || null;
  },
};

// ============================================
// MCD Queries
// ============================================

export const mcdQueries = {
  async getByClientProfileId(clientProfileId: number) {
    const result = await query(
      'SELECT * FROM mental_health_crises WHERE client_profile_id = $1 ORDER BY created_at DESC LIMIT 1',
      [clientProfileId]
    );
    return result.rows[0] || null;
  },
};

// ============================================
// MOB Queries
// ============================================

export const mobQueries = {
  async getByClientProfileId(clientProfileId: number) {
    const result = await query(
      'SELECT * FROM mobile_crises WHERE client_profile_id = $1 ORDER BY created_at DESC LIMIT 1',
      [clientProfileId]
    );
    return result.rows[0] || null;
  },
};

// ============================================
// INS Queries
// ============================================

export const insQueries = {
  async getByClientProfileId(clientProfileId: number) {
    const result = await query(
      'SELECT * FROM involuntary_services WHERE client_profile_id = $1 ORDER BY created_at DESC LIMIT 1',
      [clientProfileId]
    );
    return result.rows[0] || null;
  },
};

// ============================================
// Batch Queries
// ============================================

export const batchQueries = {
  async getAll(limit = 50) {
    const result = await query(
      'SELECT * FROM batches ORDER BY created_at DESC LIMIT $1',
      [limit]
    );
    return result.rows;
  },

  async getById(id: number) {
    const result = await query('SELECT * FROM batches WHERE id = $1', [id]);
    return result.rows[0] || null;
  },

  async insert(data: Record<string, unknown>) {
    const result = await query(`
      INSERT INTO batches (
        batch_number, file_type, provider_id, facility_id, roads_id,
        submission_date, contact_name, contact_phone, edi_version,
        total_records, total_transactions, status, is_certification, file_name, file_path
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING *
    `, [
      data.batch_number, data.file_type, data.provider_id, data.facility_id,
      data.roads_id, data.submission_date, data.contact_name, data.contact_phone,
      data.edi_version || '2', data.total_records, data.total_transactions,
      data.status || 'pending', data.is_certification || false,
      data.file_name, data.file_path,
    ]);
    return result.rows[0];
  },

  async updateStatus(id: number, status: string, acceptedRecords?: number, rejectedRecords?: number) {
    const isComplete = ['accepted', 'rejected', 'partial'].includes(status);
    const result = await query(`
      UPDATE batches SET
        status = $1::text,
        accepted_records = COALESCE($2::integer, accepted_records),
        rejected_records = COALESCE($3::integer, rejected_records),
        completed_at = ${isComplete ? 'NOW()' : 'completed_at'},
        updated_at = NOW()
      WHERE id = $4::integer RETURNING *
    `, [status, acceptedRecords ?? null, rejectedRecords ?? null, id]);
    return result.rows[0];
  },
};

// ============================================
// Rejection Queue Queries
// ============================================

export const rejectionQueries = {
  async getByBatchId(batchId: number) {
    const result = await query(
      'SELECT * FROM rejection_queue WHERE batch_id = $1 ORDER BY created_at',
      [batchId]
    );
    return result.rows;
  },

  async getUnfixed(limit = 100) {
    const result = await query(
      'SELECT rq.*, b.file_type, b.batch_number FROM rejection_queue rq LEFT JOIN batches b ON rq.batch_id = b.id WHERE rq.fixed = false ORDER BY rq.created_at DESC LIMIT $1',
      [limit]
    );
    return result.rows;
  },

  async markFixed(id: number) {
    const result = await query(
      'UPDATE rejection_queue SET fixed = true, fixed_at = NOW() WHERE id = $1 RETURNING *',
      [id]
    );
    return result.rows[0];
  },
};

// ============================================
// Code Table Queries
// ============================================

export const codeTableQueries = {
  async getTable(tableName: string) {
    const result = await query(`
      SELECT cv.code, cv.description, cv.display_text
      FROM code_values cv
      JOIN code_tables ct ON cv.code_table_id = ct.id
      WHERE ct.table_name = $1 AND cv.active = true
      ORDER BY cv.sort_order, cv.code
    `, [tableName]);
    return result.rows;
  },

  async getAllTables() {
    const result = await query(`
      SELECT ct.table_name, ct.segment, ct.field_number, ct.description,
        json_agg(json_build_object('code', cv.code, 'description', cv.description) ORDER BY cv.sort_order, cv.code) as values
      FROM code_tables ct
      JOIN code_values cv ON cv.code_table_id = ct.id AND cv.active = true
      WHERE ct.active = true
      GROUP BY ct.id, ct.table_name, ct.segment, ct.field_number, ct.description
      ORDER BY ct.table_name
    `);
    return result.rows;
  },
};

// ============================================
// Validation Rule Queries
// ============================================

export const validationRuleQueries = {
  async getAll() {
    const result = await query(
      'SELECT * FROM validation_rules WHERE active = true ORDER BY segment, field_number'
    );
    return result.rows;
  },

  async getBySegment(segment: string) {
    const result = await query(
      'SELECT * FROM validation_rules WHERE segment = $1 AND active = true ORDER BY field_number',
      [segment]
    );
    return result.rows;
  },
};
