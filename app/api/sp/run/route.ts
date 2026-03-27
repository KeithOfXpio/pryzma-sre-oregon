/**
 * POST /api/sp/run
 *
 * Simulates the T-SQL SP firing on NextGen's SQL Server.
 * 1. Reads all pending rows from nextgen_staging_outbound
 * 2. Transforms each into the /api/v1/extract payload format
 * 3. POSTs to /api/v1/extract internally with the API key
 * 4. Updates the staging row status to 'sent' or 'error'
 * 5. Returns summary
 */

import { NextResponse } from 'next/server';
import { stagingQueries } from '@/lib/db';

// Resolve the base URL for internal server-side fetch
// Railway runs on PORT env var internally — use localhost with that port
function getBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL;
  const port = process.env.PORT || '3000';
  return `http://localhost:${port}`;
}

export async function POST() {
  try {
    const pending = await stagingQueries.getPendingOutbound();

    if (pending.length === 0) {
      return NextResponse.json({
        success: true,
        processed: 0,
        accepted: 0,
        rejected: 0,
        message: 'No pending records in staging table',
      });
    }

    let accepted = 0;
    let rejected = 0;
    const errors: Array<{ staging_id: number; consumer_id: string; error: string }> = [];

    for (const row of pending) {
      // Mark as processing
      await stagingQueries.updateOutboundStatus(row.id as number, 'processing');

      // Transform staging row into ExtractRecord format
      const extractRecord: Record<string, unknown> = {
        determined_msg_type: row.message_type || 'A01',
        consumer_id: row.consumer_id,
        visit_number: row.visit_number,
        first_name: row.first_name,
        last_name: row.last_name,
        middle_name: row.middle_name || undefined,
        date_of_birth: row.date_of_birth || undefined,
        gender_code: row.gender_code || undefined,
        race_code: row.race_code || undefined,
        hispanic_origin_code: row.hispanic_origin_code || undefined,
        military_status: row.military_status || undefined,
        ssn: row.ssn || undefined,
        street_address: row.street_address || undefined,
        city: row.city || undefined,
        state: row.state || 'VA',
        zip_code: row.zip_code || undefined,
        county_fips: row.county_fips || undefined,
        phone: row.phone || undefined,
        email: row.email || undefined,
        patient_class: row.patient_class || undefined,
        referral_source_code: row.referral_source_code || undefined,
        admission_date: row.admission_date || undefined,
        discharge_date: row.discharge_date || undefined,
        discharge_status: row.discharge_status || undefined,
        // ZAA fields
        zaa_type_of_residence: row.type_of_residence || undefined,
        zaa_education_level: row.education_level || undefined,
        zaa_employment_status: row.employment_status || undefined,
        zaa_prior_episodes: row.prior_episodes || undefined,
        zaa_drug_type_primary: row.drug_type_primary || undefined,
        zaa_method_primary: row.method_primary || undefined,
        zaa_frequency_primary: row.frequency_primary || undefined,
        zaa_age_first_use_primary: row.age_first_use_primary || undefined,
        zaa_drug_type_secondary: row.drug_type_secondary || undefined,
        zaa_method_secondary: row.method_secondary || undefined,
        zaa_frequency_secondary: row.frequency_secondary || undefined,
        zaa_age_first_use_secondary: row.age_first_use_secondary || undefined,
        zaa_drug_type_tertiary: row.drug_type_tertiary || undefined,
        zaa_method_tertiary: row.method_tertiary || undefined,
        zaa_frequency_tertiary: row.frequency_tertiary || undefined,
        zaa_age_first_use_tertiary: row.age_first_use_tertiary || undefined,
        zaa_arrests_prior_30: row.arrests_prior_30_days || undefined,
        zaa_social_connectedness: row.social_connectedness || undefined,
        zaa_smi_sed_status: row.smi_sed_status || undefined,
        zaa_system_transaction_type: row.system_transaction_type || 'A',
        zaa_client_transaction_type: row.client_transaction_type || undefined,
        zaa_discharge_client_tran_type: row.discharge_client_transaction_type || undefined,
        zaa_pregnant_status: row.pregnant_status || undefined,
        zaa_gender_identity: row.gender_identity || undefined,
      };

      // Add diagnosis if present
      if (row.diagnosis_code) {
        extractRecord.diagnoses = [{
          set_id: 1,
          code: row.diagnosis_code,
          start_date: row.diagnosis_start_date || undefined,
          type: row.diagnosis_type || 'A',
        }];
      }

      // Remove undefined values
      const cleanRecord: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(extractRecord)) {
        if (v !== undefined) {
          cleanRecord[k] = v;
        }
      }

      const payload = {
        agency_code: '101A',
        records: [cleanRecord],
      };

      try {
        const res = await fetch(`${getBaseUrl()}/api/v1/extract`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': 'pryzma-fairfax-demo-key-2025',
          },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        const firstResult = data.results?.[0];

        if (res.ok && firstResult?.status === 'accepted') {
          await stagingQueries.updateOutboundStatus(row.id as number, 'sent');
          accepted++;
        } else {
          const errorMsg = firstResult?.preflight_errors?.map(
            (e: { code: string; message: string }) => `${e.code}: ${e.message}`
          ).join('; ') || data.error || data.message || 'Unknown error';
          await stagingQueries.updateOutboundStatus(row.id as number, 'error', errorMsg);
          rejected++;
          errors.push({
            staging_id: row.id as number,
            consumer_id: row.consumer_id as string,
            error: errorMsg,
          });
        }
      } catch (fetchErr) {
        const errMsg = fetchErr instanceof Error ? fetchErr.message : 'Network error';
        await stagingQueries.updateOutboundStatus(row.id as number, 'error', errMsg);
        rejected++;
        errors.push({
          staging_id: row.id as number,
          consumer_id: row.consumer_id as string,
          error: errMsg,
        });
      }
    }

    return NextResponse.json({
      success: true,
      processed: pending.length,
      accepted,
      rejected,
      errors: errors.length > 0 ? errors : undefined,
      message: `SP processed ${pending.length} records: ${accepted} accepted, ${rejected} rejected`,
    });
  } catch (error) {
    console.error('SP run error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'SP execution failed' },
      { status: 500 },
    );
  }
}
