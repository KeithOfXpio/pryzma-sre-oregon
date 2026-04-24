/**
 * POST /api/admin/seed
 * Seeds the database with test patients for state submission testing
 */

import { NextResponse } from 'next/server';
import { execute, query } from '@/lib/db';

// Sample patients - mix of ALL ADT message types for state testing
// A01 = Admission, A03 = Discharge, A05 = Pre-Admit, A08 = Update
const samplePatients = [
  // ========== A01 - ADMISSION MESSAGES (New Admissions) ==========
  {
    consumer_id: 'CSB-2026-001',
    first_name: 'John',
    last_name: 'Smith',
    middle_name: 'Michael',
    date_of_birth: '1985-03-15',
    gender_code: '01A',
    race_code: '13A',
    hispanic_origin_code: '02A',
    military_status: '00A',
    ssn: '123456789',
    street_address: '123 Main Street',
    city: 'Fairfax',
    state: 'VA',
    zip_code: '22030',
    county_fips: '059',
    phone: '7035550101',
    visit: {
      visit_number: 'V2026-001',
      patient_class: 'O',
      referral_source_code: '01A',
      admission_date: '2026-01-20',
      discharge_date: null,
      discharge_status: null,
      message_type: 'A01', // ADMISSION
    },
    zaa: {
      type_of_residence: '05A',
      school_attendance: '96A',
      education_level: '12D',
      employment_status: '01A',
      prior_episodes: '00A',
      drug_type_primary: '02A',
      method_primary: '01A',
      frequency_primary: '02A',
      age_first_use_primary: '05A',
      pregnant_status: '96A',
      gender_identity: '01A',
      smi_sed_status: '01A',
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F32.1', description: 'Major depressive disorder, single episode, moderate', type: 'A' },
      { code: 'F10.20', description: 'Alcohol dependence, uncomplicated', type: 'A' },
    ],
    insurances: [
      { plan_id: 'BCBS001', company_id: '002', insurance_type: '01A' },
    ],
  },
  {
    consumer_id: 'CSB-2026-002',
    first_name: 'Maria',
    last_name: 'Garcia',
    middle_name: 'Elena',
    date_of_birth: '1992-07-22',
    gender_code: '02A',
    race_code: '13A',
    hispanic_origin_code: '01A',
    military_status: '00A',
    ssn: '234567890',
    street_address: '456 Oak Avenue',
    city: 'Falls Church',
    state: 'VA',
    zip_code: '22042',
    county_fips: '059',
    phone: '7035550102',
    visit: {
      visit_number: 'V2026-002',
      patient_class: 'O',
      referral_source_code: '07A',
      admission_date: '2026-01-21',
      discharge_date: null,
      discharge_status: null,
      message_type: 'A01', // ADMISSION
    },
    zaa: {
      type_of_residence: '01A',
      school_attendance: '96A',
      education_level: '14D',
      employment_status: '01A',
      prior_episodes: '01A',
      drug_type_primary: '05A',
      method_primary: '04A',
      frequency_primary: '03A',
      age_first_use_primary: '04A',
      pregnant_status: '01A',
      gender_identity: '02A',
      smi_sed_status: '02A',
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F11.20', description: 'Opioid dependence, uncomplicated', type: 'A' },
    ],
    insurances: [
      { plan_id: 'MEDICAID', company_id: '001', insurance_type: '02A', medicaid_number: '123456789012' },
    ],
  },

  // ========== A03 - DISCHARGE MESSAGES (End of Episode) ==========
  {
    consumer_id: 'CSB-2026-003',
    first_name: 'Robert',
    last_name: 'Johnson',
    middle_name: 'Lee',
    date_of_birth: '1978-11-30',
    gender_code: '01A',
    race_code: '12A',
    hispanic_origin_code: '02A',
    military_status: '01A',
    ssn: '345678901',
    street_address: '789 Pine Road',
    city: 'Vienna',
    state: 'VA',
    zip_code: '22180',
    county_fips: '059',
    phone: '7035550103',
    visit: {
      visit_number: 'V2026-003',
      patient_class: 'O',
      referral_source_code: '02A',
      admission_date: '2025-11-15',
      discharge_date: '2026-01-22', // Has discharge date
      discharge_status: '01A', // Treatment completed
      message_type: 'A03', // DISCHARGE
    },
    zaa: {
      type_of_residence: '02A',
      school_attendance: '96A',
      education_level: '16D',
      employment_status: '02A',
      prior_episodes: '02A',
      drug_type_primary: '04A',
      method_primary: '02A',
      frequency_primary: '01A',
      age_first_use_primary: '06A',
      pregnant_status: '96A',
      gender_identity: '01A',
      smi_sed_status: '01A',
      system_transaction_type: 'C', // Change for discharge
    },
    diagnoses: [
      { code: 'F14.20', description: 'Cocaine dependence, uncomplicated', type: 'F' }, // Final diagnosis
      { code: 'F41.1', description: 'Generalized anxiety disorder', type: 'F' },
    ],
    insurances: [
      { plan_id: 'TRICARE', company_id: '003', insurance_type: '03A' },
    ],
  },
  {
    consumer_id: 'CSB-2026-006',
    first_name: 'Lisa',
    last_name: 'Davis',
    middle_name: 'Marie',
    date_of_birth: '1988-04-12',
    gender_code: '02A',
    race_code: '11A',
    hispanic_origin_code: '02A',
    military_status: '00A',
    ssn: '678901234',
    street_address: '888 Willow Court',
    city: 'Herndon',
    state: 'VA',
    zip_code: '20170',
    county_fips: '059',
    phone: '7035550106',
    visit: {
      visit_number: 'V2026-006',
      patient_class: 'O',
      referral_source_code: '01A',
      admission_date: '2025-10-01',
      discharge_date: '2026-01-28', // Discharged
      discharge_status: '03A', // Left against medical advice
      message_type: 'A03', // DISCHARGE
    },
    zaa: {
      type_of_residence: '03A',
      school_attendance: '96A',
      education_level: '14D',
      employment_status: '01A',
      prior_episodes: '01A',
      drug_type_primary: '02A',
      method_primary: '01A',
      frequency_primary: '02A',
      age_first_use_primary: '04A',
      pregnant_status: '02A',
      gender_identity: '02A',
      smi_sed_status: '01A',
      system_transaction_type: 'C',
    },
    diagnoses: [
      { code: 'F10.20', description: 'Alcohol dependence, uncomplicated', type: 'D' }, // Discharge diagnosis
    ],
    insurances: [
      { plan_id: 'AETNA001', company_id: '005', insurance_type: '01A' },
    ],
  },

  // ========== A05 - PRE-ADMIT MESSAGES (Scheduled Admission) ==========
  {
    consumer_id: 'CSB-2026-007',
    first_name: 'David',
    last_name: 'Wilson',
    middle_name: 'Anthony',
    date_of_birth: '1995-09-18',
    gender_code: '01A',
    race_code: '13A',
    hispanic_origin_code: '02A',
    military_status: '00A',
    ssn: '789012345',
    street_address: '999 Maple Drive',
    city: 'Burke',
    state: 'VA',
    zip_code: '22015',
    county_fips: '059',
    phone: '7035550107',
    visit: {
      visit_number: 'V2026-007',
      patient_class: 'P', // Preadmit
      referral_source_code: '08A', // Hospital
      admission_date: '2026-02-10', // Future admission date
      discharge_date: null,
      discharge_status: null,
      message_type: 'A05', // PRE-ADMIT
    },
    zaa: {
      type_of_residence: '06A', // Hospital
      school_attendance: '96A',
      education_level: '14D',
      employment_status: '03A', // Unemployed
      prior_episodes: '00A',
      drug_type_primary: '05A', // Heroin
      method_primary: '04A', // IV injection
      frequency_primary: '03A', // Daily
      age_first_use_primary: '05A',
      pregnant_status: '96A',
      gender_identity: '01A',
      smi_sed_status: '02A',
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F11.23', description: 'Opioid dependence with withdrawal', type: 'A' },
    ],
    insurances: [
      { plan_id: 'MEDICAID', company_id: '001', insurance_type: '02A', medicaid_number: '345678901234' },
    ],
  },
  {
    consumer_id: 'CSB-2026-008',
    first_name: 'Jennifer',
    last_name: 'Martinez',
    middle_name: 'Rose',
    date_of_birth: '2001-12-05',
    gender_code: '02A',
    race_code: '13A',
    hispanic_origin_code: '01A',
    military_status: '00A',
    ssn: '890123456',
    street_address: '111 Cherry Lane',
    city: 'Annandale',
    state: 'VA',
    zip_code: '22003',
    county_fips: '059',
    phone: '7035550108',
    visit: {
      visit_number: 'V2026-008',
      patient_class: 'P', // Preadmit
      referral_source_code: '09A', // Emergency Department
      admission_date: '2026-02-15', // Scheduled admission
      discharge_date: null,
      discharge_status: null,
      message_type: 'A05', // PRE-ADMIT
    },
    zaa: {
      type_of_residence: '01A',
      school_attendance: '02A', // Part-time student
      education_level: '13D', // Some college
      employment_status: '02A', // Part-time
      prior_episodes: '01A',
      drug_type_primary: '03A', // Cocaine
      method_primary: '03A', // Inhalation
      frequency_primary: '02A', // Some use
      age_first_use_primary: '04A',
      pregnant_status: '02A', // Not pregnant
      gender_identity: '02A',
      smi_sed_status: '02A',
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F14.10', description: 'Cocaine abuse, uncomplicated', type: 'A' },
      { code: 'F32.0', description: 'Major depressive disorder, single episode, mild', type: 'A' },
    ],
    insurances: [
      { plan_id: 'BCBS002', company_id: '002', insurance_type: '01A' },
    ],
  },

  // ========== A08 - UPDATE MESSAGES (Information Update) ==========
  {
    consumer_id: 'CSB-2026-004',
    first_name: 'Sarah',
    last_name: 'Williams',
    middle_name: 'Ann',
    date_of_birth: '2010-05-10',
    gender_code: '02A',
    race_code: '11A',
    hispanic_origin_code: '02A',
    military_status: '00A',
    ssn: '456789012',
    street_address: '321 Elm Street',
    city: 'Fairfax',
    state: 'VA',
    zip_code: '22030',
    county_fips: '059',
    phone: '7035550104',
    visit: {
      visit_number: 'V2026-004',
      patient_class: 'O',
      referral_source_code: '03A',
      admission_date: '2026-01-10', // Original admission
      discharge_date: null,
      discharge_status: null,
      message_type: 'A08', // UPDATE - info correction
    },
    zaa: {
      type_of_residence: '01A',
      school_attendance: '01A',
      education_level: '08D',
      employment_status: '96A',
      prior_episodes: '00A',
      drug_type_primary: '97A',
      method_primary: '96A',
      frequency_primary: '96A',
      age_first_use_primary: '96A',
      pregnant_status: '96A',
      gender_identity: '02A',
      smi_sed_status: '04A', // SED (child)
      system_transaction_type: 'C', // Change
    },
    diagnoses: [
      { code: 'F90.0', description: 'ADHD, predominantly inattentive type', type: 'W' }, // Working diagnosis
    ],
    insurances: [
      { plan_id: 'MEDICAID', company_id: '001', insurance_type: '02A', medicaid_number: '234567890123' },
    ],
  },
  {
    consumer_id: 'CSB-2026-005',
    first_name: 'Michael',
    last_name: 'Brown',
    middle_name: 'James',
    date_of_birth: '1990-08-25',
    gender_code: '01A',
    race_code: '12A',
    hispanic_origin_code: '02A',
    military_status: '02A',
    ssn: '567890123',
    street_address: '555 Cedar Lane',
    city: 'Reston',
    state: 'VA',
    zip_code: '20190',
    county_fips: '059',
    phone: '7035550105',
    visit: {
      visit_number: 'V2026-005',
      patient_class: 'O',
      referral_source_code: '04A',
      admission_date: '2026-01-05', // Original admission
      discharge_date: null,
      discharge_status: null,
      message_type: 'A08', // UPDATE - adding secondary drug
    },
    zaa: {
      type_of_residence: '03A',
      school_attendance: '96A',
      education_level: '12D',
      employment_status: '03A',
      prior_episodes: '03A',
      drug_type_primary: '03A',
      method_primary: '01A',
      frequency_primary: '04A',
      age_first_use_primary: '03A',
      drug_type_secondary: '02A',
      method_secondary: '01A',
      frequency_secondary: '02A',
      age_first_use_secondary: '04A',
      pregnant_status: '96A',
      gender_identity: '01A',
      smi_sed_status: '01A',
      system_transaction_type: 'C', // Change
    },
    diagnoses: [
      { code: 'F12.20', description: 'Cannabis dependence, uncomplicated', type: 'W' },
      { code: 'F10.10', description: 'Alcohol abuse, uncomplicated', type: 'W' },
      { code: 'F43.10', description: 'PTSD, unspecified', type: 'W' },
    ],
    insurances: [
      { plan_id: 'VA001', company_id: '004', insurance_type: '03A' },
    ],
  },
  {
    consumer_id: 'CSB-2026-009',
    first_name: 'Kevin',
    last_name: 'Thompson',
    middle_name: 'Paul',
    date_of_birth: '1982-02-28',
    gender_code: '01A',
    race_code: '12A',
    hispanic_origin_code: '02A',
    military_status: '03A', // Veteran
    ssn: '901234567',
    street_address: '222 Birch Road',
    city: 'Centreville',
    state: 'VA',
    zip_code: '20120',
    county_fips: '059',
    phone: '7035550109',
    visit: {
      visit_number: 'V2026-009',
      patient_class: 'O',
      referral_source_code: '02A',
      admission_date: '2025-12-01', // Existing admission
      discharge_date: null,
      discharge_status: null,
      message_type: 'A08', // UPDATE - address change
    },
    zaa: {
      type_of_residence: '05A',
      school_attendance: '96A',
      education_level: '14D',
      employment_status: '01A',
      prior_episodes: '02A',
      drug_type_primary: '02A',
      method_primary: '01A',
      frequency_primary: '01A', // Reduced use
      age_first_use_primary: '05A',
      pregnant_status: '96A',
      gender_identity: '01A',
      smi_sed_status: '01A',
      system_transaction_type: 'C',
    },
    diagnoses: [
      { code: 'F10.20', description: 'Alcohol dependence, uncomplicated', type: 'W' },
      { code: 'F43.12', description: 'PTSD with delayed expression', type: 'W' },
    ],
    insurances: [
      { plan_id: 'VA002', company_id: '004', insurance_type: '03A' },
    ],
  },
];

// State agencies — Fairfax instance only seeds DBHDS
const stateAgencies = [
  {
    code: 'DBHDS',
    name: 'Virginia DBHDS',
    full_name: 'Department of Behavioral Health and Developmental Services',
    state_code: 'VA',
    agency_type: 'behavioral_health',
    website_url: 'https://dbhds.virginia.gov',
    spec_url: 'https://dbhds.virginia.gov/developmental-services/provider-development/electronic-health-record-ehr/',
    hl7_version: '2.8',
    message_types: JSON.stringify(['ADT^A01', 'ADT^A03', 'ADT^A08']),
    active: true,
  },
];

// Spec documents — DBHDS only
const specDocuments = [
  { agency_code: 'DBHDS', title: 'DBHDS EDW Modernization CSB EHR Interface Design', version: '1.8', doc_type: 'specification' },
];

export async function POST() {
  try {
    const results = {
      agencies: 0,
      specDocuments: 0,
      patients: 0,
      visits: 0,
      zaaSegments: 0,
      diagnoses: 0,
      insurances: 0,
      errors: [] as string[],
    };

    // ========== SEED STATE AGENCIES ==========
    for (const agency of stateAgencies) {
      try {
        const existing = await query('SELECT id FROM state_agencies WHERE code = $1', [agency.code]);

        if (existing.length > 0) {
          // Update existing
          await execute(`
            UPDATE state_agencies SET
              name = $1, full_name = $2, state_code = $3, agency_type = $4,
              website_url = $5, spec_url = $6, hl7_version = $7, message_types = $8, active = $9, updated_at = NOW()
            WHERE code = $10
          `, [
            agency.name, agency.full_name, agency.state_code, agency.agency_type,
            agency.website_url, agency.spec_url, agency.hl7_version, agency.message_types, agency.active,
            agency.code
          ]);
        } else {
          // Insert new
          await execute(`
            INSERT INTO state_agencies (
              code, name, full_name, state_code, agency_type,
              website_url, spec_url, hl7_version, message_types, active
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          `, [
            agency.code, agency.name, agency.full_name, agency.state_code, agency.agency_type,
            agency.website_url, agency.spec_url, agency.hl7_version, agency.message_types, agency.active
          ]);
          results.agencies++;
        }
      } catch (err) {
        results.errors.push(`Agency ${agency.code}: ${err}`);
      }
    }

    // ========== SEED SPEC DOCUMENTS ==========
    for (const doc of specDocuments) {
      try {
        const agencyResult = await query('SELECT id FROM state_agencies WHERE code = $1', [doc.agency_code]);
        const agencyId = agencyResult[0]?.id;

        if (agencyId) {
          const existingDoc = await query(
            'SELECT id FROM spec_documents WHERE agency_id = $1 AND title = $2 AND version = $3',
            [agencyId, doc.title, doc.version]
          );

          if (existingDoc.length === 0) {
            await execute(`
              INSERT INTO spec_documents (agency_id, document_type, title, version, status)
              VALUES ($1, $2, $3, $4, 'active')
            `, [agencyId, doc.doc_type, doc.title, doc.version]);
            results.specDocuments++;
          }
        }
      } catch (err) {
        results.errors.push(`Doc ${doc.title}: ${err}`);
      }
    }

    // ========== SEED EHR API KEYS ==========
    try {
      const existingKey = await query(
        'SELECT id FROM ehr_api_keys WHERE agency_code = $1',
        ['23A']
      );
      if (existingKey.length === 0) {
        await execute(
          `INSERT INTO ehr_api_keys (api_key, agency_code, csb_name, ehr_system)
           VALUES ($1, $2, $3, $4)`,
          ['pryzma-fairfax-demo-key-2025', '23A', 'Fairfax-Falls Church CSB', 'NextGen']
        );
      } else {
        // Update existing key to match test script
        await execute(
          `UPDATE ehr_api_keys SET api_key = $1, csb_name = $2, ehr_system = $3, enabled = TRUE WHERE agency_code = $4`,
          ['pryzma-fairfax-demo-key-2025', 'Fairfax-Falls Church CSB', 'NextGen', '23A']
        );
      }
    } catch (err) {
      results.errors.push(`EHR API Key: ${err}`);
    }

    // ========== SEED TEST PATIENTS ==========
    for (const patient of samplePatients) {
      try {
        // Check if patient already exists
        const existing = await query(
          'SELECT id FROM patients WHERE consumer_id = $1',
          [patient.consumer_id]
        );

        let patientId: number;

        if (existing.length > 0) {
          patientId = existing[0].id;
        } else {
          // Insert patient
          const patientResult = await execute(
            `INSERT INTO patients (
              consumer_id, first_name, last_name, middle_name,
              date_of_birth, gender_code, race_code, hispanic_origin_code,
              military_status, ssn, street_address, city, state,
              zip_code, county_fips, phone
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
            RETURNING id`,
            [
              patient.consumer_id, patient.first_name, patient.last_name, patient.middle_name,
              patient.date_of_birth, patient.gender_code, patient.race_code, patient.hispanic_origin_code,
              patient.military_status, patient.ssn, patient.street_address, patient.city, patient.state,
              patient.zip_code, patient.county_fips, patient.phone,
            ]
          );
          patientId = patientResult.rows[0].id;
          results.patients++;
        }

        // Insert visit with all fields including discharge for A03
        const visitResult = await execute(
          `INSERT INTO patient_visits (
            patient_id, visit_number, patient_class, referral_source_code,
            admission_date, discharge_date, discharge_status, message_type
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING id`,
          [
            patientId, patient.visit.visit_number, patient.visit.patient_class,
            patient.visit.referral_source_code, patient.visit.admission_date,
            patient.visit.discharge_date || null, patient.visit.discharge_status || null,
            patient.visit.message_type,
          ]
        );
        const visitId = visitResult.rows[0].id;
        results.visits++;

        // Insert ZAA segment
        await execute(
          `INSERT INTO zaa_segments (
            patient_id, visit_id, type_of_residence, school_attendance,
            education_level, employment_status, prior_episodes,
            drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
            drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
            drug_type_tertiary, method_tertiary, frequency_tertiary, age_first_use_tertiary,
            pregnant_status, gender_identity, smi_sed_status, system_transaction_type
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)`,
          [
            patientId, visitId,
            patient.zaa.type_of_residence, patient.zaa.school_attendance,
            patient.zaa.education_level, patient.zaa.employment_status, patient.zaa.prior_episodes,
            patient.zaa.drug_type_primary, patient.zaa.method_primary, patient.zaa.frequency_primary, patient.zaa.age_first_use_primary,
            (patient.zaa as Record<string, string | undefined>).drug_type_secondary || null, (patient.zaa as Record<string, string | undefined>).method_secondary || null, (patient.zaa as Record<string, string | undefined>).frequency_secondary || null, (patient.zaa as Record<string, string | undefined>).age_first_use_secondary || null,
            (patient.zaa as Record<string, string | undefined>).drug_type_tertiary || null, (patient.zaa as Record<string, string | undefined>).method_tertiary || null, (patient.zaa as Record<string, string | undefined>).frequency_tertiary || null, (patient.zaa as Record<string, string | undefined>).age_first_use_tertiary || null,
            patient.zaa.pregnant_status, patient.zaa.gender_identity, patient.zaa.smi_sed_status, patient.zaa.system_transaction_type,
          ]
        );
        results.zaaSegments++;

        // Insert diagnoses
        for (let i = 0; i < patient.diagnoses.length; i++) {
          const dx = patient.diagnoses[i];
          await execute(
            `INSERT INTO diagnoses (
              patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_type
            ) VALUES ($1, $2, $3, $4, $5, $6)`,
            [patientId, visitId, i + 1, dx.code, dx.description, dx.type]
          );
          results.diagnoses++;
        }

        // Insert insurances
        for (let i = 0; i < patient.insurances.length; i++) {
          const ins = patient.insurances[i];
          await execute(
            `INSERT INTO insurances (
              patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number
            ) VALUES ($1, $2, $3, $4, $5, $6)`,
            [patientId, i + 1, ins.plan_id, ins.company_id, ins.insurance_type, (ins as { medicaid_number?: string }).medicaid_number || null]
          );
          results.insurances++;
        }

      } catch (err) {
        results.errors.push(`Patient ${patient.consumer_id}: ${err}`);
      }
    }

    // ========== SEED SAMPLE STATE NAK REJECTIONS ==========
    // These are examples of state NAK (Negative Acknowledgment) errors from DBHDS
    // First, create a batch to hold the NAK rejections (required foreign key)
    let nakBatchId: number | null = null;
    try {
      const existingNakBatch = await query(
        "SELECT id FROM batches WHERE batch_id = 'NAK-SAMPLE-BATCH'",
        []
      );
      if (existingNakBatch.length > 0) {
        nakBatchId = existingNakBatch[0].id;
      } else {
        const nakBatchResult = await execute(
          `INSERT INTO batches (batch_id, status, total_records, valid_records, rejected_records)
           VALUES ('NAK-SAMPLE-BATCH', 'error', 8, 0, 8) RETURNING id`,
          []
        );
        nakBatchId = nakBatchResult.rows[0].id;
      }
    } catch (err) {
      results.errors.push(`NAK batch creation: ${err}`);
    }

    // Sample NAK rejections - link to seeded patients where applicable
    const sampleNakRejections = [
      {
        consumer_id: 'CSB-2026-001', // Link to John Smith (A01)
        error_code: 'DBHDS_101',
        error_category: 'demographics',
        error_segment: 'PID',
        error_field: 'PID-2',
        error_description: 'Consumer ID is missing or empty. PID-2 is required for all ADT messages.',
        current_value: '',
        priority: 1,
        suggested_fix: 'Enter the patient Consumer ID in NextGen EHR under Patient Demographics > Patient ID',
      },
      {
        consumer_id: 'CSB-2026-003', // Link to Robert Johnson (A03)
        error_code: 'DBHDS_203',
        error_category: 'visit',
        error_segment: 'PV1',
        error_field: 'PV1-45',
        error_description: 'Discharge date is required for A03 (Discharge) messages but was not provided.',
        current_value: null,
        priority: 1,
        suggested_fix: 'Enter the discharge date in NextGen EHR under Visit/Encounter > Discharge Date',
      },
      {
        consumer_id: 'CSB-2026-002', // Link to Maria Garcia (A01)
        error_code: 'DBHDS_304',
        error_category: 'behavioral_health',
        error_segment: 'ZAA',
        error_field: 'ZAA-6',
        error_description: 'Primary drug type code "99A" is invalid. Must use valid DBHDS drug type code.',
        current_value: '99A',
        priority: 1,
        suggested_fix: 'Select a valid drug type code (01A-20A, 96A, 97A) in NextGen BH Assessment',
      },
      {
        consumer_id: 'CSB-2026-004', // Link to Sarah Williams (A08)
        error_code: 'DBHDS_401',
        error_category: 'diagnosis',
        error_segment: 'DG1',
        error_field: 'DG1-3',
        error_description: 'At least one ICD-10 diagnosis code is required for A01/A03 messages.',
        current_value: null,
        priority: 1,
        suggested_fix: 'Add at least one ICD-10 diagnosis code in NextGen Diagnoses section',
      },
      {
        consumer_id: 'CSB-2026-005', // Link to Michael Brown (A08)
        error_code: 'DBHDS_403',
        error_category: 'diagnosis',
        error_segment: 'DG1',
        error_field: 'DG1-6',
        error_description: 'Diagnosis Type (DG1-6) is now required per V2.1 specification. Must be A, F, W, or D.',
        current_value: null,
        priority: 1,
        suggested_fix: 'Set Diagnosis Type to A (Admitting), F (Final), W (Working), or D (Discharge)',
      },
      {
        consumer_id: 'CSB-2026-006', // Link to Lisa Davis (A03)
        error_code: 'DBHDS_205',
        error_category: 'visit',
        error_segment: 'PV1',
        error_field: 'PV1-45',
        error_description: 'Discharge date (2026-01-15) cannot be before admission date (2026-01-20).',
        current_value: '2026-01-15',
        priority: 1,
        suggested_fix: 'Correct the discharge date - it must be on or after the admission date',
      },
      {
        consumer_id: 'CSB-2026-007', // Link to David Wilson (A05)
        error_code: 'DBHDS_310',
        error_category: 'behavioral_health',
        error_segment: 'ZAA',
        error_field: 'ZAA-27',
        error_description: 'Pregnancy status must be N/A (96A) for male patients. Current value: 01A (Pregnant).',
        current_value: '01A',
        priority: 1,
        suggested_fix: 'Set Pregnancy Status to 96A (Not Applicable) for male patients',
      },
      {
        consumer_id: 'CSB-2026-009', // Link to Kevin Thompson (A08)
        error_code: 'DBHDS_602',
        error_category: 'behavioral_health',
        error_segment: 'ZAA',
        error_field: 'ZAA-24',
        error_description: 'Sexual Orientation (ZAA-24) is now required per V2.1 specification for A01/A03 messages.',
        current_value: null,
        priority: 1,
        suggested_fix: 'Complete the Sexual Orientation field in NextGen BH Assessment (V2.1 requirement)',
      },
    ];

    let nakRejections = 0;
    if (nakBatchId) {
      for (const nak of sampleNakRejections) {
        try {
          // Look up the patient to link the NAK rejection
          const patientResult = await query(
            'SELECT id FROM patients WHERE consumer_id = $1',
            [nak.consumer_id]
          );
          const patientId = patientResult.length > 0 ? patientResult[0].id : null;

          // Get the latest visit for this patient
          let visitId = null;
          if (patientId) {
            const visitResult = await query(
              'SELECT id FROM patient_visits WHERE patient_id = $1 ORDER BY id DESC LIMIT 1',
              [patientId]
            );
            visitId = visitResult.length > 0 ? visitResult[0].id : null;
          }

          // Check if this NAK rejection already exists (by error_code + patient_id)
          const existingNak = await query(
            'SELECT id FROM rejection_queue WHERE error_code = $1 AND patient_id = $2 AND error_source = $3',
            [nak.error_code, patientId, 'state_nak']
          );

          if (existingNak.length === 0) {
            await execute(`
              INSERT INTO rejection_queue (
                batch_id, patient_id, visit_id, error_source, error_category,
                error_code, error_field, error_segment, error_description,
                current_value, suggested_fix, status, priority
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            `, [
              nakBatchId,
              patientId,
              visitId,
              'state_nak',
              nak.error_category,
              nak.error_code,
              nak.error_field,
              nak.error_segment,
              nak.error_description,
              nak.current_value,
              nak.suggested_fix,
              'pending',
              nak.priority,
            ]);
            nakRejections++;
          }
        } catch (err) {
          results.errors.push(`NAK Rejection ${nak.consumer_id}: ${err}`);
        }
      }
    }

    // ========== SEED EHR API KEYS ==========
    let ehrApiKeys = 0;
    try {
      const existingKey = await query(
        "SELECT id FROM ehr_api_keys WHERE agency_code = '23A'",
        []
      );
      if (existingKey.length === 0) {
        await execute(
          `INSERT INTO ehr_api_keys (api_key, agency_code, csb_name, ehr_system, enabled)
           VALUES ($1, $2, $3, $4, TRUE)`,
          ['pryzma-fairfax-demo-key-2025', '23A', 'Fairfax-Falls Church CSB', 'NextGen']
        );
        ehrApiKeys++;
      } else {
        // Update existing key to match test script
        await execute(
          `UPDATE ehr_api_keys SET api_key = $1, enabled = TRUE WHERE agency_code = $2`,
          ['pryzma-fairfax-demo-key-2025', '23A']
        );
      }
    } catch (err) {
      results.errors.push(`EHR API Key: ${err}`);
    }

    // ========== SEED CUSTOMERS ==========
    let customersSeeded = 0;
    try {
      const dbhdsAgency = await query("SELECT id FROM state_agencies WHERE code = 'DBHDS'", []);

      const customerData = [
        {
          code: 'fairfax_csb',
          name: 'Fairfax-Falls Church CSB',
          short_name: 'Fairfax',
          agency_id: dbhdsAgency[0]?.id,
          state_code: 'VA',
          ehr_system: 'NextGen',
          submission_format: 'hl7_v28',
          agency_reporting_code: '23A',
          timezone: 'America/New_York',
          agency_name: 'DBHDS',
          config_json: {
            receivingApp: 'CSBDX',
            batchReceivingApp: 'DBHDSDX',
            brand_color: '#173b52',
            dbhdsApiMode: 'test',
            submitEndpoint: 'https://biapit.dbhds.virginia.gov/adt-hl7-file-upload/adt-hl7-submit',
            authEndpoint: 'https://biapit.dbhds.virginia.gov/auth',
            // WaMS VIDES submission config
            wamsCsbCode: '023',  // 3-digit WaMS CSB code for Fairfax-Falls Church CSB
            sftp: {
              inboundFolder: '/inbound/',
              outboundFolder: '/outbound/',
              archiveFolder: '/archive/',
            },
          },
        },
      ];

      // Also seed brand_color for Assets Inc. (AK) if it exists
      try {
        await execute(
          `UPDATE customers SET config_json = config_json || '{"brand_color": "#7a00df"}'::jsonb WHERE code = 'assets_ak' AND (config_json->>'brand_color' IS NULL)`,
          []
        );
      } catch {
        // assets_ak may not exist yet — not an error
      }

      for (const cust of customerData) {
        if (!cust.agency_id) {
          results.errors.push(`Customer ${cust.code}: agency not found`);
          continue;
        }
        try {
          const existing = await query('SELECT id FROM customers WHERE code = $1', [cust.code]);
          if (existing.length === 0) {
            await execute(
              `INSERT INTO customers (code, name, short_name, agency_id, state_code, ehr_system, submission_format, agency_reporting_code, timezone, config_json, active)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE)`,
              [cust.code, cust.name, cust.short_name, cust.agency_id, cust.state_code, cust.ehr_system, cust.submission_format, cust.agency_reporting_code, cust.timezone, JSON.stringify(cust.config_json || {})]
            );
          } else {
            await execute(
              `UPDATE customers SET name=$1, short_name=$2, agency_id=$3, state_code=$4, ehr_system=$5, submission_format=$6, agency_reporting_code=$7, timezone=$8, config_json=$9, active=TRUE, updated_at=NOW() WHERE code=$10`,
              [cust.name, cust.short_name, cust.agency_id, cust.state_code, cust.ehr_system, cust.submission_format, cust.agency_reporting_code, cust.timezone, JSON.stringify(cust.config_json || {}), cust.code]
            );
          }
          customersSeeded++;
        } catch (err) {
          results.errors.push(`Customer ${cust.code}: ${err}`);
        }
      }
    } catch (err) {
      results.errors.push(`Customers setup: ${err}`);
    }

    // ========== SEED DBHDS CODE TABLES ==========
    let codeTablesSeeded = 0;
    let codeValuesSeeded = 0;
    try {
      const dbhdsResult = await query("SELECT id FROM state_agencies WHERE code = 'DBHDS'", []);
      const dbhdsAgencyId = dbhdsResult[0]?.id;

      if (dbhdsAgencyId) {
        // All DBHDS code tables with their values
        const codeTables: Array<{ name: string; segment: string; field: string; description: string; values: Array<{ code: string; description: string }> }> = [
          // ── PID segment ──────────────────────────────────────────────────────────────
          { name: 'gender', segment: 'PID', field: '8', description: 'Administrative Sex (lkpGender)', values: [
            { code: '01A', description: 'Male' }, { code: '02A', description: 'Female' },
            { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not collected' },
          ]},
          { name: 'race', segment: 'PID', field: '10', description: 'Race (lkpRace)', values: [
            { code: '01A', description: 'Alaskan Native' }, { code: '02A', description: 'American Indian' },
            { code: '13A', description: 'Asian' }, { code: '23A', description: 'Native Hawaiian or Other Pacific Islander' },
            { code: '04A', description: 'Black or African American' }, { code: '05B', description: 'White' },
            { code: '20A', description: 'Other' }, { code: '21A', description: 'Other Multi-Race' },
            { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'hispanic_origin', segment: 'PID', field: '22', description: 'Hispanic Origin (lkpHispanic)', values: [
            { code: '01A', description: 'Mexican' }, { code: '02A', description: 'Puerto Rican' },
            { code: '03A', description: 'Cuban' }, { code: '04A', description: 'Other Hispanic' },
            { code: '05A', description: 'Not of Hispanic Origin' },
            { code: '06A', description: 'Hispanic - Not specified' },
            { code: '96A', description: 'Not applicable' }, { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not collected' },
          ]},
          { name: 'military_status', segment: 'PID', field: '27', description: 'Military Status (lkpMilitaryStatus)', values: [
            { code: '01A', description: 'Armed Forces or National Guard Retired' },
            { code: '01B', description: 'Armed Forces or National Guard Discharged' },
            { code: '02A', description: 'Armed Forces on Active Duty' },
            { code: '02B', description: 'Armed Forces Reserve' },
            { code: '02C', description: 'National Guard' },
            { code: '02D', description: 'Armed Forces or National Guard Dependent Family Member' },
            { code: '96A', description: 'Not Applicable' }, { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not collected' },
          ]},
          { name: 'fips', segment: 'PID', field: '11.9', description: 'Virginia County/City FIPS Codes (lkpFIPS)', values: [
            // Counties
            { code: '001', description: 'Accomack County' }, { code: '003', description: 'Albemarle County' },
            { code: '005', description: 'Alleghany County' }, { code: '007', description: 'Amelia County' },
            { code: '009', description: 'Amherst County' }, { code: '011', description: 'Appomattox County' },
            { code: '013', description: 'Arlington County' }, { code: '015', description: 'Augusta County' },
            { code: '017', description: 'Bath County' }, { code: '019', description: 'Bedford County' },
            { code: '021', description: 'Bland County' }, { code: '023', description: 'Botetourt County' },
            { code: '025', description: 'Brunswick County' }, { code: '027', description: 'Buchanan County' },
            { code: '029', description: 'Buckingham County' }, { code: '031', description: 'Campbell County' },
            { code: '033', description: 'Caroline County' }, { code: '035', description: 'Carroll County' },
            { code: '036', description: 'Charles City County' }, { code: '037', description: 'Charlotte County' },
            { code: '041', description: 'Chesterfield County' }, { code: '043', description: 'Clarke County' },
            { code: '045', description: 'Craig County' }, { code: '047', description: 'Culpeper County' },
            { code: '049', description: 'Cumberland County' }, { code: '051', description: 'Dickenson County' },
            { code: '053', description: 'Dinwiddie County' }, { code: '057', description: 'Essex County' },
            { code: '059', description: 'Fairfax County' }, { code: '061', description: 'Fauquier County' },
            { code: '063', description: 'Floyd County' }, { code: '065', description: 'Fluvanna County' },
            { code: '067', description: 'Franklin County' }, { code: '069', description: 'Frederick County' },
            { code: '071', description: 'Giles County' }, { code: '073', description: 'Gloucester County' },
            { code: '075', description: 'Goochland County' }, { code: '077', description: 'Grayson County' },
            { code: '079', description: 'Greene County' }, { code: '081', description: 'Greensville County' },
            { code: '083', description: 'Halifax County' }, { code: '085', description: 'Hanover County' },
            { code: '087', description: 'Henrico County' }, { code: '089', description: 'Henry County' },
            { code: '091', description: 'Highland County' }, { code: '093', description: 'Isle of Wight County' },
            { code: '095', description: 'James City County' }, { code: '097', description: 'King and Queen County' },
            { code: '099', description: 'King George County' }, { code: '101', description: 'King William County' },
            { code: '103', description: 'Lancaster County' }, { code: '105', description: 'Lee County' },
            { code: '107', description: 'Loudoun County' }, { code: '109', description: 'Louisa County' },
            { code: '111', description: 'Lunenburg County' }, { code: '113', description: 'Madison County' },
            { code: '115', description: 'Mathews County' }, { code: '117', description: 'Mecklenburg County' },
            { code: '119', description: 'Middlesex County' }, { code: '121', description: 'Montgomery County' },
            { code: '125', description: 'Nelson County' }, { code: '127', description: 'New Kent County' },
            { code: '131', description: 'Northampton County' }, { code: '133', description: 'Northumberland County' },
            { code: '135', description: 'Nottoway County' }, { code: '137', description: 'Orange County' },
            { code: '139', description: 'Page County' }, { code: '141', description: 'Patrick County' },
            { code: '143', description: 'Pittsylvania County' }, { code: '145', description: 'Powhatan County' },
            { code: '147', description: 'Prince Edward County' }, { code: '149', description: 'Prince George County' },
            { code: '153', description: 'Prince William County' }, { code: '155', description: 'Pulaski County' },
            { code: '157', description: 'Rappahannock County' }, { code: '159', description: 'Richmond County' },
            { code: '161', description: 'Roanoke County' }, { code: '163', description: 'Rockbridge County' },
            { code: '165', description: 'Rockingham County' }, { code: '167', description: 'Russell County' },
            { code: '169', description: 'Scott County' }, { code: '171', description: 'Shenandoah County' },
            { code: '173', description: 'Smyth County' }, { code: '175', description: 'Southampton County' },
            { code: '177', description: 'Spotsylvania County' }, { code: '179', description: 'Stafford County' },
            { code: '181', description: 'Surry County' }, { code: '183', description: 'Sussex County' },
            { code: '185', description: 'Tazewell County' }, { code: '187', description: 'Warren County' },
            { code: '191', description: 'Washington County' }, { code: '193', description: 'Westmoreland County' },
            { code: '195', description: 'Wise County' }, { code: '197', description: 'Wythe County' },
            { code: '199', description: 'York County' },
            // Independent Cities
            { code: '510', description: 'Alexandria City' }, { code: '515', description: 'Bedford City' },
            { code: '520', description: 'Bristol City' }, { code: '530', description: 'Buena Vista City' },
            { code: '540', description: 'Charlottesville City' }, { code: '550', description: 'Chesapeake City' },
            { code: '560', description: 'Clifton Forge City' }, { code: '570', description: 'Colonial Heights City' },
            { code: '580', description: 'Covington City' }, { code: '590', description: 'Danville City' },
            { code: '595', description: 'Emporia City' }, { code: '600', description: 'Fairfax City' },
            { code: '610', description: 'Falls Church City' }, { code: '620', description: 'Franklin City' },
            { code: '630', description: 'Fredericksburg City' }, { code: '640', description: 'Galax City' },
            { code: '650', description: 'Hampton City' }, { code: '660', description: 'Harrisonburg City' },
            { code: '670', description: 'Hopewell City' }, { code: '678', description: 'Lexington City' },
            { code: '680', description: 'Lynchburg City' }, { code: '683', description: 'Manassas City' },
            { code: '685', description: 'Manassas Park City' }, { code: '690', description: 'Martinsville City' },
            { code: '700', description: 'Newport News City' }, { code: '710', description: 'Norfolk City' },
            { code: '720', description: 'Norton City' }, { code: '730', description: 'Petersburg City' },
            { code: '735', description: 'Poquoson City' }, { code: '740', description: 'Portsmouth City' },
            { code: '750', description: 'Radford City' }, { code: '760', description: 'Richmond City' },
            { code: '770', description: 'Roanoke City' }, { code: '775', description: 'Salem City' },
            { code: '780', description: 'South Boston City' }, { code: '790', description: 'Staunton City' },
            { code: '800', description: 'Suffolk City' }, { code: '810', description: 'Virginia Beach City' },
            { code: '820', description: 'Waynesboro City' }, { code: '830', description: 'Williamsburg City' },
            { code: '840', description: 'Winchester City' },
            // Special
            { code: '997', description: 'Out of State' }, { code: '998', description: 'Homeless' },
          ]},
          // ── PV1 segment ──────────────────────────────────────────────────────────────
          { name: 'patient_class', segment: 'PV1', field: '2', description: 'Patient Class', values: [
            { code: 'E', description: 'Emergency' }, { code: 'O', description: 'Outpatient' },
            { code: 'I', description: 'Inpatient' }, { code: 'P', description: 'Pre-Admit' },
            { code: 'N', description: 'Not applicable' },
          ]},
          { name: 'referral_source', segment: 'PV1', field: '16', description: 'Referral Source (lkpReferral)', values: [
            { code: '01A', description: 'Self' }, { code: '01B', description: 'Family or Friend' },
            { code: '02A', description: 'Alcohol or another SA Provider' },
            { code: '02B', description: 'Residential Substance Abuse Treatment Facility' },
            { code: '03A', description: 'Private Hospital' }, { code: '03B', description: 'Private Physician' },
            { code: '03C', description: 'Private MH Outpatient Pract.' },
            { code: '03D', description: 'State Hospital (MH Facility)' },
            { code: '03E', description: 'State Training Center (ICF/IID certified)' },
            { code: '03F', description: 'Developmental Disabilities (DD) Provider (Waiver)' },
            { code: '03G', description: 'Part C Provider' },
            { code: '03H', description: 'Nursing Facility (certified)' },
            { code: '03I', description: 'Emergency Department' },
            { code: '03J', description: 'Other Virginia CSB' },
            { code: '03K', description: 'Internal Referral' },
            { code: '04A', description: 'School Sys/Educational Auth.' },
            { code: '05A', description: 'Employer/Employee Assistance Prog.' },
            { code: '06A', description: 'Department of Social Services' },
            { code: '06B', description: 'Other Community Referral' },
            { code: '06C', description: 'Access/Crisis Line' },
            { code: '06D', description: 'Homeless Shelter' },
            { code: '06E', description: 'Military' },
            { code: '07A', description: 'Court' }, { code: '07B', description: 'ASAP/DUI' },
            { code: '07C', description: 'Police/Sheriff' },
            { code: '07D', description: 'Local Correctional Facility' },
            { code: '07E', description: 'State Correctional Facility' },
            { code: '07F', description: 'Local Community Probation and Pre-Trial Services' },
            { code: '07G', description: 'State Probation and Parole' },
            { code: '07H', description: 'Federal Probation' },
            { code: '07I', description: 'Department of Juvenile Justice (DJJ)' },
            { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'discharge_status', segment: 'PV1', field: '36', description: 'Discharge Status (lkpDischargeStatus)', values: [
            { code: '01A', description: 'Discharged - Treatment Completed' },
            { code: '02A', description: 'Discharged - Treatment not Completed: Consumer terminated against advice of staff' },
            { code: '03A', description: 'Discharged - Treatment not Completed: Consumer terminated due to non-compliance' },
            { code: '03B', description: 'Discharged - Treatment Not Completed: Administratively discontinued, CSB lost contact' },
            { code: '05A', description: 'Incarcerated' },
            { code: '06A', description: 'Discharged - Treatment not Completed: Consumer died' },
            { code: '07A', description: 'Discharge - Other' },
            { code: '96A', description: 'Not applicable' }, { code: '97A', description: 'Unknown' },
            { code: '98A', description: 'Not Collected' }, { code: '99A', description: 'Admission Discharge entered in error' },
          ]},
          // ── DG1 segment ──────────────────────────────────────────────────────────────
          { name: 'diagnosis_type', segment: 'DG1', field: '6', description: 'Diagnosis Type', values: [
            { code: 'A', description: 'Admitting/Working diagnosis' }, { code: 'F', description: 'Final diagnosis' },
            { code: 'W', description: 'Working diagnosis' }, { code: 'D', description: 'Discharge diagnosis' },
          ]},
          // ── PR1 segment ──────────────────────────────────────────────────────────────
          { name: 'service_modality', segment: 'PR1', field: '6.1', description: 'Service Modality (lkpServiceMod)', values: [
            { code: '01A', description: 'Face to Face' },
            { code: '02A', description: 'Non Face to Face' },
            { code: '03A', description: 'Face-to-Face Service Virtual' },
            { code: '04A', description: 'Audio Only Service' },
            { code: '96A', description: 'Not Applicable' },
            { code: 'F2', description: 'Face to Face' },
            { code: 'NF', description: 'Non-Face to Face' },
            { code: 'GT', description: 'Telehealth' },
          ]},
          { name: 'service_location', segment: 'PR1', field: '23.1', description: 'Service Location (lkpServiceLocation)', values: [
            { code: '01A', description: 'Consumer Residence' },
            { code: '02A', description: 'CSB Program Site' },
            { code: '03A', description: 'Court' },
            { code: '04A', description: 'Local or Regional Jail' },
            { code: '05A', description: 'Local or Regional Juvenile Detention Center' },
            { code: '06A', description: 'Law Enforcement Facility' },
            { code: '07A', description: 'Non-State Medical Hospital' },
            { code: '08A', description: 'Non-State Psychiatric Hospital or Psychiatric Unit in a Non-State Medical Hospital' },
            { code: '09A', description: 'State Hospital or Training Center' },
            { code: '10A', description: 'Educational Facility' },
            { code: '11A', description: 'Assisted Living Facility' },
            { code: '12A', description: 'Nursing Home' },
            { code: '13A', description: 'Shelter' },
            { code: '14A', description: 'Other Community Setting' },
            { code: '15A', description: 'CSB or CSB-Contracted Residential Facility' },
            { code: '16A', description: 'Congregate Residential Facilities' },
            { code: '17A', description: 'Peer Run Centers' },
          ]},
          // ── IN1 segment ──────────────────────────────────────────────────────────────
          { name: 'insurance_type', segment: 'IN1', field: '15', description: 'Insurance Plan Type (lkpInsuranceType)', values: [
            { code: '01A', description: 'Private Insurance' },
            { code: '02A', description: 'Blue Cross/Blue Shield (BCBS)' },
            { code: '03A', description: 'Medicare' },
            { code: '04A', description: 'Medicaid' }, { code: '04B', description: 'FAMIS' },
            { code: '04C', description: 'Medicaid Managed Care' }, { code: '04E', description: 'Has Medicaid Number' },
            { code: '06A', description: 'Health Maintenance Organization (HMO)' },
            { code: '20A', description: 'Tricare' }, { code: '20B', description: 'Medicaid + Supplemental' },
            { code: '20C', description: 'Veterans Administration' }, { code: '20D', description: 'Private Pay' },
            { code: '20E', description: 'Uninsured' }, { code: '20F', description: 'Other' },
            { code: '21A', description: 'None' },
            { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' }, { code: '99A', description: 'Entered in error' },
          ]},
          // ── MSH segment ──────────────────────────────────────────────────────────────
          { name: 'message_type', segment: 'MSH', field: '9', description: 'Message Type', values: [
            { code: 'A01', description: 'Admit/Visit Notification' }, { code: 'A03', description: 'Discharge/End Visit' },
            { code: 'A05', description: 'Pre-Admit' }, { code: 'A08', description: 'Update Patient Information' },
          ]},
          // ── ZAA segment ──────────────────────────────────────────────────────────────
          { name: 'type_of_residence', segment: 'ZAA', field: '1', description: 'Type of Residence (lkpTypeOfResidence)', values: [
            { code: '01A', description: 'Shelter/homeless shelter' }, { code: '01B', description: 'Homeless' },
            { code: '02A', description: 'Boarding Home' }, { code: '02B', description: 'Foster Home/Family sponsor' },
            { code: '02C', description: 'Licensed Home for Adults (CSB or non-CSB)' },
            { code: '02D', description: 'Community Residential' },
            { code: '02E', description: 'Residential Treatment/Alcohol and Drug Rehabilitation' },
            { code: '02F', description: 'Nursing Home/Physical Rehabilitation' },
            { code: '02G', description: 'Inpatient Care' },
            { code: '02H', description: 'Local Jail or Correctional Facility' },
            { code: '02I', description: 'State Correctional Facility' },
            { code: '02J', description: 'Other Institutional Setting' },
            { code: '03A', description: 'Private Residence/Household' },
            { code: '42A', description: 'Crisis Resolution/Stabilization Unit' },
            { code: '42B', description: 'Crisis/Respite Bed (MH only)' },
            { code: '42C', description: 'Emergency Shelter' },
            { code: '72A', description: 'Lives with Relatives (Heavily Dependent for Personal Care and Control)' },
            { code: '97A', description: 'Unknown' }, { code: '97B', description: 'Other residential status' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'school_attendance', segment: 'ZAA', field: '2', description: 'School Attendance (lkpSchoolAttendance)', values: [
            { code: '01A', description: 'Yes' }, { code: '02A', description: 'No' },
            { code: '96A', description: 'Not Applicable' }, { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not collected' },
          ]},
          { name: 'education', segment: 'ZAA', field: '3', description: 'Education Level (lkpEducation)', values: [
            { code: '00A', description: 'Never Attended School' }, { code: '00B', description: 'Nursery, Pre-school, Head Start' },
            { code: '00C', description: 'Kindergarten' },
            { code: '01A', description: 'Grade 1' }, { code: '02A', description: 'Grade 2' }, { code: '03A', description: 'Grade 3' },
            { code: '04A', description: 'Grade 4' }, { code: '05A', description: 'Grade 5' }, { code: '06A', description: 'Grade 6' },
            { code: '07A', description: 'Grade 7' }, { code: '08A', description: 'Grade 8' }, { code: '09A', description: 'Grade 9' },
            { code: '10A', description: 'Grade 10' }, { code: '11A', description: 'Grade 11' }, { code: '12A', description: 'Grade 12' },
            { code: '12C', description: 'Special Ed (No equivalent grade)' }, { code: '12D', description: 'Vocational Only' },
            { code: '13A', description: 'College Undergrad Freshman' }, { code: '14A', description: 'College Undergrad Sophomore' },
            { code: '15A', description: 'College Undergrad Junior' }, { code: '16A', description: 'College Undergrad Senior' },
            { code: '17A', description: 'Some Post-Graduate Study - Degree not completed' },
            { code: '18A', description: "Master's Degree" }, { code: '19A', description: 'Doctorate/Professional Degree' },
            { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'employment', segment: 'ZAA', field: '4', description: 'Employment Status (lkpEmployment)', values: [
            { code: '01A', description: 'Employed Full Time (35+ hr/wk)' }, { code: '02A', description: 'Employed Part Time (<35 hr/wk)' },
            { code: '03A', description: 'Unemployed: but seeking employment' }, { code: '03B', description: 'Employment Program' },
            { code: '04A', description: 'Homemaker' },
            { code: '04B', description: 'Not In Labor Force: Student/Job Training' },
            { code: '04C', description: 'Retired' }, { code: '04D', description: 'Disabled' },
            { code: '04E', description: 'Institutional or inmate' }, { code: '04F', description: 'Not seeking employment' },
            { code: '04G', description: 'Sheltered employment setting' },
            { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'prior_episodes', segment: 'ZAA', field: '5', description: 'Number of Prior Episodes (lkpPriorEpisodes)', values: [
            { code: '00A', description: '0 Previous Episodes' }, { code: '01A', description: '1 Previous Episode' },
            { code: '02A', description: '2 Previous Episodes' }, { code: '03A', description: '3 Previous Episodes' },
            { code: '04A', description: '4 Previous Episodes' }, { code: '05A', description: '5 or More Previous Episodes' },
            { code: '96A', description: 'Not Applicable' }, { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'drug_type', segment: 'ZAA', field: '6/10/14', description: 'Drug Type (lkpTypeOfDrug)', values: [
            { code: '01A', description: 'None' }, { code: '02A', description: 'Alcohol' }, { code: '03A', description: 'Cocaine/Crack' },
            { code: '04A', description: 'Marijuana/Hashish' }, { code: '05A', description: 'Heroin' },
            { code: '06A', description: 'Non-prescription Methadone' }, { code: '07A', description: 'Other Opiates/Synthetics' },
            { code: '08A', description: 'PCP' }, { code: '09A', description: 'Other Hallucinogens' },
            { code: '10A', description: 'Methamphetamines' }, { code: '11A', description: 'Other Amphetamines' },
            { code: '12A', description: 'Other Stimulants' }, { code: '13A', description: 'Benzodiazepine' },
            { code: '14A', description: 'Other Tranquilizers' }, { code: '15A', description: 'Barbiturates' },
            { code: '16A', description: 'Other Sedatives/Hypnotics' }, { code: '17A', description: 'Inhalants' },
            { code: '18A', description: 'Over the Counter' }, { code: '20A', description: 'Other' },
            { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'method_of_use', segment: 'ZAA', field: '7/11/15', description: 'Method of Use (lkpMethodOfUse)', values: [
            { code: '01A', description: 'Oral' }, { code: '02A', description: 'Smoking' }, { code: '03A', description: 'Inhalation' },
            { code: '04A', description: 'Injection (IV or IM)' }, { code: '20A', description: 'Other' },
            { code: '96A', description: 'Not Applicable' }, { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'frequency_of_use', segment: 'ZAA', field: '8/12/16', description: 'Frequency of Use (lkpFrequencyOfUse)', values: [
            { code: '01A', description: 'No use in the past month' }, { code: '02A', description: '1-3 times in the past month' },
            { code: '03A', description: '1-2 times per week' }, { code: '04A', description: '3-6 times per week' },
            { code: '05A', description: 'Daily' },
            { code: '96A', description: 'Not Applicable' }, { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'age_first_use', segment: 'ZAA', field: '9/13/17', description: 'Age at First Use (special codes only; value 00-98 otherwise)', values: [
            { code: '96A', description: 'Not Applicable' }, { code: '97A', description: 'Unknown (Asked but not answered)' },
            { code: '98A', description: 'Not Collected (not asked)' },
          ]},
          { name: 'social_connectedness', segment: 'ZAA', field: '19', description: 'Social Connectedness in the Past 30 Days (lkpSocialConnectedness)', values: [
            { code: '01A', description: 'No participation in the past month' },
            { code: '01B', description: 'Not Applicable' },
            { code: '02A', description: 'Participation one to three times in the past month' },
            { code: '03A', description: 'Participation one to two times per week' },
            { code: '04A', description: 'Participation three to six times per week' },
            { code: '05A', description: 'Participation daily' },
            { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'smi_sed', segment: 'ZAA', field: '20', description: 'SMI/SED At Risk (lkpSMISED)', values: [
            { code: '01A', description: 'Serious Mental Illness (SMI)' },
            { code: '02A', description: 'Serious Emotional Disturbance (SED)' },
            { code: '03A', description: 'At Risk of SED' },
            { code: '04A', description: 'None' },
            { code: '96A', description: 'Not Applicable' }, { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'transaction_type', segment: 'ZAA', field: '21', description: 'System Transaction Type', values: [
            { code: 'A', description: 'Add (new record)' }, { code: 'C', description: 'Change (update existing)' }, { code: 'D', description: 'Delete (void record)' },
          ]},
          { name: 'client_tran_type', segment: 'ZAA', field: '22', description: 'Client Transaction Type (lkpClientTranType)', values: [
            { code: 'MOT', description: 'Mental Health Mandatory Outpatient Treatment (MOT) Orders' },
            { code: 'DAP', description: 'Discharge Assistance Program (DAP)' },
            { code: 'MHI', description: 'Mental Health Child and Adolescent Services Initiative' },
            { code: 'JDC', description: 'Mental Health Services for Children and Adolescents in Juvenile Detention Centers' },
            { code: 'ACT', description: 'Program of Assertive Community Treatment (PACT)' },
            { code: 'ATH', description: 'Projects for Assistance in Transition from Homelessness (PATH)' },
            { code: 'WAV', description: 'Developmental Disability (DD) Home and Community-Based Waiver Services (HCBS) - Medicaid funded' },
            { code: 'ECM', description: 'Developmental Disability Enhanced Case Management Services (DD-ECM)' },
            { code: 'MAT', description: 'Substance Use Disorder Medication Assisted Treatment' },
            { code: 'RSS', description: 'Substance Use Disorder Recovery Support Services' },
            { code: 'LNK', description: 'Project LINK' },
            { code: 'PSH', description: 'Permanent Supportive Housing' },
            { code: 'SVA', description: 'Step-VA' },
            { code: '96A', description: 'Not Applicable' },
          ]},
          { name: 'discharge_client_tran_type', segment: 'ZAA', field: '23', description: 'Discharge Update Client Transaction Type (lkpDischargeClientTranType)', values: [
            { code: 'MOT', description: 'Mental Health Mandatory Outpatient Treatment (MOT) Orders' },
            { code: 'DAP', description: 'Discharge Assistance Program (DAP)' },
            { code: 'MHI', description: 'Mental Health Child and Adolescent Services Initiative' },
            { code: 'JDC', description: 'Mental Health Services for Children and Adolescents in Juvenile Detention Centers' },
            { code: 'ACT', description: 'Program of Assertive Community Treatment (PACT)' },
            { code: 'ATH', description: 'Projects for Assistance in Transition from Homelessness (PATH)' },
            { code: 'WAV', description: 'Developmental Disability (DD) Home and Community-Based Waiver Services (HCBS) - Medicaid funded' },
            { code: 'ECM', description: 'Developmental Disability Enhanced Case Management Services (DD-ECM)' },
            { code: 'MAT', description: 'Substance Use Disorder Medication Assisted Treatment' },
            { code: 'RSS', description: 'Substance Use Disorder Recovery Support Services' },
            { code: 'LNK', description: 'Project LINK' },
            { code: 'PSH', description: 'Permanent Supportive Housing' },
            { code: 'SVA', description: 'Step-VA' },
            { code: 'D', description: 'Discharge (SA Client)' },
            { code: 'E', description: 'Discharge (MH Client)' },
            { code: 'U', description: 'Data Update (MH Client)' },
            { code: 'L', description: 'Discharge (ID/DD Client)' },
            { code: 'S', description: 'Discharge (Crisis Client)' },
            { code: '96A', description: 'Not Applicable' },
          ]},
          { name: 'yes_no', segment: 'ZAA', field: '25/26/27', description: 'Yes/No Codes (lkpYESNO)', values: [
            { code: '01A', description: 'Yes' }, { code: '02A', description: 'No' },
            { code: '96A', description: 'Not Applicable' }, { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'gender_identity', segment: 'ZAA', field: '28', description: 'Gender Identity (lkpGenderIdentity)', values: [
            { code: '01A', description: 'Female' }, { code: '02A', description: 'Male' },
            { code: '03A', description: 'Female-to-Male (FTM)/Transgender Male/Trans Man' },
            { code: '04A', description: 'Male-to-Female (MTF)/Transgender Female/Trans Woman' },
            { code: '06A', description: 'Additional Gender Category/Other' },
            { code: '07A', description: 'Decline to answer' },
            { code: '08A', description: 'Gender non-conforming' },
            { code: '97A', description: 'Unknown (Asked but not answered)' }, { code: '98A', description: 'Not collected (not asked)' },
          ]},
          { name: 'referral_destination', segment: 'ZAA', field: '49/50', description: 'Referral Destination (lkpReferralDestination)', values: [
            { code: '01A', description: 'School System or Educational Authority' },
            { code: '02A', description: 'Part C Provider' },
            { code: '03A', description: 'Psychiatric Residential Treatment (PRTF)' },
            { code: '04A', description: 'Family Assessment and Planning Team/CSA Office' },
            { code: '05A', description: 'Other Behavioral Health Provider, including Health Dept.' },
            { code: '06A', description: 'School System or Educational Authority (adult)' },
            { code: '07A', description: 'Private MH/SUD Outpatient Practitioner' },
            { code: '08A', description: 'State Operated Hospital' },
            { code: '09A', description: 'Developmental Disabilities (DD) Services Care Provider' },
            { code: '10A', description: 'Intermediate Care Facilities for Intellectual Disabilities (ICF/IID)' },
            { code: '11A', description: 'Private Hospital' },
            { code: '12A', description: 'Other Virginia CSB/BHA' },
            { code: '13A', description: 'Department for Aging and Rehabilitative Services (DARS)' },
            { code: '14A', description: 'Department of Social Services' },
            { code: '15A', description: 'State Probation and Parole/Court System/Criminal Justice System' },
            { code: '16A', description: 'Specialty Provider/Clinician External not associated with the CSB' },
            { code: '17A', description: 'Residential Substance Abuse Treatment Facility' },
            { code: '18A', description: 'Nursing Facility' },
            { code: '19A', description: 'Federal Veterans Health Administration (VHA)' },
            { code: '20A', description: 'Virginia Department of Veteran Services (DVS)' },
            { code: '21A', description: 'Military Treatment Facility (MTF)' },
            { code: '22A', description: 'Public Health Department' },
            { code: '23A', description: 'Primary Care Physician' },
          ]},
          // V2.1 ZBB segment lookup tables
          { name: 'lkpECO', segment: 'ZBB', field: 'ZBB.8', description: 'Emergency Custody Order status', values: [
            { code: '01A', description: 'No ECO' }, { code: '02A', description: 'Magistrate Issued' },
            { code: '03A', description: 'Law Enforcement Initiated' },
            { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
          { name: 'lkpDisposition', segment: 'ZBB', field: 'ZBB.9', description: 'Preadmission screening disposition (multiselect ~)', values: [
            { code: '01A', description: 'Release' }, { code: '02A', description: 'Referral' },
          ]},
          { name: 'lkpSymptoms', segment: 'ZBB', field: 'ZBB.14', description: 'Symptoms checklist (multiselect ~)', values: [
            { code: '01A', description: 'High Anxiety/Stress' }, { code: '02A', description: 'Hopelessness' },
            { code: '03A', description: 'Suicidal Ideation' }, { code: '04A', description: 'Hallucinations' },
            { code: '05A', description: 'Delusions' }, { code: '06A', description: 'Disorientation' },
            { code: '07A', description: 'Aggressive Behavior' }, { code: '08A', description: 'Substance Intoxication' },
            { code: '97A', description: 'Unknown' }, { code: '98A', description: 'Not Collected' },
          ]},
        ];

        for (const table of codeTables) {
          try {
            // Upsert code table
            let tableId: number;
            const existingTable = await query(
              'SELECT id FROM agency_code_tables WHERE agency_id = $1 AND table_name = $2',
              [dbhdsAgencyId, table.name]
            );

            if (existingTable.length > 0) {
              tableId = existingTable[0].id;
            } else {
              const insertResult = await execute(
                `INSERT INTO agency_code_tables (agency_id, table_name, hl7_segment, hl7_field, description, version, status)
                 VALUES ($1, $2, $3, $4, $5, '1.8', 'active') RETURNING id`,
                [dbhdsAgencyId, table.name, table.segment, table.field, table.description]
              );
              tableId = insertResult.rows[0].id;
              codeTablesSeeded++;
            }

            // Upsert values
            for (let i = 0; i < table.values.length; i++) {
              const val = table.values[i];
              try {
                const existingVal = await query(
                  'SELECT id FROM agency_code_values WHERE code_table_id = $1 AND code = $2',
                  [tableId, val.code]
                );
                if (existingVal.length === 0) {
                  await execute(
                    `INSERT INTO agency_code_values (code_table_id, code, description, display_text, sort_order, active)
                     VALUES ($1, $2, $3, $4, $5, TRUE)`,
                    [tableId, val.code, val.description, val.description, i + 1]
                  );
                  codeValuesSeeded++;
                }
              } catch (valErr) {
                results.errors.push(`Code value ${table.name}/${val.code}: ${valErr}`);
              }
            }
          } catch (tableErr) {
            results.errors.push(`Code table ${table.name}: ${tableErr}`);
          }
        }
      } else {
        results.errors.push('DBHDS agency not found for code table seeding');
      }
    } catch (err) {
      results.errors.push(`Code tables setup: ${err}`);
    }

    // ========== SEED VALIDATION RULES ==========
    let validationRulesSeeded = 0;
    try {
      const dbhdsResult2 = await query("SELECT id FROM state_agencies WHERE code = 'DBHDS'", []);
      const dbhdsAgencyId2 = dbhdsResult2[0]?.id;

      if (dbhdsAgencyId2) {
        const validationRules: Array<{
          rule_code: string; rule_type: string; severity: string; field_name: string;
          segment: string; field_number: string; applies_to: string[];
          description: string; error_template: string;
          code_table_name?: string; validation_regex?: string;
          min_length?: number; max_length?: number; custom_validator_key?: string;
          condition_json?: string;
        }> = [
          // Required field rules
          { rule_code: 'REQ-PID-02', rule_type: 'required_field', severity: 'FATAL', field_name: 'consumer_id', segment: 'PID', field_number: '2',
            applies_to: ['A01','A03','A05','A08'], description: 'Consumer ID is required', error_template: 'Consumer ID (PID-2) is required for all messages' },
          { rule_code: 'REQ-PID-05-2', rule_type: 'required_field', severity: 'FATAL', field_name: 'first_name', segment: 'PID', field_number: '5.2',
            applies_to: ['A01','A03','A05','A08'], description: 'First name is required', error_template: 'First name (PID-5.2) is required' },
          { rule_code: 'REQ-PID-05-1', rule_type: 'required_field', severity: 'FATAL', field_name: 'last_name', segment: 'PID', field_number: '5.1',
            applies_to: ['A01','A03','A05','A08'], description: 'Last name is required', error_template: 'Last name (PID-5.1) is required' },
          { rule_code: 'REQ-PID-07', rule_type: 'required_field', severity: 'FATAL', field_name: 'dob', segment: 'PID', field_number: '7',
            applies_to: ['A01','A03'], description: 'Date of birth required for A01/A03', error_template: 'Date of birth (PID-7) required for admission/discharge' },
          { rule_code: 'REQ-PID-08', rule_type: 'required_field', severity: 'FATAL', field_name: 'gender', segment: 'PID', field_number: '8',
            applies_to: ['A01','A03'], description: 'Gender code required for A01/A03', error_template: 'Gender (PID-8) required for admission/discharge' },
          { rule_code: 'REQ-PV1-44', rule_type: 'required_field', severity: 'FATAL', field_name: 'admission_date', segment: 'PV1', field_number: '44',
            applies_to: ['A01','A03','A05','A08'], description: 'Admission date is required', error_template: 'Admission date (PV1-44) is required' },
          { rule_code: 'REQ-PV1-45', rule_type: 'required_field', severity: 'FATAL', field_name: 'discharge_date', segment: 'PV1', field_number: '45',
            applies_to: ['A03'], description: 'Discharge date required for A03', error_template: 'Discharge date (PV1-45) required for discharge messages' },
          { rule_code: 'REQ-PV1-36', rule_type: 'required_field', severity: 'FATAL', field_name: 'discharge_status', segment: 'PV1', field_number: '36',
            applies_to: ['A03'], description: 'Discharge status required for A03', error_template: 'Discharge status (PV1-36) required for discharge messages' },

          // Code table rules (major ones)
          { rule_code: 'CT-PID-08', rule_type: 'code_table', severity: 'FATAL', field_name: 'gender', segment: 'PID', field_number: '8',
            applies_to: ['A01','A03','A05','A08'], description: 'Gender must be valid code', error_template: 'Gender (PID-8) value "{value}" is not a valid DBHDS code', code_table_name: 'gender' },
          { rule_code: 'CT-PID-10', rule_type: 'code_table', severity: 'WARNING', field_name: 'race', segment: 'PID', field_number: '10',
            applies_to: ['A01','A03'], description: 'Race must be valid code', error_template: 'Race (PID-10) value "{value}" is not a valid DBHDS code', code_table_name: 'race' },
          { rule_code: 'CT-PID-22', rule_type: 'code_table', severity: 'WARNING', field_name: 'hispanic_origin', segment: 'PID', field_number: '22',
            applies_to: ['A01','A03'], description: 'Hispanic origin must be valid code', error_template: 'Hispanic origin (PID-22) value "{value}" is not valid', code_table_name: 'hispanic_origin' },
          { rule_code: 'CT-PID-27', rule_type: 'code_table', severity: 'WARNING', field_name: 'military_status', segment: 'PID', field_number: '27',
            applies_to: ['A01','A03'], description: 'Military status must be valid code', error_template: 'Military status (PID-27) value "{value}" is not valid', code_table_name: 'military_status' },
          { rule_code: 'CT-PV1-02', rule_type: 'code_table', severity: 'FATAL', field_name: 'patient_class', segment: 'PV1', field_number: '2',
            applies_to: ['A01','A03','A05','A08'], description: 'Patient class must be valid', error_template: 'Patient class (PV1-2) value "{value}" is not valid', code_table_name: 'patient_class' },
          { rule_code: 'CT-PV1-16', rule_type: 'code_table', severity: 'WARNING', field_name: 'referral_source', segment: 'PV1', field_number: '16',
            applies_to: ['A01'], description: 'Referral source must be valid code', error_template: 'Referral source (PV1-16) value "{value}" is not valid', code_table_name: 'referral_source' },
          { rule_code: 'CT-PV1-36', rule_type: 'code_table', severity: 'FATAL', field_name: 'discharge_status', segment: 'PV1', field_number: '36',
            applies_to: ['A03'], description: 'Discharge status must be valid code', error_template: 'Discharge status (PV1-36) value "{value}" is not valid', code_table_name: 'discharge_status' },
          { rule_code: 'CT-ZAA-01', rule_type: 'code_table', severity: 'WARNING', field_name: 'type_of_residence', segment: 'ZAA', field_number: '1',
            applies_to: ['A01','A03'], description: 'Type of residence must be valid', error_template: 'Type of residence (ZAA-1) value "{value}" is not valid', code_table_name: 'type_of_residence' },
          { rule_code: 'CT-ZAA-04', rule_type: 'code_table', severity: 'WARNING', field_name: 'employment', segment: 'ZAA', field_number: '4',
            applies_to: ['A01','A03'], description: 'Employment status must be valid', error_template: 'Employment (ZAA-4) value "{value}" is not valid', code_table_name: 'employment' },
          { rule_code: 'CT-ZAA-06', rule_type: 'code_table', severity: 'WARNING', field_name: 'primary_drug', segment: 'ZAA', field_number: '6',
            applies_to: ['A01','A03'], description: 'Primary drug type must be valid', error_template: 'Primary drug type (ZAA-6) value "{value}" is not valid', code_table_name: 'drug_type' },
          { rule_code: 'CT-ZAA-19', rule_type: 'code_table', severity: 'WARNING', field_name: 'gender_identity', segment: 'ZAA', field_number: '19',
            applies_to: ['A01','A03'], description: 'Gender identity must be valid', error_template: 'Gender identity (ZAA-19) value "{value}" is not valid', code_table_name: 'gender_identity' },
          { rule_code: 'CT-ZAA-20', rule_type: 'code_table', severity: 'WARNING', field_name: 'smi_sed', segment: 'ZAA', field_number: '20',
            applies_to: ['A01','A03'], description: 'SMI/SED status must be valid', error_template: 'SMI/SED status (ZAA-20) value "{value}" is not valid', code_table_name: 'smi_sed' },
          { rule_code: 'CT-IN1-15', rule_type: 'code_table', severity: 'WARNING', field_name: 'insurance_type', segment: 'IN1', field_number: '15',
            applies_to: ['A01','A03'], description: 'Insurance type must be valid', error_template: 'Insurance type (IN1-15) value "{value}" is not valid', code_table_name: 'insurance_type' },

          // Format rules
          { rule_code: 'FMT-SSN', rule_type: 'format', severity: 'WARNING', field_name: 'ssn', segment: 'PID', field_number: '19',
            applies_to: ['A01','A03'], description: 'SSN must be 9 digits', error_template: 'SSN (PID-19) must be exactly 9 digits, no dashes',
            custom_validator_key: 'ssn_format' },
          { rule_code: 'FMT-PHONE', rule_type: 'format', severity: 'WARNING', field_name: 'phone', segment: 'PID', field_number: '13',
            applies_to: ['A01','A03'], description: 'Phone must be 10 digits', error_template: 'Phone (PID-13) must be 10 digits',
            custom_validator_key: 'phone_format' },
          { rule_code: 'FMT-ZIP', rule_type: 'format', severity: 'WARNING', field_name: 'zip', segment: 'PID', field_number: '11.5',
            applies_to: ['A01','A03'], description: 'ZIP must be 5 or 9 digits', error_template: 'ZIP code must be 5 or 9 digits',
            validation_regex: '^\\d{5}(-?\\d{4})?$' },
          { rule_code: 'FMT-MEDICAID', rule_type: 'format', severity: 'WARNING', field_name: 'medicaid_number', segment: 'IN1', field_number: '15',
            applies_to: ['A01','A03'], description: 'Medicaid number must be 12 digits', error_template: 'Medicaid number must be exactly 12 digits',
            validation_regex: '^\\d{12}$' },

          // Date rules
          { rule_code: 'DATE-DOB-PAST', rule_type: 'date', severity: 'FATAL', field_name: 'dob', segment: 'PID', field_number: '7',
            applies_to: ['A01','A03'], description: 'DOB must be in the past', error_template: 'Date of birth cannot be in the future' },
          { rule_code: 'DATE-ADMIT-AFTERDOB', rule_type: 'date', severity: 'FATAL', field_name: 'admission_date', segment: 'PV1', field_number: '44',
            applies_to: ['A01','A03'], description: 'Admission date must be after DOB', error_template: 'Admission date must be after date of birth' },
          { rule_code: 'DATE-DISCH-AFTERADMIT', rule_type: 'date', severity: 'FATAL', field_name: 'discharge_date', segment: 'PV1', field_number: '45',
            applies_to: ['A03'], description: 'Discharge date must be after admission', error_template: 'Discharge date must be on or after admission date' },

          // Cross-field rules
          // NOTE: CROSS-PREGNANT-GENDER is FATAL per spec (BR-ERR-009) — mismatch causes rejection
          { rule_code: 'CROSS-PREGNANT-GENDER', rule_type: 'cross_field', severity: 'FATAL', field_name: 'pregnant', segment: 'ZAA', field_number: '18',
            applies_to: ['A01','A03'], description: 'Pregnant status requires female gender', error_template: 'Pregnant status is only valid when gender is Female (02A)',
            custom_validator_key: 'pregnant_gender_check' },
          { rule_code: 'CROSS-SMISED-AGE', rule_type: 'cross_field', severity: 'WARNING', field_name: 'smi_sed', segment: 'ZAA', field_number: '20',
            applies_to: ['A01','A03'], description: 'SMI/SED age requirements', error_template: 'SMI requires age 18+; SED requires age under 18',
            custom_validator_key: 'smi_sed_age_check' },
          { rule_code: 'CROSS-DISCH-DATE-STATUS', rule_type: 'cross_field', severity: 'FATAL', field_name: 'discharge_date', segment: 'PV1', field_number: '45',
            applies_to: ['A03'], description: 'Discharge requires both date and status', error_template: 'Discharge date and status must both be present for A03',
            condition_json: '{"requires_field":"discharge_status","on_message_type":"A03"}' },

          // ── Gap-fill rules added from CCS3 + CSB Data Business Rules spec comparison ──

          // Format rules — severity corrections + new pattern checks
          // FMT-SSN severity upgraded to FATAL per spec (BR-PID-008)
          { rule_code: 'FMT-SSN-PATTERN', rule_type: 'format', severity: 'FATAL', field_name: 'ssn', segment: 'PID', field_number: '19',
            applies_to: ['A01','A03'], description: 'SSN cannot be an invalid identity pattern',
            error_template: 'SSN (PID-19) value "{value}" is not a valid SSN — cannot be all-zeros, all-same-digit, or prohibited sequences (000-xx-xxxx, 666-xx-xxxx, 900-999-xxxx)',
            custom_validator_key: 'ssn_identity_check', condition_json: '{"only_when_populated":true}' },
          { rule_code: 'FMT-PHONE-PATTERN', rule_type: 'format', severity: 'WARNING', field_name: 'phone', segment: 'PID', field_number: '13',
            applies_to: ['A01','A03'], description: 'Phone cannot be all-zeros, all-nines, or sequential digits',
            error_template: 'Phone (PID-13) value "{value}" appears to be a placeholder — cannot be 0000000000, 9999999999, or 1234567890',
            custom_validator_key: 'phone_pattern_check', condition_json: '{"only_when_populated":true}' },
          { rule_code: 'FMT-EMAIL', rule_type: 'format', severity: 'WARNING', field_name: 'email', segment: 'PID', field_number: '13.4',
            applies_to: ['A01','A03'], description: 'Email must contain exactly one @ symbol if provided',
            error_template: 'Email address (PID-13.4) value "{value}" is invalid — must contain exactly one "@" with text on both sides',
            validation_regex: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$', condition_json: '{"only_when_populated":true}' },

          // FMT-MEDICAID guard: only validate when populated (spec: "can be blank if unknown")
          { rule_code: 'FMT-MEDICAID', rule_type: 'format', severity: 'WARNING', field_name: 'medicaid_number', segment: 'IN1', field_number: '15',
            applies_to: ['A01','A03'], description: 'Medicaid number must be 12 digits when provided', error_template: 'Medicaid number must be exactly 12 digits',
            validation_regex: '^\\d{12}$', condition_json: '{"only_when_populated":true}' },

          // ZAA secondary / tertiary drug code tables (same lkpTypeOfDrug as primary)
          { rule_code: 'CT-ZAA-07', rule_type: 'code_table', severity: 'WARNING', field_name: 'secondary_drug', segment: 'ZAA', field_number: '7',
            applies_to: ['A01','A03'], description: 'Secondary drug type must be a valid DBHDS code',
            error_template: 'Secondary drug type (ZAA-7) value "{value}" is not a valid DBHDS code',
            code_table_name: 'drug_type', condition_json: '{"only_when_populated":true}' },
          { rule_code: 'CT-ZAA-08', rule_type: 'code_table', severity: 'WARNING', field_name: 'tertiary_drug', segment: 'ZAA', field_number: '8',
            applies_to: ['A01','A03'], description: 'Tertiary drug type must be a valid DBHDS code',
            error_template: 'Tertiary drug type (ZAA-8) value "{value}" is not a valid DBHDS code',
            code_table_name: 'drug_type', condition_json: '{"only_when_populated":true}' },

          // ZAA method of use (lkpMethodOfUse — 01A-Oral … 20A-Other, 96A-98A)
          { rule_code: 'CT-ZAA-09', rule_type: 'code_table', severity: 'WARNING', field_name: 'primary_method', segment: 'ZAA', field_number: '9',
            applies_to: ['A01','A03'], description: 'Primary method of use must be a valid DBHDS code',
            error_template: 'Primary method of use (ZAA-9) value "{value}" is not a valid DBHDS code',
            code_table_name: 'method_of_use', condition_json: '{"only_when_populated":true}' },
          { rule_code: 'CT-ZAA-10', rule_type: 'code_table', severity: 'WARNING', field_name: 'secondary_method', segment: 'ZAA', field_number: '10',
            applies_to: ['A01','A03'], description: 'Secondary method of use must be a valid DBHDS code',
            error_template: 'Secondary method of use (ZAA-10) value "{value}" is not a valid DBHDS code',
            code_table_name: 'method_of_use', condition_json: '{"only_when_populated":true}' },
          { rule_code: 'CT-ZAA-11', rule_type: 'code_table', severity: 'WARNING', field_name: 'tertiary_method', segment: 'ZAA', field_number: '11',
            applies_to: ['A01','A03'], description: 'Tertiary method of use must be a valid DBHDS code',
            error_template: 'Tertiary method of use (ZAA-11) value "{value}" is not a valid DBHDS code',
            code_table_name: 'method_of_use', condition_json: '{"only_when_populated":true}' },

          // ZAA frequency of use (lkpFrequencyOfUse — 01A-05A, 96A-98A)
          { rule_code: 'CT-ZAA-12', rule_type: 'code_table', severity: 'WARNING', field_name: 'primary_frequency', segment: 'ZAA', field_number: '12',
            applies_to: ['A01','A03'], description: 'Primary frequency of use must be a valid DBHDS code',
            error_template: 'Primary frequency of use (ZAA-12) value "{value}" is not a valid DBHDS code',
            code_table_name: 'frequency_of_use', condition_json: '{"only_when_populated":true}' },
          { rule_code: 'CT-ZAA-13', rule_type: 'code_table', severity: 'WARNING', field_name: 'secondary_frequency', segment: 'ZAA', field_number: '13',
            applies_to: ['A01','A03'], description: 'Secondary frequency of use must be a valid DBHDS code',
            error_template: 'Secondary frequency of use (ZAA-13) value "{value}" is not a valid DBHDS code',
            code_table_name: 'frequency_of_use', condition_json: '{"only_when_populated":true}' },
          { rule_code: 'CT-ZAA-14', rule_type: 'code_table', severity: 'WARNING', field_name: 'tertiary_frequency', segment: 'ZAA', field_number: '14',
            applies_to: ['A01','A03'], description: 'Tertiary frequency of use must be a valid DBHDS code',
            error_template: 'Tertiary frequency of use (ZAA-14) value "{value}" is not a valid DBHDS code',
            code_table_name: 'frequency_of_use', condition_json: '{"only_when_populated":true}' },

          // ZAA education level + school attendance
          { rule_code: 'CT-ZAA-02', rule_type: 'code_table', severity: 'WARNING', field_name: 'school_attendance', segment: 'ZAA', field_number: '2',
            applies_to: ['A01','A03'], description: 'School attendance status must be a valid DBHDS code',
            error_template: 'School attendance (ZAA-2) value "{value}" is not a valid DBHDS code',
            code_table_name: 'school_attendance', condition_json: '{"only_when_populated":true}' },
          { rule_code: 'CT-ZAA-03', rule_type: 'code_table', severity: 'WARNING', field_name: 'education_level', segment: 'ZAA', field_number: '3',
            applies_to: ['A01','A03'], description: 'Education level must be a valid DBHDS code',
            error_template: 'Education level (ZAA-3) value "{value}" is not a valid DBHDS code',
            code_table_name: 'education_level', condition_json: '{"only_when_populated":true}' },

          // ZAA age at first use — numeric, ≤ 120
          { rule_code: 'FMT-ZAA-15', rule_type: 'format', severity: 'WARNING', field_name: 'age_first_use_primary', segment: 'ZAA', field_number: '15',
            applies_to: ['A01','A03'], description: 'Age at first use (primary) must be a non-negative integer ≤ 120',
            error_template: 'Age at first use — primary (ZAA-15) value "{value}" is not a valid age',
            validation_regex: '^\\d{1,3}$', condition_json: '{"only_when_populated":true,"max_value":120}' },
          { rule_code: 'FMT-ZAA-16', rule_type: 'format', severity: 'WARNING', field_name: 'age_first_use_secondary', segment: 'ZAA', field_number: '16',
            applies_to: ['A01','A03'], description: 'Age at first use (secondary) must be a non-negative integer ≤ 120',
            error_template: 'Age at first use — secondary (ZAA-16) value "{value}" is not a valid age',
            validation_regex: '^\\d{1,3}$', condition_json: '{"only_when_populated":true,"max_value":120}' },
          { rule_code: 'FMT-ZAA-17', rule_type: 'format', severity: 'WARNING', field_name: 'age_first_use_tertiary', segment: 'ZAA', field_number: '17',
            applies_to: ['A01','A03'], description: 'Age at first use (tertiary) must be a non-negative integer ≤ 120',
            error_template: 'Age at first use — tertiary (ZAA-17) value "{value}" is not a valid age',
            validation_regex: '^\\d{1,3}$', condition_json: '{"only_when_populated":true,"max_value":120}' },

          // ZBB dependent children + independent living (lkpYESNO: 01A/02A/96A-98A)
          { rule_code: 'CT-ZBB-08', rule_type: 'code_table', severity: 'WARNING', field_name: 'dependent_children', segment: 'ZBB', field_number: '8',
            applies_to: ['A01','A03'], description: 'Female with dependent children must be a valid DBHDS code',
            error_template: 'Female with dependent children (ZBB-8) value "{value}" is not a valid DBHDS code',
            code_table_name: 'yes_no', condition_json: '{"only_when_populated":true}' },
          { rule_code: 'CT-ZBB-09', rule_type: 'code_table', severity: 'WARNING', field_name: 'independent_living', segment: 'ZBB', field_number: '9',
            applies_to: ['A01','A03'], description: 'Independent living status must be a valid DBHDS code',
            error_template: 'Independent living status (ZBB-9) value "{value}" is not a valid DBHDS code',
            code_table_name: 'yes_no', condition_json: '{"only_when_populated":true}' },

          // DG1 — primary diagnosis required when segment is present
          { rule_code: 'REQ-DG1-03', rule_type: 'required_field', severity: 'FATAL', field_name: 'primary_diagnosis', segment: 'DG1', field_number: '3',
            applies_to: ['A01','A03'], description: 'Primary diagnosis code (ICD-10) required when DG1 segment is present',
            error_template: 'Diagnosis code (DG1-3) is required when a diagnosis segment is included',
            condition_json: '{"only_when_segment_present":"DG1"}' },
        ];

        for (const rule of validationRules) {
          try {
            const existingRule = await query(
              'SELECT id FROM validation_rules WHERE agency_id = $1 AND rule_code = $2',
              [dbhdsAgencyId2, rule.rule_code]
            );

            if (existingRule.length === 0) {
              await execute(
                `INSERT INTO validation_rules (
                  agency_id, rule_code, rule_type, severity, field_name, segment, field_number,
                  applies_to_message_types, description, error_message_template,
                  code_table_name, validation_regex, min_length, max_length,
                  custom_validator_key, condition_json, active, version, source_document
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, TRUE, '1.0', 'DBHDS EDW Interface Design v1.8')`,
                [
                  dbhdsAgencyId2, rule.rule_code, rule.rule_type, rule.severity,
                  rule.field_name, rule.segment, rule.field_number,
                  `{${rule.applies_to.join(',')}}`, rule.description, rule.error_template,
                  rule.code_table_name || null, rule.validation_regex || null,
                  rule.min_length || null, rule.max_length || null,
                  rule.custom_validator_key || null, rule.condition_json || null,
                ]
              );
              validationRulesSeeded++;
            } else {
              // Update existing rule to pick up field_name and other changes
              await execute(
                `UPDATE validation_rules SET
                  rule_type = $1, severity = $2, field_name = $3, segment = $4, field_number = $5,
                  applies_to_message_types = $6, description = $7, error_message_template = $8,
                  code_table_name = $9, validation_regex = $10, min_length = $11, max_length = $12,
                  custom_validator_key = $13, condition_json = $14, updated_at = NOW()
                WHERE agency_id = $15 AND rule_code = $16`,
                [
                  rule.rule_type, rule.severity, rule.field_name, rule.segment, rule.field_number,
                  `{${rule.applies_to.join(',')}}`, rule.description, rule.error_template,
                  rule.code_table_name || null, rule.validation_regex || null,
                  rule.min_length || null, rule.max_length || null,
                  rule.custom_validator_key || null, rule.condition_json || null,
                  dbhdsAgencyId2, rule.rule_code,
                ]
              );
            }
          } catch (ruleErr) {
            results.errors.push(`Validation rule ${rule.rule_code}: ${ruleErr}`);
          }
        }
      } else {
        results.errors.push('DBHDS agency not found for validation rule seeding');
      }
    } catch (err) {
      results.errors.push(`Validation rules setup: ${err}`);
    }

    // ========== SEED SUBMISSION HOLD QUEUE ==========
    /* Data distribution rationale for realistic demo data:
     *   ~40% document present (locked)     — most messages arrive with docs
     *   ~30% awaiting document (required)  — common in real workflows
     *   ~20% document not required         — e.g. updates, discharges
     *   ~10% flagged for review            — rare but important to demo
     * Validation failures are sprinkled every 5th record (~40%) so the
     * Pending page's drawer always has errors to showcase. */
    let holdQueueSeeded = 0;
    try {
      // Check if the table exists
      const tableCheck = await query(
        `SELECT to_regclass('submission_hold_queue') AS exists`,
        []
      );
      if (tableCheck[0]?.exists) {
        // Get Fairfax customer ID
        const custRow = await query(`SELECT id FROM customers WHERE code = 'fairfax_csb'`, []);
        const fairfaxId = custRow[0]?.id;

        if (fairfaxId) {
          // Get existing hl7_messages with their patient/visit info
          const messages = await query(`
            SELECT m.id AS message_id, m.visit_id, pv.patient_id, pv.message_type,
                   pv.admission_date::date AS record_date
            FROM hl7_messages m
            JOIN patient_visits pv ON pv.id = m.visit_id
            ORDER BY m.id DESC
            LIMIT 20
          `, []);

          if (messages.length > 0) {
            // Clear existing hold queue entries to avoid duplicates
            await execute(`DELETE FROM submission_hold_queue WHERE customer_id = $1`, [fairfaxId]);

            const now = new Date();
            for (let i = 0; i < messages.length; i++) {
              const msg = messages[i];
              const holdDays = 5; // default hold duration
              const holdUntil = new Date(now.getTime() + holdDays * 24 * 60 * 60 * 1000);

              // Vary the data to create a realistic mix:
              // ~40% document present (locked), ~30% document not present (required but not locked),
              // ~20% not required, ~10% flagged
              let holdStatus = 'holding';
              let documentRequired = false;
              let documentLockedAt: string | null = null;
              let validationPassed = true;
              let validationErrorsJson: string | null = null;
              let flagReason: string | null = null;
              let flaggedAt: string | null = null;

              if (i % 10 < 4) {
                // Document present — gate satisfied
                documentRequired = true;
                documentLockedAt = new Date(now.getTime() - (i + 1) * 3600000).toISOString();
                holdStatus = 'holding';
              } else if (i % 10 < 7) {
                // Document not present — awaiting
                documentRequired = true;
                documentLockedAt = null;
                holdStatus = 'awaiting_document';
              } else if (i % 10 < 9) {
                // Document not required
                documentRequired = false;
                holdStatus = 'holding';
              } else {
                // Flagged for review
                documentRequired = false;
                holdStatus = 'flagged_for_review';
                flagReason = 'Missing substance use assessment — verify in NextGen before submission';
                flaggedAt = new Date(now.getTime() - 7200000).toISOString();
              }

              // Add some validation failures
              if (i % 5 === 2) {
                validationPassed = false;
                validationErrorsJson = JSON.stringify([
                  { field: 'zip', rule_id: 'REQ-PID-11', message: 'ZIP code is required for Virginia residents' },
                  { field: 'referral_source', rule_id: 'REQ-ZAA-05', message: 'Referral source code is missing' },
                ]);
              } else if (i % 5 === 4) {
                validationPassed = false;
                validationErrorsJson = JSON.stringify([
                  { field: 'primary_drug', rule_id: 'REQ-ZAA-07', message: 'Primary drug type is required for SA admissions' },
                ]);
              }

              try {
                await execute(`
                  INSERT INTO submission_hold_queue (
                    message_id, patient_id, visit_id, customer_id,
                    hold_status, hold_until, validation_passed, validation_errors_json,
                    document_required, document_locked_at,
                    flag_reason, flagged_at, flagged_by,
                    record_date
                  ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
                  ON CONFLICT DO NOTHING
                `, [
                  msg.message_id, msg.patient_id, msg.visit_id, fairfaxId,
                  holdStatus, holdUntil.toISOString(), validationPassed,
                  validationErrorsJson,
                  documentRequired, documentLockedAt,
                  flagReason, flaggedAt, flagReason ? 'admin' : null,
                  msg.record_date || now.toISOString().split('T')[0],
                ]);
                holdQueueSeeded++;
              } catch {
                // skip individual insert errors (FK constraints, etc.)
              }
            }
          }
        }
      }
    } catch (err) {
      results.errors.push(`Hold queue seeding: ${err}`);
    }

    return NextResponse.json({
      success: true,
      message: `Seeded: ${results.agencies} agencies, ${results.specDocuments} docs, ${customersSeeded} customers, ${codeTablesSeeded} code tables (${codeValuesSeeded} values), ${validationRulesSeeded} validation rules, ${results.patients} patients, ${results.visits} visits, ${nakRejections} NAK rejections, ${ehrApiKeys} EHR API keys, ${holdQueueSeeded} hold queue entries`,
      results: { ...results, customersSeeded, codeTablesSeeded, codeValuesSeeded, validationRulesSeeded, nakRejections, ehrApiKeys, holdQueueSeeded },
    });

  } catch (error) {
    console.error('Seed error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to seed data', details: String(error) },
      { status: 500 }
    );
  }
}
