// GET /api/rejections - List rejections from ROADS results.xml.
// Query params:
//   include_fixed=true  → include rows already corrected (history view)
//   limit=N             → cap result count (default 100)

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const includeFixed = searchParams.get('include_fixed') === 'true';
    const limit = Math.min(Number(searchParams.get('limit')) || 100, 500);

    const sql = includeFixed
      ? `SELECT rq.*, b.file_type, b.batch_number
         FROM rejection_queue rq
         LEFT JOIN batches b ON rq.batch_id = b.id
         ORDER BY rq.created_at DESC LIMIT $1`
      : `SELECT rq.*, b.file_type, b.batch_number
         FROM rejection_queue rq
         LEFT JOIN batches b ON rq.batch_id = b.id
         WHERE rq.fixed = false
         ORDER BY rq.created_at DESC LIMIT $1`;

    const result = await query(sql, [limit]);
    return NextResponse.json({ rejections: result.rows });
  } catch (error) {
    console.error('Rejections error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: 'Internal server error', detail: message }, { status: 500 });
  }
}
