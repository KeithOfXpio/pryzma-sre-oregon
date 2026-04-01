// Pending Hold Queue Detail API
// GET /api/pending/[id] — Full message detail for the side drawer
// Includes preflight error breakdown when preflight_batch_id is present.

import { NextRequest, NextResponse } from 'next/server';
import { holdQueueQueries } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: idParam } = await params;
    const id = parseInt(idParam, 10);

    if (isNaN(id)) {
      return NextResponse.json(
        { error: 'Invalid id' },
        { status: 400 }
      );
    }

    const record = await holdQueueQueries.getById(id);

    if (!record) {
      return NextResponse.json(
        { error: 'Hold queue record not found' },
        { status: 404 }
      );
    }

    // Fetch preflight error details if this record has a preflight linkage
    let preflightErrors: any[] = [];
    if (record.preflight_batch_id && record.visit_id) {
      try {
        preflightErrors = await holdQueueQueries.getPreflightErrors(
          record.preflight_batch_id,
          record.visit_id
        );
      } catch {
        // preflight_error_status table may not exist — not fatal
      }
    }

    return NextResponse.json({ record, preflightErrors });

  } catch (error) {
    console.error(`GET /api/pending/${(await params).id} error:`, error);
    return NextResponse.json(
      { error: 'Failed to fetch record detail' },
      { status: 500 }
    );
  }
}
