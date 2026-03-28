/**
 * POST /api/test/fix
 *
 * Clinician fixes a record:
 * - Updates the field in nextgen_staging_outbound
 * - Resets status to 'pending' (ready for next SP cycle)
 * - Marks the inbound feedback as acknowledged
 *
 * Accepts: { consumer_id, field_name, new_value, clinician_id }
 */

import { NextRequest, NextResponse } from 'next/server';
import { execute, queryOne } from '@/lib/db';

interface FixRequest {
  consumer_id: string;
  field_name: string;
  new_value: string;
  clinician_id: string;
}

// Allowlist of fields that can be updated
const ALLOWED_FIELDS = new Set([
  'race_code', 'gender_code', 'hispanic_origin_code', 'military_status',
  'education_level', 'employment_status', 'type_of_residence',
  'drug_type_primary', 'method_primary', 'frequency_primary',
  'drug_type_secondary', 'method_secondary', 'frequency_secondary',
  'drug_type_tertiary', 'method_tertiary', 'frequency_tertiary',
  'smi_sed_status', 'pregnant_status', 'gender_identity',
  'referral_source_code', 'social_connectedness', 'arrests_prior_30_days',
  'client_transaction_type', 'system_transaction_type',
  'discharge_client_transaction_type', 'consumer_id',
  'first_name', 'last_name', 'date_of_birth', 'ssn',
  'street_address', 'city', 'zip_code', 'county_fips', 'phone',
  'diagnosis_code', 'prior_episodes',
  'age_first_use_primary', 'age_first_use_secondary', 'age_first_use_tertiary',
]);

export async function POST(request: NextRequest) {
  try {
    const body: FixRequest = await request.json();
    const { consumer_id, field_name, new_value, clinician_id } = body;

    if (!consumer_id || !field_name || new_value === undefined || !clinician_id) {
      return NextResponse.json(
        { error: 'consumer_id, field_name, new_value, and clinician_id are all required' },
        { status: 400 },
      );
    }

    // Validate field name against allowlist to prevent SQL injection
    if (!ALLOWED_FIELDS.has(field_name)) {
      return NextResponse.json(
        { error: `Field "${field_name}" is not in the allowed fields list` },
        { status: 400 },
      );
    }

    // Find the outbound record
    const outbound = await queryOne<{ id: number; status: string; clinician_id: string }>(
      `SELECT id, status, clinician_id FROM nextgen_staging_outbound WHERE consumer_id = $1 ORDER BY id DESC LIMIT 1`,
      [consumer_id],
    );

    if (!outbound) {
      return NextResponse.json(
        { error: `No outbound record found for consumer_id: ${consumer_id}` },
        { status: 404 },
      );
    }

    // Update the field and reset status to pending
    await execute(
      `UPDATE nextgen_staging_outbound
       SET ${field_name} = $1, status = 'pending', error_message = NULL, updated_at = NOW()
       WHERE id = $2`,
      [new_value, outbound.id],
    );

    // Mark inbound feedback as acknowledged
    await execute(
      `UPDATE nextgen_staging_inbound
       SET acknowledged = true, acknowledged_at = NOW()
       WHERE consumer_id = $1 AND acknowledged = false`,
      [consumer_id],
    );

    return NextResponse.json({
      fixed: true,
      ready_for_resubmit: true,
      consumer_id,
      field_name,
      new_value,
      outbound_id: outbound.id,
      message: `Fixed ${field_name} to "${new_value}" for ${consumer_id}. Record is pending for next SP run.`,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `Fix failed: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 },
    );
  }
}
