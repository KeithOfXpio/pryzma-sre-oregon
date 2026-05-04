// POST /api/roads-sim/validate - ROADS Simulator: validate a STATUS flat file
// Parses asterisk-delimited segments, validates against EDI v2 rules,
// returns results.xml in OHA's format (compatible with lib/results-parser.ts)

import { NextRequest, NextResponse } from 'next/server';
import { TREATMENT_SEGMENTS, TreatmentType, SegmentType } from '@/lib/types';

// ============================================
// Valid code tables (inline for simulator — no DB dependency)
// ============================================

const VALID_GENDER_IDENTITY = new Set(['01','02','03','04','05','06','07','97','98']);
// Oregon county codes are odd-numbered 01-71 (36 counties)
const VALID_COUNTY_CODES = new Set([
  '01','03','05','07','09','11','13','15','17','19',
  '21','23','25','27','29','31','33','35','37','39',
  '41','43','45','47','49','51','53','55','57','59',
  '61','63','65','67','69','71',
]);
const VALID_TX_STATUS = new Set([
  '01','02','03','04','05','06','07','08','09','10',
  '11','12','13','14','15','16',
]);
const VALID_EMPLOYMENT = new Set(['01','02','03','04','05','06','97']);
const VALID_LIVING = new Set([
  '01','02','03','04','05','06','07','08','09','10',
  '11','12','13',
]);
const VALID_MARITAL_STATUS = new Set([
  'Never Married','Now Married','Separated','Divorced','Widowed','Unknown',
]);
const VALID_RACE_ETHNICITY = new Set([
  '01','02','03','04','05','06','07','08','09','10','11','47','97','98',
]);
const VALID_INSURANCE = new Set(['1','2','3','4','5','6','7','8','9','97']);
const VALID_TOBACCO = new Set(['Yes','No','Unknown']);
const VALID_PREGNANT = new Set(['Yes','No','Unknown','N/A']);
const VALID_ASAM_LOC = new Set(['01','02','03','04','05','06','07','08','09','OTP']);
const VALID_YES_NO_UNKNOWN = new Set(['Yes','No','Unknown']);
const VALID_SUD_TX_STATUS = new Set([
  '01','02','03','04','05','06','07','08','09','10',
  '11','12','13','14','15','16',
]);

// ============================================
// Parsing helpers
// ============================================

interface ParsedSegment {
  id: string;
  fields: string[];   // fields[0] = segment ID, fields[1] = field 2, etc.
  raw: string;
}

interface TransactionGroup {
  cpd: ParsedSegment | null;
  bhd: ParsedSegment | null;
  add: ParsedSegment | null;
  mcd: ParsedSegment | null;
  mob: ParsedSegment | null;
  ins: ParsedSegment | null;
  segments: SegmentType[];
}

interface FieldError {
  segment: string;
  field: number;
  fieldName: string;
  code: string;
  message: string;
}

function parseFile(content: string): { hdr: ParsedSegment | null; trl: ParsedSegment | null; transactions: TransactionGroup[] } {
  // Split on ~ (segment terminator), then trim whitespace/newlines
  const rawSegments = content.split('~').map(s => s.trim()).filter(Boolean);
  const segments: ParsedSegment[] = rawSegments.map(raw => {
    const fields = raw.split('*');
    return { id: fields[0], fields, raw };
  });

  let hdr: ParsedSegment | null = null;
  let trl: ParsedSegment | null = null;
  const transactions: TransactionGroup[] = [];
  let current: TransactionGroup | null = null;

  for (const seg of segments) {
    if (seg.id === 'HDR') { hdr = seg; continue; }
    if (seg.id === 'TRL') { trl = seg; continue; }

    if (seg.id === 'CPD') {
      // New transaction starts with each CPD
      if (current) transactions.push(current);
      current = { cpd: seg, bhd: null, add: null, mcd: null, mob: null, ins: null, segments: ['CPD'] };
    } else if (current) {
      const segType = seg.id as SegmentType;
      if (seg.id === 'BHD') { current.bhd = seg; current.segments.push('BHD'); }
      else if (seg.id === 'ADD') { current.add = seg; current.segments.push('ADD'); }
      else if (seg.id === 'MCD') { current.mcd = seg; current.segments.push('MCD'); }
      else if (seg.id === 'MOB') { current.mob = seg; current.segments.push('MOB'); }
      else if (seg.id === 'INS') { current.ins = seg; current.segments.push('INS'); }
      else { current.segments.push(segType); }
    }
  }
  if (current) transactions.push(current);

  return { hdr, trl, transactions };
}

// ============================================
// Validation functions
// ============================================

function validateDate(value: string): boolean {
  if (!/^\d{8}$/.test(value)) return false;
  const y = parseInt(value.substring(0, 4));
  const m = parseInt(value.substring(4, 6));
  const d = parseInt(value.substring(6, 8));
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function validateHDR(hdr: ParsedSegment): FieldError[] {
  const errors: FieldError[] = [];
  const f = hdr.fields;

  // Field 2: File type (STATUS or SERVICE) — just informational
  // Field 3: Batch number — required
  if (!f[2] || f[2].trim() === '') {
    errors.push({ segment: 'HDR', field: 2, fieldName: 'Batch Number', code: 'REQUIRED_FIELD', message: 'Batch Number is required' });
  }
  // Field 4: Submission date (CCYYMMDD)
  if (!f[3] || !validateDate(f[3])) {
    errors.push({ segment: 'HDR', field: 3, fieldName: 'Submission Date', code: 'INVALID_DATE', message: 'Submission Date must be valid CCYYMMDD format' });
  }
  // Field 5: Facility ID (up to 15 chars, required)
  if (!f[4] || f[4].trim() === '') {
    errors.push({ segment: 'HDR', field: 4, fieldName: 'Facility ID', code: 'REQUIRED_FIELD', message: 'Facility ID is required' });
  }
  // Field 6: ROADS ID
  // Field 7: Contact Name — required
  if (!f[6] || f[6].trim() === '') {
    errors.push({ segment: 'HDR', field: 6, fieldName: 'Contact Name', code: 'REQUIRED_FIELD', message: 'Contact Name is required' });
  }
  // Field 8: Contact Phone — required
  if (!f[7] || f[7].trim() === '') {
    errors.push({ segment: 'HDR', field: 7, fieldName: 'Contact Phone', code: 'REQUIRED_FIELD', message: 'Contact Phone is required' });
  }
  // Field 9: EDI Version — should be "2"
  if (f[8] && f[8].trim() !== '' && f[8].trim() !== '2') {
    errors.push({ segment: 'HDR', field: 8, fieldName: 'EDI Version', code: 'INVALID_VALUE', message: `EDI Version should be "2", got "${f[8]}"` });
  }

  return errors;
}

function validateCPD(cpd: ParsedSegment, txType: TreatmentType | null): FieldError[] {
  const errors: FieldError[] = [];
  const f = cpd.fields;
  // CPD field positions: fields[0]=CPD, fields[1]=field2 (Facility ID), etc.

  // Field 2: Facility ID (required, 15 chars max) — fields[1]
  const facilityId = f[1] || '';
  if (!facilityId.trim()) {
    errors.push({ segment: 'CPD', field: 2, fieldName: 'Facility ID', code: 'REQUIRED_FIELD', message: 'Facility ID is required' });
  } else if (facilityId.length > 15) {
    errors.push({ segment: 'CPD', field: 2, fieldName: 'Facility ID', code: 'LENGTH_EXCEEDED', message: 'Facility ID must be 15 characters or fewer' });
  }

  // Field 4: Transaction ID (required, 1-50 chars) — fields[3]
  const txId = f[3] || '';
  if (!txId.trim()) {
    errors.push({ segment: 'CPD', field: 4, fieldName: 'Transaction ID', code: 'REQUIRED_FIELD', message: 'Transaction ID is required' });
  } else if (txId.length > 50) {
    errors.push({ segment: 'CPD', field: 4, fieldName: 'Transaction ID', code: 'LENGTH_EXCEEDED', message: 'Transaction ID must be 1-50 characters' });
  }

  // Field 7: Last Name (required) — fields[6]
  if (!f[6] || f[6].trim() === '') {
    errors.push({ segment: 'CPD', field: 7, fieldName: 'Last Name', code: 'REQUIRED_FIELD', message: 'Last Name is required' });
  }

  // Field 8: First Name (required) — fields[7]
  if (!f[7] || f[7].trim() === '') {
    errors.push({ segment: 'CPD', field: 8, fieldName: 'First Name', code: 'REQUIRED_FIELD', message: 'First Name is required' });
  }

  // Field 13: Date of Birth (required, CCYYMMDD) — fields[12]
  const dob = f[12] || '';
  if (!dob.trim()) {
    errors.push({ segment: 'CPD', field: 13, fieldName: 'Date of Birth', code: 'REQUIRED_FIELD', message: 'Date of Birth is required' });
  } else if (!validateDate(dob)) {
    errors.push({ segment: 'CPD', field: 13, fieldName: 'Date of Birth', code: 'INVALID_DATE', message: 'Date of Birth must be valid CCYYMMDD format' });
  }

  // Field 15: Client ID (required) — fields[14]
  if (!f[14] || f[14].trim() === '') {
    errors.push({ segment: 'CPD', field: 15, fieldName: 'Client ID', code: 'REQUIRED_FIELD', message: 'Client ID is required' });
  }

  // Field 17: County of Residence (REQUIRED, valid 2-digit OR county code) — fields[16]
  const countyRes = f[16] || '';
  if (!countyRes.trim()) {
    errors.push({ segment: 'CPD', field: 17, fieldName: 'County of Residence', code: 'REQUIRED_FIELD', message: 'County of Residence is required' });
  } else if (!VALID_COUNTY_CODES.has(countyRes.trim())) {
    errors.push({ segment: 'CPD', field: 17, fieldName: 'County of Residence', code: 'INVALID_VALUE', message: `County of Residence: invalid code "${countyRes}"` });
  }

  // Field 18: County of Responsibility (REQUIRED, valid 2-digit OR county code) — fields[17]
  const countyResp = f[17] || '';
  if (!countyResp.trim()) {
    errors.push({ segment: 'CPD', field: 18, fieldName: 'County of Responsibility', code: 'REQUIRED_FIELD', message: 'County of Responsibility is required' });
  } else if (!VALID_COUNTY_CODES.has(countyResp.trim())) {
    errors.push({ segment: 'CPD', field: 18, fieldName: 'County of Responsibility', code: 'INVALID_VALUE', message: `County of Responsibility: invalid code "${countyResp}"` });
  }

  // Field 19: Gender Identity (REQUIRED, valid code) — fields[18]
  const gender = f[18] || '';
  if (!gender.trim()) {
    errors.push({ segment: 'CPD', field: 19, fieldName: 'Gender Identity', code: 'REQUIRED_FIELD', message: 'Gender Identity is required' });
  } else if (!VALID_GENDER_IDENTITY.has(gender.trim())) {
    errors.push({ segment: 'CPD', field: 19, fieldName: 'Gender Identity', code: 'INVALID_VALUE', message: `Gender Identity: invalid code "${gender}"` });
  }

  // Field 21: Marital Status (required for BH/SUD treatment types) — fields[20]
  const marital = f[20] || '';
  const maritalRequired = txType && ['behavioral_health', 'sud', 'co_occurring'].includes(txType);
  if (maritalRequired && !marital.trim()) {
    errors.push({ segment: 'CPD', field: 21, fieldName: 'Marital Status', code: 'REQUIRED_FIELD', message: 'Marital Status is required for behavioral health/SUD treatment types' });
  } else if (marital.trim() && !VALID_MARITAL_STATUS.has(marital.trim())) {
    errors.push({ segment: 'CPD', field: 21, fieldName: 'Marital Status', code: 'INVALID_VALUE', message: `Marital Status: invalid value "${marital}"` });
  }

  // Field 22: Primary Race/Ethnicity (REQUIRED) — fields[21]
  const raceEth = f[21] || '';
  if (!raceEth.trim()) {
    errors.push({ segment: 'CPD', field: 22, fieldName: 'Primary Race Ethnicity', code: 'REQUIRED_FIELD', message: 'Primary Race/Ethnicity is required' });
  } else if (!VALID_RACE_ETHNICITY.has(raceEth.trim())) {
    errors.push({ segment: 'CPD', field: 22, fieldName: 'Primary Race Ethnicity', code: 'INVALID_VALUE', message: `Primary Race/Ethnicity: invalid code "${raceEth}"` });
  }

  // Field 27: Client Treatment Status (REQUIRED, valid code) — fields[26]
  const txStatus = f[26] || '';
  if (!txStatus.trim()) {
    errors.push({ segment: 'CPD', field: 27, fieldName: 'Client Treatment Status', code: 'REQUIRED_FIELD', message: 'Client Treatment Status is required' });
  } else if (!VALID_TX_STATUS.has(txStatus.trim())) {
    errors.push({ segment: 'CPD', field: 27, fieldName: 'Client Treatment Status', code: 'INVALID_VALUE', message: `Client Treatment Status: invalid code "${txStatus}"` });
  }

  // Field 28: Competitive Employment (REQUIRED, valid code) — fields[27]
  const employment = f[27] || '';
  if (!employment.trim()) {
    errors.push({ segment: 'CPD', field: 28, fieldName: 'Competitive Employment', code: 'REQUIRED_FIELD', message: 'Competitive Employment is required' });
  } else if (!VALID_EMPLOYMENT.has(employment.trim())) {
    errors.push({ segment: 'CPD', field: 28, fieldName: 'Competitive Employment', code: 'INVALID_VALUE', message: `Competitive Employment: invalid code "${employment}"` });
  }

  // Field 29: Living Arrangement (REQUIRED, valid code) — fields[28]
  const living = f[28] || '';
  if (!living.trim()) {
    errors.push({ segment: 'CPD', field: 29, fieldName: 'Living Arrangement', code: 'REQUIRED_FIELD', message: 'Living Arrangement is required' });
  } else if (!VALID_LIVING.has(living.trim())) {
    errors.push({ segment: 'CPD', field: 29, fieldName: 'Living Arrangement', code: 'INVALID_VALUE', message: `Living Arrangement: invalid code "${living}"` });
  }

  // Field 30: Assessment/Screening Date (CCYYMMDD if present; required for assessment tx type) — fields[29]
  // Note: Per segment-builders.ts, field 30 = date_changed_living_arrangement, field 31 = assessment_screening_date
  const assessDate = f[30] || '';
  if (txType === 'assessment' && !assessDate.trim()) {
    errors.push({ segment: 'CPD', field: 31, fieldName: 'Assessment Screening Date', code: 'REQUIRED_FIELD', message: 'Assessment/Screening Date is required for assessment treatment type' });
  } else if (assessDate.trim() && !validateDate(assessDate)) {
    errors.push({ segment: 'CPD', field: 31, fieldName: 'Assessment Screening Date', code: 'INVALID_DATE', message: 'Assessment/Screening Date must be valid CCYYMMDD format' });
  }

  return errors;
}

function validateBHD(bhd: ParsedSegment, genderCode: string): FieldError[] {
  const errors: FieldError[] = [];
  const f = bhd.fields;
  // BHD field positions per segment-builders.ts:
  // fields[0]=BHD, fields[1]=field2 (SID), fields[2]=field3 (ODL/OI), ...

  // Field 5: Tribal Affiliation (valid code if present) — fields[4]
  // Just check non-empty if present (multi-value pipe-delimited)

  // Field 6: BH Admission Date (required, CCYYMMDD) — fields[5]
  const admDate = f[5] || '';
  if (!admDate.trim()) {
    errors.push({ segment: 'BHD', field: 6, fieldName: 'BH Admission Date', code: 'REQUIRED_FIELD', message: 'BH Admission Date is required' });
  } else if (!validateDate(admDate)) {
    errors.push({ segment: 'BHD', field: 6, fieldName: 'BH Admission Date', code: 'INVALID_DATE', message: 'BH Admission Date must be valid CCYYMMDD format' });
  }

  // Field 12: Legal Status (valid code if present) — fields[11]
  // Multi-value, skip deep validation — just allow if present

  // Field 13: Referred From (valid referral codes if present) — fields[12]
  // Multi-value, skip deep validation — just allow if present

  // Field 14: Referred To (valid referral codes if present) — fields[13]
  // Multi-value, skip deep validation — just allow if present

  // Field 15: Primary Health Insurance (required, valid code) — fields[14]
  const insurance = f[14] || '';
  if (!insurance.trim()) {
    errors.push({ segment: 'BHD', field: 15, fieldName: 'Primary Health Insurance', code: 'REQUIRED_FIELD', message: 'Primary Health Insurance is required' });
  } else if (!VALID_INSURANCE.has(insurance.trim())) {
    errors.push({ segment: 'BHD', field: 15, fieldName: 'Primary Health Insurance', code: 'INVALID_VALUE', message: `Primary Health Insurance: invalid code "${insurance}"` });
  }

  // Field 17: Tobacco Use (required, Yes/No/Unknown) — fields[16]
  const tobacco = f[16] || '';
  if (!tobacco.trim()) {
    errors.push({ segment: 'BHD', field: 17, fieldName: 'Tobacco Use', code: 'REQUIRED_FIELD', message: 'Tobacco Use is required' });
  } else if (!VALID_TOBACCO.has(tobacco.trim())) {
    errors.push({ segment: 'BHD', field: 17, fieldName: 'Tobacco Use', code: 'INVALID_VALUE', message: `Tobacco Use: invalid value "${tobacco}". Must be Yes, No, or Unknown` });
  }

  // Field 18: Pregnant (required if female [gender 02], Yes/No/Unknown/N/A) — fields[17]
  const pregnant = f[17] || '';
  const isFemale = genderCode.trim() === '02';
  if (isFemale && !pregnant.trim()) {
    errors.push({ segment: 'BHD', field: 18, fieldName: 'Pregnant', code: 'REQUIRED_FIELD', message: 'Pregnant is required when Gender Identity is female (02)' });
  } else if (pregnant.trim() && !VALID_PREGNANT.has(pregnant.trim())) {
    errors.push({ segment: 'BHD', field: 18, fieldName: 'Pregnant', code: 'INVALID_VALUE', message: `Pregnant: invalid value "${pregnant}". Must be Yes, No, Unknown, or N/A` });
  }

  // Field 24: Diagnosis (required, ICD-10) — fields[23]
  const diag = f[23] || '';
  if (!diag.trim()) {
    errors.push({ segment: 'BHD', field: 24, fieldName: 'Diagnosis', code: 'REQUIRED_FIELD', message: 'Diagnosis is required for behavioral health treatment type' });
  } else {
    // Validate each pipe-delimited diagnosis
    const codes = diag.split('|');
    for (const code of codes) {
      const trimmed = code.trim();
      if (trimmed && !/^[A-Z]\d{2}(\.\d{1,4})?$/.test(trimmed)) {
        errors.push({ segment: 'BHD', field: 24, fieldName: 'Diagnosis', code: 'INVALID_FORMAT', message: `Diagnosis "${trimmed}" is not valid ICD-10 format` });
      }
    }
  }

  // Field 25: GAF Score (1-100 if present) — fields[24]
  const gaf = f[24] || '';
  if (gaf.trim()) {
    const gafNum = parseInt(gaf.trim(), 10);
    if (isNaN(gafNum) || gafNum < 1 || gafNum > 100) {
      errors.push({ segment: 'BHD', field: 25, fieldName: 'GAF Score', code: 'INVALID_VALUE', message: `GAF Score must be between 1 and 100, got "${gaf}"` });
    }
  }

  // Field 26: BH Discharge Date (CCYYMMDD if present) — fields[25]
  const dischDate = f[25] || '';
  if (dischDate.trim() && !validateDate(dischDate)) {
    errors.push({ segment: 'BHD', field: 26, fieldName: 'BH Discharge Date', code: 'INVALID_DATE', message: 'BH Discharge Date must be valid CCYYMMDD format' });
  }

  // Field 27: Last Seen Date / Client Last Contact Date BH (CCYYMMDD if present) — fields[26]
  const lastSeen = f[26] || '';
  if (lastSeen.trim() && !validateDate(lastSeen)) {
    errors.push({ segment: 'BHD', field: 27, fieldName: 'Last Seen Date', code: 'INVALID_DATE', message: 'Last Seen Date must be valid CCYYMMDD format' });
  }

  // Field 30: Treatment Service Setting (required, valid code) — fields[29]
  const txSetting = f[29] || '';
  if (!txSetting.trim()) {
    errors.push({ segment: 'BHD', field: 30, fieldName: 'Treatment Service Setting', code: 'REQUIRED_FIELD', message: 'Treatment Service Setting is required' });
  }

  // Field 33: Rendering Provider ID (required, 9 digits) — fields[32]
  const renderingId = f[32] || '';
  if (!renderingId.trim()) {
    errors.push({ segment: 'BHD', field: 33, fieldName: 'Rendering Provider ID', code: 'REQUIRED_FIELD', message: 'Rendering Provider ID is required' });
  } else if (!/^\d{9}$/.test(renderingId.trim())) {
    errors.push({ segment: 'BHD', field: 33, fieldName: 'Rendering Provider ID', code: 'INVALID_FORMAT', message: `Rendering Provider ID must be 9 digits, got "${renderingId}"` });
  }

  return errors;
}

function validateADD(add: ParsedSegment): FieldError[] {
  const errors: FieldError[] = [];
  const f = add.fields;
  // ADD field positions per segment-builders.ts:
  // fields[0]=ADD, fields[1]=field2 (Substance Problems), fields[2]=field3 (Assessed LOC), ...

  // Field 2: Substance Problems (required, sub-elements colon-delimited, pipe-separated) — fields[1]
  const subst = f[1] || '';
  if (!subst.trim()) {
    errors.push({ segment: 'ADD', field: 2, fieldName: 'Substance Problem 1', code: 'REQUIRED_FIELD', message: 'At least one Substance Problem is required' });
  } else {
    // Validate primary substance code format (first sub-element of first problem): 4 digits
    const problems = subst.split('|');
    for (let i = 0; i < problems.length; i++) {
      const parts = problems[i].split(':');
      const substCode = (parts[0] || '').trim();
      if (substCode && !/^\d{4}$/.test(substCode)) {
        errors.push({ segment: 'ADD', field: 2, fieldName: `Substance Problem ${i + 1}`, code: 'INVALID_FORMAT', message: `Substance code "${substCode}" must be 4 digits` });
      }
      // Age at First Use (second sub-element): numeric if present
      const age = (parts[1] || '').trim();
      if (age && !/^\d+$/.test(age)) {
        errors.push({ segment: 'ADD', field: 2, fieldName: `Substance Problem ${i + 1} Age`, code: 'INVALID_FORMAT', message: `Age at First Use "${age}" must be numeric` });
      }
    }
  }

  // Field 3: Assessed LOC (valid ASAM level if present) — fields[2]
  const assessedLoc = f[2] || '';
  if (assessedLoc.trim() && !VALID_ASAM_LOC.has(assessedLoc.trim())) {
    errors.push({ segment: 'ADD', field: 3, fieldName: 'Assessed LOC', code: 'INVALID_VALUE', message: `Assessed LOC: invalid ASAM level "${assessedLoc}"` });
  }

  // Field 4: Current LOC (valid ASAM level if present) — fields[3]
  const currentLoc = f[3] || '';
  if (currentLoc.trim() && !VALID_ASAM_LOC.has(currentLoc.trim())) {
    errors.push({ segment: 'ADD', field: 4, fieldName: 'Current LOC', code: 'INVALID_VALUE', message: `Current LOC: invalid ASAM level "${currentLoc}"` });
  }

  // Field 9: SUD Discharge Date (CCYYMMDD if present) — fields[8]
  const sudDisch = f[8] || '';
  if (sudDisch.trim() && !validateDate(sudDisch)) {
    errors.push({ segment: 'ADD', field: 9, fieldName: 'SUD Discharge Date', code: 'INVALID_DATE', message: 'SUD Discharge Date must be valid CCYYMMDD format' });
  }

  // Field 10: Client Last Contact SUD (CCYYMMDD if present) — fields[9]
  const lastContactSud = f[9] || '';
  if (lastContactSud.trim() && !validateDate(lastContactSud)) {
    errors.push({ segment: 'ADD', field: 10, fieldName: 'Client Last Contact SUD', code: 'INVALID_DATE', message: 'Client Last Contact SUD must be valid CCYYMMDD format' });
  }

  // Field 11: SUD Admission Date (required, CCYYMMDD) — fields[10]
  const sudAdm = f[10] || '';
  if (!sudAdm.trim()) {
    errors.push({ segment: 'ADD', field: 11, fieldName: 'SUD Admission Date', code: 'REQUIRED_FIELD', message: 'SUD Admission Date is required' });
  } else if (!validateDate(sudAdm)) {
    errors.push({ segment: 'ADD', field: 11, fieldName: 'SUD Admission Date', code: 'INVALID_DATE', message: 'SUD Admission Date must be valid CCYYMMDD format' });
  }

  // Field 12: SUD Treatment Status (required, valid code) — fields[11]
  const sudTxStatus = f[11] || '';
  if (!sudTxStatus.trim()) {
    errors.push({ segment: 'ADD', field: 12, fieldName: 'SUD Treatment Status', code: 'REQUIRED_FIELD', message: 'SUD Treatment Status is required' });
  } else if (!VALID_SUD_TX_STATUS.has(sudTxStatus.trim())) {
    errors.push({ segment: 'ADD', field: 12, fieldName: 'SUD Treatment Status', code: 'INVALID_VALUE', message: `SUD Treatment Status: invalid code "${sudTxStatus}"` });
  }

  return errors;
}

function validateMCD(mcd: ParsedSegment): FieldError[] {
  const errors: FieldError[] = [];
  const f = mcd.fields;
  // MCD field positions per segment-builders.ts:
  // fields[0]=MCD, fields[1]=field2 (Legal Status), fields[2]=field3 (Referred From), ...

  // Field 2: Legal Status (valid code if present) — fields[1]
  // Multi-value, just check presence (no deep code validation in sim)

  // Field 6: Date of Service (required, CCYYMMDD) — fields[5]
  const dos = f[5] || '';
  if (!dos.trim()) {
    errors.push({ segment: 'MCD', field: 6, fieldName: 'Date of Service', code: 'REQUIRED_FIELD', message: 'Date of Service is required' });
  } else if (!validateDate(dos)) {
    errors.push({ segment: 'MCD', field: 6, fieldName: 'Date of Service', code: 'INVALID_DATE', message: 'Date of Service must be valid CCYYMMDD format' });
  }

  // Field 7: Place of Service (required, valid code) — fields[6]
  const pos = f[6] || '';
  if (!pos.trim()) {
    errors.push({ segment: 'MCD', field: 7, fieldName: 'Place of Service', code: 'REQUIRED_FIELD', message: 'Place of Service is required' });
  }

  // Field 8: Diagnosis (required, valid ICD-10) — fields[7]
  const diag = f[7] || '';
  if (!diag.trim()) {
    errors.push({ segment: 'MCD', field: 8, fieldName: 'Diagnosis', code: 'REQUIRED_FIELD', message: 'Diagnosis is required for crisis treatment type' });
  } else {
    const codes = diag.split('|');
    for (const code of codes) {
      const trimmed = code.trim();
      if (trimmed && !/^[A-Z]\d{2}(\.\d{1,4})?$/.test(trimmed)) {
        errors.push({ segment: 'MCD', field: 8, fieldName: 'Diagnosis', code: 'INVALID_FORMAT', message: `Diagnosis "${trimmed}" is not valid ICD-10 format` });
      }
    }
  }

  // Field 9: Time of Service (required, HHMM) — fields[8]
  const tos = f[8] || '';
  if (!tos.trim()) {
    errors.push({ segment: 'MCD', field: 9, fieldName: 'Time of Service', code: 'REQUIRED_FIELD', message: 'Time of Service is required' });
  } else if (!/^\d{4}$/.test(tos.trim())) {
    errors.push({ segment: 'MCD', field: 9, fieldName: 'Time of Service', code: 'INVALID_FORMAT', message: 'Time of Service must be in HHMM format' });
  } else {
    const hh = parseInt(tos.substring(0, 2), 10);
    const mm = parseInt(tos.substring(2, 4), 10);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
      errors.push({ segment: 'MCD', field: 9, fieldName: 'Time of Service', code: 'INVALID_VALUE', message: `Time of Service "${tos}" is not a valid time` });
    }
  }

  // Fields 10-13: Danger assessments (required, Yes/No/Unknown)
  const dangerFields: { index: number; field: number; name: string }[] = [
    { index: 9, field: 10, name: 'Danger of Suicide' },
    { index: 10, field: 11, name: 'Danger of Self-Harm' },
    { index: 11, field: 12, name: 'Danger to Others' },
    { index: 12, field: 13, name: 'Danger to Property' },
  ];
  for (const df of dangerFields) {
    const val = f[df.index] || '';
    if (!val.trim()) {
      errors.push({ segment: 'MCD', field: df.field, fieldName: df.name, code: 'REQUIRED_FIELD', message: `${df.name} is required` });
    } else if (!VALID_YES_NO_UNKNOWN.has(val.trim())) {
      errors.push({ segment: 'MCD', field: df.field, fieldName: df.name, code: 'INVALID_VALUE', message: `${df.name}: invalid value "${val}". Must be Yes, No, or Unknown` });
    }
  }

  return errors;
}

function validateMOB(mob: ParsedSegment): FieldError[] {
  const errors: FieldError[] = [];
  const f = mob.fields;
  // MOB field positions per segment-builders.ts:
  // fields[0]=MOB, fields[1]=field2 (Known IDD), ..., fields[8]=field9 (Date Received Call), ...

  // Field 9: Date Received Call (required, CCYYMMDD) — fields[8]
  const dateCall = f[8] || '';
  if (!dateCall.trim()) {
    errors.push({ segment: 'MOB', field: 9, fieldName: 'Date Received Call', code: 'REQUIRED_FIELD', message: 'Date Received Call is required' });
  } else if (!validateDate(dateCall)) {
    errors.push({ segment: 'MOB', field: 9, fieldName: 'Date Received Call', code: 'INVALID_DATE', message: 'Date Received Call must be valid CCYYMMDD format' });
  }

  // Field 10: Time Received Call (required, HHMM) — fields[9]
  const timeCall = f[9] || '';
  if (!timeCall.trim()) {
    errors.push({ segment: 'MOB', field: 10, fieldName: 'Time Received Call', code: 'REQUIRED_FIELD', message: 'Time Received Call is required' });
  } else if (!/^\d{4}$/.test(timeCall.trim())) {
    errors.push({ segment: 'MOB', field: 10, fieldName: 'Time Received Call', code: 'INVALID_FORMAT', message: 'Time Received Call must be in HHMM format' });
  }

  // Field 23: Disposition (required) — fields[22]
  const disposition = f[22] || '';
  if (!disposition.trim()) {
    errors.push({ segment: 'MOB', field: 23, fieldName: 'Disposition', code: 'REQUIRED_FIELD', message: 'Disposition is required' });
  }

  return errors;
}

function validateINS(ins: ParsedSegment): FieldError[] {
  const errors: FieldError[] = [];
  const f = ins.fields;
  // INS field positions per segment-builders.ts:
  // fields[0]=INS, fields[1]=field2 (Service Status), fields[2]=field3 (Type of Petition), ...

  // Field 2: Service Status (required) — fields[1]
  const serviceStatus = f[1] || '';
  if (!serviceStatus.trim()) {
    errors.push({ segment: 'INS', field: 2, fieldName: 'Service Status', code: 'REQUIRED_FIELD', message: 'Service Status is required' });
  }

  // Field 3: Type of Petition (required) — fields[2]
  const petition = f[2] || '';
  if (!petition.trim()) {
    errors.push({ segment: 'INS', field: 3, fieldName: 'Type of Petition', code: 'REQUIRED_FIELD', message: 'Type of Petition is required' });
  }

  // Field 4: Date of Petition (required, CCYYMMDD) — fields[3]
  const datePetition = f[3] || '';
  if (!datePetition.trim()) {
    errors.push({ segment: 'INS', field: 4, fieldName: 'Date of Petition', code: 'REQUIRED_FIELD', message: 'Date of Petition is required' });
  } else if (!validateDate(datePetition)) {
    errors.push({ segment: 'INS', field: 4, fieldName: 'Date of Petition', code: 'INVALID_DATE', message: 'Date of Petition must be valid CCYYMMDD format' });
  }

  return errors;
}

function inferTreatmentType(segments: SegmentType[]): TreatmentType | null {
  const has = (s: SegmentType) => segments.includes(s);
  if (has('MOB') && has('MCD')) return 'mobile_crisis';
  if (has('MCD')) return 'mh_crisis';
  if (has('INS')) return 'involuntary';
  if (has('BHD') && has('ADD')) return 'sud';
  if (has('BHD')) return 'behavioral_health';
  if (has('SSI') && has('SSD')) return 'stabilization_discharge';
  if (has('SSI')) return 'stabilization_intake';
  if (has('BRN')) return 'bhrn';
  if (has('RLD')) return 'reald';
  return 'assessment';
}

function validateTransactionSegments(txType: TreatmentType, provided: SegmentType[]): FieldError[] {
  const errors: FieldError[] = [];
  const required = TREATMENT_SEGMENTS[txType];
  if (!required) return errors;
  for (const seg of required) {
    if (!provided.includes(seg)) {
      errors.push({
        segment: seg,
        field: 0,
        fieldName: 'segment',
        code: 'MISSING_SEGMENT',
        message: `Missing required segment ${seg} for treatment type "${txType}"`,
      });
    }
  }
  return errors;
}

// ============================================
// Generate results.xml in OHA format
// ============================================

function generateResultsXml(
  batchNumber: string,
  facilityId: string,
  submissionDate: string,
  transactionResults: { txId: string; clientId: string; lastName: string; dob: string; errors: FieldError[] }[]
): string {
  const now = new Date().toISOString().split('T')[0].replace(/-/g, '');
  const accepted = transactionResults.filter(t => t.errors.length === 0).length;
  const rejected = transactionResults.filter(t => t.errors.length > 0).length;
  const processStatus = rejected === 0 ? 'passed' : accepted === 0 ? 'failed' : 'passed with errors';

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<status>\n`;
  xml += `  <header>\n`;
  xml += `    <original_batch_number>${batchNumber}</original_batch_number>\n`;
  xml += `    <original_batch_submission_date>${submissionDate}</original_batch_submission_date>\n`;
  xml += `    <date_file_processed>${now}</date_file_processed>\n`;
  xml += `    <facilityID>${facilityId}</facilityID>\n`;
  xml += `    <total_number_of_records_submitted>${transactionResults.length}</total_number_of_records_submitted>\n`;
  xml += `    <process_status>${processStatus}</process_status>\n`;
  xml += `    <failure_reason/>\n`;
  xml += `  </header>\n`;

  // Error blocks — one per rejected transaction
  for (const tx of transactionResults) {
    if (tx.errors.length === 0) continue;

    xml += `  <error>\n`;
    xml += `    <facilityID>${facilityId}</facilityID>\n`;
    xml += `    <transactionID>${escapeXml(tx.txId)}</transactionID>\n`;
    xml += `    <client_last_name_at_birth>${escapeXml(tx.lastName)}</client_last_name_at_birth>\n`;
    xml += `    <client_DOB>${tx.dob}</client_DOB>\n`;
    xml += `    <clientID>${escapeXml(tx.clientId)}</clientID>\n`;
    xml += `    <error_detail><ROADS_Status>`;

    // Group errors by segment
    const segmentNames = ['CPD', 'BHD', 'ADD', 'MCD', 'MOB', 'INS', 'SSI', 'SSD', 'BRN', 'RLD'];
    for (const seg of segmentNames) {
      const segErrors = tx.errors.filter(e => e.segment === seg);
      if (segErrors.length === 0) {
        xml += `<${seg}/>`;
      } else {
        xml += `<${seg}>`;
        for (const err of segErrors) {
          const tag = err.fieldName.replace(/\s+/g, '_');
          xml += `<${tag}>${escapeXml(err.message)}</${tag}>`;
        }
        xml += `</${seg}>`;
      }
    }

    xml += `</ROADS_Status></error_detail>\n`;
    xml += `  </error>\n`;
  }

  xml += `  <trailer>\n`;
  xml += `    <number_of_successful_transactions>${accepted}</number_of_successful_transactions>\n`;
  xml += `    <number_of_unsuccessful_transactions>${rejected}</number_of_unsuccessful_transactions>\n`;
  xml += `  </trailer>\n`;
  xml += `</status>`;

  return xml;
}

function escapeXml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ============================================
// POST handler
// ============================================

export async function POST(request: NextRequest) {
  try {
    const content = await request.text();
    if (!content || content.trim().length === 0) {
      return NextResponse.json({ error: 'Empty file content' }, { status: 400 });
    }

    const { hdr, trl, transactions } = parseFile(content);

    // File-level errors
    const fileErrors: FieldError[] = [];
    if (!hdr) {
      fileErrors.push({ segment: 'HDR', field: 0, fieldName: 'HDR', code: 'MISSING_SEGMENT', message: 'No HDR (header) segment found' });
    } else {
      fileErrors.push(...validateHDR(hdr));
    }
    if (!trl) {
      fileErrors.push({ segment: 'TRL', field: 0, fieldName: 'TRL', code: 'MISSING_SEGMENT', message: 'No TRL (trailer) segment found' });
    }

    // Extract header info
    const batchNumber = hdr ? (hdr.fields[2] || 'UNKNOWN') : 'UNKNOWN';
    const facilityId = hdr ? (hdr.fields[4] || '') : '';
    const submissionDate = hdr ? (hdr.fields[3] || '') : '';

    // Validate each transaction
    const transactionResults: { txId: string; clientId: string; lastName: string; dob: string; errors: FieldError[] }[] = [];

    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      const cpd = tx.cpd;
      const txId = cpd ? (cpd.fields[3] || `TX-${i + 1}`) : `TX-${i + 1}`;
      const clientId = cpd ? (cpd.fields[14] || '') : '';
      const lastName = cpd ? (cpd.fields[6] || '') : '';
      const dob = cpd ? (cpd.fields[12] || '') : '';

      const errors: FieldError[] = [];

      // Infer treatment type first (needed by CPD validation)
      const txType = inferTreatmentType(tx.segments);

      // CPD validation
      if (cpd) {
        errors.push(...validateCPD(cpd, txType));
      }

      // Extract gender code from CPD for BHD pregnant-field conditional
      const genderCode = cpd ? (cpd.fields[18] || '') : '';

      // BHD validation
      if (tx.bhd) {
        errors.push(...validateBHD(tx.bhd, genderCode));
      }

      // ADD validation
      if (tx.add) {
        errors.push(...validateADD(tx.add));
      }

      // MCD validation
      if (tx.mcd) {
        errors.push(...validateMCD(tx.mcd));
      }

      // MOB validation
      if (tx.mob) {
        errors.push(...validateMOB(tx.mob));
      }

      // INS validation
      if (tx.ins) {
        errors.push(...validateINS(tx.ins));
      }

      // Check segment completeness for treatment type
      if (txType) {
        errors.push(...validateTransactionSegments(txType, tx.segments));
      }

      transactionResults.push({ txId, clientId, lastName, dob, errors });
    }

    // Generate results.xml
    const resultsXml = generateResultsXml(batchNumber, facilityId, submissionDate, transactionResults);

    const accepted = transactionResults.filter(t => t.errors.length === 0).length;
    const rejected = transactionResults.filter(t => t.errors.length > 0).length;

    return NextResponse.json({
      resultsXml,
      summary: {
        batchNumber,
        facilityId,
        totalTransactions: transactions.length,
        accepted,
        rejected,
        fileErrors: fileErrors.length,
        processStatus: rejected === 0 ? 'passed' : accepted === 0 ? 'failed' : 'passed with errors',
      },
      transactions: transactionResults.map(t => ({
        transactionId: t.txId,
        clientId: t.clientId,
        lastName: t.lastName,
        status: t.errors.length === 0 ? 'accepted' : 'rejected',
        errorCount: t.errors.length,
        errors: t.errors,
      })),
      fileErrors,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: `Validation failed: ${err.message || 'Unknown error'}` },
      { status: 500 }
    );
  }
}
