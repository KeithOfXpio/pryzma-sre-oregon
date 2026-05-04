// POST /api/v1/extract/nms
// EHR pushes a single NMS (Non-Medicaid Service) record here.
//
// Distinct from /api/v1/extract — that endpoint is for client/episode updates
// (STATUS file). NMS is a service event (SERVICE file). The two have separate
// transaction ID rules per spec p.15: STATUS IDs are reusable per batch, NMS
// IDs are GLOBALLY unique forever.
//
// Hard-rejects (HTTP 422) if:
//   - client_id has no client_profile in this facility
//   - client has not yet been STATUS-accepted by OHA (spec p.17)
//   - provider's certification phase forbids NMS (e.g. before STATUS cert)
//   - service_transaction_id has been used before (NMS uniqueness, spec p.15)

import { NextRequest, NextResponse } from 'next/server';
import { validateApiKey } from '@/lib/ehr-auth';
import { query, providerQueries, clientProfileQueries } from '@/lib/db';
import { decideFileMode } from '@/lib/agencies/oha/cert-phases';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // 1. Authenticate
    const auth = await validateApiKey(request, body.api_key);
    if (!auth.valid) {
      return NextResponse.json({ error: auth.error }, { status: 401 });
    }

    // 2. Resolve provider
    const provider = await providerQueries.getByFacilityId(auth.facilityId!);
    if (!provider) {
      return NextResponse.json({ error: `No provider for facility_id: ${auth.facilityId}` }, { status: 404 });
    }

    // 3. Cert phase gate. Per spec Appendix B, NMS submissions are blocked
    //    until STATUS cert pass 2 is approved. The state machine encodes that.
    const decision = decideFileMode(provider.certification_status || 'pending', 'SERVICE');
    if ('error' in decision) {
      return NextResponse.json({
        status: 'rejected',
        reason: decision.error,
        message: decision.reason,
      }, { status: 422 });
    }

    // 4. Required NMS fields per the EDI spec
    const required = ['client_id', 'service_transaction_id', 'procedure_code', 'units', 'charges', 'service_date'];
    const missing = required.filter(k => body[k] == null || body[k] === '');
    if (missing.length > 0) {
      return NextResponse.json({
        status: 'rejected',
        message: `Missing required NMS fields: ${missing.join(', ')}`,
        missing,
      }, { status: 400 });
    }

    // 5. Resolve client_profile by (facility_id, client_id) — NMS attaches to
    //    an existing client, doesn't create one.
    const clientResult = await query(
      'SELECT id, nms_eligible_at FROM client_profiles WHERE facility_id = $1 AND client_id = $2',
      [provider.facility_id, body.client_id]
    );
    const clientProfile = clientResult.rows[0];
    if (!clientProfile) {
      return NextResponse.json({
        status: 'rejected',
        reason: 'client_not_found',
        message: `No client_profile for client_id "${body.client_id}" in facility ${provider.facility_id}. Submit a STATUS record first.`,
      }, { status: 422 });
    }

    // 6. STATUS-before-NMS hard gate (spec p.17). nms_eligible_at is set when
    //    OHA accepts a STATUS file containing this client; before that, NMS
    //    will be rejected at OHA so we save the round-trip.
    const eligible = await clientProfileQueries.isNmsEligible(clientProfile.id);
    if (!eligible) {
      // Also persist to intake_errors so /intake-errors shows it as a real
      // surface, not just a transient 422.
      await query(
        `INSERT INTO intake_errors (client_profile_id, facility_id, segment, field_name, error_message, source)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          clientProfile.id, provider.facility_id, 'NMS', 'service_transaction_id',
          `NMS blocked: client has no accepted STATUS submission yet. Per EDI Spec v1.52 p.17, an error-free STATUS transaction must be received before NMS is accepted.`,
          'validation',
        ]
      );
      return NextResponse.json({
        status: 'rejected',
        reason: 'status_not_accepted',
        message: 'Client has no accepted STATUS submission yet. Submit STATUS first and wait for OHA acceptance.',
        client_profile_id: clientProfile.id,
      }, { status: 422 });
    }

    // 7. NMS service_transaction_id must be globally unique (spec p.15). The
    //    DB has a UNIQUE constraint on the column; we pre-check for a clearer
    //    error than a constraint violation.
    const existingTx = await query(
      'SELECT id FROM non_medicaid_services WHERE service_transaction_id = $1',
      [body.service_transaction_id]
    );
    if (existingTx.rows.length > 0) {
      return NextResponse.json({
        status: 'rejected',
        reason: 'duplicate_service_transaction_id',
        message: `service_transaction_id "${body.service_transaction_id}" has already been submitted. Per spec p.15, NMS IDs are globally unique and may NEVER be reused.`,
      }, { status: 422 });
    }

    // 8. Insert the NMS row
    try {
      const insert = await query(
        `INSERT INTO non_medicaid_services (
          provider_id, facility_id, roads_id, service_transaction_id, client_id,
          service_date, procedure_code, modifiers, diagnosis, units, charges,
          revenue_code, service_element, rendering_provider_id, is_cfaa_funded
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        RETURNING id`,
        [
          provider.id, provider.facility_id, provider.roads_id,
          body.service_transaction_id, body.client_id,
          body.service_date, body.procedure_code,
          Array.isArray(body.modifier) ? body.modifier.join('|') : (body.modifiers || null),
          Array.isArray(body.diagnosis) ? body.diagnosis.join('|') : (body.diagnosis || null),
          body.units, body.charges,
          body.revenue_code || null,
          Array.isArray(body.service_element) ? body.service_element.join('|') : (body.service_element || null),
          body.rendering_provider_id || null,
          body.is_cfaa_funded || null,
        ]
      );
      return NextResponse.json({
        status: 'accepted',
        nms_id: insert.rows[0].id,
        is_certification: decision.isCertification,
        cert_pass: decision.certPass,
        message: decision.reason,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // Surface storage errors the same way the STATUS extract does.
      await query(
        `INSERT INTO intake_errors (client_profile_id, facility_id, segment, error_message, source)
         VALUES ($1, $2, $3, $4, $5)`,
        [clientProfile.id, provider.facility_id, 'NMS', msg, 'storage']
      );
      return NextResponse.json({
        status: 'rejected',
        reason: 'nms_storage_failed',
        message: `NMS storage failed: ${msg}`,
      }, { status: 422 });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('NMS extract error:', message);
    return NextResponse.json({ error: 'Internal server error', detail: message }, { status: 500 });
  }
}
