'use client';

import { useState } from 'react';
import {
  Database,
  Key,
  Link,
  ChevronDown,
  ChevronRight,
  User,
  Calendar,
  ClipboardList,
  Stethoscope,
  CreditCard,
  Package,
  Mail,
  MailCheck,
  AlertTriangle,
  PauseCircle,
  Lock,
  Activity,
  Bot,
  BarChart3,
  Bell,
  MessageSquare,
  Scissors,
} from 'lucide-react';

// ── Color groups ──
// Patient/Clinical:  text-blue-600
// Insurance:         text-teal-600
// Batch/HL7/Pipeline: text-indigo-600
// Error/Rejection:   text-orange-600
// AI:               text-purple-600
// Admin/Ops:        text-gray-600
// Alerts:           text-amber-500

interface TableSchema {
  name: string;
  description: string;
  icon: React.ElementType;
  iconColor: string;
  columns: {
    name: string;
    type: string;
    nullable: boolean;
    pk?: boolean;
    fk?: string;
    description: string;
  }[];
}

const tables: TableSchema[] = [
  // ═══════════════════════════════════
  // Patient / Clinical Data
  // ═══════════════════════════════════
  {
    name: 'patients',
    description: 'Core patient demographics and identification (PID segment)',
    icon: User,
    iconColor: 'text-blue-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'consumer_id', type: 'TEXT', nullable: false, description: 'Agency-assigned patient ID (max 10 chars)' },
      { name: 'first_name', type: 'TEXT', nullable: false, description: 'Patient first name (1-50 chars)' },
      { name: 'last_name', type: 'TEXT', nullable: false, description: 'Patient last name (1-50 chars)' },
      { name: 'middle_name', type: 'TEXT', nullable: true, description: 'Patient middle name' },
      { name: 'date_of_birth', type: 'DATE', nullable: true, description: 'DOB in YYYY-MM-DD format' },
      { name: 'gender_code', type: 'TEXT', nullable: true, description: 'DBHDS gender code (01A, 02A, 97A, 98A)' },
      { name: 'race_code', type: 'TEXT', nullable: true, description: 'DBHDS race code' },
      { name: 'hispanic_origin_code', type: 'TEXT', nullable: true, description: 'Hispanic origin code' },
      { name: 'military_status', type: 'TEXT', nullable: true, description: 'Military status code' },
      { name: 'ssn', type: 'TEXT', nullable: true, description: 'Social Security Number (9 digits)' },
      { name: 'street_address', type: 'TEXT', nullable: true, description: 'Street address' },
      { name: 'city', type: 'TEXT', nullable: true, description: 'City name' },
      { name: 'state', type: 'TEXT', nullable: true, description: 'State code (2 letters)' },
      { name: 'zip_code', type: 'TEXT', nullable: true, description: 'ZIP code (5 or 9 digits)' },
      { name: 'county_fips', type: 'TEXT', nullable: true, description: 'County FIPS code' },
      { name: 'phone', type: 'TEXT', nullable: true, description: 'Phone number (10 digits)' },
      { name: 'email', type: 'TEXT', nullable: true, description: 'Email address' },
      { name: 'ng_create_timestamp', type: 'TIMESTAMPTZ', nullable: true, description: 'NextGen record creation timestamp' },
      { name: 'ng_modify_timestamp', type: 'TIMESTAMPTZ', nullable: true, description: 'NextGen record modification timestamp' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Record creation timestamp' },
      { name: 'updated_at', type: 'TIMESTAMP', nullable: false, description: 'Last update timestamp' },
    ],
  },
  {
    name: 'patient_visits',
    description: 'Admission and discharge records (PV1 segment)',
    icon: Calendar,
    iconColor: 'text-blue-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'patient_id', type: 'INTEGER', nullable: false, fk: 'patients(id)', description: 'Foreign key to patients' },
      { name: 'visit_number', type: 'TEXT', nullable: false, description: 'Unique visit identifier' },
      { name: 'patient_class', type: 'TEXT', nullable: false, description: 'Patient class (default: O)' },
      { name: 'referral_source_code', type: 'TEXT', nullable: true, description: 'Referral source code' },
      { name: 'admission_date', type: 'DATE', nullable: true, description: 'Admission date' },
      { name: 'discharge_date', type: 'DATE', nullable: true, description: 'Discharge date' },
      { name: 'discharge_status', type: 'TEXT', nullable: true, description: 'Discharge status code' },
      { name: 'message_type', type: 'TEXT', nullable: false, description: 'ADT message type (A01, A03, A05, A08)' },
      { name: 'last_submitted_at', type: 'TIMESTAMP', nullable: true, description: 'When last sent to state agency' },
      { name: 'last_submitted_type', type: 'TEXT', nullable: true, description: 'Last submitted message type' },
      { name: 'ng_create_timestamp', type: 'TIMESTAMPTZ', nullable: true, description: 'NextGen record creation timestamp' },
      { name: 'ng_modify_timestamp', type: 'TIMESTAMPTZ', nullable: true, description: 'NextGen record modification timestamp' },
      { name: 'extraction_id', type: 'TEXT', nullable: true, description: 'Extract batch ID from EHR push' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Record creation timestamp' },
      { name: 'updated_at', type: 'TIMESTAMP', nullable: false, description: 'Last update timestamp' },
    ],
  },
  {
    name: 'zaa_segments',
    description: 'Behavioral health data - ZAA custom segment (60 fields, spec v2.1)',
    icon: ClipboardList,
    iconColor: 'text-blue-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'patient_id', type: 'INTEGER', nullable: false, fk: 'patients(id)', description: 'Foreign key to patients' },
      { name: 'visit_id', type: 'INTEGER', nullable: false, fk: 'patient_visits(id)', description: 'Foreign key to visits' },
      { name: 'type_of_residence', type: 'TEXT', nullable: true, description: 'ZAA.1 - Residence type code' },
      { name: 'school_attendance', type: 'TEXT', nullable: true, description: 'ZAA.2 - School attendance code' },
      { name: 'education_level', type: 'TEXT', nullable: true, description: 'ZAA.3 - Education level code' },
      { name: 'employment_status', type: 'TEXT', nullable: true, description: 'ZAA.4 - Employment status code' },
      { name: 'prior_episodes', type: 'TEXT', nullable: true, description: 'ZAA.5 - Prior treatment episodes' },
      { name: 'drug_type_primary', type: 'TEXT', nullable: true, description: 'ZAA.6 - Primary drug type' },
      { name: 'method_primary', type: 'TEXT', nullable: true, description: 'ZAA.7 - Primary drug method of use' },
      { name: 'frequency_primary', type: 'TEXT', nullable: true, description: 'ZAA.8 - Primary drug frequency' },
      { name: 'age_first_use_primary', type: 'TEXT', nullable: true, description: 'ZAA.9 - Age at first use (primary)' },
      { name: 'drug_type_secondary', type: 'TEXT', nullable: true, description: 'ZAA.10 - Secondary drug type' },
      { name: 'method_secondary', type: 'TEXT', nullable: true, description: 'ZAA.11 - Secondary drug method' },
      { name: 'frequency_secondary', type: 'TEXT', nullable: true, description: 'ZAA.12 - Secondary drug frequency' },
      { name: 'age_first_use_secondary', type: 'TEXT', nullable: true, description: 'ZAA.13 - Age at first use (secondary)' },
      { name: 'drug_type_tertiary', type: 'TEXT', nullable: true, description: 'ZAA.14 - Tertiary drug type' },
      { name: 'method_tertiary', type: 'TEXT', nullable: true, description: 'ZAA.15 - Tertiary drug method' },
      { name: 'frequency_tertiary', type: 'TEXT', nullable: true, description: 'ZAA.16 - Tertiary drug frequency' },
      { name: 'age_first_use_tertiary', type: 'TEXT', nullable: true, description: 'ZAA.17 - Age at first use (tertiary)' },
      { name: 'arrests_prior_30_days', type: 'TEXT', nullable: true, description: 'ZAA.18 - Arrests in prior 30 days' },
      { name: 'social_connectedness', type: 'TEXT', nullable: true, description: 'ZAA.19 - Social connectedness' },
      { name: 'smi_sed_status', type: 'TEXT', nullable: true, description: 'ZAA.20 - SMI/SED status' },
      { name: 'system_transaction_type', type: 'TEXT', nullable: false, description: 'ZAA.21 - Transaction type (A/C/D)' },
      { name: 'client_transaction_type', type: 'TEXT', nullable: true, description: 'ZAA.22 - Client transaction type' },
      { name: 'discharge_client_transaction_type', type: 'TEXT', nullable: true, description: 'ZAA.23 - Discharge transaction type' },
      { name: 'first_available_appointment', type: 'DATE', nullable: true, description: 'ZAA.24 - First available appointment' },
      { name: 'female_with_dependent_children', type: 'TEXT', nullable: true, description: 'ZAA.25 - Female with dependent children' },
      { name: 'independent_living_status', type: 'TEXT', nullable: true, description: 'ZAA.26 - Independent living status' },
      { name: 'pregnant_status', type: 'TEXT', nullable: true, description: 'ZAA.27 - Pregnant status' },
      { name: 'gender_identity', type: 'TEXT', nullable: true, description: 'ZAA.28 - Gender identity' },
      { name: 'assessment_columbia_date', type: 'DATE', nullable: true, description: 'ZAA.29 - Columbia Suicide assessment date' },
      { name: 'assessment_columbia_value', type: 'TEXT', nullable: true, description: 'ZAA.30 - Columbia Suicide score' },
      { name: 'assessment_bmi_date', type: 'DATE', nullable: true, description: 'ZAA.31 - BMI assessment date' },
      { name: 'assessment_bmi_value', type: 'TEXT', nullable: true, description: 'ZAA.32 - BMI value' },
      { name: 'assessment_bmi_followup_date', type: 'DATE', nullable: true, description: 'ZAA.33 - BMI follow-up date' },
      { name: 'assessment_bmi_followup_value', type: 'TEXT', nullable: true, description: 'ZAA.34 - BMI follow-up value' },
      { name: 'assessment_phq9_date', type: 'DATE', nullable: true, description: 'ZAA.35 - PHQ-9 screening date' },
      { name: 'assessment_phq9_value', type: 'TEXT', nullable: true, description: 'ZAA.36 - PHQ-9 score' },
      { name: 'assessment_same_day_access_date', type: 'DATE', nullable: true, description: 'ZAA.37 - Same day access date' },
      { name: 'assessment_same_day_access_value', type: 'TEXT', nullable: true, description: 'ZAA.38 - Same day access value' },
      { name: 'assessment_first_appt_offered_date', type: 'DATE', nullable: true, description: 'ZAA.39 - First appt offered date' },
      { name: 'assessment_first_appt_offered_value', type: 'TEXT', nullable: true, description: 'ZAA.40 - First appt offered value' },
      { name: 'assessment_primary_care_date', type: 'DATE', nullable: true, description: 'ZAA.41 - Primary care screening date' },
      { name: 'assessment_primary_care_value', type: 'TEXT', nullable: true, description: 'ZAA.42 - Primary care screening value' },
      { name: 'assessment_antipsychotic_date', type: 'DATE', nullable: true, description: 'ZAA.43 - Antipsychotic assessment date' },
      { name: 'assessment_antipsychotic_value', type: 'TEXT', nullable: true, description: 'ZAA.44 - Antipsychotic assessment value' },
      { name: 'assessment_metabolic_date', type: 'DATE', nullable: true, description: 'ZAA.45 - Metabolic screening date' },
      { name: 'assessment_metabolic_value', type: 'TEXT', nullable: true, description: 'ZAA.46 - Metabolic screening value' },
      { name: 'assessment_dla20_date', type: 'DATE', nullable: true, description: 'ZAA.47 - DLA-20 assessment date' },
      { name: 'assessment_dla20_value', type: 'TEXT', nullable: true, description: 'ZAA.48 - DLA-20 score' },
      { name: 'assessment_referral_dest_date', type: 'DATE', nullable: true, description: 'ZAA.49 - Referral destination date' },
      { name: 'assessment_referral_dest_value', type: 'TEXT', nullable: true, description: 'ZAA.50 - Referral destination code' },
      { name: 'assessment_tuberculosis_date', type: 'DATE', nullable: true, description: 'ZAA.51 - TB screening date (Program 300)' },
      { name: 'assessment_tuberculosis_value', type: 'TEXT', nullable: true, description: 'ZAA.52 - TB screening result' },
      { name: 'iv_drug_user', type: 'TEXT', nullable: true, description: 'ZAA.53 - IV drug user status (v2.1)' },
      { name: 'pamphlet', type: 'TEXT', nullable: true, description: 'ZAA.54 - Pamphlet provided (v2.1)' },
      { name: 'housing_stability', type: 'TEXT', nullable: true, description: 'ZAA.55 - Housing stability (v2.1)' },
      { name: 'allowed_to_contact', type: 'TEXT', nullable: true, description: 'ZAA.56 - Allowed to contact (v2.1)' },
      { name: 'first_episode_psychosis_date', type: 'DATE', nullable: true, description: 'ZAA.57 - First episode psychosis date (v2.1)' },
      { name: 'crisis_referral_timestamp', type: 'TIMESTAMP', nullable: true, description: 'ZAA.58 - Crisis referral timestamp (v2.1)' },
      { name: 'whodas_date', type: 'DATE', nullable: true, description: 'ZAA.59 - WHODAS 2.0 assessment date (v2.1)' },
      { name: 'whodas_cognition', type: 'TEXT', nullable: true, description: 'ZAA.59.1 - WHODAS cognition score' },
      { name: 'whodas_mobility', type: 'TEXT', nullable: true, description: 'ZAA.59.2 - WHODAS mobility score' },
      { name: 'whodas_self_care', type: 'TEXT', nullable: true, description: 'ZAA.59.3 - WHODAS self-care score' },
      { name: 'whodas_getting_along', type: 'TEXT', nullable: true, description: 'ZAA.59.4 - WHODAS getting along score' },
      { name: 'whodas_life_activities', type: 'TEXT', nullable: true, description: 'ZAA.59.5 - WHODAS life activities score' },
      { name: 'whodas_participation', type: 'TEXT', nullable: true, description: 'ZAA.60 - WHODAS participation score' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Record creation timestamp' },
      { name: 'updated_at', type: 'TIMESTAMP', nullable: false, description: 'Last update timestamp' },
    ],
  },
  {
    name: 'diagnoses',
    description: 'ICD-10 diagnosis codes (DG1 segment - repeatable)',
    icon: Stethoscope,
    iconColor: 'text-blue-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'patient_id', type: 'INTEGER', nullable: false, fk: 'patients(id)', description: 'Foreign key to patients' },
      { name: 'visit_id', type: 'INTEGER', nullable: false, fk: 'patient_visits(id)', description: 'Foreign key to visits' },
      { name: 'set_id', type: 'INTEGER', nullable: false, description: 'Sequence number (1, 2, 3...)' },
      { name: 'diagnosis_code', type: 'TEXT', nullable: false, description: 'ICD-10 diagnosis code' },
      { name: 'diagnosis_description', type: 'TEXT', nullable: true, description: 'Diagnosis description' },
      { name: 'diagnosis_start_date', type: 'DATE', nullable: true, description: 'Diagnosis start date' },
      { name: 'diagnosis_end_date', type: 'DATE', nullable: true, description: 'Diagnosis end date' },
      { name: 'diagnosis_type', type: 'TEXT', nullable: true, description: 'Diagnosis type (A=Admitting, W=Working, F=Final)' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Record creation timestamp' },
    ],
  },
  {
    name: 'procedures',
    description: 'Service procedures (PR1 segment - repeatable, v2.1)',
    icon: Scissors,
    iconColor: 'text-blue-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'patient_id', type: 'INTEGER', nullable: false, fk: 'patients(id)', description: 'Foreign key to patients' },
      { name: 'visit_id', type: 'INTEGER', nullable: false, fk: 'patient_visits(id)', description: 'Foreign key to visits' },
      { name: 'set_id', type: 'INTEGER', nullable: false, description: 'Sequence number (1, 2, 3...)' },
      { name: 'procedure_code', type: 'TEXT', nullable: false, description: 'Procedure code (CPT/HCPCS)' },
      { name: 'coding_system', type: 'TEXT', nullable: true, description: 'Coding system (CPT4, HCPCS, etc.)' },
      { name: 'procedure_date', type: 'DATE', nullable: true, description: 'Date of procedure' },
      { name: 'service_modality', type: 'TEXT', nullable: true, description: 'Service modality code' },
      { name: 'associated_diagnosis_code', type: 'TEXT', nullable: true, description: 'Linked ICD-10 diagnosis' },
      { name: 'modifiers', type: 'TEXT', nullable: true, description: 'Procedure modifiers' },
      { name: 'procedure_identifier', type: 'TEXT', nullable: true, description: 'Unique procedure identifier' },
      { name: 'action_code', type: 'TEXT', nullable: true, description: 'Action code (A=Add, default)' },
      { name: 'service_location', type: 'TEXT', nullable: true, description: 'Service location code' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Record creation timestamp' },
    ],
  },

  // ═══════════════════════════════════
  // Insurance
  // ═══════════════════════════════════
  {
    name: 'insurances',
    description: 'Insurance coverage information (IN1 segment - repeatable)',
    icon: CreditCard,
    iconColor: 'text-teal-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'patient_id', type: 'INTEGER', nullable: false, fk: 'patients(id)', description: 'Foreign key to patients' },
      { name: 'set_id', type: 'INTEGER', nullable: false, description: 'Sequence number (1, 2, 3...)' },
      { name: 'plan_id', type: 'TEXT', nullable: false, description: 'Insurance plan ID' },
      { name: 'company_id', type: 'TEXT', nullable: false, description: 'Insurance company ID' },
      { name: 'insurance_type', type: 'TEXT', nullable: true, description: 'Insurance type code' },
      { name: 'medicaid_number', type: 'TEXT', nullable: true, description: 'Medicaid number (12 digits)' },
      { name: 'plan_effective_date', type: 'DATE', nullable: true, description: 'Plan effective date' },
      { name: 'plan_expiration_date', type: 'DATE', nullable: true, description: 'Plan expiration date' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Record creation timestamp' },
    ],
  },

  // ═══════════════════════════════════
  // Batch / HL7 / Pipeline
  // ═══════════════════════════════════
  {
    name: 'batches',
    description: 'Batch submission tracking',
    icon: Package,
    iconColor: 'text-indigo-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'batch_id', type: 'TEXT', nullable: false, description: 'Unique batch identifier' },
      { name: 'status', type: 'TEXT', nullable: false, description: 'Status: pending, processing, completed, failed' },
      { name: 'total_records', type: 'INTEGER', nullable: false, description: 'Total records in batch' },
      { name: 'valid_records', type: 'INTEGER', nullable: false, description: 'Records passing validation' },
      { name: 'rejected_records', type: 'INTEGER', nullable: false, description: 'Records failing validation' },
      { name: 'hl7_file_path', type: 'TEXT', nullable: true, description: 'Path to generated HL7 file' },
      { name: 'started_at', type: 'TIMESTAMP', nullable: true, description: 'Processing start time' },
      { name: 'completed_at', type: 'TIMESTAMP', nullable: true, description: 'Processing end time' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Batch creation timestamp' },
    ],
  },
  {
    name: 'hl7_messages',
    description: 'Individual HL7 messages generated per patient/visit',
    icon: Mail,
    iconColor: 'text-indigo-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'batch_id', type: 'INTEGER', nullable: false, fk: 'batches(id)', description: 'Foreign key to batch' },
      { name: 'patient_id', type: 'INTEGER', nullable: true, fk: 'patients(id)', description: 'Foreign key to patient' },
      { name: 'visit_id', type: 'INTEGER', nullable: true, fk: 'patient_visits(id)', description: 'Foreign key to visit' },
      { name: 'message_control_id', type: 'TEXT', nullable: false, description: 'Unique HL7 message control ID' },
      { name: 'message_type', type: 'TEXT', nullable: false, description: 'ADT message type (A01, A03, etc.)' },
      { name: 'hl7_content', type: 'TEXT', nullable: false, description: 'Full HL7 message content' },
      { name: 'status', type: 'TEXT', nullable: false, description: 'Status: pending, sent, accepted, rejected' },
      { name: 'validation_status', type: 'TEXT', nullable: false, description: 'Validation status: pending, passed, failed' },
      { name: 'validation_errors_json', type: 'TEXT', nullable: true, description: 'Validation errors as JSON' },
      { name: 'sent_at', type: 'TIMESTAMP', nullable: true, description: 'When message was sent to state agency' },
      { name: 'ack_received_at', type: 'TIMESTAMP', nullable: true, description: 'When ACK/NAK was received' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Record creation timestamp' },
      { name: 'updated_at', type: 'TIMESTAMP', nullable: false, description: 'Last update timestamp' },
    ],
  },
  {
    name: 'hl7_ack_responses',
    description: 'ACK/NAK responses from state agency',
    icon: MailCheck,
    iconColor: 'text-indigo-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'message_id', type: 'INTEGER', nullable: false, fk: 'hl7_messages(id)', description: 'Foreign key to HL7 message' },
      { name: 'ack_code', type: 'TEXT', nullable: false, description: 'ACK code (AA=Accepted, AE=Error, AR=Rejected)' },
      { name: 'ack_type', type: 'TEXT', nullable: true, description: 'Type of acknowledgment' },
      { name: 'error_code', type: 'TEXT', nullable: true, description: 'State agency error code if rejected' },
      { name: 'error_segment', type: 'TEXT', nullable: true, description: 'HL7 segment with error' },
      { name: 'error_field', type: 'TEXT', nullable: true, description: 'Field position with error' },
      { name: 'error_message', type: 'TEXT', nullable: true, description: 'Error description from state agency' },
      { name: 'raw_ack', type: 'TEXT', nullable: true, description: 'Raw ACK message content' },
      { name: 'received_at', type: 'TIMESTAMP', nullable: false, description: 'When ACK was received' },
      { name: 'processed', type: 'BOOLEAN', nullable: false, description: 'Whether ACK has been processed' },
      { name: 'processed_at', type: 'TIMESTAMP', nullable: true, description: 'When ACK was processed' },
    ],
  },
  {
    name: 'submission_hold_queue',
    description: 'Messages held in waiting pool before submission to state agency',
    icon: PauseCircle,
    iconColor: 'text-indigo-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'message_id', type: 'INTEGER', nullable: false, fk: 'hl7_messages(id)', description: 'Foreign key to HL7 message' },
      { name: 'patient_id', type: 'INTEGER', nullable: false, fk: 'patients(id)', description: 'Foreign key to patients' },
      { name: 'visit_id', type: 'INTEGER', nullable: false, fk: 'patient_visits(id)', description: 'Foreign key to visits' },
      { name: 'customer_id', type: 'INTEGER', nullable: false, fk: 'customers(id)', description: 'Foreign key to customers' },
      { name: 'hold_status', type: 'TEXT', nullable: false, description: 'Status: holding, awaiting_document, manually_released, auto_released, flagged_for_review, submitted, cancelled' },
      { name: 'entered_hold_at', type: 'TIMESTAMP', nullable: false, description: 'When message entered hold pool' },
      { name: 'hold_until', type: 'TIMESTAMP', nullable: false, description: 'Scheduled release time (entered + hold days)' },
      { name: 'released_at', type: 'TIMESTAMP', nullable: true, description: 'When message left the hold pool' },
      { name: 'release_type', type: 'TEXT', nullable: true, description: 'Release type: auto, manual, flagged, cancelled' },
      { name: 'released_by', type: 'TEXT', nullable: true, description: 'Username or system for auto-release' },
      { name: 'validation_passed', type: 'BOOLEAN', nullable: false, description: 'Validation state at hold entry' },
      { name: 'validation_errors_json', type: 'JSONB', nullable: true, description: 'Snapshot of warnings at hold entry' },
      { name: 'document_required', type: 'BOOLEAN', nullable: false, description: 'TRUE for A01 (locked encounter doc required)' },
      { name: 'document_locked_at', type: 'TIMESTAMP', nullable: true, description: 'When document gate was satisfied' },
      { name: 'flag_reason', type: 'TEXT', nullable: true, description: 'Staff-entered reason when flagging for review' },
      { name: 'flagged_at', type: 'TIMESTAMP', nullable: true, description: 'When record was flagged' },
      { name: 'flagged_by', type: 'TEXT', nullable: true, description: 'Username of staff who flagged' },
      { name: 'original_hold_until', type: 'TIMESTAMP', nullable: true, description: 'First hold_until before any extensions' },
      { name: 'extend_count', type: 'INTEGER', nullable: false, description: 'Number of hold extensions' },
      { name: 'last_extended_at', type: 'TIMESTAMP', nullable: true, description: 'When last extended' },
      { name: 'last_extended_by', type: 'TEXT', nullable: true, description: 'Username who last extended' },
      { name: 'submission_batch_id', type: 'INTEGER', nullable: true, fk: 'batches(id)', description: 'Batch when submitted' },
      { name: 'record_date', type: 'DATE', nullable: false, description: 'Service/event date for grouping' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Record creation timestamp' },
      { name: 'updated_at', type: 'TIMESTAMP', nullable: false, description: 'Last update timestamp' },
    ],
  },
  {
    name: 'preflight_batches',
    description: 'Pre-flight validation batches (pre-submission checks)',
    icon: Package,
    iconColor: 'text-indigo-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'preflight_id', type: 'TEXT', nullable: false, description: 'Unique preflight identifier (PF-YYYYMMDD-HHMMSS)' },
      { name: 'status', type: 'TEXT', nullable: false, description: 'Status: pending, processing, completed, failed' },
      { name: 'total_records', type: 'INTEGER', nullable: false, description: 'Total records validated' },
      { name: 'valid_records', type: 'INTEGER', nullable: false, description: 'Records passing validation' },
      { name: 'error_records', type: 'INTEGER', nullable: false, description: 'Records with errors' },
      { name: 'fix_file_path', type: 'TEXT', nullable: true, description: 'Path to generated XLSX fix file' },
      { name: 'fix_file_generated_at', type: 'TIMESTAMP', nullable: true, description: 'When fix file was generated' },
      { name: 'notifications_sent', type: 'BOOLEAN', nullable: false, description: 'Whether notifications were sent' },
      { name: 'scheduled_submission_time', type: 'TIMESTAMP', nullable: true, description: 'When batch is scheduled for submission' },
      { name: 'linked_batch_id', type: 'INTEGER', nullable: true, fk: 'batches(id)', description: 'FK to submission batch when created' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Preflight creation timestamp' },
      { name: 'completed_at', type: 'TIMESTAMP', nullable: true, description: 'Preflight completion timestamp' },
    ],
  },

  // ═══════════════════════════════════
  // Errors / Rejections
  // ═══════════════════════════════════
  {
    name: 'rejection_queue',
    description: 'Failed records awaiting remediation',
    icon: AlertTriangle,
    iconColor: 'text-orange-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'message_id', type: 'INTEGER', nullable: false, fk: 'hl7_messages(id)', description: 'Foreign key to HL7 message' },
      { name: 'batch_id', type: 'INTEGER', nullable: false, fk: 'batches(id)', description: 'Foreign key to batch' },
      { name: 'patient_id', type: 'INTEGER', nullable: false, fk: 'patients(id)', description: 'Foreign key to patient' },
      { name: 'visit_id', type: 'INTEGER', nullable: false, fk: 'patient_visits(id)', description: 'Foreign key to visit' },
      { name: 'error_source', type: 'TEXT', nullable: false, description: 'Error source: validation, nak, preflight' },
      { name: 'error_category', type: 'TEXT', nullable: false, description: 'Error type: validation, format, missing_field, invalid_code' },
      { name: 'error_code', type: 'TEXT', nullable: true, description: 'State agency error code' },
      { name: 'error_field', type: 'TEXT', nullable: true, description: 'Field with error' },
      { name: 'error_segment', type: 'TEXT', nullable: true, description: 'HL7 segment with error' },
      { name: 'error_description', type: 'TEXT', nullable: false, description: 'Error description' },
      { name: 'current_value', type: 'TEXT', nullable: true, description: 'Value that caused the error' },
      { name: 'valid_values_json', type: 'TEXT', nullable: true, description: 'Valid values as JSON' },
      { name: 'suggested_fix', type: 'TEXT', nullable: true, description: 'Suggested correction' },
      { name: 'fix_type', type: 'TEXT', nullable: true, description: 'Fix type category' },
      { name: 'status', type: 'TEXT', nullable: false, description: 'Status: pending, in_progress, fixed, dismissed' },
      { name: 'priority', type: 'INTEGER', nullable: false, description: 'Priority level' },
      { name: 'assigned_to', type: 'TEXT', nullable: true, description: 'Staff member assigned' },
      { name: 'fixed_value', type: 'TEXT', nullable: true, description: 'Corrected value' },
      { name: 'fixed_by', type: 'TEXT', nullable: true, description: 'Staff who fixed the issue' },
      { name: 'fixed_at', type: 'TIMESTAMP', nullable: true, description: 'Fix timestamp' },
      { name: 'retry_message_id', type: 'INTEGER', nullable: true, fk: 'hl7_messages(id)', description: 'Retry HL7 message ID' },
      { name: 'retry_count', type: 'INTEGER', nullable: false, description: 'Number of retry attempts' },
      { name: 'last_retry_at', type: 'TIMESTAMP', nullable: true, description: 'Last retry timestamp' },
      { name: 'dismissed_reason', type: 'TEXT', nullable: true, description: 'Reason for dismissal' },
      { name: 'dismissed_by', type: 'TEXT', nullable: true, description: 'Staff who dismissed' },
      { name: 'dismissed_at', type: 'TIMESTAMP', nullable: true, description: 'Dismissal timestamp' },
      { name: 'notes', type: 'TEXT', nullable: true, description: 'Staff notes' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Queue entry timestamp' },
      { name: 'updated_at', type: 'TIMESTAMP', nullable: false, description: 'Last update timestamp' },
    ],
  },
  {
    name: 'validation_errors',
    description: 'Per-batch validation errors caught during pipeline processing',
    icon: AlertTriangle,
    iconColor: 'text-orange-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'batch_id', type: 'INTEGER', nullable: true, fk: 'batches(id)', description: 'Foreign key to batch' },
      { name: 'patient_id', type: 'INTEGER', nullable: true, fk: 'patients(id)', description: 'Foreign key to patient' },
      { name: 'visit_id', type: 'INTEGER', nullable: true, fk: 'patient_visits(id)', description: 'Foreign key to visit' },
      { name: 'rule_id', type: 'TEXT', nullable: false, description: 'Validation rule ID that failed' },
      { name: 'field', type: 'TEXT', nullable: true, description: 'Field with error' },
      { name: 'segment', type: 'TEXT', nullable: true, description: 'HL7 segment with error' },
      { name: 'severity', type: 'TEXT', nullable: false, description: 'Severity: FATAL or WARNING' },
      { name: 'message', type: 'TEXT', nullable: false, description: 'Error message' },
      { name: 'value', type: 'TEXT', nullable: true, description: 'Value that caused the error' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Error detection timestamp' },
    ],
  },
  {
    name: 'prevalidation_results',
    description: 'Per-record pre-flight validation outcomes',
    icon: AlertTriangle,
    iconColor: 'text-orange-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'batch_id', type: 'INTEGER', nullable: true, fk: 'batches(id)', description: 'Foreign key to batch' },
      { name: 'patient_id', type: 'INTEGER', nullable: true, fk: 'patients(id)', description: 'Foreign key to patient' },
      { name: 'visit_id', type: 'INTEGER', nullable: true, fk: 'patient_visits(id)', description: 'Foreign key to visit' },
      { name: 'validation_passed', type: 'BOOLEAN', nullable: false, description: 'Whether record passed all checks' },
      { name: 'fatal_errors', type: 'INTEGER', nullable: false, description: 'Count of fatal errors' },
      { name: 'warning_count', type: 'INTEGER', nullable: false, description: 'Count of warnings' },
      { name: 'errors_json', type: 'TEXT', nullable: true, description: 'Fatal errors as JSON array' },
      { name: 'warnings_json', type: 'TEXT', nullable: true, description: 'Warnings as JSON array' },
      { name: 'validated_at', type: 'TIMESTAMP', nullable: false, description: 'When validation was performed' },
      { name: 'included_in_batch', type: 'BOOLEAN', nullable: false, description: 'Whether record was included in submission batch' },
    ],
  },
  {
    name: 'preflight_error_status',
    description: 'Tracks error fix status between preflight and submission',
    icon: AlertTriangle,
    iconColor: 'text-orange-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'preflight_batch_id', type: 'INTEGER', nullable: false, fk: 'preflight_batches(id)', description: 'FK to preflight batch' },
      { name: 'patient_id', type: 'INTEGER', nullable: true, fk: 'patients(id)', description: 'FK to patient' },
      { name: 'visit_id', type: 'INTEGER', nullable: true, fk: 'patient_visits(id)', description: 'FK to visit' },
      { name: 'error_code', type: 'TEXT', nullable: false, description: 'Rule ID that failed' },
      { name: 'error_field', type: 'TEXT', nullable: true, description: 'Field with error' },
      { name: 'error_segment', type: 'TEXT', nullable: true, description: 'HL7 segment with error' },
      { name: 'error_message', type: 'TEXT', nullable: false, description: 'Error description' },
      { name: 'original_value', type: 'TEXT', nullable: true, description: 'Value that caused the error' },
      { name: 'valid_values_json', type: 'TEXT', nullable: true, description: 'Valid values as JSON array' },
      { name: 'fixed_value', type: 'TEXT', nullable: true, description: 'Corrected value (after fix in EHR)' },
      { name: 'fixed_at', type: 'TIMESTAMP', nullable: true, description: 'When fix was verified' },
      { name: 'fixed_by', type: 'TEXT', nullable: true, description: 'Staff who confirmed fix' },
      { name: 'status', type: 'TEXT', nullable: false, description: 'Status: pending, fixed, dismissed' },
      { name: 'priority', type: 'INTEGER', nullable: false, description: 'Priority: 0=Warning, 1=Fatal' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Error detection timestamp' },
    ],
  },

  // ═══════════════════════════════════
  // Admin / Ops
  // ═══════════════════════════════════
  {
    name: 'pipeline_logs',
    description: 'Pipeline execution logs and audit trail',
    icon: Activity,
    iconColor: 'text-gray-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'batch_id', type: 'TEXT', nullable: true, description: 'Related batch identifier' },
      { name: 'run_id', type: 'TEXT', nullable: false, description: 'Unique pipeline run identifier' },
      { name: 'event_type', type: 'TEXT', nullable: false, description: 'Event type: start, validate, transform, load, complete, error' },
      { name: 'phase', type: 'TEXT', nullable: true, description: 'Pipeline phase: extract, validate, transform, load' },
      { name: 'level', type: 'TEXT', nullable: false, description: 'Log level: info, warning, error, fatal' },
      { name: 'message', type: 'TEXT', nullable: false, description: 'Log message' },
      { name: 'details', type: 'TEXT', nullable: true, description: 'Additional details (JSON)' },
      { name: 'error_code', type: 'TEXT', nullable: true, description: 'Error code if error/fatal' },
      { name: 'error_stack', type: 'TEXT', nullable: true, description: 'Stack trace if error' },
      { name: 'records_processed', type: 'INTEGER', nullable: true, description: 'Records processed in this event' },
      { name: 'records_valid', type: 'INTEGER', nullable: true, description: 'Valid records count' },
      { name: 'records_rejected', type: 'INTEGER', nullable: true, description: 'Rejected records count' },
      { name: 'duration_ms', type: 'INTEGER', nullable: true, description: 'Duration in milliseconds' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Log entry timestamp' },
    ],
  },
  {
    name: 'pipeline_locks',
    description: 'Mutual exclusion locks for extract/submit/ACK pipeline phases',
    icon: Lock,
    iconColor: 'text-gray-600',
    columns: [
      { name: 'lock_name', type: 'TEXT', nullable: false, pk: true, description: 'Lock type: extraction, submission, ack_processing (composite PK)' },
      { name: 'customer_id', type: 'INTEGER', nullable: false, pk: true, fk: 'customers(id)', description: 'Foreign key to customers (composite PK)' },
      { name: 'locked_by', type: 'TEXT', nullable: false, description: 'Process or user that holds the lock' },
      { name: 'locked_at', type: 'TIMESTAMP', nullable: false, description: 'When lock was acquired' },
      { name: 'expires_at', type: 'TIMESTAMP', nullable: false, description: 'Auto-expiry to prevent deadlocks' },
      { name: 'lock_token', type: 'UUID', nullable: false, description: 'Must present to release (prevents accidental release)' },
      { name: 'metadata_json', type: 'JSONB', nullable: true, description: 'Additional lock metadata' },
    ],
  },

  // ═══════════════════════════════════
  // AI (purple — matches NavBar accent)
  // ═══════════════════════════════════
  {
    name: 'ai_error_analyses',
    description: 'AI-generated error analysis cache',
    icon: Bot,
    iconColor: 'text-purple-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'error_hash', type: 'TEXT', nullable: false, description: 'MD5 hash of error details (unique key for caching)' },
      { name: 'error_code', type: 'TEXT', nullable: false, description: 'State agency error/rule code' },
      { name: 'error_field', type: 'TEXT', nullable: false, description: 'Field that caused the error' },
      { name: 'error_segment', type: 'TEXT', nullable: true, description: 'HL7 segment (PID, ZAA, etc.)' },
      { name: 'current_value', type: 'TEXT', nullable: true, description: 'Value that caused the error' },
      { name: 'analysis_json', type: 'TEXT', nullable: false, description: 'Full AI analysis as JSON' },
      { name: 'fix_instructions_json', type: 'TEXT', nullable: false, description: 'EHR fix instructions as JSON' },
      { name: 'model_used', type: 'TEXT', nullable: false, description: 'Claude model used for analysis' },
      { name: 'tokens_used', type: 'INTEGER', nullable: true, description: 'Token count for API call' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Analysis timestamp' },
      { name: 'expires_at', type: 'TIMESTAMP', nullable: true, description: 'Cache expiry timestamp' },
    ],
  },
  {
    name: 'batch_health_metrics',
    description: 'AI-generated batch health metrics and summaries',
    icon: BarChart3,
    iconColor: 'text-purple-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'batch_id', type: 'INTEGER', nullable: false, fk: 'batches(id)', description: 'Foreign key to batches' },
      { name: 'success_rate', type: 'REAL', nullable: false, description: 'Batch success rate (0.0-1.0)' },
      { name: 'health_score', type: 'INTEGER', nullable: false, description: 'Overall health score (0-100)' },
      { name: 'trend', type: 'TEXT', nullable: true, description: 'Trend: improving, stable, declining' },
      { name: 'error_count', type: 'INTEGER', nullable: false, description: 'Total errors in batch' },
      { name: 'top_errors_json', type: 'TEXT', nullable: true, description: 'Top error categories as JSON' },
      { name: 'ai_summary', type: 'TEXT', nullable: true, description: 'AI-generated narrative summary' },
      { name: 'ai_recommendations_json', type: 'TEXT', nullable: true, description: 'AI recommendations as JSON' },
      { name: 'tokens_used', type: 'INTEGER', nullable: true, description: 'Tokens used for AI analysis' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Metrics timestamp' },
    ],
  },
  {
    name: 'ai_chat_history',
    description: 'Knowledge assistant conversation history',
    icon: MessageSquare,
    iconColor: 'text-purple-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'conversation_id', type: 'TEXT', nullable: false, description: 'Unique conversation identifier' },
      { name: 'role', type: 'TEXT', nullable: false, description: 'Message role: user or assistant' },
      { name: 'content', type: 'TEXT', nullable: false, description: 'Message content' },
      { name: 'tokens_used', type: 'INTEGER', nullable: true, description: 'Tokens used for this message' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Message timestamp' },
    ],
  },
  {
    name: 'ai_usage_metrics',
    description: 'AI API usage tracking and costs',
    icon: BarChart3,
    iconColor: 'text-purple-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'date', type: 'DATE', nullable: false, description: 'Usage date' },
      { name: 'endpoint', type: 'TEXT', nullable: false, description: 'API endpoint used' },
      { name: 'request_count', type: 'INTEGER', nullable: false, description: 'Number of requests' },
      { name: 'total_input_tokens', type: 'INTEGER', nullable: false, description: 'Total input tokens' },
      { name: 'total_output_tokens', type: 'INTEGER', nullable: false, description: 'Total output tokens' },
      { name: 'cache_hits', type: 'INTEGER', nullable: false, description: 'Cache hit count' },
      { name: 'cache_misses', type: 'INTEGER', nullable: false, description: 'Cache miss count' },
    ],
  },
  {
    name: 'ai_audit_log',
    description: 'Compliance audit log for all AI interactions (advisory only)',
    icon: Bot,
    iconColor: 'text-purple-600',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'request_type', type: 'TEXT', nullable: false, description: 'Type: knowledge_query, error_analysis, batch_analysis' },
      { name: 'request_input', type: 'TEXT', nullable: false, description: 'Input question or error details' },
      { name: 'response_summary', type: 'TEXT', nullable: true, description: 'Summary of AI response' },
      { name: 'action_taken', type: 'TEXT', nullable: false, description: 'Action: none (advisory), data_lookup, report_generated' },
      { name: 'model_used', type: 'TEXT', nullable: true, description: 'Claude model used' },
      { name: 'tokens_input', type: 'INTEGER', nullable: true, description: 'Input tokens used' },
      { name: 'tokens_output', type: 'INTEGER', nullable: true, description: 'Output tokens used' },
      { name: 'response_time_ms', type: 'INTEGER', nullable: true, description: 'Response time in milliseconds' },
      { name: 'user_session', type: 'TEXT', nullable: true, description: 'User session identifier' },
      { name: 'ip_address', type: 'TEXT', nullable: true, description: 'Client IP address' },
      { name: 'success', type: 'INTEGER', nullable: false, description: 'Success flag (1=success, 0=error)' },
      { name: 'error_message', type: 'TEXT', nullable: true, description: 'Error message if failed' },
      { name: 'related_patient_id', type: 'INTEGER', nullable: true, fk: 'patients(id)', description: 'Related patient if applicable' },
      { name: 'related_batch_id', type: 'INTEGER', nullable: true, fk: 'batches(id)', description: 'Related batch if applicable' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Timestamp of AI interaction' },
    ],
  },

  // ═══════════════════════════════════
  // Alerts (amber — high visibility)
  // ═══════════════════════════════════
  {
    name: 'ai_alerts',
    description: 'AI-generated monitoring alerts',
    icon: Bell,
    iconColor: 'text-amber-500',
    columns: [
      { name: 'id', type: 'INTEGER', nullable: false, pk: true, description: 'Auto-increment primary key' },
      { name: 'alert_type', type: 'TEXT', nullable: false, description: 'Type: rejection_spike, recurring_error, sla_breach, trend_decline, system_issue' },
      { name: 'severity', type: 'TEXT', nullable: false, description: 'Severity: info, warning, critical' },
      { name: 'title', type: 'TEXT', nullable: false, description: 'Alert title' },
      { name: 'message', type: 'TEXT', nullable: false, description: 'Alert message' },
      { name: 'recommendation', type: 'TEXT', nullable: true, description: 'Recommended action' },
      { name: 'related_batch_id', type: 'INTEGER', nullable: true, fk: 'batches(id)', description: 'Related batch (if applicable)' },
      { name: 'related_patient_id', type: 'INTEGER', nullable: true, fk: 'patients(id)', description: 'Related patient (if applicable)' },
      { name: 'acknowledged', type: 'BOOLEAN', nullable: false, description: 'Whether alert has been acknowledged' },
      { name: 'acknowledged_by', type: 'TEXT', nullable: true, description: 'User who acknowledged' },
      { name: 'acknowledged_at', type: 'TIMESTAMP', nullable: true, description: 'Acknowledgment timestamp' },
      { name: 'created_at', type: 'TIMESTAMP', nullable: false, description: 'Alert creation timestamp' },
    ],
  },
];

function TableCard({ table, isExpanded, onToggle }: { table: TableSchema; isExpanded: boolean; onToggle: () => void }) {
  const Icon = table.icon;

  return (
    <div className="bg-white rounded-lg shadow-md overflow-hidden">
      <div
        className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50"
        onClick={onToggle}
      >
        <div className="flex items-center gap-3">
          <Icon className={`w-6 h-6 ${table.iconColor}`} />
          <div>
            <div className="font-mono font-bold text-gray-900">{table.name}</div>
            <div className="text-sm text-gray-700">{table.description}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-600">{table.columns.length} columns</span>
          {isExpanded ? (
            <ChevronDown className="w-5 h-5 text-gray-600" />
          ) : (
            <ChevronRight className="w-5 h-5 text-gray-600" />
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="border-t border-gray-200">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left font-medium text-gray-700">Column</th>
                  <th className="px-4 py-2 text-left font-medium text-gray-700">Type</th>
                  <th className="px-4 py-2 text-center font-medium text-gray-700">Nullable</th>
                  <th className="px-4 py-2 text-left font-medium text-gray-700">Key</th>
                  <th className="px-4 py-2 text-left font-medium text-gray-700">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {table.columns.map((col) => (
                  <tr key={col.name} className="hover:bg-gray-50">
                    <td className="px-4 py-2 font-mono text-gray-900">{col.name}</td>
                    <td className="px-4 py-2">
                      <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded text-xs font-mono">
                        {col.type}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-center">
                      {col.nullable ? (
                        <span className="text-gray-600">NULL</span>
                      ) : (
                        <span className="text-red-600 font-medium">NOT NULL</span>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {col.pk && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-yellow-100 text-yellow-800 rounded text-xs">
                          <Key className="w-3 h-3" /> PK
                        </span>
                      )}
                      {col.fk && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-100 text-purple-800 rounded text-xs">
                          <Link className="w-3 h-3" /> FK: {col.fk}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-gray-600">{col.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DatabasePage() {
  const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set(['patients']));

  const toggleTable = (tableName: string) => {
    const newExpanded = new Set(expandedTables);
    if (newExpanded.has(tableName)) {
      newExpanded.delete(tableName);
    } else {
      newExpanded.add(tableName);
    }
    setExpandedTables(newExpanded);
  };

  const expandAll = () => {
    setExpandedTables(new Set(tables.map(t => t.name)));
  };

  const collapseAll = () => {
    setExpandedTables(new Set());
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <Database className="w-8 h-8 text-blue-600" />
            Database Schema
          </h1>
          <p className="mt-2 text-gray-600">
            PostgreSQL database structure for Pryzma State Reporting Engine
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={expandAll}
            className="px-3 py-1.5 text-sm font-medium text-blue-600 hover:bg-blue-50 rounded"
          >
            Expand All
          </button>
          <button
            onClick={collapseAll}
            className="px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded"
          >
            Collapse All
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-white rounded-lg shadow-md p-4 text-center">
          <div className="text-2xl font-bold text-blue-600">{tables.length}</div>
          <div className="text-sm text-gray-700">Tables</div>
        </div>
        <div className="bg-white rounded-lg shadow-md p-4 text-center">
          <div className="text-2xl font-bold text-green-600">
            {tables.reduce((sum, t) => sum + t.columns.length, 0)}
          </div>
          <div className="text-sm text-gray-700">Total Columns</div>
        </div>
        <div className="bg-white rounded-lg shadow-md p-4 text-center">
          <div className="text-2xl font-bold text-purple-600">
            {tables.reduce((sum, t) => sum + t.columns.filter(c => c.fk).length, 0)}
          </div>
          <div className="text-sm text-gray-700">Foreign Keys</div>
        </div>
        <div className="bg-white rounded-lg shadow-md p-4 text-center">
          <div className="text-2xl font-bold text-orange-600">60</div>
          <div className="text-sm text-gray-700">ZAA Fields</div>
        </div>
      </div>

      {/* Color Legend */}
      <div className="bg-white rounded-xl shadow-md p-4 mb-8">
        <div className="flex flex-wrap gap-4 text-sm">
          <div className="flex items-center gap-1.5"><User className="w-4 h-4 text-blue-600" /> <span className="text-gray-700">Patient / Clinical</span></div>
          <div className="flex items-center gap-1.5"><CreditCard className="w-4 h-4 text-teal-600" /> <span className="text-gray-700">Insurance</span></div>
          <div className="flex items-center gap-1.5"><Package className="w-4 h-4 text-indigo-600" /> <span className="text-gray-700">Batch / HL7 / Pipeline</span></div>
          <div className="flex items-center gap-1.5"><AlertTriangle className="w-4 h-4 text-orange-600" /> <span className="text-gray-700">Errors / Rejections</span></div>
          <div className="flex items-center gap-1.5"><Bot className="w-4 h-4 text-purple-600" /> <span className="text-gray-700">AI</span></div>
          <div className="flex items-center gap-1.5"><Activity className="w-4 h-4 text-gray-600" /> <span className="text-gray-700">Admin / Ops</span></div>
          <div className="flex items-center gap-1.5"><Bell className="w-4 h-4 text-amber-500" /> <span className="text-gray-700">Alerts</span></div>
        </div>
      </div>

      {/* Entity Relationship Diagram */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-8">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Entity Relationships</h2>
        <div className="flex justify-center">
          <img
            src="/SRE_Database_Diagram.svg"
            alt="Pryzma SRE Database Entity Relationship Diagram"
            className="max-w-full h-auto"
          />
        </div>
        <p className="mt-4 text-sm text-gray-500 text-center">
          Core patient, pipeline, and operations tables. AI tables not shown.
        </p>
      </div>

      {/* Tables */}
      <div className="space-y-4">
        {tables.map((table) => (
          <TableCard
            key={table.name}
            table={table}
            isExpanded={expandedTables.has(table.name)}
            onToggle={() => toggleTable(table.name)}
          />
        ))}
      </div>

      {/* Additional Info */}
      <div className="mt-8 bg-blue-50 rounded-xl p-6">
        <h3 className="font-bold text-blue-900 mb-2">Database Notes</h3>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>- PostgreSQL database hosted on Railway (DATABASE_URL env var)</li>
          <li>- Schema defined in <code className="bg-blue-100 px-1 rounded">database/schema-postgres.sql</code></li>
          <li>- Migrations in <code className="bg-blue-100 px-1 rounded">database/migrations/</code> (001-013)</li>
          <li>- All timestamps stored in UTC</li>
          <li>- Foreign key constraints enforced at database level with CASCADE deletes</li>
          <li>- ZAA segment fields map to DBHDS specification positions (ZAA.1 through ZAA.60, spec v2.1)</li>
          <li>- submission_hold_queue enforces one active hold per message via partial unique index</li>
          <li>- pipeline_locks use composite PK (lock_name, customer_id) with auto-expiry</li>
        </ul>
      </div>
    </div>
  );
}
