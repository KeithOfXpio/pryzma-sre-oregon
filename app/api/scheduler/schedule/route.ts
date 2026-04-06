// Pryzma SRE - Batch Schedule Management API
// Supports preflight (11am), submission (3pm), and production batch schedules
import { NextRequest, NextResponse } from 'next/server';
import { batchScheduleQueries, batchQueries, changeLogQueries, execute, query } from '@/lib/db';

interface BatchSchedule {
  id: number;
  schedule_name: string;
  run_time: string;
  enabled: boolean;
  last_run: string | null;
  next_run: string | null;
  description: string;
  schedule_type: string | null; // 'preflight', 'submission', or 'production'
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
export async function GET(request: NextRequest) {
  try {
    // Pagination for recent runs
    const { searchParams } = new URL(request.url);
    const runsLimit = parseInt(searchParams.get('runs_limit') || '10', 10);
    const runsOffset = parseInt(searchParams.get('runs_offset') || '0', 10);

    // Get all batch schedules
    const schedules = await batchScheduleQueries.getAll() as BatchSchedule[];

    // Calculate next run for each schedule
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const schedulesWithNextRun = schedules.map(schedule => {
      const todayRun = new Date(`${today}T${schedule.run_time}:00`);
      const tomorrowRun = new Date(`${tomorrow}T${schedule.run_time}:00`);

      // If today's run time has passed, next run is tomorrow
      const nextRun = todayRun > now ? todayRun : tomorrowRun;

      return {
        ...schedule,
        next_run: nextRun.toISOString(),
        // Infer schedule_type from name if not set
        schedule_type: schedule.schedule_type ||
          (schedule.schedule_name.includes('preflight') ? 'preflight' :
           schedule.schedule_name.includes('submission') ? 'submission' : 'production'),
      };
    });

    // Categorize schedules by type
    const categorized = {
      preflight: schedulesWithNextRun.filter(s =>
        s.schedule_type === 'preflight' || s.schedule_name.includes('preflight')
      ),
      submission: schedulesWithNextRun.filter(s =>
        s.schedule_type === 'submission' || s.schedule_name.includes('submission')
      ),
      production: schedulesWithNextRun.filter(s =>
        s.schedule_type === 'production' ||
        (!s.schedule_name.includes('preflight') && !s.schedule_name.includes('submission'))
      ),
    };

    // Get recent batches (paginated)
    const { batches: recentBatches, total: totalBatches } = await batchQueries.getAll({ limit: runsLimit, offset: runsOffset }) as { batches: Batch[]; total: number };

    // Map batches to include schedule name based on time
    const recentRuns = recentBatches.map(batch => {
      // Extract time from batch_id (format: BATCH-YYYY-MM-DD-HH)
      const batchTime = batch.batch_id.split('-').slice(-1)[0];
      let scheduleName = 'manual';
      let scheduleType = 'production';

      // Match batch time to schedule
      if (batchTime === '07') scheduleName = 'morning_batch_1';
      else if (batchTime === '10') scheduleName = 'morning_batch_2';
      else if (batchTime === '11') { scheduleName = 'preflight_11am'; scheduleType = 'preflight'; }
      else if (batchTime === '13') scheduleName = 'afternoon_batch_1';
      else if (batchTime === '15') { scheduleName = 'submission_3pm'; scheduleType = 'submission'; }
      else if (batchTime === '16') scheduleName = 'afternoon_batch_2';
      else if (batchTime === '19') scheduleName = 'evening_batch';

      return {
        ...batch,
        schedule_name: scheduleName,
        schedule_type: scheduleType,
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

    // Get pending records count — VIDES uses sample data, ADT uses change_log
    const submissionType = searchParams.get('submission_type') || 'adt';
    let pendingCount: number;
    if (submissionType === 'vides') {
      // Sample data — will be replaced with real VIDES assessment queries once tables are migrated
      pendingCount = 14;
    } else {
      const pendingChanges = await changeLogQueries.getUnprocessed();
      pendingCount = pendingChanges.length;
    }

    // Get next scheduled run (prioritize preflight workflow)
    const enabledSchedules = schedulesWithNextRun.filter(s => s.enabled);
    const nextScheduled = enabledSchedules
      .sort((a, b) => new Date(a.next_run!).getTime() - new Date(b.next_run!).getTime())[0];

    // Check if preflight workflow is active (both preflight and submission enabled)
    const preflightActive = categorized.preflight.some(s => s.enabled);
    const submissionActive = categorized.submission.some(s => s.enabled);
    const workflowMode = preflightActive && submissionActive ? 'preflight' : 'production';

    return NextResponse.json({
      schedules: schedulesWithNextRun,
      categorized,
      recentRuns,
      totalRuns: totalBatches || recentRuns.length,
      stats: {
        todayRuns,
        todayRecords,
        todayRejections,
        pendingRecords: pendingCount,
        nextScheduledRun: nextScheduled?.next_run || null,
      },
      workflowMode,
      summary: {
        total: schedules.length,
        enabled: enabledSchedules.length,
        preflightEnabled: preflightActive,
        submissionEnabled: submissionActive,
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

// POST /api/scheduler/schedule - Toggle schedule, run batch, or set workflow mode
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { action, scheduleId, enabled, scheduleName, scheduleType, workflowMode, runTime, description } = data;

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

    // Set workflow mode (preflight or production)
    if (action === 'set-workflow-mode') {
      // Get all schedules
      const allSchedules = await batchScheduleQueries.getAll() as BatchSchedule[];

      if (workflowMode === 'preflight') {
        // Enable preflight (11am) and submission (3pm) schedules
        // Disable production batches during those times
        for (const schedule of allSchedules) {
          const isPreflight = schedule.schedule_name.includes('preflight') || schedule.schedule_type === 'preflight';
          const isSubmission = schedule.schedule_name.includes('submission') || schedule.schedule_type === 'submission';

          if (isPreflight || isSubmission) {
            await batchScheduleQueries.updateEnabled({ id: schedule.id, enabled: true });
          }
        }

        return NextResponse.json({
          success: true,
          message: 'Preflight workflow enabled (11am validation, 3pm submission)',
          mode: 'preflight',
        });
      } else if (workflowMode === 'production') {
        // Disable preflight and submission schedules
        for (const schedule of allSchedules) {
          const isPreflight = schedule.schedule_name.includes('preflight') || schedule.schedule_type === 'preflight';
          const isSubmission = schedule.schedule_name.includes('submission') || schedule.schedule_type === 'submission';

          if (isPreflight || isSubmission) {
            await batchScheduleQueries.updateEnabled({ id: schedule.id, enabled: false });
          }
        }

        return NextResponse.json({
          success: true,
          message: 'Production workflow enabled (direct batch submissions)',
          mode: 'production',
        });
      }

      return NextResponse.json(
        { error: 'Invalid workflow mode. Use "preflight" or "production"' },
        { status: 400 }
      );
    }

    // Create a new schedule
    if (action === 'create') {
      if (!scheduleName || !runTime) {
        return NextResponse.json(
          { error: 'scheduleName and runTime are required' },
          { status: 400 }
        );
      }

      await execute(
        `INSERT INTO batch_schedule (schedule_name, run_time, enabled, description, schedule_type)
         VALUES ($1, $2, $3, $4, $5)`,
        [scheduleName, runTime, enabled ?? true, description || null, scheduleType || 'production']
      );

      return NextResponse.json({
        success: true,
        message: `Schedule '${scheduleName}' created`,
      });
    }

    // Update schedule time or description
    if (action === 'update') {
      if (!scheduleId && !scheduleName) {
        return NextResponse.json(
          { error: 'scheduleId or scheduleName is required' },
          { status: 400 }
        );
      }

      const updates: string[] = [];
      const params: (string | boolean | number)[] = [];
      let paramIndex = 1;

      if (runTime) {
        updates.push(`run_time = $${paramIndex++}`);
        params.push(runTime);
      }
      if (description !== undefined) {
        updates.push(`description = $${paramIndex++}`);
        params.push(description);
      }
      if (enabled !== undefined) {
        updates.push(`enabled = $${paramIndex++}`);
        params.push(enabled);
      }
      if (scheduleType) {
        updates.push(`schedule_type = $${paramIndex++}`);
        params.push(scheduleType);
      }

      if (updates.length === 0) {
        return NextResponse.json(
          { error: 'No fields to update' },
          { status: 400 }
        );
      }

      const whereClause = scheduleId ? `id = $${paramIndex}` : `schedule_name = $${paramIndex}`;
      params.push(scheduleId || scheduleName);

      await execute(`UPDATE batch_schedule SET ${updates.join(', ')} WHERE ${whereClause}`, params);

      return NextResponse.json({
        success: true,
        message: 'Schedule updated',
      });
    }

    // Run a batch immediately
    if (action === 'run-now') {
      const scheduleTypeToRun = scheduleType || 'production';

      // Determine which endpoint to call based on schedule type
      let endpoint = '/api/pipeline';
      let body: Record<string, unknown> = {};

      if (scheduleTypeToRun === 'preflight' || scheduleName?.includes('preflight')) {
        endpoint = '/api/pipeline/preflight';
        body = { generateFile: true, sendNotifications: true };
      }
      // For submission, we call the regular pipeline but it will check for preflight batch

      // Trigger the appropriate pipeline
      const response = await fetch(`${request.nextUrl.origin}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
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
        message: `${scheduleTypeToRun} batch executed`,
        result,
      });
    }

    return NextResponse.json(
      { error: 'Invalid action. Use: toggle, set-workflow-mode, create, update, or run-now' },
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
