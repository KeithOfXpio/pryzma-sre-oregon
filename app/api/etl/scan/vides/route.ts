/**
 * POST /api/etl/scan/vides
 *
 * VIDES-specific assessment scan — completely separate from the ADT ETL scan
 * (/api/etl/scan) which queries change_log for A01/A03/A08 HL7 message types.
 *
 * This endpoint queries the patients table for VIDES-eligible records (those
 * with a date_of_birth) and classifies each by age into the three WaMS
 * assessment types: adult (≥18), child (3–17), infant (<3).
 *
 * Scans vides_adult_assessments, vides_child_assessments, and
 * vides_infant_assessments for records with status = 'unprocessed'
 * (the canonical ETL initial state; see design_etl_queue_and_status.md).
 */

import { NextResponse } from 'next/server';
import { query, isDatabaseAvailable } from '@/lib/db';

function getAssessmentType(dob: string): 'adult' | 'child' | 'infant' {
  const age = Math.floor(
    (Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000)
  );
  if (age < 3)  return 'infant';
  if (age < 18) return 'child';
  return 'adult';
}

export async function POST() {
  const startTime = Date.now();

  const dbAvailable = await isDatabaseAvailable();

  if (!dbAvailable) {
    // Demo mode — return small plausible set
    return NextResponse.json({
      success: true,
      recordsDetected: 4,
      adultCount: 2,
      childCount: 2,
      infantCount: 0,
      durationMs: Date.now() - startTime,
      message: 'Demo mode: 4 VIDES assessments pending (2 Adult, 2 Child, 0 Infant)',
      demoMode: true,
      scanDetails: {
        tablesScanned: 1,
        tables: [
          { table: 'patients', query: 'SELECT WHERE date_of_birth IS NOT NULL', records: 4, changes: 4, duration: 120 },
        ],
        changedRecords: [
          { id: 1, type: 'adult', reason: 'ETL_SCAN: Demo PersonA — pending VIDES submission' },
          { id: 2, type: 'child', reason: 'ETL_SCAN: Demo PersonB — pending VIDES submission' },
          { id: 3, type: 'adult', reason: 'ETL_SCAN: Demo PersonC — pending VIDES submission' },
          { id: 4, type: 'child', reason: 'ETL_SCAN: Demo PersonD — pending VIDES submission' },
        ],
      },
    });
  }

  try {
    // Query VIDES assessment tables (not patients directly) — only patients
    // who actually have a pending VIDES assessment record qualify.
    type AssessmentRow = {
      patient_id: number;
      consumer_id: string;
      first_name: string;
      last_name: string;
      date_of_birth: string;
      assessment_type: string;
    };

    const [adultRows, childRows, infantRows] = await Promise.all([
      query<AssessmentRow>(
        `SELECT patient_record.id AS patient_id,
                patient_record.consumer_id,
                patient_record.first_name,
                patient_record.last_name,
                patient_record.date_of_birth,
                'adult' AS assessment_type
         FROM vides_adult_assessments AS adult_assessment
         JOIN patients                AS patient_record ON patient_record.id = adult_assessment.patient_id
         WHERE adult_assessment.status = 'unprocessed'
         ORDER BY adult_assessment.id`
      ),
      query<AssessmentRow>(
        `SELECT patient_record.id AS patient_id,
                patient_record.consumer_id,
                patient_record.first_name,
                patient_record.last_name,
                patient_record.date_of_birth,
                'child' AS assessment_type
         FROM vides_child_assessments AS child_assessment
         JOIN patients                AS patient_record ON patient_record.id = child_assessment.patient_id
         WHERE child_assessment.status = 'unprocessed'
         ORDER BY child_assessment.id`
      ),
      query<AssessmentRow>(
        `SELECT patient_record.id AS patient_id,
                patient_record.consumer_id,
                patient_record.first_name,
                patient_record.last_name,
                patient_record.date_of_birth,
                'infant' AS assessment_type
         FROM vides_infant_assessments AS infant_assessment
         JOIN patients                 AS patient_record ON patient_record.id = infant_assessment.patient_id
         WHERE infant_assessment.status = 'unprocessed'
         ORDER BY infant_assessment.id`
      ),
    ]);

    const adultCount  = adultRows.length;
    const childCount  = childRows.length;
    const infantCount = infantRows.length;

    const changedRecords: Array<{ id: number; type: string; reason: string }> = [
      ...adultRows.map(r => ({
        id: r.patient_id,
        type: 'adult',
        reason: `ETL_SCAN: ${r.first_name} ${r.last_name} (${r.consumer_id})`,
      })),
      ...childRows.map(r => ({
        id: r.patient_id,
        type: 'child',
        reason: `ETL_SCAN: ${r.first_name} ${r.last_name} (${r.consumer_id})`,
      })),
      ...infantRows.map(r => ({
        id: r.patient_id,
        type: 'infant',
        reason: `ETL_SCAN: ${r.first_name} ${r.last_name} (${r.consumer_id})`,
      })),
    ];

    const total = adultCount + childCount + infantCount;
    const durationMs = Date.now() - startTime;

    const typeParts: string[] = [];
    if (adultCount  > 0) typeParts.push(`${adultCount} Adult`);
    if (childCount  > 0) typeParts.push(`${childCount} Child`);
    if (infantCount > 0) typeParts.push(`${infantCount} Infant`);
    const typeLabel = typeParts.join(', ') || 'none';

    return NextResponse.json({
      success: true,
      recordsDetected: total,
      adultCount,
      childCount,
      infantCount,
      durationMs,
      message: total > 0
        ? `Total pending: ${total} records (${typeLabel})`
        : 'No VIDES-eligible patients found',
      demoMode: false,
      scanDetails: {
        tablesScanned: 3,
        tables: [
          { table: 'vides_adult_assessments',  query: "SELECT WHERE status = 'unprocessed'", records: adultCount,  changes: adultCount,  duration: durationMs },
          { table: 'vides_child_assessments',  query: "SELECT WHERE status = 'unprocessed'", records: childCount,  changes: childCount,  duration: durationMs },
          { table: 'vides_infant_assessments', query: "SELECT WHERE status = 'unprocessed'", records: infantCount, changes: infantCount, duration: durationMs },
        ],
        changedRecords,
      },
    });
  } catch (error) {
    console.error('[VIDES scan] error:', error);
    return NextResponse.json(
      { success: false, error: 'VIDES scan failed', details: String(error) },
      { status: 500 }
    );
  }
}
