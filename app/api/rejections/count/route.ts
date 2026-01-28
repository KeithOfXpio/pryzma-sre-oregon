// Lightweight endpoint for rejection count badge
import { NextResponse } from 'next/server';
import { rejectionStatsQueries } from '@/lib/db';

export async function GET() {
  try {
    const summary = await rejectionStatsQueries.getSummary() as {
      total: number;
      pending: number;
      in_progress: number;
      fixed: number;
      dismissed: number;
    } | null;

    return NextResponse.json({
      pending: summary?.pending || 0,
      in_progress: summary?.in_progress || 0,
      total: summary?.total || 0,
    });
  } catch (error) {
    console.error('Error fetching rejection count:', error);
    return NextResponse.json({ pending: 0, in_progress: 0, total: 0 });
  }
}
