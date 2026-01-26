// Pryzma SRE POC Demo - TypeScript Types
// Based on Virginia DBHDS State Reporting Requirements

// ============================================
// Database Record Types
// ============================================

export interface Patient {
  id?: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name?: string;
  date_of_birth?: string;
  gender_code?: string;
  race_code?: string;
  hispanic_origin_code?: string;
  military_status?: string;
  ssn?: string;
  street_address?: string;
  city?: string;
  state?: string;
  zip_code?: string;
  county_fips?: string;
  phone?: string;
  email?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PatientVisit {
  id?: number;
  patient_id: number;
  visit_number: string;
  patient_class: string;
  referral_source_code?: string;
  admission_date: string;
  discharge_date?: string;
  discharge_status?: string;
  message_type: 'A01' | 'A03' | 'A05' | 'A08';
  created_at?: string;
  updated_at?: string;
}

export interface ZAASegment {
  id?: number;
  patient_id: number;
  visit_id: number;
  type_of_residence?: string;
  school_attendance?: string;
  education_level?: string;
  employment_status?: string;
  prior_episodes?: string;
  // Primary substance
  drug_type_primary?: string;
  method_primary?: string;
  frequency_primary?: string;
  age_first_use_primary?: string;
  // Secondary substance
  drug_type_secondary?: string;
  method_secondary?: string;
  frequency_secondary?: string;
  age_first_use_secondary?: string;
  // Tertiary substance
  drug_type_tertiary?: string;
  method_tertiary?: string;
  frequency_tertiary?: string;
  age_first_use_tertiary?: string;
  // Clinical
  pregnant_status?: string;
  gender_identity?: string;
  smi_sed_status?: string;
  independent_living_status?: string;
  first_available_appointment?: string;
  system_transaction_type: 'A' | 'C' | 'D';
  created_at?: string;
  updated_at?: string;
}

export interface Diagnosis {
  id?: number;
  patient_id: number;
  visit_id: number;
  set_id: number;
  diagnosis_code: string;
  diagnosis_description?: string;
  diagnosis_start_date?: string;
  diagnosis_end_date?: string;
  diagnosis_type: 'A' | 'F' | 'W' | 'D';
  created_at?: string;
}

export interface Insurance {
  id?: number;
  patient_id: number;
  set_id: number;
  plan_id: string;
  company_id: string;
  insurance_type?: string;
  medicaid_number?: string;
  created_at?: string;
}

export interface Batch {
  id?: number;
  batch_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  total_records: number;
  valid_records: number;
  rejected_records: number;
  hl7_file_path?: string;
  started_at?: string;
  completed_at?: string;
  created_at?: string;
}

export interface ValidationError {
  id?: number;
  batch_id: number;
  patient_id?: number;
  visit_id?: number;
  rule_id: string;
  field?: string;
  segment?: string;
  severity: 'FATAL' | 'WARNING';
  message: string;
  value?: string;
  created_at?: string;
}

export interface ChangeLog {
  id?: number;
  table_name: string;
  record_id: number;
  operation: 'INSERT' | 'UPDATE' | 'DELETE';
  processed: boolean;
  created_at?: string;
}

export interface SchedulerConfig {
  id: number;
  enabled: boolean;
  interval_hours: number;
  last_run?: string;
  next_run?: string;
}

export interface Lookup {
  id?: number;
  lookup_type: string;
  code: string;
  description: string;
  active: boolean;
}

// ============================================
// Form Types (Combined Admission Form)
// ============================================

export interface AdmissionFormData {
  patient: Patient;
  visit: Omit<PatientVisit, 'patient_id'>;
  zaa: Omit<ZAASegment, 'patient_id' | 'visit_id'>;
  diagnoses: Omit<Diagnosis, 'patient_id' | 'visit_id'>[];
  insurances: Omit<Insurance, 'patient_id'>[];
}

// ============================================
// Pipeline Types
// ============================================

export type PipelineStage =
  | 'extract'
  | 'validate'
  | 'transform'
  | 'build'
  | 'send'
  | 'deliver';

export interface PipelineStageStatus {
  stage: PipelineStage;
  status: 'pending' | 'processing' | 'completed' | 'error';
  message?: string;
  progress?: number;
  details?: Record<string, unknown>;
  startedAt?: string;
  completedAt?: string;
}

export interface PipelineExecution {
  id: string;
  status: 'running' | 'completed' | 'failed';
  stages: PipelineStageStatus[];
  totalRecords: number;
  processedRecords: number;
  validRecords: number;
  rejectedRecords: number;
  errors: ValidationError[];
  hl7Preview?: string;
  startedAt: string;
  completedAt?: string;
}

// ============================================
// API Response Types
// ============================================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

export interface HL7BuildResult {
  success: boolean;
  hl7Message?: string;
  filePath?: string;
  error?: string;
}

// ============================================
// Dashboard Types
// ============================================

export interface DashboardStats {
  totalPatients: number;
  totalAdmissions: number;
  totalDischarges: number;
  pendingRecords: number;
  lastBatchTime?: string;
  nextBatchTime?: string;
  recentErrors: number;
}

export interface BatchSummary {
  id: number;
  batch_id: string;
  status: string;
  total_records: number;
  valid_records: number;
  rejected_records: number;
  completed_at: string;
}

// ============================================
// Lookup Types
// ============================================

export type LookupType =
  | 'gender'
  | 'race'
  | 'hispanic'
  | 'military_status'
  | 'patient_class'
  | 'referral_source'
  | 'discharge_status'
  | 'type_of_residence'
  | 'school_attendance'
  | 'education'
  | 'employment'
  | 'prior_episodes'
  | 'drug_type'
  | 'method_of_use'
  | 'frequency_of_use'
  | 'age_first_use'
  | 'yes_no'
  | 'gender_identity'
  | 'smi_sed'
  | 'insurance_type'
  | 'diagnosis_type'
  | 'transaction_type';
