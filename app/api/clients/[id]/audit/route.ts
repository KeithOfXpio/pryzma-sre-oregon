// GET /api/clients/[id]/audit
// Per-patient audit bundle. Everything a reviewer needs to trace one patient
// through the EHR → Pryzma → OHA pipeline: identity, captured data per segment,
// submission history, rejection queue entries, intake errors (incl. identity
// events), and NMS records.
//
// Designed so an auditor can land on a patient and see a complete picture
// without opening multiple tabs or running SQL.

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = parseInt(params.id, 10);
    if (Number.isNaN(id)) {
      return NextResponse.json({ error: 'Invalid client id' }, { status: 400 });
    }

    // 1. The client profile (identity + current state)
    const clientResult = await query(
      `SELECT cp.*, p.agency_name, p.ehr_system, p.certification_status AS provider_cert_status
       FROM client_profiles cp
       LEFT JOIN providers p ON cp.provider_id = p.id
       WHERE cp.id = $1`,
      [id]
    );
    const client = clientResult.rows[0];
    if (!client) {
      return NextResponse.json({ error: `No client_profile with id ${id}` }, { status: 404 });
    }

    // 2. Captured segment data
    const [bhd, adds, mcds, mobs, inss] = await Promise.all([
      query(`SELECT * FROM behavioral_health_data WHERE client_profile_id = $1 ORDER BY created_at DESC LIMIT 1`, [id]),
      query(`SELECT * FROM addiction_details WHERE client_profile_id = $1 ORDER BY created_at DESC LIMIT 1`, [id]),
      query(`SELECT * FROM mental_health_crises WHERE client_profile_id = $1 ORDER BY created_at DESC LIMIT 1`, [id]),
      query(`SELECT * FROM mobile_crises WHERE client_profile_id = $1 ORDER BY created_at DESC LIMIT 1`, [id]),
      query(`SELECT * FROM involuntary_services WHERE client_profile_id = $1 ORDER BY created_at DESC LIMIT 1`, [id]),
    ]);

    // 3. Rejection history (OHA-side errors)
    const rejections = await query(
      `SELECT rq.*, b.batch_number, b.file_type, b.is_certification, b.created_at AS batch_created_at
       FROM rejection_queue rq
       LEFT JOIN batches b ON rq.batch_id = b.id
       WHERE rq.client_profile_id = $1
       ORDER BY rq.created_at DESC`,
      [id]
    );

    // 4. Intake errors (Pryzma-side, including identity events)
    const intakeErrors = await query(
      `SELECT * FROM intake_errors WHERE client_profile_id = $1 ORDER BY created_at DESC`,
      [id]
    );

    // 5. Last batch the client was included in (we only track most recent on
    // client_profiles.last_batch_id today — noted as a known limitation in the
    // audit response so reviewers know what's authoritative).
    const lastBatch = client.last_batch_id
      ? (await query(`SELECT * FROM batches WHERE id = $1`, [client.last_batch_id])).rows[0]
      : null;

    // 6. NMS records (SERVICE submissions for this client)
    const nms = await query(
      `SELECT nms.*, b.batch_number, b.status AS batch_status, b.created_at AS batch_created_at
       FROM non_medicaid_services nms
       LEFT JOIN nms_batch_items nbi ON nbi.nms_id = nms.id
       LEFT JOIN batches b ON nbi.batch_id = b.id
       WHERE nms.client_id = $1 AND nms.facility_id = $2
       ORDER BY nms.service_date DESC, nms.id DESC`,
      [client.client_id, client.facility_id]
    ).catch(() => ({ rows: [] }));  // graceful if nms_batch_items not yet provisioned

    return NextResponse.json({
      client: {
        ...client,
        // Don't leak DB internals like updated_at on the join'd provider; the row already has its own
      },
      segments: {
        bhd: bhd.rows[0] || null,
        add: adds.rows[0] || null,
        mcd: mcds.rows[0] || null,
        mob: mobs.rows[0] || null,
        ins: inss.rows[0] || null,
      },
      rejections: rejections.rows,
      intake_errors: intakeErrors.rows,
      last_batch: lastBatch,
      nms_records: nms.rows,
      audit_metadata: {
        retrieved_at: new Date().toISOString(),
        // Documenting limitations so reviewers know what's authoritative vs derived
        notes: [
          'last_batch reflects most recent submission only; full per-batch membership history not yet tracked for STATUS files (NMS membership is tracked via nms_batch_items).',
          'intake_errors with source=identity record AMD ID changes; segment + field_name show what changed.',
          'rejection_queue rows persist after fix=true so the correction history remains visible.',
        ],
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Audit fetch error:', message);
    return NextResponse.json({ error: 'Internal server error', detail: message }, { status: 500 });
  }
}
