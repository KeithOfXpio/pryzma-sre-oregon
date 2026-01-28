// Pryzma SRE - 5x Daily Batch Schedule API
// Per Traci's workflow: 7am, 10am, 1pm, 4pm, 7pm
import { NextRequest, NextResponse } from 'next/server';
import { batchScheduleQueries, batchQueries, changeLogQueries, statsQueries } from '@/lib/db';

interface BatchSchedule {
  id: number;
  schedule_name: string;
  run_time: string;
  enabled: number;
  last_run: string | null;
  next_run: string | null;
  description: string;
  created_at: string;
}

interface Batch {
  id: number;
  batch_id: string;
  status: string;
  total_records: number;
  valid_records: number;
  rejected_records: number;
  completed_at: string;
}

// GET /api/scheduler/schedule - Get all schedules and recent runs
export async function GET() {
  try {
    // Get all batch schedules
    const schedules = await batchScheduleQueries.getAll() as BatchSchedule[];

    // Calculate next run for each schedule
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const schedulesWithNextRun = schedules.map(schedule => {
      const [hours, minutes] = schedule.run_time.split(':').map(Number);
      const todayRun = new Date(`${today}T${schedule.run_time}:00`);
      const tomorrowRun = new Date(`${tomorrow}T${schedule.run_time}:00`);

      // If today's run time has passed, next run is tomorrow
      const nextRun = todayRun > now ? todayRun : tomorrowRun;

      return {
        ...schedule,
        next_run: nextRun.toISOString(),
      };
    });

    // Get recent batches (last 10)
    const recentBatches = await batchQueries.getAll() as Batch[];

    // Map batches to include schedule name based on time
    const recentRuns = recentBatches.slice(0, 10).map(batch => {
      // Extract time from batch_id (format: BATCH-YYYY-MM-DD-HH)
      const batchTime = batch.batch_id.split('-').slice(-1)[0];
      let scheduleName = 'manual';

      // Match batch time to schedule
      if (batchTime === '07') scheduleName = 'morning_batch_1';
      else if (batchTime === '10') scheduleName = 'morning_batch_2';
      else if (batchTime === '13') scheduleName = 'afternoon_batch_1';
      else if (batchTime === '16') scheduleName = 'afternoon_batch_2';
      else if (batchTime === '19') scheduleName = 'evening_batch';

      return {
        ...batch,
        schedule_name: scheduleName,
      };
    });

    // Calculate today's stats
    const todayStart = new Date(today).toISOString();
    const todayBatches = recentBatches.filter(b =>
      b.completed_at && b.completed_at >= todayStart
    );

    const todayRuns = todayBatches.length;
    const todayRecords = todayBatches.reduce((sum, b) => sum + (b.total_records || 0), 0);
    const todayRejections = todayBatches.reduce((sum, b) => sum + (b.rejected_records || 0), 0);

    // Get pending records count
    const pendingChanges = await changeLogQueries.getUnprocessed();

    // Get next scheduled run
    const nextScheduled = schedulesWithNextRun
      .filter(s => s.enabled)
      .sort((a, b) => new Date(a.next_run!).getTime() - new Date(b.next_run!).getTime())[0];

    return NextResponse.json({
      schedules: schedulesWithNextRun,
      recentRuns,
      stats: {
        todayRuns,
        todayRecords,
        todayRejections,
        pendingRecords: pendingChanges.length,
        nextScheduledRun: nextScheduled?.next_run || null,
      },
    });
  } catch (error) {
    console.error('Error fetching schedule data:', error);
    return NextResponse.json(
      { error: 'Failed to fetch schedule data', details: String(error) },
      { status: 500 }
    );
  }
}

// POST /api/scheduler/schedule - Toggle schedule or run batch
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { action, scheduleId, enabled, scheduleName } = data;

    // Toggle a schedule enabled/disabled
    if (action === 'toggle') {
      await batchScheduleQueries.updateEnabled({
        id: scheduleId,
        enabled: enabled,
      });

      return NextResponse.json({
        success: true,
        message: `Schedule ${enabled ? 'enabled' : 'disabled'}`,
      });
    }

    // Run a batch immediately
    if (action === 'run-now') {
      // Trigger the pipeline
      const response = await fetch(`${request.nextUrl.origin}/api/pipeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      const result = await response.json();

      // Update last_run for the schedule if not manual
      if (scheduleName && scheduleName !== 'manual') {
        const allSchedules = await batchScheduleQueries.getAll() as BatchSchedule[];
        const schedule = allSchedules.find(s => s.schedule_name === scheduleName);

        if (schedule) {
          await batchScheduleQueries.updateLastRun({
            id: schedule.id,
            last_run: new Date().toISOString(),
          });
        }
      }

      return NextResponse.json({
        success: true,
        message: 'Batch executed',
        result,
      });
    }

    return NextResponse.json(
      { error: 'Invalid action' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Error with schedule action:', error);
    return NextResponse.json(
      { error: 'Schedule action failed', details: String(error) },
      { status: 500 }
    );
  }
}
