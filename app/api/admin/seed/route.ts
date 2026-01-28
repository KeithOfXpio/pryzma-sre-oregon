/**
 * POST /api/admin/seed
 * Seeds the database with test patients for state submission testing
 */

import { NextResponse } from 'next/server';
import { execute, query } from '@/lib/db';

// Sample patients - mix of valid records for state testing
const samplePatients = [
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
      message_type: 'A01',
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
      message_type: 'A01',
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
      admission_date: '2026-01-22',
      message_type: 'A01',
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
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F14.20', description: 'Cocaine dependence, uncomplicated', type: 'A' },
      { code: 'F41.1', description: 'Generalized anxiety disorder', type: 'A' },
    ],
    insurances: [
      { plan_id: 'TRICARE', company_id: '003', insurance_type: '03A' },
    ],
  },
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
      admission_date: '2026-01-23',
      message_type: 'A01',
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
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F90.0', description: 'ADHD, predominantly inattentive type', type: 'A' },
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
      admission_date: '2026-01-24',
      message_type: 'A01',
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
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F12.20', description: 'Cannabis dependence, uncomplicated', type: 'A' },
      { code: 'F10.10', description: 'Alcohol abuse, uncomplicated', type: 'A' },
      { code: 'F43.10', description: 'PTSD, unspecified', type: 'A' },
    ],
    insurances: [
      { plan_id: 'VA001', company_id: '004', insurance_type: '03A' },
    ],
  },
];

// State agencies with their reporting requirements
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
  {
    code: 'OHA-ROADS',
    name: 'Oregon OHA ROADS',
    full_name: 'Oregon Health Authority - ROADS (Recovery-Oriented Addiction Data System)',
    state_code: 'OR',
    agency_type: 'behavioral_health',
    website_url: 'https://www.oregon.gov/oha',
    spec_url: null,
    hl7_version: '2.5.1',
    message_types: JSON.stringify(['ADT^A01', 'ADT^A03', 'ADT^A04', 'ADT^A08']),
    active: true,
  },
  {
    code: 'IOWA-CDR',
    name: 'Iowa Central Data Repository',
    full_name: 'Iowa Department of Public Health - Central Data Repository',
    state_code: 'IA',
    agency_type: 'behavioral_health',
    website_url: 'https://hhs.iowa.gov',
    spec_url: null,
    hl7_version: '2.5.1',
    message_types: JSON.stringify(['ADT^A01', 'ADT^A03', 'ADT^A08']),
    active: true,
  },
  {
    code: 'AKAIMS',
    name: 'Alaska AKAIMS',
    full_name: 'Alaska Automated Information Management System',
    state_code: 'AK',
    agency_type: 'behavioral_health',
    website_url: 'https://dhss.alaska.gov/dbh',
    spec_url: null,
    hl7_version: '2.5.1',
    message_types: JSON.stringify(['ADT^A01', 'ADT^A03']),
    active: true,
  },
  {
    code: 'TEDS',
    name: 'Federal TEDS',
    full_name: 'Treatment Episode Data Set (SAMHSA)',
    state_code: 'US',
    agency_type: 'federal',
    website_url: 'https://www.samhsa.gov/data/data-we-collect/teds-treatment-episode-data-set',
    spec_url: 'https://www.samhsa.gov/data/sites/default/files/reports/rpt35314/2020_TEDS_Specifications.pdf',
    hl7_version: null,
    message_types: JSON.stringify(['TEDS-A', 'TEDS-D']),
    active: true,
  },
  {
    code: 'DARTS',
    name: 'Texas DARTS',
    full_name: 'Texas Department of State Health Services - DARTS SUD Reporting',
    state_code: 'TX',
    agency_type: 'behavioral_health',
    website_url: 'https://www.dshs.texas.gov',
    spec_url: null,
    hl7_version: '2.5.1',
    message_types: JSON.stringify(['ADT^A01', 'ADT^A03', 'ADT^A08']),
    active: true,
  },
];

// Spec documents for each agency
const specDocuments = [
  { agency_code: 'DBHDS', title: 'DBHDS EDW Modernization CSB EHR Interface Design', version: '1.8', doc_type: 'specification' },
  { agency_code: 'OHA-ROADS', title: 'OHA ROADS EDI Data Dictionary and Business Rules', version: '1.36', doc_type: 'specification' },
  { agency_code: 'IOWA-CDR', title: 'Iowa Central Data Repository Requirements', version: '2020', doc_type: 'specification' },
  { agency_code: 'AKAIMS', title: 'AKAIMS Minimal Data Set Guide', version: '2018', doc_type: 'specification' },
  { agency_code: 'TEDS', title: 'TEDS Coding Instructions', version: '2020', doc_type: 'implementation_guide' },
  { agency_code: 'DARTS', title: 'DARTS Manual FY2023 SUD', version: 'FY2023', doc_type: 'specification' },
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

        // Insert visit
        const visitResult = await execute(
          `INSERT INTO patient_visits (
            patient_id, visit_number, patient_class, referral_source_code,
            admission_date, message_type
          ) VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING id`,
          [
            patientId, patient.visit.visit_number, patient.visit.patient_class,
            patient.visit.referral_source_code, patient.visit.admission_date, patient.visit.message_type,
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

    return NextResponse.json({
      success: true,
      message: `Seeded: ${results.agencies} agencies, ${results.specDocuments} docs, ${results.patients} patients, ${results.visits} visits`,
      results,
    });

  } catch (error) {
    console.error('Seed error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to seed data', details: String(error) },
      { status: 500 }
    );
  }
}
