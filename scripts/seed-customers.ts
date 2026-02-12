// Seed customer organizations linked to state agencies
// Idempotent: uses ON CONFLICT DO UPDATE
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

const customers = [
  {
    code: 'fairfax_csb',
    name: 'Fairfax-Falls Church CSB',
    short_name: 'Fairfax',
    agency_code: 'DBHDS',
    state_code: 'VA',
    ehr_system: 'NextGen',
    submission_format: 'hl7_v28',
    agency_reporting_code: '23A',
    timezone: 'America/New_York',
  },
  {
    code: 'assets_ak',
    name: 'Assets Inc.',
    short_name: 'Assets',
    agency_code: 'AKAIMS',
    state_code: 'AK',
    ehr_system: 'CareLogic',
    submission_format: 'akaims_csv',
    agency_reporting_code: null,
    timezone: 'America/Anchorage',
  },
];

async function seedCustomers() {
  let upserted = 0;

  for (const c of customers) {
    // Look up agency ID
    const agencyResult = await pool.query(
      'SELECT id FROM state_agencies WHERE code = $1',
      [c.agency_code]
    );
    const agencyId = agencyResult.rows[0]?.id;

    if (!agencyId) {
      console.error(`Agency ${c.agency_code} not found. Run seed-agencies.ts first.`);
      continue;
    }

    await pool.query(`
      INSERT INTO customers (code, name, short_name, agency_id, state_code, ehr_system, submission_format, agency_reporting_code, timezone)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (code) DO UPDATE SET
        name = EXCLUDED.name,
        short_name = EXCLUDED.short_name,
        agency_id = EXCLUDED.agency_id,
        state_code = EXCLUDED.state_code,
        ehr_system = EXCLUDED.ehr_system,
        submission_format = EXCLUDED.submission_format,
        agency_reporting_code = EXCLUDED.agency_reporting_code,
        timezone = EXCLUDED.timezone,
        updated_at = NOW()
    `, [c.code, c.name, c.short_name, agencyId, c.state_code, c.ehr_system, c.submission_format, c.agency_reporting_code, c.timezone]);

    upserted++;
    console.log(`  ${c.code}: ${c.name} -> ${c.agency_code}`);
  }

  console.log(`\nCustomers seeded: ${upserted}`);
  await pool.end();
}

seedCustomers().catch(err => {
  console.error('Error seeding customers:', err);
  process.exit(1);
});
