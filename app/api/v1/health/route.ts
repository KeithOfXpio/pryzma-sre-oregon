/**
 * GET /api/v1/health
 * EHR Integration Health Check
 *
 * No API key required — this is a health check for EHR integrations
 * to verify the SRE is up and accepting data before pushing records.
 *
 * Returns: database status, pipeline status, last submission time, API version.
 */

import { NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';

export async function GET() {
  const health: {
    status: 'healthy' | 'degraded' | 'unhealthy';
    version: string;
    timestamp: string;
    database: 'up' | 'down';
    pipeline: string;
    last_submission: string | null;
    accepted_api_versions: string[];
    db_latency_ms?: number;
  } = {
    status: 'healthy',
    version: '2.1',
    timestamp: new Date().toISOString(),
    database: 'up',
    pipeline: 'idle',
    last_submission: null,
    accepted_api_versions: ['v1'],
  };

  // Check database
  try {
    const dbStart = Date.now();
    await query('SELECT 1 as health_check');
    health.db_latency_ms = Date.now() - dbStart;
  } catch {
    health.database = 'down';
    health.status = 'unhealthy';
    return NextResponse.json(health, { status: 503 });
  }

  // Check pipeline status — look at scheduler config and recent batches
  try {
    const schedulerConfig = await queryOne('SELECT * FROM scheduler_config WHERE id = 1');
    if (schedulerConfig?.enabled) {
      health.pipeline = 'scheduled';
    }

    // Check for pending change_log entries
    const pending = await queryOne<{ count: string }>(
      'SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE'
    );
    if (parseInt(pending?.count || '0') > 0) {
      health.pipeline = `queued (${pending?.count} pending)`;
    }
  } catch {
    // Non-fatal — pipeline status is informational
  }

  // Last submission time
  try {
    const lastMsg = await queryOne(
      'SELECT sent_at FROM hl7_messages WHERE sent_at IS NOT NULL ORDER BY sent_at DESC LIMIT 1'
    );
    health.last_submission = lastMsg?.sent_at || null;
  } catch {
    // Non-fatal
  }

  const statusCode = health.status === 'healthy' ? 200 : 503;
  return NextResponse.json(health, { status: statusCode });
}
