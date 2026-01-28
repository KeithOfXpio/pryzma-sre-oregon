/**
 * GET /api/etl/status
 * Returns ETL status including pending changes and last scan info
 */

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET() {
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
      typeCounts[row.message_type] = parseInt(row.count);
    });

    return NextResponse.json({
      lastScan: syncStatus[0]?.last_sync_timestamp || null,
      recordsDetected: syncStatus[0]?.records_detected || 0,
      a01Count: typeCounts['A01'] || 0,
      a03Count: typeCounts['A03'] || 0,
      a08Count: typeCounts['A08'] || 0,
      pendingChanges: parseInt(pendingResult[0]?.count) || 0,
      syncDurationMs: syncStatus[0]?.sync_duration_ms || 0,
    });
  } catch (error) {
    console.error('Failed to get ETL status:', error);
    return NextResponse.json(
      { error: 'Failed to get ETL status' },
      { status: 500 }
    );
  }
}
