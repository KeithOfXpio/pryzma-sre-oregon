/**
 * GET /api/health
 * Health check endpoint for monitoring and load balancers
 * Returns system status and component health
 */

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  version: string;
  uptime: number;
  checks: {
    database: { status: 'up' | 'down'; latencyMs?: number; error?: string };
    memory: { status: 'ok' | 'warning'; usedMb: number; totalMb: number };
  };
}

const startTime = Date.now();

export async function GET() {
  const health: HealthStatus = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    uptime: Math.floor((Date.now() - startTime) / 1000),
    checks: {
      database: { status: 'up' },
      memory: { status: 'ok', usedMb: 0, totalMb: 0 },
    },
  };

  // Check database connectivity
  try {
    const dbStart = Date.now();
    await query('SELECT 1 as health_check');
    health.checks.database = {
      status: 'up',
      latencyMs: Date.now() - dbStart,
    };
  } catch (error) {
    health.checks.database = {
      status: 'down',
      error: String(error).substring(0, 100),
    };
    health.status = 'unhealthy';
  }

  // Check memory usage
  const memUsage = process.memoryUsage();
  const usedMb = Math.round(memUsage.heapUsed / 1024 / 1024);
  const totalMb = Math.round(memUsage.heapTotal / 1024 / 1024);
  health.checks.memory = {
    status: usedMb > totalMb * 0.9 ? 'warning' : 'ok',
    usedMb,
    totalMb,
  };

  if (health.checks.memory.status === 'warning') {
    health.status = health.status === 'healthy' ? 'degraded' : health.status;
  }

  // Return appropriate status code
  const statusCode = health.status === 'healthy' ? 200 :
                     health.status === 'degraded' ? 200 : 503;

  return NextResponse.json(health, { status: statusCode });
}
