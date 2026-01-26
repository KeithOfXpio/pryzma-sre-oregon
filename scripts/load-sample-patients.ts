// Pryzma SRE POC - Sample Patient Population Loader
// Creates a mix of valid and invalid records to demonstrate validation

import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(__dirname, '..', 'database', 'pryzma-sre.db');
const db = new Database(DB_PATH);

// Type definitions for sample data
interface SampleVisit {
  visit_number: string;
  patient_class: string;
  referral_source_code: string | null;
  admission_date: string | null;
  discharge_date?: string | null;
  discharge_status?: string | null;
  message_type: string;
}

interface SampleZAA {
  type_of_residence?: string | null;
  school_attendance?: string | null;
  education_level?: string | null;
  employment_status?: string | null;
  prior_episodes?: string | null;
  drug_type_primary?: string | null;
  method_primary?: string | null;
  frequency_primary?: string | null;
  age_first_use_primary?: string | null;
  drug_type_secondary?: string | null;
  method_secondary?: string | null;
  frequency_secondary?: string | null;
  age_first_use_secondary?: string | null;
  drug_type_tertiary?: string | null;
  method_tertiary?: string | null;
  frequency_tertiary?: string | null;
  age_first_use_tertiary?: string | null;
  pregnant_status?: string | null;
  gender_identity?: string | null;
  smi_sed_status?: string | null;
  system_transaction_type: string;
}

interface SampleDiagnosis {
  code: string;
  description: string;
  type: string;
}

interface SampleInsurance {
  plan_id: string;
  company_id: string;
  insurance_type: string;
  medicaid_number?: string | null;
}

interface SamplePatient {
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name: string;
  date_of_birth: string | null;
  gender_code: string | null;
  race_code: string | null;
  hispanic_origin_code: string | null;
  military_status: string | null;
  ssn: string | null;
  street_address: string | null;
  city: string | null;
  state: string;
  zip_code: string | null;
  phone: string | null;
  visit: SampleVisit;
  zaa: SampleZAA;
  diagnoses: SampleDiagnosis[];
  insurances: SampleInsurance[];
  _expect: string;
}

// Sample patients - mix of valid and invalid for testing
const samplePatients: SamplePatient[] = [
  // ===== VALID PATIENTS (will pass validation) =====
  {
    consumer_id: 'CSB-2026-001',
    first_name: 'John',
    last_name: 'Smith',
    middle_name: 'Michael',
    date_of_birth: '1985-03-15',
    gender_code: '01A',  // Male
    race_code: '13A',    // White
    hispanic_origin_code: '02A', // Not Hispanic
    military_status: '00A', // Never served
    ssn: '123-45-6789',
    street_address: '123 Main Street',
    city: 'Fairfax',
    state: 'VA',
    zip_code: '22030',
    phone: '703-555-0101',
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
      pregnant_status: '02A',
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
    _expect: 'VALID',
  },
  {
    consumer_id: 'CSB-2026-002',
    first_name: 'Maria',
    last_name: 'Garcia',
    middle_name: 'Elena',
    date_of_birth: '1992-07-22',
    gender_code: '02A',  // Female
    race_code: '13A',
    hispanic_origin_code: '01A', // Hispanic
    military_status: '00A',
    ssn: '234-56-7890',
    street_address: '456 Oak Avenue',
    city: 'Falls Church',
    state: 'VA',
    zip_code: '22042',
    phone: '703-555-0102',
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
      drug_type_primary: '05A',  // Heroin
      method_primary: '04A',     // IV
      frequency_primary: '03A',
      age_first_use_primary: '04A',
      pregnant_status: '01A',    // Yes - pregnant
      gender_identity: '02A',
      smi_sed_status: '02A',
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F11.20', description: 'Opioid dependence, uncomplicated', type: 'A' },
    ],
    insurances: [
      { plan_id: 'MEDICAID', company_id: '001', insurance_type: '02A', medicaid_number: 'VA123456789' },
    ],
    _expect: 'VALID',
  },
  {
    consumer_id: 'CSB-2026-003',
    first_name: 'Robert',
    last_name: 'Johnson',
    middle_name: 'Lee',
    date_of_birth: '1978-11-30',
    gender_code: '01A',
    race_code: '12A',  // Black/African American
    hispanic_origin_code: '02A',
    military_status: '01A',  // Active duty
    ssn: '345-67-8901',
    street_address: '789 Pine Road',
    city: 'Vienna',
    state: 'VA',
    zip_code: '22180',
    phone: '703-555-0103',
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
      drug_type_primary: '04A',  // Cocaine
      method_primary: '02A',
      frequency_primary: '01A',
      age_first_use_primary: '06A',
      pregnant_status: '96A',  // N/A male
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
    _expect: 'VALID',
  },

  // ===== INVALID PATIENTS (will FAIL validation) =====
  {
    consumer_id: 'CSB-2026-004',
    first_name: 'Jane',
    last_name: 'Doe',
    middle_name: '',
    date_of_birth: null,  // MISSING - Required for A01
    gender_code: null,    // MISSING - Required for A01
    race_code: null,
    hispanic_origin_code: null,
    military_status: null,
    ssn: null,
    street_address: null,
    city: null,
    state: 'VA',
    zip_code: null,
    phone: null,
    visit: {
      visit_number: 'V2026-004',
      patient_class: 'O',
      referral_source_code: null,
      admission_date: '2026-01-23',
      message_type: 'A01',
    },
    zaa: {
      type_of_residence: null,
      school_attendance: null,
      education_level: null,
      employment_status: null,
      prior_episodes: null,
      system_transaction_type: 'A',
    },
    diagnoses: [],
    insurances: [],
    _expect: 'INVALID - Missing DOB and Gender for A01',
  },
  {
    consumer_id: 'CSB-2026-005',
    first_name: 'Mike',
    last_name: 'Wilson',
    middle_name: 'James',
    date_of_birth: '1990-05-10',
    gender_code: '01A',
    race_code: '13A',
    hispanic_origin_code: '02A',
    military_status: null,  // Missing but optional - WARNING
    ssn: null,
    street_address: '321 Elm Street',
    city: 'Reston',
    state: 'VA',
    zip_code: '20190',
    phone: '703-555-0105',
    visit: {
      visit_number: 'V2026-005',
      patient_class: 'O',
      referral_source_code: '01A',
      admission_date: '2026-01-23',
      discharge_date: '2026-01-24',
      discharge_status: null,  // MISSING - Required for A03
      message_type: 'A03',     // Discharge without discharge status!
    },
    zaa: {
      type_of_residence: '03A',
      school_attendance: '96A',
      education_level: '12D',
      employment_status: '03A',
      prior_episodes: '00A',
      drug_type_primary: '01A',
      method_primary: '01A',
      frequency_primary: '01A',
      age_first_use_primary: '07A',
      pregnant_status: '96A',
      gender_identity: '01A',
      smi_sed_status: '02A',
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F10.10', description: 'Alcohol abuse, uncomplicated', type: 'A' },
    ],
    insurances: [
      { plan_id: 'AETNA', company_id: '004', insurance_type: '01A' },
    ],
    _expect: 'INVALID - A03 missing discharge status',
  },
  {
    consumer_id: '', // MISSING Consumer ID - Fatal
    first_name: 'Test',
    last_name: 'Patient',
    middle_name: '',
    date_of_birth: '1995-01-01',
    gender_code: '01A',
    race_code: null,
    hispanic_origin_code: null,
    military_status: null,
    ssn: null,
    street_address: null,
    city: null,
    state: 'VA',
    zip_code: null,
    phone: null,
    visit: {
      visit_number: 'V2026-006',
      patient_class: 'O',
      referral_source_code: null,
      admission_date: '2026-01-24',
      message_type: 'A01',
    },
    zaa: {
      system_transaction_type: 'A',
    },
    diagnoses: [],
    insurances: [],
    _expect: 'INVALID - Missing Consumer ID',
  },

  // ===== MORE VALID PATIENTS =====
  {
    consumer_id: 'CSB-2026-007',
    first_name: 'Sarah',
    last_name: 'Williams',
    middle_name: 'Ann',
    date_of_birth: '1988-09-12',
    gender_code: '02A',
    race_code: '14A',  // Asian
    hispanic_origin_code: '02A',
    military_status: '02A',  // Veteran
    ssn: '456-78-9012',
    street_address: '555 Maple Drive',
    city: 'Fairfax',
    state: 'VA',
    zip_code: '22031',
    phone: '703-555-0107',
    visit: {
      visit_number: 'V2026-007',
      patient_class: 'O',
      referral_source_code: '03A',
      admission_date: '2026-01-24',
      message_type: 'A01',
    },
    zaa: {
      type_of_residence: '01A',
      school_attendance: '96A',
      education_level: '18D',
      employment_status: '01A',
      prior_episodes: '00A',
      drug_type_primary: '96A',  // None
      method_primary: '96A',
      frequency_primary: '96A',
      age_first_use_primary: '96A',
      pregnant_status: '02A',
      gender_identity: '02A',
      smi_sed_status: '01A',
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F33.0', description: 'Major depressive disorder, recurrent, mild', type: 'A' },
    ],
    insurances: [
      { plan_id: 'CIGNA', company_id: '005', insurance_type: '01A' },
    ],
    _expect: 'VALID',
  },
  {
    consumer_id: 'CSB-2026-008',
    first_name: 'David',
    last_name: 'Brown',
    middle_name: 'Thomas',
    date_of_birth: '1975-12-05',
    gender_code: '01A',
    race_code: '11A',  // American Indian
    hispanic_origin_code: '02A',
    military_status: '00A',
    ssn: '567-89-0123',
    street_address: '777 Cedar Lane',
    city: 'Herndon',
    state: 'VA',
    zip_code: '20170',
    phone: '703-555-0108',
    visit: {
      visit_number: 'V2026-008',
      patient_class: 'O',
      referral_source_code: '04A',
      admission_date: '2026-01-15',
      discharge_date: '2026-01-22',
      discharge_status: '01A',  // Completed treatment
      message_type: 'A03',
    },
    zaa: {
      type_of_residence: '02A',
      school_attendance: '96A',
      education_level: '12D',
      employment_status: '02A',
      prior_episodes: '03A',
      drug_type_primary: '03A',  // Marijuana
      method_primary: '03A',     // Smoking
      frequency_primary: '02A',
      age_first_use_primary: '03A',
      pregnant_status: '96A',
      gender_identity: '01A',
      smi_sed_status: '02A',
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F12.20', description: 'Cannabis dependence, uncomplicated', type: 'A' },
    ],
    insurances: [
      { plan_id: 'UNITED', company_id: '006', insurance_type: '01A' },
    ],
    _expect: 'VALID - A03 with all required fields',
  },

  // ===== ANOTHER INVALID - Missing admission date =====
  {
    consumer_id: 'CSB-2026-009',
    first_name: 'Lisa',
    last_name: 'Anderson',
    middle_name: '',
    date_of_birth: '1982-04-18',
    gender_code: '02A',
    race_code: '13A',
    hispanic_origin_code: '02A',
    military_status: null,
    ssn: null,
    street_address: '888 Birch Court',
    city: 'McLean',
    state: 'VA',
    zip_code: '22101',
    phone: '703-555-0109',
    visit: {
      visit_number: 'V2026-009',
      patient_class: 'O',
      referral_source_code: '01A',
      admission_date: null,  // MISSING - Required
      message_type: 'A01',
    },
    zaa: {
      type_of_residence: '01A',
      employment_status: '01A',
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F31.9', description: 'Bipolar disorder, unspecified', type: 'A' },
    ],
    insurances: [],
    _expect: 'INVALID - Missing admission date',
  },

  // ===== VALID - Adolescent patient =====
  {
    consumer_id: 'CSB-2026-010',
    first_name: 'Tyler',
    last_name: 'Martinez',
    middle_name: 'James',
    date_of_birth: '2010-08-25',
    gender_code: '01A',
    race_code: '13A',
    hispanic_origin_code: '01A',
    military_status: '00A',
    ssn: null,  // Minor - no SSN
    street_address: '999 Walnut Way',
    city: 'Fairfax',
    state: 'VA',
    zip_code: '22032',
    phone: '703-555-0110',
    visit: {
      visit_number: 'V2026-010',
      patient_class: 'O',
      referral_source_code: '06A',  // School
      admission_date: '2026-01-24',
      message_type: 'A01',
    },
    zaa: {
      type_of_residence: '01A',
      school_attendance: '01A',  // Full-time student
      education_level: '08D',    // 8th grade
      employment_status: '96A',  // N/A - minor
      prior_episodes: '00A',
      drug_type_primary: '03A',
      method_primary: '03A',
      frequency_primary: '01A',
      age_first_use_primary: '02A',
      pregnant_status: '96A',
      gender_identity: '01A',
      smi_sed_status: '03A',  // SED (child)
      system_transaction_type: 'A',
    },
    diagnoses: [
      { code: 'F90.0', description: 'ADHD, predominantly inattentive type', type: 'A' },
      { code: 'F12.10', description: 'Cannabis abuse, uncomplicated', type: 'A' },
    ],
    insurances: [
      { plan_id: 'MEDICAID', company_id: '001', insurance_type: '02A', medicaid_number: 'VA987654321' },
    ],
    _expect: 'VALID - Adolescent patient',
  },
];

function loadSampleData() {
  console.log('='.repeat(60));
  console.log('Loading Sample Patient Population');
  console.log('='.repeat(60));

  let loaded = 0;
  let expectedValid = 0;
  let expectedInvalid = 0;

  const insertPatient = db.prepare(`
    INSERT INTO patients (
      consumer_id, first_name, last_name, middle_name,
      date_of_birth, gender_code, race_code, hispanic_origin_code,
      military_status, ssn, street_address, city, state, zip_code, phone
    ) VALUES (
      @consumer_id, @first_name, @last_name, @middle_name,
      @date_of_birth, @gender_code, @race_code, @hispanic_origin_code,
      @military_status, @ssn, @street_address, @city, @state, @zip_code, @phone
    )
  `);

  const insertVisit = db.prepare(`
    INSERT INTO patient_visits (
      patient_id, visit_number, patient_class, referral_source_code,
      admission_date, discharge_date, discharge_status, message_type
    ) VALUES (
      @patient_id, @visit_number, @patient_class, @referral_source_code,
      @admission_date, @discharge_date, @discharge_status, @message_type
    )
  `);

  const insertZaa = db.prepare(`
    INSERT INTO zaa_segments (
      patient_id, visit_id, type_of_residence, school_attendance,
      education_level, employment_status, prior_episodes,
      drug_type_primary, method_primary, frequency_primary, age_first_use_primary,
      drug_type_secondary, method_secondary, frequency_secondary, age_first_use_secondary,
      drug_type_tertiary, method_tertiary, frequency_tertiary, age_first_use_tertiary,
      pregnant_status, gender_identity, smi_sed_status, system_transaction_type
    ) VALUES (
      @patient_id, @visit_id, @type_of_residence, @school_attendance,
      @education_level, @employment_status, @prior_episodes,
      @drug_type_primary, @method_primary, @frequency_primary, @age_first_use_primary,
      @drug_type_secondary, @method_secondary, @frequency_secondary, @age_first_use_secondary,
      @drug_type_tertiary, @method_tertiary, @frequency_tertiary, @age_first_use_tertiary,
      @pregnant_status, @gender_identity, @smi_sed_status, @system_transaction_type
    )
  `);

  const insertDiagnosis = db.prepare(`
    INSERT INTO diagnoses (
      patient_id, visit_id, set_id, diagnosis_code, diagnosis_description, diagnosis_type
    ) VALUES (
      @patient_id, @visit_id, @set_id, @diagnosis_code, @diagnosis_description, @diagnosis_type
    )
  `);

  const insertInsurance = db.prepare(`
    INSERT INTO insurances (
      patient_id, set_id, plan_id, company_id, insurance_type, medicaid_number
    ) VALUES (
      @patient_id, @set_id, @plan_id, @company_id, @insurance_type, @medicaid_number
    )
  `);

  const transaction = db.transaction(() => {
    for (const patient of samplePatients) {
      try {
        // Insert patient
        const patientResult = insertPatient.run({
          consumer_id: patient.consumer_id || null,
          first_name: patient.first_name,
          last_name: patient.last_name,
          middle_name: patient.middle_name || null,
          date_of_birth: patient.date_of_birth || null,
          gender_code: patient.gender_code || null,
          race_code: patient.race_code || null,
          hispanic_origin_code: patient.hispanic_origin_code || null,
          military_status: patient.military_status || null,
          ssn: patient.ssn || null,
          street_address: patient.street_address || null,
          city: patient.city || null,
          state: patient.state || null,
          zip_code: patient.zip_code || null,
          phone: patient.phone || null,
        });
        const patientId = Number(patientResult.lastInsertRowid);

        // Insert visit
        const visitResult = insertVisit.run({
          patient_id: patientId,
          visit_number: patient.visit.visit_number,
          patient_class: patient.visit.patient_class || 'O',
          referral_source_code: patient.visit.referral_source_code || null,
          admission_date: patient.visit.admission_date || null,
          discharge_date: patient.visit.discharge_date || null,
          discharge_status: patient.visit.discharge_status || null,
          message_type: patient.visit.message_type || 'A01',
        });
        const visitId = Number(visitResult.lastInsertRowid);

        // Insert ZAA
        insertZaa.run({
          patient_id: patientId,
          visit_id: visitId,
          type_of_residence: patient.zaa?.type_of_residence || null,
          school_attendance: patient.zaa?.school_attendance || null,
          education_level: patient.zaa?.education_level || null,
          employment_status: patient.zaa?.employment_status || null,
          prior_episodes: patient.zaa?.prior_episodes || null,
          drug_type_primary: patient.zaa?.drug_type_primary || null,
          method_primary: patient.zaa?.method_primary || null,
          frequency_primary: patient.zaa?.frequency_primary || null,
          age_first_use_primary: patient.zaa?.age_first_use_primary || null,
          drug_type_secondary: patient.zaa?.drug_type_secondary || null,
          method_secondary: patient.zaa?.method_secondary || null,
          frequency_secondary: patient.zaa?.frequency_secondary || null,
          age_first_use_secondary: patient.zaa?.age_first_use_secondary || null,
          drug_type_tertiary: patient.zaa?.drug_type_tertiary || null,
          method_tertiary: patient.zaa?.method_tertiary || null,
          frequency_tertiary: patient.zaa?.frequency_tertiary || null,
          age_first_use_tertiary: patient.zaa?.age_first_use_tertiary || null,
          pregnant_status: patient.zaa?.pregnant_status || null,
          gender_identity: patient.zaa?.gender_identity || null,
          smi_sed_status: patient.zaa?.smi_sed_status || null,
          system_transaction_type: patient.zaa?.system_transaction_type || 'A',
        });

        // Insert diagnoses
        patient.diagnoses?.forEach((dx, index) => {
          insertDiagnosis.run({
            patient_id: patientId,
            visit_id: visitId,
            set_id: index + 1,
            diagnosis_code: dx.code,
            diagnosis_description: dx.description,
            diagnosis_type: dx.type || 'A',
          });
        });

        // Insert insurances
        patient.insurances?.forEach((ins, index) => {
          insertInsurance.run({
            patient_id: patientId,
            set_id: index + 1,
            plan_id: ins.plan_id,
            company_id: ins.company_id,
            insurance_type: ins.insurance_type || null,
            medicaid_number: ins.medicaid_number || null,
          });
        });

        loaded++;
        const isValid = patient._expect.startsWith('VALID');
        if (isValid) expectedValid++;
        else expectedInvalid++;

        console.log(`[${isValid ? '✓' : '✗'}] ${patient.consumer_id || '(no ID)'} - ${patient.first_name} ${patient.last_name}`);
        console.log(`    ${patient._expect}`);

      } catch (error) {
        console.error(`Error loading ${patient.consumer_id}: ${error}`);
      }
    }
  });

  transaction();

  console.log('');
  console.log('='.repeat(60));
  console.log(`Loaded ${loaded} patients`);
  console.log(`  Expected VALID:   ${expectedValid}`);
  console.log(`  Expected INVALID: ${expectedInvalid}`);
  console.log('='.repeat(60));
  console.log('');
  console.log('Run the pipeline to see validation in action:');
  console.log('  1. Go to http://localhost:3000/pipeline');
  console.log('  2. Click "Run Pipeline"');
  console.log('  3. Watch the animated validation process');
  console.log('  4. Check /batches for results');
}

// Run the loader
loadSampleData();
db.close();
