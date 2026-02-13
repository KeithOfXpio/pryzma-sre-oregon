// Pre-Validation API
// Validates records against DB-driven rules before batch generation

import { NextRequest, NextResponse } from 'next/server';
import {
  validateRecordForAgency,
  validateBatchForAgency,
  RecordToValidate,
} from '@/lib/validation-engine-db';
import { patientQueries, visitQueries, zaaQueries, query, queryOne, agencyQueries, validationRuleQueries } from '@/lib/db';

// Safe date formatter - handles both Date objects and strings from PostgreSQL
function safeFormatDate(dateVal: string | Date | null | undefined): string | undefined {
  if (!dateVal) return undefined;
  // Handle Date objects from PostgreSQL
  if (dateVal instanceof Date) {
    return dateVal.toISOString().slice(0, 10).replace(/-/g, '');
  }
  // Handle string dates
  return String(dateVal).replace(/-/g, '') || undefined;
}

interface Patient {
  id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name: string | null;
  date_of_birth: string;
  gender_code: string;
  race_code: string;
  hispanic_origin_code: string;
  military_status: string;
  ssn: string;
  street_address: string;
  city: string;
  state: string;
  zip_code: string;
  phone: string;
}

interface Visit {
  id: number;
  patient_id: number;
  visit_number: string;
  patient_class: string;
  referral_source_code: string;
  admission_date: string;
  discharge_date: string | null;
  discharge_status: string | null;
  message_type: string;
}

interface ZaaSegment {
  type_of_residence: string;
  school_attendance: string;
  education_level: string;
  employment_status: string;
  prior_episodes: string;
  drug_type_primary: string;
  method_primary: string;
  frequency_primary: string;
  age_first_use_primary: string;
  drug_type_secondary: string;
  method_secondary: string;
  frequency_secondary: string;
  age_first_use_secondary: string;
  drug_type_tertiary: string;
  method_tertiary: string;
  frequency_tertiary: string;
  age_first_use_tertiary: string;
  pregnant_status: string;
  gender_identity: string;
  smi_sed_status: string;
}

/**
 * Resolve agencyId from request data. Accepts agency_id directly or defaults to DBHDS.
 */
async function resolveAgencyId(data: { agency_id?: number }): Promise<number> {
  if (data.agency_id) return data.agency_id;
  const dbhds = await agencyQueries.getByCode('DBHDS');
  if (!dbhds) throw new Error('DBHDS agency not found in state_agencies table');
  return dbhds.id;
}

// POST /api/validation - Validate records before batch generation
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const agencyId = await resolveAgencyId(data);

    // Option 1: Validate a single inline record
    if (data.record) {
      const result = await validateRecordForAgency(data.record as RecordToValidate, agencyId);
      return NextResponse.json({
        success: true,
        data: result,
      });
    }

    // Option 2: Validate multiple inline records
    if (data.records && Array.isArray(data.records)) {
      const result = await validateBatchForAgency(data.records as RecordToValidate[], agencyId);
      return NextResponse.json({
        success: true,
        data: result,
      });
    }

    // Option 3: Validate all pending records from database
    if (data.validate_pending === true) {
      const pendingRecords = await getPendingRecords();
      const result = await validateBatchForAgency(pendingRecords, agencyId);

      return NextResponse.json({
        success: true,
        data: {
          summary: result.summary,
          failed: result.results.filter(r => !r.result.valid).map(r => ({
            index: r.index,
            patient: {
              consumer_id: r.record.consumer_id,
              first_name: r.record.first_name,
              last_name: r.record.last_name,
            },
            errors: r.result.errors,
            warnings: r.result.warnings,
          })),
          passed: result.results.filter(r => r.result.valid).length,
        },
      });
    }

    // Option 4: Validate specific patient/visit IDs
    if (data.patient_id || data.visit_id) {
      const record = await getRecordFromDatabase(data.patient_id, data.visit_id);
      if (!record) {
        return NextResponse.json(
          { success: false, error: 'Patient/Visit not found' },
          { status: 404 }
        );
      }

      const result = await validateRecordForAgency(record, agencyId);
      return NextResponse.json({
        success: true,
        data: result,
      });
    }

    return NextResponse.json(
      { success: false, error: 'Provide record, records array, validate_pending flag, or patient_id/visit_id' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Validation error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to validate' },
      { status: 500 }
    );
  }
}

// GET /api/validation - Get validation rules documentation
// Accepts optional ?agency_id= query param; defaults to DBHDS
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const agencyIdStr = searchParams.get('agency_id');
    let agencyId: number;
    if (agencyIdStr) {
      agencyId = parseInt(agencyIdStr, 10);
    } else {
      const dbhds = await agencyQueries.getByCode('DBHDS');
      if (!dbhds) {
        return NextResponse.json({ success: false, error: 'DBHDS agency not found in state_agencies table' }, { status: 500 });
      }
      agencyId = dbhds.id;
    }

    const rules = await validationRuleQueries.getActiveByAgency(agencyId);
    return NextResponse.json({
      success: true,
      data: {
        agency_id: agencyId,
        total_rules: rules.length,
        rules: rules.map((r: any) => ({
          rule_code: r.rule_code,
          rule_type: r.rule_type,
          severity: r.severity,
          field_name: r.field_name,
          segment: r.segment,
          description: r.description,
          applies_to: r.applies_to_message_types,
        })),
      },
    });
  } catch (error) {
    console.error('Error getting validation rules:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to get validation rules' },
      { status: 500 }
    );
  }
}

/**
 * Get all pending records from the change log
 */
async function getPendingRecords(): Promise<RecordToValidate[]> {
  const records: RecordToValidate[] = [];

  // Get unprocessed changes
  const changes = await query<{ patient_id: number | null; visit_id: number | null }>(`
    SELECT DISTINCT patient_id, visit_id
    FROM (
      SELECT
        CASE WHEN table_name = 'patients' THEN record_id ELSE NULL END as patient_id,
        CASE WHEN table_name = 'patient_visits' THEN record_id ELSE NULL END as visit_id
      FROM change_log
      WHERE processed = FALSE
    ) sub
    WHERE patient_id IS NOT NULL OR visit_id IS NOT NULL
  `);

  // Also get recent visits that might need to be in next batch
  const recentVisits = await query<{ patient_id: number; visit_id: number }>(`
    SELECT DISTINCT patient_id, id as visit_id
    FROM patient_visits
    WHERE admission_date >= CURRENT_DATE - INTERVAL '7 days'
  `);

  // Combine and dedupe
  const seen = new Set<string>();
  const allRecords = [...changes, ...recentVisits];

  for (const change of allRecords) {
    const key = `${change.patient_id}-${change.visit_id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const record = await getRecordFromDatabase(change.patient_id || undefined, change.visit_id || undefined);
    if (record) {
      records.push(record);
    }
  }

  return records;
}

/**
 * Build a validation record from database data
 */
async function getRecordFromDatabase(patientId?: number, visitId?: number): Promise<RecordToValidate | null> {
  let patient: Patient | undefined;
  let visit: Visit | undefined;
  let zaa: ZaaSegment | undefined;

  if (visitId) {
    visit = await visitQueries.getById(visitId) as Visit | undefined;
    if (visit) {
      patientId = visit.patient_id;
    }
  }

  if (patientId) {
    patient = await patientQueries.getById(patientId) as Patient | undefined;
  }

  if (!patient) {
    return null;
  }

  // Get most recent visit if not specified
  if (!visit) {
    const visits = await visitQueries.getByPatientId(patient.id) as Visit[];
    visit = visits[0];
  }

  // Get ZAA segment
  if (visit) {
    zaa = await zaaQueries.getByVisitId(visit.id) as ZaaSegment | undefined;
  }

  // Build the record for validation
  return {
    message_type: visit?.message_type || 'A01',
    consumer_id: patient.consumer_id,
    first_name: patient.first_name,
    last_name: patient.last_name,
    dob: safeFormatDate(patient.date_of_birth),
    ssn: patient.ssn,
    gender: patient.gender_code,
    race: patient.race_code,
    hispanic_origin: patient.hispanic_origin_code,
    military_status: patient.military_status,
    address_line1: patient.street_address,
    city: patient.city,
    state: patient.state,
    zip: patient.zip_code,
    phone: patient.phone,
    patient_class: visit?.patient_class,
    referral_source: visit?.referral_source_code,
    admission_date: safeFormatDate(visit?.admission_date),
    discharge_date: safeFormatDate(visit?.discharge_date),
    discharge_status: visit?.discharge_status || undefined,
    type_of_residence: zaa?.type_of_residence,
    school_attendance: zaa?.school_attendance,
    education: zaa?.education_level,
    employment: zaa?.employment_status,
    prior_episodes: zaa?.prior_episodes,
    primary_drug: zaa?.drug_type_primary,
    primary_drug_method: zaa?.method_primary,
    primary_drug_frequency: zaa?.frequency_primary,
    primary_drug_age_first_use: zaa?.age_first_use_primary,
    secondary_drug: zaa?.drug_type_secondary,
    secondary_drug_method: zaa?.method_secondary,
    secondary_drug_frequency: zaa?.frequency_secondary,
    secondary_drug_age_first_use: zaa?.age_first_use_secondary,
    tertiary_drug: zaa?.drug_type_tertiary,
    tertiary_drug_method: zaa?.method_tertiary,
    tertiary_drug_frequency: zaa?.frequency_tertiary,
    tertiary_drug_age_first_use: zaa?.age_first_use_tertiary,
    pregnant: zaa?.pregnant_status,
    gender_identity: zaa?.gender_identity,
    smi_sed: zaa?.smi_sed_status,
  };
}
