/**
 * GET /api/etl/status/vides
 *
 * Returns real-time VIDES assessment counts from the three assessment tables.
 * Replaces the previous hardcoded sample response (8A/4C/2I/14 total) with
 * live queries so the VIDES Assessment Status card and Dashboard stat cards
 * always reflect actual pending records.
 *
 * Also returns uniquePatientCount — distinct patients across all three tables —
 * used by the Dashboard "Total Individuals" VIDES stat card.
 */

import { NextResponse } from 'next/server';
import { query, isDatabaseAvailable } from '@/lib/db';

export async function GET() {
  const startTime = Date.now();

  const dbAvailable = await isDatabaseAvailable();

  if (!dbAvailable) {
    return NextResponse.json({
      lastScan: new Date().toISOString(),
      assessmentsDetected: 0,
      adultCount: 0,
      childCount: 0,
      infantCount: 0,
      pendingAssessments: 0,
      uniquePatientCount: 0,
      syncDurationMs: 0,
      demoMode: true,
    });
  }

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
        ) t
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
      demoMode:            false,
    });
  } catch (error) {
    console.error('[vides/status] error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch VIDES status', details: String(error) },
      { status: 500 }
    );
  }
}
