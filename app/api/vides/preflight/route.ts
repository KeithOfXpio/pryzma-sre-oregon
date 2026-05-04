/**
 * VIDES Pre-flight Validation API
 *
 * PIPELINE ROLE: ERROR FIX — dry-run validation of VIDES assessments before
 * submission to WaMS. Surfaces identifier gaps and other blocking conditions.
 *
 * After validation ALL assessments (including those with FATAL errors) are
 * UPSERTed into vides_queue. Records with FATAL errors show as "trapped" in
 * the queue (error_count > 0); records with no FATALs show as "holding" and
 * are eligible for release. All assessments advance to status='queued'.
 *
 * WaMS Matching Rule (cascade — DBHDS spec §3.1):
 *   1st try: Medicaid Number + DOB + CSB Code
 *   2nd try: Full SSN + DOB + CSB Code
 *   3rd try: WaMS Person ID + DOB + CSB Code
 *   FATAL only when all three identifiers are absent.
 *
 * Identifiers are sourced from:
 *   - patients.ssn, patients.wams_person_id (migration 019)
 *   - insurances.medicaid_number (LEFT JOIN — most recent non-null record)
 * The assessment tables (022 NextGen-mirror schema) do not carry these fields.
 *
 * GET  — Fetch unprocessed assessment counts + most recent run history
 * POST — Run a new VIDES preflight validation batch
 * PATCH — Mark individual errors as fixed (stub — preflight_errors table TBD)
 */
import { NextRequest, NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import type { VidesAssessmentType } from '@/lib/agencies/dbhds/vides-types';

// =============================================================================
// Types
// =============================================================================

interface VidesPreflightError {
  id: number;
  assessment_id: number;
  patient_id: number;
  error_code: string;
  error_field: string;
  error_section: string;
  error_message: string;
  original_value: string | null;
  severity: 'FATAL' | 'WARNING';
  status: string;
  fixed_value: string | null;
  fixed_at: string | null;
  fixed_by: string | null;
  consumer_id: string;
  first_name: string;
  last_name: string;
  assessment_type: VidesAssessmentType;
  record_id: string;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
  days_old: number;
}

// =============================================================================
// GET — Fetch preflight state (pending counts + recent run history)
// =============================================================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const customerId = Number(searchParams.get('customer_id') || 1);

    const [adultRows, childRows, infantRows, trappedRows, recentRunRows] = await Promise.all([
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM vides_adult_assessments WHERE status = 'unprocessed'`
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM vides_child_assessments WHERE status = 'unprocessed'`
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM vides_infant_assessments WHERE status = 'unprocessed'`
      ),
      /* trappedCount: queue records that have FATAL errors and could be rechecked.
         Returned so the page can enable "Run Pre-flight" even when unprocessed count = 0. */
      query<{ count: string }>(
        `SELECT COUNT(*) AS count
         FROM   vides_queue
         WHERE  customer_id = $1
           AND  error_count > 0
           AND  released_at IS NULL`,
        [customerId]
      ).catch(() => [] as { count: string }[]),
      query<{
        vides_preflight_run_id: number;
        preflight_id: string;
        status: string;
        total_assessments: number;
        valid_assessments: number;
        error_assessments: number;
        adult_count: number;
        child_count: number;
        infant_count: number;
        created_at: string;
      }>(
        `SELECT vides_preflight_run_id AS id,
                preflight_id,
                status,
                total_assessments,
                valid_assessments,
                error_assessments,
                adult_count,
                child_count,
                infant_count,
                created_at
         FROM vides_preflight_runs
         WHERE customer_id = $1
         ORDER BY created_at DESC
         LIMIT 20`,
        [customerId]
      ).catch(() => [] as never[]),
    ]);

    const adultCount   = parseInt(adultRows[0]?.count   || '0', 10);
    const childCount   = parseInt(childRows[0]?.count   || '0', 10);
    const infantCount  = parseInt(infantRows[0]?.count  || '0', 10);
    const trappedCount = parseInt(trappedRows[0]?.count || '0', 10);
    const total        = adultCount + childCount + infantCount;

    const now     = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');

    const recentBatches = recentRunRows.map(r => ({
      id:               r.vides_preflight_run_id,
      preflight_id:     r.preflight_id,
      status:           r.status,
      total_assessments: r.total_assessments,
      valid_assessments: r.valid_assessments,
      error_assessments: r.error_assessments,
      adult_count:      r.adult_count,
      child_count:      r.child_count,
      infant_count:     r.infant_count,
      fix_file_path:    null,
      created_at:       r.created_at,
      completed_at:     r.created_at,
    }));

    const currentBatch = recentBatches.length > 0 ? recentBatches[0] : null;

    return NextResponse.json({
      batch: currentBatch,
      currentBatch,
      errors: [],
      recentBatches,
      progress: { total: 0, fixed: 0, pending: 0, fatalPending: 0, percentFixed: 100 },
      summary: { total_batches: recentBatches.length, total_assessments: total, total_valid: 0, total_errors: 0 },
      pendingErrorCount: 0,
      pendingCounts: { adultCount, childCount, infantCount, total },
      trappedCount,
      nextPreflightId: `VIDES-PF-${dateStr}-001`,
    });
  } catch (error) {
    console.error('VIDES preflight GET error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch VIDES preflight data', details: String(error) },
      { status: 500 }
    );
  }
}

// =============================================================================
// POST — Run new VIDES preflight batch
// =============================================================================

export async function POST(request: NextRequest) {
  try {
    const body        = await request.json().catch(() => ({}));
    const customerId  = Number(body?.customer_id) || 1;

    const now         = new Date();
    const dateStr     = now.toISOString().slice(0, 10).replace(/-/g, '');
    const preflightId = `VIDES-PF-${dateStr}-${Date.now().toString().slice(-3)}`;

    // Identifiers:
    //   - ssn, wams_person_id come from the patients table
    //   - medicaid_number comes from the insurances table (most recent non-null record per patient)
    // The 022-schema assessment tables do not carry these fields.
    type PendingRow = {
      patient_id: number;
      first_name: string;
      last_name: string;
      consumer_id: string;
      date_of_birth: string;
      ssn: string | null;
      wams_person_id: string | null;
      medicaid: string | null;
      assessment_type: string;
      assessment_id: number;
    };

    const [adultRows, childRows, infantRows] = await Promise.all([
      query<PendingRow>(
        `SELECT patient_record.id            AS patient_id,
                patient_record.first_name,
                patient_record.last_name,
                patient_record.consumer_id,
                patient_record.date_of_birth,
                patient_record.ssn,
                patient_record.wams_person_id,
                latest_insurance.medicaid_number AS medicaid,
                'adult'                      AS assessment_type,
                adult_assessment.id          AS assessment_id
         FROM vides_adult_assessments AS adult_assessment
         JOIN patients                AS patient_record   ON patient_record.id = adult_assessment.patient_id
         LEFT JOIN LATERAL (
           SELECT medicaid_number
           FROM   insurances
           WHERE  patient_id = patient_record.id
             AND  medicaid_number IS NOT NULL
           ORDER  BY created_at DESC
           LIMIT  1
         ) AS latest_insurance ON true
         WHERE adult_assessment.status = 'unprocessed'`
      ),
      query<PendingRow>(
        `SELECT patient_record.id            AS patient_id,
                patient_record.first_name,
                patient_record.last_name,
                patient_record.consumer_id,
                patient_record.date_of_birth,
                patient_record.ssn,
                patient_record.wams_person_id,
                latest_insurance.medicaid_number AS medicaid,
                'child'                      AS assessment_type,
                child_assessment.id          AS assessment_id
         FROM vides_child_assessments AS child_assessment
         JOIN patients                AS patient_record   ON patient_record.id = child_assessment.patient_id
         LEFT JOIN LATERAL (
           SELECT medicaid_number
           FROM   insurances
           WHERE  patient_id = patient_record.id
             AND  medicaid_number IS NOT NULL
           ORDER  BY created_at DESC
           LIMIT  1
         ) AS latest_insurance ON true
         WHERE child_assessment.status = 'unprocessed'`
      ),
      query<PendingRow>(
        `SELECT patient_record.id            AS patient_id,
                patient_record.first_name,
                patient_record.last_name,
                patient_record.consumer_id,
                patient_record.date_of_birth,
                patient_record.ssn,
                patient_record.wams_person_id,
                latest_insurance.medicaid_number AS medicaid,
                'infant'                     AS assessment_type,
                infant_assessment.id         AS assessment_id
         FROM vides_infant_assessments AS infant_assessment
         JOIN patients                 AS patient_record   ON patient_record.id = infant_assessment.patient_id
         LEFT JOIN LATERAL (
           SELECT medicaid_number
           FROM   insurances
           WHERE  patient_id = patient_record.id
             AND  medicaid_number IS NOT NULL
           ORDER  BY created_at DESC
           LIMIT  1
         ) AS latest_insurance ON true
         WHERE infant_assessment.status = 'unprocessed'`
      ),
    ]);

    const allRows = [...adultRows, ...childRows, ...infantRows];
    const errors: VidesPreflightError[] = [];
    let errorId = 1;

    // Track which assessments have FATAL errors (these go to queue as "trapped")
    const fatalCounts = new Map<string, number>(); // key → fatal count

    for (const r of allRows) {
      const key = `${r.assessment_type}:${r.assessment_id}`;

      // VIDES_001 — FATAL: no matching identifier at all.
      // WaMS cascade (DBHDS spec §3.1): tries Medicaid, then SSN, then WaMS Person ID.
      // If all three are absent, the record will be rejected regardless of which rule runs.
      if (!r.medicaid && !r.ssn && !r.wams_person_id) {
        errors.push({
          id: errorId++,
          assessment_id: r.assessment_id,
          patient_id: r.patient_id,
          error_code: 'VIDES_001',
          error_field: 'Medicaid / SSN / WaMS Person ID',
          error_section: 'Patient Identity',
          error_message: 'No matching identifier on record — WaMS requires at least one of: Medicaid Number, Full SSN, or WaMS Person ID',
          original_value: null,
          severity: 'FATAL',
          status: 'pending',
          fixed_value: null, fixed_at: null, fixed_by: null,
          consumer_id: r.consumer_id,
          first_name: r.first_name,
          last_name: r.last_name,
          assessment_type: r.assessment_type as VidesAssessmentType,
          record_id: `${r.consumer_id}-VIDES-${r.assessment_id}`,
          medicaid: r.medicaid,
          ssn: r.ssn,
          wams_person_id: r.wams_person_id,
          days_old: 0,
        });
        fatalCounts.set(key, (fatalCounts.get(key) ?? 0) + 1);

      } else if (r.medicaid && !r.ssn && !r.wams_person_id) {
        // VIDES_002 — WARNING: only Medicaid present.
        // WaMS will attempt the Medicaid match first; if it fails, there is no fallback.
        // Having SSN or WaMS Person ID as a fallback is recommended.
        errors.push({
          id: errorId++,
          assessment_id: r.assessment_id,
          patient_id: r.patient_id,
          error_code: 'VIDES_002',
          error_field: 'SSN / WaMS Person ID',
          error_section: 'Patient Identity',
          error_message: 'Only Medicaid ID present — no SSN or WaMS Person ID fallback. WaMS will reject if Medicaid match fails.',
          original_value: null,
          severity: 'WARNING',
          status: 'pending',
          fixed_value: null, fixed_at: null, fixed_by: null,
          consumer_id: r.consumer_id,
          first_name: r.first_name,
          last_name: r.last_name,
          assessment_type: r.assessment_type as VidesAssessmentType,
          record_id: `${r.consumer_id}-VIDES-${r.assessment_id}`,
          medicaid: r.medicaid,
          ssn: r.ssn,
          wams_person_id: r.wams_person_id,
          days_old: 0,
        });
      }
    }

    /* ── UPSERT ALL assessments into vides_queue ──────────────────────────────
       ALL assessments queue after preflight — including those with FATAL errors.
       Fatal records show as "trapped" (error_count > 0) and cannot be released
       until the errors are resolved. This gives staff visibility in the queue
       rather than silently dropping blocked records.

       IMPORTANT: The UPSERT must NEVER touch flag_reason, flagged_by, or flagged_at.
       Those are event-driven columns set only by explicit staff actions (POST flag/unflag).
       (design_queue_state_management.md §Category 2) */
    const holdUntil = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString();

    const tableMap: Record<string, string> = {
      adult:  'vides_adult_assessments',
      child:  'vides_child_assessments',
      infant: 'vides_infant_assessments',
    };

    for (const r of allRows) {
      const key        = `${r.assessment_type}:${r.assessment_id}`;
      const fatalCount = fatalCounts.get(key) ?? 0;

      const assessmentErrors = errors.filter(
        e => e.assessment_type === r.assessment_type && e.assessment_id === r.assessment_id
      );
      const errorDetails = assessmentErrors.length > 0
        ? JSON.stringify({ errors: assessmentErrors.map(e => ({ code: e.error_code, message: e.error_message, severity: e.severity })) })
        : null;

      await execute(
        `INSERT INTO vides_queue
           (assessment_table, assessment_id, customer_id, hold_until, error_count, error_details, last_preflight_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (assessment_table, assessment_id)
         DO UPDATE SET
           hold_until        = EXCLUDED.hold_until,
           error_count       = EXCLUDED.error_count,
           error_details     = EXCLUDED.error_details,
           last_preflight_at = NOW(),
           updated_at        = NOW()`,
        [r.assessment_type, r.assessment_id, customerId, holdUntil, fatalCount, errorDetails]
      );

      // Advance assessment from 'unprocessed' → 'queued'
      const tbl = tableMap[r.assessment_type];
      if (tbl) {
        await execute(
          `UPDATE ${tbl} SET status = 'queued', updated_at = NOW() WHERE id = $1`,
          [r.assessment_id]
        );
      }
    }

    /* ── Recheck trapped records — identifier reconciliation ──────────────────
       Problem: once an assessment is status='queued', subsequent preflight runs
       only process status='unprocessed' records, so previously-trapped records
       can never have their error_count cleared — even after staff add identifiers.

       Solution: after processing new records, scan ALL trapped queue records for
       this customer and clear any whose patient now has at least one valid
       WaMS identifier (Medicaid, SSN, or WaMS Person ID).

       This does NOT touch flag_reason/flagged_by/flagged_at (event-driven columns). */
    let recheckCount = 0;
    const recheckResult = await execute(
      `UPDATE vides_queue AS queue_row
       SET    error_count   = 0,
              error_details = NULL,
              updated_at    = NOW()
       FROM (
         SELECT queue_row_inner.vides_queue_id
         FROM   vides_queue AS queue_row_inner
         JOIN (
           SELECT 'adult'  AS assessment_table, id AS assessment_id, patient_id
           FROM   vides_adult_assessments
           UNION ALL
           SELECT 'child'  AS assessment_table, id AS assessment_id, patient_id
           FROM   vides_child_assessments
           UNION ALL
           SELECT 'infant' AS assessment_table, id AS assessment_id, patient_id
           FROM   vides_infant_assessments
         ) AS all_assessments
           ON all_assessments.assessment_table = queue_row_inner.assessment_table
          AND all_assessments.assessment_id    = queue_row_inner.assessment_id
         JOIN patients AS patient_record ON patient_record.id = all_assessments.patient_id
         LEFT JOIN LATERAL (
           SELECT medicaid_number
           FROM   insurances
           WHERE  patient_id = patient_record.id
             AND  medicaid_number IS NOT NULL
           ORDER  BY created_at DESC
           LIMIT  1
         ) AS latest_insurance ON true
         WHERE queue_row_inner.customer_id = $1
           AND queue_row_inner.error_count > 0
           AND queue_row_inner.released_at IS NULL
           AND (
             patient_record.ssn           IS NOT NULL
             OR patient_record.wams_person_id IS NOT NULL
             OR latest_insurance.medicaid_number IS NOT NULL
           )
       ) AS clearable
       WHERE queue_row.vides_queue_id = clearable.vides_queue_id`,
      [customerId]
    ).catch(err => {
      console.error('Recheck step failed (non-fatal):', err);
      return { rowCount: 0 };
    });
    recheckCount = recheckResult.rowCount ?? 0;

    const fatalAssessmentCount = Array.from(fatalCounts.values()).filter(c => c > 0).length;
    const validAssessments     = allRows.length - fatalAssessmentCount;
    const batchStatus          = fatalAssessmentCount > 0 ? 'errors_found' : 'all_clean';

    /* ── Record run in vides_preflight_runs ────────────────────────────────── */
    await execute(
      `INSERT INTO vides_preflight_runs
         (preflight_id, customer_id, status, total_assessments, valid_assessments,
          error_assessments, adult_count, child_count, infant_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        preflightId, customerId, batchStatus,
        allRows.length, validAssessments, fatalAssessmentCount,
        adultRows.length, childRows.length, infantRows.length,
      ]
    ).catch(err => console.error('Failed to record preflight run (non-fatal):', err));

    return NextResponse.json({
      success: true,
      preflightId,
      batch: {
        preflight_id:      preflightId,
        status:            batchStatus,
        total_assessments: allRows.length,
        valid_assessments: validAssessments,
        error_assessments: fatalAssessmentCount,
        adult_count:       adultRows.length,
        child_count:       childRows.length,
        infant_count:      infantRows.length,
        created_at:        now.toISOString(),
        completed_at:      now.toISOString(),
        fix_file_path:     null,
      },
      totalAssessments:  allRows.length,
      validAssessments,
      errorAssessments:  fatalAssessmentCount,
      adultCount:        adultRows.length,
      childCount:        childRows.length,
      infantCount:       infantRows.length,
      errors,
      queuedCount:       allRows.length,
      recheckCount,
    });
  } catch (error) {
    console.error('VIDES preflight POST error:', error);
    return NextResponse.json(
      { error: 'Failed to run VIDES preflight', details: String(error) },
      { status: 500 }
    );
  }
}

// =============================================================================
// PATCH — Mark errors as fixed (stub — vides_preflight_errors table TBD)
// =============================================================================

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { errorIds } = body;

    return NextResponse.json({
      success: true,
      fixedCount: errorIds?.length || 0,
      message: `Marked ${errorIds?.length || 0} error(s) as fixed`,
    });
  } catch (error) {
    console.error('VIDES preflight PATCH error:', error);
    return NextResponse.json(
      { error: 'Failed to mark errors as fixed', details: String(error) },
      { status: 500 }
    );
  }
}
