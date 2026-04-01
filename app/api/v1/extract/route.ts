/**
 * POST /api/v1/extract
 * EHR Record Ingestion Endpoint
 *
 * Accepts a batch of patient records from an external EHR system (e.g., NextGen SP1).
 * For each record:
 *   1. Upserts patient demographics (PID)
 *   2. Upserts visit/enrollment (PV1)
 *   3. Upserts ZAA behavioral health segment
 *   4. Replaces diagnoses (DG1) and insurances (IN1)
 *   5. Runs preflight validation against DBHDS business rules
 *   6. Creates a change_log entry for the pipeline to pick up
 *
 * Returns immediate preflight results per record so the EHR side
 * knows which records will pass and which need fixing.
 */

import { NextResponse } from 'next/server';
import {
  execute,
  query,
  queryOne,
  patientQueries,
  visitQueries,
  zaaQueries,
  diagnosisQueries,
  insuranceQueries,
  ehrExtractionQueries,
  agencyQueries,
  customerQueries,
} from '@/lib/db';
import { validateApiKey } from '@/lib/ehr-auth';
import { validateRecordForAgency, type RecordToValidate, type ValidationError } from '@/lib/validation-engine-db';
import { buildValidationRecordFromExtract } from '@/lib/field-metadata';

// ── Request types ──

interface ExtractDiagnosis {
  set_id: number;
  code: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  type?: string; // A, F, W, D
}

interface ExtractProcedure {
  set_id: number;
  code: string;
  coding_system?: string;
  date?: string;
  first_contact_date?: string;       // v2.2 PR1.5
  modality?: string;
  associated_diagnosis_code?: string; // v2.2 PR1.15
  modifiers?: string;
  procedure_id?: string;
  action_code?: string;
  service_location?: string;
}

interface ExtractInsurance {
  set_id: number;
  plan_id: string;
  company_id: string;
  insurance_type?: string;
  medicaid_number?: string;
  plan_effective_date?: string;
  plan_expiration_date?: string;
}

interface ExtractRecord {
  determined_msg_type: string; // A01, A03, A08
  consumer_id: string;
  visit_number: string;
  // NextGen metadata (pass-through for change detection)
  create_timestamp?: string;
  modify_timestamp?: string;
  extraction_id?: string;
  // PID
  first_name: string;
  last_name: string;
  middle_name?: string;
  date_of_birth?: string;
  gender_code?: string;
  race_code?: string;
  hispanic_origin_code?: string;
  military_status?: string;
  ssn?: string;
  street_address?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  county_fips?: string;
  phone?: string;
  email?: string;
  // PV1
  patient_class?: string;
  referral_source_code?: string;
  admission_date?: string;
  discharge_date?: string;
  discharge_status?: string;
  // ZAA
  zaa_type_of_residence?: string;
  zaa_school_attendance?: string;
  zaa_education_level?: string;
  zaa_employment_status?: string;
  zaa_prior_episodes?: string;
  zaa_drug_type_primary?: string;
  zaa_method_primary?: string;
  zaa_frequency_primary?: string;
  zaa_age_first_use_primary?: string;
  zaa_drug_type_secondary?: string;
  zaa_method_secondary?: string;
  zaa_frequency_secondary?: string;
  zaa_age_first_use_secondary?: string;
  zaa_drug_type_tertiary?: string;
  zaa_method_tertiary?: string;
  zaa_frequency_tertiary?: string;
  zaa_age_first_use_tertiary?: string;
  zaa_arrests_prior_30?: string;
  zaa_social_connectedness?: string;
  zaa_smi_sed_status?: string;
  zaa_system_transaction_type?: string;
  zaa_client_transaction_type?: string;
  zaa_discharge_client_tran_type?: string;
  zaa_first_available_appt?: string;
  zaa_female_with_dependents?: string;
  zaa_independent_living?: string;
  zaa_pregnant_status?: string;
  zaa_gender_identity?: string;
  // ZAA assessments
  zaa_columbia_date?: string;
  zaa_columbia_value?: string;
  zaa_bmi_date?: string;
  zaa_bmi_value?: string;
  zaa_bmi_followup_date?: string;
  zaa_bmi_followup_value?: string;
  zaa_phq9_date?: string;
  zaa_phq9_value?: string;
  zaa_sda_date?: string;
  zaa_sda_value?: string;
  zaa_first_appt_offered_date?: string;
  zaa_first_appt_offered_value?: string;
  zaa_primary_care_date?: string;
  zaa_primary_care_value?: string;
  zaa_antipsychotic_date?: string;
  zaa_antipsychotic_value?: string;
  zaa_metabolic_date?: string;
  zaa_metabolic_value?: string;
  zaa_dla20_date?: string;
  zaa_dla20_value?: string;
  zaa_referral_dest_date?: string;
  zaa_referral_dest_value?: string;
  zaa_tuberculosis_date?: string;
  zaa_tuberculosis_value?: string;
  // ZAA v2.2 expansion fields (ZAA.53-60)
  zaa_iv_drug_user?: string;
  zaa_interim_services?: string;
  zaa_housing_stability?: string;
  zaa_allowed_to_contact?: string;
  zaa_first_episode_psychosis_date?: string;
  zaa_crisis_referral_timestamp?: string;
  zaa_whodas_date?: string;
  zaa_whodas_cognition?: string;
  zaa_whodas_mobility?: string;
  zaa_whodas_self_care?: string;
  zaa_whodas_getting_along?: string;
  zaa_whodas_life_activities?: string;
  zaa_whodas_participation?: string;
  // ZBB Preadmission Screening (v2.1)
  zbb_screening_date?: string;
  zbb_screening_location?: string;
  zbb_referral_source?: string;
  zbb_evaluating_csb?: string;
  zbb_csb_of_residence?: string;
  zbb_csb_contacted?: string;
  zbb_reach_contacted?: string;
  zbb_eco?: string;
  zbb_disposition?: string;
  zbb_currently_in_treatment?: string;
  zbb_history_of_treatment?: string;
  zbb_prescreener_diagnosis?: string;
  zbb_prescreener_diagnosis_type?: string;
  zbb_symptoms?: string;
  zbb_capacity?: string;
  zbb_preadmission_transaction_type?: string;
  // Repeatable segments
  diagnoses?: ExtractDiagnosis[];
  procedures?: ExtractProcedure[];
  insurances?: ExtractInsurance[];
}

interface ExtractRequest {
  api_key?: string;
  agency_code: string;
  extraction_run_id?: string;
  extraction_id?: string;
  records: ExtractRecord[];
}

interface RecordResult {
  consumer_id: string;
  visit_number: string;
  status: 'accepted' | 'rejected';
  preflight_errors: Array<{
    field: string;
    code: string;
    message: string;
    severity: string;
  }>;
}

// ── Helpers ──

function toDateOrNull(val?: string): string | null {
  if (!val) return null;
  // Accept YYYYMMDD or YYYY-MM-DD
  if (/^\d{8}$/.test(val)) {
    return `${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}`;
  }
  return val;
}

/**
 * Map EHR ExtractRecord → RecordToValidate.
 * Uses metadata-driven mapping from field_catalog via buildValidationRecordFromExtract().
 * Falls back to static mapping if metadata tables aren't populated yet.
 */
async function mapToValidationRecord(rec: ExtractRecord, agencyCode: string, ehrSystem: string = 'NextGen'): Promise<RecordToValidate> {
  // Try metadata-driven mapping first
  const metadataRecord = await buildValidationRecordFromExtract(rec as Record<string, any>, agencyCode, rec.determined_msg_type, ehrSystem);

  // If metadata returned more than just message_type + agency_code, use it
  if (Object.keys(metadataRecord).length > 2) {
    return metadataRecord;
  }

  // Fallback to static mapping (ehr_field_mappings not seeded yet)
  return {
    message_type: rec.determined_msg_type,
    agency_code: agencyCode,
    consumer_id: rec.consumer_id,
    first_name: rec.first_name,
    last_name: rec.last_name,
    dob: rec.date_of_birth,
    ssn: rec.ssn,
    gender: rec.gender_code,
    race: rec.race_code,
    hispanic_origin: rec.hispanic_origin_code,
    military_status: rec.military_status,
    address_line1: rec.street_address,
    city: rec.city,
    state: rec.state,
    zip: rec.zip_code,
    phone: rec.phone,
    email: rec.email,
    patient_class: rec.patient_class,
    referral_source: rec.referral_source_code,
    admission_date: rec.admission_date,
    discharge_date: rec.discharge_date,
    discharge_status: rec.discharge_status,
    type_of_residence: rec.zaa_type_of_residence,
    school_attendance: rec.zaa_school_attendance,
    education: rec.zaa_education_level,
    employment: rec.zaa_employment_status,
    prior_episodes: rec.zaa_prior_episodes,
    primary_drug: rec.zaa_drug_type_primary,
    primary_drug_method: rec.zaa_method_primary,
    primary_drug_frequency: rec.zaa_frequency_primary,
    primary_drug_age_first_use: rec.zaa_age_first_use_primary,
    secondary_drug: rec.zaa_drug_type_secondary,
    secondary_drug_method: rec.zaa_method_secondary,
    secondary_drug_frequency: rec.zaa_frequency_secondary,
    secondary_drug_age_first_use: rec.zaa_age_first_use_secondary,
    tertiary_drug: rec.zaa_drug_type_tertiary,
    tertiary_drug_method: rec.zaa_method_tertiary,
    tertiary_drug_frequency: rec.zaa_frequency_tertiary,
    tertiary_drug_age_first_use: rec.zaa_age_first_use_tertiary,
    arrests_prior_30_days: rec.zaa_arrests_prior_30,
    social_connectedness: rec.zaa_social_connectedness,
    smi_sed: rec.zaa_smi_sed_status,
    system_transaction_type: rec.zaa_system_transaction_type,
    client_transaction_type: rec.zaa_client_transaction_type,
    discharge_client_transaction_type: rec.zaa_discharge_client_tran_type,
    pregnant: rec.zaa_pregnant_status,
    gender_identity: rec.zaa_gender_identity,
    insurance_type: rec.insurances?.[0]?.insurance_type,
    medicaid_number: rec.insurances?.[0]?.medicaid_number,
    diagnosis_code: rec.diagnoses?.[0]?.code,
    diagnosis_start_date: rec.diagnoses?.[0]?.start_date,
    first_available_appointment: rec.zaa_first_available_appt,
    // Assessment fields (pipeline had these, extract was missing them)
    assessment_date_1: rec.zaa_columbia_date,
    assessment_value_1: rec.zaa_columbia_value,
    assessment_date_2: rec.zaa_bmi_date,
    assessment_value_2: rec.zaa_bmi_value,
    assessment_date_3: rec.zaa_bmi_followup_date,
    assessment_value_3: rec.zaa_bmi_followup_value,
    assessment_date_4: rec.zaa_phq9_date,
    assessment_value_4: rec.zaa_phq9_value,
    assessment_date_5: rec.zaa_sda_date,
    assessment_value_5: rec.zaa_sda_value,
    assessment_date_6: rec.zaa_first_appt_offered_date,
    assessment_value_6: rec.zaa_first_appt_offered_value,
    assessment_date_7: rec.zaa_primary_care_date,
    assessment_value_7: rec.zaa_primary_care_value,
    assessment_date_8: rec.zaa_antipsychotic_date,
    assessment_value_8: rec.zaa_antipsychotic_value,
    assessment_date_9: rec.zaa_metabolic_date,
    assessment_value_9: rec.zaa_metabolic_value,
    assessment_date_10: rec.zaa_dla20_date,
    assessment_value_10: rec.zaa_dla20_value,
    assessment_date_11: rec.zaa_referral_dest_date,
    assessment_value_11: rec.zaa_referral_dest_value,
    assessment_date_12: rec.zaa_tuberculosis_date,
    assessment_value_12: rec.zaa_tuberculosis_value,
  };
}

// ── Route handler ──

export async function POST(request: Request) {
  try {
    const body: ExtractRequest = await request.json();

    // 1. Authenticate
    const auth = await validateApiKey(request, body.api_key);
    if (!auth.valid) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: 401 }
      );
    }

    // 2. Basic request validation
    if (!body.agency_code) {
      return NextResponse.json(
        { success: false, error: 'agency_code is required' },
        { status: 400 }
      );
    }
    if (auth.agencyCode !== body.agency_code) {
      return NextResponse.json(
        { success: false, error: `API key is for agency ${auth.agencyCode}, not ${body.agency_code}` },
        { status: 403 }
      );
    }
    if (!body.records || !Array.isArray(body.records) || body.records.length === 0) {
      return NextResponse.json(
        { success: false, error: 'records array is required and must not be empty' },
        { status: 400 }
      );
    }

    // 2b. Resolve customer by agency_reporting_code, then get agency_id
    const customer = await customerQueries.getByAgencyReportingCode(body.agency_code);
    if (!customer) {
      return NextResponse.json(
        { success: false, error: `No active customer found for agency reporting code "${body.agency_code}"` },
        { status: 404 }
      );
    }
    const agencyId = customer.agency_id;

    // 3. Generate extraction ID
    const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const extractionId = `EXT-${body.agency_code}-${timestamp}`;

    // 4. Process each record
    const recordResults: RecordResult[] = [];
    let acceptedCount = 0;
    let rejectedCount = 0;

    for (const rec of body.records) {
      // Validate required fields
      if (!rec.consumer_id || !rec.visit_number || !rec.first_name || !rec.last_name || !rec.determined_msg_type) {
        recordResults.push({
          consumer_id: rec.consumer_id || '(missing)',
          visit_number: rec.visit_number || '(missing)',
          status: 'rejected',
          preflight_errors: [{
            field: 'required',
            code: 'REQ_001',
            message: 'consumer_id, visit_number, first_name, last_name, and determined_msg_type are required',
            severity: 'FATAL',
          }],
        });
        rejectedCount++;
        continue;
      }

      // Run preflight validation against DB-driven rules
      const validationRecord = await mapToValidationRecord(rec, body.agency_code);
      const validationResult = await validateRecordForAgency(validationRecord, agencyId);
      const fatalErrors = validationResult.errors.filter((e: ValidationError) => e.severity === 'FATAL');

      const preflightErrors = validationResult.errors.map((e: ValidationError) => ({
        field: e.field,
        code: e.code,
        message: e.message,
        severity: e.severity,
      }));

      if (fatalErrors.length > 0) {
        // Record has fatal validation errors — don't persist, report back
        recordResults.push({
          consumer_id: rec.consumer_id,
          visit_number: rec.visit_number,
          status: 'rejected',
          preflight_errors: preflightErrors,
        });
        rejectedCount++;
        continue;
      }

      // ── Passed preflight — upsert into DB ──

      // 4a. Upsert patient
      let existing = await patientQueries.getByConsumerId(rec.consumer_id);
      let patientId: number;

      // Resolve per-record extraction_id: record-level overrides request-level
      const recordExtractionId = rec.extraction_id || body.extraction_id || null;

      if (existing) {
        patientId = existing.id;
        // ng_create_timestamp is NEVER overwritten — immutable after first push.
        // Only ng_modify_timestamp is refreshed on subsequent pushes.
        await patientQueries.update({
          id: patientId,
          consumer_id: rec.consumer_id,
          first_name: rec.first_name,
          last_name: rec.last_name,
          middle_name: rec.middle_name || existing.middle_name,
          date_of_birth: toDateOrNull(rec.date_of_birth) || existing.date_of_birth,
          gender_code: rec.gender_code || existing.gender_code,
          race_code: rec.race_code || existing.race_code,
          hispanic_origin_code: rec.hispanic_origin_code || existing.hispanic_origin_code,
          military_status: rec.military_status || existing.military_status,
          ssn: rec.ssn || existing.ssn,
          street_address: rec.street_address || existing.street_address,
          city: rec.city || existing.city,
          state: rec.state || existing.state,
          zip_code: rec.zip_code || existing.zip_code,
          county_fips: rec.county_fips || existing.county_fips,
          phone: rec.phone || existing.phone,
          email: rec.email || existing.email,
          ng_modify_timestamp: rec.modify_timestamp || null,
        });
      } else {
        const inserted = await patientQueries.insert({
          consumer_id: rec.consumer_id,
          first_name: rec.first_name,
          last_name: rec.last_name,
          middle_name: rec.middle_name || null,
          date_of_birth: toDateOrNull(rec.date_of_birth),
          gender_code: rec.gender_code || null,
          race_code: rec.race_code || null,
          hispanic_origin_code: rec.hispanic_origin_code || null,
          military_status: rec.military_status || null,
          ssn: rec.ssn || null,
          street_address: rec.street_address || null,
          city: rec.city || null,
          state: rec.state || null,
          zip_code: rec.zip_code || null,
          county_fips: rec.county_fips || null,
          phone: rec.phone || null,
          email: rec.email || null,
          ng_create_timestamp: rec.create_timestamp || null,
          ng_modify_timestamp: rec.modify_timestamp || null,
        });
        patientId = inserted.id;
      }

      // 4b. Upsert visit
      const existingVisit = await queryOne(
        'SELECT * FROM patient_visits WHERE patient_id = $1 AND visit_number = $2',
        [patientId, rec.visit_number]
      );
      let visitId: number;

      if (existingVisit) {
        visitId = existingVisit.id;
        // ng_create_timestamp is NEVER overwritten on update — immutable.
        // ng_modify_timestamp and extraction_id are refreshed on each push.
        await execute(
          `UPDATE patient_visits SET
            patient_class = $1, referral_source_code = $2,
            admission_date = $3, discharge_date = $4, discharge_status = $5,
            message_type = $6, ng_modify_timestamp = $7, extraction_id = $8,
            updated_at = NOW()
          WHERE id = $9`,
          [
            rec.patient_class || existingVisit.patient_class,
            rec.referral_source_code || existingVisit.referral_source_code,
            toDateOrNull(rec.admission_date) || existingVisit.admission_date,
            toDateOrNull(rec.discharge_date),
            rec.discharge_status || existingVisit.discharge_status,
            rec.determined_msg_type,
            rec.modify_timestamp || null,
            recordExtractionId,
            visitId,
          ]
        );
      } else {
        const inserted = await visitQueries.insert({
          patient_id: patientId,
          visit_number: rec.visit_number,
          patient_class: rec.patient_class || 'O',
          referral_source_code: rec.referral_source_code || null,
          admission_date: toDateOrNull(rec.admission_date),
          discharge_date: toDateOrNull(rec.discharge_date),
          discharge_status: rec.discharge_status || null,
          message_type: rec.determined_msg_type,
          ng_create_timestamp: rec.create_timestamp || null,
          ng_modify_timestamp: rec.modify_timestamp || null,
          extraction_id: recordExtractionId,
        });
        visitId = inserted.id;
      }

      // 4c. Upsert ZAA segment
      const existingZaa = await zaaQueries.getByVisitId(visitId);
      if (existingZaa) {
        await execute(
          `UPDATE zaa_segments SET
            type_of_residence = $1, school_attendance = $2, education_level = $3,
            employment_status = $4, prior_episodes = $5,
            drug_type_primary = $6, method_primary = $7, frequency_primary = $8, age_first_use_primary = $9,
            drug_type_secondary = $10, method_secondary = $11, frequency_secondary = $12, age_first_use_secondary = $13,
            drug_type_tertiary = $14, method_tertiary = $15, frequency_tertiary = $16, age_first_use_tertiary = $17,
            arrests_prior_30_days = $18, social_connectedness = $19, smi_sed_status = $20,
            system_transaction_type = $21, client_transaction_type = $22,
            discharge_client_transaction_type = $23, first_available_appointment = $24,
            female_with_dependent_children = $25, independent_living_status = $26,
            pregnant_status = $27, gender_identity = $28,
            assessment_columbia_date = $29, assessment_columbia_value = $30,
            assessment_bmi_date = $31, assessment_bmi_value = $32,
            assessment_bmi_followup_date = $33, assessment_bmi_followup_value = $34,
            assessment_phq9_date = $35, assessment_phq9_value = $36,
            assessment_same_day_access_date = $37, assessment_same_day_access_value = $38,
            assessment_first_appt_offered_date = $39, assessment_first_appt_offered_value = $40,
            assessment_primary_care_date = $41, assessment_primary_care_value = $42,
            assessment_antipsychotic_date = $43, assessment_antipsychotic_value = $44,
            assessment_metabolic_date = $45, assessment_metabolic_value = $46,
            assessment_dla20_date = $47, assessment_dla20_value = $48,
            assessment_referral_dest_date = $49, assessment_referral_dest_value = $50,
            assessment_tuberculosis_date = $51, assessment_tuberculosis_value = $52,
            zbb_screening_date = $53, zbb_screening_location = $54,
            zbb_referral_source = $55, zbb_evaluating_csb = $56,
            zbb_csb_of_residence = $57, zbb_csb_contacted = $58,
            zbb_reach_contacted = $59, zbb_eco = $60,
            zbb_disposition = $61, zbb_currently_in_treatment = $62,
            zbb_history_of_treatment = $63, zbb_prescreener_diagnosis = $64,
            zbb_prescreener_diagnosis_type = $65, zbb_symptoms = $66,
            zbb_capacity = $67, zbb_preadmission_transaction_type = $68,
            iv_drug_user = $69, interim_services = $70,
            housing_stability = $71, allowed_to_contact = $72,
            first_episode_psychosis_date = $73, crisis_referral_timestamp = $74,
            whodas_date = $75, whodas_cognition = $76,
            whodas_mobility = $77, whodas_self_care = $78,
            whodas_getting_along = $79, whodas_life_activities = $80,
            whodas_participation = $81,
            updated_at = NOW()
          WHERE id = $82`,
          [
            rec.zaa_type_of_residence, rec.zaa_school_attendance, rec.zaa_education_level,
            rec.zaa_employment_status, rec.zaa_prior_episodes,
            rec.zaa_drug_type_primary, rec.zaa_method_primary, rec.zaa_frequency_primary, rec.zaa_age_first_use_primary,
            rec.zaa_drug_type_secondary, rec.zaa_method_secondary, rec.zaa_frequency_secondary, rec.zaa_age_first_use_secondary,
            rec.zaa_drug_type_tertiary, rec.zaa_method_tertiary, rec.zaa_frequency_tertiary, rec.zaa_age_first_use_tertiary,
            rec.zaa_arrests_prior_30, rec.zaa_social_connectedness, rec.zaa_smi_sed_status,
            rec.zaa_system_transaction_type || 'A', rec.zaa_client_transaction_type,
            rec.zaa_discharge_client_tran_type, toDateOrNull(rec.zaa_first_available_appt),
            rec.zaa_female_with_dependents, rec.zaa_independent_living,
            rec.zaa_pregnant_status, rec.zaa_gender_identity,
            toDateOrNull(rec.zaa_columbia_date), rec.zaa_columbia_value,
            toDateOrNull(rec.zaa_bmi_date), rec.zaa_bmi_value,
            toDateOrNull(rec.zaa_bmi_followup_date), rec.zaa_bmi_followup_value,
            toDateOrNull(rec.zaa_phq9_date), rec.zaa_phq9_value,
            toDateOrNull(rec.zaa_sda_date), rec.zaa_sda_value,
            toDateOrNull(rec.zaa_first_appt_offered_date), rec.zaa_first_appt_offered_value,
            toDateOrNull(rec.zaa_primary_care_date), rec.zaa_primary_care_value,
            toDateOrNull(rec.zaa_antipsychotic_date), rec.zaa_antipsychotic_value,
            toDateOrNull(rec.zaa_metabolic_date), rec.zaa_metabolic_value,
            toDateOrNull(rec.zaa_dla20_date), rec.zaa_dla20_value,
            toDateOrNull(rec.zaa_referral_dest_date), rec.zaa_referral_dest_value,
            toDateOrNull(rec.zaa_tuberculosis_date), rec.zaa_tuberculosis_value,
            // ZBB fields
            toDateOrNull(rec.zbb_screening_date), rec.zbb_screening_location,
            rec.zbb_referral_source, rec.zbb_evaluating_csb,
            rec.zbb_csb_of_residence, rec.zbb_csb_contacted,
            rec.zbb_reach_contacted, rec.zbb_eco,
            rec.zbb_disposition, rec.zbb_currently_in_treatment,
            rec.zbb_history_of_treatment, rec.zbb_prescreener_diagnosis,
            rec.zbb_prescreener_diagnosis_type, rec.zbb_symptoms,
            rec.zbb_capacity, rec.zbb_preadmission_transaction_type,
            rec.zaa_iv_drug_user, rec.zaa_interim_services,
            rec.zaa_housing_stability, rec.zaa_allowed_to_contact,
            toDateOrNull(rec.zaa_first_episode_psychosis_date), rec.zaa_crisis_referral_timestamp,
            toDateOrNull(rec.zaa_whodas_date), rec.zaa_whodas_cognition,
            rec.zaa_whodas_mobility, rec.zaa_whodas_self_care,
            rec.zaa_whodas_getting_along, rec.zaa_whodas_life_activities,
            rec.zaa_whodas_participation,
            existingZaa.id,
          ]
        );
      } else {
        await zaaQueries.insert({
          patient_id: patientId,
          visit_id: visitId,
          type_of_residence: rec.zaa_type_of_residence,
          school_attendance: rec.zaa_school_attendance,
          education_level: rec.zaa_education_level,
          employment_status: rec.zaa_employment_status,
          prior_episodes: rec.zaa_prior_episodes,
          drug_type_primary: rec.zaa_drug_type_primary,
          method_primary: rec.zaa_method_primary,
          frequency_primary: rec.zaa_frequency_primary,
          age_first_use_primary: rec.zaa_age_first_use_primary,
          drug_type_secondary: rec.zaa_drug_type_secondary,
          method_secondary: rec.zaa_method_secondary,
          frequency_secondary: rec.zaa_frequency_secondary,
          age_first_use_secondary: rec.zaa_age_first_use_secondary,
          drug_type_tertiary: rec.zaa_drug_type_tertiary,
          method_tertiary: rec.zaa_method_tertiary,
          frequency_tertiary: rec.zaa_frequency_tertiary,
          age_first_use_tertiary: rec.zaa_age_first_use_tertiary,
          arrests_prior_30_days: rec.zaa_arrests_prior_30,
          social_connectedness: rec.zaa_social_connectedness,
          smi_sed_status: rec.zaa_smi_sed_status,
          system_transaction_type: rec.zaa_system_transaction_type || 'A',
          client_transaction_type: rec.zaa_client_transaction_type,
          discharge_client_transaction_type: rec.zaa_discharge_client_tran_type,
          first_available_appointment: toDateOrNull(rec.zaa_first_available_appt),
          female_with_dependent_children: rec.zaa_female_with_dependents,
          independent_living_status: rec.zaa_independent_living,
          pregnant_status: rec.zaa_pregnant_status,
          gender_identity: rec.zaa_gender_identity,
          assessment_columbia_date: toDateOrNull(rec.zaa_columbia_date),
          assessment_columbia_value: rec.zaa_columbia_value,
          assessment_bmi_date: toDateOrNull(rec.zaa_bmi_date),
          assessment_bmi_value: rec.zaa_bmi_value,
          assessment_bmi_followup_date: toDateOrNull(rec.zaa_bmi_followup_date),
          assessment_bmi_followup_value: rec.zaa_bmi_followup_value,
          assessment_phq9_date: toDateOrNull(rec.zaa_phq9_date),
          assessment_phq9_value: rec.zaa_phq9_value,
          assessment_same_day_access_date: toDateOrNull(rec.zaa_sda_date),
          assessment_same_day_access_value: rec.zaa_sda_value,
          assessment_first_appt_offered_date: toDateOrNull(rec.zaa_first_appt_offered_date),
          assessment_first_appt_offered_value: rec.zaa_first_appt_offered_value,
          assessment_primary_care_date: toDateOrNull(rec.zaa_primary_care_date),
          assessment_primary_care_value: rec.zaa_primary_care_value,
          assessment_antipsychotic_date: toDateOrNull(rec.zaa_antipsychotic_date),
          assessment_antipsychotic_value: rec.zaa_antipsychotic_value,
          assessment_metabolic_date: toDateOrNull(rec.zaa_metabolic_date),
          assessment_metabolic_value: rec.zaa_metabolic_value,
          assessment_dla20_date: toDateOrNull(rec.zaa_dla20_date),
          assessment_dla20_value: rec.zaa_dla20_value,
          assessment_referral_dest_date: toDateOrNull(rec.zaa_referral_dest_date),
          assessment_referral_dest_value: rec.zaa_referral_dest_value,
          assessment_tuberculosis_date: toDateOrNull(rec.zaa_tuberculosis_date),
          assessment_tuberculosis_value: rec.zaa_tuberculosis_value,
          // ZBB Preadmission Screening fields
          zbb_screening_date: toDateOrNull(rec.zbb_screening_date),
          zbb_screening_location: rec.zbb_screening_location,
          zbb_referral_source: rec.zbb_referral_source,
          zbb_evaluating_csb: rec.zbb_evaluating_csb,
          zbb_csb_of_residence: rec.zbb_csb_of_residence,
          zbb_csb_contacted: rec.zbb_csb_contacted,
          zbb_reach_contacted: rec.zbb_reach_contacted,
          zbb_eco: rec.zbb_eco,
          zbb_disposition: rec.zbb_disposition,
          zbb_currently_in_treatment: rec.zbb_currently_in_treatment,
          zbb_history_of_treatment: rec.zbb_history_of_treatment,
          zbb_prescreener_diagnosis: rec.zbb_prescreener_diagnosis,
          zbb_prescreener_diagnosis_type: rec.zbb_prescreener_diagnosis_type,
          zbb_symptoms: rec.zbb_symptoms,
          zbb_capacity: rec.zbb_capacity,
          zbb_preadmission_transaction_type: rec.zbb_preadmission_transaction_type,
          // V2.2 expansion fields
          iv_drug_user: rec.zaa_iv_drug_user,
          interim_services: rec.zaa_interim_services,
          housing_stability: rec.zaa_housing_stability,
          allowed_to_contact: rec.zaa_allowed_to_contact,
          first_episode_psychosis_date: toDateOrNull(rec.zaa_first_episode_psychosis_date),
          crisis_referral_timestamp: rec.zaa_crisis_referral_timestamp,
          whodas_date: toDateOrNull(rec.zaa_whodas_date),
          whodas_cognition: rec.zaa_whodas_cognition,
          whodas_mobility: rec.zaa_whodas_mobility,
          whodas_self_care: rec.zaa_whodas_self_care,
          whodas_getting_along: rec.zaa_whodas_getting_along,
          whodas_life_activities: rec.zaa_whodas_life_activities,
          whodas_participation: rec.zaa_whodas_participation,
        });
      }

      // 4d. Replace diagnoses for this visit
      if (rec.diagnoses && rec.diagnoses.length > 0) {
        await diagnosisQueries.deleteByVisitId(visitId);
        for (const dx of rec.diagnoses) {
          await diagnosisQueries.insert({
            patient_id: patientId,
            visit_id: visitId,
            set_id: dx.set_id,
            diagnosis_code: dx.code,
            diagnosis_description: dx.description || null,
            diagnosis_start_date: toDateOrNull(dx.start_date),
            diagnosis_end_date: toDateOrNull(dx.end_date),
            diagnosis_type: dx.type || 'A',
          });
        }
      }

      // 4e. Replace insurances for this patient
      if (rec.insurances && rec.insurances.length > 0) {
        await insuranceQueries.deleteByPatientId(patientId);
        for (const ins of rec.insurances) {
          await insuranceQueries.insert({
            patient_id: patientId,
            set_id: ins.set_id,
            plan_id: ins.plan_id,
            company_id: ins.company_id,
            insurance_type: ins.insurance_type || null,
            medicaid_number: ins.medicaid_number || null,
            plan_effective_date: ins.plan_effective_date || null,
            plan_expiration_date: ins.plan_expiration_date || null,
          });
        }
      }

      // 4f. Create change_log entry for the pipeline to pick up
      await execute(
        `INSERT INTO change_log (table_name, record_id, patient_id, operation, message_type, source_modified_at, processed)
         VALUES ($1, $2, $3, $4, $5, NOW(), FALSE)`,
        ['ehr_extract', visitId, patientId, 'EHR_PUSH', rec.determined_msg_type]
      );

      acceptedCount++;
      recordResults.push({
        consumer_id: rec.consumer_id,
        visit_number: rec.visit_number,
        status: 'accepted',
        preflight_errors: preflightErrors, // still include warnings
        _visit_id: visitId, // internal: used by post-extract preflight trigger
      } as RecordResult & { _visit_id: number });
    }

    // 5. Log the extraction
    await ehrExtractionQueries.insert({
      extraction_id: extractionId,
      api_key_id: auth.apiKeyId!,
      agency_code: body.agency_code,
      extraction_run_id: body.extraction_run_id,
      total_records: body.records.length,
      accepted_records: acceptedCount,
      rejected_records: rejectedCount,
    });

    // 6. Trigger preflight for accepted records (fire-and-forget).
    // Preflight validates and populates the hold queue so records flow into Pending.
    if (acceptedCount > 0) {
      const acceptedVisitIds = recordResults
        .filter(r => r.status === 'accepted')
        .map(r => (r as any)._visit_id)
        .filter(Boolean);

      if (acceptedVisitIds.length > 0) {
        // Fire-and-forget: don't block the extract response
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.DASHBOARD_URL || 'http://localhost:3000';
        fetch(`${appUrl}/api/pipeline/preflight`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            visitIds: acceptedVisitIds,
            customer_id: customer.id,
            generateFile: true,
            sendNotifications: false, // notifications handled by scheduled sweep
          }),
        }).catch(err => console.error('Post-extract preflight trigger failed:', err));
      }
    }

    return NextResponse.json({
      success: true,
      extraction_id: extractionId,
      total_received: body.records.length,
      accepted: acceptedCount,
      rejected: rejectedCount,
      records: recordResults,
    });
  } catch (error) {
    console.error('Extract API error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error', detail: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
