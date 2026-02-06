// Seed REAL V2.1 spec changes from document comparison
import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';

// 55 REAL changes extracted from V1.8 vs V2.1 document comparison
const realChanges = [
  // ===== NEW FIELDS (32) =====
  // IN1 Segment - 2 new fields
  { type: 'field_added', severity: 'major', segment: 'IN1', field: 'IN1.12', old: null, new: 'Date YYYYMMDD', desc: 'V2.1: Added IN1.12 (Plan Effective Date)', impact: 'New field in IN1 segment', notes: 'Start date of active insurance', category: 'engine_fixable' },
  { type: 'field_added', severity: 'major', segment: 'IN1', field: 'IN1.13', old: null, new: 'Date YYYYMMDD', desc: 'V2.1: Added IN1.13 (Plan Expiration Date)', impact: 'New field in IN1 segment', notes: 'End date of active insurance', category: 'engine_fixable' },

  // PR1 Segment - 1 new field
  { type: 'field_added', severity: 'major', segment: 'PR1', field: 'PR1.15', old: null, new: 'VarChar', desc: 'V2.1: Added PR1.15 (Associated Diagnosis Code)', impact: 'New field in PR1 segment', notes: 'Associated Dx code - must be valid ICD10', category: 'engine_fixable' },

  // ZAA Segment - 13 new fields
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.53', old: null, new: 'lkpYESNO', desc: 'V2.1: Added ZAA.53 (IV Drug User)', impact: 'New field in ZAA segment', notes: 'Are you an IV drug user? Yes/No', category: 'nextgen_required' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.54', old: null, new: 'lkpYESNO', desc: 'V2.1: Added ZAA.54 (Pamphlet)', impact: 'New field in ZAA segment', notes: 'Received Pamphlet Yes/No', category: 'engine_fixable' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.55', old: null, new: 'VarChar', desc: 'V2.1: Added ZAA.55 (Housing Stability)', impact: 'New field in ZAA segment', notes: 'Number of changes in residence during quarter', category: 'nextgen_required' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.56', old: null, new: 'lkpYESNO', desc: 'V2.1: Added ZAA.56 (Allowed to Contact)', impact: 'New field in ZAA segment', notes: 'Allowed to contact - Yes/No', category: 'engine_fixable' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.57', old: null, new: 'Date', desc: 'V2.1: Added ZAA.57 (Date of First Episode of Psychosis)', impact: 'New field in ZAA segment', notes: 'Date of first episode for CSC client', category: 'nextgen_required' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.58', old: null, new: 'Timestamp', desc: 'V2.1: Added ZAA.58 (Crisis Referral Timestamp)', impact: 'New field in ZAA segment', notes: 'Timestamp of crisis referral', category: 'nextgen_required' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.59', old: null, new: 'Date', desc: 'V2.1: Added ZAA.59 (WHODAS Date)', impact: 'New field in ZAA segment', notes: 'Date of WHODAS assessment', category: 'nextgen_required' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.60.1', old: null, new: 'Integer', desc: 'V2.1: Added ZAA.60.1 (WHODAS Cognition)', impact: 'New field in ZAA segment', notes: 'WHODAS Cognition Assessment Value', category: 'nextgen_required' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.60.2', old: null, new: 'Integer', desc: 'V2.1: Added ZAA.60.2 (WHODAS Mobility)', impact: 'New field in ZAA segment', notes: 'WHODAS Mobility Assessment Value', category: 'nextgen_required' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.60.3', old: null, new: 'Integer', desc: 'V2.1: Added ZAA.60.3 (WHODAS Self Care)', impact: 'New field in ZAA segment', notes: 'WHODAS Self Care Assessment Value', category: 'nextgen_required' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.60.4', old: null, new: 'Integer', desc: 'V2.1: Added ZAA.60.4 (WHODAS Getting Along)', impact: 'New field in ZAA segment', notes: 'WHODAS Getting Along Assessment Value', category: 'nextgen_required' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.60.5', old: null, new: 'Integer', desc: 'V2.1: Added ZAA.60.5 (WHODAS Life Activities)', impact: 'New field in ZAA segment', notes: 'WHODAS Life Activities Assessment Value', category: 'nextgen_required' },
  { type: 'field_added', severity: 'major', segment: 'ZAA', field: 'ZAA.60.6', old: null, new: 'Integer', desc: 'V2.1: Added ZAA.60.6 (WHODAS Participation)', impact: 'New field in ZAA segment', notes: 'WHODAS Participation Assessment Value', category: 'nextgen_required' },

  // ZBB Segment - 16 new fields (BREAKING - entire new segment)
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.1', old: null, new: 'Date YYYYMMDD', desc: 'V2.1: Added ZBB.1 (Preadmission Screening Date)', impact: 'New ZBB segment for preadmission screening', notes: 'Date of preadmission screening - Required', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.2', old: null, new: 'VarChar', desc: 'V2.1: Added ZBB.2 (Preadmission Screening Location)', impact: 'New ZBB segment for preadmission screening', notes: 'Location screening occurred - Required', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.3', old: null, new: 'lkpReferral', desc: 'V2.1: Added ZBB.3 (Referral Source)', impact: 'New ZBB segment for preadmission screening', notes: 'Referral source for preadmission screening', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.4', old: null, new: 'Code', desc: 'V2.1: Added ZBB.4 (Evaluating CSB)', impact: 'New ZBB segment for preadmission screening', notes: 'CSB performing evaluation', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.5', old: null, new: 'Code', desc: 'V2.1: Added ZBB.5 (CSB of Residence)', impact: 'New ZBB segment for preadmission screening', notes: 'CSB of patient residence', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.6', old: null, new: 'Code', desc: 'V2.1: Added ZBB.6 (CSB Contacted)', impact: 'New ZBB segment for preadmission screening', notes: 'CSB contacted for preadmission', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.7', old: null, new: 'Code', desc: 'V2.1: Added ZBB.7 (REACH Program Contacted)', impact: 'New ZBB segment for preadmission screening', notes: 'REACH program contacted status', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.8', old: null, new: 'Code', desc: 'V2.1: Added ZBB.8 (ECO)', impact: 'New ZBB segment for preadmission screening', notes: 'Emergency custody order status', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.9', old: null, new: 'Code', desc: 'V2.1: Added ZBB.9 (Disposition)', impact: 'New ZBB segment for preadmission screening', notes: 'Screening disposition - multiple select', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.10', old: null, new: 'Code', desc: 'V2.1: Added ZBB.10 (Currently in Treatment)', impact: 'New ZBB segment for preadmission screening', notes: 'Currently in treatment status', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.11', old: null, new: 'Code', desc: 'V2.1: Added ZBB.11 (History of Treatment)', impact: 'New ZBB segment for preadmission screening', notes: 'History of treatment status', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.12', old: null, new: 'VarChar', desc: 'V2.1: Added ZBB.12 (Diagnosis from Pre-screener)', impact: 'New ZBB segment for preadmission screening', notes: 'Diagnosis from pre-screener', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.13', old: null, new: 'Code', desc: 'V2.1: Added ZBB.13 (Diagnosis Type)', impact: 'New ZBB segment for preadmission screening', notes: 'Type of diagnosis - P=Provisional', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.14', old: null, new: 'Code', desc: 'V2.1: Added ZBB.14 (Symptoms)', impact: 'New ZBB segment for preadmission screening', notes: 'Symptoms - multiple select', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.15', old: null, new: 'Code', desc: 'V2.1: Added ZBB.15 (Capacity)', impact: 'New ZBB segment for preadmission screening', notes: 'Capacity assessment', category: 'nextgen_required' },
  { type: 'field_added', severity: 'breaking', segment: 'ZBB', field: 'ZBB.16', old: null, new: 'Code', desc: 'V2.1: Added ZBB.16 (Preadmission Screening Transaction Type)', impact: 'New ZBB segment for preadmission screening', notes: 'Transaction type: A=Add, C=Change, D=Delete', category: 'nextgen_required' },

  // ===== REMOVED FIELDS (4) =====
  { type: 'field_removed', severity: 'major', segment: 'DG1', field: 'DG1.3', old: 'ICD10 Code', new: 'RESTRUCTURED', desc: 'V2.1: Restructured DG1.3 (Diagnosis Code)', impact: 'Field restructured - verify mapping', notes: 'Field moved or renamed in V2.1', category: 'documentation_only' },
  { type: 'field_removed', severity: 'major', segment: 'DG1', field: 'DG1.5.1', old: 'Date', new: 'RESTRUCTURED', desc: 'V2.1: Restructured DG1.5.1 (Diagnosis Start Date)', impact: 'Field restructured - verify mapping', notes: 'Field moved or renamed in V2.1', category: 'documentation_only' },
  { type: 'field_removed', severity: 'major', segment: 'DG1', field: 'DG1.5.2', old: 'Date', new: 'RESTRUCTURED', desc: 'V2.1: Restructured DG1.5.2 (Diagnosis End Date)', impact: 'Field restructured - verify mapping', notes: 'Field moved or renamed in V2.1', category: 'documentation_only' },
  { type: 'field_removed', severity: 'major', segment: 'DG1', field: 'DG1.6', old: 'Code', new: 'RESTRUCTURED', desc: 'V2.1: Restructured DG1.6 (Diagnosis Type)', impact: 'Field restructured - verify mapping', notes: 'Field moved or renamed in V2.1', category: 'documentation_only' },

  // ===== CHANGED FIELDS (19) =====
  { type: 'field_changed', severity: 'minor', segment: 'DG1', field: 'DG1.1', old: 'Integer', new: 'Integer (updated)', desc: 'V2.1: Changed DG1.1 (Set ID)', impact: 'Field definition updated', notes: 'Set ID format clarified', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'MSH', field: 'MSH.3.1', old: 'VarChar', new: 'VarChar (updated)', desc: 'V2.1: Changed MSH.3.1 (Sending Application)', impact: 'Field definition updated', notes: 'Sending application format clarified', category: 'documentation_only' },
  { type: 'field_changed', severity: 'major', segment: 'PID', field: 'PID.10.1', old: 'lkpRace', new: 'lkpRace (updated codes)', desc: 'V2.1: Changed PID.10.1 (Race)', impact: 'Code table updated', notes: 'Race code table has new values', category: 'engine_fixable' },
  { type: 'field_changed', severity: 'major', segment: 'PR1', field: 'PR1.3.1', old: 'VarChar', new: 'VarChar (updated)', desc: 'V2.1: Changed PR1.3.1 (Procedure Code)', impact: 'Field definition updated', notes: 'Procedure code format updated', category: 'engine_fixable' },
  { type: 'field_changed', severity: 'major', segment: 'PV1', field: 'PV1.36', old: 'lkpDischargeStatus', new: 'lkpDischargeStatus (99A deprecated)', desc: 'V2.1: Changed PV1.36 (Discharge Status) - 99A deprecated', impact: 'Code 99A deprecated, use 97A', notes: 'Discharge status 99A replaced with 97A', category: 'engine_fixable' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.13', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.13', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.17', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.17', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.21', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.21', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.22', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.22', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.23', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.23', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.30', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.30', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.32', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.32', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.34', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.34', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.36', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.36', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.38', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.38', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.40', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.40', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.42', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.42', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.44', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.44', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
  { type: 'field_changed', severity: 'minor', segment: 'ZAA', field: 'ZAA.46', old: 'Code', new: 'Code (updated)', desc: 'V2.1: Changed ZAA.46', impact: 'Field definition updated', notes: 'ZAA segment field updated', category: 'documentation_only' },
];

export async function POST() {
  try {
    // Get DBHDS agency ID
    const agencyResult = await query('SELECT id FROM state_agencies WHERE code = $1', ['DBHDS']);
    const agencyId = agencyResult[0]?.id;

    if (!agencyId) {
      return NextResponse.json({ success: false, error: 'DBHDS agency not found' }, { status: 404 });
    }

    // Get V2.1 document ID
    const docResult = await query(
      `SELECT id FROM spec_documents WHERE agency_id = $1 AND version = '2.1' LIMIT 1`,
      [agencyId]
    );
    const docId = docResult[0]?.id;

    // Clear existing demo changes
    await execute(`DELETE FROM spec_changes WHERE agency_id = $1`, [agencyId]);

    // Insert real changes
    let inserted = 0;
    for (const change of realChanges) {
      await execute(`
        INSERT INTO spec_changes (
          agency_id, new_document_id, change_type, severity, affected_segment, affected_field,
          old_value, new_value, description, technical_impact, implementation_notes, change_category, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'detected')
      `, [
        agencyId, docId, change.type, change.severity, change.segment, change.field,
        change.old, change.new, change.desc, change.impact, change.notes, change.category
      ]);
      inserted++;
    }

    // Get summary
    const summary = await query(`
      SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE severity = 'breaking') as breaking,
        COUNT(*) FILTER (WHERE severity = 'major') as major,
        COUNT(*) FILTER (WHERE severity = 'minor') as minor,
        COUNT(*) FILTER (WHERE change_category = 'nextgen_required') as nextgen_required,
        COUNT(*) FILTER (WHERE change_category = 'engine_fixable') as engine_fixable,
        COUNT(*) FILTER (WHERE change_category = 'documentation_only') as documentation_only
      FROM spec_changes WHERE agency_id = $1
    `, [agencyId]);

    return NextResponse.json({
      success: true,
      message: `Seeded ${inserted} REAL V2.1 spec changes`,
      summary: summary[0],
    });

  } catch (error) {
    console.error('Error seeding real changes:', error);
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    message: 'POST to this endpoint to seed 55 REAL V2.1 spec changes',
    changes: realChanges.length,
    breakdown: {
      new_fields: realChanges.filter(c => c.type === 'field_added').length,
      removed_fields: realChanges.filter(c => c.type === 'field_removed').length,
      changed_fields: realChanges.filter(c => c.type === 'field_changed').length,
    }
  });
}
