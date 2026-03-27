/**
 * POST /api/sp/feedback/ack
 *
 * Marks inbound results as acknowledged.
 * Simulates the NextGen SP processing results into the clinician worklist.
 *
 * Body: { id: number } — acknowledge a single result
 *   or: { all: true }  — acknowledge all pending results
 */

import { NextResponse } from 'next/server';
import { stagingQueries } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (body.all === true) {
      await stagingQueries.acknowledgeAll();
      return NextResponse.json({
        success: true,
        message: 'All inbound results acknowledged',
      });
    }

    if (!body.id) {
      return NextResponse.json(
        { success: false, error: 'id is required (or pass { all: true })' },
        { status: 400 },
      );
    }

    await stagingQueries.acknowledgeInbound(body.id);

    return NextResponse.json({
      success: true,
      message: `Inbound result ${body.id} acknowledged`,
    });
  } catch (error) {
    console.error('SP feedback ack error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to acknowledge' },
      { status: 500 },
    );
  }
}
