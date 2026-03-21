// Run database migrations via API
// POST /api/admin/run-migration
import { NextRequest, NextResponse } from 'next/server';
import { execute } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const { migration } = await request.json();

    const allowedMigrations = [
      '003_v21_spec_columns',
      '004_zbb_columns',
      '007_submission_status_view',
      '008_fix_zbb_columns',
      '009_fix_insurances_columns',
      '009_nextgen_timestamps_and_extraction_id',
      '010_submission_status_view_v2',
      '010_fix_customer_config',
      '011_users_and_audit_trail',
      '012_rule_dependencies',
      '013_v22_zaa_rename',
      '014_v22_expansion_columns',
    ];

    if (!migration || !allowedMigrations.includes(migration)) {
      return NextResponse.json(
        { success: false, error: `Invalid migration. Allowed: ${allowedMigrations.join(', ')}` },
        { status: 400 }
      );
    }

    console.log(`Running migration: ${migration}`);

    if (migration === '003_v21_spec_columns') {
      await execute(`ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS technical_impact TEXT`);
      await execute(`ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS implementation_notes TEXT`);
      await execute(`ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS change_category TEXT`);
      await execute(`CREATE INDEX IF NOT EXISTS idx_spec_changes_category ON spec_changes(change_category)`);
    }

    if (migration === '004_zbb_columns') {
      // Legacy — adds old wrong columns. Use 008_fix_zbb_columns instead.
      const zbbColumns = [
        'zbb_screening_status', 'zbb_screening_date', 'zbb_screening_location',
        'zbb_screener_name', 'zbb_screener_credentials', 'zbb_presenting_problem',
        'zbb_mental_health_history', 'zbb_substance_use_history', 'zbb_medical_conditions',
        'zbb_current_medications', 'zbb_risk_assessment', 'zbb_risk_factors',
        'zbb_protective_factors', 'zbb_recommended_level', 'zbb_recommended_services',
        'zbb_disposition'
      ];
      for (const col of zbbColumns) {
        const dataType = col === 'zbb_screening_date' ? 'DATE' : 'TEXT';
        await execute(`ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS ${col} ${dataType}`);
      }
      await execute(`CREATE INDEX IF NOT EXISTS idx_zaa_zbb_screening_status ON zaa_segments(zbb_screening_status)`);
    }

    if (migration === '007_submission_status_view') {
      await execute(`
        CREATE OR REPLACE VIEW submission_status AS
        SELECT
            p.consumer_id,
            pv.visit_number,
            pv.message_type,
            pv.admission_date,
            pv.discharge_date,
            CASE
                WHEN m.id IS NULL THEN 'never_sent'
                WHEN m.status = 'accepted' THEN 'accepted'
                WHEN m.status = 'rejected' THEN 'rejected'
                WHEN m.status = 'pending' THEN 'pending'
                ELSE 'unknown'
            END AS status,
            m.sent_at AS last_sent_at,
            m.ack_received_at,
            (
                SELECT string_agg(rq.error_code || ': ' || rq.error_description, '; ')
                FROM rejection_queue rq
                WHERE rq.visit_id = pv.id
                  AND rq.status IN ('open', 'pending')
            ) AS error_summary,
            (
                SELECT COUNT(*)::integer
                FROM rejection_queue rq2
                WHERE rq2.visit_id = pv.id
                  AND rq2.status IN ('open', 'pending')
            ) AS open_error_count,
            pv.updated_at AS visit_updated_at,
            GREATEST(pv.updated_at, COALESCE(m.updated_at, pv.updated_at)) AS updated_since,
            m.message_control_id
        FROM patients p
        JOIN patient_visits pv ON pv.patient_id = p.id
        LEFT JOIN LATERAL (
            SELECT msg.id, msg.status, msg.sent_at, msg.ack_received_at,
                   msg.updated_at, msg.message_control_id
            FROM hl7_messages msg
            WHERE msg.visit_id = pv.id
            ORDER BY msg.created_at DESC
            LIMIT 1
        ) m ON TRUE
      `);
    }

    if (migration === '008_fix_zbb_columns') {
      // Drop wrong columns from migration 004
      const wrongColumns = [
        'zbb_screening_status', 'zbb_screener_name', 'zbb_screener_credentials',
        'zbb_presenting_problem', 'zbb_mental_health_history', 'zbb_substance_use_history',
        'zbb_medical_conditions', 'zbb_current_medications', 'zbb_risk_assessment',
        'zbb_risk_factors', 'zbb_protective_factors', 'zbb_recommended_level',
        'zbb_recommended_services',
      ];
      for (const col of wrongColumns) {
        await execute(`ALTER TABLE zaa_segments DROP COLUMN IF EXISTS ${col}`);
      }
      await execute(`DROP INDEX IF EXISTS idx_zaa_zbb_screening_status`);

      // Ensure correct V2.1 spec columns
      const correctColumns: [string, string][] = [
        ['zbb_screening_date', 'DATE'],
        ['zbb_screening_location', 'TEXT'],
        ['zbb_referral_source', 'TEXT'],
        ['zbb_evaluating_csb', 'TEXT'],
        ['zbb_csb_of_residence', 'TEXT'],
        ['zbb_csb_contacted', 'TEXT'],
        ['zbb_reach_contacted', 'TEXT'],
        ['zbb_eco', 'TEXT'],
        ['zbb_disposition', 'TEXT'],
        ['zbb_currently_in_treatment', 'TEXT'],
        ['zbb_history_of_treatment', 'TEXT'],
        ['zbb_prescreener_diagnosis', 'TEXT'],
        ['zbb_prescreener_diagnosis_type', 'TEXT'],
        ['zbb_symptoms', 'TEXT'],
        ['zbb_capacity', 'TEXT'],
        ['zbb_preadmission_transaction_type', 'TEXT'],
      ];
      for (const [col, dataType] of correctColumns) {
        await execute(`ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS ${col} ${dataType}`);
      }
      await execute(`CREATE INDEX IF NOT EXISTS idx_zaa_zbb_screening_date ON zaa_segments(zbb_screening_date)`);
    }

    if (migration === '009_fix_insurances_columns') {
      await execute(`ALTER TABLE insurances ADD COLUMN IF NOT EXISTS plan_effective_date DATE`);
      await execute(`ALTER TABLE insurances ADD COLUMN IF NOT EXISTS plan_expiration_date DATE`);
    }

    if (migration === '009_nextgen_timestamps_and_extraction_id') {
      await execute(`ALTER TABLE patients ADD COLUMN IF NOT EXISTS ng_create_timestamp TIMESTAMPTZ NULL`);
      await execute(`ALTER TABLE patients ADD COLUMN IF NOT EXISTS ng_modify_timestamp TIMESTAMPTZ NULL`);
      await execute(`CREATE INDEX IF NOT EXISTS idx_patients_ng_modify_timestamp ON patients (ng_modify_timestamp) WHERE ng_modify_timestamp IS NOT NULL`);
      await execute(`ALTER TABLE patient_visits ADD COLUMN IF NOT EXISTS ng_create_timestamp TIMESTAMPTZ NULL`);
      await execute(`ALTER TABLE patient_visits ADD COLUMN IF NOT EXISTS ng_modify_timestamp TIMESTAMPTZ NULL`);
      await execute(`CREATE INDEX IF NOT EXISTS idx_patient_visits_ng_modify_timestamp ON patient_visits (ng_modify_timestamp) WHERE ng_modify_timestamp IS NOT NULL`);
      await execute(`ALTER TABLE patient_visits ADD COLUMN IF NOT EXISTS extraction_id TEXT NULL`);
      await execute(`CREATE INDEX IF NOT EXISTS idx_patient_visits_extraction_id ON patient_visits (extraction_id) WHERE extraction_id IS NOT NULL`);
    }

    if (migration === '010_submission_status_view_v2') {
      await execute(`DROP VIEW IF EXISTS submission_status`);
      await execute(`CREATE OR REPLACE VIEW submission_status AS
        SELECT
          p.consumer_id,
          p.id AS patient_id,
          pv.id AS visit_id,
          pv.visit_number,
          pv.message_type,
          pv.admission_date,
          pv.discharge_date,
          pv.extraction_id,
          CASE
            WHEN m.id IS NULL THEN 'never_sent'
            WHEN m.status = 'accepted' THEN 'accepted'
            WHEN m.status = 'rejected' THEN 'rejected'
            WHEN m.status = 'pending' THEN 'pending'
            ELSE 'unknown'
          END AS submission_status,
          m.sent_at AS last_sent_at,
          m.ack_received_at,
          (SELECT string_agg(rq.error_code || ': ' || rq.error_description, '; ')
           FROM rejection_queue rq WHERE rq.visit_id = pv.id AND rq.status IN ('open','pending')
          ) AS error_summary,
          (SELECT COUNT(*)::integer
           FROM rejection_queue rq2 WHERE rq2.visit_id = pv.id AND rq2.status IN ('open','pending')
          ) AS open_error_count,
          pv.updated_at AS visit_updated_at,
          m.message_control_id
        FROM patients p
        JOIN patient_visits pv ON pv.patient_id = p.id
        LEFT JOIN LATERAL (
          SELECT msg.id, msg.status, msg.sent_at, msg.ack_received_at,
                 msg.updated_at, msg.message_control_id
          FROM hl7_messages msg WHERE msg.visit_id = pv.id
          ORDER BY msg.created_at DESC LIMIT 1
        ) m ON TRUE`);
    }

    if (migration === '011_users_and_audit_trail') {
      // Users table
      await execute(`CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'viewer',
        customer_id INTEGER REFERENCES customers(id),
        active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )`);
      await execute(`CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`);
      await execute(`CREATE INDEX IF NOT EXISTS idx_users_customer ON users(customer_id)`);
      await execute(`CREATE INDEX IF NOT EXISTS idx_users_active ON users(active) WHERE active = TRUE`);
      // Audit trail columns
      await execute(`ALTER TABLE batches ADD COLUMN IF NOT EXISTS initiated_by_user_id INTEGER REFERENCES users(id)`);
      await execute(`ALTER TABLE batches ADD COLUMN IF NOT EXISTS trigger_type TEXT DEFAULT 'manual'`);
      await execute(`ALTER TABLE preflight_batches ADD COLUMN IF NOT EXISTS initiated_by_user_id INTEGER REFERENCES users(id)`);
      await execute(`ALTER TABLE hl7_ack_responses ADD COLUMN IF NOT EXISTS processed_by_user_id INTEGER REFERENCES users(id)`);
      await execute(`ALTER TABLE pipeline_logs ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id)`);
      await execute(`ALTER TABLE rejection_queue ADD COLUMN IF NOT EXISTS assigned_to_user_id INTEGER REFERENCES users(id)`);
      await execute(`ALTER TABLE rejection_queue ADD COLUMN IF NOT EXISTS fixed_by_user_id INTEGER REFERENCES users(id)`);
      await execute(`ALTER TABLE rejection_queue ADD COLUMN IF NOT EXISTS dismissed_by_user_id INTEGER REFERENCES users(id)`);
      await execute(`ALTER TABLE preflight_error_status ADD COLUMN IF NOT EXISTS fixed_by_user_id INTEGER REFERENCES users(id)`);
    }

    if (migration === '010_fix_customer_config') {
      await execute(
        `UPDATE customers SET config_json = $1::jsonb, updated_at = NOW() WHERE code = 'fairfax_csb'`,
        [JSON.stringify({ receivingApp: 'CSBDX', batchReceivingApp: 'DBHDSDX' })]
      );
    }

    if (migration === '012_rule_dependencies') {
      await execute(`ALTER TABLE validation_rules ADD COLUMN IF NOT EXISTS depends_on_rule TEXT`);
      await execute(`ALTER TABLE validation_rules ADD COLUMN IF NOT EXISTS error_group TEXT`);
      await execute(`ALTER TABLE validation_rules ADD COLUMN IF NOT EXISTS execution_order INTEGER DEFAULT 100`);
      await execute(`ALTER TABLE validation_rules ADD COLUMN IF NOT EXISTS root_cause_message TEXT`);
      await execute(`CREATE INDEX IF NOT EXISTS idx_validation_rules_exec_order ON validation_rules(agency_id, execution_order)`);
    }

    if (migration === '014_v22_expansion_columns') {
      // Add v2.2 expansion columns to zaa_segments if they don't exist
      const v22Columns = [
        ['iv_drug_user', 'TEXT'],
        ['interim_services', 'TEXT'],
        ['housing_stability', 'TEXT'],
        ['allowed_to_contact', 'TEXT'],
        ['first_episode_psychosis_date', 'DATE'],
        ['crisis_referral_timestamp', 'TEXT'],
        ['whodas_date', 'DATE'],
        ['whodas_cognition', 'TEXT'],
        ['whodas_mobility', 'TEXT'],
        ['whodas_self_care', 'TEXT'],
        ['whodas_getting_along', 'TEXT'],
        ['whodas_life_activities', 'TEXT'],
        ['whodas_participation', 'TEXT'],
      ];
      for (const [col, type] of v22Columns) {
        await execute(`
          DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                           WHERE table_name = 'zaa_segments' AND column_name = '${col}') THEN
              ALTER TABLE zaa_segments ADD COLUMN ${col} ${type};
            END IF;
          END $$
        `);
      }
    }

    if (migration === '013_v22_zaa_rename') {
      // V2.2: Rename ZAA.54 from 'pamphlet' to 'interim_services'
      await execute(`
        DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM information_schema.columns
                     WHERE table_name = 'zaa_segments' AND column_name = 'pamphlet') THEN
            ALTER TABLE zaa_segments RENAME COLUMN pamphlet TO interim_services;
          END IF;
        END $$
      `);
    }

    return NextResponse.json({
      success: true,
      message: `Migration ${migration} applied successfully`,
    });
  } catch (error) {
    console.error('Migration error:', error);
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}

// GET - List available migrations
export async function GET() {
  return NextResponse.json({
    success: true,
    available_migrations: [
      { name: '003_v21_spec_columns', description: 'Add V2.1 spec change columns' },
      { name: '004_zbb_columns', description: 'LEGACY: Add old ZBB columns (use 008 instead)' },
      { name: '007_submission_status_view', description: 'Create submission_status view for NextGen SP integration' },
      { name: '008_fix_zbb_columns', description: 'Fix ZBB columns: drop wrong 004 columns, add correct V2.1 spec columns' },
      { name: '009_fix_insurances_columns', description: 'Add missing plan_effective_date and plan_expiration_date to insurances table' },
      { name: '009_nextgen_timestamps_and_extraction_id', description: 'Add NextGen timestamps and extraction_id columns' },
      { name: '010_submission_status_view_v2', description: 'Create submission_status view v2 for NextGen SP' },
      { name: '011_users_and_audit_trail', description: 'Users table + audit trail columns on batches, rejections, preflight' },
      { name: '012_rule_dependencies', description: 'Cascade validation: depends_on_rule, error_group, execution_order, root_cause_message' },
      { name: '013_v22_zaa_rename', description: 'V2.2: Rename ZAA.54 from pamphlet to interim_services' },
      { name: '014_v22_expansion_columns', description: 'V2.2: Add ZAA.53-60 expansion columns (iv_drug_user, whodas, etc.)' },
    ]
  });
}
