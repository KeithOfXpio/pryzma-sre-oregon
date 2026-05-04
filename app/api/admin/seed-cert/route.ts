// POST /api/admin/seed-cert
// Generates 105+ diverse synthetic test transactions for OHA ROADS EDI v2 certification
// Creates CPD, BHD, ADD, MCD, MOB, INS, and NMS records across all treatment types
// All data is obviously fake (Test_First_NNN / Test_Last_NNN patterns)

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

// ============================================
// Reference Data Pools
// ============================================

const FACILITY_ID = '500703921';

const OR_COUNTIES = ['51', '67', '05', '39', '29', '47', '17', '43', '03', '35', '59', '71', '09', '11'];
const GENDER_CODES = ['01', '02', '03', '04', '05', '06', '07', '97', '98'];
const RACE_CODES = ['04', '05', '06', '11', '31', '38', '39', '47', '96', '97', '98'];
const MARITAL_STATUSES = ['Never Married', 'Now Married', 'Separated', 'Divorced', 'Widowed', 'Unknown'];
const EMPLOYMENT_CODES = ['01', '02', '03', '04', '05', '06', '97'];
const LIVING_ARRANGEMENTS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13'];
const TX_STATUS_ACTIVE = ['01', '04'];
const TX_STATUS_DISCHARGED = ['03', '05', '06', '10', '11'];
const TX_STATUS_TRANSFERRED = ['07'];
const INSURANCE_CODES = ['1', '2', '3', '4', '5'];
const TOBACCO_CODES = ['Yes', 'No', 'Some'];
const VETERAN_CODES = ['Yes', 'No'];
const INCOME_SOURCES = ['Employment', 'SSI/SSDI', 'Public Assistance', 'Family/Friends', 'None', 'Unknown'];
const LEGAL_STATUSES = ['None', 'Probation', 'Parole', 'Pretrial', 'Conditional Release', 'Other'];
const REFERRED_FROM = ['Self', 'Court/Criminal Justice', 'School', 'Primary Care', 'Hospital/ER', 'Family', 'Other BH Provider'];
const REFERRED_TO = ['Outpatient', 'Inpatient', 'Residential', 'Self-Help', 'Primary Care', 'None'];

// BH diagnoses (depression, anxiety, PTSD, bipolar, schizophrenia, adjustment)
const BH_DIAGNOSES = [
  'F32.1', 'F32.2', 'F32.9', 'F33.0', 'F33.1', 'F33.2',
  'F41.0', 'F41.1', 'F41.9', 'F43.10', 'F43.12', 'F43.20',
  'F31.30', 'F31.31', 'F31.32', 'F20.0', 'F20.9', 'F25.0',
  'F43.21', 'F43.22', 'F43.23', 'F43.24', 'F43.25',
  'F60.3', 'F90.0', 'F90.2', 'F84.0',
];

// SUD diagnoses
const SUD_DIAGNOSES = [
  'F10.10', 'F10.20', 'F10.21', 'F10.23',  // Alcohol
  'F12.10', 'F12.20',                        // Cannabis
  'F11.10', 'F11.20', 'F11.23',             // Opioid
  'F15.10', 'F15.20', 'F15.23',             // Stimulant (meth)
  'F14.10', 'F14.20',                        // Cocaine
  'F13.10', 'F13.20',                        // Sedative
  'F19.10', 'F19.20',                        // Other
];

// Substance codes with matching diagnoses
const SUBSTANCES = [
  { code: '0201', diag: 'F10.20', name: 'Alcohol' },
  { code: '0205', diag: 'F12.10', name: 'Marijuana' },
  { code: '0211', diag: 'F15.20', name: 'Meth' },
  { code: '0206', diag: 'F11.20', name: 'Heroin' },
  { code: '0219', diag: 'F11.23', name: 'Fentanyl' },
  { code: '0204', diag: 'F14.20', name: 'Cocaine' },
  { code: '0214', diag: 'F13.10', name: 'Benzodiazepines' },
  { code: '0208', diag: 'F11.10', name: 'Other Opiates' },
  { code: '0202', diag: 'F13.20', name: 'Barbiturates' },
  { code: '0220', diag: 'F17.210', name: 'Nicotine' },
];

const FREQ_OF_USE = ['1', '2', '3', '4', '5'];      // Daily, Weekly, etc.
const ROUTE_OF_ADMIN = ['01', '02', '03', '04', '05']; // Oral, Smoking, Injection, etc.
const LOC_LEVELS = ['01', '02', '03', '04', '05'];     // Assessed/Current LOC

const PLACE_OF_SERVICE = ['01', '02', '03', '04', '05', '06', '07'];
const DANGER_LEVELS = ['Y', 'N'];
const DISPATCH_LOCATIONS = ['01', '02', '03', '04', '05'];
const CALLER_TYPES = ['01', '02', '03', '04', '05'];
const RESPONDER_TYPES = ['01', '02', '03'];

const OR_ZIPS = ['97201', '97007', '97301', '97401', '97501', '97701', '97330', '97005', '97123', '97355'];

const PROCEDURE_CODES = ['H0031', 'H0032', 'H0034', 'H0035', 'H0036', 'H0037', 'H0038', 'H2011', 'H2012', 'H2017'];

// ============================================
// Helper Functions
// ============================================

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickN<T>(arr: T[], n: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

// Generate CCYYMMDD date within a range
function randDate(yearMin: number, yearMax: number): string {
  const y = randInt(yearMin, yearMax);
  const m = randInt(1, 12);
  const d = randInt(1, 28); // safe for all months
  return `${y}${pad(m, 2)}${pad(d, 2)}`;
}

function recentDate(monthsBack: number): string {
  const now = new Date();
  const past = new Date(now);
  past.setMonth(past.getMonth() - randInt(0, monthsBack));
  past.setDate(randInt(1, 28));
  const y = past.getFullYear();
  const m = past.getMonth() + 1;
  const d = past.getDate();
  return `${y}${pad(m, 2)}${pad(d, 2)}`;
}

function txId(n: number): string {
  return `CERT-${pad(n, 6)}`;
}

function clientId(n: number): string {
  return `CERTCLIENT${pad(n, 4)}`;
}

function ssn(): string {
  // Obviously fake SSNs in 900-999 range (IRS reserved for testing)
  return `9${pad(randInt(0, 99), 2)}${pad(randInt(10, 99), 2)}${pad(randInt(1000, 9999), 4)}`;
}

function timeOfDay(): string {
  return `${pad(randInt(8, 22), 2)}${pad(randInt(0, 59), 2)}`;
}

// ============================================
// Record Generator Functions
// ============================================

interface ClientRecord {
  clientNum: number;
  txNum: number;
  treatmentType: string;
  txStatus: string;
  county: string;
  diagBH: string | null;
  diagSUD: string | null;
}

function buildCPD(rec: ClientRecord) {
  const county = rec.county;
  return {
    facility_id: FACILITY_ID,
    client_id: clientId(rec.clientNum),
    client_medicaid_id: randInt(0, 1) === 1 ? `08${pad(randInt(10000, 99999), 5)}K` : null,
    last_name: `Test_Last_${pad(rec.clientNum, 3)}`,
    first_name: `Test_First_${pad(rec.clientNum, 3)}`,
    middle_name: randInt(0, 1) === 1 ? `M${pad(rec.clientNum, 3)}` : null,
    last_name_at_birth: randInt(0, 3) === 0 ? `Test_Birth_${pad(rec.clientNum, 3)}` : null,
    suffix: null,
    aliases: JSON.stringify([]),
    date_of_birth: randDate(1955, 2005),
    ssn: ssn(),
    county_of_residence: county,
    county_of_responsibility: pick([county, ...OR_COUNTIES.slice(0, 3)]),
    zip_code_of_residence: pick(OR_ZIPS),
    gender_identity: pick(GENDER_CODES),
    gender_identity_specified: null,
    marital_status: pick(MARITAL_STATUSES),
    primary_race_ethnicity: pick(RACE_CODES),
    open_race_ethnicity: null,
    race_ethnicity_identity: randInt(0, 2) === 0 ? pickN(RACE_CODES, randInt(1, 3)).join('|') : null,
    other_specified_race_ethnicity: null,
    veteran: pick(VETERAN_CODES),
    client_tx_status: rec.txStatus,
    competitive_employment: pick(EMPLOYMENT_CODES),
    living_arrangement: pick(LIVING_ARRANGEMENTS),
    date_changed_living_arrangement: randInt(0, 2) === 0 ? recentDate(6) : null,
    assessment_screening_date: recentDate(3),
    screening_time: timeOfDay(),
    treatment_type: rec.treatmentType,
  };
}

function buildBHD(rec: ClientRecord, clientProfileId: number) {
  const admDate = recentDate(12);
  const discharged = ['03', '05', '06', '07', '10', '11'].includes(rec.txStatus);
  const diagnoses: string[] = [];
  if (rec.diagBH) diagnoses.push(rec.diagBH);
  if (rec.diagSUD) diagnoses.push(rec.diagSUD);
  if (diagnoses.length === 0) diagnoses.push(pick(BH_DIAGNOSES));

  return {
    client_profile_id: clientProfileId,
    sid_number: randInt(0, 1) === 1 ? `SID${pad(randInt(100000, 999999), 6)}` : null,
    odl_oi_number: null,
    state_of_residence: 'OR',
    tribal_affiliation: randInt(0, 5) === 0 ? 'Confederated Tribes of Grand Ronde' : null,
    bh_date_of_admission: admDate,
    total_dependents: randInt(0, 4),
    child_dependents: randInt(0, 3),
    treatment_plan_indicators: randInt(0, 1) === 1 ? 'A|B' : null,
    source_of_income: pick(INCOME_SOURCES),
    estimated_gross_monthly_income: randInt(0, 5000),
    legal_status: pick(LEGAL_STATUSES),
    referred_from: pick(REFERRED_FROM),
    referred_to: discharged ? pick(REFERRED_TO) : null,
    primary_health_insurance: pick(INSURANCE_CODES),
    expected_source_of_payment: pick(['01', '02', '03', '04']),
    tobacco_use: pick(TOBACCO_CODES),
    pregnant: rec.clientNum % 5 === 0 ? 'Yes' : 'No',
    arrests_past_month: randInt(0, 2),
    total_arrests: randInt(0, 5),
    total_duii_arrests: randInt(0, 2),
    peer_delivered_services: pick(['01', '02']),
    years_of_education: pad(randInt(8, 18), 2),
    diagnosis: diagnoses.join('|'),
    gaf_score: randInt(30, 85),
    bh_discharge_date: discharged ? recentDate(3) : null,
    last_seen_date: recentDate(1),
    substance_use_reported: rec.diagSUD ? '01' : '02',
    last_date_substance_use: rec.diagSUD ? recentDate(2) : null,
    treatment_service_setting: pick(['01', '02', '03', '04', '05']),
    treatment_type_code: pick(['01', '02', '03', '04']),
    service_elements: JSON.stringify([]),
    rendering_provider_id: FACILITY_ID,
    community_restoration_start: null,
    community_restoration_end: null,
    duii_service_type: null,
  };
}

function buildADD(rec: ClientRecord, clientProfileId: number) {
  // Pick 1-3 substances
  const numSubstances = randInt(1, 3);
  const subs = pickN(SUBSTANCES, numSubstances);
  const substanceProblems = subs.map((s, i) => ({
    substance: s.code,
    age_first_use: randInt(12, 30),
    frequency: pick(FREQ_OF_USE),
    route: pick(ROUTE_OF_ADMIN),
    mat: i === 0 && randInt(0, 2) === 0 ? 'Y' : 'N',
  }));

  const hasChildren = randInt(0, 3) === 0;

  return {
    client_profile_id: clientProfileId,
    substance_problems: JSON.stringify(substanceProblems),
    addiction_assessed_loc: pick(LOC_LEVELS),
    addiction_current_loc: pick(LOC_LEVELS),
    frequency_self_help: pick(['01', '02', '03', '04']),
    positive_tests: randInt(0, 5),
    children_in_residential: hasChildren ? JSON.stringify([
      { name: `Child_${pad(rec.clientNum, 3)}`, age: randInt(1, 12), gender: pick(['M', 'F']) },
    ]) : JSON.stringify([]),
    duii_completion_date: randInt(0, 4) === 0 ? recentDate(6) : null,
    sud_discharge_date: ['03', '05', '10'].includes(rec.txStatus) ? recentDate(2) : null,
    client_last_contact_sud: recentDate(1),
    sud_admission_date: recentDate(12),
    sud_treatment_status: rec.txStatus.substring(0, 2),
  };
}

function buildMCD(rec: ClientRecord, clientProfileId: number) {
  return {
    client_profile_id: clientProfileId,
    legal_status: pick(LEGAL_STATUSES),
    referred_from: pick(REFERRED_FROM),
    referred_to: pick(REFERRED_TO),
    primary_health_insurance: pick(INSURANCE_CODES),
    date_of_service: recentDate(3),
    place_of_service: pick(PLACE_OF_SERVICE),
    diagnosis: pick(BH_DIAGNOSES),
    time_of_service: timeOfDay(),
    danger_suicide: pick(DANGER_LEVELS),
    danger_self_harm: pick(DANGER_LEVELS),
    danger_others: pick(DANGER_LEVELS),
    danger_property: pick(DANGER_LEVELS),
  };
}

function buildMOB(rec: ClientRecord, clientProfileId: number) {
  const callDate = recentDate(2);
  const callTime = timeOfDay();
  // Dispatch 5-30 min after call
  const dispTime = pad(Math.min(parseInt(callTime) + randInt(5, 30), 2359), 4);
  const arriveTime = pad(Math.min(parseInt(dispTime) + randInt(10, 45), 2359), 4);
  const departTime = pad(Math.min(parseInt(arriveTime) + randInt(30, 120), 2359), 4);

  return {
    client_profile_id: clientProfileId,
    known_idd: pick(['01', '02']),
    caller_requesting_dispatch: pick(CALLER_TYPES),
    caller_specified: null,
    response_location_zip: pick(OR_ZIPS),
    dispatch_location: pick(DISPATCH_LOCATIONS),
    responder: pick(RESPONDER_TYPES),
    reason_for_dispatch: pick(['01', '02', '03', '04']),
    date_received_call: callDate,
    time_received_call: callTime,
    dispatch_date: callDate,
    dispatch_time: dispTime,
    date_arrived: callDate,
    time_arrived: arriveTime,
    date_departure: callDate,
    time_departure: departTime,
    ert_checkin_completed: pick(['01', '02']),
    ert_checkin_not_completed_reason: null,
  };
}

function buildINS(rec: ClientRecord, clientProfileId: number) {
  const petitionDate = recentDate(6);
  const hasCommitment = randInt(0, 1) === 1;
  return {
    client_profile_id: clientProfileId,
    service_status: pick(['A', 'D']),
    type_of_petition: pick(['C', 'M', 'E']),
    date_of_petition: petitionDate,
    hearing_recommended: pick(['Y', 'N']),
    reason_for_hearing: pick(['Danger to self', 'Danger to others', 'Unable to provide basic needs', 'Gravely disabled']),
    date_of_commitment: hasCommitment ? recentDate(4) : null,
    disposition_by_judge: hasCommitment ? pick(['C', 'D', 'O']) : null,
    commitment_period: hasCommitment ? pick(['06', '12', '24']) : null,
    county_case_number: `${pick(OR_COUNTIES)}CR${pad(randInt(10000, 99999), 5)}`,
  };
}

function buildNMS(txNum: number) {
  return {
    facility_id: FACILITY_ID,
    service_transaction_id: txId(txNum),
    client_id: clientId(randInt(1, 80)), // reuse some client IDs from above
    service_date: recentDate(3),
    procedure_code: pick(PROCEDURE_CODES),
    modifiers: randInt(0, 2) === 0 ? 'HE' : null,
    diagnosis: pick([...BH_DIAGNOSES, ...SUD_DIAGNOSES]),
    units: parseFloat((randInt(1, 16) * 0.25).toFixed(2)),
    charges: parseFloat((randInt(50, 500)).toFixed(2)),
    revenue_code: randInt(0, 2) === 0 ? '0900' : null,
    service_element: null,
    rendering_provider_id: FACILITY_ID,
    is_cfaa_funded: pick(['01', '02']),
  };
}

// ============================================
// Main Endpoint
// ============================================

export async function POST() {
  try {
    const counts = {
      behavioral_health: 0,
      sud: 0,
      co_occurring: 0,
      crisis: 0,
      mobile_crisis: 0,
      involuntary: 0,
      assessment_only: 0,
      nms: 0,
      total_cpd: 0,
      total_bhd: 0,
      total_add: 0,
      total_mcd: 0,
      total_mob: 0,
      total_ins: 0,
      total_nms: 0,
    };

    // Ensure provider exists
    const providerResult = await query(
      'SELECT id FROM providers WHERE facility_id = $1',
      [FACILITY_ID]
    );
    if (providerResult.rows.length === 0) {
      return NextResponse.json(
        { error: `Provider ${FACILITY_ID} not found. Run /api/admin/seed first.` },
        { status: 400 }
      );
    }
    const providerId = providerResult.rows[0].id;

    // Clean previous cert data (idempotent re-runs)
    await query(
      `DELETE FROM non_medicaid_services WHERE service_transaction_id LIKE 'CERT-%'`
    );
    await query(
      `DELETE FROM mobile_crises WHERE client_profile_id IN (SELECT id FROM client_profiles WHERE client_id LIKE 'CERTCLIENT%' AND facility_id = $1)`,
      [FACILITY_ID]
    );
    await query(
      `DELETE FROM involuntary_services WHERE client_profile_id IN (SELECT id FROM client_profiles WHERE client_id LIKE 'CERTCLIENT%' AND facility_id = $1)`,
      [FACILITY_ID]
    );
    await query(
      `DELETE FROM mental_health_crises WHERE client_profile_id IN (SELECT id FROM client_profiles WHERE client_id LIKE 'CERTCLIENT%' AND facility_id = $1)`,
      [FACILITY_ID]
    );
    await query(
      `DELETE FROM addiction_details WHERE client_profile_id IN (SELECT id FROM client_profiles WHERE client_id LIKE 'CERTCLIENT%' AND facility_id = $1)`,
      [FACILITY_ID]
    );
    await query(
      `DELETE FROM behavioral_health_data WHERE client_profile_id IN (SELECT id FROM client_profiles WHERE client_id LIKE 'CERTCLIENT%' AND facility_id = $1)`,
      [FACILITY_ID]
    );
    await query(
      `DELETE FROM client_profiles WHERE client_id LIKE 'CERTCLIENT%' AND facility_id = $1`,
      [FACILITY_ID]
    );

    let clientNum = 0;
    let txNum = 0;

    // -----------------------------------------------
    // 1. Behavioral Health episodes (30)
    //    CPD + BHD — mix of active, discharged, transferred
    // -----------------------------------------------
    for (let i = 0; i < 30; i++) {
      clientNum++;
      txNum++;
      const statusPool = i < 15 ? TX_STATUS_ACTIVE : i < 25 ? TX_STATUS_DISCHARGED : TX_STATUS_TRANSFERRED;
      const rec: ClientRecord = {
        clientNum,
        txNum,
        treatmentType: 'behavioral_health',
        txStatus: pick(statusPool),
        county: pick(OR_COUNTIES),
        diagBH: pick(BH_DIAGNOSES),
        diagSUD: null,
      };

      const cpd = buildCPD(rec);
      const cpdResult = await query(`
        INSERT INTO client_profiles (
          provider_id, facility_id, client_id, client_medicaid_id,
          last_name, first_name, middle_name, last_name_at_birth, suffix, aliases,
          date_of_birth, ssn, county_of_residence, county_of_responsibility,
          zip_code_of_residence, gender_identity, gender_identity_specified,
          marital_status, primary_race_ethnicity, open_race_ethnicity,
          race_ethnicity_identity, other_specified_race_ethnicity, veteran,
          client_tx_status, competitive_employment, living_arrangement,
          date_changed_living_arrangement, assessment_screening_date,
          screening_time, treatment_type
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
          $21, $22, $23, $24, $25, $26, $27, $28, $29, $30
        )
        ON CONFLICT (facility_id, client_id) DO UPDATE SET
          last_name = EXCLUDED.last_name, first_name = EXCLUDED.first_name,
          client_tx_status = EXCLUDED.client_tx_status, treatment_type = EXCLUDED.treatment_type,
          updated_at = NOW()
        RETURNING id
      `, [
        providerId, cpd.facility_id, cpd.client_id, cpd.client_medicaid_id,
        cpd.last_name, cpd.first_name, cpd.middle_name, cpd.last_name_at_birth,
        cpd.suffix, cpd.aliases, cpd.date_of_birth, cpd.ssn,
        cpd.county_of_residence, cpd.county_of_responsibility, cpd.zip_code_of_residence,
        cpd.gender_identity, cpd.gender_identity_specified, cpd.marital_status,
        cpd.primary_race_ethnicity, cpd.open_race_ethnicity, cpd.race_ethnicity_identity,
        cpd.other_specified_race_ethnicity, cpd.veteran, cpd.client_tx_status,
        cpd.competitive_employment, cpd.living_arrangement, cpd.date_changed_living_arrangement,
        cpd.assessment_screening_date, cpd.screening_time, cpd.treatment_type,
      ]);
      const cpId = cpdResult.rows[0].id;
      counts.total_cpd++;

      const bhd = buildBHD(rec, cpId);
      await query(`
        INSERT INTO behavioral_health_data (
          client_profile_id, sid_number, odl_oi_number, state_of_residence,
          tribal_affiliation, bh_date_of_admission, total_dependents, child_dependents,
          treatment_plan_indicators, source_of_income, estimated_gross_monthly_income,
          legal_status, referred_from, referred_to, primary_health_insurance,
          expected_source_of_payment, tobacco_use, pregnant, arrests_past_month,
          total_arrests, total_duii_arrests, peer_delivered_services, years_of_education,
          diagnosis, gaf_score, bh_discharge_date, last_seen_date,
          substance_use_reported, last_date_substance_use, treatment_service_setting,
          treatment_type_code, service_elements, rendering_provider_id,
          community_restoration_start, community_restoration_end, duii_service_type
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
          $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28,
          $29, $30, $31, $32, $33, $34, $35, $36
        )
      `, [
        bhd.client_profile_id, bhd.sid_number, bhd.odl_oi_number,
        bhd.state_of_residence, bhd.tribal_affiliation, bhd.bh_date_of_admission,
        bhd.total_dependents, bhd.child_dependents, bhd.treatment_plan_indicators,
        bhd.source_of_income, bhd.estimated_gross_monthly_income, bhd.legal_status,
        bhd.referred_from, bhd.referred_to, bhd.primary_health_insurance,
        bhd.expected_source_of_payment, bhd.tobacco_use, bhd.pregnant,
        bhd.arrests_past_month, bhd.total_arrests, bhd.total_duii_arrests,
        bhd.peer_delivered_services, bhd.years_of_education, bhd.diagnosis,
        bhd.gaf_score, bhd.bh_discharge_date, bhd.last_seen_date,
        bhd.substance_use_reported, bhd.last_date_substance_use,
        bhd.treatment_service_setting, bhd.treatment_type_code, bhd.service_elements,
        bhd.rendering_provider_id, bhd.community_restoration_start,
        bhd.community_restoration_end, bhd.duii_service_type,
      ]);
      counts.total_bhd++;
      counts.behavioral_health++;
    }

    // -----------------------------------------------
    // 2. SUD episodes (20)
    //    CPD + BHD + ADD — various substances, LOC levels
    // -----------------------------------------------
    for (let i = 0; i < 20; i++) {
      clientNum++;
      txNum++;
      const statusPool = i < 12 ? TX_STATUS_ACTIVE : TX_STATUS_DISCHARGED;
      const substance = pick(SUBSTANCES);
      const rec: ClientRecord = {
        clientNum,
        txNum,
        treatmentType: 'sud',
        txStatus: pick(statusPool),
        county: pick(OR_COUNTIES),
        diagBH: null,
        diagSUD: substance.diag,
      };

      const cpd = buildCPD(rec);
      const cpdResult = await query(`
        INSERT INTO client_profiles (
          provider_id, facility_id, client_id, client_medicaid_id,
          last_name, first_name, middle_name, last_name_at_birth, suffix, aliases,
          date_of_birth, ssn, county_of_residence, county_of_responsibility,
          zip_code_of_residence, gender_identity, gender_identity_specified,
          marital_status, primary_race_ethnicity, open_race_ethnicity,
          race_ethnicity_identity, other_specified_race_ethnicity, veteran,
          client_tx_status, competitive_employment, living_arrangement,
          date_changed_living_arrangement, assessment_screening_date,
          screening_time, treatment_type
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
          $21, $22, $23, $24, $25, $26, $27, $28, $29, $30
        )
        ON CONFLICT (facility_id, client_id) DO UPDATE SET
          last_name = EXCLUDED.last_name, first_name = EXCLUDED.first_name,
          client_tx_status = EXCLUDED.client_tx_status, treatment_type = EXCLUDED.treatment_type,
          updated_at = NOW()
        RETURNING id
      `, [
        providerId, cpd.facility_id, cpd.client_id, cpd.client_medicaid_id,
        cpd.last_name, cpd.first_name, cpd.middle_name, cpd.last_name_at_birth,
        cpd.suffix, cpd.aliases, cpd.date_of_birth, cpd.ssn,
        cpd.county_of_residence, cpd.county_of_responsibility, cpd.zip_code_of_residence,
        cpd.gender_identity, cpd.gender_identity_specified, cpd.marital_status,
        cpd.primary_race_ethnicity, cpd.open_race_ethnicity, cpd.race_ethnicity_identity,
        cpd.other_specified_race_ethnicity, cpd.veteran, cpd.client_tx_status,
        cpd.competitive_employment, cpd.living_arrangement, cpd.date_changed_living_arrangement,
        cpd.assessment_screening_date, cpd.screening_time, cpd.treatment_type,
      ]);
      const cpId = cpdResult.rows[0].id;
      counts.total_cpd++;

      const bhd = buildBHD(rec, cpId);
      await query(`
        INSERT INTO behavioral_health_data (
          client_profile_id, sid_number, odl_oi_number, state_of_residence,
          tribal_affiliation, bh_date_of_admission, total_dependents, child_dependents,
          treatment_plan_indicators, source_of_income, estimated_gross_monthly_income,
          legal_status, referred_from, referred_to, primary_health_insurance,
          expected_source_of_payment, tobacco_use, pregnant, arrests_past_month,
          total_arrests, total_duii_arrests, peer_delivered_services, years_of_education,
          diagnosis, gaf_score, bh_discharge_date, last_seen_date,
          substance_use_reported, last_date_substance_use, treatment_service_setting,
          treatment_type_code, service_elements, rendering_provider_id,
          community_restoration_start, community_restoration_end, duii_service_type
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
          $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28,
          $29, $30, $31, $32, $33, $34, $35, $36
        )
      `, [
        bhd.client_profile_id, bhd.sid_number, bhd.odl_oi_number,
        bhd.state_of_residence, bhd.tribal_affiliation, bhd.bh_date_of_admission,
        bhd.total_dependents, bhd.child_dependents, bhd.treatment_plan_indicators,
        bhd.source_of_income, bhd.estimated_gross_monthly_income, bhd.legal_status,
        bhd.referred_from, bhd.referred_to, bhd.primary_health_insurance,
        bhd.expected_source_of_payment, bhd.tobacco_use, bhd.pregnant,
        bhd.arrests_past_month, bhd.total_arrests, bhd.total_duii_arrests,
        bhd.peer_delivered_services, bhd.years_of_education, bhd.diagnosis,
        bhd.gaf_score, bhd.bh_discharge_date, bhd.last_seen_date,
        bhd.substance_use_reported, bhd.last_date_substance_use,
        bhd.treatment_service_setting, bhd.treatment_type_code, bhd.service_elements,
        bhd.rendering_provider_id, bhd.community_restoration_start,
        bhd.community_restoration_end, bhd.duii_service_type,
      ]);
      counts.total_bhd++;

      const add = buildADD(rec, cpId);
      await query(`
        INSERT INTO addiction_details (
          client_profile_id, substance_problems, addiction_assessed_loc,
          addiction_current_loc, frequency_self_help, positive_tests,
          children_in_residential, duii_completion_date, sud_discharge_date,
          client_last_contact_sud, sud_admission_date, sud_treatment_status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      `, [
        add.client_profile_id, add.substance_problems, add.addiction_assessed_loc,
        add.addiction_current_loc, add.frequency_self_help, add.positive_tests,
        add.children_in_residential, add.duii_completion_date, add.sud_discharge_date,
        add.client_last_contact_sud, add.sud_admission_date, add.sud_treatment_status,
      ]);
      counts.total_add++;
      counts.sud++;
    }

    // -----------------------------------------------
    // 3. Co-occurring episodes (15)
    //    CPD + BHD + ADD — dual diagnosis BH + SUD
    // -----------------------------------------------
    for (let i = 0; i < 15; i++) {
      clientNum++;
      txNum++;
      const substance = pick(SUBSTANCES);
      const rec: ClientRecord = {
        clientNum,
        txNum,
        treatmentType: 'co_occurring',
        txStatus: pick([...TX_STATUS_ACTIVE, ...TX_STATUS_DISCHARGED]),
        county: pick(OR_COUNTIES),
        diagBH: pick(BH_DIAGNOSES),
        diagSUD: substance.diag,
      };

      const cpd = buildCPD(rec);
      const cpdResult = await query(`
        INSERT INTO client_profiles (
          provider_id, facility_id, client_id, client_medicaid_id,
          last_name, first_name, middle_name, last_name_at_birth, suffix, aliases,
          date_of_birth, ssn, county_of_residence, county_of_responsibility,
          zip_code_of_residence, gender_identity, gender_identity_specified,
          marital_status, primary_race_ethnicity, open_race_ethnicity,
          race_ethnicity_identity, other_specified_race_ethnicity, veteran,
          client_tx_status, competitive_employment, living_arrangement,
          date_changed_living_arrangement, assessment_screening_date,
          screening_time, treatment_type
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
          $21, $22, $23, $24, $25, $26, $27, $28, $29, $30
        )
        ON CONFLICT (facility_id, client_id) DO UPDATE SET
          last_name = EXCLUDED.last_name, first_name = EXCLUDED.first_name,
          client_tx_status = EXCLUDED.client_tx_status, treatment_type = EXCLUDED.treatment_type,
          updated_at = NOW()
        RETURNING id
      `, [
        providerId, cpd.facility_id, cpd.client_id, cpd.client_medicaid_id,
        cpd.last_name, cpd.first_name, cpd.middle_name, cpd.last_name_at_birth,
        cpd.suffix, cpd.aliases, cpd.date_of_birth, cpd.ssn,
        cpd.county_of_residence, cpd.county_of_responsibility, cpd.zip_code_of_residence,
        cpd.gender_identity, cpd.gender_identity_specified, cpd.marital_status,
        cpd.primary_race_ethnicity, cpd.open_race_ethnicity, cpd.race_ethnicity_identity,
        cpd.other_specified_race_ethnicity, cpd.veteran, cpd.client_tx_status,
        cpd.competitive_employment, cpd.living_arrangement, cpd.date_changed_living_arrangement,
        cpd.assessment_screening_date, cpd.screening_time, cpd.treatment_type,
      ]);
      const cpId = cpdResult.rows[0].id;
      counts.total_cpd++;

      const bhd = buildBHD(rec, cpId);
      await query(`
        INSERT INTO behavioral_health_data (
          client_profile_id, sid_number, odl_oi_number, state_of_residence,
          tribal_affiliation, bh_date_of_admission, total_dependents, child_dependents,
          treatment_plan_indicators, source_of_income, estimated_gross_monthly_income,
          legal_status, referred_from, referred_to, primary_health_insurance,
          expected_source_of_payment, tobacco_use, pregnant, arrests_past_month,
          total_arrests, total_duii_arrests, peer_delivered_services, years_of_education,
          diagnosis, gaf_score, bh_discharge_date, last_seen_date,
          substance_use_reported, last_date_substance_use, treatment_service_setting,
          treatment_type_code, service_elements, rendering_provider_id,
          community_restoration_start, community_restoration_end, duii_service_type
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
          $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28,
          $29, $30, $31, $32, $33, $34, $35, $36
        )
      `, [
        bhd.client_profile_id, bhd.sid_number, bhd.odl_oi_number,
        bhd.state_of_residence, bhd.tribal_affiliation, bhd.bh_date_of_admission,
        bhd.total_dependents, bhd.child_dependents, bhd.treatment_plan_indicators,
        bhd.source_of_income, bhd.estimated_gross_monthly_income, bhd.legal_status,
        bhd.referred_from, bhd.referred_to, bhd.primary_health_insurance,
        bhd.expected_source_of_payment, bhd.tobacco_use, bhd.pregnant,
        bhd.arrests_past_month, bhd.total_arrests, bhd.total_duii_arrests,
        bhd.peer_delivered_services, bhd.years_of_education, bhd.diagnosis,
        bhd.gaf_score, bhd.bh_discharge_date, bhd.last_seen_date,
        bhd.substance_use_reported, bhd.last_date_substance_use,
        bhd.treatment_service_setting, bhd.treatment_type_code, bhd.service_elements,
        bhd.rendering_provider_id, bhd.community_restoration_start,
        bhd.community_restoration_end, bhd.duii_service_type,
      ]);
      counts.total_bhd++;

      const add = buildADD(rec, cpId);
      await query(`
        INSERT INTO addiction_details (
          client_profile_id, substance_problems, addiction_assessed_loc,
          addiction_current_loc, frequency_self_help, positive_tests,
          children_in_residential, duii_completion_date, sud_discharge_date,
          client_last_contact_sud, sud_admission_date, sud_treatment_status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      `, [
        add.client_profile_id, add.substance_problems, add.addiction_assessed_loc,
        add.addiction_current_loc, add.frequency_self_help, add.positive_tests,
        add.children_in_residential, add.duii_completion_date, add.sud_discharge_date,
        add.client_last_contact_sud, add.sud_admission_date, add.sud_treatment_status,
      ]);
      counts.total_add++;
      counts.co_occurring++;
    }

    // -----------------------------------------------
    // 4. Mental Health Crisis (10)
    //    CPD + MCD — different danger levels, places of service
    // -----------------------------------------------
    for (let i = 0; i < 10; i++) {
      clientNum++;
      txNum++;
      const rec: ClientRecord = {
        clientNum,
        txNum,
        treatmentType: 'crisis',
        txStatus: pick(TX_STATUS_ACTIVE),
        county: pick(OR_COUNTIES),
        diagBH: pick(BH_DIAGNOSES),
        diagSUD: null,
      };

      const cpd = buildCPD(rec);
      const cpdResult = await query(`
        INSERT INTO client_profiles (
          provider_id, facility_id, client_id, client_medicaid_id,
          last_name, first_name, middle_name, last_name_at_birth, suffix, aliases,
          date_of_birth, ssn, county_of_residence, county_of_responsibility,
          zip_code_of_residence, gender_identity, gender_identity_specified,
          marital_status, primary_race_ethnicity, open_race_ethnicity,
          race_ethnicity_identity, other_specified_race_ethnicity, veteran,
          client_tx_status, competitive_employment, living_arrangement,
          date_changed_living_arrangement, assessment_screening_date,
          screening_time, treatment_type
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
          $21, $22, $23, $24, $25, $26, $27, $28, $29, $30
        )
        ON CONFLICT (facility_id, client_id) DO UPDATE SET
          last_name = EXCLUDED.last_name, first_name = EXCLUDED.first_name,
          client_tx_status = EXCLUDED.client_tx_status, treatment_type = EXCLUDED.treatment_type,
          updated_at = NOW()
        RETURNING id
      `, [
        providerId, cpd.facility_id, cpd.client_id, cpd.client_medicaid_id,
        cpd.last_name, cpd.first_name, cpd.middle_name, cpd.last_name_at_birth,
        cpd.suffix, cpd.aliases, cpd.date_of_birth, cpd.ssn,
        cpd.county_of_residence, cpd.county_of_responsibility, cpd.zip_code_of_residence,
        cpd.gender_identity, cpd.gender_identity_specified, cpd.marital_status,
        cpd.primary_race_ethnicity, cpd.open_race_ethnicity, cpd.race_ethnicity_identity,
        cpd.other_specified_race_ethnicity, cpd.veteran, cpd.client_tx_status,
        cpd.competitive_employment, cpd.living_arrangement, cpd.date_changed_living_arrangement,
        cpd.assessment_screening_date, cpd.screening_time, cpd.treatment_type,
      ]);
      const cpId = cpdResult.rows[0].id;
      counts.total_cpd++;

      const mcd = buildMCD(rec, cpId);
      await query(`
        INSERT INTO mental_health_crises (
          client_profile_id, legal_status, referred_from, referred_to,
          primary_health_insurance, date_of_service, place_of_service,
          diagnosis, time_of_service, danger_suicide, danger_self_harm,
          danger_others, danger_property
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      `, [
        mcd.client_profile_id, mcd.legal_status, mcd.referred_from, mcd.referred_to,
        mcd.primary_health_insurance, mcd.date_of_service, mcd.place_of_service,
        mcd.diagnosis, mcd.time_of_service, mcd.danger_suicide, mcd.danger_self_harm,
        mcd.danger_others, mcd.danger_property,
      ]);
      counts.total_mcd++;
      counts.crisis++;
    }

    // -----------------------------------------------
    // 5. Mobile Crisis (5)
    //    CPD + MCD + MOB — dispatch scenarios
    // -----------------------------------------------
    for (let i = 0; i < 5; i++) {
      clientNum++;
      txNum++;
      const rec: ClientRecord = {
        clientNum,
        txNum,
        treatmentType: 'mobile_crisis',
        txStatus: pick(TX_STATUS_ACTIVE),
        county: pick(OR_COUNTIES),
        diagBH: pick(BH_DIAGNOSES),
        diagSUD: null,
      };

      const cpd = buildCPD(rec);
      const cpdResult = await query(`
        INSERT INTO client_profiles (
          provider_id, facility_id, client_id, client_medicaid_id,
          last_name, first_name, middle_name, last_name_at_birth, suffix, aliases,
          date_of_birth, ssn, county_of_residence, county_of_responsibility,
          zip_code_of_residence, gender_identity, gender_identity_specified,
          marital_status, primary_race_ethnicity, open_race_ethnicity,
          race_ethnicity_identity, other_specified_race_ethnicity, veteran,
          client_tx_status, competitive_employment, living_arrangement,
          date_changed_living_arrangement, assessment_screening_date,
          screening_time, treatment_type
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
          $21, $22, $23, $24, $25, $26, $27, $28, $29, $30
        )
        ON CONFLICT (facility_id, client_id) DO UPDATE SET
          last_name = EXCLUDED.last_name, first_name = EXCLUDED.first_name,
          client_tx_status = EXCLUDED.client_tx_status, treatment_type = EXCLUDED.treatment_type,
          updated_at = NOW()
        RETURNING id
      `, [
        providerId, cpd.facility_id, cpd.client_id, cpd.client_medicaid_id,
        cpd.last_name, cpd.first_name, cpd.middle_name, cpd.last_name_at_birth,
        cpd.suffix, cpd.aliases, cpd.date_of_birth, cpd.ssn,
        cpd.county_of_residence, cpd.county_of_responsibility, cpd.zip_code_of_residence,
        cpd.gender_identity, cpd.gender_identity_specified, cpd.marital_status,
        cpd.primary_race_ethnicity, cpd.open_race_ethnicity, cpd.race_ethnicity_identity,
        cpd.other_specified_race_ethnicity, cpd.veteran, cpd.client_tx_status,
        cpd.competitive_employment, cpd.living_arrangement, cpd.date_changed_living_arrangement,
        cpd.assessment_screening_date, cpd.screening_time, cpd.treatment_type,
      ]);
      const cpId = cpdResult.rows[0].id;
      counts.total_cpd++;

      // MCD record for the crisis
      const mcd = buildMCD(rec, cpId);
      await query(`
        INSERT INTO mental_health_crises (
          client_profile_id, legal_status, referred_from, referred_to,
          primary_health_insurance, date_of_service, place_of_service,
          diagnosis, time_of_service, danger_suicide, danger_self_harm,
          danger_others, danger_property
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      `, [
        mcd.client_profile_id, mcd.legal_status, mcd.referred_from, mcd.referred_to,
        mcd.primary_health_insurance, mcd.date_of_service, mcd.place_of_service,
        mcd.diagnosis, mcd.time_of_service, mcd.danger_suicide, mcd.danger_self_harm,
        mcd.danger_others, mcd.danger_property,
      ]);
      counts.total_mcd++;

      // MOB record for mobile dispatch
      const mob = buildMOB(rec, cpId);
      await query(`
        INSERT INTO mobile_crises (
          client_profile_id, known_idd, caller_requesting_dispatch, caller_specified,
          response_location_zip, dispatch_location, responder, reason_for_dispatch,
          date_received_call, time_received_call, dispatch_date, dispatch_time,
          date_arrived, time_arrived, date_departure, time_departure,
          ert_checkin_completed, ert_checkin_not_completed_reason
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
      `, [
        mob.client_profile_id, mob.known_idd, mob.caller_requesting_dispatch,
        mob.caller_specified, mob.response_location_zip, mob.dispatch_location,
        mob.responder, mob.reason_for_dispatch, mob.date_received_call,
        mob.time_received_call, mob.dispatch_date, mob.dispatch_time,
        mob.date_arrived, mob.time_arrived, mob.date_departure, mob.time_departure,
        mob.ert_checkin_completed, mob.ert_checkin_not_completed_reason,
      ]);
      counts.total_mob++;
      counts.mobile_crisis++;
    }

    // -----------------------------------------------
    // 6. Involuntary Service (5)
    //    CPD + INS — petitions, hearings, commitments
    // -----------------------------------------------
    for (let i = 0; i < 5; i++) {
      clientNum++;
      txNum++;
      const rec: ClientRecord = {
        clientNum,
        txNum,
        treatmentType: 'involuntary',
        txStatus: pick(TX_STATUS_ACTIVE),
        county: pick(OR_COUNTIES),
        diagBH: pick(BH_DIAGNOSES),
        diagSUD: null,
      };

      const cpd = buildCPD(rec);
      const cpdResult = await query(`
        INSERT INTO client_profiles (
          provider_id, facility_id, client_id, client_medicaid_id,
          last_name, first_name, middle_name, last_name_at_birth, suffix, aliases,
          date_of_birth, ssn, county_of_residence, county_of_responsibility,
          zip_code_of_residence, gender_identity, gender_identity_specified,
          marital_status, primary_race_ethnicity, open_race_ethnicity,
          race_ethnicity_identity, other_specified_race_ethnicity, veteran,
          client_tx_status, competitive_employment, living_arrangement,
          date_changed_living_arrangement, assessment_screening_date,
          screening_time, treatment_type
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
          $21, $22, $23, $24, $25, $26, $27, $28, $29, $30
        )
        ON CONFLICT (facility_id, client_id) DO UPDATE SET
          last_name = EXCLUDED.last_name, first_name = EXCLUDED.first_name,
          client_tx_status = EXCLUDED.client_tx_status, treatment_type = EXCLUDED.treatment_type,
          updated_at = NOW()
        RETURNING id
      `, [
        providerId, cpd.facility_id, cpd.client_id, cpd.client_medicaid_id,
        cpd.last_name, cpd.first_name, cpd.middle_name, cpd.last_name_at_birth,
        cpd.suffix, cpd.aliases, cpd.date_of_birth, cpd.ssn,
        cpd.county_of_residence, cpd.county_of_responsibility, cpd.zip_code_of_residence,
        cpd.gender_identity, cpd.gender_identity_specified, cpd.marital_status,
        cpd.primary_race_ethnicity, cpd.open_race_ethnicity, cpd.race_ethnicity_identity,
        cpd.other_specified_race_ethnicity, cpd.veteran, cpd.client_tx_status,
        cpd.competitive_employment, cpd.living_arrangement, cpd.date_changed_living_arrangement,
        cpd.assessment_screening_date, cpd.screening_time, cpd.treatment_type,
      ]);
      const cpId = cpdResult.rows[0].id;
      counts.total_cpd++;

      const ins = buildINS(rec, cpId);
      await query(`
        INSERT INTO involuntary_services (
          client_profile_id, service_status, type_of_petition, date_of_petition,
          hearing_recommended, reason_for_hearing, date_of_commitment,
          disposition_by_judge, commitment_period, county_case_number
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `, [
        ins.client_profile_id, ins.service_status, ins.type_of_petition,
        ins.date_of_petition, ins.hearing_recommended, ins.reason_for_hearing,
        ins.date_of_commitment, ins.disposition_by_judge, ins.commitment_period,
        ins.county_case_number,
      ]);
      counts.total_ins++;
      counts.involuntary++;
    }

    // -----------------------------------------------
    // 7. Assessment Only (10)
    //    CPD only — assessments without treatment episodes
    // -----------------------------------------------
    for (let i = 0; i < 10; i++) {
      clientNum++;
      txNum++;
      const rec: ClientRecord = {
        clientNum,
        txNum,
        treatmentType: 'assessment',
        txStatus: pick(['04', '10']), // Admitted/Initial or Administratively Closed
        county: pick(OR_COUNTIES),
        diagBH: null,
        diagSUD: null,
      };

      const cpd = buildCPD(rec);
      await query(`
        INSERT INTO client_profiles (
          provider_id, facility_id, client_id, client_medicaid_id,
          last_name, first_name, middle_name, last_name_at_birth, suffix, aliases,
          date_of_birth, ssn, county_of_residence, county_of_responsibility,
          zip_code_of_residence, gender_identity, gender_identity_specified,
          marital_status, primary_race_ethnicity, open_race_ethnicity,
          race_ethnicity_identity, other_specified_race_ethnicity, veteran,
          client_tx_status, competitive_employment, living_arrangement,
          date_changed_living_arrangement, assessment_screening_date,
          screening_time, treatment_type
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
          $21, $22, $23, $24, $25, $26, $27, $28, $29, $30
        )
        ON CONFLICT (facility_id, client_id) DO UPDATE SET
          last_name = EXCLUDED.last_name, first_name = EXCLUDED.first_name,
          client_tx_status = EXCLUDED.client_tx_status, treatment_type = EXCLUDED.treatment_type,
          updated_at = NOW()
        RETURNING id
      `, [
        providerId, cpd.facility_id, cpd.client_id, cpd.client_medicaid_id,
        cpd.last_name, cpd.first_name, cpd.middle_name, cpd.last_name_at_birth,
        cpd.suffix, cpd.aliases, cpd.date_of_birth, cpd.ssn,
        cpd.county_of_residence, cpd.county_of_responsibility, cpd.zip_code_of_residence,
        cpd.gender_identity, cpd.gender_identity_specified, cpd.marital_status,
        cpd.primary_race_ethnicity, cpd.open_race_ethnicity, cpd.race_ethnicity_identity,
        cpd.other_specified_race_ethnicity, cpd.veteran, cpd.client_tx_status,
        cpd.competitive_employment, cpd.living_arrangement, cpd.date_changed_living_arrangement,
        cpd.assessment_screening_date, cpd.screening_time, cpd.treatment_type,
      ]);
      counts.total_cpd++;
      counts.assessment_only++;
    }

    // -----------------------------------------------
    // 8. Non-Medicaid Service records (10)
    //    NMS — SERVICE file testing
    // -----------------------------------------------
    for (let i = 0; i < 10; i++) {
      txNum++;
      const nms = buildNMS(txNum);
      await query(`
        INSERT INTO non_medicaid_services (
          provider_id, facility_id, service_transaction_id, client_id,
          service_date, procedure_code, modifiers, diagnosis,
          units, charges, revenue_code, service_element,
          rendering_provider_id, is_cfaa_funded
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      `, [
        providerId, nms.facility_id, nms.service_transaction_id, nms.client_id,
        nms.service_date, nms.procedure_code, nms.modifiers, nms.diagnosis,
        nms.units, nms.charges, nms.revenue_code, nms.service_element,
        nms.rendering_provider_id, nms.is_cfaa_funded,
      ]);
      counts.total_nms++;
      counts.nms++;
    }

    const totalTransactions = counts.total_cpd + counts.total_nms;

    return NextResponse.json({
      status: 'success',
      message: `OHA certification test data seeded: ${totalTransactions} total transactions`,
      facility_id: FACILITY_ID,
      transaction_id_range: `CERT-000001 through CERT-${pad(txNum, 6)}`,
      counts,
      summary: {
        total_transactions: totalTransactions,
        status_file_records: counts.total_cpd,
        service_file_records: counts.total_nms,
        breakdown: {
          behavioral_health: `${counts.behavioral_health} (CPD + BHD)`,
          sud: `${counts.sud} (CPD + BHD + ADD)`,
          co_occurring: `${counts.co_occurring} (CPD + BHD + ADD)`,
          crisis: `${counts.crisis} (CPD + MCD)`,
          mobile_crisis: `${counts.mobile_crisis} (CPD + MCD + MOB)`,
          involuntary: `${counts.involuntary} (CPD + INS)`,
          assessment_only: `${counts.assessment_only} (CPD only)`,
          nms: `${counts.nms} (NMS)`,
        },
      },
    });

  } catch (error) {
    console.error('Seed-cert error:', error);
    return NextResponse.json(
      { error: 'Certification seed failed', detail: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
