/**
 * POST /api/test/seed-volume
 *
 * Seeds 2000 test patient records into nextgen_staging_outbound for volume testing.
 * - Consumer IDs: VOL-0001 through VOL-2000
 * - 5 clinicians: CLIN-001 through CLIN-005 (round-robin)
 * - Mix: 70% A01, 20% A08, 10% A03
 * - ~10% intentional errors (200 records)
 * - Idempotent: clears existing VOL- records first
 */

import { NextResponse } from 'next/server';
import { execute, query } from '@/lib/db';

// Valid DBHDS code values (known good from 101A tests)
const VALID_GENDERS = ['01A', '02A'];
const VALID_RACES = ['04A', '05A', '03A'];
const VALID_HISPANIC = ['98A', '01A'];
const VALID_MILITARY = ['96A', '03A'];
const VALID_EDUCATION = ['12A', '14A', '16A'];
const VALID_EMPLOYMENT = ['01A', '02A', '03A', '05A'];
const VALID_DRUG_PRIMARY = ['02A', '05A', '10A'];
const VALID_REFERRAL = ['01A', '02A', '03A', '07A'];
const VALID_RESIDENCE = ['01A', '02A', '03A'];
const VALID_CLIENT_TRAN = ['MOT', 'DAP', 'MHI'];
const VALID_SMI_SED = ['01A', '02A', '03A'];
const VALID_DIAGNOSES = ['F10.20', 'F33.1', 'F41.1', 'F43.0'];
const VALID_PREGNANT = ['01A', '02A', '96A'];
const VALID_GENDER_IDENTITY = ['01A', '02A', '05A'];
const VALID_SOCIAL_CONN = ['01A', '02A'];

const FIRST_NAMES = [
  'Maria', 'James', 'Sarah', 'David', 'Jennifer', 'Michael', 'Lisa', 'Robert',
  'Amanda', 'William', 'Jessica', 'Thomas', 'Emily', 'Daniel', 'Ashley',
  'Christopher', 'Megan', 'Matthew', 'Brittany', 'Anthony', 'Stephanie',
  'Mark', 'Nicole', 'Steven', 'Heather', 'Andrew', 'Rachel', 'Kevin',
  'Lauren', 'Brian', 'Samantha', 'Joshua', 'Katherine', 'Timothy', 'Christina',
  'Joseph', 'Elizabeth', 'Charles', 'Rebecca', 'Jason',
];

const LAST_NAMES = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller',
  'Davis', 'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez',
  'Wilson', 'Anderson', 'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin',
  'Lee', 'Perez', 'Thompson', 'White', 'Harris', 'Sanchez', 'Clark',
  'Ramirez', 'Lewis', 'Robinson', 'Walker', 'Young', 'Allen', 'King',
  'Wright', 'Scott', 'Torres', 'Nguyen', 'Hill', 'Flores',
];

const CITIES = ['Fairfax', 'Falls Church', 'Vienna', 'Reston', 'Annandale', 'Burke', 'Springfield', 'Centreville'];
const ZIPS = ['22030', '22046', '22182', '22091', '22003', '22015', '22150', '22020'];
const FIPS = ['51059', '51610', '51059', '51059', '51059', '51059', '51059', '51059'];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function padNum(n: number, width: number): string {
  return n.toString().padStart(width, '0');
}

function randomDob(): string {
  const year = 1960 + Math.floor(Math.random() * 40); // 1960-1999
  const month = padNum(1 + Math.floor(Math.random() * 12), 2);
  const day = padNum(1 + Math.floor(Math.random() * 28), 2);
  return `${year}${month}${day}`;
}

function randomSsn(): string {
  return `${padNum(Math.floor(Math.random() * 900) + 100, 3)}${padNum(Math.floor(Math.random() * 90) + 10, 2)}${padNum(Math.floor(Math.random() * 9000) + 1000, 4)}`;
}

function messageTypeForIndex(i: number): string {
  // 70% A01, 20% A08, 10% A03
  if (i < 1400) return 'A01';
  if (i < 1800) return 'A08';
  return 'A03';
}

function clinicianForIndex(i: number): string {
  return `CLIN-${padNum((i % 5) + 1, 3)}`;
}

// Determine error type for intentional errors (records 1801-2000 = indices 1800-1999)
function getErrorType(i: number): 'invalid_race' | 'missing_zaa' | 'bad_education' | 'long_consumer_id' | null {
  if (i < 1800) return null; // valid record
  const errorIdx = i - 1800;
  if (errorIdx < 75) return 'invalid_race';
  if (errorIdx < 125) return 'missing_zaa';
  if (errorIdx < 175) return 'bad_education';
  if (errorIdx < 200) return 'long_consumer_id';
  return null;
}

function buildRecord(i: number) {
  const num = i + 1;
  const errorType = getErrorType(i);
  const msgType = messageTypeForIndex(i);
  const isDischarge = msgType === 'A03';
  const cityIdx = i % CITIES.length;
  const genderCode = pick(VALID_GENDERS);

  const consumerId = errorType === 'long_consumer_id'
    ? `VOL-TOOLONG-${padNum(num, 6)}`  // >10 chars
    : `VOL-${padNum(num, 4)}`;

  const rec: Record<string, unknown> = {
    consumer_id: consumerId,
    first_name: pick(FIRST_NAMES),
    last_name: pick(LAST_NAMES),
    middle_name: String.fromCharCode(65 + Math.floor(Math.random() * 26)),
    date_of_birth: randomDob(),
    gender_code: genderCode,
    race_code: errorType === 'invalid_race' ? 'ZZZ' : pick(VALID_RACES),
    hispanic_origin_code: pick(VALID_HISPANIC),
    ssn: randomSsn(),
    street_address: `${100 + Math.floor(Math.random() * 9900)} ${pick(['Main', 'Oak', 'Elm', 'Pine', 'Maple', 'Cedar', 'Birch', 'Walnut'])} ${pick(['St', 'Ave', 'Ln', 'Dr', 'Ct'])}`,
    city: CITIES[cityIdx],
    state: 'VA',
    zip_code: ZIPS[cityIdx],
    county_fips: FIPS[cityIdx],
    phone: `703${padNum(Math.floor(Math.random() * 9000000) + 1000000, 7)}`,
    military_status: pick(VALID_MILITARY),
    visit_number: `VVOL-${padNum(num, 4)}`,
    patient_class: 'O',
    referral_source_code: pick(VALID_REFERRAL),
    admission_date: '20260301',
    message_type: msgType,
    clinician_id: clinicianForIndex(i),
    // ZAA fields
    type_of_residence: errorType === 'missing_zaa' ? null : pick(VALID_RESIDENCE),
    education_level: errorType === 'bad_education' ? `${Math.floor(Math.random() * 16) + 1}` : pick(VALID_EDUCATION),
    employment_status: errorType === 'missing_zaa' ? null : pick(VALID_EMPLOYMENT),
    prior_episodes: padNum(Math.floor(Math.random() * 5), 2),
    drug_type_primary: errorType === 'missing_zaa' ? null : pick(VALID_DRUG_PRIMARY),
    method_primary: '01A',
    frequency_primary: '03A',
    age_first_use_primary: `${16 + Math.floor(Math.random() * 20)}`,
    drug_type_secondary: '01A',
    method_secondary: '01A',
    frequency_secondary: '01A',
    age_first_use_secondary: '0',
    drug_type_tertiary: '01A',
    method_tertiary: '01A',
    frequency_tertiary: '01A',
    age_first_use_tertiary: '0',
    arrests_prior_30_days: '00',
    social_connectedness: pick(VALID_SOCIAL_CONN),
    smi_sed_status: pick(VALID_SMI_SED),
    system_transaction_type: 'A',
    client_transaction_type: pick(VALID_CLIENT_TRAN),
    pregnant_status: genderCode === '01A' ? '96A' : pick(VALID_PREGNANT),
    gender_identity: pick(VALID_GENDER_IDENTITY),
    // Diagnosis
    diagnosis_code: pick(VALID_DIAGNOSES),
    diagnosis_start_date: '20260301',
    diagnosis_type: 'A',
    // Status
    status: 'pending',
  };

  if (isDischarge) {
    rec.discharge_date = '20260328';
    rec.discharge_status = '01A';
    rec.discharge_client_transaction_type = 'D';
  }

  // Remove null values
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (v !== null && v !== undefined) clean[k] = v;
  }
  return clean;
}

export async function POST() {
  const startTime = Date.now();

  try {
    // Clear existing VOL- records (idempotent)
    await execute(`DELETE FROM nextgen_staging_inbound WHERE consumer_id LIKE 'VOL-%'`);
    await execute(`DELETE FROM nextgen_staging_outbound WHERE consumer_id LIKE 'VOL-%'`);

    // Build all 2000 records
    const records: Record<string, unknown>[] = [];
    for (let i = 0; i < 2000; i++) {
      records.push(buildRecord(i));
    }

    // Batch insert using multi-row INSERT for performance
    // Get column names from first record
    const cols = Object.keys(records[0]);
    const BATCH_SIZE = 100;
    let totalInserted = 0;

    for (let batch = 0; batch < records.length; batch += BATCH_SIZE) {
      const slice = records.slice(batch, batch + BATCH_SIZE);
      const values: unknown[] = [];
      const rowPlaceholders: string[] = [];

      for (let r = 0; r < slice.length; r++) {
        const rec = slice[r];
        const placeholders = cols.map((col, ci) => {
          values.push(rec[col] ?? null);
          return `$${r * cols.length + ci + 1}`;
        });
        rowPlaceholders.push(`(${placeholders.join(', ')})`);
      }

      await execute(
        `INSERT INTO nextgen_staging_outbound (${cols.join(', ')}) VALUES ${rowPlaceholders.join(', ')}`,
        values,
      );
      totalInserted += slice.length;
    }

    // Count intentional errors
    let invalidRace = 0, missingZaa = 0, badEducation = 0, longId = 0;
    for (let i = 0; i < 2000; i++) {
      const et = getErrorType(i);
      if (et === 'invalid_race') invalidRace++;
      if (et === 'missing_zaa') missingZaa++;
      if (et === 'bad_education') badEducation++;
      if (et === 'long_consumer_id') longId++;
    }

    const duration = Date.now() - startTime;

    return NextResponse.json({
      success: true,
      inserted: totalInserted,
      valid: totalInserted - (invalidRace + missingZaa + badEducation + longId),
      intentional_errors: invalidRace + missingZaa + badEducation + longId,
      error_breakdown: {
        invalid_race: invalidRace,
        missing_zaa_fields: missingZaa,
        bad_education_code: badEducation,
        consumer_id_too_long: longId,
      },
      clinicians: 5,
      message_types: { A01: 1400, A08: 400, A03: 200 },
      duration_ms: duration,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `Seed failed: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 },
    );
  }
}
