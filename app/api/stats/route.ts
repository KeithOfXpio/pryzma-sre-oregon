// Pryzma SRE POC Demo - Dashboard Stats API
import { NextResponse } from 'next/server';
import { statsQueries, schedulerQueries } from '@/lib/db';

// GET /api/stats - Get dashboard statistics
export async function GET() {
  try {
    // All queries are now async
    const [
      totalPatients,
      totalAdmissions,
      totalUpdates,
      totalDischarges,
      pendingRecords,
      recentErrors,
      totalPendingRejections,
      recentBatches,
      schedulerConfig,
    ] = await Promise.all([
      statsQueries.getTotalPatients(),
      statsQueries.getTotalAdmissions(),
      statsQueries.getTotalUpdates(),
      statsQueries.getTotalDischarges(),
      statsQueries.getPendingRecords(),
      statsQueries.getRecentErrors(),
      statsQueries.getTotalPendingRejections(),
      statsQueries.getRecentBatches(),
      schedulerQueries.getConfig(),
    ]);

    return NextResponse.json({
      totalPatients,
      totalAdmissions,
      totalUpdates,
      totalDischarges,
      pendingRecords,
      recentErrors,
      totalPendingRejections,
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
