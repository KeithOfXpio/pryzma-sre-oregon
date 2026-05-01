/**
 * GET /api/etl/status/vides
 *
 * Returns real-time VIDES assessment counts from the three assessment tables.
 * Used by the Dashboard VIDES stat cards and the VIDES Assessment Status card.
 *
 * Returns uniquePatientCount — distinct patients across all three tables.
 */

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET() {
  const startTime = Date.now();

  try {
    const [adultRows, childRows, infantRows, uniqueRows] = await Promise.all([
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM vides_adult_assessments WHERE status = 'unprocessed'`
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM vides_child_assessments WHERE status = 'unprocessed'`
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM vides_infant_assessments WHERE status = 'unprocessed'`
      ),
      query<{ count: string }>(`
        SELECT COUNT(DISTINCT patient_id) AS count FROM (
          SELECT patient_id FROM vides_adult_assessments  WHERE status = 'unprocessed'
          UNION
          SELECT patient_id FROM vides_child_assessments  WHERE status = 'unprocessed'
          UNION
          SELECT patient_id FROM vides_infant_assessments WHERE status = 'unprocessed'
        ) AS combined_patients
      `),
    ]);

    const adultCount         = parseInt(adultRows[0]?.count  || '0', 10);
    const childCount         = parseInt(childRows[0]?.count  || '0', 10);
    const infantCount        = parseInt(infantRows[0]?.count || '0', 10);
    const uniquePatientCount = parseInt(uniqueRows[0]?.count || '0', 10);
    const total              = adultCount + childCount + infantCount;

    return NextResponse.json({
      lastScan:            new Date().toISOString(),
      assessmentsDetected: total,
      adultCount,
      childCount,
      infantCount,
      pendingAssessments:  total,
      uniquePatientCount,
      syncDurationMs:      Date.now() - startTime,
    });
  } catch (error) {
    console.error('[vides/status] error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch VIDES status', details: String(error) },
      { status: 500 }
    );
  }
}
