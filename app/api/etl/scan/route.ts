/**
 * POST /api/etl/scan
 * Runs an ETL scan to detect changes since last sync
 * In production, this would query NextGen via ODBC
 * In demo mode, it scans for updated_at > last_sync_timestamp
 */

import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';

export async function POST() {
  const startTime = Date.now();

  try {
    // Get the last sync timestamp
    const lastSyncResult = await query(`
      SELECT last_sync_timestamp FROM etl_sync_status
      ORDER BY created_at DESC
      LIMIT 1
    `);

    const lastSync = lastSyncResult[0]?.last_sync_timestamp || new Date('2000-01-01');

    // Find patients updated since last sync that don't already have pending changes
    const changedPatients = await query(`
      SELECT
        p.id as patient_id,
        p.updated_at,
        v.id as visit_id,
        v.last_submitted_type,
        v.discharge_date
      FROM patients p
      LEFT JOIN patient_visits v ON v.patient_id = p.id
      WHERE p.updated_at > $1
        AND NOT EXISTS (
          SELECT 1 FROM change_log cl
          WHERE cl.patient_id = p.id
            AND cl.processed = FALSE
        )
      ORDER BY p.updated_at ASC
    `, [lastSync]);

    let a01Count = 0;
    let a03Count = 0;
    let a08Count = 0;

    // Process each changed patient
    for (const patient of changedPatients) {
      let messageType = 'A08';

      if (!patient.last_submitted_type) {
        messageType = 'A01';
        a01Count++;
      } else if (patient.discharge_date && patient.last_submitted_type !== 'A03') {
        messageType = 'A03';
        a03Count++;
      } else {
        messageType = 'A08';
        a08Count++;
      }

      // Create change_log entry
      await execute(
        `INSERT INTO change_log (table_name, record_id, patient_id, operation, message_type, source_modified_at, processed)
         VALUES ($1, $2, $3, $4, $5, $6, FALSE)`,
        ['patients', patient.patient_id, patient.patient_id, 'ETL_SCAN', messageType, patient.updated_at]
      );
    }

    const durationMs = Date.now() - startTime;

    // Record the sync status
    await execute(
      `INSERT INTO etl_sync_status (last_sync_timestamp, records_detected, a01_count, a03_count, a08_count, sync_duration_ms)
       VALUES (NOW(), $1, $2, $3, $4, $5)`,
      [changedPatients.length, a01Count, a03Count, a08Count, durationMs]
    );

    return NextResponse.json({
      success: true,
      recordsDetected: changedPatients.length,
      a01Count,
      a03Count,
      a08Count,
      durationMs,
      message: changedPatients.length > 0
        ? `Detected ${changedPatients.length} changed records (${a01Count} A01, ${a03Count} A03, ${a08Count} A08)`
        : 'No new changes detected',
    });
  } catch (error) {
    console.error('ETL scan error:', error);
    return NextResponse.json(
      { error: 'ETL scan failed', details: String(error) },
      { status: 500 }
    );
  }
}
