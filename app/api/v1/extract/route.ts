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
<<<<<<< HEAD
=======
  query,
>>>>>>> f8dd74f (Multi-agency platform: DB-driven validation, submission builders, customer switching)
  queryOne,
  patientQueries,
  visitQueries,
  zaaQueries,
  diagnosisQueries,
  insuranceQueries,
  ehrExtractionQueries,
<<<<<<< HEAD
} from '@/lib/db';
import { validateApiKey } from '@/lib/ehr-auth';
import { validateRecord, type RecordToValidate, type ValidationError } from '@/lib/validation-engine';
=======
  agencyQueries,
} from '@/lib/db';
import { validateApiKey } from '@/lib/ehr-auth';
import { validateRecordForAgency, type RecordToValidate, type ValidationError } from '@/lib/validation-engine-db';
>>>>>>> f8dd74f (Multi-agency platform: DB-driven validation, submission builders, customer switching)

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
  modality?: string;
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
}

interface ExtractRecord {
  determined_msg_type: string; // A01, A03, A08
  consumer_id: string;
  visit_number: string;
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
  // Repeatable segments
  diagnoses?: ExtractDiagnosis[];
  procedures?: ExtractProcedure[];
  insurances?: ExtractInsurance[];
}

interface ExtractRequest {
  api_key?: string;
  agency_code: string;
  extraction_run_id?: string;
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

function mapToValidationRecord(rec: ExtractRecord, agencyCode: string): RecordToValidate {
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

<<<<<<< HEAD
=======
    // 2b. Resolve agency ID for DB-driven validation
    const agency = await agencyQueries.getByCode(body.agency_code);
    const agencyId = agency?.id ?? 1;

>>>>>>> f8dd74f (Multi-agency platform: DB-driven validation, submission builders, customer switching)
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

<<<<<<< HEAD
      // Run preflight validation
      const validationRecord = mapToValidationRecord(rec, body.agency_code);
      const validationResult = validateRecord(validationRecord);
=======
      // Run preflight validation against DB-driven rules
      const validationRecord = mapToValidationRecord(rec, body.agency_code);
      const validationResult = await validateRecordForAgency(validationRecord, agencyId);
>>>>>>> f8dd74f (Multi-agency platform: DB-driven validation, submission builders, customer switching)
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

      if (existing) {
        patientId = existing.id;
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
        await execute(
          `UPDATE patient_visits SET
            patient_class = $1, referral_source_code = $2,
            admission_date = $3, discharge_date = $4, discharge_status = $5,
            message_type = $6, updated_at = NOW()
          WHERE id = $7`,
          [
            rec.patient_class || existingVisit.patient_class,
            rec.referral_source_code || existingVisit.referral_source_code,
            toDateOrNull(rec.admission_date) || existingVisit.admission_date,
            toDateOrNull(rec.discharge_date),
            rec.discharge_status || existingVisit.discharge_status,
            rec.determined_msg_type,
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
            updated_at = NOW()
          WHERE id = $53`,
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
          pregnant_status: rec.zaa_pregnant_status,
          gender_identity: rec.zaa_gender_identity,
          smi_sed_status: rec.zaa_smi_sed_status,
          independent_living_status: rec.zaa_independent_living,
          first_available_appointment: toDateOrNull(rec.zaa_first_available_appt),
          system_transaction_type: rec.zaa_system_transaction_type || 'A',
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
      });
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
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
