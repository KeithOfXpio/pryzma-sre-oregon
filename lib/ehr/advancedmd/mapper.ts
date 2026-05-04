// AdvancedMD → ROADS Field Mapper
// Pure functions: AMD API responses → ROADS segment payloads
// No side effects, no API calls, no database access

import type { TreatmentType } from '@/lib/types';
import type {
  AmdDemographics,
  AmdProblem,
  AmdNote,
  AmdMedication,
  AmdInsurance,
} from './client';

// ============================================
// Code Mapping Tables
// ============================================

/** AMD marital status codes → ROADS marital status values */
const AMD_MARITAL_TO_ROADS: Record<string, string> = {
  '1': 'Never Married',
  '2': 'Now Married',
  '3': 'Divorced',
  '4': 'Widowed',
  '5': 'Separated',
  '6': 'Now Married',        // Domestic Partner → closest ROADS equivalent
  '9': 'Unknown',
};

/** AMD sex codes → ROADS gender identity codes */
const AMD_SEX_TO_ROADS_GENDER: Record<string, string> = {
  'M': '01',   // Man
  'F': '02',   // Woman
  'U': '97',   // Unknown
};

/** AMD race IDs → ROADS primary race/ethnicity codes */
const AMD_RACE_TO_ROADS: Record<string, string> = {
  '1': '04',   // White
  '2': '02',   // Black/African American
  '3': '06',   // Asian
  '4': '01',   // American Indian/Alaska Native
  '5': '05',   // Native Hawaiian/Pacific Islander
  '6': '47',   // Other
};

/** AMD ethnicity IDs → ROADS ethnicity codes */
const AMD_ETHNICITY_TO_ROADS: Record<string, string> = {
  '1': '03',   // Hispanic/Latino
  '2': '04',   // Not Hispanic/Latino
};

/** AMD insurance carrier code prefixes → ROADS insurance category codes */
const AMD_INSURANCE_TO_ROADS: Record<string, string> = {
  'MC': '3',    // Medicare
  'MD': '4',    // Medicaid/OHP
  'OHP': '4',   // Oregon Health Plan
  'BC': '2',    // BlueCross → Private Insurance
  'SP': '1',    // Self Pay
  'WC': '9',    // Workers Comp → Other
};

/** MAT medication name patterns for detecting medication-assisted treatment */
const MAT_DRUG_PATTERNS = [
  'buprenorphine', 'suboxone', 'sublocade', 'zubsolv',
  'naltrexone', 'vivitrol', 'revia',
  'methadone',
  'naloxone',
];

/**
 * Oregon 5-digit ZIP → 2-digit county code lookup.
 * Covers major population centers (~90%+ of Oregon population).
 * Unknown ZIPs return null — flagged for manual county entry.
 */
const OR_ZIP_TO_COUNTY: Record<string, string> = {
  // Portland / Multnomah (51)
  '97201': '51', '97202': '51', '97203': '51', '97204': '51', '97205': '51',
  '97206': '51', '97209': '51', '97210': '51', '97211': '51', '97212': '51',
  '97213': '51', '97214': '51', '97215': '51', '97216': '51', '97217': '51',
  '97218': '51', '97219': '51', '97220': '51', '97221': '51', '97230': '51',
  '97231': '51', '97232': '51', '97233': '51', '97236': '51', '97239': '51',
  '97266': '51',
  // Clackamas (05)
  '97015': '05', '97027': '05', '97034': '05', '97035': '05', '97036': '05',
  '97038': '05', '97042': '05', '97045': '05', '97049': '05', '97055': '05',
  '97067': '05', '97068': '05', '97070': '05', '97086': '05', '97089': '05',
  '97222': '05', '97267': '05',
  // Washington (67)
  '97005': '67', '97006': '67', '97007': '67', '97008': '67', '97062': '67',
  '97106': '67', '97113': '67', '97116': '67', '97123': '67', '97124': '67',
  '97125': '67', '97133': '67', '97140': '67', '97223': '67', '97224': '67',
  '97225': '67', '97229': '67',
  // Lane / Eugene (39)
  '97401': '39', '97402': '39', '97403': '39', '97404': '39', '97405': '39',
  '97408': '39', '97424': '39', '97426': '39', '97431': '39', '97440': '39',
  '97448': '39', '97452': '39', '97454': '39', '97455': '39', '97477': '39',
  '97478': '39', '97487': '39',
  // Marion / Salem (47)
  '97301': '47', '97302': '47', '97303': '47', '97304': '47', '97305': '47',
  '97306': '47', '97307': '47', '97310': '47', '97317': '47', '97325': '47',
  '97346': '47', '97350': '47', '97352': '47', '97362': '47', '97375': '47',
  '97381': '47', '97383': '47', '97385': '47', '97392': '47',
  // Jackson / Medford (29)
  '97501': '29', '97502': '29', '97503': '29', '97504': '29', '97520': '29',
  '97522': '29', '97524': '29', '97525': '29', '97530': '29', '97535': '29',
  '97540': '29',
  // Deschutes / Bend (17)
  '97701': '17', '97702': '17', '97703': '17', '97707': '17', '97708': '17',
  '97709': '17', '97756': '17', '97759': '17',
  // Linn / Albany (43)
  '97321': '43', '97322': '43', '97327': '43', '97335': '43', '97348': '43',
  '97355': '43', '97358': '43', '97360': '43', '97374': '43', '97386': '43',
  // Douglas / Roseburg (19)
  '97420': '19', '97432': '19', '97439': '19', '97442': '19', '97457': '19',
  '97459': '19', '97462': '19', '97470': '19', '97471': '19', '97479': '19',
  // Yamhill (71)
  '97101': '71', '97111': '71', '97114': '71', '97115': '71', '97127': '71',
  '97128': '71', '97132': '71', '97148': '71',
  // Polk (53)
  '97338': '53', '97344': '53', '97347': '53', '97351': '53',
  '97361': '53', '97371': '53', '97396': '53',
  // Josephine / Grants Pass (33)
  '97526': '33', '97527': '33', '97528': '33', '97531': '33', '97532': '33',
  '97534': '33', '97537': '33', '97538': '33', '97544': '33',
  // Benton / Corvallis (03)
  '97330': '03', '97331': '03', '97333': '03', '97339': '03', '97370': '03',
  // Klamath Falls (35)
  '97601': '35', '97602': '35', '97603': '35', '97621': '35', '97624': '35',
  '97627': '35', '97632': '35', '97633': '35',
  // Umatilla / Pendleton (59)
  '97801': '59', '97810': '59', '97813': '59', '97826': '59', '97838': '59',
  '97850': '59', '97862': '59', '97868': '59', '97882': '59',
  // Coos / Coos Bay (15)
  '97411': '15', '97414': '15', '97423': '15', '97449': '15',
  '97458': '15', '97466': '15',
  // Lincoln (41)
  '97341': '41', '97364': '41', '97365': '41', '97366': '41', '97367': '41',
  '97368': '41', '97369': '41', '97376': '41', '97380': '41', '97388': '41',
  '97394': '41',
  // Columbia (09)
  '97018': '09', '97048': '09', '97051': '09', '97053': '09', '97054': '09',
  '97056': '09', '97064': '09',
  // Tillamook (57)
  '97107': '57', '97108': '57', '97112': '57', '97118': '57', '97122': '57',
  '97130': '57', '97131': '57', '97134': '57', '97135': '57', '97136': '57',
  '97141': '57', '97143': '57', '97144': '57', '97145': '57', '97149': '57',
  // Wasco / The Dalles (65)
  '97021': '65', '97037': '65', '97040': '65', '97057': '65', '97058': '65',
  '97063': '65',
  // Crook / Prineville (13)
  '97754': '13', '97760': '13',
  // Jefferson / Madras (31)
  '97741': '31', '97761': '31',
  // Hood River (27)
  '97014': '27', '97031': '27', '97041': '27', '97044': '27',
  // Curry (16)
  '97415': '16', '97444': '16', '97450': '16', '97465': '16',
  // Malheur / Ontario (45)
  '97907': '45', '97913': '45', '97914': '45', '97918': '45',
  // Union / La Grande (61)
  '97828': '61', '97841': '61', '97867': '61',
  // Clatsop / Astoria (07)
  '97103': '07', '97110': '07', '97121': '07', '97138': '07', '97146': '07',
};

// ============================================
// Date Conversion
// ============================================

/**
 * Convert AMD date format (mm/dd/yyyy) to ROADS format (CCYYMMDD).
 * Returns empty string if input is invalid or empty.
 */
function amdDateToRoads(amdDate: string | undefined): string {
  if (!amdDate) return '';
  // Handle mm/dd/yyyy
  const parts = amdDate.split('/');
  if (parts.length === 3) {
    const [month, day, year] = parts;
    return `${year}${month.padStart(2, '0')}${day.padStart(2, '0')}`;
  }
  // Handle ISO dates (yyyy-mm-dd)
  const isoParts = amdDate.split('-');
  if (isoParts.length === 3) {
    return `${isoParts[0]}${isoParts[1].padStart(2, '0')}${isoParts[2].padStart(2, '0')}`;
  }
  return '';
}

// ============================================
// Helper: Extract note field values
// ============================================

function findNoteFieldValue(notes: AmdNote[], fieldName: string): string | undefined {
  const lowerTarget = fieldName.toLowerCase();
  for (const note of notes) {
    for (const page of note.pages) {
      for (const field of page.fields) {
        if (field.fieldname.toLowerCase() === lowerTarget && field.value) {
          return field.value;
        }
      }
    }
  }
  return undefined;
}

function findNoteFieldValues(notes: AmdNote[], fieldNamePattern: RegExp): Array<{ fieldname: string; value: string }> {
  const matches: Array<{ fieldname: string; value: string }> = [];
  for (const note of notes) {
    for (const page of note.pages) {
      for (const field of page.fields) {
        if (fieldNamePattern.test(field.fieldname) && field.value) {
          matches.push({ fieldname: field.fieldname, value: field.value });
        }
      }
    }
  }
  return matches;
}

// ============================================
// Insurance Mapping Helper
// ============================================

function mapInsuranceToRoads(insurance?: AmdInsurance[]): string | null {
  if (!insurance || insurance.length === 0) return null;
  // Find first active insurance
  const active = insurance.find(i => i.active === '1') || insurance[0];
  const code = active.carcode?.toUpperCase() || '';
  const name = active.carname?.toUpperCase() || '';

  // Check code prefixes first
  for (const [prefix, roadsCode] of Object.entries(AMD_INSURANCE_TO_ROADS)) {
    if (code.startsWith(prefix)) return roadsCode;
  }
  // Check name patterns
  if (name.includes('MEDICARE')) return '3';
  if (name.includes('MEDICAID') || name.includes('OHP') || name.includes('OREGON HEALTH PLAN')) return '4';
  if (name.includes('BLUE CROSS') || name.includes('AETNA') || name.includes('UNITED') || name.includes('CIGNA')) return '2';
  if (name.includes('SELF') || name.includes('CASH')) return '1';

  return '97'; // Unknown
}

// ============================================
// mapPatientToCpd
// ============================================

export interface CpdPayload {
  facility_id: string;
  transaction_id: string;
  client_id: string;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  date_of_birth: string;
  ssn: string | null;
  gender_identity: string;
  gender_identity_specified: string | null;
  marital_status: string;
  primary_race_ethnicity: string;
  zip_code_of_residence: string | null;
  county_of_residence: string | null;
  county_of_responsibility: string | null;
  client_tx_status: string | null;
  competitive_employment: string | null;
  living_arrangement: string | null;
  veteran: string | null;
}

/**
 * Derive client_tx_status (CPD field 27) from program admission/discharge signals.
 *
 * client_tx_status is patient-level — a single value covering the patient's
 * overall treatment standing — not program-level. For co-occurring patients
 * (BH + SUD), closing one program does NOT close the patient: the status only
 * flips to 'Tx Completed' when ALL programs they're enrolled in have ended.
 *
 * Logic:
 *   - At least one program admitted, no discharge anywhere       → 01 Active
 *   - One program discharged, another still admitted (no exit)   → 01 Active
 *     (clinically the patient is still in care)
 *   - All admitted programs are discharged                       → 03 Tx Completed
 *   - No program signal at all                                   → null
 *     (caller leaves field null; Pryzma's required validation forces EHR
 *      capture before next batch — no fabrication)
 *
 * Per OHA EDI Spec v1.52 p.13/15, the first transaction MUST be admission (01),
 * and a closed/inactive STATUS is required before re-admission. This helper is
 * the only place that decides the code from program dates — explicit chart
 * captures (e.g. crisis 02, transfer 07, AMA 05) override at the orchestrator.
 */
export function deriveClientTxStatus(
  bhAdmissionDate: string | null,
  bhDischargeDate: string | null,
  sudAdmissionDate?: string | null,
  sudDischargeDate?: string | null,
): string | null {
  const programs = [
    { admission: bhAdmissionDate, discharge: bhDischargeDate },
    { admission: sudAdmissionDate, discharge: sudDischargeDate },
  ].filter(p => p.admission);  // only consider programs the patient was admitted to

  if (programs.length === 0) return null;  // no signal anywhere — EHR must provide

  const allDischarged = programs.every(p => !!p.discharge);
  if (allDischarged) return '03';            // every program ended → Tx Completed

  return '01';                               // at least one program still active
}

/**
 * Map AMD demographics to a ROADS CPD payload.
 *
 * Fields without an AMD demographics source are returned as null. The orchestrator
 * is responsible for overriding them from richer signals (e.g., BHD dates for
 * client_tx_status), and Pryzma's required-field validation ensures the EHR
 * captures the rest (competitive_employment, living_arrangement, veteran) at
 * data-entry time. Pryzma owns the spec rules; EHRs own the capture.
 */
export function mapPatientToCpd(patient: AmdDemographics, facilityId: string): CpdPayload {
  const zip5 = patient.address?.zip ? patient.address.zip.substring(0, 5) : null;
  // ZIP → county auto-derivation covers the most populous OR ZIPs but is not
  // exhaustive. When a ZIP doesn't resolve, county stays null so Pryzma's
  // required-county validation rejects the record and surfaces it on the
  // /intake-errors page. The operator can correct the county directly in the
  // EHR (which has a county dropdown) and re-sync. Don't guess on behalf of
  // the clinician — county can affect billing district and is not derivable.
  const countyCode = zip5 ? (OR_ZIP_TO_COUNTY[zip5] || null) : null;
  if (zip5 && !countyCode) {
    // eslint-disable-next-line no-console
    console.warn(`[AMD mapper] No county mapping for ZIP ${zip5} (patient ${patient.id}). EHR must provide county directly.`);
  }

  // Gender: use genderidentity field if present, fall back to sex mapping
  let genderCode = AMD_SEX_TO_ROADS_GENDER[patient.sex] || '97';
  let genderSpecified: string | null = null;
  if (patient.genderidentity && patient.genderidentity !== '') {
    // AMD genderidentity overrides sex-based mapping
    genderSpecified = patient.genderidentityother || null;
    // If AMD provides a specific gender identity code, map it
    if (patient.genderidentity === 'TM') genderCode = '04'; // Transgender man
    else if (patient.genderidentity === 'TF') genderCode = '03'; // Transgender woman
    else if (patient.genderidentity === 'NB') genderCode = '05'; // Non-binary
    else if (patient.genderidentity === 'OT') genderCode = '97'; // Other/specified
  }

  // Race: combine race and ethnicity
  const raceCode = patient.races ? (AMD_RACE_TO_ROADS[patient.races] || '47') : '47';
  const ethnicityCode = patient.ethnicityid ? (AMD_ETHNICITY_TO_ROADS[patient.ethnicityid] || raceCode) : raceCode;
  // If Hispanic/Latino ethnicity, use that as primary
  const primaryRaceEthnicity = patient.ethnicityid === '1' ? '03' : ethnicityCode !== raceCode ? raceCode : raceCode;

  const timestamp = Date.now().toString(36);
  const patientId = patient.id || patient.chartnumber || 'UNK';

  return {
    facility_id: facilityId,
    transaction_id: `AMD-${facilityId}-${patientId}-${timestamp}`,
    client_id: patient.chartnumber || patient.id,
    last_name: patient.lastname,
    first_name: patient.firstname,
    middle_name: patient.middlename || null,
    date_of_birth: amdDateToRoads(patient.dob),
    ssn: patient.ssn ? patient.ssn.replace(/[-\s]/g, '') : null,
    gender_identity: genderCode,
    gender_identity_specified: genderSpecified,
    marital_status: patient.maritalstatus ? (AMD_MARITAL_TO_ROADS[patient.maritalstatus] || 'Unknown') : 'Unknown',
    primary_race_ethnicity: primaryRaceEthnicity,
    zip_code_of_residence: zip5,
    county_of_residence: countyCode,
    county_of_responsibility: countyCode,
    // EHR-required fields (no AMD demographics source). Left null on purpose so
    // Pryzma's required-field validation rejects the record and the EHR is
    // forced to capture them — either via chart workflow or note-template parsing.
    // The orchestrator (sync.ts) overrides client_tx_status post-BHD-mapping.
    client_tx_status: null,
    competitive_employment: null,
    living_arrangement: null,
    veteran: null,
  };
}

// ============================================
// mapProblemsToBhd
// ============================================

export interface BhdPayload {
  diagnosis: string | null;
  gaf_score: number | null;
  tobacco_use: string | null;
  pregnant: string | null;
  bh_date_of_admission: string | null;
  treatment_service_setting: string | null;
  primary_health_insurance: string | null;
  referred_from: string | null;
  referred_to: string | null;
  // Fields with no AMD source
  source_of_income: null;
  estimated_gross_monthly_income: null;
  legal_status: null;
  expected_source_of_payment: null;
  years_of_education: null;
  peer_delivered_services: null;
  treatment_type_code: null;
  service_elements: null;
  community_restoration_start: null;
  community_restoration_end: null;
  duii_service_type: null;
  substance_use_reported: string | null;
  last_date_substance_use: null;
}

/**
 * Map AMD problems and notes to a ROADS BHD payload.
 * Returns null if no behavioral health diagnoses (F-codes) are found.
 */
export function mapProblemsToBhd(
  problems: AmdProblem[],
  notes: AmdNote[],
  insurance?: AmdInsurance[],
): BhdPayload | null {
  // Filter to current ICD-10 problems only
  const currentIcd10 = problems.filter(
    p => p.Status === 'Current' && p.DiagnosisCodeSet === '10'
  );

  // Check for behavioral health diagnoses (F-codes)
  const bhDiagnoses = currentIcd10.filter(p => p.DiagnosisCode.startsWith('F'));
  if (bhDiagnoses.length === 0) return null;

  // Pipe-delimit diagnosis codes
  const diagnosisCodes = currentIcd10.map(p => p.DiagnosisCode).join('|');

  // Extract fields from notes
  const gafRaw = findNoteFieldValue(notes, 'GAF') || findNoteFieldValue(notes, 'Global Assessment');
  const gafScore = gafRaw ? parseInt(gafRaw, 10) : null;

  const tobaccoRaw = findNoteFieldValue(notes, 'TobaccoUse');
  const tobaccoUse = tobaccoRaw ? (tobaccoRaw.toLowerCase() === 'yes' ? '1' : '2') : null;

  const pregnantRaw = findNoteFieldValue(notes, 'Pregnant');
  const pregnant = pregnantRaw ? (pregnantRaw.toLowerCase() === 'yes' ? '1' : '2') : null;

  const settingRaw = findNoteFieldValue(notes, 'TreatmentServiceSetting');

  // BH admission date: earliest current problem date
  let earliestDate = '';
  for (const p of bhDiagnoses) {
    const roadsDate = amdDateToRoads(p.ProblemDate);
    if (roadsDate && (!earliestDate || roadsDate < earliestDate)) {
      earliestDate = roadsDate;
    }
  }

  // Check for substance use reporting (any SUD F10-F19 codes)
  const hasSudCodes = currentIcd10.some(p => {
    const code = p.DiagnosisCode;
    return code >= 'F10' && code < 'F20';
  });

  return {
    diagnosis: diagnosisCodes || null,
    gaf_score: gafScore && !isNaN(gafScore) ? gafScore : null,
    tobacco_use: tobaccoUse,
    pregnant,
    bh_date_of_admission: earliestDate || null,
    treatment_service_setting: settingRaw || null,
    primary_health_insurance: mapInsuranceToRoads(insurance),
    referred_from: null,
    referred_to: null,
    // Fields with no AMD source
    source_of_income: null,
    estimated_gross_monthly_income: null,
    legal_status: null,
    expected_source_of_payment: null,
    years_of_education: null,
    peer_delivered_services: null,
    treatment_type_code: null,
    service_elements: null,
    community_restoration_start: null,
    community_restoration_end: null,
    duii_service_type: null,
    substance_use_reported: hasSudCodes ? '1' : null,
    last_date_substance_use: null,
  };
}

// ============================================
// mapToAdd
// ============================================

export interface SubstanceProblemPayload {
  substance: string;
  age_first_use: string | null;
  frequency: string | null;
  route: string | null;
  medication_assisted: string | null;
}

export interface AddPayload {
  substance_problems: SubstanceProblemPayload[];
  addiction_assessed_loc: string | null;
  addiction_current_loc: string | null;
  sud_admission_date: string | null;
  medication_assisted_any: boolean;
  // Fields with no AMD source
  frequency_self_help: null;
  positive_tests: null;
  duii_completion_date: null;
  sud_discharge_date: null;
  client_last_contact_sud: null;
  sud_treatment_status: null;
}

/**
 * Map AMD notes and medications to a ROADS ADD payload.
 * Returns null if no substance use data is found.
 */
export function mapToAdd(notes: AmdNote[], medications: AmdMedication[]): AddPayload | null {
  // Check for MAT medications
  const matMeds = medications.filter(med =>
    MAT_DRUG_PATTERNS.some(pattern =>
      med.drugname.toLowerCase().includes(pattern)
    )
  );
  const hasMAT = matMeds.length > 0;

  // Parse substance use data from note fields
  const substanceFields = findNoteFieldValues(notes, /^(PrimarySubstance|SecondarySubstance|TertiarySubstance|Substance)/i);
  const substances: SubstanceProblemPayload[] = [];

  for (const sf of substanceFields) {
    const substanceName = sf.value;
    if (!substanceName) continue;

    // Try to find associated fields (age of first use, frequency)
    const suffix = sf.fieldname.replace(/substance/i, '');
    const ageField = findNoteFieldValue(notes, `AgeFirstUse${substanceName}`) ||
                     findNoteFieldValue(notes, `AgeFirstUse${suffix}`);
    const freqField = findNoteFieldValue(notes, `Frequency${substanceName}`) ||
                      findNoteFieldValue(notes, `Frequency${suffix}`);

    // Check if this substance has a matching MAT medication
    const substLower = substanceName.toLowerCase();
    const hasMATForThis = matMeds.some(med => {
      const drugLower = med.drugname.toLowerCase();
      if (substLower.includes('opioid') || substLower.includes('heroin')) {
        return drugLower.includes('buprenorphine') || drugLower.includes('naltrexone') || drugLower.includes('methadone');
      }
      if (substLower.includes('alcohol')) {
        return drugLower.includes('naltrexone');
      }
      return false;
    });

    substances.push({
      substance: substanceName,
      age_first_use: ageField || null,
      frequency: freqField || null,
      route: null,
      medication_assisted: hasMATForThis ? '1' : null,
    });
  }

  // If no substance data found in notes and no MAT meds, return null
  if (substances.length === 0 && !hasMAT) return null;

  // If we have MAT meds but no note-based substance data, create a minimal entry
  if (substances.length === 0 && hasMAT) {
    substances.push({
      substance: 'Unknown',
      age_first_use: null,
      frequency: null,
      route: null,
      medication_assisted: '1',
    });
  }

  // Get SUD admission date from earliest note with substance data
  let sudAdmissionDate: string | null = null;
  for (const note of notes) {
    const hasSubstanceField = note.pages.some(p =>
      p.fields.some(f => /substance/i.test(f.fieldname) && f.value)
    );
    if (hasSubstanceField && note.notedatetime) {
      // Parse note datetime (mm/dd/yyyy hh:mm:ss AM/PM)
      const datePart = note.notedatetime.split(' ')[0];
      const roadsDate = amdDateToRoads(datePart);
      if (roadsDate && (!sudAdmissionDate || roadsDate < sudAdmissionDate)) {
        sudAdmissionDate = roadsDate;
      }
    }
  }

  return {
    substance_problems: substances,
    addiction_assessed_loc: null,
    addiction_current_loc: null,
    sud_admission_date: sudAdmissionDate,
    medication_assisted_any: hasMAT,
    // Fields with no AMD source
    frequency_self_help: null,
    positive_tests: null,
    duii_completion_date: null,
    sud_discharge_date: null,
    client_last_contact_sud: null,
    sud_treatment_status: null,
  };
}

// ============================================
// determineTreatmentType
// ============================================

/**
 * Determine ROADS treatment type from available mapped data.
 * BHD + ADD → co_occurring
 * ADD only → sud
 * BHD only → behavioral_health
 * Neither → assessment
 */
export function determineTreatmentType(
  bhd: BhdPayload | null,
  add: AddPayload | null,
): TreatmentType {
  if (bhd && add) return 'co_occurring';
  if (add) return 'sud';
  if (bhd) return 'behavioral_health';
  return 'assessment';
}
