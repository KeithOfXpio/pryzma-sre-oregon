/**
 * GET /api/logs
 * Pipeline Logs API - View and analyze pipeline execution logs
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  getAllLogs,
  getLogsByRunId,
  getLogsByBatchId,
  getRecentErrors,
  getErrorSummary,
  getPipelineStats,
  cleanupOldLogs,
} from '@/lib/pipeline-logger';

/**
 * GET /api/logs - Get pipeline logs
 * GET /api/logs?run_id=xxx - Get logs for specific run
 * GET /api/logs?batch_id=xxx - Get logs for specific batch
 * GET /api/logs?errors=true - Get recent errors only
 * GET /api/logs?summary=true - Get error summary
 * GET /api/logs?stats=true - Get pipeline stats
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const runId = searchParams.get('run_id');
    const batchId = searchParams.get('batch_id');
    const errorsOnly = searchParams.get('errors') === 'true';
    const summary = searchParams.get('summary') === 'true';
    const stats = searchParams.get('stats') === 'true';

    // Get pipeline stats
    if (stats) {
      const pipelineStats = await getPipelineStats();
      return NextResponse.json({
        success: true,
        stats: pipelineStats,
      });
    }

    // Get error summary
    if (summary) {
      const errorSummary = await getErrorSummary();
      return NextResponse.json({
        success: true,
        errorSummary,
        totalErrorTypes: errorSummary.length,
      });
    }

    // Get logs by run ID
    if (runId) {
      const logs = await getLogsByRunId(runId);
      return NextResponse.json({
        success: true,
        runId,
        logs,
        count: logs.length,
      });
    }

    // Get logs by batch ID
    if (batchId) {
      const logs = await getLogsByBatchId(batchId);
      return NextResponse.json({
        success: true,
        batchId,
        logs,
        count: logs.length,
      });
    }

    // Get recent errors only
    if (errorsOnly) {
      const errors = await getRecentErrors();
      return NextResponse.json({
        success: true,
        errors,
        count: errors.length,
      });
    }

    // Get all recent logs
    const logs = await getAllLogs();
    const pipelineStats = await getPipelineStats();

    return NextResponse.json({
      success: true,
      logs,
      count: logs.length,
      stats: pipelineStats,
    });
  } catch (err) {
    console.error('Error fetching logs:', err);
    return NextResponse.json(
      { error: 'Failed to fetch logs', details: String(err) },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/logs - Cleanup old logs (90+ days)
 */
export async function DELETE() {
  try {
    const deletedCount = await cleanupOldLogs();
    return NextResponse.json({
      success: true,
      message: `Cleaned up ${deletedCount} old log entries`,
      deletedCount,
    });
  } catch (err) {
    console.error('Error cleaning up logs:', err);
    return NextResponse.json(
      { error: 'Failed to cleanup logs', details: String(err) },
      { status: 500 }
    );
  }
}
