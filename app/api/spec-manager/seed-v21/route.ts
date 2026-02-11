// API endpoint to seed V2.1 specification changes into the database
// Hit this endpoint once to populate ZBB segment, DG1.6, code tables
import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';

export async function POST() {
  try {
    console.log('Seeding V2.1 Specification Changes...');

    // Get DBHDS agency ID
    const agencyResult = await query(
      'SELECT id FROM state_agencies WHERE code = $1',
      ['DBHDS']
    );
    const agencyId = agencyResult[0]?.id;

    if (!agencyId) {
      return NextResponse.json(
        { success: false, error: 'DBHDS agency not found. Run seed-agencies first.' },
        { status: 404 }
      );
    }

    // Get or update the spec document to V2.1
    let docId: number;
    const existingDoc = await query(
      `SELECT id FROM spec_documents WHERE agency_id = $1 AND title LIKE '%CSB EHR Interface%'`,
      [agencyId]
    );

    if (existingDoc.length > 0) {
      docId = existingDoc[0].id;
      await execute(`
        UPDATE spec_documents
        SET version = '2.1', status = 'active'
        WHERE id = $1
      `, [docId]);
    } else {
      const newDoc = await execute(`
        INSERT INTO spec_documents (agency_id, document_type, title, version, status)
        VALUES ($1, 'specification', 'DBHDS EDW Modernization CSB EHR Interface Design V2.1', '2.1', 'active')
        RETURNING id
      `, [agencyId]);
      docId = newDoc.rows[0].id;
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
      const existing = await query(
        `SELECT id FROM agency_field_definitions WHERE agency_id = $1 AND hl7_segment = $2 AND hl7_field = $3`,
        [agencyId, field.segment, field.field]
      );

      if (existing.length === 0) {
        await execute(`
          INSERT INTO agency_field_definitions (
            agency_id, document_id, hl7_segment, hl7_field, field_name, data_type, required_for, notes, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
        `, [agencyId, docId, field.segment, field.field, field.name, field.dataType, field.required, field.notes]);
        fieldsInserted++;
      }
    }

    // ================================================
    // Add ZBB Data Mappings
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
      const existing = await query(
        `SELECT id FROM agency_data_mappings WHERE agency_id = $1 AND source_field = $2`,
        [agencyId, mapping.source]
      );

      if (existing.length === 0) {
        await execute(`
          INSERT INTO agency_data_mappings (
            agency_id, source_system, source_field, target_segment, target_field, implementation_status, notes
          ) VALUES ($1, 'NextGen', $2, $3, $4, 'pending', 'V2.1 - Preadmission Screening')
        `, [agencyId, mapping.source, mapping.segment, mapping.field]);
        mappingsInserted++;
      }
    }

    // ================================================
    // Add DG1.6 Diagnosis Type
    // ================================================
    const existingDG1 = await query(
      `SELECT id FROM agency_field_definitions WHERE agency_id = $1 AND hl7_segment = 'DG1' AND hl7_field = 'DG1-6'`,
      [agencyId]
    );

    if (existingDG1.length === 0) {
      await execute(`
        INSERT INTO agency_field_definitions (
          agency_id, document_id, hl7_segment, hl7_field, field_name, data_type, required_for, notes, status
        ) VALUES ($1, $2, 'DG1', 'DG1-6', 'Diagnosis Type', 'ID', 'A01,A03',
          'V2.1 Rule #71: Required. Values: A=Admitting, F=Final, W=Working, D=Discharge', 'active')
      `, [agencyId, docId]);
    }

    const existingDG1Map = await query(
      `SELECT id FROM agency_data_mappings WHERE agency_id = $1 AND source_field = 'diagnosis_type'`,
      [agencyId]
    );

    if (existingDG1Map.length === 0) {
      await execute(`
        INSERT INTO agency_data_mappings (
          agency_id, source_system, source_field, target_segment, target_field, implementation_status, notes
        ) VALUES ($1, 'NextGen', 'diagnosis_type', 'DG1', 'DG1-6', 'pending', 'V2.1 Rule #71 - Diagnosis Type required')
      `, [agencyId]);
    }

    // ================================================
    // Record V2.1 Spec Changes
    // ================================================
    const specChanges = [
      // BREAKING CHANGES (NextGen Required)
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
        change_type: 'field_added',
        severity: 'breaking',
        affected_segment: 'ZAA',
        affected_field: 'ZAA-24',
        old_value: null,
        new_value: 'Required for A01/A03',
        description: 'V2.1 Rule #72: Added Sexual Orientation field (ZAA-24) as required for A01/A03',
        technical_impact: 'ZAA segment now requires sexual orientation code. FATAL error if missing on A01/A03.',
        implementation_notes: 'Map from NextGen Demographics.SexualOrientation. New code table added.',
        change_category: 'nextgen_required',
      },
      {
        change_type: 'code_added',
        severity: 'breaking',
        affected_segment: 'PID',
        affected_field: 'PID-8',
        old_value: '01A, 02A, 96A, 97A, 98A',
        new_value: '01A, 02A, 03A, 04A, 96A, 97A, 98A',
        description: 'V2.1: Added new Gender codes 03A (Non-binary) and 04A (Other) to PID-8',
        technical_impact: 'New gender codes must be supported. Records with 03A/04A will fail on older systems.',
        implementation_notes: 'Update NextGen gender dropdown to include Non-binary and Other options.',
        change_category: 'nextgen_required',
      },
      {
        change_type: 'code_added',
        severity: 'breaking',
        affected_segment: 'ZAA',
        affected_field: 'ZAA-6',
        old_value: '01A-19A (Drug Types)',
        new_value: '01A-21A (Drug Types)',
        description: 'V2.1: Added new Drug Type codes 20A (Kratom) and 21A (Synthetic Cannabinoids)',
        technical_impact: 'New substance codes must be mapped. Critical for accurate TEDS reporting.',
        implementation_notes: 'Add Kratom and Synthetic Cannabinoids to NextGen substance dropdown.',
        change_category: 'nextgen_required',
      },
      // MAJOR CHANGES (Engine Fixable)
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
        change_type: 'validation_changed',
        severity: 'major',
        affected_segment: 'PID',
        affected_field: 'PID-19',
        old_value: 'Required for A01',
        new_value: 'Optional (WARNING if missing)',
        description: 'V2.1 Rule #73: SSN changed from required to optional with warning',
        technical_impact: 'Records without SSN will now submit with warning instead of rejection.',
        implementation_notes: 'Update validation rules. Good for privacy compliance.',
        change_category: 'engine_fixable',
      },
      {
        change_type: 'length_changed',
        severity: 'major',
        affected_segment: 'ZAA',
        affected_field: 'ZAA-6 thru ZAA-17',
        old_value: 'Max length: 3',
        new_value: 'Max length: 5',
        description: 'V2.1: Extended Drug Type field length from 3 to 5 characters',
        technical_impact: 'Allows for future code expansion. No immediate action needed.',
        implementation_notes: 'Validation engine updated to accept longer codes.',
        change_category: 'engine_fixable',
      },
      {
        change_type: 'code_deprecated',
        severity: 'major',
        affected_segment: 'PV1',
        affected_field: 'PV1-36',
        old_value: '99A (Unknown)',
        new_value: 'DEPRECATED - use 97A',
        description: 'V2.1: Discharge Status code 99A deprecated, use 97A (Unknown) instead',
        technical_impact: 'Records with 99A will generate warning. Must transition to 97A.',
        implementation_notes: 'Update NextGen discharge dropdown. Auto-map 99A to 97A.',
        change_category: 'engine_fixable',
      },
      // MINOR CHANGES (Documentation Only)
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
      {
        change_type: 'documentation_update',
        severity: 'minor',
        affected_segment: 'MSH',
        affected_field: 'MSH-9',
        old_value: 'ADT^A01, ADT^A03, ADT^A08',
        new_value: 'ADT^A01, ADT^A03, ADT^A05, ADT^A08',
        description: 'V2.1: Added A05 (Pre-admit) message type for preadmission screening',
        technical_impact: 'New message type for ZBB segment workflow. A05 triggers screening data submission.',
        implementation_notes: 'Document only - A05 support already in engine.',
        change_category: 'documentation_only',
      },
      {
        change_type: 'clarification',
        severity: 'minor',
        affected_segment: 'EVN',
        affected_field: 'EVN-2',
        old_value: 'Timestamp format: YYYYMMDDHHMMSS',
        new_value: 'Timestamp format: YYYYMMDDHHMMSS (timezone optional)',
        description: 'V2.1: Clarified EVN-2 timestamp format - timezone suffix now optional',
        technical_impact: 'No system changes needed. Clarification for documentation.',
        implementation_notes: 'Both formats accepted: 20260125120000 or 20260125120000-0500',
        change_category: 'documentation_only',
      },
      {
        change_type: 'documentation_update',
        severity: 'minor',
        affected_segment: 'IN1',
        affected_field: 'IN1-36',
        old_value: 'Medicaid ID format: freeform',
        new_value: 'Medicaid ID format: 12-digit numeric',
        description: 'V2.1: Standardized Medicaid ID format to 12-digit numeric',
        technical_impact: 'Warning generated if format invalid. No rejection.',
        implementation_notes: 'Informational - helps with data quality.',
        change_category: 'documentation_only',
      },
    ];

    let changesInserted = 0;
    for (const change of specChanges) {
      const existing = await query(
        `SELECT id FROM spec_changes WHERE agency_id = $1 AND description = $2`,
        [agencyId, change.description]
      );

      if (existing.length === 0) {
        await execute(`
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

    // ================================================
    // Add Code Tables
    // ================================================

    // Screening Status
    const ssResult = await execute(`
      INSERT INTO agency_code_tables (agency_id, document_id, table_name, hl7_segment, hl7_field, description, version, status)
      VALUES ($1, $2, 'Screening Status', 'ZBB', 'ZBB-1', 'V2.1 Preadmission Screening Status codes', '2.1', 'active')
      ON CONFLICT DO NOTHING
      RETURNING id
    `, [agencyId, docId]);

    if (ssResult.rows.length > 0) {
      await execute(`
        INSERT INTO agency_code_values (code_table_id, code, description, active, sort_order)
        VALUES ($1, 'P', 'Pending', true, 1), ($1, 'C', 'Complete', true, 2)
        ON CONFLICT DO NOTHING
      `, [ssResult.rows[0].id]);
    }

    // Disposition
    const dispResult = await execute(`
      INSERT INTO agency_code_tables (agency_id, document_id, table_name, hl7_segment, hl7_field, description, version, status)
      VALUES ($1, $2, 'Screening Disposition', 'ZBB', 'ZBB-16', 'V2.1 Preadmission Screening Disposition codes', '2.1', 'active')
      ON CONFLICT DO NOTHING
      RETURNING id
    `, [agencyId, docId]);

    if (dispResult.rows.length > 0) {
      await execute(`
        INSERT INTO agency_code_values (code_table_id, code, description, active, sort_order)
        VALUES ($1, 'D', 'Discharged', true, 1), ($1, 'A', 'Admitted', true, 2), ($1, 'R', 'Referred', true, 3)
        ON CONFLICT DO NOTHING
      `, [dispResult.rows[0].id]);
    }

    // Diagnosis Type
    const dtResult = await execute(`
      INSERT INTO agency_code_tables (agency_id, document_id, table_name, hl7_segment, hl7_field, description, version, status)
      VALUES ($1, $2, 'Diagnosis Type', 'DG1', 'DG1-6', 'V2.1 Rule #71 - Diagnosis Type codes', '2.1', 'active')
      ON CONFLICT DO NOTHING
      RETURNING id
    `, [agencyId, docId]);

    if (dtResult.rows.length > 0) {
      await execute(`
        INSERT INTO agency_code_values (code_table_id, code, description, active, sort_order)
        VALUES ($1, 'A', 'Admitting Diagnosis', true, 1), ($1, 'F', 'Final Diagnosis', true, 2),
               ($1, 'W', 'Working Diagnosis', true, 3), ($1, 'D', 'Discharge Diagnosis', true, 4)
        ON CONFLICT DO NOTHING
      `, [dtResult.rows[0].id]);
    }

    return NextResponse.json({
      success: true,
      message: 'V2.1 Specification Changes seeded successfully',
      data: {
        fieldsInserted,
        mappingsInserted,
        changesInserted,
        documentId: docId,
      },
    });

  } catch (error) {
    console.error('Error seeding V2.1 changes:', error);
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}

// GET endpoint to check status
export async function GET() {
  try {
    const changes = await query(`
      SELECT COUNT(*) as count FROM spec_changes
      WHERE description LIKE '%V2.1%'
    `);

    const fields = await query(`
      SELECT COUNT(*) as count FROM agency_field_definitions
      WHERE hl7_segment = 'ZBB'
    `);

    return NextResponse.json({
      success: true,
      seeded: {
        v21Changes: parseInt(changes[0]?.count || '0', 10),
        zbbFields: parseInt(fields[0]?.count || '0', 10),
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}
