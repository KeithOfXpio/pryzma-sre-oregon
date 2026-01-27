// Pryzma SRE POC Demo - SQLite Database Connection
// LAZY INITIALIZATION - database only connects when first used (fixes Railway build)
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// Database singleton - initialized lazily
let _db: Database.Database | null = null;
let _initialized = false;

// Get database connection (creates on first call)
function getDb(): Database.Database {
  if (!_db) {
    const DB_PATH = path.join(process.cwd(), 'database', 'pryzma-sre.db');

    // Ensure database directory exists
    const dbDir = path.dirname(DB_PATH);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    _db = new Database(DB_PATH);
    _db.pragma('foreign_keys = ON');
  }
  return _db;
}

// Initialize database schema (called on first query)
function ensureInitialized(): void {
  if (_initialized) return;

  const db = getDb();
  const schemaPath = path.join(process.cwd(), 'database', 'schema.sql');

  if (fs.existsSync(schemaPath)) {
    try {
      const schema = fs.readFileSync(schemaPath, 'utf-8');
      db.exec(schema);
      console.log('Database schema initialized');

      // Clean up any duplicate documents
      const cleanup = db.prepare(`
        DELETE FROM spec_documents
        WHERE id NOT IN (
          SELECT MIN(id) FROM spec_documents GROUP BY agency_id, title, version
        )
      `).run();
      if (cleanup.changes > 0) {
        console.log(`Cleaned up ${cleanup.changes} duplicate documents`);
      }

      // Clean up any duplicate agencies
      const agencyCleanup = db.prepare(`
        DELETE FROM state_agencies
        WHERE id NOT IN (
          SELECT MIN(id) FROM state_agencies GROUP BY code
        )
      `).run();
      if (agencyCleanup.changes > 0) {
        console.log(`Cleaned up ${agencyCleanup.changes} duplicate agencies`);
      }
    } catch (error) {
      console.error('Database initialization error:', error);
    }
  }

  _initialized = true;
}

// Export getter for db (for direct access when needed)
export function initializeDatabase() {
  ensureInitialized();
}

// Default export - Proxy that initializes on first use
const db = new Proxy({} as Database.Database, {
  get(_, prop) {
    ensureInitialized();
    const realDb = getDb();
    const value = (realDb as any)[prop];
    if (typeof value === 'function') {
      return value.bind(realDb);
    }
    return value;
  }
});

export default db;

// ============================================
// LAZY QUERY HELPERS
// Each query getter initializes db on first call
// ============================================

function createLazyQuery<T>(createFn: () => T): () => T {
  let cached: T | null = null;
  return () => {
    if (!cached) {
      ensureInitialized();
      cached = createFn();
    }
    return cached;
  };
}

// ============================================
// Patient Operations
// ============================================

export const patientQueries = {
  get getAll() { ensureInitialized(); return getDb().prepare(`SELECT * FROM patients ORDER BY created_at DESC`); },
  get getById() { ensureInitialized(); return getDb().prepare(`SELECT * FROM patients WHERE id = ?`); },
  get getByConsumerId() { ensureInitialized(); return getDb().prepare(`SELECT * FROM patients WHERE consumer_id = ?`); },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO patients (
        consumer_id, first_name, last_name, middle_name,
        date_of_birth, gender_code, race_code, hispanic_origin_code,
        military_status, ssn, street_address, city, state,
        zip_code, county_fips, phone, email
      ) VALUES (
        @consumer_id, @first_name, @last_name, @middle_name,
        @date_of_birth, @gender_code, @race_code, @hispanic_origin_code,
        @military_status, @ssn, @street_address, @city, @state,
        @zip_code, @county_fips, @phone, @email
      )
    `);
  },
  get update() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE patients SET
        consumer_id = @consumer_id,
        first_name = @first_name,
        last_name = @last_name,
        middle_name = @middle_name,
        date_of_birth = @date_of_birth,
        gender_code = @gender_code,
        race_code = @race_code,
        hispanic_origin_code = @hispanic_origin_code,
        military_status = @military_status,
        ssn = @ssn,
        street_address = @street_address,
        city = @city,
        state = @state,
        zip_code = @zip_code,
        county_fips = @county_fips,
        phone = @phone,
        email = @email
      WHERE id = @id
    `);
  },
  get delete() { ensureInitialized(); return getDb().prepare(`DELETE FROM patients WHERE id = ?`); },
};

// ============================================
// Visit Operations
// ============================================

export const visitQueries = {
  get getAll() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT v.*, p.first_name, p.last_name, p.consumer_id
      FROM patient_visits v
      JOIN patients p ON v.patient_id = p.id
      ORDER BY v.created_at DESC
    `);
  },
  get getById() { ensureInitialized(); return getDb().prepare(`SELECT * FROM patient_visits WHERE id = ?`); },
  get getByPatientId() { ensureInitialized(); return getDb().prepare(`SELECT * FROM patient_visits WHERE patient_id = ? ORDER BY admission_date DESC`); },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO patient_visits (
        patient_id, visit_number, patient_class, referral_source_code,
        admission_date, discharge_date, discharge_status, message_type
      ) VALUES (
        @patient_id, @visit_number, @patient_class, @referral_source_code,
        @admission_date, @discharge_date, @discharge_status, @message_type
      )
    `);
  },
  get update() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE patient_visits SET
        visit_number = @visit_number,
        patient_class = @patient_class,
        referral_source_code = @referral_source_code,
        admission_date = @admission_date,
        discharge_date = @discharge_date,
        discharge_status = @discharge_status,
        message_type = @message_type
      WHERE id = @id
    `);
  },
  get delete() { ensureInitialized(); return getDb().prepare(`DELETE FROM patient_visits WHERE id = ?`); },
};

// ============================================
// ZAA Segment Operations
// ============================================

export const zaaQueries = {
  get getByVisitId() { ensureInitialized(); return getDb().prepare(`SELECT * FROM zaa_segments WHERE visit_id = ?`); },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO zaa_segments (
        patient_id, visit_id, type_of_residence, school_attendance,
        education_level, employment_status, prior_episodes,
        drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
        drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
        drug_type_tertiary, method_tertiary, frequency_tertiary, age_first_use_tertiary,
        pregnant_status, gender_identity, smi_sed_status, independent_living_status,
        first_available_appointment, system_transaction_type
      ) VALUES (
        @patient_id, @visit_id, @type_of_residence, @school_attendance,
        @education_level, @employment_status, @prior_episodes,
        @drug_type_primary, @method_primary, @frequency_primary, @age_first_use_primary,
        @drug_type_secondary, @method_secondary, @frequency_secondary, @age_first_use_secondary,
        @drug_type_tertiary, @method_tertiary, @frequency_tertiary, @age_first_use_tertiary,
        @pregnant_status, @gender_identity, @smi_sed_status, @independent_living_status,
        @first_available_appointment, @system_transaction_type
      )
    `);
  },
  get update() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE zaa_segments SET
        type_of_residence = @type_of_residence,
        school_attendance = @school_attendance,
        education_level = @education_level,
        employment_status = @employment_status,
        prior_episodes = @prior_episodes,
        drug_type_primary = @drug_type_primary,
        method_primary = @method_primary,
        frequency_primary = @frequency_primary,
        age_first_use_primary = @age_first_use_primary,
        drug_type_secondary = @drug_type_secondary,
        method_secondary = @method_secondary,
        frequency_secondary = @frequency_secondary,
        age_first_use_secondary = @age_first_use_secondary,
        drug_type_tertiary = @drug_type_tertiary,
        method_tertiary = @method_tertiary,
        frequency_tertiary = @frequency_tertiary,
        age_first_use_tertiary = @age_first_use_tertiary,
        pregnant_status = @pregnant_status,
        gender_identity = @gender_identity,
        smi_sed_status = @smi_sed_status,
        independent_living_status = @independent_living_status,
        first_available_appointment = @first_available_appointment,
        system_transaction_type = @system_transaction_type
      WHERE id = @id
    `);
  },
  get deleteByVisitId() { ensureInitialized(); return getDb().prepare(`DELETE FROM zaa_segments WHERE visit_id = ?`); },
};

// ============================================
// Diagnosis Operations
// ============================================

export const diagnosisQueries = {
  get getByVisitId() { ensureInitialized(); return getDb().prepare(`SELECT * FROM diagnoses WHERE visit_id = ? ORDER BY set_id`); },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO diagnoses (
        patient_id, visit_id, set_id, diagnosis_code, diagnosis_description,
        diagnosis_start_date, diagnosis_end_date, diagnosis_type
      ) VALUES (
        @patient_id, @visit_id, @set_id, @diagnosis_code, @diagnosis_description,
        @diagnosis_start_date, @diagnosis_end_date, @diagnosis_type
      )
    `);
  },
  get deleteByVisitId() { ensureInitialized(); return getDb().prepare(`DELETE FROM diagnoses WHERE visit_id = ?`); },
};

// ============================================
// Insurance Operations
// ============================================

export const insuranceQueries = {
  get getByPatientId() { ensureInitialized(); return getDb().prepare(`SELECT * FROM insurances WHERE patient_id = ? ORDER BY set_id`); },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO insurances (
        patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number
      ) VALUES (
        @patient_id, @set_id, @plan_id, @company_id, @insurance_type, @medicaid_number
      )
    `);
  },
  get deleteByPatientId() { ensureInitialized(); return getDb().prepare(`DELETE FROM insurances WHERE patient_id = ?`); },
};

// ============================================
// Batch Operations
// ============================================

export const batchQueries = {
  get getAll() { ensureInitialized(); return getDb().prepare(`SELECT * FROM batches ORDER BY created_at DESC LIMIT 50`); },
  get getById() { ensureInitialized(); return getDb().prepare(`SELECT * FROM batches WHERE id = ?`); },
  get getByBatchId() { ensureInitialized(); return getDb().prepare(`SELECT * FROM batches WHERE batch_id = ?`); },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO batches (
        batch_id, status, total_records, valid_records, rejected_records,
        hl7_file_path, started_at
      ) VALUES (
        @batch_id, @status, @total_records, @valid_records, @rejected_records,
        @hl7_file_path, @started_at
      )
    `);
  },
  get update() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE batches SET
        status = @status,
        total_records = @total_records,
        valid_records = @valid_records,
        rejected_records = @rejected_records,
        hl7_file_path = @hl7_file_path,
        completed_at = @completed_at
      WHERE id = @id
    `);
  },
};

// ============================================
// Validation Error Operations
// ============================================

export const validationErrorQueries = {
  get getByBatchId() { ensureInitialized(); return getDb().prepare(`SELECT * FROM validation_errors WHERE batch_id = ? ORDER BY severity, created_at`); },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO validation_errors (
        batch_id, patient_id, visit_id, rule_id, field, segment, severity, message, value
      ) VALUES (
        @batch_id, @patient_id, @visit_id, @rule_id, @field, @segment, @severity, @message, @value
      )
    `);
  },
  get deleteByBatchId() { ensureInitialized(); return getDb().prepare(`DELETE FROM validation_errors WHERE batch_id = ?`); },
};

// ============================================
// Change Log Operations
// ============================================

export const changeLogQueries = {
  get getUnprocessed() { ensureInitialized(); return getDb().prepare(`SELECT * FROM change_log WHERE processed = FALSE ORDER BY created_at`); },
  get markProcessed() { ensureInitialized(); return getDb().prepare(`UPDATE change_log SET processed = TRUE WHERE id = ?`); },
  get markAllProcessed() { ensureInitialized(); return getDb().prepare(`UPDATE change_log SET processed = TRUE WHERE processed = FALSE`); },
};

// ============================================
// Scheduler Config Operations
// ============================================

export const schedulerQueries = {
  get getConfig() { ensureInitialized(); return getDb().prepare(`SELECT * FROM scheduler_config WHERE id = 1`); },
  get updateConfig() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE scheduler_config SET
        enabled = @enabled,
        interval_hours = @interval_hours,
        last_run = @last_run,
        next_run = @next_run
      WHERE id = 1
    `);
  },
};

// ============================================
// Lookup Operations
// ============================================

export const lookupQueries = {
  get getByType() { ensureInitialized(); return getDb().prepare(`SELECT * FROM lookups WHERE lookup_type = ? AND active = TRUE ORDER BY description`); },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT OR REPLACE INTO lookups (lookup_type, code, description, active)
      VALUES (@lookup_type, @code, @description, @active)
    `);
  },
};

// ============================================
// Dashboard Stats
// ============================================

export const statsQueries = {
  get getTotalPatients() { ensureInitialized(); return getDb().prepare(`SELECT COUNT(*) as count FROM patients`); },
  get getTotalAdmissions() { ensureInitialized(); return getDb().prepare(`SELECT COUNT(*) as count FROM patient_visits WHERE message_type = 'A01'`); },
  get getTotalDischarges() { ensureInitialized(); return getDb().prepare(`SELECT COUNT(*) as count FROM patient_visits WHERE message_type = 'A03'`); },
  get getPendingRecords() { ensureInitialized(); return getDb().prepare(`SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE`); },
  get getRecentErrors() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT COUNT(*) as count FROM validation_errors
      WHERE severity = 'FATAL' AND created_at > datetime('now', '-24 hours')
    `);
  },
  get getRecentBatches() { ensureInitialized(); return getDb().prepare(`SELECT * FROM batches ORDER BY created_at DESC LIMIT 10`); },
};

// ============================================
// Transaction Helper
// ============================================

export function runTransaction<T>(fn: () => T): T {
  ensureInitialized();
  return getDb().transaction(fn)();
}

// ============================================
// HL7 Message Operations
// ============================================

export const hl7MessageQueries = {
  get getAll() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT m.*, p.first_name, p.last_name, p.consumer_id
      FROM hl7_messages m
      LEFT JOIN patients p ON m.patient_id = p.id
      ORDER BY m.created_at DESC
    `);
  },
  get getById() { ensureInitialized(); return getDb().prepare(`SELECT * FROM hl7_messages WHERE id = ?`); },
  get getByBatchId() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT m.*, p.first_name, p.last_name, p.consumer_id
      FROM hl7_messages m
      LEFT JOIN patients p ON m.patient_id = p.id
      WHERE m.batch_id = ?
      ORDER BY m.created_at DESC
    `);
  },
  get getByControlId() { ensureInitialized(); return getDb().prepare(`SELECT * FROM hl7_messages WHERE message_control_id = ?`); },
  get getByStatus() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT m.*, p.first_name, p.last_name, p.consumer_id
      FROM hl7_messages m
      LEFT JOIN patients p ON m.patient_id = p.id
      WHERE m.status = ?
      ORDER BY m.created_at DESC
    `);
  },
  get getPending() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT m.*, p.first_name, p.last_name, p.consumer_id
      FROM hl7_messages m
      LEFT JOIN patients p ON m.patient_id = p.id
      WHERE m.status = 'pending'
      ORDER BY m.created_at
    `);
  },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO hl7_messages (
        batch_id, patient_id, visit_id, message_control_id, message_type,
        hl7_content, status, validation_status, validation_errors_json
      ) VALUES (
        @batch_id, @patient_id, @visit_id, @message_control_id, @message_type,
        @hl7_content, @status, @validation_status, @validation_errors_json
      )
    `);
  },
  get updateStatus() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE hl7_messages SET
        status = @status,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `);
  },
  get markSent() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE hl7_messages SET
        status = 'sent',
        sent_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
  },
  get markAckReceived() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE hl7_messages SET
        status = @status,
        ack_received_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `);
  },
  get countByBatchAndStatus() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT status, COUNT(*) as count
      FROM hl7_messages
      WHERE batch_id = ?
      GROUP BY status
    `);
  },
};

// ============================================
// HL7 ACK Response Operations
// ============================================

export const hl7AckQueries = {
  get getByMessageId() { ensureInitialized(); return getDb().prepare(`SELECT * FROM hl7_ack_responses WHERE message_id = ? ORDER BY received_at DESC`); },
  get getUnprocessed() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT a.*, m.message_control_id, m.patient_id, m.visit_id, m.batch_id
      FROM hl7_ack_responses a
      JOIN hl7_messages m ON a.message_id = m.id
      WHERE a.processed = 0
      ORDER BY a.received_at
    `);
  },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO hl7_ack_responses (
        message_id, ack_code, ack_type, error_code, error_segment,
        error_field, error_message, raw_ack
      ) VALUES (
        @message_id, @ack_code, @ack_type, @error_code, @error_segment,
        @error_field, @error_message, @raw_ack
      )
    `);
  },
  get markProcessed() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE hl7_ack_responses SET
        processed = 1,
        processed_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
  },
};

// ============================================
// Rejection Queue Operations
// ============================================

export const rejectionQueueQueries = {
  get getAll() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      ORDER BY r.priority DESC, r.created_at DESC
    `);
  },
  get getById() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.id = ?
    `);
  },
  get getByStatus() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.status = ?
      ORDER BY r.priority DESC, r.created_at DESC
    `);
  },
  get getPending() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.status = 'pending'
      ORDER BY r.priority DESC, r.created_at DESC
    `);
  },
  get getByBatchId() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      WHERE r.batch_id = ?
      ORDER BY r.priority DESC, r.created_at DESC
    `);
  },
  get getByPatientId() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT r.*, b.batch_id as batch_number
      FROM rejection_queue r
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.patient_id = ?
      ORDER BY r.created_at DESC
    `);
  },
  get getByCategory() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
      FROM rejection_queue r
      LEFT JOIN patients p ON r.patient_id = p.id
      LEFT JOIN batches b ON r.batch_id = b.id
      WHERE r.error_category = ? AND r.status = 'pending'
      ORDER BY r.priority DESC, r.created_at DESC
    `);
  },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO rejection_queue (
        message_id, batch_id, patient_id, visit_id, error_source, error_category,
        error_code, error_field, error_segment, error_description, current_value,
        valid_values_json, suggested_fix, fix_type, status, priority
      ) VALUES (
        @message_id, @batch_id, @patient_id, @visit_id, @error_source, @error_category,
        @error_code, @error_field, @error_segment, @error_description, @current_value,
        @valid_values_json, @suggested_fix, @fix_type, @status, @priority
      )
    `);
  },
  get updateStatus() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE rejection_queue SET
        status = @status,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `);
  },
  get markFixed() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE rejection_queue SET
        status = 'fixed',
        fixed_value = @fixed_value,
        fixed_by = @fixed_by,
        fixed_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `);
  },
  get markDismissed() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE rejection_queue SET
        status = 'dismissed',
        dismissed_reason = @dismissed_reason,
        dismissed_by = @dismissed_by,
        dismissed_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `);
  },
  get assignTo() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE rejection_queue SET
        assigned_to = @assigned_to,
        status = 'in_progress',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `);
  },
  get addNote() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE rejection_queue SET
        notes = @notes,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `);
  },
  get incrementRetry() {
    ensureInitialized();
    return getDb().prepare(`
      UPDATE rejection_queue SET
        retry_count = retry_count + 1,
        last_retry_at = CURRENT_TIMESTAMP,
        retry_message_id = @retry_message_id,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `);
  },
  get countByStatus() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT status, COUNT(*) as count
      FROM rejection_queue
      GROUP BY status
    `);
  },
  get countByCategory() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT error_category, COUNT(*) as count
      FROM rejection_queue
      WHERE status = 'pending'
      GROUP BY error_category
    `);
  },
  get countPendingByBatch() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT batch_id, COUNT(*) as count
      FROM rejection_queue
      WHERE status = 'pending'
      GROUP BY batch_id
    `);
  },
};

// ============================================
// Prevalidation Results Operations
// ============================================

export const prevalidationQueries = {
  get getByBatchId() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT pv.*, p.first_name, p.last_name, p.consumer_id
      FROM prevalidation_results pv
      LEFT JOIN patients p ON pv.patient_id = p.id
      WHERE pv.batch_id = ?
      ORDER BY pv.validation_passed, pv.fatal_errors DESC
    `);
  },
  get getFailedByBatchId() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT pv.*, p.first_name, p.last_name, p.consumer_id
      FROM prevalidation_results pv
      LEFT JOIN patients p ON pv.patient_id = p.id
      WHERE pv.batch_id = ? AND pv.validation_passed = 0
      ORDER BY pv.fatal_errors DESC
    `);
  },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO prevalidation_results (
        batch_id, patient_id, visit_id, validation_passed,
        fatal_errors, warning_count, errors_json, warnings_json, included_in_batch
      ) VALUES (
        @batch_id, @patient_id, @visit_id, @validation_passed,
        @fatal_errors, @warning_count, @errors_json, @warnings_json, @included_in_batch
      )
    `);
  },
  get deleteByBatchId() { ensureInitialized(); return getDb().prepare(`DELETE FROM prevalidation_results WHERE batch_id = ?`); },
  get summaryByBatch() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT
        COUNT(*) as total,
        SUM(validation_passed) as passed,
        COUNT(*) - SUM(validation_passed) as failed,
        SUM(fatal_errors) as total_fatal_errors,
        SUM(warning_count) as total_warnings
      FROM prevalidation_results
      WHERE batch_id = ?
    `);
  },
};

// ============================================
// Rejection Dashboard Stats
// ============================================

export const rejectionStatsQueries = {
  get getSummary() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status = 'fixed' THEN 1 ELSE 0 END) as fixed,
        SUM(CASE WHEN status = 'dismissed' THEN 1 ELSE 0 END) as dismissed
      FROM rejection_queue
    `);
  },
  get getCategoryBreakdown() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT
        error_category,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending
      FROM rejection_queue
      GROUP BY error_category
      ORDER BY pending DESC
    `);
  },
  get getFieldBreakdown() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT
        error_field,
        error_segment,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending
      FROM rejection_queue
      WHERE error_field IS NOT NULL
      GROUP BY error_field, error_segment
      ORDER BY pending DESC
      LIMIT 20
    `);
  },
  get getRecentTrend() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT
        DATE(created_at) as date,
        COUNT(*) as created,
        SUM(CASE WHEN status = 'fixed' THEN 1 ELSE 0 END) as fixed
      FROM rejection_queue
      WHERE created_at > datetime('now', '-30 days')
      GROUP BY DATE(created_at)
      ORDER BY date DESC
    `);
  },
};

// ============================================
// Batch Schedule Operations (5x Daily per Traci's workflow)
// ============================================

export const batchScheduleQueries = {
  get getAll() { ensureInitialized(); return getDb().prepare(`SELECT * FROM batch_schedule ORDER BY run_time`); },
  get getById() { ensureInitialized(); return getDb().prepare(`SELECT * FROM batch_schedule WHERE id = ?`); },
  get getEnabled() { ensureInitialized(); return getDb().prepare(`SELECT * FROM batch_schedule WHERE enabled = 1 ORDER BY run_time`); },
  get updateEnabled() { ensureInitialized(); return getDb().prepare(`UPDATE batch_schedule SET enabled = @enabled WHERE id = @id`); },
  get updateLastRun() { ensureInitialized(); return getDb().prepare(`UPDATE batch_schedule SET last_run = @last_run WHERE id = @id`); },
  get updateNextRun() { ensureInitialized(); return getDb().prepare(`UPDATE batch_schedule SET next_run = @next_run WHERE id = @id`); },
  get getNextScheduledRun() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT * FROM batch_schedule
      WHERE enabled = 1
      ORDER BY
        CASE
          WHEN next_run IS NULL THEN run_time
          ELSE next_run
        END
      LIMIT 1
    `);
  },
};

// ============================================
// Pipeline Log Operations
// ============================================

export const pipelineLogQueries = {
  get getAll() { ensureInitialized(); return getDb().prepare(`SELECT * FROM pipeline_logs ORDER BY created_at DESC LIMIT 500`); },
  get getByRunId() { ensureInitialized(); return getDb().prepare(`SELECT * FROM pipeline_logs WHERE run_id = ? ORDER BY created_at`); },
  get getByBatchId() { ensureInitialized(); return getDb().prepare(`SELECT * FROM pipeline_logs WHERE batch_id = ? ORDER BY created_at`); },
  get getByLevel() { ensureInitialized(); return getDb().prepare(`SELECT * FROM pipeline_logs WHERE level = ? ORDER BY created_at DESC LIMIT 100`); },
  get getErrors() { ensureInitialized(); return getDb().prepare(`SELECT * FROM pipeline_logs WHERE level IN ('error', 'fatal') ORDER BY created_at DESC LIMIT 100`); },
  get getRecent() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT * FROM pipeline_logs
      WHERE created_at > datetime('now', '-24 hours')
      ORDER BY created_at DESC
    `);
  },
  get getRecentErrors() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT * FROM pipeline_logs
      WHERE level IN ('error', 'fatal') AND created_at > datetime('now', '-24 hours')
      ORDER BY created_at DESC
    `);
  },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO pipeline_logs (
        batch_id, run_id, event_type, phase, level, message, details,
        error_code, error_stack, environment_mode,
        records_processed, records_valid, records_rejected, duration_ms
      ) VALUES (
        @batch_id, @run_id, @event_type, @phase, @level, @message, @details,
        @error_code, @error_stack, @environment_mode,
        @records_processed, @records_valid, @records_rejected, @duration_ms
      )
    `);
  },
  get getStats() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT
        COUNT(*) as total_runs,
        SUM(CASE WHEN level = 'error' OR level = 'fatal' THEN 1 ELSE 0 END) as error_count,
        SUM(CASE WHEN event_type = 'complete' THEN 1 ELSE 0 END) as completed_runs,
        AVG(CASE WHEN event_type = 'complete' THEN duration_ms END) as avg_duration_ms
      FROM pipeline_logs
      WHERE created_at > datetime('now', '-7 days')
    `);
  },
  get getErrorSummary() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT
        error_code,
        phase,
        COUNT(*) as count,
        MAX(created_at) as last_occurrence
      FROM pipeline_logs
      WHERE level IN ('error', 'fatal') AND created_at > datetime('now', '-7 days')
      GROUP BY error_code, phase
      ORDER BY count DESC
      LIMIT 20
    `);
  },
  get cleanup() { ensureInitialized(); return getDb().prepare(`DELETE FROM pipeline_logs WHERE created_at < datetime('now', '-30 days')`); },
};

// ============================================
// AI Audit Log Operations
// ============================================

export const aiAuditLogQueries = {
  get getAll() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT * FROM ai_audit_log
      ORDER BY created_at DESC
      LIMIT 100
    `);
  },
  get getRecent() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT * FROM ai_audit_log
      WHERE created_at > datetime('now', '-24 hours')
      ORDER BY created_at DESC
    `);
  },
  get getByType() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT * FROM ai_audit_log
      WHERE request_type = ?
      ORDER BY created_at DESC
      LIMIT 50
    `);
  },
  get insert() {
    ensureInitialized();
    return getDb().prepare(`
      INSERT INTO ai_audit_log (
        request_type, request_input, response_summary, action_taken,
        model_used, tokens_input, tokens_output, response_time_ms,
        user_session, ip_address, success, error_message,
        related_patient_id, related_batch_id
      ) VALUES (
        @request_type, @request_input, @response_summary, @action_taken,
        @model_used, @tokens_input, @tokens_output, @response_time_ms,
        @user_session, @ip_address, @success, @error_message,
        @related_patient_id, @related_batch_id
      )
    `);
  },
  get getStats() {
    ensureInitialized();
    return getDb().prepare(`
      SELECT
        request_type,
        COUNT(*) as total_requests,
        SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as successful,
        SUM(tokens_input) as total_tokens_in,
        SUM(tokens_output) as total_tokens_out,
        AVG(response_time_ms) as avg_response_time
      FROM ai_audit_log
      WHERE created_at > datetime('now', '-7 days')
      GROUP BY request_type
    `);
  },
  get cleanup() {
    ensureInitialized();
    return getDb().prepare(`DELETE FROM ai_audit_log WHERE created_at < datetime('now', '-90 days')`);
  },
};
