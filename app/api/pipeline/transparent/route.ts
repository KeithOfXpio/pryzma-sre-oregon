// Transparent Pipeline API - Full visibility into every step
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import fs from 'fs';
import path from 'path';
import {
  isDBHDSDirectEnabled,
  getSubmissionMode,
  getSubmissionModeLabel,
  getEnvironmentMode,
  getEnvironmentModeLabel,
  isDemoMode,
} from '@/lib/dbhds-client';
import { createPipelineLogger } from '@/lib/pipeline-logger';

const AGENCY_CODE = '23A';
const MIRTH_OUTPUT_DIR = path.join(process.cwd(), 'output');

if (!fs.existsSync(MIRTH_OUTPUT_DIR)) {
  fs.mkdirSync(MIRTH_OUTPUT_DIR, { recursive: true });
}

// Types
interface ExtractedRecord {
  patient_id: number;
  visit_id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name: string | null;
  date_of_birth: string | null;
  gender_code: string | null;
  race_code: string | null;
  hispanic_origin_code: string | null;
  military_status: string | null;
  ssn: string | null;
  street_address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  phone: string | null;
  visit_number: string;
  patient_class: string;
  referral_source_code: string | null;
  admission_date: string | null;
  discharge_date: string | null;
  discharge_status: string | null;
  message_type: string;
  type_of_residence: string | null;
  school_attendance: string | null;
  education_level: string | null;
  employment_status: string | null;
  prior_episodes: string | null;
  drug_type_primary: string | null;
  method_primary: string | null;
  frequency_primary: string | null;
  age_first_use_primary: string | null;
  drug_type_secondary: string | null;
  method_secondary: string | null;
  frequency_secondary: string | null;
  age_first_use_secondary: string | null;
  drug_type_tertiary: string | null;
  method_tertiary: string | null;
  frequency_tertiary: string | null;
  age_first_use_tertiary: string | null;
  pregnant_status: string | null;
  gender_identity: string | null;
  smi_sed_status: string | null;
  independent_living_status: string | null;
  first_available_appointment: string | null;
  system_transaction_type: string | null;
  // V2.1 ZBB Preadmission Screening fields
  zbb_screening_status: string | null;
  zbb_screening_date: string | null;
  zbb_screening_location: string | null;
  zbb_screener_name: string | null;
  zbb_screener_credentials: string | null;
  zbb_presenting_problem: string | null;
  zbb_mental_health_history: string | null;
  zbb_substance_use_history: string | null;
  zbb_medical_conditions: string | null;
  zbb_current_medications: string | null;
  zbb_risk_assessment: string | null;
  zbb_risk_factors: string | null;
  zbb_protective_factors: string | null;
  zbb_recommended_level: string | null;
  zbb_recommended_services: string | null;
  zbb_disposition: string | null;
}

interface ValidationCheck {
  rule_id: string;
  rule_name: string;
  field: string;
  segment: string;
  expected: string;
  actual: string | null;
  passed: boolean;
  severity: 'FATAL' | 'WARNING' | 'INFO';
  message: string;
}

interface TransformMapping {
  source_field: string;
  source_value: string | null;
  hl7_segment: string;
  hl7_field: string;
  hl7_value: string;
  is_v21?: boolean;  // V2.1 specification - new field
  nextgen_source?: string;  // NextGen EHR source location
}

interface DiagnosisRecord {
  diagnosis_code: string;
  diagnosis_description: string | null;
  diagnosis_start_date: string | null;
  diagnosis_type: string | null;
}

interface InsuranceRecord {
  plan_id: string;
  company_id: string;
  insurance_type: string | null;
  medicaid_number: string | null;
}

// Run validation checks on a record
function validateRecord(record: ExtractedRecord): ValidationCheck[] {
  const checks: ValidationCheck[] = [];

  // Consumer ID Required
  checks.push({
    rule_id: 'DBHDS_001',
    rule_name: 'Consumer ID Required',
    field: 'PID-2',
    segment: 'PID',
    expected: 'Non-empty value',
    actual: record.consumer_id,
    passed: !!record.consumer_id,
    severity: 'FATAL',
    message: record.consumer_id ? 'Consumer ID present' : 'Consumer ID is required',
  });

  // First Name Required
  checks.push({
    rule_id: 'DBHDS_002',
    rule_name: 'First Name Required',
    field: 'PID-5.2',
    segment: 'PID',
    expected: 'Non-empty value',
    actual: record.first_name,
    passed: !!record.first_name,
    severity: 'FATAL',
    message: record.first_name ? 'First name present' : 'First name is required',
  });

  // Last Name Required
  checks.push({
    rule_id: 'DBHDS_003',
    rule_name: 'Last Name Required',
    field: 'PID-5.1',
    segment: 'PID',
    expected: 'Non-empty value',
    actual: record.last_name,
    passed: !!record.last_name,
    severity: 'FATAL',
    message: record.last_name ? 'Last name present' : 'Last name is required',
  });

  // Date of Birth Required for A01/A03
  if (record.message_type === 'A01' || record.message_type === 'A03') {
    checks.push({
      rule_id: 'DBHDS_004',
      rule_name: 'DOB Required (A01/A03)',
      field: 'PID-7',
      segment: 'PID',
      expected: 'Valid date (YYYY-MM-DD)',
      actual: record.date_of_birth,
      passed: !!record.date_of_birth,
      severity: 'FATAL',
      message: record.date_of_birth ? 'Date of birth present' : 'DOB is required for A01/A03 messages',
    });
  }

  // Gender Required for A01/A03
  if (record.message_type === 'A01' || record.message_type === 'A03') {
    checks.push({
      rule_id: 'DBHDS_005',
      rule_name: 'Gender Required (A01/A03)',
      field: 'PID-8',
      segment: 'PID',
      expected: 'Valid code (01A, 02A, etc.)',
      actual: record.gender_code,
      passed: !!record.gender_code,
      severity: 'FATAL',
      message: record.gender_code ? 'Gender code present' : 'Gender is required for A01/A03 messages',
    });
  }

  // Admission Date Required
  checks.push({
    rule_id: 'DBHDS_006',
    rule_name: 'Admission Date Required',
    field: 'PV1-44',
    segment: 'PV1',
    expected: 'Valid date (YYYY-MM-DD)',
    actual: record.admission_date,
    passed: !!record.admission_date,
    severity: 'FATAL',
    message: record.admission_date ? 'Admission date present' : 'Admission date is required',
  });

  // Discharge Date Required for A03
  if (record.message_type === 'A03') {
    checks.push({
      rule_id: 'DBHDS_007',
      rule_name: 'Discharge Date Required (A03)',
      field: 'PV1-45',
      segment: 'PV1',
      expected: 'Valid date (YYYY-MM-DD)',
      actual: record.discharge_date,
      passed: !!record.discharge_date,
      severity: 'FATAL',
      message: record.discharge_date ? 'Discharge date present' : 'Discharge date is required for A03',
    });

    checks.push({
      rule_id: 'DBHDS_008',
      rule_name: 'Discharge Status Required (A03)',
      field: 'PV1-36',
      segment: 'PV1',
      expected: 'Valid code (01A-99A)',
      actual: record.discharge_status,
      passed: !!record.discharge_status,
      severity: 'FATAL',
      message: record.discharge_status ? 'Discharge status present' : 'Discharge status is required for A03',
    });
  }

  // Optional field warnings
  checks.push({
    rule_id: 'DBHDS_009',
    rule_name: 'Race Recommended',
    field: 'PID-10',
    segment: 'PID',
    expected: 'Valid race code',
    actual: record.race_code,
    passed: !!record.race_code,
    severity: 'WARNING',
    message: record.race_code ? 'Race code present' : 'Race not provided (optional)',
  });

  checks.push({
    rule_id: 'DBHDS_010',
    rule_name: 'Military Status Recommended',
    field: 'PID-27',
    segment: 'PID',
    expected: 'Valid military code',
    actual: record.military_status,
    passed: !!record.military_status,
    severity: 'WARNING',
    message: record.military_status ? 'Military status present' : 'Military status not provided (optional)',
  });

  checks.push({
    rule_id: 'DBHDS_011',
    rule_name: 'Referral Source Recommended',
    field: 'PV1-16',
    segment: 'PV1',
    expected: 'Valid referral code',
    actual: record.referral_source_code,
    passed: !!record.referral_source_code,
    severity: 'WARNING',
    message: record.referral_source_code ? 'Referral source present' : 'Referral source not provided (optional)',
  });

  checks.push({
    rule_id: 'DBHDS_012',
    rule_name: 'Type of Residence',
    field: 'ZAA-1',
    segment: 'ZAA',
    expected: 'Valid residence code',
    actual: record.type_of_residence,
    passed: !!record.type_of_residence,
    severity: 'WARNING',
    message: record.type_of_residence ? 'Residence type present' : 'Residence type not provided (optional)',
  });

  checks.push({
    rule_id: 'DBHDS_013',
    rule_name: 'Primary Substance',
    field: 'ZAA-6',
    segment: 'ZAA',
    expected: 'Valid drug type code',
    actual: record.drug_type_primary,
    passed: !!record.drug_type_primary,
    severity: 'WARNING',
    message: record.drug_type_primary ? 'Primary substance present' : 'Primary substance not provided (optional)',
  });

  return checks;
}

// Build transform mappings - COMPLETE per DBHDS Interface Design v2.1
function buildTransformMappings(record: ExtractedRecord): TransformMapping[] {
  const mappings: TransformMapping[] = [];

  // ===== PID SEGMENT - Patient Identification =====
  mappings.push({ source_field: 'consumer_id', source_value: record.consumer_id, hl7_segment: 'PID', hl7_field: 'PID-2 (Patient ID)', hl7_value: `${record.consumer_id}^^^${AGENCY_CODE}^PI`, nextgen_source: 'Patient.PatientID → EPM.Patients.PatientID' });
  mappings.push({ source_field: 'last_name', source_value: record.last_name, hl7_segment: 'PID', hl7_field: 'PID-5.1 (Family Name)', hl7_value: record.last_name, nextgen_source: 'Patient.LastName → EPM.Patients.LastName' });
  mappings.push({ source_field: 'first_name', source_value: record.first_name, hl7_segment: 'PID', hl7_field: 'PID-5.2 (Given Name)', hl7_value: record.first_name, nextgen_source: 'Patient.FirstName → EPM.Patients.FirstName' });
  mappings.push({ source_field: 'middle_name', source_value: record.middle_name, hl7_segment: 'PID', hl7_field: 'PID-5.3 (Middle Name)', hl7_value: record.middle_name || '', nextgen_source: 'Patient.MiddleName → EPM.Patients.MiddleName' });
  mappings.push({ source_field: 'date_of_birth', source_value: record.date_of_birth, hl7_segment: 'PID', hl7_field: 'PID-7 (DOB)', hl7_value: formatHL7Date(record.date_of_birth), nextgen_source: 'Patient.DOB → EPM.Patients.DateOfBirth' });
  mappings.push({ source_field: 'gender_code', source_value: record.gender_code, hl7_segment: 'PID', hl7_field: 'PID-8 (Sex)', hl7_value: record.gender_code || '', nextgen_source: 'Patient.Gender → EPM.Patients.Sex [Lookup: Gender_Codes]' });
  mappings.push({ source_field: 'race_code', source_value: record.race_code, hl7_segment: 'PID', hl7_field: 'PID-10 (Race)', hl7_value: record.race_code || '', nextgen_source: 'Patient.Race → EPM.PatientRace.RaceID [Lookup: Race_Codes]' });
  mappings.push({ source_field: 'street_address', source_value: record.street_address, hl7_segment: 'PID', hl7_field: 'PID-11.1 (Street)', hl7_value: record.street_address || '', nextgen_source: 'Patient.Address1 → EPM.PatientAddress.Address1' });
  mappings.push({ source_field: 'city', source_value: record.city, hl7_segment: 'PID', hl7_field: 'PID-11.3 (City)', hl7_value: record.city || '', nextgen_source: 'Patient.City → EPM.PatientAddress.City' });
  mappings.push({ source_field: 'state', source_value: record.state, hl7_segment: 'PID', hl7_field: 'PID-11.4 (State)', hl7_value: record.state || '', nextgen_source: 'Patient.State → EPM.PatientAddress.State' });
  mappings.push({ source_field: 'zip_code', source_value: record.zip_code, hl7_segment: 'PID', hl7_field: 'PID-11.5 (Zip)', hl7_value: record.zip_code || '', nextgen_source: 'Patient.Zip → EPM.PatientAddress.ZipCode' });
  mappings.push({ source_field: 'phone', source_value: record.phone, hl7_segment: 'PID', hl7_field: 'PID-13 (Phone)', hl7_value: record.phone || '', nextgen_source: 'Patient.HomePhone → EPM.PatientPhone.PhoneNumber' });
  mappings.push({ source_field: 'ssn', source_value: record.ssn, hl7_segment: 'PID', hl7_field: 'PID-19 (SSN)', hl7_value: record.ssn?.replace(/-/g, '') || '', nextgen_source: 'Patient.SSN → EPM.Patients.SSN [Encrypted]' });
  mappings.push({ source_field: 'hispanic_origin_code', source_value: record.hispanic_origin_code, hl7_segment: 'PID', hl7_field: 'PID-22 (Ethnicity)', hl7_value: record.hispanic_origin_code || '', nextgen_source: 'Patient.Ethnicity → EPM.PatientEthnicity.EthnicityID [Lookup: Ethnicity_Codes]' });
  mappings.push({ source_field: 'military_status', source_value: record.military_status, hl7_segment: 'PID', hl7_field: 'PID-27 (Veteran Status)', hl7_value: record.military_status || '', nextgen_source: 'Patient.MilitaryStatus → EPM.Patients.MilitaryStatus [Lookup: Military_Codes]' });

  // ===== PV1 SEGMENT - Patient Visit =====
  mappings.push({ source_field: 'visit_number', source_value: record.visit_number, hl7_segment: 'PV1', hl7_field: 'PV1-1 (Set ID)', hl7_value: '1', nextgen_source: 'Encounter.EncounterID → EPM.Encounters.EncounterID' });
  mappings.push({ source_field: 'patient_class', source_value: record.patient_class, hl7_segment: 'PV1', hl7_field: 'PV1-2 (Patient Class)', hl7_value: record.patient_class, nextgen_source: 'Encounter.PatientClass → EPM.Encounters.PatientClass [Lookup: Patient_Class]' });
  mappings.push({ source_field: 'referral_source_code', source_value: record.referral_source_code, hl7_segment: 'PV1', hl7_field: 'PV1-16 (Referral Source)', hl7_value: record.referral_source_code || '', nextgen_source: 'Encounter.ReferralSource → EPM.Encounters.ReferralSourceID [Lookup: Referral_Codes]' });
  mappings.push({ source_field: 'discharge_status', source_value: record.discharge_status, hl7_segment: 'PV1', hl7_field: 'PV1-36 (Discharge Status)', hl7_value: record.discharge_status || '', nextgen_source: 'Encounter.DischargeStatus → EPM.Encounters.DischargeStatusID [Lookup: Discharge_Codes]' });
  mappings.push({ source_field: 'admission_date', source_value: record.admission_date, hl7_segment: 'PV1', hl7_field: 'PV1-44 (Admit Date)', hl7_value: formatHL7Date(record.admission_date), nextgen_source: 'Encounter.AdmitDate → EPM.Encounters.EncounterDate' });
  mappings.push({ source_field: 'discharge_date', source_value: record.discharge_date, hl7_segment: 'PV1', hl7_field: 'PV1-45 (Discharge Date)', hl7_value: formatHL7Date(record.discharge_date), nextgen_source: 'Encounter.DischargeDate → EPM.Encounters.DischargeDate' });

  // ===== DG1 SEGMENT - Diagnosis =====
  mappings.push({ source_field: 'diagnosis_code', source_value: '(from diagnoses table)', hl7_segment: 'DG1', hl7_field: 'DG1-3 (Diagnosis Code)', hl7_value: '(ICD-10 code)', nextgen_source: 'Problem.ICD10 → EHR.PatientProblems.ICD10Code' });
  mappings.push({ source_field: 'diagnosis_description', source_value: '(from diagnoses table)', hl7_segment: 'DG1', hl7_field: 'DG1-4 (Description)', hl7_value: '(diagnosis text)', nextgen_source: 'Problem.Description → EHR.PatientProblems.ProblemDescription' });
  mappings.push({ source_field: 'diagnosis_start_date', source_value: '(from diagnoses table)', hl7_segment: 'DG1', hl7_field: 'DG1-5 (Diagnosis Date)', hl7_value: '(YYYYMMDD)', nextgen_source: 'Problem.OnsetDate → EHR.PatientProblems.OnsetDate' });
  // V2.1 NEW FIELD - DG1-6 Diagnosis Type (Rule #71)
  mappings.push({ source_field: 'diagnosis_type', source_value: '(from diagnoses table)', hl7_segment: 'DG1', hl7_field: 'DG1-6 (Diagnosis Type)', hl7_value: 'A|F|W|D', is_v21: true, nextgen_source: 'Problem.DiagnosisType → EHR.PatientProblems.DiagnosisTypeID [V2.1 Rule #71]' });

  // ===== ZAA SEGMENT - DBHDS Behavioral Health Custom Segment =====
  // Social/Environmental Fields
  mappings.push({ source_field: 'type_of_residence', source_value: record.type_of_residence, hl7_segment: 'ZAA', hl7_field: 'ZAA-1 (Residence Type)', hl7_value: record.type_of_residence || '', nextgen_source: 'Assessment.LivingSituation → EHR.Assessments.ResidenceTypeID [Lookup: Residence_Codes]' });
  mappings.push({ source_field: 'school_attendance', source_value: record.school_attendance, hl7_segment: 'ZAA', hl7_field: 'ZAA-2 (School Attendance)', hl7_value: record.school_attendance || '', nextgen_source: 'Assessment.SchoolStatus → EHR.Assessments.SchoolAttendanceID [Lookup: School_Codes]' });
  mappings.push({ source_field: 'education_level', source_value: record.education_level, hl7_segment: 'ZAA', hl7_field: 'ZAA-3 (Education Level)', hl7_value: record.education_level || '', nextgen_source: 'Assessment.EducationLevel → EHR.Assessments.EducationLevelID [Lookup: Education_Codes]' });
  mappings.push({ source_field: 'employment_status', source_value: record.employment_status, hl7_segment: 'ZAA', hl7_field: 'ZAA-4 (Employment)', hl7_value: record.employment_status || '', nextgen_source: 'Assessment.EmploymentStatus → EHR.Assessments.EmploymentStatusID [Lookup: Employment_Codes]' });
  mappings.push({ source_field: 'prior_episodes', source_value: record.prior_episodes, hl7_segment: 'ZAA', hl7_field: 'ZAA-5 (Prior Episodes)', hl7_value: record.prior_episodes || '', nextgen_source: 'Assessment.PriorEpisodes → EHR.Assessments.PriorTreatmentCount' });

  // Primary Substance (ZAA-6 thru ZAA-9)
  mappings.push({ source_field: 'drug_type_primary', source_value: record.drug_type_primary, hl7_segment: 'ZAA', hl7_field: 'ZAA-6 (Primary Drug)', hl7_value: record.drug_type_primary || '', nextgen_source: 'SubstanceUse.PrimaryDrug → EHR.SubstanceUse.DrugTypeID [Lookup: Drug_Type_Codes]' });
  mappings.push({ source_field: 'method_primary', source_value: record.method_primary, hl7_segment: 'ZAA', hl7_field: 'ZAA-7 (Primary Method)', hl7_value: record.method_primary || '', nextgen_source: 'SubstanceUse.PrimaryMethod → EHR.SubstanceUse.RouteOfAdmin [Lookup: Route_Codes]' });
  mappings.push({ source_field: 'frequency_primary', source_value: record.frequency_primary, hl7_segment: 'ZAA', hl7_field: 'ZAA-8 (Primary Frequency)', hl7_value: record.frequency_primary || '', nextgen_source: 'SubstanceUse.PrimaryFrequency → EHR.SubstanceUse.FrequencyID [Lookup: Frequency_Codes]' });
  mappings.push({ source_field: 'age_first_use_primary', source_value: record.age_first_use_primary, hl7_segment: 'ZAA', hl7_field: 'ZAA-9 (Primary Age First Use)', hl7_value: record.age_first_use_primary || '', nextgen_source: 'SubstanceUse.AgeFirstUse → EHR.SubstanceUse.AgeAtFirstUse' });

  // Secondary Substance (ZAA-10 thru ZAA-13)
  mappings.push({ source_field: 'drug_type_secondary', source_value: record.drug_type_secondary, hl7_segment: 'ZAA', hl7_field: 'ZAA-10 (Secondary Drug)', hl7_value: record.drug_type_secondary || '', nextgen_source: 'SubstanceUse.SecondaryDrug → EHR.SubstanceUse.DrugTypeID [Secondary]' });
  mappings.push({ source_field: 'method_secondary', source_value: record.method_secondary, hl7_segment: 'ZAA', hl7_field: 'ZAA-11 (Secondary Method)', hl7_value: record.method_secondary || '', nextgen_source: 'SubstanceUse.SecondaryMethod → EHR.SubstanceUse.RouteOfAdmin [Secondary]' });
  mappings.push({ source_field: 'frequency_secondary', source_value: record.frequency_secondary, hl7_segment: 'ZAA', hl7_field: 'ZAA-12 (Secondary Frequency)', hl7_value: record.frequency_secondary || '', nextgen_source: 'SubstanceUse.SecondaryFrequency → EHR.SubstanceUse.FrequencyID [Secondary]' });
  mappings.push({ source_field: 'age_first_use_secondary', source_value: record.age_first_use_secondary, hl7_segment: 'ZAA', hl7_field: 'ZAA-13 (Secondary Age First Use)', hl7_value: record.age_first_use_secondary || '', nextgen_source: 'SubstanceUse.SecondaryAgeFirstUse → EHR.SubstanceUse.AgeAtFirstUse [Secondary]' });

  // Tertiary Substance (ZAA-14 thru ZAA-17)
  mappings.push({ source_field: 'drug_type_tertiary', source_value: record.drug_type_tertiary, hl7_segment: 'ZAA', hl7_field: 'ZAA-14 (Tertiary Drug)', hl7_value: record.drug_type_tertiary || '', nextgen_source: 'SubstanceUse.TertiaryDrug → EHR.SubstanceUse.DrugTypeID [Tertiary]' });
  mappings.push({ source_field: 'method_tertiary', source_value: record.method_tertiary, hl7_segment: 'ZAA', hl7_field: 'ZAA-15 (Tertiary Method)', hl7_value: record.method_tertiary || '', nextgen_source: 'SubstanceUse.TertiaryMethod → EHR.SubstanceUse.RouteOfAdmin [Tertiary]' });
  mappings.push({ source_field: 'frequency_tertiary', source_value: record.frequency_tertiary, hl7_segment: 'ZAA', hl7_field: 'ZAA-16 (Tertiary Frequency)', hl7_value: record.frequency_tertiary || '', nextgen_source: 'SubstanceUse.TertiaryFrequency → EHR.SubstanceUse.FrequencyID [Tertiary]' });
  mappings.push({ source_field: 'age_first_use_tertiary', source_value: record.age_first_use_tertiary, hl7_segment: 'ZAA', hl7_field: 'ZAA-17 (Tertiary Age First Use)', hl7_value: record.age_first_use_tertiary || '', nextgen_source: 'SubstanceUse.TertiaryAgeFirstUse → EHR.SubstanceUse.AgeAtFirstUse [Tertiary]' });

  // Clinical Fields
  mappings.push({ source_field: 'pregnant_status', source_value: record.pregnant_status, hl7_segment: 'ZAA', hl7_field: 'ZAA-18 (Pregnant)', hl7_value: record.pregnant_status || '', nextgen_source: 'Assessment.PregnancyStatus → EHR.Assessments.PregnancyStatusID [Lookup: YN_Codes]' });
  mappings.push({ source_field: 'gender_identity', source_value: record.gender_identity, hl7_segment: 'ZAA', hl7_field: 'ZAA-19 (Gender Identity)', hl7_value: record.gender_identity || '', nextgen_source: 'Patient.GenderIdentity → EPM.Patients.GenderIdentityID [Lookup: Gender_Identity_Codes]' });
  mappings.push({ source_field: 'smi_sed_status', source_value: record.smi_sed_status, hl7_segment: 'ZAA', hl7_field: 'ZAA-20 (SMI/SED)', hl7_value: record.smi_sed_status || '', nextgen_source: 'Assessment.SMI_SED → EHR.Assessments.SMI_SED_StatusID [Lookup: SMI_SED_Codes]' });
  mappings.push({ source_field: 'independent_living_status', source_value: record.independent_living_status, hl7_segment: 'ZAA', hl7_field: 'ZAA-21 (Independent Living)', hl7_value: record.independent_living_status || '', nextgen_source: 'Assessment.IndependentLiving → EHR.Assessments.IndependentLivingID [Lookup: YN_Codes]' });
  mappings.push({ source_field: 'first_available_appointment', source_value: record.first_available_appointment, hl7_segment: 'ZAA', hl7_field: 'ZAA-22 (First Appointment)', hl7_value: formatHL7Date(record.first_available_appointment), nextgen_source: 'Appointment.FirstAvailable → EPM.Appointments.FirstAvailableDate' });
  mappings.push({ source_field: 'system_transaction_type', source_value: record.system_transaction_type, hl7_segment: 'ZAA', hl7_field: 'ZAA-23 (Transaction Type)', hl7_value: record.system_transaction_type || 'A', nextgen_source: 'System.TransactionType → Computed from Message Type' });

  // ===== ZBB SEGMENT - V2.1 Preadmission Screening (NEW in V2.1) =====
  mappings.push({ source_field: 'zbb_screening_status', source_value: record.zbb_screening_status, hl7_segment: 'ZBB', hl7_field: 'ZBB-1 (Screening Status)', hl7_value: record.zbb_screening_status || '', is_v21: true, nextgen_source: 'Screening.Status → EHR.PreadmissionScreening.StatusID [V2.1 NEW - Lookup: P=Pending, C=Complete]' });
  mappings.push({ source_field: 'zbb_screening_date', source_value: record.zbb_screening_date, hl7_segment: 'ZBB', hl7_field: 'ZBB-2 (Screening Date)', hl7_value: formatHL7Date(record.zbb_screening_date), is_v21: true, nextgen_source: 'Screening.Date → EHR.PreadmissionScreening.ScreeningDate [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_screening_location', source_value: record.zbb_screening_location, hl7_segment: 'ZBB', hl7_field: 'ZBB-3 (Screening Location)', hl7_value: record.zbb_screening_location || '', is_v21: true, nextgen_source: 'Screening.Location → EHR.PreadmissionScreening.FacilityCode [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_screener_name', source_value: record.zbb_screener_name, hl7_segment: 'ZBB', hl7_field: 'ZBB-4 (Screener Name)', hl7_value: record.zbb_screener_name || '', is_v21: true, nextgen_source: 'Screening.ScreenerName → EHR.PreadmissionScreening.ScreenerName [V2.1 NEW - XCN format]' });
  mappings.push({ source_field: 'zbb_screener_credentials', source_value: record.zbb_screener_credentials, hl7_segment: 'ZBB', hl7_field: 'ZBB-5 (Screener Credentials)', hl7_value: record.zbb_screener_credentials || '', is_v21: true, nextgen_source: 'Screening.Credentials → EHR.Providers.Credentials [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_presenting_problem', source_value: record.zbb_presenting_problem, hl7_segment: 'ZBB', hl7_field: 'ZBB-6 (Presenting Problem)', hl7_value: record.zbb_presenting_problem || '', is_v21: true, nextgen_source: 'Screening.ChiefComplaint → EHR.PreadmissionScreening.PresentingProblem [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_mental_health_history', source_value: record.zbb_mental_health_history, hl7_segment: 'ZBB', hl7_field: 'ZBB-7 (MH History)', hl7_value: record.zbb_mental_health_history || '', is_v21: true, nextgen_source: 'Screening.MHHistory → EHR.PreadmissionScreening.MentalHealthHistory [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_substance_use_history', source_value: record.zbb_substance_use_history, hl7_segment: 'ZBB', hl7_field: 'ZBB-8 (SA History)', hl7_value: record.zbb_substance_use_history || '', is_v21: true, nextgen_source: 'Screening.SAHistory → EHR.PreadmissionScreening.SubstanceUseHistory [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_medical_conditions', source_value: record.zbb_medical_conditions, hl7_segment: 'ZBB', hl7_field: 'ZBB-9 (Medical Conditions)', hl7_value: record.zbb_medical_conditions || '', is_v21: true, nextgen_source: 'Screening.MedicalConditions → EHR.PreadmissionScreening.MedicalConditions [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_current_medications', source_value: record.zbb_current_medications, hl7_segment: 'ZBB', hl7_field: 'ZBB-10 (Current Meds)', hl7_value: record.zbb_current_medications || '', is_v21: true, nextgen_source: 'Screening.CurrentMeds → EHR.PreadmissionScreening.CurrentMedications [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_risk_assessment', source_value: record.zbb_risk_assessment, hl7_segment: 'ZBB', hl7_field: 'ZBB-11 (Risk Assessment)', hl7_value: record.zbb_risk_assessment || '', is_v21: true, nextgen_source: 'Screening.RiskLevel → EHR.PreadmissionScreening.RiskAssessmentResult [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_risk_factors', source_value: record.zbb_risk_factors, hl7_segment: 'ZBB', hl7_field: 'ZBB-12 (Risk Factors)', hl7_value: record.zbb_risk_factors || '', is_v21: true, nextgen_source: 'Screening.RiskFactors → EHR.PreadmissionScreening.IdentifiedRiskFactors [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_protective_factors', source_value: record.zbb_protective_factors, hl7_segment: 'ZBB', hl7_field: 'ZBB-13 (Protective Factors)', hl7_value: record.zbb_protective_factors || '', is_v21: true, nextgen_source: 'Screening.ProtectiveFactors → EHR.PreadmissionScreening.ProtectiveFactors [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_recommended_level', source_value: record.zbb_recommended_level, hl7_segment: 'ZBB', hl7_field: 'ZBB-14 (Recommended LOC)', hl7_value: record.zbb_recommended_level || '', is_v21: true, nextgen_source: 'Screening.RecommendedLOC → EHR.PreadmissionScreening.RecommendedLevelOfCare [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_recommended_services', source_value: record.zbb_recommended_services, hl7_segment: 'ZBB', hl7_field: 'ZBB-15 (Recommended Services)', hl7_value: record.zbb_recommended_services || '', is_v21: true, nextgen_source: 'Screening.RecommendedServices → EHR.PreadmissionScreening.RecommendedServices [V2.1 NEW]' });
  mappings.push({ source_field: 'zbb_disposition', source_value: record.zbb_disposition, hl7_segment: 'ZBB', hl7_field: 'ZBB-16 (Disposition)', hl7_value: record.zbb_disposition || '', is_v21: true, nextgen_source: 'Screening.Disposition → EHR.PreadmissionScreening.DispositionID [V2.1 NEW - Lookup: D=Discharged, A=Admitted, R=Referred]' });

  // ===== IN1 SEGMENT - Insurance =====
  mappings.push({ source_field: 'plan_id', source_value: '(from insurances table)', hl7_segment: 'IN1', hl7_field: 'IN1-2 (Insurance Plan)', hl7_value: '(plan code)', nextgen_source: 'Insurance.PlanID → EPM.PatientInsurance.PlanID' });
  mappings.push({ source_field: 'company_id', source_value: '(from insurances table)', hl7_segment: 'IN1', hl7_field: 'IN1-3 (Insurance Company)', hl7_value: '(company code)', nextgen_source: 'Insurance.CompanyID → EPM.PatientInsurance.PayerID' });
  mappings.push({ source_field: 'insurance_type', source_value: '(from insurances table)', hl7_segment: 'IN1', hl7_field: 'IN1-15 (Insurance Type)', hl7_value: '(type code)', nextgen_source: 'Insurance.Type → EPM.PatientInsurance.InsuranceTypeID [Lookup: Insurance_Type_Codes]' });
  mappings.push({ source_field: 'medicaid_number', source_value: '(from insurances table)', hl7_segment: 'IN1', hl7_field: 'IN1-36 (Policy Number)', hl7_value: '(medicaid #)', nextgen_source: 'Insurance.MedicaidNumber → EPM.PatientInsurance.PolicyNumber' });

  return mappings;
}

function formatHL7Date(dateStr: string | Date | null): string {
  if (!dateStr) return '';
  // Handle both Date objects and strings from database
  if (dateStr instanceof Date) {
    return dateStr.toISOString().slice(0, 10).replace(/-/g, '');
  }
  return String(dateStr).replace(/-/g, '');
}

function formatHL7DateTime(date: Date = new Date()): string {
  return date.toISOString().slice(0, 19).replace(/[-:T]/g, '').slice(0, 14);
}

// Build HL7 message
function buildHL7Message(record: ExtractedRecord, diagnoses: DiagnosisRecord[], insurances: InsuranceRecord[]): string {
  const timestamp = formatHL7DateTime();
  const messageControlId = `${timestamp}${Math.floor(Math.random() * 10000).toString().padStart(4, '0')}`;

  const segments: string[] = [];

  // MSH
  segments.push(`MSH|^~\\&|NextGen|${AGENCY_CODE}|CSBDE|DBHDSADED|${timestamp}||ADT^${record.message_type}|${messageControlId}|P|2.8`);

  // EVN
  segments.push(`EVN||${timestamp}|||SYSTEM^Pryzma^SRE|${timestamp}|${AGENCY_CODE}`);

  // PID
  const patientName = `${record.last_name}^${record.first_name}^${record.middle_name || ''}`;
  const address = record.street_address ? `${record.street_address}^^${record.city || ''}^${record.state || 'VA'}^${record.zip_code || ''}` : '';
  segments.push(`PID||${record.consumer_id}^^^${AGENCY_CODE}^PI||${patientName}||${formatHL7Date(record.date_of_birth)}|${record.gender_code || ''}||${record.race_code || ''}|${address}||${record.phone || ''}|||${record.hispanic_origin_code || ''}|||${record.ssn?.replace(/-/g, '') || ''}`);

  // PV1
  segments.push(`PV1||${record.patient_class}|${AGENCY_CODE}^^^Fairfax|||||||||||||${record.referral_source_code || ''}|||||||||||||||||||||||||||${formatHL7Date(record.admission_date)}|${formatHL7Date(record.discharge_date)}||||${record.discharge_status || ''}`);

  // ZAA
  const zaaFields = [
    record.type_of_residence || '',
    record.school_attendance || '',
    record.education_level || '',
    record.employment_status || '',
    record.prior_episodes || '',
    record.drug_type_primary || '',
    record.method_primary || '',
    record.frequency_primary || '',
    record.age_first_use_primary || '',
    record.drug_type_secondary || '',
    record.method_secondary || '',
    record.frequency_secondary || '',
    record.age_first_use_secondary || '',
    record.drug_type_tertiary || '',
    record.method_tertiary || '',
    record.frequency_tertiary || '',
    record.age_first_use_tertiary || '',
    record.pregnant_status || '',
    record.gender_identity || '',
    record.smi_sed_status || '',
    record.independent_living_status || '',
    record.first_available_appointment ? formatHL7Date(record.first_available_appointment) : '',
    record.system_transaction_type || 'A',
  ];
  segments.push(`ZAA|${zaaFields.join('|')}`);

  // DG1
  diagnoses.forEach((dx, index) => {
    segments.push(`DG1|${index + 1}||${dx.diagnosis_code}^${dx.diagnosis_description || ''}^ICD10||${formatHL7Date(dx.diagnosis_start_date)}|${dx.diagnosis_type || 'A'}`);
  });

  // IN1
  insurances.forEach((ins, index) => {
    segments.push(`IN1|${index + 1}|${ins.plan_id || ''}|${ins.company_id || ''}|${ins.insurance_type || ''}|||||||||||${ins.medicaid_number || ''}`);
  });

  return segments.join('\r');
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function POST(_request: NextRequest) {
  const logger = createPipelineLogger();
  logger.start('Pipeline execution initiated');

  try {
    // EXTRACT: Pull all records from database
    logger.phaseStart('extract', 'Starting data extraction from database');
    const extractQuery = `
      SELECT
        p.id as patient_id,
        v.id as visit_id,
        p.consumer_id,
        p.first_name,
        p.last_name,
        p.middle_name,
        p.date_of_birth,
        p.gender_code,
        p.race_code,
        p.hispanic_origin_code,
        p.military_status,
        p.ssn,
        p.street_address,
        p.city,
        p.state,
        p.zip_code,
        p.phone,
        v.visit_number,
        v.patient_class,
        v.referral_source_code,
        v.admission_date,
        v.discharge_date,
        v.discharge_status,
        v.message_type,
        z.type_of_residence,
        z.school_attendance,
        z.education_level,
        z.employment_status,
        z.prior_episodes,
        z.drug_type_primary,
        z.method_primary,
        z.frequency_primary,
        z.age_first_use_primary,
        z.drug_type_secondary,
        z.method_secondary,
        z.frequency_secondary,
        z.age_first_use_secondary,
        z.drug_type_tertiary,
        z.method_tertiary,
        z.frequency_tertiary,
        z.age_first_use_tertiary,
        z.pregnant_status,
        z.gender_identity,
        z.smi_sed_status,
        z.independent_living_status,
        z.first_available_appointment,
        z.system_transaction_type
      FROM patient_visits v
      JOIN patients p ON v.patient_id = p.id
      LEFT JOIN zaa_segments z ON v.id = z.visit_id
      ORDER BY p.last_name, p.first_name
    `;

    const extractedRecords = await query<ExtractedRecord>(extractQuery);
    logger.info(`Extracted ${extractedRecords.length} records from database`);

    // Process each record
    logger.phaseStart('validate', 'Starting validation phase');
    const processedRecords = [];
    const validMessages: string[] = [];
    let validCount = 0;
    let rejectedCount = 0;

    for (const record of extractedRecords) {
      // VALIDATE
      const validationChecks = validateRecord(record);
      const hasFatalErrors = validationChecks.some(c => !c.passed && c.severity === 'FATAL');
      const isValid = !hasFatalErrors;

      // TRANSFORM (only if valid)
      const transformMappings = isValid ? buildTransformMappings(record) : [];

      // BUILD HL7 (only if valid)
      let hl7Message: string | null = null;
      if (isValid) {
        const diagnoses = await query<DiagnosisRecord>(
          'SELECT diagnosis_code, diagnosis_description, diagnosis_start_date, diagnosis_type FROM diagnoses WHERE visit_id = $1 ORDER BY set_id',
          [record.visit_id]
        );

        const insurances = await query<InsuranceRecord>(
          'SELECT plan_id, company_id, insurance_type, medicaid_number FROM insurances WHERE patient_id = $1 ORDER BY set_id',
          [record.patient_id]
        );

        hl7Message = buildHL7Message(record, diagnoses, insurances);
        validMessages.push(hl7Message);
        validCount++;
      } else {
        rejectedCount++;
      }

      processedRecords.push({
        record,
        validationChecks,
        isValid,
        transformMappings,
        hl7Message,
      });
    }

    logger.info(`Validation complete: ${validCount} valid, ${rejectedCount} rejected`);

    // LOAD: Write HL7 file
    logger.phaseStart('load', 'Starting HL7 file generation');
    let hl7FilePath: string | null = null;
    if (validMessages.length > 0) {
      const fileName = `DBHDS_ADT_${formatHL7DateTime()}.hl7`;
      hl7FilePath = path.join(MIRTH_OUTPUT_DIR, fileName);
      fs.writeFileSync(hl7FilePath, validMessages.join('\r\n'));
      logger.info(`HL7 file written: ${fileName}`, { path: hl7FilePath, messageCount: validMessages.length });
    } else {
      logger.warn('No valid messages to write - HL7 file not created');
    }

    // Generate batch ID
    const now = new Date();
    const batchId = `BATCH-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${now.getTime().toString().slice(-6)}`;
    logger.setBatchId(batchId);

    // Get submission mode info
    const submissionMode = getSubmissionMode();
    const directEnabled = isDBHDSDirectEnabled();
    const envMode = getEnvironmentMode();

    // Log completion
    logger.complete('Pipeline execution completed successfully', {
      processed: extractedRecords.length,
      valid: validCount,
      rejected: rejectedCount,
    });

    return NextResponse.json({
      success: true,
      batchId,
      runId: logger.getRunId(),
      extractedRecords,
      processedRecords,
      totalRecords: extractedRecords.length,
      validRecords: validCount,
      rejectedRecords: rejectedCount,
      hl7FilePath,
      submissionMode: getSubmissionModeLabel(submissionMode),
      submissionConfig: {
        mode: submissionMode,
        directEnabled,
        description: directEnabled
          ? 'Messages will be sent directly to DBHDS API'
          : 'Messages will be written for Mirth Connect pickup',
      },
      environmentMode: envMode,
      environmentModeLabel: getEnvironmentModeLabel(),
      isDemoMode: isDemoMode(),
    });
  } catch (error) {
    // Log the error
    logger.fatal('Pipeline execution failed', error, 'PIPELINE_ERROR');

    console.error('Transparent pipeline error:', error);
    return NextResponse.json(
      {
        error: 'Pipeline failed',
        details: String(error),
        runId: logger.getRunId(),
      },
      { status: 500 }
    );
  }
}
