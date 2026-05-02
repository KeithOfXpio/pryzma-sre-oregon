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
 * Identifiers are sourced from the patients table (ssn, wams_person_id).
 * The assessment tables (022 NextGen-mirror schema) do not carry medicaid,
 * ssn, wams_person_id, or record_id — those belong to the patient record.
 *
 * GET  — Fetch unprocessed assessment counts
 * POST — Run a new VIDES preflight validation batch
 * PATCH — Mark individual errors as fixed (stub — preflight_errors table TBD)
 */
import { NextRequest, NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import type { VidesAssessmentType } from '@/lib/submission/vides-types';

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
// GET — Fetch preflight state (real pending counts)
// =============================================================================

export async function GET(request: NextRequest) {
  try {
    const [adultRows, childRows, infantRows] = await Promise.all([
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM vides_adult_assessments WHERE status = 'unprocessed'`
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM vides_child_assessments WHERE status = 'unprocessed'`
      ),
      query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM vides_infant_assessments WHERE status = 'unprocessed'`
      ),
    ]);

    const adultCount  = parseInt(adultRows[0]?.count  || '0', 10);
    const childCount  = parseInt(childRows[0]?.count  || '0', 10);
    const infantCount = parseInt(infantRows[0]?.count || '0', 10);
    const total       = adultCount + childCount + infantCount;

    const now     = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');

    return NextResponse.json({
      batch: null,
      errors: [],
      recentBatches: [],
      progress: { total: 0, fixed: 0, pending: 0, fatalPending: 0, percentFixed: 100 },
      summary: { total_batches: 0, total_assessments: total, total_valid: 0, total_errors: 0 },
      pendingErrorCount: 0,
      pendingCounts: { adultCount, childCount, infantCount, total },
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

    // Identifiers (ssn, wams_person_id) come from the patients table.
    // The 022-schema assessment tables do not carry medicaid/ssn/wams_person_id.
    type PendingRow = {
      patient_id: number;
      first_name: string;
      last_name: string;
      consumer_id: string;
      date_of_birth: string;
      ssn: string | null;
      wams_person_id: string | null;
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
                'adult'                      AS assessment_type,
                adult_assessment.id          AS assessment_id
         FROM vides_adult_assessments AS adult_assessment
         JOIN patients                AS patient_record ON patient_record.id = adult_assessment.patient_id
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
                'child'                      AS assessment_type,
                child_assessment.id          AS assessment_id
         FROM vides_child_assessments AS child_assessment
         JOIN patients                AS patient_record ON patient_record.id = child_assessment.patient_id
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
                'infant'                     AS assessment_type,
                infant_assessment.id         AS assessment_id
         FROM vides_infant_assessments AS infant_assessment
         JOIN patients                 AS patient_record ON patient_record.id = infant_assessment.patient_id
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

      // VIDES_001 — FATAL: no matching identifier at all
      // WaMS requires at least one of: Medicaid ID, SSN, or WaMS Person ID.
      // Medicaid is not stored on the assessment table (022 schema); we check
      // ssn and wams_person_id from the patients table.
      if (!r.ssn && !r.wams_person_id) {
        errors.push({
          id: errorId++,
          assessment_id: r.assessment_id,
          patient_id: r.patient_id,
          error_code: 'VIDES_001',
          error_field: 'SSN / WaMS Person ID',
          error_section: 'Patient Identity',
          error_message: 'No matching identifier on record — WaMS requires SSN or WaMS Person ID for submission',
          original_value: null,
          severity: 'FATAL',
          status: 'pending',
          fixed_value: null, fixed_at: null, fixed_by: null,
          consumer_id: r.consumer_id,
          first_name: r.first_name,
          last_name: r.last_name,
          assessment_type: r.assessment_type as VidesAssessmentType,
          record_id: `${r.consumer_id}-VIDES-${r.assessment_id}`,
          medicaid: null,
          ssn: r.ssn,
          wams_person_id: r.wams_person_id,
          days_old: 0,
        });
        fatalCounts.set(key, (fatalCounts.get(key) ?? 0) + 1);

      } else if (!r.ssn) {
        // VIDES_002 — WARNING: SSN missing but WaMS Person ID present
        errors.push({
          id: errorId++,
          assessment_id: r.assessment_id,
          patient_id: r.patient_id,
          error_code: 'VIDES_002',
          error_field: 'SSN',
          error_section: 'Patient Identity',
          error_message: 'SSN missing — WaMS will use WaMS Person ID as primary identifier',
          original_value: null,
          severity: 'WARNING',
          status: 'pending',
          fixed_value: null, fixed_at: null, fixed_by: null,
          consumer_id: r.consumer_id,
          first_name: r.first_name,
          last_name: r.last_name,
          assessment_type: r.assessment_type as VidesAssessmentType,
          record_id: `${r.consumer_id}-VIDES-${r.assessment_id}`,
          medicaid: null,
          ssn: r.ssn,
          wams_person_id: r.wams_person_id,
          days_old: 0,
        });
      }
    }

    // ── UPSERT ALL assessments into vides_queue ──────────────────────────────
    // ALL assessments queue after preflight — including those with FATAL errors.
    // Fatal records show as "trapped" (error_count > 0) and cannot be released
    // until the errors are resolved. This gives staff visibility in the queue
    // rather than silently dropping blocked records.
    const holdUntil = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString();

    const tableMap: Record<string, string> = {
      adult:  'vides_adult_assessments',
      child:  'vides_child_assessments',
      infant: 'vides_infant_assessments',
    };

    for (const r of allRows) {
      const key        = `${r.assessment_type}:${r.assessment_id}`;
      const fatalCount = fatalCounts.get(key) ?? 0;

      // Collect errors for this specific assessment to store in error_details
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

    const fatalAssessmentCount = Array.from(fatalCounts.values()).filter(c => c > 0).length;
    const validAssessments     = allRows.length - fatalAssessmentCount;

    return NextResponse.json({
      success: true,
      preflightId,
      batch: {
        preflight_id:      preflightId,
        status:            fatalAssessmentCount > 0 ? 'errors_found' : 'all_clean',
        total_assessments: allRows.length,
        valid_assessments: validAssessments,
        error_assessments: fatalAssessmentCount,
        adult_count:       adultRows.length,
        child_count:       childRows.length,
        infant_count:      infantRows.length,
      },
      totalAssessments:  allRows.length,
      validAssessments,
      errorAssessments:  fatalAssessmentCount,
      adultCount:        adultRows.length,
      childCount:        childRows.length,
      infantCount:       infantRows.length,
      errors,
      queuedCount:       allRows.length,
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
