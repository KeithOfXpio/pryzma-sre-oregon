// Pryzma SRE POC Demo - SQLite Database Connection
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// Database file path
const DB_PATH = path.join(process.cwd(), 'database', 'pryzma-sre.db');

// Ensure database directory exists
const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Create database connection
const db = new Database(DB_PATH);

// Enable foreign keys
db.pragma('foreign_keys = ON');

// Initialize database schema
export function initializeDatabase() {
  const schemaPath = path.join(process.cwd(), 'database', 'schema.sql');

  if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, 'utf-8');
    db.exec(schema);
    console.log('Database schema initialized');

    // Clean up any duplicate documents (keep lowest ID for each title+version combo)
    // This allows both v1.7 (superseded) and v1.8 (active) to coexist
    const cleanup = db.prepare(`
      DELETE FROM spec_documents
      WHERE id NOT IN (
        SELECT MIN(id) FROM spec_documents GROUP BY agency_id, title, version
      )
    `).run();
    if (cleanup.changes > 0) {
      console.log(`Cleaned up ${cleanup.changes} duplicate documents`);
    }

    // Clean up any duplicate agencies (keep lowest ID for each code)
    const agencyCleanup = db.prepare(`
      DELETE FROM state_agencies
      WHERE id NOT IN (
        SELECT MIN(id) FROM state_agencies GROUP BY code
      )
    `).run();
    if (agencyCleanup.changes > 0) {
      console.log(`Cleaned up ${agencyCleanup.changes} duplicate agencies`);
    }
  }
}

// Initialize on first import
try {
  initializeDatabase();
} catch (error) {
  console.error('Database initialization error:', error);
}

export default db;

// ============================================
// Patient Operations
// ============================================

export const patientQueries = {
  getAll: db.prepare(`
    SELECT * FROM patients ORDER BY created_at DESC
  `),

  getById: db.prepare(`
    SELECT * FROM patients WHERE id = ?
  `),

  getByConsumerId: db.prepare(`
    SELECT * FROM patients WHERE consumer_id = ?
  `),

  insert: db.prepare(`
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
  `),

  update: db.prepare(`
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
  `),

  delete: db.prepare(`
    DELETE FROM patients WHERE id = ?
  `),
};

// ============================================
// Visit Operations
// ============================================

export const visitQueries = {
  getAll: db.prepare(`
    SELECT v.*, p.first_name, p.last_name, p.consumer_id
    FROM patient_visits v
    JOIN patients p ON v.patient_id = p.id
    ORDER BY v.created_at DESC
  `),

  getById: db.prepare(`
    SELECT * FROM patient_visits WHERE id = ?
  `),

  getByPatientId: db.prepare(`
    SELECT * FROM patient_visits WHERE patient_id = ? ORDER BY admission_date DESC
  `),

  insert: db.prepare(`
    INSERT INTO patient_visits (
      patient_id, visit_number, patient_class, referral_source_code,
      admission_date, discharge_date, discharge_status, message_type
    ) VALUES (
      @patient_id, @visit_number, @patient_class, @referral_source_code,
      @admission_date, @discharge_date, @discharge_status, @message_type
    )
  `),

  update: db.prepare(`
    UPDATE patient_visits SET
      visit_number = @visit_number,
      patient_class = @patient_class,
      referral_source_code = @referral_source_code,
      admission_date = @admission_date,
      discharge_date = @discharge_date,
      discharge_status = @discharge_status,
      message_type = @message_type
    WHERE id = @id
  `),

  delete: db.prepare(`
    DELETE FROM patient_visits WHERE id = ?
  `),
};

// ============================================
// ZAA Segment Operations
// ============================================

export const zaaQueries = {
  getByVisitId: db.prepare(`
    SELECT * FROM zaa_segments WHERE visit_id = ?
  `),

  insert: db.prepare(`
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
  `),

  update: db.prepare(`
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
  `),

  deleteByVisitId: db.prepare(`
    DELETE FROM zaa_segments WHERE visit_id = ?
  `),
};

// ============================================
// Diagnosis Operations
// ============================================

export const diagnosisQueries = {
  getByVisitId: db.prepare(`
    SELECT * FROM diagnoses WHERE visit_id = ? ORDER BY set_id
  `),

  insert: db.prepare(`
    INSERT INTO diagnoses (
      patient_id, visit_id, set_id, diagnosis_code, diagnosis_description,
      diagnosis_start_date, diagnosis_end_date, diagnosis_type
    ) VALUES (
      @patient_id, @visit_id, @set_id, @diagnosis_code, @diagnosis_description,
      @diagnosis_start_date, @diagnosis_end_date, @diagnosis_type
    )
  `),

  deleteByVisitId: db.prepare(`
    DELETE FROM diagnoses WHERE visit_id = ?
  `),
};

// ============================================
// Insurance Operations
// ============================================

export const insuranceQueries = {
  getByPatientId: db.prepare(`
    SELECT * FROM insurances WHERE patient_id = ? ORDER BY set_id
  `),

  insert: db.prepare(`
    INSERT INTO insurances (
      patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number
    ) VALUES (
      @patient_id, @set_id, @plan_id, @company_id, @insurance_type, @medicaid_number
    )
  `),

  deleteByPatientId: db.prepare(`
    DELETE FROM insurances WHERE patient_id = ?
  `),
};

// ============================================
// Batch Operations
// ============================================

export const batchQueries = {
  getAll: db.prepare(`
    SELECT * FROM batches ORDER BY created_at DESC LIMIT 50
  `),

  getById: db.prepare(`
    SELECT * FROM batches WHERE id = ?
  `),

  getByBatchId: db.prepare(`
    SELECT * FROM batches WHERE batch_id = ?
  `),

  insert: db.prepare(`
    INSERT INTO batches (
      batch_id, status, total_records, valid_records, rejected_records,
      hl7_file_path, started_at
    ) VALUES (
      @batch_id, @status, @total_records, @valid_records, @rejected_records,
      @hl7_file_path, @started_at
    )
  `),

  update: db.prepare(`
    UPDATE batches SET
      status = @status,
      total_records = @total_records,
      valid_records = @valid_records,
      rejected_records = @rejected_records,
      hl7_file_path = @hl7_file_path,
      completed_at = @completed_at
    WHERE id = @id
  `),
};

// ============================================
// Validation Error Operations
// ============================================

export const validationErrorQueries = {
  getByBatchId: db.prepare(`
    SELECT * FROM validation_errors WHERE batch_id = ? ORDER BY severity, created_at
  `),

  insert: db.prepare(`
    INSERT INTO validation_errors (
      batch_id, patient_id, visit_id, rule_id, field, segment, severity, message, value
    ) VALUES (
      @batch_id, @patient_id, @visit_id, @rule_id, @field, @segment, @severity, @message, @value
    )
  `),

  deleteByBatchId: db.prepare(`
    DELETE FROM validation_errors WHERE batch_id = ?
  `),
};

// ============================================
// Change Log Operations
// ============================================

export const changeLogQueries = {
  getUnprocessed: db.prepare(`
    SELECT * FROM change_log WHERE processed = FALSE ORDER BY created_at
  `),

  markProcessed: db.prepare(`
    UPDATE change_log SET processed = TRUE WHERE id = ?
  `),

  markAllProcessed: db.prepare(`
    UPDATE change_log SET processed = TRUE WHERE processed = FALSE
  `),
};

// ============================================
// Scheduler Config Operations
// ============================================

export const schedulerQueries = {
  getConfig: db.prepare(`
    SELECT * FROM scheduler_config WHERE id = 1
  `),

  updateConfig: db.prepare(`
    UPDATE scheduler_config SET
      enabled = @enabled,
      interval_hours = @interval_hours,
      last_run = @last_run,
      next_run = @next_run
    WHERE id = 1
  `),
};

// ============================================
// Lookup Operations
// ============================================

export const lookupQueries = {
  getByType: db.prepare(`
    SELECT * FROM lookups WHERE lookup_type = ? AND active = TRUE ORDER BY description
  `),

  insert: db.prepare(`
    INSERT OR REPLACE INTO lookups (lookup_type, code, description, active)
    VALUES (@lookup_type, @code, @description, @active)
  `),
};

// ============================================
// Dashboard Stats
// ============================================

export const statsQueries = {
  getTotalPatients: db.prepare(`
    SELECT COUNT(*) as count FROM patients
  `),

  getTotalAdmissions: db.prepare(`
    SELECT COUNT(*) as count FROM patient_visits WHERE message_type = 'A01'
  `),

  getTotalDischarges: db.prepare(`
    SELECT COUNT(*) as count FROM patient_visits WHERE message_type = 'A03'
  `),

  getPendingRecords: db.prepare(`
    SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE
  `),

  getRecentErrors: db.prepare(`
    SELECT COUNT(*) as count FROM validation_errors
    WHERE severity = 'FATAL' AND created_at > datetime('now', '-24 hours')
  `),

  getRecentBatches: db.prepare(`
    SELECT * FROM batches ORDER BY created_at DESC LIMIT 10
  `),
};

// ============================================
// Transaction Helper
// ============================================

export function runTransaction<T>(fn: () => T): T {
  return db.transaction(fn)();
}

// ============================================
// HL7 Message Operations
// ============================================

export const hl7MessageQueries = {
  getAll: db.prepare(`
    SELECT m.*, p.first_name, p.last_name, p.consumer_id
    FROM hl7_messages m
    LEFT JOIN patients p ON m.patient_id = p.id
    ORDER BY m.created_at DESC
  `),

  getById: db.prepare(`
    SELECT * FROM hl7_messages WHERE id = ?
  `),

  getByBatchId: db.prepare(`
    SELECT m.*, p.first_name, p.last_name, p.consumer_id
    FROM hl7_messages m
    LEFT JOIN patients p ON m.patient_id = p.id
    WHERE m.batch_id = ?
    ORDER BY m.created_at DESC
  `),

  getByControlId: db.prepare(`
    SELECT * FROM hl7_messages WHERE message_control_id = ?
  `),

  getByStatus: db.prepare(`
    SELECT m.*, p.first_name, p.last_name, p.consumer_id
    FROM hl7_messages m
    LEFT JOIN patients p ON m.patient_id = p.id
    WHERE m.status = ?
    ORDER BY m.created_at DESC
  `),

  getPending: db.prepare(`
    SELECT m.*, p.first_name, p.last_name, p.consumer_id
    FROM hl7_messages m
    LEFT JOIN patients p ON m.patient_id = p.id
    WHERE m.status = 'pending'
    ORDER BY m.created_at
  `),

  insert: db.prepare(`
    INSERT INTO hl7_messages (
      batch_id, patient_id, visit_id, message_control_id, message_type,
      hl7_content, status, validation_status, validation_errors_json
    ) VALUES (
      @batch_id, @patient_id, @visit_id, @message_control_id, @message_type,
      @hl7_content, @status, @validation_status, @validation_errors_json
    )
  `),

  updateStatus: db.prepare(`
    UPDATE hl7_messages SET
      status = @status,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = @id
  `),

  markSent: db.prepare(`
    UPDATE hl7_messages SET
      status = 'sent',
      sent_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `),

  markAckReceived: db.prepare(`
    UPDATE hl7_messages SET
      status = @status,
      ack_received_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = @id
  `),

  countByBatchAndStatus: db.prepare(`
    SELECT status, COUNT(*) as count
    FROM hl7_messages
    WHERE batch_id = ?
    GROUP BY status
  `),
};

// ============================================
// HL7 ACK Response Operations
// ============================================

export const hl7AckQueries = {
  getByMessageId: db.prepare(`
    SELECT * FROM hl7_ack_responses WHERE message_id = ? ORDER BY received_at DESC
  `),

  getUnprocessed: db.prepare(`
    SELECT a.*, m.message_control_id, m.patient_id, m.visit_id, m.batch_id
    FROM hl7_ack_responses a
    JOIN hl7_messages m ON a.message_id = m.id
    WHERE a.processed = 0
    ORDER BY a.received_at
  `),

  insert: db.prepare(`
    INSERT INTO hl7_ack_responses (
      message_id, ack_code, ack_type, error_code, error_segment,
      error_field, error_message, raw_ack
    ) VALUES (
      @message_id, @ack_code, @ack_type, @error_code, @error_segment,
      @error_field, @error_message, @raw_ack
    )
  `),

  markProcessed: db.prepare(`
    UPDATE hl7_ack_responses SET
      processed = 1,
      processed_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
};

// ============================================
// Rejection Queue Operations
// ============================================

export const rejectionQueueQueries = {
  getAll: db.prepare(`
    SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
    FROM rejection_queue r
    LEFT JOIN patients p ON r.patient_id = p.id
    LEFT JOIN batches b ON r.batch_id = b.id
    ORDER BY r.priority DESC, r.created_at DESC
  `),

  getById: db.prepare(`
    SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
    FROM rejection_queue r
    LEFT JOIN patients p ON r.patient_id = p.id
    LEFT JOIN batches b ON r.batch_id = b.id
    WHERE r.id = ?
  `),

  getByStatus: db.prepare(`
    SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
    FROM rejection_queue r
    LEFT JOIN patients p ON r.patient_id = p.id
    LEFT JOIN batches b ON r.batch_id = b.id
    WHERE r.status = ?
    ORDER BY r.priority DESC, r.created_at DESC
  `),

  getPending: db.prepare(`
    SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
    FROM rejection_queue r
    LEFT JOIN patients p ON r.patient_id = p.id
    LEFT JOIN batches b ON r.batch_id = b.id
    WHERE r.status = 'pending'
    ORDER BY r.priority DESC, r.created_at DESC
  `),

  getByBatchId: db.prepare(`
    SELECT r.*, p.first_name, p.last_name, p.consumer_id
    FROM rejection_queue r
    LEFT JOIN patients p ON r.patient_id = p.id
    WHERE r.batch_id = ?
    ORDER BY r.priority DESC, r.created_at DESC
  `),

  getByPatientId: db.prepare(`
    SELECT r.*, b.batch_id as batch_number
    FROM rejection_queue r
    LEFT JOIN batches b ON r.batch_id = b.id
    WHERE r.patient_id = ?
    ORDER BY r.created_at DESC
  `),

  getByCategory: db.prepare(`
    SELECT r.*, p.first_name, p.last_name, p.consumer_id, b.batch_id as batch_number
    FROM rejection_queue r
    LEFT JOIN patients p ON r.patient_id = p.id
    LEFT JOIN batches b ON r.batch_id = b.id
    WHERE r.error_category = ? AND r.status = 'pending'
    ORDER BY r.priority DESC, r.created_at DESC
  `),

  insert: db.prepare(`
    INSERT INTO rejection_queue (
      message_id, batch_id, patient_id, visit_id, error_source, error_category,
      error_code, error_field, error_segment, error_description, current_value,
      valid_values_json, suggested_fix, fix_type, status, priority
    ) VALUES (
      @message_id, @batch_id, @patient_id, @visit_id, @error_source, @error_category,
      @error_code, @error_field, @error_segment, @error_description, @current_value,
      @valid_values_json, @suggested_fix, @fix_type, @status, @priority
    )
  `),

  updateStatus: db.prepare(`
    UPDATE rejection_queue SET
      status = @status,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = @id
  `),

  markFixed: db.prepare(`
    UPDATE rejection_queue SET
      status = 'fixed',
      fixed_value = @fixed_value,
      fixed_by = @fixed_by,
      fixed_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = @id
  `),

  markDismissed: db.prepare(`
    UPDATE rejection_queue SET
      status = 'dismissed',
      dismissed_reason = @dismissed_reason,
      dismissed_by = @dismissed_by,
      dismissed_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = @id
  `),

  assignTo: db.prepare(`
    UPDATE rejection_queue SET
      assigned_to = @assigned_to,
      status = 'in_progress',
      updated_at = CURRENT_TIMESTAMP
    WHERE id = @id
  `),

  addNote: db.prepare(`
    UPDATE rejection_queue SET
      notes = @notes,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = @id
  `),

  incrementRetry: db.prepare(`
    UPDATE rejection_queue SET
      retry_count = retry_count + 1,
      last_retry_at = CURRENT_TIMESTAMP,
      retry_message_id = @retry_message_id,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = @id
  `),

  countByStatus: db.prepare(`
    SELECT status, COUNT(*) as count
    FROM rejection_queue
    GROUP BY status
  `),

  countByCategory: db.prepare(`
    SELECT error_category, COUNT(*) as count
    FROM rejection_queue
    WHERE status = 'pending'
    GROUP BY error_category
  `),

  countPendingByBatch: db.prepare(`
    SELECT batch_id, COUNT(*) as count
    FROM rejection_queue
    WHERE status = 'pending'
    GROUP BY batch_id
  `),
};

// ============================================
// Prevalidation Results Operations
// ============================================

export const prevalidationQueries = {
  getByBatchId: db.prepare(`
    SELECT pv.*, p.first_name, p.last_name, p.consumer_id
    FROM prevalidation_results pv
    LEFT JOIN patients p ON pv.patient_id = p.id
    WHERE pv.batch_id = ?
    ORDER BY pv.validation_passed, pv.fatal_errors DESC
  `),

  getFailedByBatchId: db.prepare(`
    SELECT pv.*, p.first_name, p.last_name, p.consumer_id
    FROM prevalidation_results pv
    LEFT JOIN patients p ON pv.patient_id = p.id
    WHERE pv.batch_id = ? AND pv.validation_passed = 0
    ORDER BY pv.fatal_errors DESC
  `),

  insert: db.prepare(`
    INSERT INTO prevalidation_results (
      batch_id, patient_id, visit_id, validation_passed,
      fatal_errors, warning_count, errors_json, warnings_json, included_in_batch
    ) VALUES (
      @batch_id, @patient_id, @visit_id, @validation_passed,
      @fatal_errors, @warning_count, @errors_json, @warnings_json, @included_in_batch
    )
  `),

  deleteByBatchId: db.prepare(`
    DELETE FROM prevalidation_results WHERE batch_id = ?
  `),

  summaryByBatch: db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(validation_passed) as passed,
      COUNT(*) - SUM(validation_passed) as failed,
      SUM(fatal_errors) as total_fatal_errors,
      SUM(warning_count) as total_warnings
    FROM prevalidation_results
    WHERE batch_id = ?
  `),
};

// ============================================
// Rejection Dashboard Stats
// ============================================

export const rejectionStatsQueries = {
  getSummary: db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
      SUM(CASE WHEN status = 'fixed' THEN 1 ELSE 0 END) as fixed,
      SUM(CASE WHEN status = 'dismissed' THEN 1 ELSE 0 END) as dismissed
    FROM rejection_queue
  `),

  getCategoryBreakdown: db.prepare(`
    SELECT
      error_category,
      COUNT(*) as total,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending
    FROM rejection_queue
    GROUP BY error_category
    ORDER BY pending DESC
  `),

  getFieldBreakdown: db.prepare(`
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
  `),

  getRecentTrend: db.prepare(`
    SELECT
      DATE(created_at) as date,
      COUNT(*) as created,
      SUM(CASE WHEN status = 'fixed' THEN 1 ELSE 0 END) as fixed
    FROM rejection_queue
    WHERE created_at > datetime('now', '-30 days')
    GROUP BY DATE(created_at)
    ORDER BY date DESC
  `),
};

// ============================================
// Batch Schedule Operations (5x Daily per Traci's workflow)
// ============================================

export const batchScheduleQueries = {
  getAll: db.prepare(`
    SELECT * FROM batch_schedule ORDER BY run_time
  `),

  getById: db.prepare(`
    SELECT * FROM batch_schedule WHERE id = ?
  `),

  getEnabled: db.prepare(`
    SELECT * FROM batch_schedule WHERE enabled = 1 ORDER BY run_time
  `),

  updateEnabled: db.prepare(`
    UPDATE batch_schedule SET enabled = @enabled WHERE id = @id
  `),

  updateLastRun: db.prepare(`
    UPDATE batch_schedule SET last_run = @last_run WHERE id = @id
  `),

  updateNextRun: db.prepare(`
    UPDATE batch_schedule SET next_run = @next_run WHERE id = @id
  `),

  getNextScheduledRun: db.prepare(`
    SELECT * FROM batch_schedule
    WHERE enabled = 1
    ORDER BY
      CASE
        WHEN next_run IS NULL THEN run_time
        ELSE next_run
      END
    LIMIT 1
  `),
};

// ============================================
// Pipeline Log Operations
// ============================================

export const pipelineLogQueries = {
  getAll: db.prepare(`
    SELECT * FROM pipeline_logs ORDER BY created_at DESC LIMIT 500
  `),

  getByRunId: db.prepare(`
    SELECT * FROM pipeline_logs WHERE run_id = ? ORDER BY created_at
  `),

  getByBatchId: db.prepare(`
    SELECT * FROM pipeline_logs WHERE batch_id = ? ORDER BY created_at
  `),

  getByLevel: db.prepare(`
    SELECT * FROM pipeline_logs WHERE level = ? ORDER BY created_at DESC LIMIT 100
  `),

  getErrors: db.prepare(`
    SELECT * FROM pipeline_logs WHERE level IN ('error', 'fatal') ORDER BY created_at DESC LIMIT 100
  `),

  getRecent: db.prepare(`
    SELECT * FROM pipeline_logs
    WHERE created_at > datetime('now', '-24 hours')
    ORDER BY created_at DESC
  `),

  getRecentErrors: db.prepare(`
    SELECT * FROM pipeline_logs
    WHERE level IN ('error', 'fatal') AND created_at > datetime('now', '-24 hours')
    ORDER BY created_at DESC
  `),

  insert: db.prepare(`
    INSERT INTO pipeline_logs (
      batch_id, run_id, event_type, phase, level, message, details,
      error_code, error_stack, environment_mode,
      records_processed, records_valid, records_rejected, duration_ms
    ) VALUES (
      @batch_id, @run_id, @event_type, @phase, @level, @message, @details,
      @error_code, @error_stack, @environment_mode,
      @records_processed, @records_valid, @records_rejected, @duration_ms
    )
  `),

  getStats: db.prepare(`
    SELECT
      COUNT(*) as total_runs,
      SUM(CASE WHEN level = 'error' OR level = 'fatal' THEN 1 ELSE 0 END) as error_count,
      SUM(CASE WHEN event_type = 'complete' THEN 1 ELSE 0 END) as completed_runs,
      AVG(CASE WHEN event_type = 'complete' THEN duration_ms END) as avg_duration_ms
    FROM pipeline_logs
    WHERE created_at > datetime('now', '-7 days')
  `),

  getErrorSummary: db.prepare(`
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
  `),

  cleanup: db.prepare(`
    DELETE FROM pipeline_logs WHERE created_at < datetime('now', '-30 days')
  `),
};
