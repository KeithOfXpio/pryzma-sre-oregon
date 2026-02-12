// Seed submission configurations for each agency
// Defines how batches are formatted and transported to state agencies
// Idempotent: uses ON CONFLICT-safe logic
import { Pool } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('DATABASE_URL environment variable is required');
  process.exit(1);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

interface SubmissionConfigDef {
  agency_code: string;
  format_type: string;
  transport_type: string;
  endpoint_url: string | null;
  endpoint_port: number | null;
  auth_type: string | null;
  auth_config_json: object;
  file_naming_pattern: string | null;
  batch_schedule_json: object | null;
  retry_config_json: object;
}

const configs: SubmissionConfigDef[] = [
  // Virginia DBHDS — HL7 v2.8 ADT via SFTP (production) and Mirth (staging)
  {
    agency_code: 'DBHDS',
    format_type: 'hl7_v28',
    transport_type: 'sftp',
    endpoint_url: 'sftp.dbhds.virginia.gov',
    endpoint_port: 22,
    auth_type: 'sftp_key',
    auth_config_json: {
      username_env: 'DBHDS_SFTP_USER',
      key_path_env: 'DBHDS_SFTP_KEY_PATH',
      remote_directory: '/incoming/csb/',
      notes: 'SSH key-based auth; credentials stored in Railway env vars',
    },
    file_naming_pattern: 'DBHDS_{agency_code}_{date}_{batch_id}.hl7',
    batch_schedule_json: {
      preflight_time: '14:00',
      submission_time: '17:00',
      timezone: 'America/New_York',
      days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
      preflight_window_hours: 3,
      notes: 'Preflight at 2pm, fix file sent to CSB, submission at 5pm if fixes applied',
    },
    retry_config_json: {
      max_attempts: 3,
      delay_ms: 5000,
      backoff_multiplier: 2,
      max_delay_ms: 60000,
    },
  },

  // Alaska AKAIMS — Clinical File Upload (manual or API)
  {
    agency_code: 'AKAIMS',
    format_type: 'akaims_clinical_file',
    transport_type: 'manual_upload',
    endpoint_url: 'https://akaims.alaska.gov/upload',
    endpoint_port: null,
    auth_type: 'basic',
    auth_config_json: {
      username_env: 'AKAIMS_UPLOAD_USER',
      password_env: 'AKAIMS_UPLOAD_PASS',
      notes: 'Basic auth for clinical file upload portal; manual upload also supported',
    },
    file_naming_pattern: 'AKAIMS_{provider_id}_{date}_{record_type}.csv',
    batch_schedule_json: {
      submission_frequency: 'monthly',
      submission_day: 15,
      timezone: 'America/Anchorage',
      notes: 'Clinical files due by 15th of each month for prior month data',
    },
    retry_config_json: {
      max_attempts: 3,
      delay_ms: 1000,
      backoff_multiplier: 2,
      max_delay_ms: 30000,
    },
  },
];

async function seedSubmissionConfigs() {
  let upserted = 0;

  for (const config of configs) {
    // Look up agency ID
    const agencyResult = await pool.query(
      'SELECT id FROM state_agencies WHERE code = $1',
      [config.agency_code]
    );
    const agencyId = agencyResult.rows[0]?.id;

    if (!agencyId) {
      console.error(`Agency ${config.agency_code} not found. Run seed-agencies.ts first.`);
      continue;
    }

    // Check if config already exists for this agency + format
    const existingResult = await pool.query(
      'SELECT id FROM submission_configs WHERE agency_id = $1 AND format_type = $2',
      [agencyId, config.format_type]
    );

    if (existingResult.rows.length > 0) {
      // Update existing
      await pool.query(`
        UPDATE submission_configs SET
          transport_type = $1,
          endpoint_url = $2,
          endpoint_port = $3,
          auth_type = $4,
          auth_config_json = $5,
          file_naming_pattern = $6,
          batch_schedule_json = $7,
          retry_config_json = $8,
          active = TRUE,
          updated_at = NOW()
        WHERE id = $9
      `, [
        config.transport_type,
        config.endpoint_url,
        config.endpoint_port,
        config.auth_type,
        JSON.stringify(config.auth_config_json),
        config.file_naming_pattern,
        config.batch_schedule_json ? JSON.stringify(config.batch_schedule_json) : null,
        JSON.stringify(config.retry_config_json),
        existingResult.rows[0].id,
      ]);
      console.log(`  Updated: ${config.agency_code} (${config.format_type})`);
    } else {
      // Insert new
      await pool.query(`
        INSERT INTO submission_configs (
          agency_id, format_type, transport_type,
          endpoint_url, endpoint_port, auth_type, auth_config_json,
          file_naming_pattern, batch_schedule_json, retry_config_json,
          active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE)
      `, [
        agencyId,
        config.format_type,
        config.transport_type,
        config.endpoint_url,
        config.endpoint_port,
        config.auth_type,
        JSON.stringify(config.auth_config_json),
        config.file_naming_pattern,
        config.batch_schedule_json ? JSON.stringify(config.batch_schedule_json) : null,
        JSON.stringify(config.retry_config_json),
      ]);
      console.log(`  Created: ${config.agency_code} (${config.format_type})`);
    }

    upserted++;
  }

  console.log(`\nSubmission Configs seeded: ${upserted}`);
  await pool.end();
}

seedSubmissionConfigs().catch(err => {
  console.error('Error seeding submission configs:', err);
  process.exit(1);
});
