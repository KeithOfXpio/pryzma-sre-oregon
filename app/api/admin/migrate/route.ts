/**
 * POST /api/admin/migrate
 * Run database migrations to add missing columns
 */

import { NextResponse } from 'next/server';
import { execute, query } from '@/lib/db';

export async function POST() {
  const results: string[] = [];

  try {
    // Add last_submitted_type to patient_visits if missing
    try {
      await execute(`
        ALTER TABLE patient_visits
        ADD COLUMN IF NOT EXISTS last_submitted_type TEXT
      `);
      results.push('Added last_submitted_type to patient_visits');
    } catch (e) {
      results.push(`last_submitted_type: ${e}`);
    }

    // Add last_submitted_at to patient_visits if missing
    try {
      await execute(`
        ALTER TABLE patient_visits
        ADD COLUMN IF NOT EXISTS last_submitted_at TIMESTAMP
      `);
      results.push('Added last_submitted_at to patient_visits');
    } catch (e) {
      results.push(`last_submitted_at: ${e}`);
    }

    // Ensure etl_sync_status table exists
    try {
      await execute(`
        CREATE TABLE IF NOT EXISTS etl_sync_status (
          id SERIAL PRIMARY KEY,
          last_sync_timestamp TIMESTAMP NOT NULL,
          records_detected INTEGER DEFAULT 0,
          a01_count INTEGER DEFAULT 0,
          a03_count INTEGER DEFAULT 0,
          a08_count INTEGER DEFAULT 0,
          sync_duration_ms INTEGER,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);
      results.push('Ensured etl_sync_status table exists');
    } catch (e) {
      results.push(`etl_sync_status: ${e}`);
    }

    // Add patient_id and message_type to change_log if missing
    try {
      await execute(`
        ALTER TABLE change_log
        ADD COLUMN IF NOT EXISTS patient_id INTEGER
      `);
      results.push('Added patient_id to change_log');
    } catch (e) {
      results.push(`patient_id: ${e}`);
    }

    try {
      await execute(`
        ALTER TABLE change_log
        ADD COLUMN IF NOT EXISTS message_type TEXT
      `);
      results.push('Added message_type to change_log');
    } catch (e) {
      results.push(`message_type: ${e}`);
    }

    try {
      await execute(`
        ALTER TABLE change_log
        ADD COLUMN IF NOT EXISTS source_modified_at TIMESTAMP
      `);
      results.push('Added source_modified_at to change_log');
    } catch (e) {
      results.push(`source_modified_at: ${e}`);
    }

    // Verify the columns exist now
    const visitCols = await query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'patient_visits'
    `);

    const changeLogCols = await query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'change_log'
    `);

    return NextResponse.json({
      success: true,
      message: 'Migration completed',
      results,
      patient_visits_columns: visitCols.map((c: { column_name: string }) => c.column_name),
      change_log_columns: changeLogCols.map((c: { column_name: string }) => c.column_name),
    });

  } catch (error) {
    console.error('Migration error:', error);
    return NextResponse.json(
      { success: false, error: 'Migration failed', details: String(error), results },
      { status: 500 }
    );
  }
}
