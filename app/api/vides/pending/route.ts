/**
 * VIDES Queue API
 *
 * PIPELINE ROLE: GATEKEEPER — holds validated VIDES assessments until
 * scheduled release or manual approval. Assessments appear here only after
 * passing VIDES pre-flight (status='queued', entry in vides_queue).
 *
 * Records with FATAL errors are "trapped" (error_count > 0) and cannot be
 * released until errors are cleared. Records with no errors are "holding"
 * and can be released manually or on schedule.
 *
 * Identifiers (ssn, wams_person_id) come from the patients table.
 * Medicaid comes from the insurances table (most recent non-null record).
 * The 022-schema assessment tables do not carry these columns.
 * record_id is generated at query time as {consumer_id}-VIDES-{assessment_id}.
 *
 * WaMS matching cascade (DBHDS spec §3.1):
 *   1st: Medicaid + DOB + CSB Code
 *   2nd: Full SSN + DOB + CSB Code
 *   3rd: WaMS Person ID + DOB + CSB Code
 *   releasable = error_count = 0 (at least one identifier present, no FATAL errors)
 *
 * GET  — List queued VIDES assessments (grouped by patient, or detail for one patient)
 * POST — Actions: release, release_group, release_all, release_clean, extend, flag, unflag
 *
 * Tables: vides_queue (migration 028), vides_adult/child/infant_assessments, patients, insurances
 */
import { NextRequest, NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';

// =============================================================================
// Types
// =============================================================================

interface VidesQueueRow {
  vides_queue_id: number;
  assessment_table: string;
  assessment_id: number;
  hold_until: string | null;
  released_at: string | null;
  released_by: string | null;
  error_count: number;
  error_details: Record<string, unknown> | null;
  /* Flag state — dedicated columns (migration 030). error_details JSONB is for preflight payloads only. */
  flag_reason: string | null;
  flagged_by: string | null;
  flagged_at: string | null;
  last_preflight_at: string | null;
  patient_id: number;
  record_id: string;
  first_name: string;
  last_name: string;
  consumer_id: string;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
}

/*
 * deriveStatus — canonical precedence (design_queue_state_management.md):
 *   1. released_at IS NOT NULL  → 'manually_released'    (event-driven)
 *   2. flag_reason IS NOT NULL  → 'flagged_for_review'   (event-driven; dedicated column)
 *   3. error_count > 0          → 'trapped'              (event-driven; quantitative)
 *   4. hold_until <= NOW()      → 'ready_to_release'     (time-derived)
 *   5. (else)                   → 'holding'              (time-derived)
 *
 * flag_reason is read from its dedicated column — NOT from error_details JSONB.
 */
function deriveStatus(row: Pick<VidesQueueRow, 'released_at' | 'flag_reason' | 'error_count' | 'hold_until'>): string {
  if (row.released_at)                                              return 'manually_released';
  if (row.flag_reason)                                             return 'flagged_for_review';
  if (row.error_count > 0)                                         return 'trapped';
  if (!row.hold_until || new Date(row.hold_until) <= new Date())   return 'ready_to_release';
  return 'holding';
}

// CTE: union the three assessment tables with only the columns that exist in
// the 022 NextGen-mirror schema. record_id is generated, not stored.
// Identifiers come from patients + insurances JOINs, not assessment tables.
const ASSESSMENT_CTE = `
  WITH all_assessments AS (
    SELECT 'adult'  AS assessment_table,
           adult_assessment.id        AS assessment_id,
           adult_assessment.patient_id
    FROM vides_adult_assessments AS adult_assessment

    UNION ALL

    SELECT 'child'  AS assessment_table,
           child_assessment.id        AS assessment_id,
           child_assessment.patient_id
    FROM vides_child_assessments AS child_assessment

    UNION ALL

    SELECT 'infant' AS assessment_table,
           infant_assessment.id       AS assessment_id,
           infant_assessment.patient_id
    FROM vides_infant_assessments AS infant_assessment
  )
`;

// =============================================================================
// GET — List queued VIDES assessments
// =============================================================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const customerId = Number(searchParams.get('customer_id') || 1);
    const patientId  = searchParams.get('patient_id') ? Number(searchParams.get('patient_id')) : null;

    // ── Single patient detail ───────────────────────────────────────────────
    if (patientId) {
      const rows = await query<VidesQueueRow>(
        `${ASSESSMENT_CTE}
         SELECT queue_row.vides_queue_id,
                queue_row.assessment_table,
                queue_row.assessment_id,
                queue_row.hold_until,
                queue_row.released_at,
                queue_row.released_by,
                queue_row.error_count,
                queue_row.error_details,
                queue_row.flag_reason,
                queue_row.flagged_by,
                queue_row.flagged_at,
                queue_row.last_preflight_at,
                all_assessments.patient_id,
                patient_record.consumer_id || '-VIDES-' || queue_row.assessment_id::text AS record_id,
                patient_record.first_name,
                patient_record.last_name,
                patient_record.consumer_id,
                patient_record.ssn,
                patient_record.wams_person_id,
                latest_insurance.medicaid_number AS medicaid
         FROM vides_queue              AS queue_row
         JOIN all_assessments          ON all_assessments.assessment_table = queue_row.assessment_table
                                      AND all_assessments.assessment_id    = queue_row.assessment_id
         JOIN patients                 AS patient_record ON patient_record.id = all_assessments.patient_id
         LEFT JOIN LATERAL (
           SELECT medicaid_number
           FROM   insurances
           WHERE  patient_id = patient_record.id
             AND  medicaid_number IS NOT NULL
           ORDER  BY created_at DESC
           LIMIT  1
         ) AS latest_insurance ON true
         WHERE queue_row.customer_id = $1
           AND queue_row.released_at IS NULL
           AND all_assessments.patient_id = $2
         ORDER BY queue_row.hold_until ASC NULLS LAST`,
        [customerId, patientId]
      );

      const holdDays = 3 * 24 * 60 * 60 * 1000;
      const assessments = rows.map(r => ({
        id:               r.assessment_id,
        vides_queue_id:   r.vides_queue_id,
        patient_id:       r.patient_id,
        patient_name:     `${r.last_name}, ${r.first_name}`,
        consumer_id:      r.consumer_id,
        assessment_type:  r.assessment_table as 'adult' | 'child' | 'infant',
        record_id:        r.record_id,
        hold_status:      deriveStatus(r),
        hold_entered_at:  r.last_preflight_at || new Date(Date.now() - holdDays).toISOString(),
        hold_until:       r.hold_until || new Date(Date.now() + holdDays).toISOString(),
        hold_extensions:  0,
        validation_status: r.error_count > 0 ? 'errors' : 'passed',
        validation_passed: r.error_count === 0,
        error_count:      r.error_count,
        warning_count:    0,
        record_date:      r.last_preflight_at || new Date().toISOString(),
        flagged_reason:   r.flag_reason ?? null,
        medicaid:         r.medicaid,
        ssn:              r.ssn,
        wams_person_id:   r.wams_person_id,
        question_count:   r.assessment_table === 'adult' ? 52 : r.assessment_table === 'child' ? 74 : 18,
        json_file_name:   `${r.consumer_id}_${r.assessment_table}_${r.assessment_id}.json`,
        preflight_batch_id: null,
        preflight_id:     null,
      }));

      return NextResponse.json({ assessments });
    }

    // ── Grouped list ────────────────────────────────────────────────────────
    const rows = await query<VidesQueueRow>(
      `${ASSESSMENT_CTE}
       SELECT queue_row.vides_queue_id,
              queue_row.assessment_table,
              queue_row.assessment_id,
              queue_row.hold_until,
              queue_row.released_at,
              queue_row.released_by,
              queue_row.error_count,
              queue_row.error_details,
              queue_row.flag_reason,
              queue_row.flagged_by,
              queue_row.flagged_at,
              queue_row.last_preflight_at,
              all_assessments.patient_id,
              patient_record.consumer_id || '-VIDES-' || queue_row.assessment_id::text AS record_id,
              patient_record.first_name,
              patient_record.last_name,
              patient_record.consumer_id,
              patient_record.ssn,
              patient_record.wams_person_id,
              latest_insurance.medicaid_number AS medicaid
       FROM vides_queue              AS queue_row
       JOIN all_assessments          ON all_assessments.assessment_table = queue_row.assessment_table
                                    AND all_assessments.assessment_id    = queue_row.assessment_id
       JOIN patients                 AS patient_record ON patient_record.id = all_assessments.patient_id
       LEFT JOIN LATERAL (
         SELECT medicaid_number
         FROM   insurances
         WHERE  patient_id = patient_record.id
           AND  medicaid_number IS NOT NULL
         ORDER  BY created_at DESC
         LIMIT  1
       ) AS latest_insurance ON true
       WHERE queue_row.customer_id = $1
         AND queue_row.released_at IS NULL
       ORDER BY queue_row.hold_until ASC NULLS LAST`,
      [customerId]
    );

    // Group by patient_id
    const groupMap = new Map<number, {
      patient_id: number;
      patient_name: string;
      consumer_id: string;
      assessment_count: number;
      adult_count: number;
      child_count: number;
      infant_count: number;
      earliest_date: string;
      latest_date: string;
      earliest_hold_until: string;
      latest_hold_until: string;
      worst_status: string;
      error_count: number;
      warning_count: number;
      primary_assessment_type: string;
      preflight_batch_id: null;
      preflight_id: null;
      medicaid: string | null;
      ssn: string | null;
      wams_person_id: string | null;
    }>();

    for (const r of rows) {
      const status    = deriveStatus(r);
      const holdUntil = r.hold_until || new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
      const dateStamp = r.last_preflight_at || new Date().toISOString();

      if (!groupMap.has(r.patient_id)) {
        groupMap.set(r.patient_id, {
          patient_id:              r.patient_id,
          patient_name:            `${r.last_name}, ${r.first_name}`,
          consumer_id:             r.consumer_id,
          assessment_count:        0,
          adult_count:             0,
          child_count:             0,
          infant_count:            0,
          earliest_date:           dateStamp,
          latest_date:             dateStamp,
          earliest_hold_until:     holdUntil,
          latest_hold_until:       holdUntil,
          worst_status:            status,
          error_count:             0,
          warning_count:           0,
          primary_assessment_type: r.assessment_table,
          preflight_batch_id:      null,
          preflight_id:            null,
          medicaid:                r.medicaid,
          ssn:                     r.ssn,
          wams_person_id:          r.wams_person_id,
        });
      }

      const g = groupMap.get(r.patient_id)!;
      g.assessment_count++;
      if (r.assessment_table === 'adult')  g.adult_count++;
      if (r.assessment_table === 'child')  g.child_count++;
      if (r.assessment_table === 'infant') g.infant_count++;
      if (dateStamp  < g.earliest_date)          g.earliest_date       = dateStamp;
      if (dateStamp  > g.latest_date)            g.latest_date         = dateStamp;
      if (holdUntil  < g.earliest_hold_until)    g.earliest_hold_until = holdUntil;
      if (holdUntil  > g.latest_hold_until)      g.latest_hold_until   = holdUntil;
      g.error_count += r.error_count;
      // Surface medicaid if any record for the patient has it
      if (r.medicaid && !g.medicaid) g.medicaid = r.medicaid;

      // Escalate worst_status: flagged > trapped > ready_to_release > holding
      const rankMap: Record<string, number> = {
        flagged_for_review: 4, trapped: 3, ready_to_release: 2, holding: 1, manually_released: 0,
      };
      if ((rankMap[status] ?? 0) > (rankMap[g.worst_status] ?? 0)) {
        g.worst_status = status;
      }
    }

    const groups = Array.from(groupMap.values());

    const holdingCount    = groups.filter(g => g.worst_status === 'holding').length;
    const flaggedCount    = groups.filter(g => g.worst_status === 'flagged_for_review').length;
    const readyCount      = groups.filter(g => g.worst_status === 'ready_to_release').length;
    const adultGroupCount  = groups.filter(g => g.adult_count  > 0).length;
    const childGroupCount  = groups.filter(g => g.child_count  > 0).length;
    const infantGroupCount = groups.filter(g => g.infant_count > 0).length;

    /* releasable_count: individual assessments with no FATAL errors, not yet released, not flagged.
       This is the count the "Release Clean" button uses — hold timing is not a gate.
       flag_reason is read from its dedicated column (migration 030). */
    const releasableCount = rows.filter(r =>
      r.error_count === 0 &&
      !r.released_at &&
      !r.flag_reason
    ).length;

    const summary = {
      holding:            holdingCount,
      flagged_for_review: flaggedCount,
      ready_to_release:   readyCount,
      releasable_count:   releasableCount,
      total_active:       groups.length,
      adult_count:        adultGroupCount,
      child_count:        childGroupCount,
      infant_count:       infantGroupCount,
    };

    return NextResponse.json({
      groups,
      total_groups:      groups.length,
      total_assessments: rows.length,
      summary,
    });
  } catch (error) {
    console.error('VIDES queue GET error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch VIDES queue data', details: String(error) },
      { status: 500 }
    );
  }
}

// =============================================================================
// POST — Actions on queued VIDES assessments
// =============================================================================

export async function POST(request: NextRequest) {
  try {
    const body       = await request.json();
    const { action } = body;
    const customerId = Number(body.customer_id || 1);
    const now        = new Date().toISOString();
    const releasedBy = body.released_by || 'staff';

    switch (action) {

      case 'release': {
        const queueId = Number(body.vides_queue_id || body.id);
        const result  = await execute(
          `UPDATE vides_queue
           SET released_at = $1, released_by = $2, updated_at = NOW()
           WHERE vides_queue_id = $3 AND customer_id = $4 AND released_at IS NULL
             AND error_count = 0`,
          [now, releasedBy, queueId, customerId]
        );
        if (result.rowCount === 0) {
          return NextResponse.json(
            { error: 'Assessment not found, already released, or has unresolved errors' },
            { status: 404 }
          );
        }
        return NextResponse.json({ success: true, message: 'Assessment released for SFTP submission' });
      }

      case 'release_group': {
        const patientId = Number(body.patient_id);
        const result    = await execute(
          `UPDATE vides_queue AS queue_row
           SET released_at = $1, released_by = $2, updated_at = NOW()
           FROM (
             SELECT 'adult'  AS assessment_table, id AS assessment_id, patient_id FROM vides_adult_assessments
             UNION ALL
             SELECT 'child'  AS assessment_table, id AS assessment_id, patient_id FROM vides_child_assessments
             UNION ALL
             SELECT 'infant' AS assessment_table, id AS assessment_id, patient_id FROM vides_infant_assessments
           ) AS all_assessments
           WHERE all_assessments.assessment_table = queue_row.assessment_table
             AND all_assessments.assessment_id    = queue_row.assessment_id
             AND all_assessments.patient_id       = $3
             AND queue_row.customer_id            = $4
             AND queue_row.released_at IS NULL
             AND queue_row.error_count            = 0`,
          [now, releasedBy, patientId, customerId]
        );
        return NextResponse.json({
          success: true,
          message: `${result.rowCount} assessment${result.rowCount !== 1 ? 's' : ''} released for patient`,
        });
      }

      case 'release_all': {
        const result = await execute(
          `UPDATE vides_queue
           SET released_at = $1, released_by = $2, updated_at = NOW()
           WHERE customer_id = $3 AND released_at IS NULL AND error_count = 0`,
          [now, releasedBy, customerId]
        );
        return NextResponse.json({
          success: true,
          message: `${result.rowCount} assessment${result.rowCount !== 1 ? 's' : ''} released for SFTP submission`,
        });
      }

      case 'release_clean': {
        /* Release all unflagged, error-free records regardless of hold timing.
           flag_reason IS NULL is checked on the dedicated column (migration 030). */
        const result = await execute(
          `UPDATE vides_queue
           SET released_at = $1, released_by = $2, updated_at = NOW()
           WHERE customer_id = $3 AND released_at IS NULL AND error_count = 0
             AND flag_reason IS NULL`,
          [now, releasedBy, customerId]
        );
        return NextResponse.json({
          success: true,
          message: `${result.rowCount} clean assessment${result.rowCount !== 1 ? 's' : ''} released`,
        });
      }

      case 'notify': {
        // Per-record notify — stub until NextGen task API is wired.
        // body.vides_queue_id identifies the specific assessment to notify about.
        return NextResponse.json({
          success: true,
          notified: 0,
          message: 'Notify is not yet connected to the NextGen task API.',
        });
      }

      case 'extend': {
        const queueId = Number(body.vides_queue_id || body.id);
        const days    = Number(body.days) || 7;
        const result  = await execute(
          `UPDATE vides_queue
           SET hold_until = COALESCE(hold_until, NOW()) + ($1 || ' days')::interval,
               updated_at = NOW()
           WHERE vides_queue_id = $2 AND customer_id = $3 AND released_at IS NULL`,
          [String(days), queueId, customerId]
        );
        if (result.rowCount === 0) {
          return NextResponse.json(
            { error: 'Assessment not found or already released' },
            { status: 404 }
          );
        }
        return NextResponse.json({
          success: true,
          message: `Hold extended by ${days} day${days !== 1 ? 's' : ''}`,
        });
      }

      case 'flag': {
        /* Flag state written to dedicated columns (migration 030).
           error_details JSONB is NOT touched — it holds preflight error payloads only. */
        const queueId   = Number(body.vides_queue_id || body.id);
        const reason    = String(body.reason || '').trim();
        const flaggedBy = String(body.flagged_by || 'staff');
        if (!reason) {
          return NextResponse.json({ error: 'Reason is required to flag an assessment' }, { status: 400 });
        }
        const result = await execute(
          `UPDATE vides_queue
           SET flag_reason = $1,
               flagged_by  = $2,
               flagged_at  = NOW(),
               updated_at  = NOW()
           WHERE vides_queue_id = $3 AND customer_id = $4 AND released_at IS NULL`,
          [reason, flaggedBy, queueId, customerId]
        );
        if (result.rowCount === 0) {
          return NextResponse.json(
            { error: 'Assessment not found or already released' },
            { status: 404 }
          );
        }
        return NextResponse.json({
          success: true,
          message: `Assessment flagged for review: ${reason}`,
        });
      }

      case 'unflag': {
        /* Clear flag by NULLing dedicated columns (migration 030). */
        const queueId = Number(body.vides_queue_id || body.id);
        const result  = await execute(
          `UPDATE vides_queue
           SET flag_reason = NULL,
               flagged_by  = NULL,
               flagged_at  = NULL,
               updated_at  = NOW()
           WHERE vides_queue_id = $1 AND customer_id = $2`,
          [queueId, customerId]
        );
        if (result.rowCount === 0) {
          return NextResponse.json({ error: 'Assessment not found' }, { status: 404 });
        }
        return NextResponse.json({ success: true, message: 'Flag removed' });
      }

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('VIDES queue POST error:', error);
    return NextResponse.json(
      { error: 'Failed to process VIDES queue action', details: String(error) },
      { status: 500 }
    );
  }
}
