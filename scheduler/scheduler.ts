// Pryzma SRE POC Demo - Standalone Scheduler
// Runs every 2 hours to process new/changed records

import schedule from 'node-schedule';
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// Configuration
const INTERVAL_HOURS = 2;
const API_URL = process.env.API_URL || 'http://localhost:3000';
const DB_PATH = path.join(__dirname, '..', 'database', 'pryzma-sre.db');

// Initialize database connection
const db = new Database(DB_PATH);

interface SchedulerConfig {
  id: number;
  enabled: boolean;
  interval_hours: number;
  last_run: string | null;
  next_run: string | null;
}

function log(message: string) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${message}`);
}

async function runPipeline(): Promise<void> {
  log('Starting scheduled pipeline run...');

  try {
    // Check if there are pending changes
    const pendingChanges = db.prepare(
      'SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE'
    ).get() as { count: number };

    if (pendingChanges.count === 0) {
      log('No pending changes to process.');
      return;
    }

    log(`Found ${pendingChanges.count} pending changes.`);

    // Call the pipeline API
    const response = await fetch(`${API_URL}/api/pipeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    if (!response.ok) {
      throw new Error(`Pipeline API returned ${response.status}`);
    }

    const result = await response.json();
    log(`Pipeline completed: ${result.validRecords} valid, ${result.rejectedRecords} rejected`);

    // Update scheduler config
    const now = new Date();
    const nextRun = new Date(now.getTime() + INTERVAL_HOURS * 60 * 60 * 1000);

    db.prepare(`
      UPDATE scheduler_config SET
        last_run = ?,
        next_run = ?
      WHERE id = 1
    `).run(now.toISOString(), nextRun.toISOString());

    log(`Next run scheduled for: ${nextRun.toLocaleString()}`);
  } catch (error) {
    log(`Pipeline error: ${error}`);
  }
}

function initializeSchedulerConfig(): void {
  // Ensure scheduler config exists
  const config = db.prepare('SELECT * FROM scheduler_config WHERE id = 1').get();

  if (!config) {
    const now = new Date();
    const nextRun = new Date(now.getTime() + INTERVAL_HOURS * 60 * 60 * 1000);

    db.prepare(`
      INSERT INTO scheduler_config (id, enabled, interval_hours, last_run, next_run)
      VALUES (1, TRUE, ?, NULL, ?)
    `).run(INTERVAL_HOURS, nextRun.toISOString());

    log('Scheduler config initialized.');
  }
}

function startScheduler(): void {
  log('='.repeat(60));
  log('Pryzma SRE Scheduler Starting');
  log(`Interval: Every ${INTERVAL_HOURS} hours`);
  log(`API URL: ${API_URL}`);
  log('='.repeat(60));

  // Initialize config
  initializeSchedulerConfig();

  // Schedule job to run every 2 hours
  const job = schedule.scheduleJob(`0 */${INTERVAL_HOURS} * * *`, async () => {
    // Check if scheduler is enabled
    const config = db.prepare('SELECT * FROM scheduler_config WHERE id = 1').get() as SchedulerConfig | undefined;

    if (config && !config.enabled) {
      log('Scheduler is disabled, skipping run.');
      return;
    }

    await runPipeline();
  });

  log(`Scheduler started. Next run: ${job.nextInvocation()?.toLocaleString()}`);

  // Also run immediately if there are pending changes
  setTimeout(async () => {
    const config = db.prepare('SELECT * FROM scheduler_config WHERE id = 1').get() as SchedulerConfig | undefined;
    const pendingChanges = db.prepare(
      'SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE'
    ).get() as { count: number };

    if (config?.enabled && pendingChanges.count > 0) {
      log('Found pending changes, running initial pipeline...');
      await runPipeline();
    }
  }, 5000);

  // Handle graceful shutdown
  process.on('SIGINT', () => {
    log('Scheduler shutting down...');
    job.cancel();
    db.close();
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    log('Scheduler shutting down...');
    job.cancel();
    db.close();
    process.exit(0);
  });
}

// Start the scheduler
startScheduler();
