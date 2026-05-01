/**
 * POST /api/etl/scan/vides
 *
 * VIDES-specific assessment scan — completely separate from the ADT ETL scan
 * (/api/etl/scan) which queries change_log for A01/A03/A08 HL7 message types.
 *
 * Queries the three VIDES assessment tables for records with
 * status = 'unprocessed' (canonical ETL initial state).
 * See docs/memory/design_etl_queue_and_status.md.
 */

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function POST() {
  const startTime = Date.now();

  try {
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
    const total       = adultCount + childCount + infantCount;
    const durationMs  = Date.now() - startTime;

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
        ? `Total unprocessed: ${total} records (${typeLabel})`
        : 'No unprocessed VIDES assessments found',
      scanDetails: {
        tablesScanned: 3,
        tables: [
          { table: 'vides_adult_assessments',  query: "WHERE status = 'unprocessed'", records: adultCount,  duration: durationMs },
          { table: 'vides_child_assessments',  query: "WHERE status = 'unprocessed'", records: childCount,  duration: durationMs },
          { table: 'vides_infant_assessments', query: "WHERE status = 'unprocessed'", records: infantCount, duration: durationMs },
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
