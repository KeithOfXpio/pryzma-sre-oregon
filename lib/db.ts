// Pryzma SRE POC Demo - PostgreSQL Database Connection
// Railway PostgreSQL - Direct path to AWS RDS
import { Pool, QueryResult } from 'pg';
import fs from 'fs';
import path from 'path';

// ============================================
// Type Definitions for Database Operations
// ============================================

export interface PatientInsertData {
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name?: string | null;
  date_of_birth?: string | null;
  gender_code?: string | null;
  race_code?: string | null;
  hispanic_origin_code?: string | null;
  military_status?: string | null;
  ssn?: string | null;
  street_address?: string | null;
  city?: string | null;
  state?: string | null;
  zip_code?: string | null;
  county_fips?: string | null;
  phone?: string | null;
  email?: string | null;
  ng_create_timestamp?: string | null;
  ng_modify_timestamp?: string | null;
}

export interface PatientUpdateData extends PatientInsertData {
  id: number;
}

export interface VisitInsertData {
  patient_id: number;
  visit_number: string;
  patient_class?: string | null;
  referral_source_code?: string | null;
  admission_date?: string | null;
  discharge_date?: string | null;
  discharge_status?: string | null;
  message_type: string;
  ng_create_timestamp?: string | null;
  ng_modify_timestamp?: string | null;
  extraction_id?: string | null;
}

export interface BatchInsertData {
  batch_id: string;
  status: string;
  total_records: number;
  valid_records: number;
  rejected_records: number;
  hl7_file_path?: string | null;
  started_at?: string | null;
}

export interface BatchUpdateData {
  id: number;
  status: string;
  total_records: number;
  valid_records: number;
  rejected_records: number;
  hl7_file_path?: string | null;
  completed_at?: string | null;
}

export interface RejectionQueueInsertData {
  message_id?: number | null;
  batch_id?: number | null;
  patient_id?: number | null;
  visit_id?: number | null;
  error_source: string;
  error_category: string;
  error_code: string;
  error_field?: string | null;
  error_segment?: string | null;
  error_description: string;
  current_value?: string | null;
  valid_values_json?: string | null;
  suggested_fix?: string | null;
  fix_type?: string | null;
  status: string;
  priority: number;
}

export interface RejectionFixData {
  id: number;
  fixed_value: string;
  fixed_by: string;
}

export interface RejectionDismissData {
  id: number;
  dismissed_reason: string;
  dismissed_by: string;
}

export interface RejectionAssignData {
  id: number;
  assigned_to: string;
}

export interface RejectionNoteData {
  id: number;
  notes: string;
}

export interface HL7MessageInsertData {
  batch_id: number;
  patient_id?: number | null;
  visit_id?: number | null;
  message_control_id: string;
  message_type: string;
  hl7_content: string;
  status: string;
  validation_status?: string | null;
  validation_errors_json?: string | null;
}

export interface HL7AckInsertData {
  message_id: number;
  ack_code: string;
  ack_type?: string | null;
  error_code?: string | null;
  error_segment?: string | null;
  error_field?: string | null;
  error_message?: string | null;
  raw_ack: string;
  processed?: boolean;
}

export interface AgencyInsertData {
  code: string;
  name: string;
  full_name?: string | null;
  state_code?: string | null;
  agency_type?: string | null;
  website_url?: string | null;
  hl7_version?: string | null;
}

export interface PipelineLogInsertData {
  batch_id?: string | null;
  run_id?: string | null;
  event_type?: string | null;
  phase?: string | null;
  level?: string | null;
  message?: string | null;
  details?: string | null;
  error_code?: string | null;
  error_stack?: string | null;
  environment_mode?: string | null;
  records_processed?: number | null;
  records_valid?: number | null;
  records_rejected?: number | null;
  duration_ms?: number | null;
}

export interface AIAuditLogInsertData {
  request_type: string;
  request_input?: string | null;
  response_summary?: string | null;
  action_taken?: string | null;
  model_used?: string | null;
  tokens_input?: number | null;
  tokens_output?: number | null;
  response_time_ms?: number | null;
  user_session?: string | null;
  ip_address?: string | null;
  success: boolean;
  error_message?: string | null;
  related_patient_id?: number | null;
  related_batch_id?: number | null;
}

export interface ZAAInsertData {
  patient_id: number;
  visit_id: number;
  // ZAA.1-28 core behavioral health
  type_of_residence?: string | null;
  school_attendance?: string | null;
  education_level?: string | null;
  employment_status?: string | null;
  prior_episodes?: string | null;
  drug_type_primary?: string | null;
  method_primary?: string | null;
  frequency_primary?: string | null;
  age_first_use_primary?: string | null;
  drug_type_secondary?: string | null;
  method_secondary?: string | null;
  frequency_secondary?: string | null;
  age_first_use_secondary?: string | null;
  drug_type_tertiary?: string | null;
  method_tertiary?: string | null;
  frequency_tertiary?: string | null;
  age_first_use_tertiary?: string | null;
  arrests_prior_30_days?: string | null;
  social_connectedness?: string | null;
  smi_sed_status?: string | null;
  system_transaction_type?: string | null;
  client_transaction_type?: string | null;
  discharge_client_transaction_type?: string | null;
  first_available_appointment?: string | null;
  female_with_dependent_children?: string | null;
  independent_living_status?: string | null;
  pregnant_status?: string | null;
  gender_identity?: string | null;
  // ZAA.29-52 assessments
  assessment_columbia_date?: string | null;
  assessment_columbia_value?: string | null;
  assessment_bmi_date?: string | null;
  assessment_bmi_value?: string | null;
  assessment_bmi_followup_date?: string | null;
  assessment_bmi_followup_value?: string | null;
  assessment_phq9_date?: string | null;
  assessment_phq9_value?: string | null;
  assessment_same_day_access_date?: string | null;
  assessment_same_day_access_value?: string | null;
  assessment_first_appt_offered_date?: string | null;
  assessment_first_appt_offered_value?: string | null;
  assessment_primary_care_date?: string | null;
  assessment_primary_care_value?: string | null;
  assessment_antipsychotic_date?: string | null;
  assessment_antipsychotic_value?: string | null;
  assessment_metabolic_date?: string | null;
  assessment_metabolic_value?: string | null;
  assessment_dla20_date?: string | null;
  assessment_dla20_value?: string | null;
  assessment_referral_dest_date?: string | null;
  assessment_referral_dest_value?: string | null;
  assessment_tuberculosis_date?: string | null;
  assessment_tuberculosis_value?: string | null;
  // ZBB Preadmission Screening (v2.1)
  zbb_screening_date?: string | null;
  zbb_screening_location?: string | null;
  zbb_referral_source?: string | null;
  zbb_evaluating_csb?: string | null;
  zbb_csb_of_residence?: string | null;
  zbb_csb_contacted?: string | null;
  zbb_reach_contacted?: string | null;
  zbb_eco?: string | null;
  zbb_disposition?: string | null;
  zbb_currently_in_treatment?: string | null;
  zbb_history_of_treatment?: string | null;
  zbb_prescreener_diagnosis?: string | null;
  zbb_prescreener_diagnosis_type?: string | null;
  zbb_symptoms?: string | null;
  zbb_capacity?: string | null;
  zbb_preadmission_transaction_type?: string | null;
  // V2.2 expansion fields (ZAA.53-60)
  iv_drug_user?: string | null;
  interim_services?: string | null;
  housing_stability?: string | null;
  allowed_to_contact?: string | null;
  first_episode_psychosis_date?: string | null;
  crisis_referral_timestamp?: string | null;
  whodas_date?: string | null;
  whodas_cognition?: string | null;
  whodas_mobility?: string | null;
  whodas_self_care?: string | null;
  whodas_getting_along?: string | null;
  whodas_life_activities?: string | null;
  whodas_participation?: string | null;
}

export interface DiagnosisInsertData {
  patient_id: number;
  visit_id: number;
  set_id: number;
  diagnosis_code: string;
  diagnosis_description?: string | null;
  diagnosis_start_date?: string | null;
  diagnosis_end_date?: string | null;
  diagnosis_type?: string | null;
}

export interface InsuranceInsertData {
  patient_id: number;
  set_id: number;
  plan_id?: string | null;
  company_id?: string | null;
  insurance_type?: string | null;
  medicaid_number?: string | null;
  plan_effective_date?: string | null;
  plan_expiration_date?: string | null;
}

export interface ValidationErrorInsertData {
  batch_id: number;
  patient_id?: number | null;
  visit_id?: number | null;
  rule_id: string;
  field?: string | null;
  segment?: string | null;
  severity: string;
  message: string;
  value?: string | null;
}

// Connection pool singleton
let _pool: Pool | null = null;
let _initialized = false;

// Get pool (creates on first call)
function getPool(): Pool {
  if (!_pool) {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
      console.warn('DATABASE_URL not set — database queries will return errors');
      // Return a stub pool that throws immediately instead of attempting a connection.
      // This prevents the build and dev server from hanging when no DB is configured.
      _pool = {
        query: () => Promise.reject(new Error('DATABASE_URL not configured')),
        end: () => Promise.resolve(),
      } as unknown as Pool;
    } else {
      _pool = new Pool({
        connectionString,
        ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
      });
    }

    // SSL: use CA cert path if provided (AWS RDS), otherwise disable verification (Railway)
    const sslConfig = process.env.SSL_CERT_PATH
      ? { ca: fs.readFileSync(process.env.SSL_CERT_PATH, 'utf-8') }
      : process.env.NODE_ENV === 'production'
        ? { rejectUnauthorized: false }
        : false;

    _pool = new Pool({
      connectionString,
      ssl: sslConfig,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }
  return _pool;
}

// Mark as initialized — schema is managed via migrations, not auto-run on cold start
async function ensureInitialized(): Promise<void> {
  if (_initialized) return;


  // Skip schema initialization if no DATABASE_URL — prevents hanging on missing DB
  if (!process.env.DATABASE_URL) {
    console.warn('DATABASE_URL not set — skipping schema initialization');
    _initialized = true;
    return;
  }

  const pool = getPool();
  const schemaPath = path.join(process.cwd(), 'database', 'schema-postgres.sql');

  if (fs.existsSync(schemaPath)) {
    try {
      const schema = fs.readFileSync(schemaPath, 'utf-8');
      await pool.query(schema);
      console.log('PostgreSQL schema initialized');
    } catch (error) {
      console.error('Database initialization error:', error);
    }
  }

  _initialized = true;
}

// Initialize on first import
export async function initializeDatabase() {
  await ensureInitialized();
}

// Query helper - converts SQLite-style params to PostgreSQL
export async function query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  await ensureInitialized();
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL not configured — database unavailable');
  }
  const pool = getPool();
  const result = await pool.query(sql, params);
  return result.rows as T[];
}

// Single row query
export async function queryOne<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] || null;
}

// Execute (for inserts/updates)
export async function execute(sql: string, params: any[] = []): Promise<QueryResult> {
  await ensureInitialized();
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL not configured — database unavailable');
  }
  const pool = getPool();
  return pool.query(sql, params);
}

// Get pool for direct access
export function getDbPool(): Pool {
  return getPool();
}

// Check if database is available (for graceful degradation)
export async function isDatabaseAvailable(): Promise<boolean> {
  try {
    const pool = getPool();
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    return true;
  } catch (error) {
    console.warn('Database availability check failed:', error instanceof Error ? error.message : String(error));
    return false;
  }
}

// Run a transaction with automatic commit/rollback
export async function runTransaction<T>(fn: () => Promise<T>): Promise<T> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn();
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// ============================================
// Patient Operations
// ============================================

export const patientQueries = {
  async getAll() {
    return query('SELECT * FROM patients ORDER BY created_at DESC');
  },
  async getById(id: number) {
    return queryOne('SELECT * FROM patients WHERE id = $1', [id]);
  },
  async getByConsumerId(consumerId: string) {
    return queryOne('SELECT * FROM patients WHERE consumer_id = $1', [consumerId]);
  },
  async insert(data: PatientInsertData) {
    const result = await execute(
      `INSERT INTO patients (
        consumer_id, first_name, last_name, middle_name,
        date_of_birth, gender_code, race_code, hispanic_origin_code,
        military_status, ssn, street_address, city, state,
        zip_code, county_fips, phone, email,
        ng_create_timestamp, ng_modify_timestamp
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
      RETURNING id`,
      [data.consumer_id, data.first_name, data.last_name, data.middle_name,
       data.date_of_birth, data.gender_code, data.race_code, data.hispanic_origin_code,
       data.military_status, data.ssn, data.street_address, data.city, data.state,
       data.zip_code, data.county_fips, data.phone, data.email,
       data.ng_create_timestamp ?? null, data.ng_modify_timestamp ?? null]
    );
    return result.rows[0];
  },
  async update(data: PatientUpdateData) {
    // ng_create_timestamp is NEVER overwritten on update — it is immutable.
    // Only ng_modify_timestamp is refreshed on subsequent pushes.
    return execute(
      `UPDATE patients SET
        consumer_id = $1, first_name = $2, last_name = $3, middle_name = $4,
        date_of_birth = $5, gender_code = $6, race_code = $7, hispanic_origin_code = $8,
        military_status = $9, ssn = $10, street_address = $11, city = $12, state = $13,
        zip_code = $14, county_fips = $15, phone = $16, email = $17,
        ng_modify_timestamp = $18, updated_at = NOW()
      WHERE id = $19`,
      [data.consumer_id, data.first_name, data.last_name, data.middle_name,
       data.date_of_birth, data.gender_code, data.race_code, data.hispanic_origin_code,
       data.military_status, data.ssn, data.street_address, data.city, data.state,
       data.zip_code, data.county_fips, data.phone, data.email,
       data.ng_modify_timestamp ?? null, data.id]
    );
  },
  async delete(id: number) {
    return execute('DELETE FROM patients WHERE id = $1', [id]);
  },
};

// ============================================
// Visit Operations
// ============================================

export const visitQueries = {
  async getAll() {
    return query(`
      SELECT v.*, p.first_name, p.last_name, p.consumer_id
      FROM patient_visits v
      JOIN patients p ON v.patient_id = p.id
      ORDER BY v.created_at DESC
    `);
  },
  async getById(id: number) {
    return queryOne('SELECT * FROM patient_visits WHERE id = $1', [id]);
  },
  async getByPatientId(patientId: number) {
    return query('SELECT * FROM patient_visits WHERE patient_id = $1 ORDER BY admission_date DESC', [patientId]);
  },
  async insert(data: VisitInsertData) {
    const result = await execute(
      `INSERT INTO patient_visits (
        patient_id, visit_number, patient_class, referral_source_code,
        admission_date, discharge_date, discharge_status, message_type,
        ng_create_timestamp, ng_modify_timestamp, extraction_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
      [data.patient_id, data.visit_number, data.patient_class, data.referral_source_code,
       data.admission_date, data.discharge_date, data.discharge_status, data.message_type,
       data.ng_create_timestamp ?? null, data.ng_modify_timestamp ?? null, data.extraction_id ?? null]
    );
    return result.rows[0];
  },
  async delete(id: number) {
    return execute('DELETE FROM patient_visits WHERE id = $1', [id]);
  },
};

// ============================================
// Batch Operations
// ============================================

const DEFAULT_BATCH_PAGE_SIZE = 50;
const MAX_BATCH_PAGE_SIZE = 500;

export const batchQueries = {
  async getAll(options?: { limit?: number; offset?: number }) {
    const limit = Math.min(options?.limit ?? DEFAULT_BATCH_PAGE_SIZE, MAX_BATCH_PAGE_SIZE);
    const offset = options?.offset ?? 0;
    const [batches, countResult] = await Promise.all([
      query(`
        SELECT b.*,
          COALESCE(msg.nak_rejected_count, 0)::int AS nak_rejected_count,
          COALESCE(msg.nak_accepted_count, 0)::int AS nak_accepted_count
        FROM batches b
        LEFT JOIN (
          SELECT batch_id,
            COUNT(*) FILTER (WHERE status = 'rejected') AS nak_rejected_count,
            COUNT(*) FILTER (WHERE status = 'accepted') AS nak_accepted_count
          FROM hl7_messages
          GROUP BY batch_id
        ) msg ON msg.batch_id = b.id
        ORDER BY b.created_at DESC
        LIMIT $1 OFFSET $2
      `, [limit, offset]),
      queryOne<{ count: string }>('SELECT COUNT(*) AS count FROM batches'),
    ]);
    return { batches, total: parseInt(countResult?.count ?? '0', 10), limit, offset };
  },
  async getById(id: number) {
    return queryOne('SELECT * FROM batches WHERE id = $1', [id]);
  },
  async getByBatchId(batchId: string) {
    return queryOne('SELECT * FROM batches WHERE batch_id = $1', [batchId]);
  },
  async insert(data: BatchInsertData) {
    const result = await execute(
      `INSERT INTO batches (
        batch_id, status, total_records, valid_records, rejected_records,
        hl7_file_path, started_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [data.batch_id, data.status, data.total_records, data.valid_records,
       data.rejected_records, data.hl7_file_path, data.started_at]
    );
    return result.rows[0];
  },
  async update(data: BatchUpdateData) {
    return execute(
      `UPDATE batches SET
        status = $1, total_records = $2, valid_records = $3,
        rejected_records = $4, hl7_file_path = $5, completed_at = $6
      WHERE id = $7`,
      [data.status, data.total_records, data.valid_records,
       data.rejected_records, data.hl7_file_path, data.completed_at, data.id]
    );
  },
};

// ============================================
// Rejection Queue Operations
// ============================================

export const rejectionQueueQueries = {
  async getAll() {
    return query(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number,
             EXTRACT(DAY FROM (NOW() - r.created_at))::integer as days_old
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      ORDER BY r.priority DESC, r.created_at DESC
    `);
  },
  async getByErrorSource(source: string) {
    return query(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number,
             EXTRACT(DAY FROM (NOW() - r.created_at))::integer as days_old
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.error_source = $1
      ORDER BY r.priority DESC, r.created_at DESC
    `, [source]);
  },
  async getById(id: number) {
    return queryOne(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number,
             EXTRACT(DAY FROM (NOW() - r.created_at))::integer as days_old
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.id = $1
    `, [id]);
  },
  async getPending() {
    return query(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number,
             EXTRACT(DAY FROM (NOW() - r.created_at))::integer as days_old
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.status = 'pending'
      ORDER BY r.priority DESC, r.created_at DESC
    `);
  },
  async getByStatus(status: string) {
    return query(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number,
             EXTRACT(DAY FROM (NOW() - r.created_at))::integer as days_old
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.status = $1
      ORDER BY r.priority DESC, r.created_at DESC
    `, [status]);
  },
  async countByStatus() {
    return query(`
      SELECT status, COUNT(*) as count
      FROM rejection_queue
      GROUP BY status
    `);
  },
  async countByCategory() {
    return query(`
      SELECT error_category, COUNT(*) as count
      FROM rejection_queue
      WHERE status = 'pending'
      GROUP BY error_category
    `);
  },
  async insert(data: RejectionQueueInsertData) {
    const result = await execute(
      `INSERT INTO rejection_queue (
        message_id, batch_id, patient_id, visit_id, error_source, error_category,
        error_code, error_field, error_segment, error_description, current_value,
        valid_values_json, suggested_fix, fix_type, status, priority
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) RETURNING id`,
      [data.message_id, data.batch_id, data.patient_id, data.visit_id, data.error_source,
       data.error_category, data.error_code, data.error_field, data.error_segment,
       data.error_description, data.current_value, data.valid_values_json,
       data.suggested_fix, data.fix_type, data.status, data.priority]
    );
    return result.rows[0];
  },
  async updateStatus(id: number, status: string) {
    return execute('UPDATE rejection_queue SET status = $1, updated_at = NOW() WHERE id = $2', [status, id]);
  },
  async markFixed(data: RejectionFixData) {
    return execute(
      `UPDATE rejection_queue SET
        status = 'fixed', fixed_value = $1, fixed_by = $2, fixed_at = NOW(), updated_at = NOW()
      WHERE id = $3`,
      [data.fixed_value, data.fixed_by, data.id]
    );
  },
  async undoAction(id: number) {
    return execute(
      `UPDATE rejection_queue SET
        status = 'pending',
        fixed_value = NULL, fixed_by = NULL, fixed_at = NULL,
        dismissed_reason = NULL, dismissed_by = NULL, dismissed_at = NULL,
        updated_at = NOW()
      WHERE id = $1`,
      [id]
    );
  },
  async markDismissed(data: RejectionDismissData) {
    return execute(
      `UPDATE rejection_queue SET
        status = 'dismissed', dismissed_reason = $1, dismissed_by = $2, dismissed_at = NOW(), updated_at = NOW()
      WHERE id = $3`,
      [data.dismissed_reason, data.dismissed_by, data.id]
    );
  },
  async assignTo(data: RejectionAssignData) {
    return execute(
      `UPDATE rejection_queue SET assigned_to = $1, status = 'in_progress', updated_at = NOW() WHERE id = $2`,
      [data.assigned_to, data.id]
    );
  },
  async addNote(data: RejectionNoteData) {
    return execute(
      `UPDATE rejection_queue SET notes = COALESCE(notes || E'\n', '') || $1, updated_at = NOW() WHERE id = $2`,
      [data.notes, data.id]
    );
  },
  async getByPatientId(patientId: string | number) {
    return query(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number,
             EXTRACT(DAY FROM (NOW() - r.created_at))::integer as days_old
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.patient_id = $1
      ORDER BY r.priority DESC, r.created_at DESC
    `, [patientId]);
  },
  async getByBatchId(batchId: string | number) {
    return query(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number,
             EXTRACT(DAY FROM (NOW() - r.created_at))::integer as days_old
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.batch_id = $1
      ORDER BY r.priority DESC, r.created_at DESC
    `, [batchId]);
  },
  async getByCategory(category: string) {
    return query(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number,
             EXTRACT(DAY FROM (NOW() - r.created_at))::integer as days_old
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.error_category = $1
      ORDER BY r.priority DESC, r.created_at DESC
    `, [category]);
  },
  async incrementRetry(data: { id: number; retry_message_id: number }) {
    return execute(
      `UPDATE rejection_queue SET
        retry_count = COALESCE(retry_count, 0) + 1,
        retry_message_id = $1,
        updated_at = NOW()
      WHERE id = $2`,
      [data.retry_message_id, data.id]
    );
  },
};

// ============================================
// Dashboard Stats
// ============================================

export const statsQueries = {
  async getTotalPatients() {
    const result = await queryOne<{count: string}>('SELECT COUNT(*) as count FROM patients');
    return parseInt(result?.count || '0', 10);
  },
  async getTotalAdmissions() {
    const result = await queryOne<{count: string}>('SELECT COUNT(*) as count FROM patient_visits WHERE message_type = $1', ['A01']);
    return parseInt(result?.count || '0', 10);
  },
  async getTotalUpdates() {
    const result = await queryOne<{count: string}>('SELECT COUNT(*) as count FROM patient_visits WHERE message_type = $1', ['A08']);
    return parseInt(result?.count || '0', 10);
  },
  async getTotalDischarges() {
    const result = await queryOne<{count: string}>('SELECT COUNT(*) as count FROM patient_visits WHERE message_type = $1', ['A03']);
    return parseInt(result?.count || '0', 10);
  },
  async getPendingRecords() {
    // Count records in the submission hold queue (matches the Pending page).
    // Falls back to 0 if the table doesn't exist yet.
    try {
      const result = await queryOne<{count: string}>('SELECT COUNT(*) as count FROM submission_hold_queue');
      return parseInt(result?.count || '0', 10);
    } catch {
      return 0;
    }
  },
  async getRecentErrors() {
    const result = await queryOne<{count: string}>(`
      SELECT COUNT(*) as count FROM rejection_queue
      WHERE status = 'pending' AND created_at > NOW() - INTERVAL '24 hours'
    `);
    return parseInt(result?.count || '0', 10);
  },
  async getTotalPendingRejections() {
    const result = await queryOne<{count: string}>(`
      SELECT COUNT(*) as count FROM rejection_queue
      WHERE status = 'pending'
    `);
    return parseInt(result?.count || '0', 10);
  },
  async getRecentBatches() {
    return query('SELECT * FROM batches ORDER BY created_at DESC LIMIT 10');
  },
};

// ============================================
// HL7 Message Operations
// ============================================

export const hl7MessageQueries = {
  async getByBatchId(batchId: number) {
    return query(`
      SELECT m.*, p.first_name, p.last_name, p.consumer_id
      FROM hl7_messages m
      LEFT JOIN patients p ON m.patient_id = p.id
      WHERE m.batch_id = $1
      ORDER BY m.created_at DESC
    `, [batchId]);
  },
  async getByControlId(controlId: string) {
    return queryOne('SELECT * FROM hl7_messages WHERE message_control_id = $1', [controlId]);
  },
  async insert(data: HL7MessageInsertData) {
    const result = await execute(
      `INSERT INTO hl7_messages (
        batch_id, patient_id, visit_id, message_control_id, message_type,
        hl7_content, status, validation_status, validation_errors_json
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [data.batch_id, data.patient_id, data.visit_id, data.message_control_id,
       data.message_type, data.hl7_content, data.status, data.validation_status,
       data.validation_errors_json]
    );
    return result.rows[0];
  },
  async markAckReceived(data: { id: number; status: string; ack_code: string }) {
    return execute(
      `UPDATE hl7_messages SET status = $1, ack_code = $2, ack_received_at = NOW(), updated_at = NOW() WHERE id = $3`,
      [data.status, data.ack_code, data.id]
    );
  },
};

// ============================================
// HL7 ACK Operations
// ============================================

export const hl7AckQueries = {
  async getByMessageId(messageId: number) {
    return query('SELECT * FROM hl7_ack_responses WHERE message_id = $1 ORDER BY received_at DESC', [messageId]);
  },
  async getUnprocessed() {
    return query('SELECT * FROM hl7_ack_responses WHERE processed = FALSE ORDER BY received_at');
  },
  async insert(data: HL7AckInsertData) {
    const result = await execute(
      `INSERT INTO hl7_ack_responses (
        message_id, ack_code, ack_type, error_code, error_segment, error_field, error_message, raw_ack, processed
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [data.message_id, data.ack_code, data.ack_type, data.error_code, data.error_segment,
       data.error_field, data.error_message, data.raw_ack, data.processed ?? false]
    );
    return result.rows[0];
  },
  async markProcessed(id: number) {
    return execute('UPDATE hl7_ack_responses SET processed = TRUE, processed_at = NOW() WHERE id = $1', [id]);
  },
};

// ============================================
// State Agencies (Spec Manager)
// ============================================

export const agencyQueries = {
  async getAll() {
    return query('SELECT * FROM state_agencies ORDER BY name');
  },
  async getById(id: number) {
    return queryOne('SELECT * FROM state_agencies WHERE id = $1', [id]);
  },
  async getByCode(code: string) {
    return queryOne('SELECT * FROM state_agencies WHERE code = $1', [code]);
  },
  async insert(data: AgencyInsertData) {
    const result = await execute(
      `INSERT INTO state_agencies (code, name, full_name, state_code, agency_type, website_url, hl7_version)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [data.code, data.name, data.full_name, data.state_code, data.agency_type, data.website_url, data.hl7_version]
    );
    return result.rows[0];
  },
};

// ============================================
// Spec Documents
// ============================================

export const specDocumentQueries = {
  async getByAgencyId(agencyId: number) {
    return query('SELECT * FROM spec_documents WHERE agency_id = $1 ORDER BY created_at DESC', [agencyId]);
  },
  async getById(id: number) {
    return queryOne('SELECT * FROM spec_documents WHERE id = $1', [id]);
  },
};

// ============================================
// Spec Changes
// ============================================

export const specChangeQueries = {
  async getByAgencyId(agencyId: number) {
    return query('SELECT * FROM spec_changes WHERE agency_id = $1 ORDER BY created_at DESC', [agencyId]);
  },
  async getByStatus(status: string) {
    return query('SELECT * FROM spec_changes WHERE status = $1 ORDER BY severity DESC, created_at DESC', [status]);
  },
  async getPending() {
    return query(`
      SELECT sc.*, sa.name as agency_name, sa.code as agency_code
      FROM spec_changes sc
      JOIN state_agencies sa ON sc.agency_id = sa.id
      WHERE sc.status IN ('detected', 'reviewing')
      ORDER BY
        CASE sc.severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END,
        sc.created_at DESC
    `);
  },
};

// ============================================
// Pipeline Logs
// ============================================

export const pipelineLogQueries = {
  async getAll() {
    return query(`
      SELECT * FROM pipeline_logs
      ORDER BY created_at DESC
      LIMIT 500
    `);
  },
  async getRecent() {
    return query(`
      SELECT * FROM pipeline_logs
      WHERE created_at > NOW() - INTERVAL '24 hours'
      ORDER BY created_at DESC
    `);
  },
  async getByRunId(runId: string) {
    return query('SELECT * FROM pipeline_logs WHERE run_id = $1 ORDER BY created_at', [runId]);
  },
  async getByBatchId(batchId: string) {
    return query('SELECT * FROM pipeline_logs WHERE batch_id = $1 ORDER BY created_at', [batchId]);
  },
  async getRecentErrors() {
    return query(`
      SELECT * FROM pipeline_logs
      WHERE level IN ('error', 'fatal')
      AND created_at > NOW() - INTERVAL '7 days'
      ORDER BY created_at DESC
      LIMIT 100
    `);
  },
  async getErrorSummary() {
    return query(`
      SELECT error_code, phase, COUNT(*) as count, MAX(created_at) as last_occurrence
      FROM pipeline_logs
      WHERE level IN ('error', 'fatal')
      AND created_at > NOW() - INTERVAL '30 days'
      GROUP BY error_code, phase
      ORDER BY count DESC
    `);
  },
  async getStats() {
    return queryOne(`
      SELECT
        COUNT(DISTINCT run_id) as total_runs,
        COUNT(CASE WHEN level IN ('error', 'fatal') THEN 1 END) as error_count,
        COUNT(CASE WHEN event_type = 'complete' THEN 1 END) as completed_runs,
        COALESCE(AVG(duration_ms) FILTER (WHERE event_type = 'complete'), 0) as avg_duration_ms
      FROM pipeline_logs
      WHERE created_at > NOW() - INTERVAL '30 days'
    `);
  },
  async insert(data: PipelineLogInsertData) {
    return execute(
      `INSERT INTO pipeline_logs (
        batch_id, run_id, event_type, phase, level, message, details,
        error_code, error_stack, environment_mode,
        records_processed, records_valid, records_rejected, duration_ms
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [data.batch_id, data.run_id, data.event_type, data.phase, data.level,
       data.message, data.details, data.error_code, data.error_stack,
       data.environment_mode, data.records_processed, data.records_valid,
       data.records_rejected, data.duration_ms]
    );
  },
  async cleanup() {
    return execute(`
      DELETE FROM pipeline_logs
      WHERE created_at < NOW() - INTERVAL '90 days'
    `);
  },
};

// ============================================
// AI Audit Log
// ============================================

export const aiAuditLogQueries = {
  async getAll() {
    return query('SELECT * FROM ai_audit_log ORDER BY created_at DESC LIMIT 100');
  },
  async getRecent() {
    return query(`
      SELECT * FROM ai_audit_log
      WHERE created_at > NOW() - INTERVAL '24 hours'
      ORDER BY created_at DESC
    `);
  },
  async getByType(requestType: string) {
    return query('SELECT * FROM ai_audit_log WHERE request_type = $1 ORDER BY created_at DESC LIMIT 50', [requestType]);
  },
  async insert(data: AIAuditLogInsertData) {
    return execute(
      `INSERT INTO ai_audit_log (
        request_type, request_input, response_summary, action_taken,
        model_used, tokens_input, tokens_output, response_time_ms,
        user_session, ip_address, success, error_message,
        related_patient_id, related_batch_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [data.request_type, data.request_input, data.response_summary, data.action_taken,
       data.model_used, data.tokens_input, data.tokens_output, data.response_time_ms,
       data.user_session, data.ip_address, data.success, data.error_message,
       data.related_patient_id, data.related_batch_id]
    );
  },
  async getStats() {
    return query(`
      SELECT
        request_type,
        COUNT(*) as total_requests,
        SUM(CASE WHEN success THEN 1 ELSE 0 END) as successful,
        SUM(COALESCE(tokens_input, 0)) as total_tokens_in,
        SUM(COALESCE(tokens_output, 0)) as total_tokens_out,
        AVG(response_time_ms) as avg_response_time
      FROM ai_audit_log
      WHERE created_at > NOW() - INTERVAL '7 days'
      GROUP BY request_type
    `);
  },
};

// ============================================
// Batch Schedule
// ============================================

export const batchScheduleQueries = {
  async getAll() {
    return query('SELECT * FROM batch_schedule ORDER BY run_time');
  },
  async getEnabled() {
    return query('SELECT * FROM batch_schedule WHERE enabled = TRUE ORDER BY run_time');
  },
  async updateEnabled(data: { id: number; enabled: boolean }) {
    return execute('UPDATE batch_schedule SET enabled = $1 WHERE id = $2', [data.enabled, data.id]);
  },
  async updateLastRun(data: { id: number; last_run: string }) {
    return execute('UPDATE batch_schedule SET last_run = $1 WHERE id = $2', [data.last_run, data.id]);
  },
};

// ============================================
// Lookups
// ============================================

export const lookupQueries = {
  async getByType(lookupType: string) {
    return query('SELECT * FROM lookups WHERE lookup_type = $1 AND active = TRUE ORDER BY description', [lookupType]);
  },
};

// ============================================
// ZAA Operations
// ============================================

export const zaaQueries = {
  async getByVisitId(visitId: number) {
    return queryOne('SELECT * FROM zaa_segments WHERE visit_id = $1', [visitId]);
  },
  async insert(data: ZAAInsertData) {
    const result = await execute(
      `INSERT INTO zaa_segments (
        patient_id, visit_id, type_of_residence, school_attendance,
        education_level, employment_status, prior_episodes,
        drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
        drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
        drug_type_tertiary, method_tertiary, frequency_tertiary, age_first_use_tertiary,
        arrests_prior_30_days, social_connectedness, smi_sed_status,
        system_transaction_type, client_transaction_type, discharge_client_transaction_type,
        first_available_appointment, female_with_dependent_children, independent_living_status,
        pregnant_status, gender_identity,
        assessment_columbia_date, assessment_columbia_value,
        assessment_bmi_date, assessment_bmi_value,
        assessment_bmi_followup_date, assessment_bmi_followup_value,
        assessment_phq9_date, assessment_phq9_value,
        assessment_same_day_access_date, assessment_same_day_access_value,
        assessment_first_appt_offered_date, assessment_first_appt_offered_value,
        assessment_primary_care_date, assessment_primary_care_value,
        assessment_antipsychotic_date, assessment_antipsychotic_value,
        assessment_metabolic_date, assessment_metabolic_value,
        assessment_dla20_date, assessment_dla20_value,
        assessment_referral_dest_date, assessment_referral_dest_value,
        assessment_tuberculosis_date, assessment_tuberculosis_value,
        zbb_screening_date, zbb_screening_location, zbb_referral_source,
        zbb_evaluating_csb, zbb_csb_of_residence, zbb_csb_contacted,
        zbb_reach_contacted, zbb_eco, zbb_disposition,
        zbb_currently_in_treatment, zbb_history_of_treatment,
        zbb_prescreener_diagnosis, zbb_prescreener_diagnosis_type,
        zbb_symptoms, zbb_capacity, zbb_preadmission_transaction_type,
        iv_drug_user, interim_services, housing_stability, allowed_to_contact,
        first_episode_psychosis_date, crisis_referral_timestamp,
        whodas_date, whodas_cognition, whodas_mobility, whodas_self_care,
        whodas_getting_along, whodas_life_activities, whodas_participation
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
        $31, $32, $33, $34, $35, $36, $37, $38, $39, $40,
        $41, $42, $43, $44, $45, $46, $47, $48, $49, $50,
        $51, $52, $53, $54, $55, $56, $57, $58, $59, $60,
        $61, $62, $63, $64, $65, $66, $67, $68, $69, $70,
        $71, $72, $73, $74, $75, $76, $77, $78, $79, $80,
        $81, $82, $83
      ) RETURNING id`,
      [
        data.patient_id, data.visit_id, data.type_of_residence, data.school_attendance,
        data.education_level, data.employment_status, data.prior_episodes,
        data.drug_type_primary, data.method_primary, data.frequency_primary, data.age_first_use_primary,
        data.drug_type_secondary, data.method_secondary, data.frequency_secondary, data.age_first_use_secondary,
        data.drug_type_tertiary, data.method_tertiary, data.frequency_tertiary, data.age_first_use_tertiary,
        data.arrests_prior_30_days, data.social_connectedness, data.smi_sed_status,
        data.system_transaction_type, data.client_transaction_type, data.discharge_client_transaction_type,
        data.first_available_appointment, data.female_with_dependent_children, data.independent_living_status,
        data.pregnant_status, data.gender_identity,
        data.assessment_columbia_date, data.assessment_columbia_value,
        data.assessment_bmi_date, data.assessment_bmi_value,
        data.assessment_bmi_followup_date, data.assessment_bmi_followup_value,
        data.assessment_phq9_date, data.assessment_phq9_value,
        data.assessment_same_day_access_date, data.assessment_same_day_access_value,
        data.assessment_first_appt_offered_date, data.assessment_first_appt_offered_value,
        data.assessment_primary_care_date, data.assessment_primary_care_value,
        data.assessment_antipsychotic_date, data.assessment_antipsychotic_value,
        data.assessment_metabolic_date, data.assessment_metabolic_value,
        data.assessment_dla20_date, data.assessment_dla20_value,
        data.assessment_referral_dest_date, data.assessment_referral_dest_value,
        data.assessment_tuberculosis_date, data.assessment_tuberculosis_value,
        data.zbb_screening_date, data.zbb_screening_location, data.zbb_referral_source,
        data.zbb_evaluating_csb, data.zbb_csb_of_residence, data.zbb_csb_contacted,
        data.zbb_reach_contacted, data.zbb_eco, data.zbb_disposition,
        data.zbb_currently_in_treatment, data.zbb_history_of_treatment,
        data.zbb_prescreener_diagnosis, data.zbb_prescreener_diagnosis_type,
        data.zbb_symptoms, data.zbb_capacity, data.zbb_preadmission_transaction_type,
        data.iv_drug_user, data.interim_services, data.housing_stability, data.allowed_to_contact,
        data.first_episode_psychosis_date, data.crisis_referral_timestamp,
        data.whodas_date, data.whodas_cognition, data.whodas_mobility, data.whodas_self_care,
        data.whodas_getting_along, data.whodas_life_activities, data.whodas_participation,
      ]
    );
    return result.rows[0];
  },
};

// ============================================
// Diagnosis Operations
// ============================================

export const diagnosisQueries = {
  async getByVisitId(visitId: number) {
    return query('SELECT * FROM diagnoses WHERE visit_id = $1 ORDER BY set_id', [visitId]);
  },
  async insert(data: DiagnosisInsertData) {
    const result = await execute(
      `INSERT INTO diagnoses (
        patient_id, visit_id, set_id, diagnosis_code, diagnosis_description,
        diagnosis_start_date, diagnosis_end_date, diagnosis_type
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [data.patient_id, data.visit_id, data.set_id, data.diagnosis_code,
       data.diagnosis_description, data.diagnosis_start_date, data.diagnosis_end_date,
       data.diagnosis_type]
    );
    return result.rows[0];
  },
  async deleteByVisitId(visitId: number) {
    return execute('DELETE FROM diagnoses WHERE visit_id = $1', [visitId]);
  },
};

// ============================================
// Insurance Operations
// ============================================

export const insuranceQueries = {
  async getByPatientId(patientId: number) {
    return query('SELECT * FROM insurances WHERE patient_id = $1 ORDER BY set_id', [patientId]);
  },
  async insert(data: InsuranceInsertData) {
    const result = await execute(
      `INSERT INTO insurances (
        patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number,
        plan_effective_date, plan_expiration_date
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [data.patient_id, data.set_id, data.plan_id, data.company_id,
       data.insurance_type, data.medicaid_number,
       data.plan_effective_date, data.plan_expiration_date]
    );
    return result.rows[0];
  },
  async deleteByPatientId(patientId: number) {
    return execute('DELETE FROM insurances WHERE patient_id = $1', [patientId]);
  },
};

// ============================================
// Rejection Stats
// ============================================

export const rejectionStatsQueries = {
  async getSummary() {
    return queryOne(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status = 'fixed' THEN 1 ELSE 0 END) as fixed,
        SUM(CASE WHEN status = 'dismissed' THEN 1 ELSE 0 END) as dismissed
      FROM rejection_queue
    `);
  },
  async getCategoryBreakdown() {
    return query(`
      SELECT
        error_category,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending
      FROM rejection_queue
      GROUP BY error_category
      ORDER BY pending DESC
    `);
  },
  async getFieldBreakdown() {
    return query(`
      SELECT
        error_field,
        error_segment,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending
      FROM rejection_queue
      GROUP BY error_field, error_segment
      ORDER BY pending DESC
    `);
  },
  async getErrorSourceBreakdown() {
    return query(`
      SELECT
        error_source,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending
      FROM rejection_queue
      GROUP BY error_source
      ORDER BY pending DESC
    `);
  },
};

// ============================================
// Validation Error Operations
// ============================================

export const validationErrorQueries = {
  async getByBatchId(batchId: number) {
    return query('SELECT * FROM validation_errors WHERE batch_id = $1 ORDER BY created_at DESC', [batchId]);
  },
  async insert(data: ValidationErrorInsertData) {
    const result = await execute(
      `INSERT INTO validation_errors (
        batch_id, patient_id, visit_id, rule_id, field, segment, severity, message, value
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [data.batch_id, data.patient_id, data.visit_id, data.rule_id, data.field,
       data.segment, data.severity, data.message, data.value]
    );
    return result.rows[0];
  },
};

// ============================================
// Change Log Operations
// ============================================

export const changeLogQueries = {
  async getUnprocessed() {
    return query('SELECT * FROM change_log WHERE processed = FALSE ORDER BY created_at');
  },
  async markAllProcessed() {
    return execute('UPDATE change_log SET processed = TRUE WHERE processed = FALSE');
  },
  async insert(data: { table_name: string; record_id: number; operation: string }) {
    return execute(
      'INSERT INTO change_log (table_name, record_id, operation) VALUES ($1, $2, $3)',
      [data.table_name, data.record_id, data.operation]
    );
  },
};

// ============================================
// Scheduler Operations
// ============================================

export const schedulerQueries = {
  async getConfig() {
    return queryOne('SELECT * FROM scheduler_config WHERE id = 1');
  },
  async updateConfig(data: { enabled: boolean; interval_hours: number; next_run: string | null }) {
    return execute(
      'UPDATE scheduler_config SET enabled = $1, interval_hours = $2, next_run = $3 WHERE id = 1',
      [data.enabled, data.interval_hours, data.next_run]
    );
  },
  async updateLastRun(lastRun: string, nextRun: string) {
    return execute(
      'UPDATE scheduler_config SET last_run = $1, next_run = $2 WHERE id = 1',
      [lastRun, nextRun]
    );
  },
};

// =============================================================================
// AI MONITOR QUERIES - Real-time metrics for AI State Reporting Monitor
// =============================================================================

export const monitorQueries = {
  getTodayMetrics: () => query(`
    SELECT COALESCE(SUM(valid_records), 0)::int as valid,
           COALESCE(SUM(total_records), 0)::int as total,
           COUNT(*)::int as batch_count
    FROM batches WHERE DATE(created_at) = CURRENT_DATE
  `),

  getWeekMetrics: () => query(`
    SELECT COALESCE(SUM(valid_records), 0)::int as valid,
           COALESCE(SUM(total_records), 0)::int as total
    FROM batches WHERE created_at >= NOW() - INTERVAL '7 days'
  `),

  getPendingBySource: () => query(`
    SELECT error_source, COUNT(*)::int as count
    FROM rejection_queue WHERE status = 'pending'
    GROUP BY error_source
  `),

  getTopErrors: (limit: number = 5) => query(`
    SELECT error_code, error_description, error_field, COUNT(*)::int as count
    FROM rejection_queue WHERE status = 'pending'
    GROUP BY error_code, error_description, error_field
    ORDER BY count DESC LIMIT $1
  `, [limit]),

  getTrend: () => query(`
    SELECT
      CASE WHEN created_at >= NOW() - INTERVAL '7 days' THEN 'current' ELSE 'previous' END as period,
      AVG(CASE WHEN total_records > 0 THEN valid_records::float / total_records ELSE 1 END) as avg_rate
    FROM batches WHERE created_at >= NOW() - INTERVAL '14 days'
    GROUP BY period
  `),

  getOldestPendingNak: () => query(`
    SELECT MIN(created_at) as oldest
    FROM rejection_queue WHERE status = 'pending' AND error_source = 'state_nak'
  `),
};

// ============================================
// EHR API Key Operations
// ============================================

export const ehrApiKeyQueries = {
  async getByApiKey(apiKey: string) {
    return queryOne('SELECT * FROM ehr_api_keys WHERE api_key = $1 AND enabled = TRUE', [apiKey]);
  },
  async getByAgencyCode(agencyCode: string) {
    return query('SELECT * FROM ehr_api_keys WHERE agency_code = $1 ORDER BY created_at DESC', [agencyCode]);
  },
  async updateLastUsed(id: number) {
    return execute('UPDATE ehr_api_keys SET last_used_at = NOW() WHERE id = $1', [id]);
  },
  async insert(data: { api_key: string; agency_code: string; csb_name: string; ehr_system?: string }) {
    const result = await execute(
      `INSERT INTO ehr_api_keys (api_key, agency_code, csb_name, ehr_system)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [data.api_key, data.agency_code, data.csb_name, data.ehr_system || null]
    );
    return result.rows[0];
  },
};

// ============================================
// EHR Extraction Log Operations
// ============================================

export const ehrExtractionQueries = {
  async getByExtractionId(extractionId: string) {
    return queryOne('SELECT * FROM ehr_extractions WHERE extraction_id = $1', [extractionId]);
  },
  async getByAgencyCode(agencyCode: string, limit = 50) {
    return query(
      'SELECT * FROM ehr_extractions WHERE agency_code = $1 ORDER BY created_at DESC LIMIT $2',
      [agencyCode, limit]
    );
  },
  async insert(data: {
    extraction_id: string;
    api_key_id: number;
    agency_code: string;
    extraction_run_id?: string;
    total_records: number;
    accepted_records: number;
    rejected_records: number;
  }) {
    const result = await execute(
      `INSERT INTO ehr_extractions (
        extraction_id, api_key_id, agency_code, extraction_run_id,
        total_records, accepted_records, rejected_records
      ) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [data.extraction_id, data.api_key_id, data.agency_code, data.extraction_run_id || null,
       data.total_records, data.accepted_records, data.rejected_records]
    );
    return result.rows[0];
  },

  async getRecent(agencyCode: string, limit: number = 20) {
    return query(
      'SELECT * FROM ehr_extractions WHERE agency_code = $1 ORDER BY created_at DESC LIMIT $2',
      [agencyCode, limit]
    );
  },
};

// ============================================
// Customer Operations
// ============================================

export const customerQueries = {
  async getAll() {
    return query(`
      SELECT c.*, sa.name as agency_name, sa.code as agency_code, sa.full_name as agency_full_name,
             sa.state_code as agency_state_code, sa.agency_type
      FROM customers c
      JOIN state_agencies sa ON c.agency_id = sa.id
      WHERE c.active = TRUE
      ORDER BY c.name
    `);
  },
  async getById(id: number) {
    return queryOne(`
      SELECT c.*, sa.name as agency_name, sa.code as agency_code, sa.full_name as agency_full_name,
             sa.state_code as agency_state_code, sa.agency_type
      FROM customers c
      JOIN state_agencies sa ON c.agency_id = sa.id
      WHERE c.id = $1
    `, [id]);
  },
  async getByCode(code: string) {
    return queryOne(`
      SELECT c.*, sa.name as agency_name, sa.code as agency_code, sa.full_name as agency_full_name,
             sa.state_code as agency_state_code, sa.agency_type
      FROM customers c
      JOIN state_agencies sa ON c.agency_id = sa.id
      WHERE c.code = $1
    `, [code]);
  },
  async getByAgencyId(agencyId: number) {
    return queryOne(`
      SELECT c.*, sa.name as agency_name, sa.code as agency_code, sa.full_name as agency_full_name,
             sa.state_code as agency_state_code, sa.agency_type
      FROM customers c
      JOIN state_agencies sa ON c.agency_id = sa.id
      WHERE c.agency_id = $1 AND c.active = TRUE
    `, [agencyId]);
  },
  async getByAgencyReportingCode(reportingCode: string) {
    return queryOne(`
      SELECT c.*, sa.name as agency_name, sa.code as agency_code, sa.full_name as agency_full_name,
             sa.state_code as agency_state_code, sa.agency_type
      FROM customers c
      JOIN state_agencies sa ON c.agency_id = sa.id
      WHERE c.agency_reporting_code = $1 AND c.active = TRUE
    `, [reportingCode]);
  },
};

// ============================================
// Submission Type Operations
// ============================================

export const submissionTypeQueries = {
  async getByCustomerId(customerId: number) {
    return query(`
      SELECT * FROM customer_submission_types
      WHERE customer_id = $1 AND active = TRUE
      ORDER BY sort_order, submission_type
    `, [customerId]);
  },
  async getByCustomerAndType(customerId: number, submissionType: string) {
    return queryOne(`
      SELECT * FROM customer_submission_types
      WHERE customer_id = $1 AND submission_type = $2 AND active = TRUE
    `, [customerId, submissionType]);
  },
};

// ============================================
// Validation Rule Operations (DB-Driven)
// ============================================

export const validationRuleQueries = {
  async getActiveByAgency(agencyId: number) {
    return query(
      'SELECT * FROM validation_rules WHERE agency_id = $1 AND active = TRUE ORDER BY rule_type, rule_code',
      [agencyId]
    );
  },
  async getByFieldAndAgency(agencyId: number, fieldName: string) {
    return query(
      'SELECT * FROM validation_rules WHERE agency_id = $1 AND field_name = $2 AND active = TRUE ORDER BY rule_type',
      [agencyId, fieldName]
    );
  },
  async getRequiredFieldRules(agencyId: number, messageType?: string) {
    if (messageType) {
      return query(
        `SELECT * FROM validation_rules
         WHERE agency_id = $1 AND rule_type = 'required_field' AND active = TRUE
         AND (applies_to_message_types IS NULL OR $2 = ANY(applies_to_message_types))
         ORDER BY rule_code`,
        [agencyId, messageType]
      );
    }
    return query(
      `SELECT * FROM validation_rules
       WHERE agency_id = $1 AND rule_type = 'required_field' AND active = TRUE
       ORDER BY rule_code`,
      [agencyId]
    );
  },
  async getCodeTableRules(agencyId: number) {
    return query(
      `SELECT * FROM validation_rules
       WHERE agency_id = $1 AND rule_type = 'code_table' AND active = TRUE
       ORDER BY rule_code`,
      [agencyId]
    );
  },
  async getFormatRules(agencyId: number) {
    return query(
      `SELECT * FROM validation_rules
       WHERE agency_id = $1 AND rule_type IN ('format', 'custom') AND active = TRUE
       ORDER BY rule_code`,
      [agencyId]
    );
  },
  async getDateRules(agencyId: number) {
    return query(
      `SELECT * FROM validation_rules
       WHERE agency_id = $1 AND rule_type = 'date' AND active = TRUE
       ORDER BY rule_code`,
      [agencyId]
    );
  },
  async getCrossFieldRules(agencyId: number) {
    return query(
      `SELECT * FROM validation_rules
       WHERE agency_id = $1 AND rule_type IN ('cross_field', 'custom') AND active = TRUE
       ORDER BY rule_code`,
      [agencyId]
    );
  },
  async getByRuleCode(agencyId: number, ruleCode: string) {
    return queryOne(
      'SELECT * FROM validation_rules WHERE agency_id = $1 AND rule_code = $2',
      [agencyId, ruleCode]
    );
  },
};

// ============================================
// Code Table Operations (DB-Driven Lookups)
// ============================================

export const codeTableQueries = {
  async getByAgencyAndName(agencyId: number, tableName: string) {
    return queryOne(
      'SELECT * FROM agency_code_tables WHERE agency_id = $1 AND table_name = $2',
      [agencyId, tableName]
    );
  },
  async getValuesByAgencyAndTable(agencyId: number, tableName: string) {
    return query(`
      SELECT acv.code, acv.description, acv.display_text, acv.sort_order
      FROM agency_code_values acv
      JOIN agency_code_tables act ON acv.code_table_id = act.id
      WHERE act.agency_id = $1 AND act.table_name = $2 AND acv.active = TRUE
      ORDER BY acv.sort_order
    `, [agencyId, tableName]);
  },
  async getAllTablesForAgency(agencyId: number) {
    return query(
      'SELECT * FROM agency_code_tables WHERE agency_id = $1 ORDER BY table_name',
      [agencyId]
    );
  },
  async getAllValuesForAgency(agencyId: number) {
    return query(`
      SELECT act.table_name, acv.code, acv.description, acv.display_text, acv.sort_order
      FROM agency_code_values acv
      JOIN agency_code_tables act ON acv.code_table_id = act.id
      WHERE act.agency_id = $1 AND acv.active = TRUE
      ORDER BY act.table_name, acv.sort_order
    `, [agencyId]);
  },
  async getValidCodes(agencyId: number, tableName: string) {
    return query(`
      SELECT acv.code
      FROM agency_code_values acv
      JOIN agency_code_tables act ON acv.code_table_id = act.id
      WHERE act.agency_id = $1 AND act.table_name = $2 AND acv.active = TRUE
    `, [agencyId, tableName]);
  },
};

// ============================================
// Submission Config Operations
// ============================================

export const submissionConfigQueries = {
  async getByAgencyId(agencyId: number) {
    return query(
      'SELECT * FROM submission_configs WHERE agency_id = $1 AND active = TRUE ORDER BY format_type',
      [agencyId]
    );
  },
  async getByAgencyAndFormat(agencyId: number, formatType: string) {
    return queryOne(
      'SELECT * FROM submission_configs WHERE agency_id = $1 AND format_type = $2 AND active = TRUE',
      [agencyId, formatType]
    );
  },
};

// ============================================
// Customer-Scoped Query Variants
// ============================================

export const customerScopedQueries = {
  // Patient queries scoped by customer
  async getPatientsByCustomer(customerId: number) {
    return query('SELECT * FROM patients WHERE customer_id = $1 ORDER BY created_at DESC', [customerId]);
  },
  async getPatientCountByCustomer(customerId: number) {
    const result = await queryOne<{ count: string }>('SELECT COUNT(*) as count FROM patients WHERE customer_id = $1', [customerId]);
    return parseInt(result?.count || '0');
  },

  // Batch queries scoped by customer
  async getBatchesByCustomer(customerId: number) {
    return query('SELECT * FROM batches WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 50', [customerId]);
  },

  // Rejection queue scoped by customer
  async getRejectionsByCustomer(customerId: number) {
    return query(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.customer_id = $1
      ORDER BY r.priority DESC, r.created_at DESC
    `, [customerId]);
  },
  async getPendingRejectionsByCustomer(customerId: number) {
    return query(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.customer_id = $1 AND r.status = 'pending'
      ORDER BY r.priority DESC, r.created_at DESC
    `, [customerId]);
  },

  // Pipeline logs scoped by customer
  async getLogsByCustomer(customerId: number) {
    return query(
      'SELECT * FROM pipeline_logs WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 500',
      [customerId]
    );
  },

  // Dashboard stats scoped by customer
  async getStatsByCustomer(customerId: number) {
    return queryOne(`
      SELECT
        (SELECT COUNT(*) FROM patients WHERE customer_id = $1) as total_patients,
        (SELECT COUNT(*) FROM batches WHERE customer_id = $1) as total_batches,
        (SELECT COUNT(*) FROM rejection_queue WHERE customer_id = $1 AND status = 'pending') as pending_rejections,
        (SELECT COUNT(*) FROM pipeline_logs WHERE customer_id = $1 AND level IN ('error', 'fatal')
          AND created_at > NOW() - INTERVAL '24 hours') as recent_errors
    `, [customerId]);
  },
};

// ============================================
// Field Metadata Operations (field_catalog + ehr_field_mappings + agency_field_mappings)
// ============================================

export const fieldMetadataQueries = {
  /** Get EHR field mappings joined with field_catalog for a given EHR system and source type */
  async getEhrFieldMappings(ehrSystem: string, sourceType: string = 'api') {
    return query(
      `SELECT
        efm.source_field_name,
        fc.pryzma_table,
        fc.pryzma_column,
        fc.validation_key,
        fc.data_type,
        fc.hl7_segment,
        fc.code_table_name,
        efm.transform_fn
      FROM ehr_field_mappings efm
      JOIN field_catalog fc ON efm.field_catalog_id = fc.id
      WHERE efm.ehr_system = $1
        AND efm.source_type = $2
        AND efm.active = TRUE
        AND fc.active = TRUE
      ORDER BY fc.pryzma_table, fc.pryzma_column`,
      [ehrSystem, sourceType]
    );
  },

  /** Get agency field mappings for a segment, ordered by field_position */
  async getAgencySegmentFields(agencyId: number, targetFormat: string, targetSegment: string) {
    return query(
      `SELECT
        afm.target_segment,
        afm.field_position,
        afm.target_field_name,
        fc.pryzma_table,
        fc.pryzma_column,
        fc.validation_key,
        fc.data_type,
        afm.default_value,
        afm.format_fn
      FROM agency_field_mappings afm
      JOIN field_catalog fc ON afm.field_catalog_id = fc.id
      WHERE afm.agency_id = $1
        AND afm.target_format = $2
        AND afm.target_segment = $3
        AND afm.active = TRUE
        AND fc.active = TRUE
      ORDER BY afm.field_position`,
      [agencyId, targetFormat, targetSegment]
    );
  },

  /** Get all validation_key mappings from field_catalog (for building RecordToValidate) */
  async getValidationKeyMap() {
    return query(
      `SELECT pryzma_table, pryzma_column, validation_key
      FROM field_catalog
      WHERE validation_key IS NOT NULL
        AND active = TRUE
      ORDER BY pryzma_table, pryzma_column`,
      []
    );
  },
};

// ============================================
// User Queries (Keith Issue 2 - Users & Audit Trail)
// ============================================

export const userQueries = {
  async getAll() {
    return query('SELECT * FROM users WHERE active = TRUE ORDER BY name');
  },
  async getById(id: number) {
    return queryOne('SELECT * FROM users WHERE id = $1', [id]);
  },
  async getByEmail(email: string) {
    return queryOne('SELECT * FROM users WHERE email = $1', [email]);
  },
  async getByCustomer(customerId: number) {
    return query('SELECT * FROM users WHERE customer_id = $1 AND active = TRUE ORDER BY name', [customerId]);
  },
  async insert(data: { email: string; name: string; role: string; customer_id?: number }) {
    return queryOne(
      `INSERT INTO users (email, name, role, customer_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, customer_id = EXCLUDED.customer_id, updated_at = NOW()
       RETURNING *`,
      [data.email, data.name, data.role, data.customer_id || null]
    );
  },
};

// ============================================
// Hold Queue Queries (Migration 013 - Submission Hold Queue)
// ============================================

export const holdQueueQueries = {

  /**
   * List held messages for the Pending UI.
   * Joins to patients, visits, hl7_messages for display columns.
   * Filters by customer_id (from useRole context) and optional status/date/message type.
   */
  async listPending(filters: {
    customer_id: number;
    hold_status?: string;
    message_type?: string;
    date_from?: string;
    date_to?: string;
    hold_expiring_within_days?: number;
    validation_status?: string;
    document_gate?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }) {
    const conditions: string[] = ['shq.customer_id = $1'];
    const params: any[] = [filters.customer_id];
    let paramIndex = 2;

    if (filters.hold_status) {
      conditions.push(`shq.hold_status = $${paramIndex}`);
      params.push(filters.hold_status);
      paramIndex++;
    } else {
      // Default: show active holds only
      conditions.push(`shq.hold_status NOT IN ('submitted', 'cancelled')`);
    }

    if (filters.message_type) {
      conditions.push(`m.message_type = $${paramIndex}`);
      params.push(filters.message_type);
      paramIndex++;
    }

    if (filters.date_from) {
      conditions.push(`shq.record_date >= $${paramIndex}`);
      params.push(filters.date_from);
      paramIndex++;
    }

    if (filters.date_to) {
      conditions.push(`shq.record_date <= $${paramIndex}`);
      params.push(filters.date_to);
      paramIndex++;
    }

    if (filters.hold_expiring_within_days !== undefined) {
      conditions.push(`shq.hold_until <= NOW() + INTERVAL '1 day' * $${paramIndex}`);
      params.push(filters.hold_expiring_within_days);
      paramIndex++;
    }

    if (filters.validation_status === 'passed') {
      conditions.push('shq.validation_passed = TRUE');
    } else if (filters.validation_status === 'failed') {
      conditions.push('shq.validation_passed = FALSE');
    }

    if (filters.document_gate === 'locked') {
      conditions.push('(shq.document_required = FALSE OR shq.document_locked_at IS NOT NULL)');
    } else if (filters.document_gate === 'pending') {
      conditions.push('shq.document_required = TRUE AND shq.document_locked_at IS NULL');
    }

    if (filters.search) {
      conditions.push(`(
        p.consumer_id ILIKE $${paramIndex}
        OR p.first_name ILIKE $${paramIndex}
        OR p.last_name ILIKE $${paramIndex}
        OR m.message_control_id ILIKE $${paramIndex}
      )`);
      params.push(`%${filters.search}%`);
      paramIndex++;
    }

    const limit = filters.limit || 50;
    const offset = filters.offset || 0;

    const rows = await query(`
      SELECT
        shq.id,
        shq.message_id,
        shq.patient_id,
        shq.visit_id,
        shq.customer_id,
        shq.hold_status,
        shq.entered_hold_at,
        shq.hold_until,
        shq.released_at,
        shq.release_type,
        shq.validation_passed,
        shq.validation_errors_json,
        shq.document_required,
        shq.document_locked_at,
        shq.flag_reason,
        shq.flagged_at,
        shq.flagged_by,
        shq.extend_count,
        shq.record_date,
        shq.created_at,
        shq.updated_at,
        -- Patient columns
        p.consumer_id,
        p.first_name,
        p.last_name,
        -- Message columns
        m.message_control_id,
        m.message_type,
        m.hl7_content,
        m.status AS message_status,
        -- Visit columns
        pv.visit_number,
        pv.admission_date,
        pv.discharge_date
      FROM submission_hold_queue shq
      JOIN patients p ON shq.patient_id = p.id
      LEFT JOIN hl7_messages m ON shq.message_id = m.id
      JOIN patient_visits pv ON shq.visit_id = pv.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY shq.record_date DESC, p.last_name, p.first_name, m.message_type
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `, [...params, limit, offset]);

    // Get total count for pagination
    const countResult = await queryOne<{ count: string }>(`
      SELECT COUNT(*) as count
      FROM submission_hold_queue shq
      JOIN patients p ON shq.patient_id = p.id
      LEFT JOIN hl7_messages m ON shq.message_id = m.id
      JOIN patient_visits pv ON shq.visit_id = pv.id
      WHERE ${conditions.join(' AND ')}
    `, params);

    return {
      records: rows,
      total: parseInt(countResult?.count || '0', 10),
      limit,
      offset,
    };
  },

  /**
   * Get a single hold queue entry with full message details (for detail drawer).
   */
  async getById(id: number) {
    return queryOne(`
      SELECT
        shq.*,
        p.consumer_id, p.first_name, p.last_name, p.date_of_birth,
        p.gender_code, p.race_code, p.ssn, p.street_address, p.city, p.state, p.zip_code,
        m.message_control_id, m.message_type, m.hl7_content, m.status AS message_status,
        pv.visit_number, pv.admission_date, pv.discharge_date, pv.patient_class
      FROM submission_hold_queue shq
      JOIN patients p ON shq.patient_id = p.id
      LEFT JOIN hl7_messages m ON shq.message_id = m.id
      JOIN patient_visits pv ON shq.visit_id = pv.id
      WHERE shq.id = $1
    `, [id]);
  },

  /**
   * Release a message — sets status to 'manually_released', eligible for next submission.
   */
  async release(id: number, releasedBy: string) {
    return execute(`
      UPDATE submission_hold_queue
      SET hold_status = 'manually_released',
          released_at = NOW(),
          release_type = 'manual',
          released_by = $2
      WHERE id = $1
        AND hold_status IN ('holding', 'awaiting_document')
    `, [id, releasedBy]);
  },

  /**
   * Release all messages for a patient on a specific date (group release).
   */
  async releaseGroup(patientId: number, recordDate: string, customerId: number, releasedBy: string) {
    return execute(`
      UPDATE submission_hold_queue
      SET hold_status = 'manually_released',
          released_at = NOW(),
          release_type = 'manual',
          released_by = $4
      WHERE patient_id = $1
        AND record_date = $2
        AND customer_id = $3
        AND hold_status IN ('holding', 'awaiting_document')
    `, [patientId, recordDate, customerId, releasedBy]);
  },

  /**
   * Bulk release all clean, eligible records for a customer.
   * "Clean" = validation_passed = TRUE, no unresolved FATAL errors,
   * currently in 'holding' status (not awaiting_document, flagged, etc.).
   */
  async bulkReleaseClean(customerId: number, releasedBy: string) {
    return execute(`
      UPDATE submission_hold_queue
      SET hold_status = 'manually_released',
          released_at = NOW(),
          release_type = 'manual',
          released_by = $2,
          updated_at = NOW()
      WHERE customer_id = $1
        AND hold_status = 'holding'
        AND validation_passed = TRUE
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(validation_errors_json) AS err
          WHERE err->>'severity' = 'FATAL'
        )
    `, [customerId, releasedBy]);
  },

  /**
   * Extend a hold — resets hold_until to NOW() + N days, increments extend_count.
   * Preserves original_hold_until on first extension.
   */
  async extend(id: number, days: number, extendedBy: string) {
    return execute(`
      UPDATE submission_hold_queue
      SET hold_until = NOW() + INTERVAL '1 day' * $2,
          original_hold_until = COALESCE(original_hold_until, hold_until),
          extend_count = extend_count + 1,
          last_extended_at = NOW(),
          last_extended_by = $3
      WHERE id = $1
        AND hold_status IN ('holding', 'awaiting_document')
    `, [id, days, extendedBy]);
  },

  /**
   * Flag for review — manual rejection, routes to NextGen via ACK pathway.
   */
  async flag(id: number, reason: string, flaggedBy: string) {
    return execute(`
      UPDATE submission_hold_queue
      SET hold_status = 'flagged_for_review',
          flag_reason = $2,
          flagged_at = NOW(),
          flagged_by = $3
      WHERE id = $1
        AND hold_status IN ('holding', 'awaiting_document')
    `, [id, reason, flaggedBy]);
  },

  /**
   * Insert a new hold queue entry.
   * Called at preflight time (before HL7 is built) — message_id is optional per migration 017.
   * Called again by the pipeline to populate message_id / message_type after HL7 is built.
   */
  async insert(data: {
    message_id?: number | null;
    patient_id: number;
    visit_id: number;
    customer_id: number;
    hold_until: string;
    record_date: string;
    validation_passed: boolean;
    validation_errors_json?: any;
    document_required: boolean;
    message_type?: string | null;
    preflight_batch_id?: number | null;
  }) {
    const holdStatus = data.document_required ? 'awaiting_document' : 'holding';
    return queryOne(`
      INSERT INTO submission_hold_queue (
        message_id, patient_id, visit_id, customer_id,
        hold_status, hold_until, record_date,
        validation_passed, validation_errors_json,
        document_required, message_type, preflight_batch_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (patient_id, visit_id) WHERE hold_status NOT IN ('submitted', 'cancelled')
      DO UPDATE SET
        message_id = COALESCE(EXCLUDED.message_id, submission_hold_queue.message_id),
        hold_until = EXCLUDED.hold_until,
        validation_passed = EXCLUDED.validation_passed,
        validation_errors_json = EXCLUDED.validation_errors_json,
        message_type = COALESCE(EXCLUDED.message_type, submission_hold_queue.message_type),
        preflight_batch_id = COALESCE(EXCLUDED.preflight_batch_id, submission_hold_queue.preflight_batch_id),
        updated_at = NOW()
      RETURNING *
    `, [
      data.message_id ?? null, data.patient_id, data.visit_id, data.customer_id,
      holdStatus, data.hold_until, data.record_date,
      data.validation_passed, data.validation_errors_json ? JSON.stringify(data.validation_errors_json) : null,
      data.document_required, data.message_type ?? null, data.preflight_batch_id ?? null,
    ]);
  },

  /**
   * Mark document gate as satisfied (called when a locked encounter doc is received).
   */
  async satisfyDocumentGate(messageId: number) {
    return execute(`
      UPDATE submission_hold_queue
      SET document_locked_at = NOW(),
          hold_status = CASE
            WHEN hold_status = 'awaiting_document' THEN 'holding'
            ELSE hold_status
          END
      WHERE message_id = $1
        AND document_required = TRUE
        AND document_locked_at IS NULL
    `, [messageId]);
  },

  /**
   * Auto-release eligible records (called by pipeline scheduler).
   * Returns count of records released.
   */
  async autoRelease(customerId: number) {
    const result = await execute(`
      UPDATE submission_hold_queue
      SET hold_status = 'auto_released',
          released_at = NOW(),
          release_type = 'auto',
          released_by = 'system'
      WHERE customer_id = $1
        AND hold_status = 'holding'
        AND hold_until <= NOW()
        AND validation_passed = TRUE
        AND (document_required = FALSE OR document_locked_at IS NOT NULL)
    `, [customerId]);
    return result.rowCount || 0;
  },

  /**
   * Mark records as submitted (called after pipeline builds and sends the batch).
   */
  async markSubmitted(ids: number[], batchId: number) {
    return execute(`
      UPDATE submission_hold_queue
      SET hold_status = 'submitted',
          submission_batch_id = $2,
          released_at = COALESCE(released_at, NOW()),
          release_type = COALESCE(release_type, 'auto')
      WHERE id = ANY($1)
    `, [ids, batchId]);
  },

  /**
   * List held messages grouped by patient for the Pending UI.
   * Returns one row per patient with aggregate stats (message count, error count, etc.).
   */
  async listGrouped(filters: {
    customer_id: number;
    hold_status?: string;
    message_type?: string;
    date_from?: string;
    date_to?: string;
    hold_expiring_within_days?: number;
    validation_status?: string;
    document_gate?: string;
    search?: string;
    sort_by?: string;
    sort_dir?: 'asc' | 'desc';
    sort2_by?: string;
    sort2_dir?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
  }) {
    const conditions: string[] = ['shq.customer_id = $1'];
    const params: any[] = [filters.customer_id];
    let paramIndex = 2;

    if (filters.hold_status) {
      conditions.push(`shq.hold_status = $${paramIndex}`);
      params.push(filters.hold_status);
      paramIndex++;
    } else {
      conditions.push(`shq.hold_status NOT IN ('submitted', 'cancelled')`);
    }

    if (filters.message_type) {
      conditions.push(`m.message_type = $${paramIndex}`);
      params.push(filters.message_type);
      paramIndex++;
    }

    if (filters.date_from) {
      conditions.push(`shq.record_date >= $${paramIndex}`);
      params.push(filters.date_from);
      paramIndex++;
    }

    if (filters.date_to) {
      conditions.push(`shq.record_date <= $${paramIndex}`);
      params.push(filters.date_to);
      paramIndex++;
    }

    if (filters.hold_expiring_within_days !== undefined) {
      conditions.push(`shq.hold_until <= NOW() + INTERVAL '1 day' * $${paramIndex}`);
      params.push(filters.hold_expiring_within_days);
      paramIndex++;
    }

    if (filters.validation_status === 'passed') {
      conditions.push('shq.validation_passed = TRUE');
    } else if (filters.validation_status === 'failed') {
      conditions.push('shq.validation_passed = FALSE');
    }

    if (filters.document_gate === 'locked') {
      conditions.push('(shq.document_required = FALSE OR shq.document_locked_at IS NOT NULL)');
    } else if (filters.document_gate === 'pending') {
      conditions.push('shq.document_required = TRUE AND shq.document_locked_at IS NULL');
    }

    if (filters.search) {
      conditions.push(`(
        p.consumer_id ILIKE $${paramIndex}
        OR p.first_name ILIKE $${paramIndex}
        OR p.last_name ILIKE $${paramIndex}
        OR m.message_control_id ILIKE $${paramIndex}
      )`);
      params.push(`%${filters.search}%`);
      paramIndex++;
    }

    const limit = filters.limit || 50;
    const offset = filters.offset || 0;

    // Sort mapping
    const SORT_MAP: Record<string, string> = {
      patient_name: 'p.last_name',
      consumer_id: 'p.consumer_id',
      date: 'MIN(shq.record_date)',
      hold_until: 'MIN(shq.hold_until)',
      error_count: 'SUM(CASE WHEN shq.validation_passed = FALSE THEN 1 ELSE 0 END)',
      message_count: 'COUNT(*)',
      status: "MIN(CASE shq.hold_status WHEN 'awaiting_document' THEN 1 WHEN 'flagged_for_review' THEN 2 WHEN 'holding' THEN 3 WHEN 'manually_released' THEN 4 ELSE 5 END)",
    };

    let orderClause = 'p.last_name ASC, p.first_name ASC';
    if (filters.sort_by && SORT_MAP[filters.sort_by]) {
      const dir1 = filters.sort_dir === 'desc' ? 'DESC' : 'ASC';
      orderClause = `${SORT_MAP[filters.sort_by]} ${dir1}`;
      if (filters.sort2_by && SORT_MAP[filters.sort2_by]) {
        const dir2 = filters.sort2_dir === 'desc' ? 'DESC' : 'ASC';
        orderClause += `, ${SORT_MAP[filters.sort2_by]} ${dir2}`;
      }
    }

    const whereClause = conditions.join(' AND ');

    const groups = await query(`
      SELECT
        p.id AS patient_id,
        p.first_name,
        p.last_name,
        p.consumer_id,
        COUNT(*) AS message_count,
        MIN(shq.record_date) AS earliest_date,
        MAX(shq.record_date) AS latest_date,
        MIN(shq.hold_until) AS earliest_hold_until,
        MAX(shq.hold_until) AS latest_hold_until,
        SUM(CASE WHEN shq.validation_passed = FALSE THEN 1 ELSE 0 END) AS error_count,
        SUM(CASE WHEN shq.validation_passed = TRUE AND shq.validation_errors_json IS NOT NULL
            AND shq.validation_errors_json::text != '[]' AND shq.validation_errors_json::text != 'null'
            THEN 1 ELSE 0 END) AS warning_count,
        SUM(CASE WHEN shq.document_required = TRUE AND shq.document_locked_at IS NULL THEN 1 ELSE 0 END) AS doc_pending_count,
        MIN(CASE shq.hold_status
          WHEN 'awaiting_document' THEN 1
          WHEN 'flagged_for_review' THEN 2
          WHEN 'holding' THEN 3
          WHEN 'manually_released' THEN 4
          ELSE 5
        END) AS status_priority,
        MAX(shq.preflight_batch_id) AS preflight_batch_id,
        (ARRAY_AGG(m.message_type ORDER BY m.message_type))[1] AS primary_message_type
      FROM submission_hold_queue shq
      JOIN patients p ON shq.patient_id = p.id
      LEFT JOIN hl7_messages m ON shq.message_id = m.id
      WHERE ${whereClause}
      GROUP BY p.id, p.first_name, p.last_name, p.consumer_id
      ORDER BY ${orderClause}
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `, [...params, limit, offset]);

    // Total distinct patients for pagination
    const countResult = await queryOne<{ count: string }>(`
      SELECT COUNT(DISTINCT p.id) AS count
      FROM submission_hold_queue shq
      JOIN patients p ON shq.patient_id = p.id
      LEFT JOIN hl7_messages m ON shq.message_id = m.id
      WHERE ${whereClause}
    `, params);

    // Total messages (across all groups, not just this page)
    const msgCountResult = await queryOne<{ count: string }>(`
      SELECT COUNT(*) AS count
      FROM submission_hold_queue shq
      JOIN patients p ON shq.patient_id = p.id
      LEFT JOIN hl7_messages m ON shq.message_id = m.id
      WHERE ${whereClause}
    `, params);

    return {
      groups,
      total_groups: parseInt(countResult?.count || '0', 10),
      total_messages: parseInt(msgCountResult?.count || '0', 10),
      limit,
      offset,
    };
  },

  /**
   * Get individual messages for a specific patient (group expand).
   * Returns all held messages for the given patient + customer.
   */
  async getGroupMessages(patientId: number, customerId: number) {
    return query(`
      SELECT
        shq.id,
        shq.message_id,
        shq.patient_id,
        shq.visit_id,
        shq.customer_id,
        shq.hold_status,
        shq.entered_hold_at,
        shq.hold_until,
        shq.released_at,
        shq.release_type,
        shq.validation_passed,
        shq.validation_errors_json,
        shq.document_required,
        shq.document_locked_at,
        shq.flag_reason,
        shq.flagged_at,
        shq.flagged_by,
        shq.extend_count,
        shq.record_date,
        shq.preflight_batch_id,
        shq.created_at,
        shq.updated_at,
        p.consumer_id,
        p.first_name,
        p.last_name,
        m.message_control_id,
        m.message_type,
        m.status AS message_status,
        pv.visit_number,
        pv.admission_date,
        pv.discharge_date
      FROM submission_hold_queue shq
      JOIN patients p ON shq.patient_id = p.id
      LEFT JOIN hl7_messages m ON shq.message_id = m.id
      JOIN patient_visits pv ON shq.visit_id = pv.id
      WHERE shq.patient_id = $1
        AND shq.customer_id = $2
        AND shq.hold_status NOT IN ('submitted', 'cancelled')
      ORDER BY m.message_type, shq.record_date DESC
    `, [patientId, customerId]);
  },

  /**
   * Summary counts for the Pending UI header (grouped by status).
   */
  async getSummary(customerId: number) {
    return query<{ hold_status: string; count: string }>(`
      SELECT hold_status, COUNT(*) as count
      FROM submission_hold_queue
      WHERE customer_id = $1
        AND hold_status NOT IN ('submitted', 'cancelled')
      GROUP BY hold_status
      ORDER BY hold_status
    `, [customerId]);
  },

  /**
   * Fetch preflight validation errors for a specific visit in a given preflight batch.
   * Used by the detail drawer (/api/pending/[id]) to show per-field error breakdown.
   */
  async getPreflightErrors(preflightBatchId: number, visitId: number) {
    return query<{
      id: number;
      error_code: string;
      error_field: string | null;
      error_segment: string | null;
      error_message: string;
      original_value: string | null;
      valid_values_json: string | null;
      fixed_value: string | null;
      fixed_at: string | null;
      status: string;
      priority: number;
    }>(`
      SELECT
        preflight_error_status.id,
        preflight_error_status.error_code,
        preflight_error_status.error_field,
        preflight_error_status.error_segment,
        preflight_error_status.error_message,
        preflight_error_status.original_value,
        preflight_error_status.valid_values_json,
        preflight_error_status.fixed_value,
        preflight_error_status.fixed_at::text AS fixed_at,
        preflight_error_status.status,
        preflight_error_status.priority
      FROM preflight_error_status
      WHERE preflight_error_status.preflight_batch_id = $1
        AND preflight_error_status.visit_id = $2
      ORDER BY preflight_error_status.priority DESC, preflight_error_status.error_code
    `, [preflightBatchId, visitId]);
  },

  /**
   * Get released records ready for batch submission.
   * Joins to patients/visits/zaa for full record data.
   * Enforces fatal error gate: excludes records with unresolved FATAL errors.
   */
  async getReleasedForSubmission(customerId: number) {
    return query(`
      SELECT
        shq.id AS hold_queue_id,
        p.id AS patient_id,
        v.id AS visit_id,
        p.consumer_id,
        p.first_name,
        p.last_name,
        p.middle_name,
        p.date_of_birth,
        p.gender_code,
        p.race_code,
        p.hispanic_origin_code,
        p.military_status,
        p.ssn,
        p.street_address,
        p.city,
        p.state,
        p.zip_code,
        p.county_fips,
        p.phone,
        p.email,
        v.visit_number,
        v.patient_class,
        v.referral_source_code,
        v.admission_date,
        v.discharge_date,
        v.discharge_status,
        COALESCE(shq.message_type, v.message_type) AS message_type,
        z.type_of_residence,
        z.school_attendance,
        z.education_level,
        z.employment_status,
        z.prior_episodes,
        z.drug_type_primary,
        z.method_primary,
        z.frequency_primary,
        z.age_first_use_primary,
        z.drug_type_secondary,
        z.method_secondary,
        z.frequency_secondary,
        z.age_first_use_secondary,
        z.drug_type_tertiary,
        z.method_tertiary,
        z.frequency_tertiary,
        z.age_first_use_tertiary,
        z.pregnant_status,
        z.gender_identity,
        z.smi_sed_status,
        z.independent_living_status,
        z.first_available_appointment,
        z.system_transaction_type,
        z.client_transaction_type,
        z.discharge_client_transaction_type,
        z.arrests_prior_30_days,
        z.social_connectedness,
        z.female_with_dependent_children,
        z.assessment_columbia_date,
        z.assessment_columbia_value,
        z.assessment_bmi_date,
        z.assessment_bmi_value,
        z.assessment_bmi_followup_date,
        z.assessment_bmi_followup_value,
        z.assessment_phq9_date,
        z.assessment_phq9_value,
        z.assessment_same_day_access_date,
        z.assessment_same_day_access_value,
        z.assessment_first_appt_offered_date,
        z.assessment_first_appt_offered_value,
        z.assessment_primary_care_date,
        z.assessment_primary_care_value,
        z.assessment_antipsychotic_date,
        z.assessment_antipsychotic_value,
        z.assessment_metabolic_date,
        z.assessment_metabolic_value,
        z.assessment_dla20_date,
        z.assessment_dla20_value,
        z.assessment_referral_dest_date,
        z.assessment_referral_dest_value,
        z.assessment_tuberculosis_date,
        z.assessment_tuberculosis_value
      FROM submission_hold_queue shq
      JOIN patients p ON shq.patient_id = p.id
      JOIN patient_visits v ON shq.visit_id = v.id
      LEFT JOIN zaa_segments z ON v.id = z.visit_id
      WHERE shq.customer_id = $1
        AND shq.hold_status IN ('manually_released', 'auto_released')
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(shq.validation_errors_json) AS err
          WHERE err->>'severity' = 'FATAL'
        )
      ORDER BY shq.released_at ASC
    `, [customerId]);
  },

  /**
   * Lightweight count of released records ready for submission (for confirmation modal).
   */
  async getReleasedCount(customerId: number) {
    return queryOne<{ total: string; manually_released: string; auto_released: string }>(`
      SELECT
        COUNT(*) FILTER (WHERE hold_status IN ('manually_released', 'auto_released')
          AND NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(validation_errors_json) AS err
            WHERE err->>'severity' = 'FATAL'
          )
        ) AS total,
        COUNT(*) FILTER (WHERE hold_status = 'manually_released') AS manually_released,
        COUNT(*) FILTER (WHERE hold_status = 'auto_released') AS auto_released
      FROM submission_hold_queue
      WHERE customer_id = $1
        AND hold_status IN ('manually_released', 'auto_released')
    `, [customerId]);
  },

  /**
   * Production mode: auto-release clean records from a specific preflight batch.
   * Bypasses hold timer. Fatal errors and document gate violations stay held.
   */
  async autoReleaseClean(customerId: number, preflightBatchId: number) {
    const result = await execute(`
      UPDATE submission_hold_queue
      SET hold_status = 'auto_released',
          released_at = NOW(),
          release_type = 'auto',
          released_by = 'system',
          updated_at = NOW()
      WHERE customer_id = $1
        AND preflight_batch_id = $2
        AND hold_status = 'holding'
        AND validation_passed = TRUE
        AND (document_required = FALSE OR document_locked_at IS NOT NULL)
    `, [customerId, preflightBatchId]);
    return result.rowCount || 0;
  },
};

// ============================================
// Pipeline Lock Queries (Migration 013 - Mutual Exclusion)
// ============================================

export const pipelineLockQueries = {

  /**
   * Acquire a lock. Returns the lock_token if successful, null if already held.
   * Expired locks are cleaned up automatically.
   */
  async acquire(lockName: string, customerId: number, lockedBy: string, durationMinutes: number = 30) {
    // Clean expired locks first
    await execute(`
      DELETE FROM pipeline_locks
      WHERE expires_at < NOW()
    `);

    // Try to insert (fails if lock already held for this customer)
    try {
      const result = await queryOne<{ lock_token: string }>(`
        INSERT INTO pipeline_locks (lock_name, customer_id, locked_by, expires_at)
        VALUES ($1, $2, $3, NOW() + INTERVAL '1 minute' * $4)
        RETURNING lock_token::text
      `, [lockName, customerId, lockedBy, durationMinutes]);
      return result?.lock_token || null;
    } catch (err: any) {
      // Unique constraint violation = lock already held
      if (err.code === '23505') return null;
      throw err;
    }
  },

  /**
   * Release a lock. Requires the lock_token for safety.
   */
  async release(lockName: string, customerId: number, lockToken: string) {
    const result = await execute(`
      DELETE FROM pipeline_locks
      WHERE lock_name = $1 AND customer_id = $2 AND lock_token = $3::uuid
    `, [lockName, customerId, lockToken]);
    return (result.rowCount || 0) > 0;
  },

  /**
   * Check if any conflicting lock is held (for 409 responses).
   */
  async isLocked(customerId: number, excludeLockName?: string) {
    const rows = await query<{ lock_name: string; locked_by: string; locked_at: string; expires_at: string }>(`
      SELECT lock_name, locked_by, locked_at::text, expires_at::text
      FROM pipeline_locks
      WHERE customer_id = $1
        AND expires_at > NOW()
        ${excludeLockName ? `AND lock_name != $2` : ''}
    `, excludeLockName ? [customerId, excludeLockName] : [customerId]);
    return rows.length > 0 ? rows : null;
  },
};

// ============================================
// Staging Queries (Migration 015 - NextGen Staging Tables)
// Supports the /api/sp/* routes that simulate NextGen's stored-procedure
// integration: SP writes to nextgen_staging_outbound, Pryzma reads and
// POSTs to /api/v1/extract, results are written to nextgen_staging_inbound.
// ============================================

export const stagingQueries = {

  /* ── Outbound (NextGen → Pryzma) ── */

  async getPendingOutbound() {
    return query<Record<string, unknown>>(
      `SELECT * FROM nextgen_staging_outbound WHERE status = 'pending' ORDER BY created_at ASC`
    );
  },

  async insertOutbound(row: Record<string, unknown>) {
    const cols = Object.keys(row);
    const vals = Object.values(row);
    const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
    return queryOne<{ id: number }>(
      `INSERT INTO nextgen_staging_outbound (${cols.join(', ')}) VALUES (${placeholders}) RETURNING id`,
      vals
    );
  },

  async updateOutboundStatus(id: number, status: string, errorMessage?: string) {
    return execute(
      `UPDATE nextgen_staging_outbound
       SET status = $2,
           error_message = COALESCE($3, error_message),
           sent_at = CASE WHEN $2 = 'sent' THEN NOW() ELSE sent_at END,
           updated_at = NOW()
       WHERE id = $1`,
      [id, status, errorMessage ?? null]
    );
  },

  async clearOutbound() {
    return execute(`TRUNCATE TABLE nextgen_staging_outbound RESTART IDENTITY`);
  },

  /* ── Inbound (Pryzma → NextGen) ── */

  async insertInbound(data: {
    consumer_id: string;
    visit_number?: string | null;
    message_type?: string | null;
    submission_status: string;
    error_field?: string | null;
    error_segment?: string | null;
    error_code?: string | null;
    error_message?: string | null;
    severity?: string | null;
    current_value?: string | null;
    valid_values?: string | null;
    batch_id?: number | null;
  }) {
    return queryOne<{ id: number }>(
      `INSERT INTO nextgen_staging_inbound (
         consumer_id, visit_number, message_type, submission_status,
         error_field, error_segment, error_code, error_message,
         severity, current_value, valid_values, batch_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING id`,
      [
        data.consumer_id, data.visit_number ?? null, data.message_type ?? null,
        data.submission_status, data.error_field ?? null, data.error_segment ?? null,
        data.error_code ?? null, data.error_message ?? null, data.severity ?? null,
        data.current_value ?? null, data.valid_values ?? null, data.batch_id ?? null,
      ]
    );
  },

  async getUnacknowledgedInbound() {
    return query<Record<string, unknown>>(
      `SELECT * FROM nextgen_staging_inbound WHERE acknowledged = FALSE ORDER BY created_at DESC`
    );
  },

  async acknowledgeInbound(id: number) {
    return execute(
      `UPDATE nextgen_staging_inbound
       SET acknowledged = TRUE, acknowledged_at = NOW()
       WHERE id = $1`,
      [id]
    );
  },

  async acknowledgeAll() {
    return execute(
      `UPDATE nextgen_staging_inbound
       SET acknowledged = TRUE, acknowledged_at = NOW()
       WHERE acknowledged = FALSE`
    );
  },

  async clearInbound() {
    return execute(`TRUNCATE TABLE nextgen_staging_inbound RESTART IDENTITY`);
  },

  /* ── Status summary ── */

  async getStatus() {
    const [outboundCounts, inboundCounts, lastRun] = await Promise.all([
      query<{ status: string; count: string }>(
        `SELECT status, COUNT(*) AS count FROM nextgen_staging_outbound GROUP BY status`
      ),
      queryOne<{ count: string }>(
        `SELECT COUNT(*) AS count FROM nextgen_staging_inbound WHERE acknowledged = FALSE`
      ),
      queryOne<{ sent_at: string }>(
        `SELECT MAX(sent_at)::text AS sent_at FROM nextgen_staging_outbound WHERE status = 'sent'`
      ),
    ]);

    const counts: Record<string, number> = {};
    for (const row of outboundCounts) {
      counts[row.status] = parseInt(row.count, 10);
    }

    return {
      pending_outbound: counts['pending'] ?? 0,
      processing_outbound: counts['processing'] ?? 0,
      sent_outbound: counts['sent'] ?? 0,
      error_outbound: counts['error'] ?? 0,
      unacknowledged_inbound: parseInt(inboundCounts?.count ?? '0', 10),
      last_run_at: lastRun?.sent_at ?? null,
    };
  },
};

// Default export for backward compatibility
export default {
  query,
  queryOne,
  execute,
  getDbPool,
  initializeDatabase,
};
