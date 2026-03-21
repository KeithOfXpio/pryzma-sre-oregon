// Pryzma SRE POC Demo - Scheduler API
import { NextRequest, NextResponse } from 'next/server';
import { schedulerQueries, changeLogQueries } from '@/lib/db';

// GET /api/scheduler - Get scheduler status
export async function GET() {
  try {
    const config = await schedulerQueries.getConfig() as {
      id: number;
      enabled: boolean;
      interval_hours: number;
      last_run: string | null;
      next_run: string | null;
    } | null;

    const pendingChanges = await changeLogQueries.getUnprocessed();

    return NextResponse.json({
      enabled: config?.enabled ?? true,
      intervalHours: config?.interval_hours ?? 2,
      lastRun: config?.last_run || null,
      nextRun: config?.next_run || null,
      pendingRecords: pendingChanges.length,
    });
  } catch (error) {
    console.error('Error fetching scheduler status:', error);
    return NextResponse.json(
      { error: 'Failed to fetch scheduler status' },
      { status: 500 }
    );
  }
}

// POST /api/scheduler - Update scheduler config or trigger run
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { action, enabled, intervalHours } = data;

    // Run modes: 'run-now' (default), 'run-preflight' (validate only), 'run-production' (submit to DBHDS)
    if (action === 'run-now' || action === 'run-preflight' || action === 'run-production') {
      // Set environment mode based on action
      const mode = action === 'run-production' ? 'production' : 'preflight';
      const customer_id = data.customer_id || 1; // Default to Fairfax CSB

      const response = await fetch(`${request.nextUrl.origin}/api/pipeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer_id }),
      });

      const result = await response.json();

      // Update last run time
      const now = new Date();
      const nextRun = new Date(now.getTime() + 2 * 60 * 60 * 1000);

      await schedulerQueries.updateConfig({
        enabled: true,
        interval_hours: 2,
        next_run: nextRun.toISOString(),
      });
      await schedulerQueries.updateLastRun(now.toISOString(), nextRun.toISOString());

      return NextResponse.json({
        success: true,
        message: `Pipeline executed (${mode} mode)`,
        mode,
        result,
      });
    }

    if (action === 'update-config') {
      const now = new Date();
      const hours = intervalHours || 2;
      const nextRun = new Date(now.getTime() + hours * 60 * 60 * 1000);

      await schedulerQueries.updateConfig({
        enabled: enabled ?? true,
        interval_hours: hours,
        next_run: nextRun.toISOString(),
      });

      return NextResponse.json({
        success: true,
        message: 'Scheduler config updated',
      });
    }

    return NextResponse.json(
      { error: 'Invalid action' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Error with scheduler:', error);
    return NextResponse.json(
      { error: 'Scheduler operation failed', details: String(error) },
      { status: 500 }
    );
  }
}
