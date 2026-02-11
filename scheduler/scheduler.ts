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

/**
 * Run ETL scan to detect changes from NextGen
 * In production, this would query NextGen via ODBC
 * In demo mode, it scans for updated_at > last_sync_timestamp
 */
async function runETLScan(): Promise<{ detected: number; a01: number; a03: number; a08: number }> {
  const startTime = Date.now();
  log('Running ETL scan to detect changes...');

  try {
    // Get the last sync timestamp
    const lastSyncResult = await pool.query(`
      SELECT last_sync_timestamp FROM etl_sync_status
      ORDER BY created_at DESC
      LIMIT 1
    `);

    const lastSync = lastSyncResult.rows[0]?.last_sync_timestamp || new Date('2000-01-01');

    // Find patients updated since last sync that don't already have pending changes
    const changedPatients = await pool.query(`
      SELECT
        p.id as patient_id,
        p.updated_at,
        v.id as visit_id,
        v.last_submitted_type,
        v.discharge_date
      FROM patients p
      LEFT JOIN patient_visits v ON v.patient_id = p.id
      WHERE p.updated_at > $1
        AND NOT EXISTS (
          SELECT 1 FROM change_log cl
          WHERE cl.patient_id = p.id
            AND cl.processed = FALSE
        )
      ORDER BY p.updated_at ASC
    `, [lastSync]);

    let a01Count = 0;
    let a03Count = 0;
    let a08Count = 0;

    // Process each changed patient
    for (const patient of changedPatients.rows) {
      let messageType = 'A08';

      if (!patient.last_submitted_type) {
        messageType = 'A01';
        a01Count++;
      } else if (patient.discharge_date && patient.last_submitted_type !== 'A03') {
        messageType = 'A03';
        a03Count++;
      } else {
        messageType = 'A08';
        a08Count++;
      }

      // Create change_log entry
      await pool.query(
        `INSERT INTO change_log (table_name, record_id, patient_id, operation, message_type, source_modified_at, processed)
         VALUES ($1, $2, $3, $4, $5, $6, FALSE)`,
        ['patients', patient.patient_id, patient.patient_id, 'ETL_SCAN', messageType, patient.updated_at]
      );
    }

    const durationMs = Date.now() - startTime;

    // Record the sync status
    await pool.query(
      `INSERT INTO etl_sync_status (last_sync_timestamp, records_detected, a01_count, a03_count, a08_count, sync_duration_ms)
       VALUES (NOW(), $1, $2, $3, $4, $5)`,
      [changedPatients.rows.length, a01Count, a03Count, a08Count, durationMs]
    );

    if (changedPatients.rows.length > 0) {
      log(`ETL scan complete: ${changedPatients.rows.length} changes detected (${a01Count} A01, ${a03Count} A03, ${a08Count} A08) in ${durationMs}ms`);
    } else {
      log(`ETL scan complete: No new changes detected (${durationMs}ms)`);
    }

    return { detected: changedPatients.rows.length, a01: a01Count, a03: a03Count, a08: a08Count };
  } catch (error) {
    log(`ETL scan error: ${error}`);
    return { detected: 0, a01: 0, a03: 0, a08: 0 };
  }
}

async function runPipeline(batchName: string): Promise<void> {
  log(`Starting scheduled pipeline run: ${batchName}...`);

  try {
    // Run ETL scan first to detect any changes
    const etlResult = await runETLScan();

    // Check if there are pending changes
    const pendingResult = await pool.query(
      'SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE'
    );
    const pendingCount = parseInt(pendingResult.rows[0]?.count || '0', 10);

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

/**
 * Run pre-flight validation at 11am EST
 * Validates all pending records and generates fix file for clinicians
 */
async function runPreflightValidation(batchName: string): Promise<void> {
  log(`Starting pre-flight validation: ${batchName}...`);

  try {
    // Run ETL scan first to detect any changes
    await runETLScan();

    // Call the preflight API
    const response = await fetch(`${API_URL}/api/pipeline/preflight`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        generateFile: true,
        sendNotifications: true,
      }),
    });

    if (!response.ok) {
      throw new Error(`Preflight API returned ${response.status}`);
    }

    const result = await response.json();
    log(`Pre-flight complete: ${result.validRecords} valid, ${result.errorRecords} with errors`);

    if (result.errorRecords > 0) {
      log(`Fix file generated: ${result.fixFile?.fileName || 'N/A'}`);
      log(`Scheduled submission: ${result.scheduledSubmission}`);

      // Send notifications
      await sendPreflightNotifications(result.preflightId);
    }

    // Update batch schedule last_run
    await pool.query(
      'UPDATE batch_schedule SET last_run = $1 WHERE schedule_name = $2',
      [new Date().toISOString(), batchName]
    );

  } catch (error) {
    log(`Pre-flight validation error: ${error}`);
  }
}

/**
 * Run submission batch at 3pm EST
 * Only submits records that passed pre-flight or were fixed
 */
async function runSubmissionBatch(batchName: string): Promise<void> {
  log(`Starting 3pm submission batch: ${batchName}...`);

  try {
    // Get today's preflight batch
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const preflightResult = await pool.query(`
      SELECT * FROM preflight_batches
      WHERE created_at >= $1
      ORDER BY created_at DESC
      LIMIT 1
    `, [todayStart.toISOString()]);

    const preflightBatch = preflightResult.rows[0];

    if (!preflightBatch) {
      log('No preflight batch found for today. Running standard pipeline...');
      await runPipeline(batchName);
      return;
    }

    // Get records that are clean or have been fixed
    const fixedErrorsResult = await pool.query(`
      SELECT COUNT(*) as count FROM preflight_error_status
      WHERE preflight_batch_id = $1 AND status = 'fixed'
    `, [preflightBatch.id]);
    const fixedCount = parseInt(fixedErrorsResult.rows[0]?.count || '0', 10);

    const pendingErrorsResult = await pool.query(`
      SELECT COUNT(*) as count FROM preflight_error_status
      WHERE preflight_batch_id = $1 AND status = 'pending' AND priority = 1
    `, [preflightBatch.id]);
    const pendingFatalCount = parseInt(pendingErrorsResult.rows[0]?.count || '0', 10);

    log(`Pre-flight status: ${preflightBatch.valid_records} clean, ${fixedCount} fixed, ${pendingFatalCount} still pending fatal errors`);

    if (pendingFatalCount > 0) {
      log(`Skipping ${pendingFatalCount} records with unfixed fatal errors (will retry tomorrow)`);
    }

    // Get visit IDs that are ready for submission (clean + fixed)
    const readyVisitsResult = await pool.query(`
      SELECT DISTINCT v.id as visit_id
      FROM patient_visits v
      JOIN patients p ON v.patient_id = p.id
      LEFT JOIN preflight_error_status pes ON pes.visit_id = v.id AND pes.preflight_batch_id = $1
      WHERE pes.id IS NULL  -- No errors at all
         OR pes.status = 'fixed'  -- Or all errors fixed
         OR pes.priority > 1  -- Or only warnings (not fatal)
      GROUP BY v.id
      HAVING COUNT(CASE WHEN pes.status = 'pending' AND pes.priority = 1 THEN 1 END) = 0
    `, [preflightBatch.id]);

    const readyVisitIds = readyVisitsResult.rows.map(r => r.visit_id);

    if (readyVisitIds.length === 0) {
      log('No records ready for submission.');
      await pool.query(
        'UPDATE batch_schedule SET last_run = $1 WHERE schedule_name = $2',
        [new Date().toISOString(), batchName]
      );
      return;
    }

    log(`Submitting ${readyVisitIds.length} records to DBHDS...`);

    // Call pipeline with specific visit IDs
    const response = await fetch(`${API_URL}/api/pipeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitIds: readyVisitIds }),
    });

    if (!response.ok) {
      throw new Error(`Pipeline API returned ${response.status}`);
    }

    const result = await response.json();
    log(`Submission complete: ${result.validRecords} accepted, ${result.rejectedRecords} rejected`);

    // Link submission batch to preflight batch
    if (result.batchId) {
      const submissionBatchResult = await pool.query(
        'SELECT id FROM batches WHERE batch_id = $1',
        [result.batchId]
      );
      if (submissionBatchResult.rows[0]) {
        await pool.query(
          'UPDATE preflight_batches SET linked_batch_id = $1, completed_at = NOW() WHERE id = $2',
          [submissionBatchResult.rows[0].id, preflightBatch.id]
        );
      }
    }

    // Update batch schedule last_run
    await pool.query(
      'UPDATE batch_schedule SET last_run = $1 WHERE schedule_name = $2',
      [new Date().toISOString(), batchName]
    );

  } catch (error) {
    log(`Submission batch error: ${error}`);
  }
}

/**
 * Send preflight notifications (email, SFTP, API push)
 */
async function sendPreflightNotifications(preflightId: string): Promise<void> {
  log(`Sending preflight notifications for ${preflightId}...`);

  try {
    const response = await fetch(`${API_URL}/api/pipeline/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preflightId }),
    });

    if (!response.ok) {
      log(`Notification API returned ${response.status}`);
      return;
    }

    const result = await response.json();
    log(`Notifications sent: email=${result.email?.status || 'N/A'}, sftp=${result.sftp?.status || 'N/A'}, api=${result.api?.status || 'N/A'}`);
  } catch (error) {
    log(`Notification error: ${error}`);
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

      // Route to appropriate handler based on schedule name
      if (sched.schedule_name === 'preflight_11am') {
        await runPreflightValidation(sched.schedule_name);
      } else if (sched.schedule_name === 'submission_3pm') {
        await runSubmissionBatch(sched.schedule_name);
      } else {
        await runPipeline(sched.schedule_name);
      }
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
