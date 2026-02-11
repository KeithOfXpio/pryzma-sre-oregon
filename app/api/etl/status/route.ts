/**
 * GET /api/etl/status
 * Returns ETL status including pending changes and last scan info
 */

import { NextResponse } from 'next/server';
import { query, isDatabaseAvailable } from '@/lib/db';

export async function GET() {
  // Check if database is available - return mock data if not
  const dbAvailable = await isDatabaseAvailable();

  if (!dbAvailable) {
    // Return demo data when database is not connected
    return NextResponse.json({
      lastScan: new Date().toISOString(),
      recordsDetected: 12,
      a01Count: 5,
      a03Count: 4,
      a08Count: 3,
      pendingChanges: 12,
      syncDurationMs: 245,
      demoMode: true,
    });
  }

  try {
    // Get the most recent ETL sync status
    const syncStatus = await query(`
      SELECT
        last_sync_timestamp,
        records_detected,
        a01_count,
        a03_count,
        a08_count,
        sync_duration_ms
      FROM etl_sync_status
      ORDER BY created_at DESC
      LIMIT 1
    `);

    // Count pending changes
    const pendingResult = await query(`
      SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE
    `);

    // Count by message type
    const typeCountResult = await query(`
      SELECT
        message_type,
        COUNT(*) as count
      FROM change_log
      WHERE processed = FALSE
      GROUP BY message_type
    `);

    const typeCounts: Record<string, number> = {};
    typeCountResult.forEach((row) => {
      typeCounts[row.message_type] = parseInt(row.count, 10);
    });

    return NextResponse.json({
      lastScan: syncStatus[0]?.last_sync_timestamp || null,
      recordsDetected: syncStatus[0]?.records_detected || 0,
      a01Count: typeCounts['A01'] || 0,
      a03Count: typeCounts['A03'] || 0,
      a08Count: typeCounts['A08'] || 0,
      pendingChanges: parseInt(pendingResult[0]?.count || '0', 10),
      syncDurationMs: syncStatus[0]?.sync_duration_ms || 0,
      demoMode: false,
    });
  } catch (error) {
    console.error('Failed to get ETL status:', error);
    // Return demo data on error instead of failing
    return NextResponse.json({
      lastScan: new Date().toISOString(),
      recordsDetected: 12,
      a01Count: 5,
      a03Count: 4,
      a08Count: 3,
      pendingChanges: 12,
      syncDurationMs: 245,
      demoMode: true,
    });
  }
}
