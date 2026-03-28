/**
 * POST /api/test/purge
 *
 * Deletes all test records by consumer_id prefix.
 * Accepts: { prefixes: ["VOL-", "T101A", "NGTEST"] }
 * Default prefixes: ["VOL-", "T101A", "NGTEST", "101A-TEST"]
 *
 * Safety: refuses if no prefix or prefix < 3 characters.
 * Deletes in FK-safe order.
 */

import { NextRequest, NextResponse } from 'next/server';
import { execute, queryOne } from '@/lib/db';

const DEFAULT_PREFIXES = ['VOL-', 'T101A', 'NGTEST', '101A-TEST'];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const prefixes: string[] = body.prefixes || DEFAULT_PREFIXES;

    // Safety checks
    if (!Array.isArray(prefixes) || prefixes.length === 0) {
      return NextResponse.json(
        { error: 'At least one prefix is required. Pass { prefixes: ["VOL-"] } or omit for defaults.' },
        { status: 400 },
      );
    }

    for (const p of prefixes) {
      if (!p || p.length < 3) {
        return NextResponse.json(
          { error: `Prefix "${p}" is too short (minimum 3 characters). This prevents accidental full wipe.` },
          { status: 400 },
        );
      }
    }

    // Build the LIKE conditions
    const likeConditions = prefixes.map((_, i) => `consumer_id LIKE $${i + 1}`).join(' OR ');
    const likeParams = prefixes.map(p => `${p}%`);

    const results: Record<string, number> = {};

    // 1. nextgen_staging_inbound
    const inbound = await execute(
      `DELETE FROM nextgen_staging_inbound WHERE ${likeConditions}`,
      likeParams,
    );
    results.nextgen_staging_inbound = inbound.rowCount || 0;

    // 2. nextgen_staging_outbound
    const outbound = await execute(
      `DELETE FROM nextgen_staging_outbound WHERE ${likeConditions}`,
      likeParams,
    );
    results.nextgen_staging_outbound = outbound.rowCount || 0;

    // Get patient IDs for cascading deletes
    const patientIdConditions = prefixes.map((_, i) => `consumer_id LIKE $${i + 1}`).join(' OR ');
    const patientRows = await execute(
      `SELECT id FROM patients WHERE ${patientIdConditions}`,
      likeParams,
    );
    const patientIds = patientRows.rows.map((r: { id: number }) => r.id);

    if (patientIds.length > 0) {
      // Get visit IDs for hl7_messages
      const visitRows = await execute(
        `SELECT id FROM patient_visits WHERE patient_id = ANY($1::int[])`,
        [patientIds],
      );
      const visitIds = visitRows.rows.map((r: { id: number }) => r.id);

      // 3. hl7_messages (via visit_id)
      if (visitIds.length > 0) {
        const hl7 = await execute(
          `DELETE FROM hl7_messages WHERE visit_id = ANY($1::int[])`,
          [visitIds],
        );
        results.hl7_messages = hl7.rowCount || 0;
      } else {
        results.hl7_messages = 0;
      }

      // 4. rejection_queue (via patient_id)
      const rq = await execute(
        `DELETE FROM rejection_queue WHERE patient_id = ANY($1::int[])`,
        [patientIds],
      );
      results.rejection_queue = rq.rowCount || 0;

      // 5. diagnoses
      const diag = await execute(
        `DELETE FROM diagnoses WHERE patient_id = ANY($1::int[])`,
        [patientIds],
      );
      results.diagnoses = diag.rowCount || 0;

      // 6. insurances
      const ins = await execute(
        `DELETE FROM insurances WHERE patient_id = ANY($1::int[])`,
        [patientIds],
      );
      results.insurances = ins.rowCount || 0;

      // 7. zaa_segments
      const zaa = await execute(
        `DELETE FROM zaa_segments WHERE patient_id = ANY($1::int[])`,
        [patientIds],
      );
      results.zaa_segments = zaa.rowCount || 0;

      // 8. change_log (may not have patient_id column — try, ignore if fails)
      try {
        const cl = await execute(
          `DELETE FROM change_log WHERE record_id = ANY($1::int[])`,
          [patientIds],
        );
        results.change_log = cl.rowCount || 0;
      } catch {
        results.change_log = 0;
      }

      // 9. patient_visits
      const pv = await execute(
        `DELETE FROM patient_visits WHERE patient_id = ANY($1::int[])`,
        [patientIds],
      );
      results.patient_visits = pv.rowCount || 0;

      // 10. patients
      const pat = await execute(
        `DELETE FROM patients WHERE id = ANY($1::int[])`,
        [patientIds],
      );
      results.patients = pat.rowCount || 0;
    } else {
      results.hl7_messages = 0;
      results.rejection_queue = 0;
      results.diagnoses = 0;
      results.insurances = 0;
      results.zaa_segments = 0;
      results.change_log = 0;
      results.patient_visits = 0;
      results.patients = 0;
    }

    const totalDeleted = Object.values(results).reduce((a, b) => a + b, 0);

    return NextResponse.json({
      success: true,
      prefixes,
      total_deleted: totalDeleted,
      by_table: results,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `Purge failed: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 },
    );
  }
}
