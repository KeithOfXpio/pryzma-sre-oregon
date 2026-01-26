// Pryzma SRE POC Demo - Dashboard Stats API
import { NextResponse } from 'next/server';
import { statsQueries, schedulerQueries } from '@/lib/db';

// GET /api/stats - Get dashboard statistics
export async function GET() {
  try {
    const totalPatients = (statsQueries.getTotalPatients.get() as { count: number }).count;
    const totalAdmissions = (statsQueries.getTotalAdmissions.get() as { count: number }).count;
    const totalDischarges = (statsQueries.getTotalDischarges.get() as { count: number }).count;
    const pendingRecords = (statsQueries.getPendingRecords.get() as { count: number }).count;
    const recentErrors = (statsQueries.getRecentErrors.get() as { count: number }).count;
    const recentBatches = statsQueries.getRecentBatches.all();

    // Get scheduler config
    const schedulerConfig = schedulerQueries.getConfig.get() as {
      enabled: boolean;
      interval_hours: number;
      last_run: string | null;
      next_run: string | null;
    } | undefined;

    return NextResponse.json({
      totalPatients,
      totalAdmissions,
      totalDischarges,
      pendingRecords,
      recentErrors,
      recentBatches,
      lastBatchTime: schedulerConfig?.last_run || null,
      nextBatchTime: schedulerConfig?.next_run || null,
      schedulerEnabled: schedulerConfig?.enabled ?? true,
    });
  } catch (error) {
    console.error('Error fetching stats:', error);
    return NextResponse.json(
      { error: 'Failed to fetch statistics' },
      { status: 500 }
    );
  }
}
