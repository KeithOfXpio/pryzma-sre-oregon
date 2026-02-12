// Backfill customer_id on all existing data tables
// All existing data belongs to Fairfax CSB (the original single-agency customer)
// Safe to re-run: only updates rows where customer_id IS NULL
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

async function backfillCustomerIds() {
  // Look up Fairfax CSB customer
  const customerResult = await pool.query(
    'SELECT id FROM customers WHERE code = $1',
    ['fairfax_csb']
  );
  const customerId = customerResult.rows[0]?.id;

  if (!customerId) {
    console.error('Fairfax CSB customer not found. Run seed-customers.ts first.');
    process.exit(1);
  }

  console.log(`Fairfax CSB customer found (id=${customerId}). Backfilling customer_id...\n`);

  // Tables that need customer_id backfill (added in migration 003)
  const tables = [
    'patients',
    'batches',
    'rejection_queue',
    'pipeline_logs',
    'preflight_batches',
  ];

  for (const table of tables) {
    // Check if the column exists first
    const columnCheck = await pool.query(`
      SELECT 1 FROM information_schema.columns
      WHERE table_name = $1 AND column_name = 'customer_id'
    `, [table]);

    if (columnCheck.rows.length === 0) {
      console.log(`  ${table}: customer_id column not found (run migration 003 first)`);
      continue;
    }

    // Count rows that need backfill
    const countResult = await pool.query(
      `SELECT COUNT(*) as cnt FROM ${table} WHERE customer_id IS NULL`
    );
    const nullCount = parseInt(countResult.rows[0].cnt, 10);

    if (nullCount === 0) {
      console.log(`  ${table}: already backfilled (0 NULL rows)`);
      continue;
    }

    // Update all NULL customer_id rows to Fairfax
    const updateResult = await pool.query(
      `UPDATE ${table} SET customer_id = $1 WHERE customer_id IS NULL`,
      [customerId]
    );

    console.log(`  ${table}: backfilled ${updateResult.rowCount} rows -> customer_id=${customerId}`);
  }

  console.log('\nBackfill complete.');
  await pool.end();
}

backfillCustomerIds().catch(err => {
  console.error('Error backfilling customer IDs:', err);
  process.exit(1);
});
