/**
 * GET /api/etl/changes
 * Returns recent change_log entries for monitoring
 */

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET() {
  try {
    // Get recent changes (last 50)
    const changes = await query(`
      SELECT
        id,
        table_name,
        record_id,
        patient_id,
        operation,
        message_type,
        processed,
        created_at
      FROM change_log
      ORDER BY created_at DESC
      LIMIT 50
    `);

    return NextResponse.json({ changes });
  } catch (error) {
    console.error('Failed to load changes:', error);
    return NextResponse.json(
      { error: 'Failed to load changes' },
      { status: 500 }
    );
  }
}
