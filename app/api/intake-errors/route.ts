// GET /api/intake-errors - List Pryzma-side intake errors (caught BEFORE submission to ROADS)
//
// These are distinct from /api/rejections — that endpoint surfaces OHA-returned
// errors after submission. Intake errors are caught at the Pryzma boundary:
// storage failures (length overflow), validation failures, auth failures.
//
// Query params:
//   include_resolved=true → include rows already corrected
//   limit=N (default 100, max 500)

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const includeResolved = searchParams.get('include_resolved') === 'true';
    const limit = Math.min(Number(searchParams.get('limit')) || 100, 500);

    const sql = includeResolved
      ? `SELECT ie.*, cp.client_id, cp.last_name, cp.first_name
         FROM intake_errors ie
         LEFT JOIN client_profiles cp ON ie.client_profile_id = cp.id
         ORDER BY ie.created_at DESC LIMIT $1`
      : `SELECT ie.*, cp.client_id, cp.last_name, cp.first_name
         FROM intake_errors ie
         LEFT JOIN client_profiles cp ON ie.client_profile_id = cp.id
         WHERE ie.resolved = false
         ORDER BY ie.created_at DESC LIMIT $1`;

    const errors = await query(sql, [limit]);

    const counts = await query(
      `SELECT
         COUNT(*) FILTER (WHERE resolved = false)::int AS open_count,
         COUNT(*) FILTER (WHERE resolved = true)::int AS resolved_count,
         COUNT(*) FILTER (WHERE resolved = false AND source = 'storage')::int AS storage_errors,
         COUNT(*) FILTER (WHERE resolved = false AND source = 'validation')::int AS validation_errors
       FROM intake_errors`
    );

    return NextResponse.json({
      errors: errors.rows,
      counts: counts.rows[0] || { open_count: 0, resolved_count: 0, storage_errors: 0, validation_errors: 0 },
    });
  } catch (error) {
    console.error('Intake errors fetch:', error);
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: 'Internal server error', detail: message }, { status: 500 });
  }
}

// PATCH /api/intake-errors - Mark error(s) as resolved
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const ids: number[] = Array.isArray(body.ids) ? body.ids : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: 'ids array required' }, { status: 400 });
    }
    const result = await query(
      `UPDATE intake_errors SET resolved = true, resolved_at = NOW() WHERE id = ANY($1::int[]) RETURNING id`,
      [ids]
    );
    return NextResponse.json({ status: 'ok', resolved: result.rowCount });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: 'Internal server error', detail: message }, { status: 500 });
  }
}
