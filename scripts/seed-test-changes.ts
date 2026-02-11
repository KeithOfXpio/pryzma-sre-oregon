// Seed test spec changes to demonstrate change detection workflow (PostgreSQL Version)
import { Pool } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('DATABASE_URL environment variable is required');
  process.exit(1);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

async function seedTestChanges() {
  // Get DBHDS agency ID
  const dbhdsResult = await pool.query("SELECT id FROM state_agencies WHERE code = $1", ['DBHDS']);
  const dbhds = dbhdsResult.rows[0];

  if (!dbhds) {
    console.error('DBHDS agency not found. Run main seed first.');
    process.exit(1);
  }

  // Add v1.7 as a previous document version
  await pool.query(`
    INSERT INTO spec_documents (
      agency_id, document_type, title, version, effective_date, status
    ) VALUES ($1, 'specification', 'DBHDS EDW Modernization CSB EHR Interface Design', '1.7', '2024-07-01', 'superseded')
    ON CONFLICT (agency_id, title, version) DO NOTHING
  `, [dbhds.id]);

  // Get document IDs
  const oldDocResult = await pool.query(
    "SELECT id FROM spec_documents WHERE agency_id = $1 AND version = '1.7'",
    [dbhds.id]
  );
  const newDocResult = await pool.query(
    "SELECT id FROM spec_documents WHERE agency_id = $1 AND version = '1.8'",
    [dbhds.id]
  );

  const oldDoc = oldDocResult.rows[0];
  const newDoc = newDocResult.rows[0];

  if (!oldDoc || !newDoc) {
    console.error('Could not find document versions');
    process.exit(1);
  }

  // Seed realistic spec changes (v1.7 → v1.8)
  const changes = [
    {
      change_type: 'code_added',
      severity: 'medium',
      affected_segment: 'PID',
      affected_field: 'PID-8 (Gender)',
      old_value: '01A, 02A, 97A, 98A',
      new_value: '01A, 02A, 03A, 97A, 98A',
      description: 'New gender code 03A (Non-Binary) added',
      ai_analysis: 'Low impact change. Systems should accept the new code but existing mappings remain valid. Recommend adding mapping for 03A to source system gender field.',
      technical_requirements: 'Add code 03A to gender lookup table. Update validation to accept new code.',
      implementation_effort: 'low',
    },
    {
      change_type: 'requirement_change',
      severity: 'high',
      affected_segment: 'ZAA',
      affected_field: 'ZAA-24 (Gender Identity)',
      old_value: 'Optional',
      new_value: 'Required for A01',
      description: 'Gender Identity field now required for admission (A01) messages',
      ai_analysis: 'HIGH IMPACT: All A01 messages must now include Gender Identity. Source systems may not collect this field. Requires data collection workflow change or default value strategy.',
      technical_requirements: '1. Add Gender Identity field to patient intake forms. 2. Create mapping from EHR gender identity field. 3. Implement default value (98A - Not Collected) for historical records.',
      implementation_effort: 'high',
    },
    {
      change_type: 'code_deprecated',
      severity: 'low',
      affected_segment: 'PV1',
      affected_field: 'PV1-36 (Discharge Status)',
      old_value: '08A (Left AMA - Administrative) - Active',
      new_value: '08A - Deprecated, use 04A instead',
      description: 'Discharge code 08A deprecated, records should use 04A (Transferred) instead',
      ai_analysis: 'Minor impact. Code 08A may still be accepted temporarily but will be rejected in future versions. Update mappings to use 04A for AMA discharges.',
      technical_requirements: 'Update discharge status mapping: 08A → 04A. Add validation warning for 08A usage.',
      implementation_effort: 'low',
    },
    {
      change_type: 'format_change',
      severity: 'medium',
      affected_segment: 'PID',
      affected_field: 'PID-19 (SSN)',
      old_value: 'XXX-XX-XXXX or XXXXXXXXX',
      new_value: 'XXXXXXXXX (9 digits, no dashes)',
      description: 'SSN format now requires 9 digits only, dashes no longer accepted',
      ai_analysis: 'Medium impact. Existing records with dashes will be rejected. Need to strip dashes during HL7 generation.',
      technical_requirements: 'Add SSN formatting function to remove dashes. Update validation regex to enforce 9-digit format.',
      implementation_effort: 'low',
    },
    {
      change_type: 'segment_added',
      severity: 'high',
      affected_segment: 'ZBH',
      affected_field: 'ZBH (MAT Data)',
      old_value: 'N/A',
      new_value: 'New segment: ZBH-1 MAT Indicator, ZBH-2 MAT Med Type, ZBH-3 MAT Start Date',
      description: 'New ZBH segment added for Medication Assisted Treatment (MAT) tracking',
      ai_analysis: 'HIGH IMPACT: New segment required for patients receiving MAT. Requires source system integration to capture MAT data. May require EHR workflow changes.',
      technical_requirements: '1. Create ZBH segment generator. 2. Map MAT fields from EHR. 3. Add MAT data collection to clinical workflows. 4. Handle cases where MAT data not applicable.',
      implementation_effort: 'high',
    },
    {
      change_type: 'validation_added',
      severity: 'medium',
      affected_segment: 'PV1',
      affected_field: 'PV1-44/45 (Admission/Discharge Date)',
      old_value: 'No cross-field validation',
      new_value: 'Discharge date must be >= Admission date',
      description: 'New validation rule: Discharge date cannot be before admission date',
      ai_analysis: 'Medium impact. Should catch data entry errors. May reject records with date entry mistakes. Recommend adding pre-validation check.',
      technical_requirements: 'Add date comparison validation to pre-validation engine. Flag records where discharge < admission.',
      implementation_effort: 'low',
    },
  ];

  let inserted = 0;
  for (const change of changes) {
    try {
      await pool.query(`
        INSERT INTO spec_changes (
          agency_id, old_document_id, new_document_id, change_type, severity,
          affected_segment, affected_field, old_value, new_value, description,
          ai_analysis, technical_requirements, implementation_effort, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'detected')
      `, [
        dbhds.id,
        oldDoc.id,
        newDoc.id,
        change.change_type,
        change.severity,
        change.affected_segment,
        change.affected_field,
        change.old_value,
        change.new_value,
        change.description,
        change.ai_analysis,
        change.technical_requirements,
        change.implementation_effort
      ]);
      inserted++;
    } catch {
      // Ignore duplicates (unique constraint violations)
    }
  }

  console.log(`✅ Seeded ${inserted} spec changes for DBHDS v1.7 → v1.8`);
  console.log('');
  console.log('Changes detected:');
  changes.forEach(c => {
    const icon = c.severity === 'high' ? '🔴' : c.severity === 'medium' ? '🟡' : '🟢';
    console.log(`  ${icon} [${c.severity.toUpperCase()}] ${c.affected_field}: ${c.description}`);
  });
  console.log('');
  console.log('View at: https://pryzma-sre-demo-production.up.railway.app/spec-manager/agencies/1');

  await pool.end();
}

seedTestChanges().catch(err => {
  console.error('Error seeding test changes:', err);
  process.exit(1);
});
