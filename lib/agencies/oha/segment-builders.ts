// ROADS Segment Builders
// Builds individual segment strings (CPD, BHD, ADD, MCD, MOB, INS, NMS)
// per OHA EDI v2 field positions
// Based on Data Dictionary v1.39 (3/23/2026) + EDI Specs v1.52 (3/23/2026)
//
// Each builder takes a typed record and returns the asterisk-delimited,
// tilde-terminated segment string.

import {
  ClientProfile,
  BehavioralHealthData,
  AddictionDetail,
  MentalHealthCrisis,
  MobileCrisis,
  InvoluntaryService,
  NonMedicaidService,
  SubstanceProblem,
  ServiceElement,
  ResidentialChild,
} from '../../types';

// ============================================
// Utility: join fields with * delimiter, end with ~
// ============================================

function buildSegment(segmentId: string, fields: string[]): string {
  return [segmentId, ...fields, ''].join('*') + '~';
}

/** Parse a value that might be a JSON string or already an array */
function ensureArray(val: unknown): any[] {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    // Could be pipe-delimited or JSON
    if (val.startsWith('[')) {
      try { return JSON.parse(val); } catch { return []; }
    }
    return val.split('|').filter(Boolean);
  }
  return [];
}

/** Join multi-value array with pipe delimiter */
function multiValue(values?: string[] | string): string {
  const arr = ensureArray(values);
  if (arr.length === 0) return '';
  return arr.join('|');
}

/** Format alias repeating record: type:first:middle:last separated by | */
function formatAliases(aliases?: { alias_type: string; first_name?: string; middle_name?: string; last_name?: string }[] | string): string {
  const arr = ensureArray(aliases);
  if (arr.length === 0) return '';
  return arr.map((a: any) =>
    `${a.alias_type || ''}:${a.first_name || ''}:${a.middle_name || ''}:${a.last_name || ''}`
  ).join('|');
}

/** Format substance problems: substance:age:freq:route:mat separated by | */
function formatSubstances(problems?: SubstanceProblem[] | string): string {
  const arr = ensureArray(problems);
  if (arr.length === 0) return '';
  return arr.map((p: any) =>
    `${p.substance}:${p.age_first_use || ''}:${p.frequency || ''}:${p.route || ''}:${p.medication_assisted || ''}`
  ).join('|');
}

/** Format service elements: program:start:end separated by | */
function formatServiceElements(elements?: ServiceElement[] | string): string {
  const arr = ensureArray(elements);
  if (arr.length === 0) return '';
  return arr.map((e: any) =>
    `${e.program}:${e.start_date || ''}:${e.end_date || ''}`
  ).join('|');
}

/** Format children in residential: dob:admission:discharge separated by | */
function formatResidentialChildren(children?: ResidentialChild[] | string): string {
  const arr = ensureArray(children);
  if (arr.length === 0) return '';
  return arr.map((c: any) =>
    `${c.child_dob}:${c.child_admission_date}:${c.child_discharge_date || ''}`
  ).join('|');
}

function s(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return '';
  return String(val);
}

// ============================================
// CPD Segment Builder (33 fields)
// ============================================

export function buildCPDSegment(cpd: ClientProfile): string {
  // Field positions per EDI v2 spec Table 6
  const fields = [
    s(cpd.facility_id),                          // 2: Facility ID
    s(cpd.roads_id),                             // 3: ROADS ID
    s(cpd.transaction_id),                       // 4: Status Transaction ID
    s(cpd.transaction_type),                     // 5: Transaction Type
    s(cpd.original_client_id),                   // 6: Original Client ID
    s(cpd.last_name),                            // 7: Last Name
    s(cpd.first_name),                           // 8: First Name
    s(cpd.middle_name),                          // 9: Middle Name
    s(cpd.last_name_at_birth),                   // 10: Last Name at Birth
    s(cpd.suffix),                               // 11: Suffix
    formatAliases(cpd.aliases),                  // 12: Alias (repeating)
    s(cpd.date_of_birth),                        // 13: Date of Birth
    s(cpd.ssn),                                  // 14: SSN
    s(cpd.client_id),                            // 15: Client ID
    s(cpd.client_medicaid_id),                   // 16: Client Medicaid ID
    s(cpd.county_of_residence),                  // 17: County of Residence
    s(cpd.county_of_responsibility),             // 18: County of Responsibility
    s(cpd.gender_identity),                      // 19: Gender Identity
    s(cpd.gender_identity_specified),            // 20: Gender Identity Specified
    s(cpd.marital_status),                       // 21: Marital Status
    s(cpd.primary_race_ethnicity),               // 22: Primary Race Ethnicity
    s(cpd.open_race_ethnicity),                  // 23: Open Race Ethnicity
    multiValue(cpd.race_ethnicity_identity),     // 24: Race Ethnicity Identity
    s(cpd.other_specified_race_ethnicity),       // 25: Other Specified
    s(cpd.veteran),                              // 26: Veteran
    s(cpd.client_tx_status),                     // 27: Client Tx Status
    s(cpd.competitive_employment),               // 28: Competitive Employment
    s(cpd.living_arrangement),                   // 29: Living Arrangement
    s(cpd.date_changed_living_arrangement),      // 30: Date Changed Living
    s(cpd.assessment_screening_date),            // 31: Assessment/Screening Date
    s(cpd.zip_code_of_residence),                // 32: Zip Code
    s(cpd.screening_time),                       // 33: Screening Time
  ];

  return buildSegment('CPD', fields);
}

// ============================================
// BHD Segment Builder (36 fields)
// ============================================

export function buildBHDSegment(bhd: BehavioralHealthData): string {
  const fields = [
    s(bhd.sid_number),                            // 2: SID Number
    s(bhd.odl_oi_number),                         // 3: ODL/OI Number
    s(bhd.state_of_residence),                    // 4: State of Residence
    multiValue(bhd.tribal_affiliation),           // 5: Tribal Affiliation
    s(bhd.bh_date_of_admission),                  // 6: BH Date of Admission
    s(bhd.total_dependents),                      // 7: Total Dependents
    s(bhd.child_dependents),                      // 8: Child Dependents
    multiValue(bhd.treatment_plan_indicators),    // 9: Treatment Plan Indicators
    s(bhd.source_of_income),                      // 10: Source of Income
    s(bhd.estimated_gross_monthly_income),        // 11: Est. Monthly Income
    multiValue(bhd.legal_status),                 // 12: Legal Status
    multiValue(bhd.referred_from),                // 13: Referred From
    multiValue(bhd.referred_to),                  // 14: Referred To
    s(bhd.primary_health_insurance),              // 15: Primary Health Insurance
    multiValue(bhd.expected_source_of_payment),   // 16: Expected Source of Payment
    s(bhd.tobacco_use),                           // 17: Tobacco Use
    s(bhd.pregnant),                              // 18: Pregnant
    s(bhd.arrests_past_month),                    // 19: Arrests Past Month
    s(bhd.total_arrests),                         // 20: Total Arrests
    s(bhd.total_duii_arrests),                    // 21: Total DUII Arrests
    s(bhd.peer_delivered_services),               // 22: Peer Delivered Services
    s(bhd.years_of_education),                    // 23: Years of Education
    multiValue(bhd.diagnosis),                    // 24: Diagnosis
    s(bhd.gaf_score),                             // 25: GAF Score
    s(bhd.bh_discharge_date),                     // 26: BH Discharge Date
    s(bhd.last_seen_date),                        // 27: Client Last Contact Date BH (was "Last Seen Date" pre-v1.38)
    s(bhd.substance_use_reported),                // 28: Substance Use Reported
    s(bhd.last_date_substance_use),               // 29: Last Date of Substance Use
    s(bhd.treatment_service_setting),             // 30: Treatment Service Setting
    s(bhd.treatment_type_code),                   // 31: Treatment Type
    formatServiceElements(bhd.service_elements),  // 32: Service Elements
    s(bhd.rendering_provider_id),                 // 33: Rendering Provider ID
    s(bhd.community_restoration_start),           // 34: CRS Start Date
    s(bhd.community_restoration_end),             // 35: CRS End Date
    s(bhd.duii_service_type),                     // 36: DUII Service Type
  ];

  return buildSegment('BHD', fields);
}

// ============================================
// ADD Segment Builder (12 fields)
// ============================================

export function buildADDSegment(add: AddictionDetail): string {
  const fields = [
    formatSubstances(add.substance_problems),      // 2: Substance Problems
    s(add.addiction_assessed_loc),                  // 3: Assessed LOC
    s(add.addiction_current_loc),                   // 4: Current LOC
    s(add.frequency_self_help),                     // 5: Self-Help Frequency
    s(add.positive_tests),                          // 6: Positive Tests
    formatResidentialChildren(add.children_in_residential), // 7: Children in Residential
    s(add.duii_completion_date),                    // 8: DUII Completion Date
    s(add.sud_discharge_date),                      // 9: SUD Discharge Date
    s(add.client_last_contact_sud),                 // 10: Client Last Contact SUD
    s(add.sud_admission_date),                      // 11: SUD Admission Date
    s(add.sud_treatment_status),                    // 12: SUD Treatment Status
  ];

  return buildSegment('ADD', fields);
}

// ============================================
// MCD Segment Builder (14 fields)
// ============================================

export function buildMCDSegment(mcd: MentalHealthCrisis): string {
  const fields = [
    multiValue(mcd.legal_status),                  // 2: Legal Status
    multiValue(mcd.referred_from),                 // 3: Referred From
    multiValue(mcd.referred_to),                   // 4: Referred To
    s(mcd.primary_health_insurance),               // 5: Primary Health Insurance
    s(mcd.date_of_service),                        // 6: Date of Service
    s(mcd.place_of_service),                       // 7: Place of Service
    multiValue(mcd.diagnosis),                     // 8: Diagnosis
    s(mcd.time_of_service),                        // 9: Time of Service
    s(mcd.danger_suicide),                         // 10: Danger of Suicide
    s(mcd.danger_self_harm),                       // 11: Danger of Self-Harm
    s(mcd.danger_others),                          // 12: Danger to Others
    s(mcd.danger_property),                        // 13: Danger to Property
  ];

  return buildSegment('MCD', fields);
}

// ============================================
// MOB Segment Builder (27 fields)
// ============================================

export function buildMOBSegment(mob: MobileCrisis): string {
  const fields = [
    s(mob.known_idd),                              // 2: Known IDD
    s(mob.caller_requesting_dispatch),             // 3: Caller Requesting Dispatch
    s(mob.caller_specified),                       // 4: Caller Specified
    s(mob.response_location_zip),                  // 5: MC Response Location Zip
    s(mob.dispatch_location),                      // 6: Dispatch Location
    s(mob.responder),                              // 7: Responder
    s(mob.reason_for_dispatch),                    // 8: Reason for Dispatch
    s(mob.date_received_call),                     // 9: Date Received Call
    s(mob.time_received_call),                     // 10: Time Received Call
    s(mob.dispatch_date),                          // 11: Dispatch Date
    s(mob.dispatch_time),                          // 12: Dispatch Time
    s(mob.date_arrived),                           // 13: Date Arrived
    s(mob.time_arrived),                           // 14: Time Arrived
    s(mob.date_departure),                         // 15: Date Departure
    s(mob.time_departure),                         // 16: Time Departure
    s(mob.ert_checkin_completed),                  // 17: ERT Check-In Completed
    s(mob.ert_checkin_not_completed_reason),       // 18: ERT Not Completed Reason
    s(mob.max_response_time_exceeded_reason),      // 19: Max Response Time Exceeded
    s(mob.was_language_need_met),                  // 20: Was Language Need Met
    s(mob.ems_on_scene),                           // 21: EMS on Scene
    s(mob.law_enforcement_on_scene),               // 22: Law Enforcement on Scene
    s(mob.disposition),                            // 23: Disposition
    s(mob.custody_required),                       // 24: Custody Required
    s(mob.enrolled_in_stabilization),              // 25: Enrolled in Stabilization
    multiValue(mob.followup_72hr),                 // 26: Follow-Up 72hr
    s(mob.abuse_reported),                         // 27: Abuse Reported
  ];

  return buildSegment('MOB', fields);
}

// ============================================
// INS Segment Builder (23 fields)
// ============================================

export function buildINSSegment(ins: InvoluntaryService): string {
  const fields = [
    s(ins.service_status),                         // 2: Service Status
    s(ins.type_of_petition),                       // 3: Type of Petition / NMI
    s(ins.date_of_petition),                       // 4: Date of Petition / NMI
    s(ins.hearing_recommended),                    // 5: Hearing Recommended
    multiValue(ins.reason_for_hearing),            // 6: Reason for Hearing/Diversion
    s(ins.date_of_commitment),                     // 7: Date of Commitment
    multiValue(ins.basis_for_involuntary),         // 8: Basis for Involuntary Services
    s(ins.disposition_by_judge),                   // 9: Disposition by Judge
    s(ins.length_of_commitment),                   // 10: Length of Commitment
    s(ins.service_setting_committed),              // 11: Service Setting if Committed
    s(ins.final_day_of_diversion),                 // 12: Final Day of Diversion
    s(ins.civil_commitment_case_number),           // 13: Civil Commitment Case Number
    s(ins.county_case_number),                     // 14: County Case Number
    multiValue(ins.placement_types),               // 15: Placement Types
    s(ins.is_placement_at_osh),                    // 16: Is Placement at OSH
    s(ins.receiving_facility_name),                // 17: Receiving Facility Name
    s(ins.receiving_facility_street),              // 18: Receiving Facility Street
    s(ins.receiving_facility_city),                // 19: Receiving Facility City
    s(ins.receiving_facility_state),               // 20: Receiving Facility State
    s(ins.receiving_facility_postal_code),         // 21: Receiving Facility Postal Code
    s(ins.transfer_authorized_by),                 // 22: Transfer Authorized By
    s(ins.date_of_authorization),                  // 23: Date of Authorization
  ];

  return buildSegment('INS', fields);
}

// ============================================
// NMS Segment Builder (23 fields per EDI v2 spec v1.52)
// ============================================

export function buildNMSSegment(nms: NonMedicaidService): string {
  const fields = [
    s(nms.facility_id),                            // 1: Facility ID
    s(nms.roads_id),                               // 2: ROADS ID
    s(nms.parent_provider_id),                     // 3: Parent Provider ID
    s(nms.service_transaction_id),                 // 4: Service Transaction ID
    s(nms.rendering_provider_id),                  // 5: Rendering Provider ID
    s(nms.adjustment_flag),                        // 6: Adjustment Flag
    s(nms.last_name_at_birth),                     // 7: Last Name at Birth
    s(nms.client_id),                              // 8: Client ID
    s(nms.date_of_birth),                          // 9: Date of Birth
    s(nms.procedure_code),                         // 10: Procedure Code
    multiValue(nms.modifier),                      // 11: Modifier
    s(nms.units),                                  // 12: Number of Units
    s(nms.service_date),                           // 13: Date of Service Begin
    s(nms.date_of_service_end),                    // 14: Date of Service End (optional v1.39)
    s(nms.place_of_service),                       // 15: Place of Service
    s(nms.charges),                                // 16: Billed Charges
    multiValue(nms.diagnosis),                     // 17: Diagnosis
    s(nms.is_cfaa_funded),                         // 18: Is CFAA Funded
    multiValue(nms.service_element),               // 19: Service Element / Program
    multiValue(nms.service_type),                  // 20: Service Type
    s(nms.service_type_specified),                 // 21: Service Type Specified
    s(nms.screening_outcome),                      // 22: Screening Outcome
    s(nms.screening_outcome_assessment),           // 23: Screening Outcome if Referred
  ];

  return buildSegment('NMS', fields);
}
