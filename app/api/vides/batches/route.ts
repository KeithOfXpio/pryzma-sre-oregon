/**
 * VIDES Batch History + Generate Batch API
 *
 * GET  — List VIDES batches (paginated) or fetch a single batch's detail.
 *        GET ?preview=true&customer_id=X — Returns counts of batchable records
 *        from vides_queue without any side effects. Used by the Generate Batch
 *        confirmation dialog before the POST is called.
 *
 * POST — Create a new submission batch from released vides_queue records.
 *        Sequence:
 *          1. Query batchable records (vides_queue.released_at IS NOT NULL,
 *             error_count = 0, assessment.status = 'queued').
 *          2. 409 if none found, with diagnostic reason.
 *          3. INSERT vides_batches (status = 'processing') + atomically
 *             UPDATE assessments (status = 'batched', batch_id) in a transaction.
 *          4. Build VIDES JSON via VidesBuilder.
 *          5. SFTP upload to WaMS.
 *          6a. Success → assessments 'submitted', batch 'completed'.
 *          6b. Failure → assessments rolled back to 'queued', batch 'failed'.
 *
 * Tables: vides_batches (024), vides_adult/child/infant_assessments,
 *         vides_queue (028+030), patients, customers
 */
import { NextRequest, NextResponse } from 'next/server';
import { query, getDbPool } from '@/lib/db';
import { VidesBuilder } from '@/lib/agencies/dbhds/vides-builder';
import { uploadVidesFiles, type WaMSFilePayload } from '@/lib/agencies/dbhds/wams-client';
import type {
  VidesAssessmentRecord,
  VidesPatientContext,
  VidesCustomerConfig,
  VidesAssessmentType,
} from '@/lib/agencies/dbhds/vides-types';

// =============================================================================
// Types
// =============================================================================

interface VidesBatch {
  id: number;
  batch_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'partial';
  total_assessments: number;
  adult_count: number;
  child_count: number;
  infant_count: number;
  accepted_count: number;
  rejected_count: number;
  sftp_file_path: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  response_status: string | null;
}

interface VidesBatchAssessment {
  id: number;
  record_id: string;
  patient_name: string;
  consumer_id: string;
  assessment_type: 'adult' | 'child' | 'infant';
  question_count: number;
  status: string;
  json_file_name: string;
  sent_at: string | null;
  response_received_at: string | null;
  response_code: string | null;
  response_message: string | null;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
}

/** Row returned by the batchable-records query (assessment.* + p_* patient fields) */
type BatchableRow = Record<string, unknown> & {
  id: number;
  patient_id: number;
  customer_id: number;
  version: string;
  action_type: string;
  record_id: string;
  csb_code: string;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
  status: string;
  batch_id: number | null;
  submitted_at: string | null;
  response_code: string | null;
  response_message: string | null;
  response_at: string | null;
  created_at: string;
  updated_at: string;
  p_consumer_id: string;
  p_first_name: string;
  p_last_name: string;
  p_middle_name: string | null;
  p_date_of_birth: string | null;
};

// =============================================================================
// Helpers
// =============================================================================

/** Fetch all released, error-free, status='queued' assessments for one table. */
async function fetchBatchable(
  tableType: VidesAssessmentType,
  customerId: number,
): Promise<BatchableRow[]> {
  const table =
    tableType === 'adult'  ? 'vides_adult_assessments'  :
    tableType === 'child'  ? 'vides_child_assessments'  :
                             'vides_infant_assessments';

  return query<BatchableRow>(
    `SELECT
         assessment.*,
         patient.consumer_id   AS p_consumer_id,
         patient.first_name    AS p_first_name,
         patient.last_name     AS p_last_name,
         patient.middle_name   AS p_middle_name,
         patient.date_of_birth AS p_date_of_birth
     FROM vides_queue               AS queue
     JOIN ${table}                  AS assessment ON assessment.id = queue.assessment_id
     JOIN patients                  AS patient    ON patient.id   = assessment.patient_id
     WHERE queue.customer_id        = $1
       AND queue.assessment_table   = $2
       AND queue.released_at        IS NOT NULL
       AND queue.error_count        = 0
       AND assessment.status        = 'queued'
     ORDER BY assessment.id`,
    [customerId, tableType],
  );
}

/** Build a VidesAssessmentRecord from a DB row (spreads q_* columns). */
function rowToAssessment(row: BatchableRow, tableType: VidesAssessmentType): VidesAssessmentRecord {
  const qFields = Object.fromEntries(
    Object.entries(row).filter(([k]) => k.startsWith('q_')),
  );
  return {
    id:               row.id,
    patient_id:       row.patient_id,
    customer_id:      row.customer_id,
    assessment_type:  tableType,
    version:          row.version,
    action_type:      row.action_type,
    record_id:        row.record_id,
    csb_code:         row.csb_code,
    medicaid:         row.medicaid,
    ssn:              row.ssn,
    wams_person_id:   row.wams_person_id,
    status:           row.status,
    batch_id:         row.batch_id,
    submitted_at:     row.submitted_at,
    response_code:    row.response_code,
    response_message: row.response_message,
    response_at:      row.response_at,
    created_at:       row.created_at,
    updated_at:       row.updated_at,
    ...qFields,
  };
}

/** Build a VidesPatientContext from a DB row. */
function rowToPatient(row: BatchableRow): VidesPatientContext {
  return {
    patient_id:     row.patient_id,
    consumer_id:    row.p_consumer_id,
    first_name:     row.p_first_name,
    last_name:      row.p_last_name,
    middle_name:    row.p_middle_name,
    date_of_birth:  row.p_date_of_birth,
    ssn:            row.ssn,
    wams_person_id: row.wams_person_id,
  };
}

/** Diagnostic reason when no batchable records exist. */
async function diagnoseMissingRecords(customerId: number): Promise<string> {
  const [queueTotal, releasedTotal] = await Promise.all([
    query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM vides_queue WHERE customer_id = $1`,
      [customerId],
    ),
    query<{ count: string }>(
      `SELECT COUNT(*) AS count FROM vides_queue
       WHERE customer_id = $1 AND released_at IS NOT NULL AND error_count = 0`,
      [customerId],
    ),
  ]);

  const total    = parseInt(queueTotal[0]?.count   || '0', 10);
  const released = parseInt(releasedTotal[0]?.count || '0', 10);

  if (total === 0) {
    return 'The VIDES queue is empty. Run a preflight from the VIDES Pipeline page to validate and populate the queue.';
  }
  if (released === 0) {
    return 'Records are in the queue but none have been released for submission. Open the VIDES Pending page to review and release eligible records.';
  }
  /* released > 0 but none have status='queued' → all already batched or submitted */
  return 'All released records have already been submitted. No new submission is needed at this time.';
}

// =============================================================================
// GET — List batches, fetch batch detail, or preview batchable counts
// =============================================================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const batchId    = searchParams.get('id');
    const customerId = searchParams.get('customer_id');
    const preview    = searchParams.get('preview');
    const limit      = Math.min(Number(searchParams.get('limit') || 50), 200);
    const offset     = Number(searchParams.get('offset') || 0);

    // ── Preview: counts of batchable records (no side effects) ─────────────────
    if (preview === 'true') {
      if (!customerId) {
        return NextResponse.json({ error: 'customer_id required' }, { status: 400 });
      }

      const custId = Number(customerId);

      const [adultRows, childRows, infantRows] = await Promise.all([
        query<{ count: string }>(
          `SELECT COUNT(*) AS count
           FROM vides_queue            AS queue
           JOIN vides_adult_assessments AS assessment ON assessment.id = queue.assessment_id
           WHERE queue.customer_id      = $1
             AND queue.assessment_table = 'adult'
             AND queue.released_at      IS NOT NULL
             AND queue.error_count      = 0
             AND assessment.status      = 'queued'`,
          [custId],
        ),
        query<{ count: string }>(
          `SELECT COUNT(*) AS count
           FROM vides_queue            AS queue
           JOIN vides_child_assessments AS assessment ON assessment.id = queue.assessment_id
           WHERE queue.customer_id      = $1
             AND queue.assessment_table = 'child'
             AND queue.released_at      IS NOT NULL
             AND queue.error_count      = 0
             AND assessment.status      = 'queued'`,
          [custId],
        ),
        query<{ count: string }>(
          `SELECT COUNT(*) AS count
           FROM vides_queue             AS queue
           JOIN vides_infant_assessments AS assessment ON assessment.id = queue.assessment_id
           WHERE queue.customer_id      = $1
             AND queue.assessment_table = 'infant'
             AND queue.released_at      IS NOT NULL
             AND queue.error_count      = 0
             AND assessment.status      = 'queued'`,
          [custId],
        ),
      ]);

      const adult  = parseInt(adultRows[0]?.count  || '0', 10);
      const child  = parseInt(childRows[0]?.count  || '0', 10);
      const infant = parseInt(infantRows[0]?.count || '0', 10);
      const total  = adult + child + infant;

      if (total === 0) {
        const reason = await diagnoseMissingRecords(custId);
        return NextResponse.json({ total: 0, adult: 0, child: 0, infant: 0, reason });
      }

      /* Fetch customer display info for the confirmation dialog */
      const customers = await query<{ name: string; wams_csb_code: string | null }>(
        `SELECT name, wams_csb_code FROM customers WHERE id = $1`,
        [custId],
      );
      const customerName = customers[0]?.name            ?? 'Unknown Customer';
      const csbCode      = customers[0]?.wams_csb_code   ?? '???';

      return NextResponse.json({ total, adult, child, infant, customerName, csbCode });
    }

    // ── Single batch detail ─────────────────────────────────────────────────────
    if (batchId) {
      const batchRows = await query<VidesBatch>(
        `SELECT id, batch_id, status, total_assessments,
                adult_count, child_count, infant_count,
                accepted_count, rejected_count,
                sftp_file_path, response_status,
                started_at, completed_at, created_at
         FROM vides_batches
         WHERE batch_id = $1`,
        [batchId],
      );

      if (batchRows.length === 0) {
        return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
      }

      const batch = batchRows[0];

      /* Assessment-level detail — joins on vides_batches.id (integer PK) */
      const assessmentRows = await query<VidesBatchAssessment>(
        `SELECT
             adult.id,
             adult.record_id,
             patient.first_name || ', ' || patient.last_name AS patient_name,
             patient.consumer_id,
             'adult'            AS assessment_type,
             0                  AS question_count,
             adult.status,
             ''                 AS json_file_name,
             adult.submitted_at AS sent_at,
             adult.response_at  AS response_received_at,
             adult.response_code,
             adult.response_message,
             adult.medicaid,
             patient.ssn,
             adult.wams_person_id
         FROM vides_adult_assessments AS adult
         JOIN patients                AS patient ON patient.id = adult.patient_id
         WHERE adult.batch_id = $1
         UNION ALL
         SELECT
             child.id,
             child.record_id,
             patient.first_name || ', ' || patient.last_name AS patient_name,
             patient.consumer_id,
             'child'            AS assessment_type,
             0                  AS question_count,
             child.status,
             ''                 AS json_file_name,
             child.submitted_at AS sent_at,
             child.response_at  AS response_received_at,
             child.response_code,
             child.response_message,
             child.medicaid,
             patient.ssn,
             child.wams_person_id
         FROM vides_child_assessments AS child
         JOIN patients                AS patient ON patient.id = child.patient_id
         WHERE child.batch_id = $1
         UNION ALL
         SELECT
             infant.id,
             infant.record_id,
             patient.first_name || ', ' || patient.last_name AS patient_name,
             patient.consumer_id,
             'infant'            AS assessment_type,
             0                   AS question_count,
             infant.status,
             ''                  AS json_file_name,
             infant.submitted_at AS sent_at,
             infant.response_at  AS response_received_at,
             infant.response_code,
             infant.response_message,
             infant.medicaid,
             patient.ssn,
             infant.wams_person_id
         FROM vides_infant_assessments AS infant
         JOIN patients                 AS patient ON patient.id = infant.patient_id
         WHERE infant.batch_id = $1
         ORDER BY sent_at ASC`,
        [batch.id],  /* integer PK, not the VARCHAR batch_id */
      );

      const summary = {
        total:    assessmentRows.length,
        accepted: assessmentRows.filter(a => a.status === 'submitted' || a.status === 'accepted').length,
        rejected: assessmentRows.filter(a => a.status === 'rejected').length,
        pending:  assessmentRows.filter(a => a.status === 'pending_response' || a.status === 'batched').length,
      };

      return NextResponse.json({ batch, assessments: assessmentRows, summary });
    }

    // ── List batches (paginated) ───────────────────────────────────────────────
    const [batchRows, countRows] = await Promise.all([
      query<VidesBatch>(
        `SELECT id, batch_id, status, total_assessments,
                adult_count, child_count, infant_count,
                accepted_count, rejected_count,
                sftp_file_path, response_status,
                started_at, completed_at, created_at
         FROM vides_batches
         ${customerId ? 'WHERE customer_id = $3' : ''}
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        customerId ? [limit, offset, Number(customerId)] : [limit, offset],
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM vides_batches ${customerId ? 'WHERE customer_id = $1' : ''}`,
        customerId ? [Number(customerId)] : [],
      ),
    ]);

    return NextResponse.json({
      batches: batchRows,
      total: parseInt(countRows[0]?.count || '0', 10),
    });
  } catch (error) {
    const msg = String(error);
    console.error('VIDES batches GET error:', error);

    if (msg.includes('relation "vides_batches" does not exist') ||
        msg.includes('vides_batches')) {
      return NextResponse.json({ batches: [], total: 0 });
    }

    return NextResponse.json(
      { error: 'Failed to fetch VIDES batch data', details: msg },
      { status: 500 },
    );
  }
}

// =============================================================================
// POST — Generate a new submission batch from released vides_queue records
// =============================================================================

export async function POST(request: NextRequest) {
  let customerId: number;

  try {
    const body = await request.json();
    customerId = Number(body.customer_id);
    if (!customerId || isNaN(customerId)) {
      return NextResponse.json({ error: 'customer_id required' }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  try {
    // ── Step 1: Fetch customer config ──────────────────────────────────────────
    const customers = await query<{ id: number; name: string; wams_csb_code: string | null }>(
      `SELECT id, name, wams_csb_code FROM customers WHERE id = $1`,
      [customerId],
    );
    if (customers.length === 0) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }
    const customer = customers[0];
    const csbCode  = customer.wams_csb_code ?? '023';

    const config: VidesCustomerConfig = {
      csbCode,
      customerName: customer.name,
      ehrSystem:    'NextGen',
    };

    // ── Step 2: Find batchable records ────────────────────────────────────────
    const [adultRows, childRows, infantRows] = await Promise.all([
      fetchBatchable('adult',  customerId),
      fetchBatchable('child',  customerId),
      fetchBatchable('infant', customerId),
    ]);

    const totalBatchable = adultRows.length + childRows.length + infantRows.length;

    if (totalBatchable === 0) {
      const reason = await diagnoseMissingRecords(customerId);
      return NextResponse.json({ error: 'No batchable records', reason }, { status: 409 });
    }

    // ── Step 3: Generate batch identifier ────────────────────────────────────
    const now       = new Date();
    const datePart  = now.toISOString().slice(0, 10).replace(/-/g, '');
    const timePart  = now.getTime().toString().slice(-6);
    const batchId   = `VIDES-B-${datePart}-${timePart}`;

    // ── Step 4: INSERT batch + atomically lock assessments (transaction) ───────
    const pool   = getDbPool();
    const client = await pool.connect();
    let videsBatchDbId: number;

    try {
      await client.query('BEGIN');

      const batchInsert = await client.query<{ id: number }>(
        `INSERT INTO vides_batches
             (customer_id, batch_id, status, total_assessments,
              adult_count, child_count, infant_count, started_at)
         VALUES ($1, $2, 'processing', $3, $4, $5, $6, NOW())
         RETURNING id`,
        [customerId, batchId, totalBatchable,
         adultRows.length, childRows.length, infantRows.length],
      );
      videsBatchDbId = batchInsert.rows[0].id;

      const adultIds  = adultRows.map(r => r.id);
      const childIds  = childRows.map(r => r.id);
      const infantIds = infantRows.map(r => r.id);

      if (adultIds.length > 0) {
        await client.query(
          `UPDATE vides_adult_assessments
           SET status = 'batched', batch_id = $1, updated_at = NOW()
           WHERE id = ANY($2::int[])`,
          [videsBatchDbId, adultIds],
        );
      }
      if (childIds.length > 0) {
        await client.query(
          `UPDATE vides_child_assessments
           SET status = 'batched', batch_id = $1, updated_at = NOW()
           WHERE id = ANY($2::int[])`,
          [videsBatchDbId, childIds],
        );
      }
      if (infantIds.length > 0) {
        await client.query(
          `UPDATE vides_infant_assessments
           SET status = 'batched', batch_id = $1, updated_at = NOW()
           WHERE id = ANY($2::int[])`,
          [videsBatchDbId, infantIds],
        );
      }

      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK');
      client.release();
      console.error('[VIDES Batch] Transaction failed — batch not created:', txErr);
      return NextResponse.json(
        { error: 'Failed to create batch record', details: String(txErr) },
        { status: 500 },
      );
    }
    client.release();

    // ── Step 5: Build JSON files ───────────────────────────────────────────────
    const builder = new VidesBuilder();
    const filesToUpload: WaMSFilePayload[] = [];

    const allRows: Array<{ row: BatchableRow; type: VidesAssessmentType }> = [
      ...adultRows.map(r  => ({ row: r, type: 'adult'  as VidesAssessmentType })),
      ...childRows.map(r  => ({ row: r, type: 'child'  as VidesAssessmentType })),
      ...infantRows.map(r => ({ row: r, type: 'infant' as VidesAssessmentType })),
    ];

    for (const { row, type } of allRows) {
      const assessment = rowToAssessment(row, type);
      const patient    = rowToPatient(row);
      const result     = builder.buildRecord(assessment, patient, config);
      filesToUpload.push({ fileName: result.fileName, content: result.content });
    }

    // ── Step 6: SFTP upload ────────────────────────────────────────────────────
    console.log(`[VIDES Batch] Uploading ${filesToUpload.length} file(s) to WaMS SFTP — batch ${batchId}`);
    let uploadSucceeded = false;
    let uploadError: string | undefined;

    try {
      const uploadResult = await uploadVidesFiles(customerId, filesToUpload);
      uploadSucceeded = uploadResult.success;
      if (!uploadResult.success) {
        uploadError = uploadResult.error ?? `${uploadResult.failed.length} file(s) failed to upload`;
      }
      console.log(`[VIDES Batch] Upload complete — ${uploadResult.uploaded.length} uploaded, ${uploadResult.failed.length} failed`);
    } catch (sftpErr) {
      uploadError = String(sftpErr);
      console.error('[VIDES Batch] SFTP upload threw:', sftpErr);
    }

    // ── Step 7a: Success — mark submitted ────────────────────────────────────
    if (uploadSucceeded) {
      const submittedAt = new Date().toISOString();

      await Promise.all([
        adultRows.length > 0 ? query(
          `UPDATE vides_adult_assessments
           SET status = 'submitted', submitted_at = $1, updated_at = NOW()
           WHERE batch_id = $2`,
          [submittedAt, videsBatchDbId],
        ) : Promise.resolve(),
        childRows.length > 0 ? query(
          `UPDATE vides_child_assessments
           SET status = 'submitted', submitted_at = $1, updated_at = NOW()
           WHERE batch_id = $2`,
          [submittedAt, videsBatchDbId],
        ) : Promise.resolve(),
        infantRows.length > 0 ? query(
          `UPDATE vides_infant_assessments
           SET status = 'submitted', submitted_at = $1, updated_at = NOW()
           WHERE batch_id = $2`,
          [submittedAt, videsBatchDbId],
        ) : Promise.resolve(),
        query(
          `UPDATE vides_batches
           SET status = 'completed', completed_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [videsBatchDbId],
        ).catch(() => {/* updated_at may not exist yet — non-fatal */}),
      ]);

      return NextResponse.json({
        success:          true,
        batchId,
        totalAssessments: totalBatchable,
        adultCount:       adultRows.length,
        childCount:       childRows.length,
        infantCount:      infantRows.length,
        filesUploaded:    filesToUpload.length,
      });
    }

    // ── Step 7b: Failure — rollback assessments to 'queued' ──────────────────
    console.error(`[VIDES Batch] SFTP failed — rolling back ${totalBatchable} assessments to queued`);

    await Promise.all([
      adultRows.length > 0 ? query(
        `UPDATE vides_adult_assessments
         SET status = 'queued', batch_id = NULL, updated_at = NOW()
         WHERE batch_id = $1`,
        [videsBatchDbId],
      ) : Promise.resolve(),
      childRows.length > 0 ? query(
        `UPDATE vides_child_assessments
         SET status = 'queued', batch_id = NULL, updated_at = NOW()
         WHERE batch_id = $1`,
        [videsBatchDbId],
      ) : Promise.resolve(),
      infantRows.length > 0 ? query(
        `UPDATE vides_infant_assessments
         SET status = 'queued', batch_id = NULL, updated_at = NOW()
         WHERE batch_id = $1`,
        [videsBatchDbId],
      ) : Promise.resolve(),
      query(
        `UPDATE vides_batches
         SET status = 'failed', completed_at = NOW()
         WHERE id = $1`,
        [videsBatchDbId],
      ),
    ]);

    return NextResponse.json(
      {
        error:    'SFTP upload failed — batch rolled back',
        details:  uploadError,
        batchId,
      },
      { status: 502 },
    );
  } catch (error) {
    console.error('[VIDES Batch] POST error:', error);
    return NextResponse.json(
      { error: 'Batch creation failed', details: String(error) },
      { status: 500 },
    );
  }
}
