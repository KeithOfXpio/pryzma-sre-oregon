/**
 * GET /api/sp/status
 *
 * Returns overall SP simulation status:
 * - Pending outbound records count
 * - Sent records count
 * - Error records count
 * - Unacknowledged inbound results count
 * - Last SP run timestamp
 */

import { NextResponse } from 'next/server';
import { stagingQueries } from '@/lib/db';

export async function GET() {
  try {
    const status = await stagingQueries.getStatus();

    return NextResponse.json({
      success: true,
      ...status,
    });
  } catch (error) {
    console.error('SP status error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to get status' },
      { status: 500 },
    );
  }
}
