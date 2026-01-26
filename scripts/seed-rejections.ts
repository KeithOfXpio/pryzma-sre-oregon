// Seed sample rejections to demonstrate the rejection queue
import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'database', 'pryzma-sre.db');
const db = new Database(DB_PATH);

// First, ensure we have the new tables
db.exec(`
  CREATE TABLE IF NOT EXISTS hl7_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL,
    patient_id INTEGER,
    visit_id INTEGER,
    message_control_id TEXT UNIQUE NOT NULL,
    message_type TEXT NOT NULL,
    hl7_content TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    validation_status TEXT DEFAULT 'pending',
    validation_errors_json TEXT,
    sent_at DATETIME,
    ack_received_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS rejection_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id INTEGER,
    batch_id INTEGER NOT NULL,
    patient_id INTEGER,
    visit_id INTEGER,
    error_source TEXT NOT NULL,
    error_category TEXT NOT NULL,
    error_code TEXT,
    error_field TEXT,
    error_segment TEXT,
    error_description TEXT NOT NULL,
    current_value TEXT,
    valid_values_json TEXT,
    suggested_fix TEXT,
    fix_type TEXT,
    status TEXT DEFAULT 'pending',
    priority INTEGER DEFAULT 0,
    assigned_to TEXT,
    fixed_value TEXT,
    fixed_by TEXT,
    fixed_at DATETIME,
    retry_message_id INTEGER,
    retry_count INTEGER DEFAULT 0,
    last_retry_at DATETIME,
    dismissed_reason TEXT,
    dismissed_by TEXT,
    dismissed_at DATETIME,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Get or create a batch
let batch = db.prepare('SELECT * FROM batches ORDER BY id DESC LIMIT 1').get() as { id: number } | undefined;
if (!batch) {
  db.prepare(`
    INSERT INTO batches (batch_id, status, total_records, valid_records, rejected_records, started_at)
    VALUES ('BATCH-2026-001', 'completed', 15, 10, 5, datetime('now'))
  `).run();
  batch = db.prepare('SELECT * FROM batches ORDER BY id DESC LIMIT 1').get() as { id: number };
}

// Get existing patients or create sample ones
let patients = db.prepare('SELECT * FROM patients LIMIT 5').all() as { id: number; consumer_id: string; first_name: string; last_name: string }[];

if (patients.length < 3) {
  // Create sample patients
  const samplePatients = [
    { consumer_id: 'CSB-10001', first_name: 'John', last_name: 'Smith', gender_code: 'M', date_of_birth: '1985-03-15' },
    { consumer_id: 'CSB-10002', first_name: 'Jane', last_name: 'Doe', gender_code: '02A', date_of_birth: '1990-07-22' },
    { consumer_id: 'CSB-10003', first_name: 'Robert', last_name: 'Johnson', gender_code: '01A', date_of_birth: '1978-11-08' },
    { consumer_id: 'CSB-10004', first_name: 'Maria', last_name: 'Garcia', gender_code: '02A', date_of_birth: '1995-01-30' },
    { consumer_id: 'CSB-10005', first_name: 'William', last_name: 'Brown', gender_code: 'Male', date_of_birth: '2000-05-12' },
  ];

  for (const p of samplePatients) {
    try {
      db.prepare(`
        INSERT INTO patients (consumer_id, first_name, last_name, gender_code, date_of_birth)
        VALUES (?, ?, ?, ?, ?)
      `).run(p.consumer_id, p.first_name, p.last_name, p.gender_code, p.date_of_birth);
    } catch (e) {
      // Ignore duplicates
    }
  }
  patients = db.prepare('SELECT * FROM patients LIMIT 5').all() as { id: number; consumer_id: string; first_name: string; last_name: string }[];
}

// Clear existing sample rejections
db.prepare('DELETE FROM rejection_queue WHERE error_source = ?').run('demo');

// Insert sample rejections demonstrating different error types
const sampleRejections = [
  {
    patient_id: patients[0]?.id,
    error_source: 'demo',
    error_category: 'invalid_code',
    error_code: 'DBHDS_CODE_PID_8',
    error_field: 'gender',
    error_segment: 'PID',
    error_description: 'Invalid gender code "M". DBHDS requires coded values like 01A (Male), 02A (Female).',
    current_value: 'M',
    valid_values_json: JSON.stringify(['01A', '02A', '97A', '98A']),
    suggested_fix: 'Select "01A" for Male',
    fix_type: 'select_valid_code',
    priority: 2,
  },
  {
    patient_id: patients[1]?.id,
    error_source: 'demo',
    error_category: 'missing_field',
    error_code: 'DBHDS_REQ_PV1_45',
    error_field: 'discharge_date',
    error_segment: 'PV1',
    error_description: 'Discharge Date is required for A03 (Discharge) messages.',
    current_value: null,
    valid_values_json: null,
    suggested_fix: 'Enter the discharge date in YYYYMMDD format (e.g., 20260126)',
    fix_type: 'enter_value',
    priority: 2,
  },
  {
    patient_id: patients[2]?.id,
    error_source: 'demo',
    error_category: 'invalid_code',
    error_code: 'DBHDS_CODE_PV1_36',
    error_field: 'discharge_status',
    error_segment: 'PV1',
    error_description: 'Invalid discharge status "Completed". Must use DBHDS code table values.',
    current_value: 'Completed',
    valid_values_json: JSON.stringify(['01A', '02A', '03A', '04A', '05A', '06A', '07A', '97A', '98A', '99A']),
    suggested_fix: 'Select "01A" for Treatment Completed',
    fix_type: 'select_valid_code',
    priority: 2,
  },
  {
    patient_id: patients[3]?.id,
    error_source: 'demo',
    error_category: 'format_error',
    error_code: 'DBHDS_FMT_SSN',
    error_field: 'ssn',
    error_segment: 'PID',
    error_description: 'SSN format invalid "123-45-6789". Must be 9 digits with no dashes.',
    current_value: '123-45-6789',
    valid_values_json: null,
    suggested_fix: 'Enter as 123456789 (no dashes)',
    fix_type: 'reformat',
    priority: 1,
  },
  {
    patient_id: patients[4]?.id,
    error_source: 'demo',
    error_category: 'invalid_code',
    error_code: 'DBHDS_CODE_ZAA_1',
    error_field: 'type_of_residence',
    error_segment: 'ZAA',
    error_description: 'Invalid residence type "Home". Must use DBHDS coded values.',
    current_value: 'Home',
    valid_values_json: JSON.stringify(['01A', '01B', '02A', '03A', '04A', '05A', '06A', '07A', '08A', '09A', '10A', '97A', '98A']),
    suggested_fix: 'Select "05A" for Private Residence - Independent',
    fix_type: 'select_valid_code',
    priority: 1,
  },
  {
    patient_id: patients[0]?.id,
    error_source: 'demo',
    error_category: 'date_error',
    error_code: 'DBHDS_FMT_DOB',
    error_field: 'dob',
    error_segment: 'PID',
    error_description: 'Date of Birth format invalid "03/15/1985". Must be YYYYMMDD format.',
    current_value: '03/15/1985',
    valid_values_json: null,
    suggested_fix: 'Enter as 19850315',
    fix_type: 'reformat',
    priority: 1,
  },
  {
    patient_id: patients[2]?.id,
    error_source: 'demo',
    error_category: 'missing_field',
    error_code: 'DBHDS_CROSS_DISCH_STATUS',
    error_field: 'discharge_status',
    error_segment: 'PV1',
    error_description: 'Discharge Status is required when Discharge Date is provided.',
    current_value: null,
    valid_values_json: JSON.stringify(['01A', '02A', '03A', '04A', '05A', '06A', '07A', '97A', '98A', '99A']),
    suggested_fix: 'Select a valid discharge status code',
    fix_type: 'select_valid_code',
    priority: 2,
  },
];

const insertRejection = db.prepare(`
  INSERT INTO rejection_queue (
    batch_id, patient_id, error_source, error_category, error_code,
    error_field, error_segment, error_description, current_value,
    valid_values_json, suggested_fix, fix_type, status, priority
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
`);

for (const rejection of sampleRejections) {
  insertRejection.run(
    batch!.id,
    rejection.patient_id,
    rejection.error_source,
    rejection.error_category,
    rejection.error_code,
    rejection.error_field,
    rejection.error_segment,
    rejection.error_description,
    rejection.current_value,
    rejection.valid_values_json,
    rejection.suggested_fix,
    rejection.fix_type,
    rejection.priority
  );
}

console.log(`✅ Seeded ${sampleRejections.length} sample rejections`);
console.log('   - 3 Invalid Code errors (gender, discharge status, residence type)');
console.log('   - 2 Missing Required Field errors');
console.log('   - 2 Format errors (SSN, DOB)');
console.log('\nView them at: http://localhost:3000/rejections');

db.close();
