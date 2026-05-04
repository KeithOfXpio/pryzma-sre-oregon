// Pryzma SRE Oregon - TypeScript Types
// Based on Oregon OHA ROADS EDI v2 Specifications

// ============================================
// ROADS Segment Types
// ============================================

/**
 * Treatment types determine which segments are required in a STATUS transaction.
 * See EDI Spec Table 4: Allowable Status file segment combinations.
 */
export type TreatmentType =
  | 'assessment'           // CPD only
  | 'behavioral_health'    // CPD + BHD
  | 'sud'                  // CPD + BHD + ADD (Substance Use Disorder)
  | 'co_occurring'         // CPD + BHD + ADD
  | 'mh_crisis'            // CPD + MCD
  | 'mobile_crisis'        // CPD + MCD + MOB
  | 'involuntary'          // CPD + INS
  | 'stabilization_intake' // CPD + SSI
  | 'stabilization_discharge' // CPD + SSI + SSD
  | 'bhrn'                 // CPD + BRN (Behavioral Health Resource Network)
  | 'reald';               // CPD + RLD

/** Segment identifiers used in ROADS flat files */
export type SegmentType = 'HDR' | 'CPD' | 'BHD' | 'ADD' | 'MCD' | 'MOB' | 'INS'
  | 'SSI' | 'SSD' | 'BRN' | 'RLD' | 'NMS' | 'TRL' | 'PRD';

/** Required segments per treatment type */
export const TREATMENT_SEGMENTS: Record<TreatmentType, SegmentType[]> = {
  assessment:              ['CPD'],
  behavioral_health:       ['CPD', 'BHD'],
  sud:                     ['CPD', 'BHD', 'ADD'],
  co_occurring:            ['CPD', 'BHD', 'ADD'],
  mh_crisis:               ['CPD', 'MCD'],
  mobile_crisis:           ['CPD', 'MCD', 'MOB'],
  involuntary:             ['CPD', 'INS'],
  stabilization_intake:    ['CPD', 'SSI'],
  stabilization_discharge: ['CPD', 'SSI', 'SSD'],
  bhrn:                    ['CPD', 'BRN'],
  reald:                   ['CPD', 'RLD'],
};

// ============================================
// ROADS File Types
// ============================================

export type ROADSFileType = 'STATUS' | 'SERVICE';

// ============================================
// Client Profile Data (CPD) - Core demographics
// ============================================

export interface ClientProfile {
  id?: number;
  facility_id: string;         // 9-digit MMIS ID
  roads_id?: string;           // Alternate provider ID (if no MMIS)
  transaction_id: string;      // Unique within batch (1-50 chars)
  transaction_type?: string;   // Empty or "Change"
  original_client_id?: string; // When correcting a Client ID

  // Demographics
  last_name: string;
  first_name: string;
  middle_name?: string;
  last_name_at_birth?: string;
  suffix?: string;
  aliases?: ClientAlias[];     // Repeating record
  date_of_birth: string;       // CCYYMMDD
  ssn?: string;                // 9 digits, no dashes
  client_id: string;           // Unique per facility
  client_medicaid_id?: string; // AANNNNNA or AAANNNNA or NNNNNNNA

  // Location
  county_of_residence: string;    // 2-digit OR county code
  county_of_responsibility: string;

  // Identity
  gender_identity: string;        // Code value
  gender_identity_specified?: string;
  marital_status: string;
  primary_race_ethnicity: string;
  open_race_ethnicity?: string;
  race_ethnicity_identity?: string[];  // Multi-value
  other_specified_race_ethnicity?: string;
  veteran: string;                // Yes/No

  // Status
  client_tx_status: string;       // 01-11 treatment status code
  competitive_employment: string;
  living_arrangement: string;
  date_changed_living_arrangement?: string; // CCYYMMDD
  assessment_screening_date?: string;       // CCYYMMDD
  zip_code_of_residence?: string; // NNNNN
  screening_time?: string;        // HHMM

  // Metadata
  treatment_type: TreatmentType;
  created_at?: string;
  updated_at?: string;
}

export interface ClientAlias {
  alias_type: string;   // 01-09
  first_name?: string;
  middle_name?: string;
  last_name?: string;
}

// ============================================
// Behavioral Health Data (BHD)
// ============================================

export interface BehavioralHealthData {
  id?: number;
  client_profile_id: number;
  sid_number?: string;
  odl_oi_number?: string;
  state_of_residence?: string;
  tribal_affiliation?: string[];   // Multi-value
  bh_date_of_admission: string;    // CCYYMMDD
  total_dependents?: number;
  child_dependents?: number;
  treatment_plan_indicators?: string[];
  source_of_income?: string;
  estimated_gross_monthly_income?: number;
  legal_status?: string[];
  referred_from?: string[];
  referred_to?: string[];
  primary_health_insurance?: string;
  expected_source_of_payment?: string[];
  tobacco_use?: string;
  pregnant?: string;
  arrests_past_month?: number;
  total_arrests?: number;
  total_duii_arrests?: number;
  peer_delivered_services?: string;
  years_of_education?: string;
  diagnosis?: string[];            // ICD-10 codes, multi-value
  gaf_score?: number;
  bh_discharge_date?: string;      // CCYYMMDD
  last_seen_date?: string;         // CCYYMMDD — spec v1.38 renamed to "Client Last Contact Date BH"
  substance_use_reported?: string;
  last_date_substance_use?: string;
  treatment_service_setting?: string;
  treatment_type_code?: string;
  service_elements?: ServiceElement[];
  rendering_provider_id?: string;  // 9 digits
  community_restoration_start?: string;
  community_restoration_end?: string;
  duii_service_type?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ServiceElement {
  program: string;
  start_date?: string;  // CCYYMMDD
  end_date?: string;     // CCYYMMDD
}

// ============================================
// Addiction Detail Data (ADD)
// ============================================

export interface AddictionDetail {
  id?: number;
  client_profile_id: number;
  substance_problems: SubstanceProblem[];  // Up to 7
  addiction_assessed_loc?: string;
  addiction_current_loc?: string;
  frequency_self_help?: string;
  positive_tests?: number;
  children_in_residential?: ResidentialChild[];
  duii_completion_date?: string;   // CCYYMMDD
  sud_discharge_date?: string;     // CCYYMMDD
  client_last_contact_sud?: string; // CCYYMMDD
  sud_admission_date?: string;     // CCYYMMDD
  sud_treatment_status?: string;
  created_at?: string;
  updated_at?: string;
}

export interface SubstanceProblem {
  substance: string;         // Code value
  age_first_use?: string;
  frequency?: string;
  route?: string;
  medication_assisted?: string;
}

export interface ResidentialChild {
  child_dob: string;          // CCYYMMDD
  child_admission_date: string;
  child_discharge_date?: string;
}

// ============================================
// Mental Health Crisis Data (MCD)
// ============================================

export interface MentalHealthCrisis {
  id?: number;
  client_profile_id: number;
  legal_status?: string[];
  referred_from?: string[];
  referred_to?: string[];
  primary_health_insurance?: string;
  date_of_service: string;     // CCYYMMDD
  place_of_service: string;
  diagnosis?: string[];
  time_of_service: string;     // HHMM
  danger_suicide: string;
  danger_self_harm: string;
  danger_others: string;
  danger_property: string;
  created_at?: string;
  updated_at?: string;
}

// ============================================
// Mobile Crisis Data (MOB)
// ============================================

export interface MobileCrisis {
  id?: number;
  client_profile_id: number;
  known_idd?: string;
  caller_requesting_dispatch?: string;
  caller_specified?: string;
  response_location_zip?: string;
  dispatch_location?: string;
  responder?: string;
  reason_for_dispatch?: string;
  date_received_call?: string;     // CCYYMMDD
  time_received_call?: string;     // HHMM
  dispatch_date?: string;
  dispatch_time?: string;
  date_arrived?: string;
  time_arrived?: string;
  date_departure?: string;
  time_departure?: string;
  ert_checkin_completed?: string;
  ert_checkin_not_completed_reason?: string;
  max_response_time_exceeded_reason?: string;
  was_language_need_met?: string;
  ems_on_scene?: string;
  law_enforcement_on_scene?: string;
  disposition?: string;
  custody_required?: string;
  enrolled_in_stabilization?: string;
  followup_72hr?: string[];        // Multi-value
  abuse_reported?: string;
  created_at?: string;
  updated_at?: string;
}

// ============================================
// Involuntary Service Data (INS)
// ============================================

export interface InvoluntaryService {
  id?: number;
  client_profile_id: number;
  service_status: string;
  type_of_petition: string;
  date_of_petition: string;           // CCYYMMDD
  hearing_recommended: string;
  reason_for_hearing?: string[];
  date_of_commitment?: string;
  basis_for_involuntary?: string[];
  disposition_by_judge?: string;
  length_of_commitment?: string;
  service_setting_committed?: string;
  final_day_of_diversion?: string;    // CCYYMMDD
  civil_commitment_case_number?: string;
  county_case_number?: string;
  placement_types?: string[];
  is_placement_at_osh?: string;
  receiving_facility_name?: string;
  receiving_facility_street?: string;
  receiving_facility_city?: string;
  receiving_facility_state?: string;
  receiving_facility_postal_code?: string;
  transfer_authorized_by?: string;
  date_of_authorization?: string;     // CCYYMMDD
  created_at?: string;
  updated_at?: string;
}

// ============================================
// Non-Medicaid Service (NMS)
// ============================================

export interface NonMedicaidService {
  id?: number;
  facility_id: string;
  roads_id?: string;
  parent_provider_id?: string;
  service_transaction_id: string;
  rendering_provider_id?: string;
  adjustment_flag?: string;
  last_name_at_birth?: string;
  client_id: string;
  date_of_birth?: string;           // CCYYMMDD
  procedure_code: string;
  modifier?: string[];
  units: number;
  service_date?: string;            // CCYYMMDD (DB column — maps to Date of Service Begin)
  date_of_service_end?: string;     // CCYYMMDD (optional as of v1.39)
  place_of_service?: string;
  charges: number;                  // Billed charges (DB column name)
  diagnosis?: string[];
  is_cfaa_funded?: string;
  service_element?: string[];
  service_type?: string[];
  service_type_specified?: string;
  screening_outcome?: string;
  screening_outcome_assessment?: string;
  revenue_code?: string;            // Legacy field kept for DB compat
  created_at?: string;
  updated_at?: string;
}

// ============================================
// Batch & Submission Tracking
// ============================================

export interface ROADSBatch {
  id?: number;
  batch_number: string;        // Unique 1-6 digits
  file_type: ROADSFileType;
  facility_id: string;
  roads_id?: string;
  submission_date: string;     // CCYYMMDD
  contact_name: string;
  contact_phone: string;
  edi_version: string;         // "2" for EDI v2
  total_records: number;
  total_transactions: number;
  accepted_records: number;
  rejected_records: number;
  status: 'pending' | 'submitted' | 'accepted' | 'rejected' | 'partial';
  is_certification: boolean;   // CERT prefix files
  file_path?: string;
  results_xml_path?: string;
  submitted_at?: string;
  completed_at?: string;
  created_at?: string;
  updated_at?: string;
}

// ============================================
// Rejection / Results Tracking
// ============================================

export interface ROADSRejection {
  id?: number;
  batch_id: number;
  client_profile_id?: number;
  transaction_id: string;
  segment: SegmentType;
  field_number?: number;
  field_name?: string;
  error_code: string;
  error_message: string;
  severity: 'error' | 'warning';
  ai_suggestion?: string;
  fixed: boolean;
  fixed_at?: string;
  created_at?: string;
}

// ============================================
// Provider/Facility Registration
// ============================================

export interface Provider {
  id?: number;
  facility_id: string;           // 9-digit MMIS ID
  roads_id?: string;             // OHA-assigned ROADS ID
  agency_name: string;
  facility_name?: string;
  contact_name: string;
  contact_phone: string;
  contact_email?: string;
  sftp_username?: string;
  ehr_system: string;            // 'CareLogic' | 'NextGen' | etc.
  certification_status: 'pending' | 'status_cert_1' | 'status_cert_2'
    | 'nms_cert_1' | 'nms_cert_2' | 'certified';
  active: boolean;
  config_json?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

// ============================================
// Validation
// ============================================

export interface ValidationRule {
  id?: number;
  segment: SegmentType;
  field_number: number;
  field_name: string;
  rule_type: 'required' | 'format' | 'code_table' | 'date' | 'conditional' | 'length' | 'cross_field';
  severity: 'error' | 'warning';
  description: string;
  error_message_template: string;
  validation_regex?: string;
  code_table_name?: string;
  min_length?: number;
  max_length?: number;
  condition_json?: Record<string, unknown>;
  applies_to_treatment_types?: TreatmentType[];
  active: boolean;
  source_document?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ValidationError {
  segment: SegmentType;
  field_number: number;
  field_name: string;
  severity: 'error' | 'warning';
  rule_code: string;
  message: string;
  value?: string;
}

// ============================================
// Code Tables (OR-specific coded values)
// ============================================

export interface CodeTable {
  id?: number;
  table_name: string;           // e.g. 'gender_identity', 'county', 'substance'
  segment: SegmentType;
  field_number: number;
  description: string;
  version: string;
  active: boolean;
}

export interface CodeValue {
  id?: number;
  code_table_id: number;
  code: string;
  description: string;
  display_text?: string;
  sort_order?: number;
  active: boolean;
}
