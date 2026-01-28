// Pryzma SRE POC Demo - Standalone Scheduler (PostgreSQL Version)
// Runs at 5 specific times daily per DBHDS workflow:
// 7am, 10am, 1pm, 4pm, 7pm (per Traci's workflow)

import schedule from 'node-schedule';
import { Pool } from 'pg';

// Configuration
const API_URL = process.env.API_URL || 'http://localhost:3000';
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('DATABASE_URL environment variable is required');
  process.exit(1);
}

// Initialize PostgreSQL connection pool
const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

interface BatchSchedule {
  id: number;
  schedule_name: string;
  run_time: string;
  enabled: boolean;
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
    const pendingResult = await pool.query(
      'SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE'
    );
    const pendingCount = parseInt(pendingResult.rows[0]?.count || '0');

    if (pendingCount === 0) {
      log('No pending changes to process.');
      // Still update last_run for the batch
      await pool.query(
        'UPDATE batch_schedule SET last_run = $1 WHERE schedule_name = $2',
        [new Date().toISOString(), batchName]
      );
      return;
    }

    log(`Found ${pendingCount} pending changes.`);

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
    await pool.query(
      'UPDATE batch_schedule SET last_run = $1 WHERE schedule_name = $2',
      [new Date().toISOString(), batchName]
    );

    // Update scheduler config
    await pool.query(
      'UPDATE scheduler_config SET last_run = $1 WHERE id = 1',
      [new Date().toISOString()]
    );

  } catch (error) {
    log(`Pipeline error: ${error}`);
  }
}

async function initializeSchedulerConfig(): Promise<void> {
  // Ensure scheduler config exists
  const result = await pool.query('SELECT * FROM scheduler_config WHERE id = 1');

  if (result.rows.length === 0) {
    await pool.query(
      'INSERT INTO scheduler_config (id, enabled, interval_hours, last_run, next_run) VALUES (1, TRUE, 3, NULL, NULL)'
    );
    log('Scheduler config initialized.');
  }
}

async function startScheduler(): Promise<void> {
  log('='.repeat(60));
  log('Pryzma SRE Scheduler Starting (PostgreSQL)');
  log(`API URL: ${API_URL}`);
  log('='.repeat(60));

  // Initialize config
  await initializeSchedulerConfig();

  // Check if scheduler is enabled
  const configResult = await pool.query('SELECT * FROM scheduler_config WHERE id = 1');
  const config = configResult.rows[0] as SchedulerConfig | undefined;

  if (config && !config.enabled) {
    log('Scheduler is disabled. Enable via API or database to start scheduled runs.');
    return;
  }

  // Get all enabled batch schedules
  const schedulesResult = await pool.query(
    'SELECT * FROM batch_schedule WHERE enabled = TRUE ORDER BY run_time'
  );
  const schedules = schedulesResult.rows as BatchSchedule[];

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
      const currentSchedResult = await pool.query(
        'SELECT enabled FROM batch_schedule WHERE schedule_name = $1',
        [sched.schedule_name]
      );
      const currentSched = currentSchedResult.rows[0] as { enabled: boolean } | undefined;

      const currentConfigResult = await pool.query(
        'SELECT enabled FROM scheduler_config WHERE id = 1'
      );
      const currentConfig = currentConfigResult.rows[0] as { enabled: boolean } | undefined;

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
  const shutdown = async () => {
    log('Scheduler shutting down...');
    jobs.forEach(job => job.cancel());
    await pool.end();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

// Start the scheduler
startScheduler().catch(err => {
  console.error('Failed to start scheduler:', err);
  process.exit(1);
});
