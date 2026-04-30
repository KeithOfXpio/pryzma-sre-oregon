/**
 * POST /api/sp/save
 *
 * Simulates a clinician saving data in NextGen EHR.
 * Instead of POSTing directly to /api/v1/extract, the form writes to
 * nextgen_staging_outbound. This simulates "clinician entered data in NextGen."
 */

import { NextResponse } from 'next/server';
import { stagingQueries } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const record = body.records?.[0] || body;

    // Map from ExtractRecord format to staging table columns
    const stagingRow: Record<string, unknown> = {
      consumer_id: record.consumer_id,
      first_name: record.first_name,
      last_name: record.last_name,
      middle_name: record.middle_name || null,
      date_of_birth: record.date_of_birth || null,
      gender_code: record.gender_code || null,
      race_code: record.race_code || null,
      hispanic_origin_code: record.hispanic_origin_code || null,
      ssn: record.ssn || null,
      street_address: record.street_address || null,
      city: record.city || null,
      state: record.state || 'VA',
      zip_code: record.zip_code || null,
      county_fips: record.county_fips || null,
      phone: record.phone || null,
      email: record.email || null,
      military_status: record.military_status || null,
      visit_number: record.visit_number || null,
      patient_class: record.patient_class || null,
      referral_source_code: record.referral_source_code || null,
      admission_date: record.admission_date || null,
      discharge_date: record.discharge_date || null,
      discharge_status: record.discharge_status || null,
      message_type: record.determined_msg_type || record.message_type || 'A01',
      // ZAA fields
      type_of_residence: record.zaa_type_of_residence || null,
      education_level: record.zaa_education_level || null,
      employment_status: record.zaa_employment_status || null,
      prior_episodes: record.zaa_prior_episodes || null,
      drug_type_primary: record.zaa_drug_type_primary || null,
      method_primary: record.zaa_method_primary || null,
      frequency_primary: record.zaa_frequency_primary || null,
      age_first_use_primary: record.zaa_age_first_use_primary || null,
      drug_type_secondary: record.zaa_drug_type_secondary || null,
      method_secondary: record.zaa_method_secondary || null,
      frequency_secondary: record.zaa_frequency_secondary || null,
      age_first_use_secondary: record.zaa_age_first_use_secondary || null,
      drug_type_tertiary: record.zaa_drug_type_tertiary || null,
      method_tertiary: record.zaa_method_tertiary || null,
      frequency_tertiary: record.zaa_frequency_tertiary || null,
      age_first_use_tertiary: record.zaa_age_first_use_tertiary || null,
      arrests_prior_30_days: record.zaa_arrests_prior_30 || null,
      social_connectedness: record.zaa_social_connectedness || null,
      smi_sed_status: record.zaa_smi_sed_status || null,
      system_transaction_type: record.zaa_system_transaction_type || 'A',
      client_transaction_type: record.zaa_client_transaction_type || null,
      discharge_client_transaction_type: record.zaa_discharge_client_tran_type || null,
      pregnant_status: record.zaa_pregnant_status || null,
      gender_identity: record.zaa_gender_identity || null,
      // DG1
      diagnosis_code: record.diagnoses?.[0]?.code || null,
      diagnosis_start_date: record.diagnoses?.[0]?.start_date || null,
      diagnosis_type: record.diagnoses?.[0]?.type || 'A',
      // Status
      status: 'pending',
    };

    // Remove null values to let DB defaults work
    const cleanRow: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(stagingRow)) {
      if (v !== null && v !== undefined) {
        cleanRow[k] = v;
      }
    }

    const result = await stagingQueries.insertOutbound(cleanRow);

    return NextResponse.json({
      success: true,
      staging_id: result?.id,
      message: 'Record saved to NextGen staging table',
    });
  } catch (error) {
    console.error('SP save error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to save to staging' },
      { status: 500 },
    );
  }
}
