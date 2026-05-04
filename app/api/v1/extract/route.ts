// POST /api/v1/extract
// Primary intake endpoint - EHR pushes client records here
// Authenticates via API key, validates per ROADS EDI v2 rules, stores accepted records

import { NextRequest, NextResponse } from 'next/server';
import { validateApiKey } from '@/lib/ehr-auth';
import { query, providerQueries, clientProfileQueries, bhdQueries } from '@/lib/db';
import { validateRecord, validateTransactionSegments } from '@/lib/validation-engine';
import { TreatmentType, SegmentType } from '@/lib/types';
import { computeClientHash } from '@/lib/data-hash';

export async function GET(request: NextRequest) {
  try {
    const clients = await clientProfileQueries.getAll();
    return NextResponse.json({ clients });
  } catch (error) {
    console.error('Client list error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const skipValidation = new URL(request.url).searchParams.get('skip_validation') === 'true';

    // 1. Authenticate
    const auth = await validateApiKey(request, body.api_key);
    if (!auth.valid) {
      return NextResponse.json({ error: auth.error }, { status: 401 });
    }

    // 2. Resolve provider
    const provider = await providerQueries.getByFacilityId(auth.facilityId!);
    if (!provider) {
      return NextResponse.json(
        { error: `No provider found for facility_id: ${auth.facilityId}` },
        { status: 404 }
      );
    }

    // 3. Extract treatment type and validate transaction-level segments
    const treatmentType = body.treatment_type as TreatmentType;
    if (!treatmentType) {
      return NextResponse.json(
        { error: 'treatment_type is required (e.g., "behavioral_health", "sud", "mh_crisis")' },
        { status: 400 }
      );
    }

    const providedSegments: SegmentType[] = ['CPD'];
    if (body.bhd) providedSegments.push('BHD');
    if (body.add) providedSegments.push('ADD');
    if (body.mcd) providedSegments.push('MCD');
    if (body.mob) providedSegments.push('MOB');
    if (body.ins) providedSegments.push('INS');

    const txErrors = validateTransactionSegments(treatmentType, providedSegments);
    if (txErrors.length > 0) {
      return NextResponse.json({
        status: 'rejected',
        errors: txErrors,
        message: 'Missing required segments for treatment type',
      }, { status: 400 });
    }

    // 4. Validate CPD fields
    const cpdRecord = body.cpd || body;
    const cpdErrors = await validateRecord('CPD', cpdRecord, treatmentType);

    // 5. Validate BHD if present
    let bhdErrors: unknown[] = [];
    if (body.bhd) {
      bhdErrors = await validateRecord('BHD', body.bhd, treatmentType);
    }

    // 6. Validate ADD if present
    let addErrors: unknown[] = [];
    if (body.add) {
      addErrors = await validateRecord('ADD', body.add, treatmentType);
    }

    const allErrors = [...cpdErrors, ...bhdErrors, ...addErrors];
    const fatalErrors = allErrors.filter((e: any) => e.severity === 'error');
    const warnings = allErrors.filter((e: any) => e.severity === 'warning');

    if (fatalErrors.length > 0 && !skipValidation) {
      return NextResponse.json({
        status: 'rejected',
        errors: fatalErrors,
        warnings,
        message: `Record rejected with ${fatalErrors.length} error(s)`,
      }, { status: 422 });
    }

    // 7. Store accepted record
    const clientProfile = await clientProfileQueries.upsert({
      provider_id: provider.id,
      facility_id: provider.facility_id,
      roads_id: provider.roads_id,
      treatment_type: treatmentType,
      ...cpdRecord,
    });

    // Identity tracking: EHRs assign their own patient IDs which may change
    // (merge/split/reassignment). We store every external ID we've seen and
    // flag mismatches as identity-class intake errors so an operator can verify
    // before stale data corrupts the ROADS submission stream.
    if (body.external_ids && typeof body.external_ids === 'object' && clientProfile) {
      const incoming = body.external_ids as Record<string, string>;
      const stored = (clientProfile.external_ids || {}) as Record<string, string>;
      const mismatches: Array<{ key: string; old: string; new: string }> = [];
      const merged: Record<string, string> = { ...stored };
      for (const [k, v] of Object.entries(incoming)) {
        if (!v) continue;
        if (stored[k] && stored[k] !== v) {
          mismatches.push({ key: k, old: stored[k], new: v });
        }
        merged[k] = v;
      }
      // Always update to the latest IDs we've seen
      await query(
        `UPDATE client_profiles SET external_ids = $1::jsonb WHERE id = $2`,
        [JSON.stringify(merged), clientProfile.id]
      );
      // Persist mismatches as intake_errors so operators see them in the queue.
      // We don't reject the submission — the EHR still owns the data — but we
      // flag it loudly so a human can confirm it's a legitimate change.
      for (const mm of mismatches) {
        await query(
          `INSERT INTO intake_errors (client_profile_id, facility_id, segment, field_name, error_message, source)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            clientProfile.id, provider.facility_id, 'CPD', mm.key,
            `External ID changed: ${mm.key} was "${mm.old}", now "${mm.new}". Possible AMD merge/split/reassignment — verify before next batch.`,
            'identity',
          ]
        );
      }
    }

    // Store segment data. Storage failures (length overflow, type mismatch, FK
    // violation) are spec-correctness errors, not warnings. Pryzma rejects so the
    // EHR sees the problem at the boundary instead of silently dropping data.
    const segmentStorageErrors: Array<{ segment: string; message: string }> = [];

    // Store BHD if present
    if (body.bhd && clientProfile) {
      try {
        const bhdData = { ...body.bhd };
        // Normalize: arrays → pipe-delimited strings
        if (Array.isArray(bhdData.diagnosis)) bhdData.diagnosis = bhdData.diagnosis.join('|');
        for (const f of ['tribal_affiliation', 'legal_status', 'referred_from', 'referred_to', 'expected_source_of_payment', 'treatment_plan_indicators']) {
          if (Array.isArray(bhdData[f])) bhdData[f] = bhdData[f].join('|');
        }
        await bhdQueries.insert({ client_profile_id: clientProfile.id, ...bhdData });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error('BHD insert error:', msg);
        segmentStorageErrors.push({ segment: 'BHD', message: msg });
      }
    }

    // Store ADD if present
    if (body.add && clientProfile) {
      try {
        await query(`
          INSERT INTO addiction_details (
            client_profile_id, substance_problems, addiction_assessed_loc,
            addiction_current_loc, frequency_self_help, positive_tests,
            children_in_residential, duii_completion_date, sud_discharge_date,
            client_last_contact_sud, sud_admission_date, sud_treatment_status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        `, [
          clientProfile.id,
          JSON.stringify(body.add.substance_problems || []),
          body.add.addiction_assessed_loc || null,
          body.add.addiction_current_loc || null,
          body.add.frequency_self_help || null,
          body.add.positive_tests || 0,
          JSON.stringify(body.add.children_in_residential || []),
          body.add.duii_completion_date || null,
          body.add.sud_discharge_date || null,
          body.add.client_last_contact_sud || null,
          body.add.sud_admission_date || null,
          body.add.sud_treatment_status || null,
        ]);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error('ADD insert error:', msg);
        segmentStorageErrors.push({ segment: 'ADD', message: msg });
      }
    }

    // Store MCD if present
    if (body.mcd && clientProfile) {
      try {
        await query(`
          INSERT INTO mental_health_crises (
            client_profile_id, legal_status, referred_from, referred_to,
            primary_health_insurance, date_of_service, place_of_service,
            diagnosis, time_of_service, danger_suicide, danger_self_harm,
            danger_others, danger_property
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        `, [
          clientProfile.id,
          body.mcd.legal_status || null, body.mcd.referred_from || null,
          body.mcd.referred_to || null, body.mcd.primary_health_insurance || null,
          body.mcd.date_of_service, body.mcd.place_of_service,
          body.mcd.diagnosis || null, body.mcd.time_of_service,
          body.mcd.danger_suicide, body.mcd.danger_self_harm,
          body.mcd.danger_others, body.mcd.danger_property,
        ]);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error('MCD insert error:', msg);
        segmentStorageErrors.push({ segment: 'MCD', message: msg });
      }
    }

    // If any segment failed to store, reject the whole submission. The CPD upsert
    // already happened — we revert submission_status to 'rejected' so this client
    // doesn't enter the next batch with partial data, and persist the error to
    // intake_errors for operator visibility.
    if (segmentStorageErrors.length > 0) {
      await query(
        `UPDATE client_profiles SET submission_status = 'rejected', last_submission_result = $1, updated_at = NOW() WHERE id = $2`,
        [`Intake storage error: ${segmentStorageErrors.map(e => e.segment).join(', ')}`, clientProfile.id]
      );
      for (const err of segmentStorageErrors) {
        await query(
          `INSERT INTO intake_errors (client_profile_id, facility_id, segment, error_message, source) VALUES ($1, $2, $3, $4, $5)`,
          [clientProfile.id, provider.facility_id, err.segment, err.message, 'storage']
        );
      }
      return NextResponse.json({
        status: 'rejected',
        reason: 'segment_storage_failed',
        client_profile_id: clientProfile.id,
        segment_errors: segmentStorageErrors,
        message: `Rejected: ${segmentStorageErrors.length} segment(s) failed to store. Fix the EHR data and resubmit.`,
      }, { status: 422 });
    }

    // 8. Compute data hash and detect corrections
    const storedBhd = body.bhd ? await bhdQueries.getByClientProfileId(clientProfile.id) : null;
    const storedAdd = body.add
      ? (await query('SELECT * FROM addiction_details WHERE client_profile_id = $1 ORDER BY created_at DESC LIMIT 1', [clientProfile.id])).rows[0] || null
      : null;
    const newHash = computeClientHash(clientProfile, storedBhd, storedAdd);

    // If record was rejected and hash changed, mark as fixed (data was corrected in EHR)
    const previousStatus = clientProfile.submission_status;
    const previousHash = clientProfile.last_submitted_hash;
    let newStatus: string = 'pending';

    if (previousStatus === 'accepted') {
      // Accepted by OHA — keep accepted, don't resubmit unless data changed
      if (previousHash && newHash !== previousHash) {
        newStatus = 'pending'; // Data changed since OHA accepted — resubmit
      } else {
        newStatus = 'accepted'; // Same data, already in ROADS
      }
    } else if (previousStatus === 'rejected' && previousHash && newHash !== previousHash) {
      newStatus = 'fixed'; // Was rejected, data changed — ready for correction file
    } else if (previousStatus === 'rejected' && previousHash && newHash === previousHash) {
      newStatus = 'rejected'; // Still broken, same data
    } else {
      newStatus = 'pending'; // Everything else (new, submitted, etc.) → pending for next batch
    }

    await query(
      'UPDATE client_profiles SET data_hash = $1, submission_status = $2, updated_at = NOW() WHERE id = $3',
      [newHash, newStatus, clientProfile.id]
    );

    // If status changed to 'fixed', mark rejection_queue entries as fixed
    if (newStatus === 'fixed') {
      await query(
        'UPDATE rejection_queue SET fixed = true, fixed_at = NOW() WHERE client_profile_id = $1 AND fixed = false',
        [clientProfile.id]
      );
    }

    return NextResponse.json({
      status: 'accepted',
      client_profile_id: clientProfile.id,
      submission_status: newStatus,
      data_changed: previousHash ? newHash !== previousHash : null,
      warnings,
      message: warnings.length > 0
        ? `Accepted with ${warnings.length} warning(s)`
        : 'Record accepted',
    });

  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Extract API error:', message, error);
    return NextResponse.json(
      { error: 'Internal server error', detail: message },
      { status: 500 }
    );
  }
}
