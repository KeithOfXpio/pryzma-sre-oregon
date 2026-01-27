// Pryzma SRE POC Demo - Standalone Scheduler
// Runs at 5 specific times daily per DBHDS workflow:
// 7am, 10am, 1pm, 4pm, 7pm (per Traci's workflow)

import schedule from 'node-schedule';
import Database from 'better-sqlite3';
import path from 'path';

// Configuration
const API_URL = process.env.API_URL || 'http://localhost:3000';
const DB_PATH = path.join(__dirname, '..', 'database', 'pryzma-sre.db');

// Initialize database connection
const db = new Database(DB_PATH);

interface BatchSchedule {
  id: number;
  schedule_name: string;
  run_time: string;
  enabled: number;
  last_run: string | null;
  next_run: string | null;
  description: string | null;
}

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

async function runPipeline(batchName: string): Promise<void> {
  log(`Starting scheduled pipeline run: ${batchName}...`);

  try {
    // Check if there are pending changes
    const pendingChanges = db.prepare(
      'SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE'
    ).get() as { count: number };

    if (pendingChanges.count === 0) {
      log('No pending changes to process.');
      // Still update last_run for the batch
      db.prepare(`
        UPDATE batch_schedule SET last_run = ? WHERE schedule_name = ?
      `).run(new Date().toISOString(), batchName);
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

    // Update batch schedule last_run
    db.prepare(`
      UPDATE batch_schedule SET last_run = ? WHERE schedule_name = ?
    `).run(new Date().toISOString(), batchName);

    // Update scheduler config
    const now = new Date();
    db.prepare(`
      UPDATE scheduler_config SET last_run = ? WHERE id = 1
    `).run(now.toISOString());

  } catch (error) {
    log(`Pipeline error: ${error}`);
  }
}

function initializeSchedulerConfig(): void {
  // Ensure scheduler config exists
  const config = db.prepare('SELECT * FROM scheduler_config WHERE id = 1').get();

  if (!config) {
    db.prepare(`
      INSERT INTO scheduler_config (id, enabled, interval_hours, last_run, next_run)
      VALUES (1, TRUE, 3, NULL, NULL)
    `).run();
    log('Scheduler config initialized.');
  }
}

function startScheduler(): void {
  log('='.repeat(60));
  log('Pryzma SRE Scheduler Starting');
  log(`API URL: ${API_URL}`);
  log('='.repeat(60));

  // Initialize config
  initializeSchedulerConfig();

  // Check if scheduler is enabled
  const config = db.prepare('SELECT * FROM scheduler_config WHERE id = 1').get() as SchedulerConfig | undefined;
  if (config && !config.enabled) {
    log('Scheduler is disabled. Enable via API or database to start scheduled runs.');
    return;
  }

  // Get all enabled batch schedules
  const schedules = db.prepare(
    'SELECT * FROM batch_schedule WHERE enabled = 1 ORDER BY run_time'
  ).all() as BatchSchedule[];

  if (schedules.length === 0) {
    log('No enabled batch schedules found.');
    return;
  }

  log(`Found ${schedules.length} batch schedules:`);

  const jobs: schedule.Job[] = [];

  for (const sched of schedules) {
    const [hour, minute] = sched.run_time.split(':').map(Number);

    // Create cron expression for daily run at this time
    const cronExpr = `${minute} ${hour} * * *`;

    const job = schedule.scheduleJob(cronExpr, async () => {
      // Re-check if still enabled
      const currentSched = db.prepare(
        'SELECT enabled FROM batch_schedule WHERE schedule_name = ?'
      ).get(sched.schedule_name) as { enabled: number } | undefined;

      const currentConfig = db.prepare(
        'SELECT enabled FROM scheduler_config WHERE id = 1'
      ).get() as { enabled: number } | undefined;

      if (!currentSched?.enabled || !currentConfig?.enabled) {
        log(`Skipping ${sched.schedule_name} - disabled`);
        return;
      }

      await runPipeline(sched.schedule_name);
    });

    jobs.push(job);
    log(`  - ${sched.schedule_name}: ${sched.run_time} (${sched.description || 'no description'})`);
    log(`    Next run: ${job.nextInvocation()?.toLocaleString()}`);
  }

  log('='.repeat(60));
  log('Scheduler is running. Batches will execute at scheduled times.');
  log('='.repeat(60));

  // Handle graceful shutdown
  const shutdown = () => {
    log('Scheduler shutting down...');
    jobs.forEach(job => job.cancel());
    db.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

// Start the scheduler
startScheduler();
