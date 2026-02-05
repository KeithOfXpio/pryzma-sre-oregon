// Seed V2.1 Specification Changes and Field Mappings
// Adds ZBB Segment (Preadmission Screening), DG1.6 Diagnosis Type, and PV1.2 Patient Class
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

async function seedV21Changes() {
  console.log('🚀 Seeding V2.1 Specification Changes...\n');

  // Get DBHDS agency ID
  const agencyResult = await pool.query(
    'SELECT id FROM state_agencies WHERE code = $1',
    ['DBHDS']
  );
  const agencyId = agencyResult.rows[0]?.id;

  if (!agencyId) {
    console.error('DBHDS agency not found. Run seed-agencies.ts first.');
    await pool.end();
    process.exit(1);
  }

  // Get or create the V2.1 spec document
  let docId: number;
  const existingDoc = await pool.query(
    `SELECT id FROM spec_documents WHERE agency_id = $1 AND title LIKE '%CSB EHR Interface%'`,
    [agencyId]
  );

  if (existingDoc.rows.length > 0) {
    // Update existing document to V2.1
    docId = existingDoc.rows[0].id;
    await pool.query(`
      UPDATE spec_documents
      SET version = '2.1',
          updated_at = NOW(),
          status = 'active'
      WHERE id = $1
    `, [docId]);
    console.log('✅ Updated existing document to V2.1');
  } else {
    // Create new V2.1 document
    const newDoc = await pool.query(`
      INSERT INTO spec_documents (agency_id, document_type, title, version, status)
      VALUES ($1, 'specification', 'DBHDS EDW Modernization CSB EHR Interface Design V2.1', '2.1', 'active')
      RETURNING id
    `, [agencyId]);
    docId = newDoc.rows[0].id;
    console.log('✅ Created V2.1 specification document');
  }

  // ================================================
  // Add ZBB Segment Field Definitions
  // ================================================
  const zbbFields = [
    { segment: 'ZBB', field: 'ZBB-1', name: 'Screening Status', dataType: 'ID', required: 'A01,A05', notes: 'V2.1: P=Pending, C=Complete' },
    { segment: 'ZBB', field: 'ZBB-2', name: 'Screening Date', dataType: 'DT', required: null, notes: 'V2.1: Date of screening (YYYYMMDD)' },
    { segment: 'ZBB', field: 'ZBB-3', name: 'Screening Location', dataType: 'ST', required: null, notes: 'V2.1: Facility/Location code' },
    { segment: 'ZBB', field: 'ZBB-4', name: 'Screener Name', dataType: 'XCN', required: null, notes: 'V2.1: Name of person performing screening' },
    { segment: 'ZBB', field: 'ZBB-5', name: 'Screener Credentials', dataType: 'ST', required: null, notes: 'V2.1: Professional credentials' },
    { segment: 'ZBB', field: 'ZBB-6', name: 'Presenting Problem', dataType: 'ST', required: null, notes: 'V2.1: Chief complaint/presenting problem' },
    { segment: 'ZBB', field: 'ZBB-7', name: 'Mental Health History', dataType: 'ST', required: null, notes: 'V2.1: Prior MH treatment history' },
    { segment: 'ZBB', field: 'ZBB-8', name: 'Substance Use History', dataType: 'ST', required: null, notes: 'V2.1: Prior SA treatment history' },
    { segment: 'ZBB', field: 'ZBB-9', name: 'Medical Conditions', dataType: 'ST', required: null, notes: 'V2.1: Relevant medical conditions' },
    { segment: 'ZBB', field: 'ZBB-10', name: 'Current Medications', dataType: 'ST', required: null, notes: 'V2.1: List of current medications' },
    { segment: 'ZBB', field: 'ZBB-11', name: 'Risk Assessment', dataType: 'ST', required: null, notes: 'V2.1: Risk level assessment result' },
    { segment: 'ZBB', field: 'ZBB-12', name: 'Risk Factors', dataType: 'ST', required: null, notes: 'V2.1: Identified risk factors' },
    { segment: 'ZBB', field: 'ZBB-13', name: 'Protective Factors', dataType: 'ST', required: null, notes: 'V2.1: Identified protective factors' },
    { segment: 'ZBB', field: 'ZBB-14', name: 'Recommended Level of Care', dataType: 'ST', required: null, notes: 'V2.1: Recommended LOC' },
    { segment: 'ZBB', field: 'ZBB-15', name: 'Recommended Services', dataType: 'ST', required: null, notes: 'V2.1: Recommended services/treatment' },
    { segment: 'ZBB', field: 'ZBB-16', name: 'Disposition', dataType: 'ID', required: null, notes: 'V2.1: D=Discharged, A=Admitted, R=Referred' },
  ];

  let fieldsInserted = 0;
  for (const field of zbbFields) {
    const existing = await pool.query(
      `SELECT id FROM agency_field_definitions WHERE agency_id = $1 AND hl7_segment = $2 AND hl7_field = $3`,
      [agencyId, field.segment, field.field]
    );

    if (existing.rows.length === 0) {
      await pool.query(`
        INSERT INTO agency_field_definitions (
          agency_id, document_id, hl7_segment, hl7_field, field_name, data_type, required_for, notes, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
      `, [agencyId, docId, field.segment, field.field, field.name, field.dataType, field.required, field.notes]);
      fieldsInserted++;
    }
  }
  console.log(`✅ Added ${fieldsInserted} ZBB segment field definitions`);

  // ================================================
  // Add ZBB Data Mappings (Source -> HL7)
  // ================================================
  const zbbMappings = [
    { source: 'zbb_screening_status', segment: 'ZBB', field: 'ZBB-1' },
    { source: 'zbb_screening_date', segment: 'ZBB', field: 'ZBB-2' },
    { source: 'zbb_screening_location', segment: 'ZBB', field: 'ZBB-3' },
    { source: 'zbb_screener_name', segment: 'ZBB', field: 'ZBB-4' },
    { source: 'zbb_screener_credentials', segment: 'ZBB', field: 'ZBB-5' },
    { source: 'zbb_presenting_problem', segment: 'ZBB', field: 'ZBB-6' },
    { source: 'zbb_mental_health_history', segment: 'ZBB', field: 'ZBB-7' },
    { source: 'zbb_substance_use_history', segment: 'ZBB', field: 'ZBB-8' },
    { source: 'zbb_medical_conditions', segment: 'ZBB', field: 'ZBB-9' },
    { source: 'zbb_current_medications', segment: 'ZBB', field: 'ZBB-10' },
    { source: 'zbb_risk_assessment', segment: 'ZBB', field: 'ZBB-11' },
    { source: 'zbb_risk_factors', segment: 'ZBB', field: 'ZBB-12' },
    { source: 'zbb_protective_factors', segment: 'ZBB', field: 'ZBB-13' },
    { source: 'zbb_recommended_level', segment: 'ZBB', field: 'ZBB-14' },
    { source: 'zbb_recommended_services', segment: 'ZBB', field: 'ZBB-15' },
    { source: 'zbb_disposition', segment: 'ZBB', field: 'ZBB-16' },
  ];

  let mappingsInserted = 0;
  for (const mapping of zbbMappings) {
    const existing = await pool.query(
      `SELECT id FROM agency_data_mappings WHERE agency_id = $1 AND source_field = $2`,
      [agencyId, mapping.source]
    );

    if (existing.rows.length === 0) {
      await pool.query(`
        INSERT INTO agency_data_mappings (
          agency_id, source_system, source_field, target_segment, target_field, implementation_status, notes
        ) VALUES ($1, 'NextGen', $2, $3, $4, 'pending', 'V2.1 - Preadmission Screening')
      `, [agencyId, mapping.source, mapping.segment, mapping.field]);
      mappingsInserted++;
    }
  }
  console.log(`✅ Added ${mappingsInserted} ZBB data mappings`);

  // ================================================
  // Add DG1.6 Diagnosis Type field (V2.1 Rule #71)
  // ================================================
  const existingDG1 = await pool.query(
    `SELECT id FROM agency_field_definitions WHERE agency_id = $1 AND hl7_segment = 'DG1' AND hl7_field = 'DG1-6'`,
    [agencyId]
  );

  if (existingDG1.rows.length === 0) {
    await pool.query(`
      INSERT INTO agency_field_definitions (
        agency_id, document_id, hl7_segment, hl7_field, field_name, data_type, required_for, notes, status
      ) VALUES ($1, $2, 'DG1', 'DG1-6', 'Diagnosis Type', 'ID', 'A01,A03',
        'V2.1 Rule #71: Required. Values: A=Admitting, F=Final, W=Working, D=Discharge', 'active')
    `, [agencyId, docId]);
    console.log('✅ Added DG1-6 (Diagnosis Type) field definition');
  }

  // Add DG1.6 mapping
  const existingDG1Map = await pool.query(
    `SELECT id FROM agency_data_mappings WHERE agency_id = $1 AND source_field = 'diagnosis_type'`,
    [agencyId]
  );

  if (existingDG1Map.rows.length === 0) {
    await pool.query(`
      INSERT INTO agency_data_mappings (
        agency_id, source_system, source_field, target_segment, target_field, implementation_status, notes
      ) VALUES ($1, 'NextGen', 'diagnosis_type', 'DG1', 'DG1-6', 'pending', 'V2.1 Rule #71 - Diagnosis Type required')
    `, [agencyId]);
    console.log('✅ Added diagnosis_type data mapping');
  }

  // ================================================
  // Record V2.1 Spec Changes in spec_changes table
  // ================================================
  const specChanges = [
    {
      change_type: 'segment_added',
      severity: 'breaking',
      affected_segment: 'ZBB',
      affected_field: null,
      old_value: null,
      new_value: 'ZBB (16 fields)',
      description: 'V2.1: Added ZBB Segment for Preadmission Screening data (16 new fields)',
      technical_impact: 'New ZBB segment must be included in A01/A05 messages for preadmission screening workflow',
      implementation_notes: 'Add ZBB segment after ZAA in message structure. Fields ZBB-1 and ZBB-16 have code table validations.',
      change_category: 'nextgen_required',
    },
    {
      change_type: 'field_added',
      severity: 'breaking',
      affected_segment: 'DG1',
      affected_field: 'DG1-6',
      old_value: null,
      new_value: 'Required: A, F, W, D',
      description: 'V2.1 Rule #71: Added Diagnosis Type field (DG1-6) as required',
      technical_impact: 'DG1 segment now requires diagnosis type code. FATAL error if missing.',
      implementation_notes: 'Map diagnosis type from NextGen to DG1-6. Valid codes: A=Admitting, F=Final, W=Working, D=Discharge',
      change_category: 'nextgen_required',
    },
    {
      change_type: 'validation_changed',
      severity: 'major',
      affected_segment: 'PV1',
      affected_field: 'PV1-2',
      old_value: 'FATAL if invalid',
      new_value: 'WARNING if invalid',
      description: 'V2.1 Rule #70: Patient Class validation changed from FATAL to WARNING',
      technical_impact: 'Records with invalid patient class will now generate warnings instead of blocking submission',
      implementation_notes: 'Validation engine updated. Records will still submit but may require review.',
      change_category: 'engine_fixable',
    },
    {
      change_type: 'rule_removed',
      severity: 'minor',
      affected_segment: 'PR1',
      affected_field: 'PR1-16',
      old_value: 'Rule #54 - Modifier validation',
      new_value: 'REMOVED',
      description: 'V2.1: Removed Rule #54 - Modifier validation no longer required',
      technical_impact: 'PR1-16 modifier field is no longer validated against code table',
      implementation_notes: 'Validation engine updated to skip modifier validation.',
      change_category: 'documentation_only',
    },
  ];

  let changesInserted = 0;
  for (const change of specChanges) {
    const existing = await pool.query(
      `SELECT id FROM spec_changes WHERE agency_id = $1 AND description = $2`,
      [agencyId, change.description]
    );

    if (existing.rows.length === 0) {
      await pool.query(`
        INSERT INTO spec_changes (
          agency_id, new_document_id, change_type, severity, affected_segment, affected_field,
          old_value, new_value, description, technical_impact, implementation_notes, change_category, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'detected')
      `, [
        agencyId, docId, change.change_type, change.severity, change.affected_segment, change.affected_field,
        change.old_value, change.new_value, change.description, change.technical_impact, change.implementation_notes, change.change_category
      ]);
      changesInserted++;
    }
  }
  console.log(`✅ Added ${changesInserted} V2.1 spec changes`);

  // ================================================
  // Add ZBB Code Tables
  // ================================================

  // Screening Status code table
  const screeningStatusTable = await pool.query(`
    INSERT INTO agency_code_tables (agency_id, document_id, table_name, hl7_segment, hl7_field, description, version, status)
    VALUES ($1, $2, 'Screening Status', 'ZBB', 'ZBB-1', 'V2.1 Preadmission Screening Status codes', '2.1', 'active')
    ON CONFLICT DO NOTHING
    RETURNING id
  `, [agencyId, docId]);

  if (screeningStatusTable.rows.length > 0) {
    const tableId = screeningStatusTable.rows[0].id;
    await pool.query(`
      INSERT INTO agency_code_values (code_table_id, code, description, active, sort_order)
      VALUES
        ($1, 'P', 'Pending', true, 1),
        ($1, 'C', 'Complete', true, 2)
      ON CONFLICT DO NOTHING
    `, [tableId]);
    console.log('✅ Added Screening Status code table');
  }

  // Disposition code table
  const dispositionTable = await pool.query(`
    INSERT INTO agency_code_tables (agency_id, document_id, table_name, hl7_segment, hl7_field, description, version, status)
    VALUES ($1, $2, 'Screening Disposition', 'ZBB', 'ZBB-16', 'V2.1 Preadmission Screening Disposition codes', '2.1', 'active')
    ON CONFLICT DO NOTHING
    RETURNING id
  `, [agencyId, docId]);

  if (dispositionTable.rows.length > 0) {
    const tableId = dispositionTable.rows[0].id;
    await pool.query(`
      INSERT INTO agency_code_values (code_table_id, code, description, active, sort_order)
      VALUES
        ($1, 'D', 'Discharged', true, 1),
        ($1, 'A', 'Admitted', true, 2),
        ($1, 'R', 'Referred', true, 3)
      ON CONFLICT DO NOTHING
    `, [tableId]);
    console.log('✅ Added Disposition code table');
  }

  // Diagnosis Type code table
  const diagTypeTable = await pool.query(`
    INSERT INTO agency_code_tables (agency_id, document_id, table_name, hl7_segment, hl7_field, description, version, status)
    VALUES ($1, $2, 'Diagnosis Type', 'DG1', 'DG1-6', 'V2.1 Rule #71 - Diagnosis Type codes', '2.1', 'active')
    ON CONFLICT DO NOTHING
    RETURNING id
  `, [agencyId, docId]);

  if (diagTypeTable.rows.length > 0) {
    const tableId = diagTypeTable.rows[0].id;
    await pool.query(`
      INSERT INTO agency_code_values (code_table_id, code, description, active, sort_order)
      VALUES
        ($1, 'A', 'Admitting Diagnosis', true, 1),
        ($1, 'F', 'Final Diagnosis', true, 2),
        ($1, 'W', 'Working Diagnosis', true, 3),
        ($1, 'D', 'Discharge Diagnosis', true, 4)
      ON CONFLICT DO NOTHING
    `, [tableId]);
    console.log('✅ Added Diagnosis Type code table');
  }

  console.log('\n========================================');
  console.log('✅ V2.1 Specification Changes Seeded!');
  console.log('========================================');
  console.log('');
  console.log('Changes visible at:');
  console.log('  /spec-manager/agencies (VA DBHDS)');
  console.log('  /spec-manager/changes');
  console.log('  /spec-manager/documents');
  console.log('');

  await pool.end();
}

seedV21Changes().catch(err => {
  console.error('Error seeding V2.1 changes:', err);
  process.exit(1);
});
