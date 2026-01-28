/**
 * Pipeline Logger Service
 * Centralized logging for all pipeline operations
 */

import { pipelineLogQueries } from './db';
import { getEnvironmentMode } from './dbhds-client';

export type LogLevel = 'debug' | 'info' | 'warning' | 'error' | 'fatal';
export type EventType = 'start' | 'phase' | 'info' | 'warning' | 'error' | 'complete';
export type Phase = 'extract' | 'validate' | 'transform' | 'load' | 'submit' | null;

export interface LogEntry {
  id?: number;
  batch_id: string | null;
  run_id: string;
  event_type: EventType;
  phase: Phase;
  level: LogLevel;
  message: string;
  details?: string | null;
  error_code?: string | null;
  error_stack?: string | null;
  environment_mode?: string | null;
  records_processed?: number | null;
  records_valid?: number | null;
  records_rejected?: number | null;
  duration_ms?: number | null;
  created_at?: string;
}

/**
 * Pipeline Logger - manages logging for a single pipeline run
 */
export class PipelineLogger {
  private runId: string;
  private batchId: string | null = null;
  private startTime: number;
  private currentPhase: Phase = null;
  private environmentMode: string;

  constructor(runId?: string) {
    this.runId = runId || `RUN-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    this.startTime = Date.now();
    this.environmentMode = getEnvironmentMode();
  }

  getRunId(): string {
    return this.runId;
  }

  setBatchId(batchId: string): void {
    this.batchId = batchId;
  }

  setPhase(phase: Phase): void {
    this.currentPhase = phase;
  }

  /**
   * Log pipeline start
   */
  start(message: string = 'Pipeline execution started'): void {
    this.log('start', 'info', message);
  }

  /**
   * Log phase start
   */
  phaseStart(phase: Phase, message: string): void {
    this.currentPhase = phase;
    this.log('phase', 'info', message);
  }

  /**
   * Log informational message
   */
  info(message: string, details?: Record<string, unknown>): void {
    this.log('info', 'info', message, details);
  }

  /**
   * Log warning
   */
  warn(message: string, details?: Record<string, unknown>): void {
    this.log('warning', 'warning', message, details);
  }

  /**
   * Log error
   */
  error(message: string, error?: Error | unknown, errorCode?: string): void {
    const details: Record<string, unknown> = {};
    let errorStack: string | null = null;

    if (error instanceof Error) {
      details.errorName = error.name;
      details.errorMessage = error.message;
      errorStack = error.stack || null;
    } else if (error) {
      details.error = String(error);
    }

    this.log('error', 'error', message, details, errorCode, errorStack);
  }

  /**
   * Log fatal error (pipeline cannot continue)
   */
  fatal(message: string, error?: Error | unknown, errorCode?: string): void {
    const details: Record<string, unknown> = {};
    let errorStack: string | null = null;

    if (error instanceof Error) {
      details.errorName = error.name;
      details.errorMessage = error.message;
      errorStack = error.stack || null;
    } else if (error) {
      details.error = String(error);
    }

    this.log('error', 'fatal', message, details, errorCode, errorStack);
  }

  /**
   * Log pipeline completion
   */
  complete(
    message: string = 'Pipeline execution completed',
    stats?: { processed?: number; valid?: number; rejected?: number }
  ): void {
    const duration = Date.now() - this.startTime;
    this.logWithStats('complete', 'info', message, duration, stats);
  }

  /**
   * Core log method (fire and forget - async but doesn't block)
   */
  private log(
    eventType: EventType,
    level: LogLevel,
    message: string,
    details?: Record<string, unknown>,
    errorCode?: string | null,
    errorStack?: string | null
  ): void {
    pipelineLogQueries.insert({
      batch_id: this.batchId,
      run_id: this.runId,
      event_type: eventType,
      phase: this.currentPhase,
      level,
      message,
      details: details ? JSON.stringify(details) : null,
      error_code: errorCode || null,
      error_stack: errorStack || null,
      environment_mode: this.environmentMode,
      records_processed: null,
      records_valid: null,
      records_rejected: null,
      duration_ms: null,
    }).catch(err => {
      // Fallback to console if DB logging fails
      console.error('[PipelineLogger] Failed to write log:', err);
      console.log(`[${level.toUpperCase()}] ${message}`, details);
    });
  }

  /**
   * Log with stats (for completion)
   */
  private logWithStats(
    eventType: EventType,
    level: LogLevel,
    message: string,
    durationMs: number,
    stats?: { processed?: number; valid?: number; rejected?: number }
  ): void {
    pipelineLogQueries.insert({
      batch_id: this.batchId,
      run_id: this.runId,
      event_type: eventType,
      phase: this.currentPhase,
      level,
      message,
      details: stats ? JSON.stringify(stats) : null,
      error_code: null,
      error_stack: null,
      environment_mode: this.environmentMode,
      records_processed: stats?.processed ?? null,
      records_valid: stats?.valid ?? null,
      records_rejected: stats?.rejected ?? null,
      duration_ms: durationMs,
    }).catch(err => {
      console.error('[PipelineLogger] Failed to write completion log:', err);
    });
  }
}

/**
 * Get all logs (recent)
 */
export async function getAllLogs(): Promise<LogEntry[]> {
  return pipelineLogQueries.getAll() as Promise<LogEntry[]>;
}

/**
 * Get logs by run ID
 */
export async function getLogsByRunId(runId: string): Promise<LogEntry[]> {
  return pipelineLogQueries.getByRunId(runId) as Promise<LogEntry[]>;
}

/**
 * Get logs by batch ID
 */
export async function getLogsByBatchId(batchId: string): Promise<LogEntry[]> {
  return pipelineLogQueries.getByBatchId(batchId) as Promise<LogEntry[]>;
}

/**
 * Get recent errors
 */
export async function getRecentErrors(): Promise<LogEntry[]> {
  return pipelineLogQueries.getRecentErrors() as Promise<LogEntry[]>;
}

/**
 * Get error summary
 */
export async function getErrorSummary(): Promise<Array<{
  error_code: string;
  phase: string;
  count: number;
  last_occurrence: string;
}>> {
  return pipelineLogQueries.getErrorSummary() as Promise<Array<{
    error_code: string;
    phase: string;
    count: number;
    last_occurrence: string;
  }>>;
}

/**
 * Get pipeline stats
 */
export async function getPipelineStats(): Promise<{
  total_runs: number;
  error_count: number;
  completed_runs: number;
  avg_duration_ms: number;
} | null> {
  return pipelineLogQueries.getStats() as Promise<{
    total_runs: number;
    error_count: number;
    completed_runs: number;
    avg_duration_ms: number;
  } | null>;
}

/**
 * Cleanup old logs
 */
export async function cleanupOldLogs(): Promise<number> {
  const result = await pipelineLogQueries.cleanup();
  return result.rowCount ?? 0;
}

/**
 * Create a new pipeline logger instance
 */
export function createPipelineLogger(runId?: string): PipelineLogger {
  return new PipelineLogger(runId);
}
