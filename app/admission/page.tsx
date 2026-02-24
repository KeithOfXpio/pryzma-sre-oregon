'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  User,
  Building,
  Pill,
  Stethoscope,
  FileText,
  CreditCard,
  Save,
  PlayCircle,
  AlertTriangle,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Search,
  UserPlus,
} from 'lucide-react';
import { useLookups, type LookupOption } from '@/lib/hooks/use-lookups';

// Tab definitions
const tabs = [
  { id: 'patient', name: 'Patient', icon: User },
  { id: 'visit', name: 'Visit', icon: Building },
  { id: 'substance1', name: 'Substance (Primary)', icon: Pill },
  { id: 'substance2', name: 'Substance (2nd/3rd)', icon: Pill },
  { id: 'clinical', name: 'Clinical', icon: Stethoscope },
  { id: 'assessments', name: 'Assessments', icon: FileText },
  { id: 'diagnosis', name: 'Diagnosis', icon: FileText },
  { id: 'insurance', name: 'Insurance', icon: CreditCard },
];

// Form data interface
interface FormData {
  // Patient (PID)
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name: string;
  date_of_birth: string;
  gender_code: string;
  race_code: string;
  hispanic_origin_code: string;
  military_status: string;
  ssn: string;
  street_address: string;
  city: string;
  state: string;
  zip_code: string;
  phone: string;
  county_fips: string;
  // Visit (PV1)
  visit_number: string;
  patient_class: string;
  referral_source_code: string;
  admission_date: string;
  discharge_date: string;
  discharge_status: string;
  message_type: string;
  client_transaction_type: string;
  discharge_client_transaction_type: string;
  // ZAA Primary
  type_of_residence: string;
  school_attendance: string;
  education_level: string;
  employment_status: string;
  prior_episodes: string;
  drug_type_primary: string;
  method_primary: string;
  frequency_primary: string;
  age_first_use_primary: string;
  // ZAA Secondary
  drug_type_secondary: string;
  method_secondary: string;
  frequency_secondary: string;
  age_first_use_secondary: string;
  // ZAA Tertiary
  drug_type_tertiary: string;
  method_tertiary: string;
  frequency_tertiary: string;
  age_first_use_tertiary: string;
  // ZAA Clinical
  pregnant_status: string;
  gender_identity: string;
  smi_sed_status: string;
  independent_living_status: string;
  first_available_appointment: string;
  system_transaction_type: string;
  arrests_prior_30_days: string;
  social_connectedness: string;
  female_with_dependent_children: string;
  // ZAA Assessments (ZAA.29-52)
  assessment_columbia_date: string;
  assessment_columbia_value: string;
  assessment_bmi_date: string;
  assessment_bmi_value: string;
  assessment_bmi_followup_date: string;
  assessment_bmi_followup_value: string;
  assessment_phq9_date: string;
  assessment_phq9_value: string;
  assessment_same_day_access_date: string;
  assessment_same_day_access_value: string;
  assessment_first_appt_offered_date: string;
  assessment_first_appt_offered_value: string;
  assessment_primary_care_date: string;
  assessment_primary_care_value: string;
  assessment_antipsychotic_date: string;
  assessment_antipsychotic_value: string;
  assessment_metabolic_date: string;
  assessment_metabolic_value: string;
  assessment_dla20_date: string;
  assessment_dla20_value: string;
  assessment_referral_dest_date: string;
  assessment_referral_dest_value: string;
  assessment_tuberculosis_date: string;
  assessment_tuberculosis_value: string;
  // Diagnoses
  diagnoses: {
    diagnosis_code: string;
    diagnosis_description: string;
    diagnosis_start_date: string;
    diagnosis_end_date: string;
    diagnosis_type: string;
  }[];
  // Insurances
  insurances: {
    plan_id: string;
    company_id: string;
    insurance_type: string;
    medicaid_number: string;
  }[];
}

// Initial form data
const initialFormData: FormData = {
  consumer_id: '',
  first_name: '',
  last_name: '',
  middle_name: '',
  date_of_birth: '',
  gender_code: '',
  race_code: '',
  hispanic_origin_code: '',
  military_status: '',
  ssn: '',
  street_address: '',
  city: '',
  state: 'VA',
  zip_code: '',
  phone: '',
  county_fips: '',
  visit_number: '',
  patient_class: 'O',
  referral_source_code: '',
  admission_date: new Date().toISOString().split('T')[0],
  discharge_date: '',
  discharge_status: '',
  message_type: 'A01',
  client_transaction_type: 'A',
  discharge_client_transaction_type: '',
  type_of_residence: '',
  school_attendance: '',
  education_level: '',
  employment_status: '',
  prior_episodes: '',
  drug_type_primary: '',
  method_primary: '',
  frequency_primary: '',
  age_first_use_primary: '',
  drug_type_secondary: '',
  method_secondary: '',
  frequency_secondary: '',
  age_first_use_secondary: '',
  drug_type_tertiary: '',
  method_tertiary: '',
  frequency_tertiary: '',
  age_first_use_tertiary: '',
  pregnant_status: '',
  gender_identity: '',
  smi_sed_status: '',
  independent_living_status: '',
  first_available_appointment: '',
  system_transaction_type: 'A',
  arrests_prior_30_days: '',
  social_connectedness: '',
  female_with_dependent_children: '',
  // Assessments (ZAA.29-52)
  assessment_columbia_date: '',
  assessment_columbia_value: '',
  assessment_bmi_date: '',
  assessment_bmi_value: '',
  assessment_bmi_followup_date: '',
  assessment_bmi_followup_value: '',
  assessment_phq9_date: '',
  assessment_phq9_value: '',
  assessment_same_day_access_date: '',
  assessment_same_day_access_value: '',
  assessment_first_appt_offered_date: '',
  assessment_first_appt_offered_value: '',
  assessment_primary_care_date: '',
  assessment_primary_care_value: '',
  assessment_antipsychotic_date: '',
  assessment_antipsychotic_value: '',
  assessment_metabolic_date: '',
  assessment_metabolic_value: '',
  assessment_dla20_date: '',
  assessment_dla20_value: '',
  assessment_referral_dest_date: '',
  assessment_referral_dest_value: '',
  assessment_tuberculosis_date: '',
  assessment_tuberculosis_value: '',
  diagnoses: [{ diagnosis_code: '', diagnosis_description: '', diagnosis_start_date: '', diagnosis_end_date: '', diagnosis_type: 'A' }],
  insurances: [{ plan_id: '', company_id: '', insurance_type: '', medicaid_number: '' }],
};

// Patient list interface
interface PatientListItem {
  id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  message_type: string;
}

// Select component
function SelectField({
  label,
  value,
  onChange,
  options,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: LookupOption[];
  required?: boolean;
}) {
  return (
    <div>
      <label className="block text-sm font-bold text-gray-900 mb-1">
        {label} {required && <span className="text-red-600 font-bold">*</span>}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-3 py-2 border-2 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-gray-900 font-medium ${
          required && !value ? 'border-red-400 bg-red-50' : 'border-gray-400'
        }`}
      >
        <option value="">Select...</option>
        {options.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {opt.code} - {opt.description}
          </option>
        ))}
      </select>
    </div>
  );
}

// Input component
function InputField({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  placeholder = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-sm font-bold text-gray-900 mb-1">
        {label} {required && <span className="text-red-600 font-bold">*</span>}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full px-3 py-2 border-2 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-gray-900 font-medium ${
          required && !value ? 'border-red-400 bg-red-50' : 'border-gray-400'
        }`}
      />
    </div>
  );
}

export default function AdmissionForm() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('patient');
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [success, setSuccess] = useState(false);
  const [patients, setPatients] = useState<PatientListItem[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Load all lookup tables from the DB for the current agency
  const { tables: lookups, loading: lookupsLoading } = useLookups([
    'gender', 'race', 'hispanic_origin', 'military_status',
    'patient_class', 'referral_source', 'discharge_status',
    'type_of_residence', 'school_attendance', 'education',
    'employment', 'prior_episodes', 'drug_type', 'method_of_use',
    'frequency_of_use', 'age_first_use', 'yes_no', 'gender_identity',
    'smi_sed', 'insurance_type', 'diagnosis_type', 'message_type',
    'transaction_type', 'state',
  ]);

  const genderOptions = lookups.gender || [];
  const raceOptions = lookups.race || [];
  const hispanicOptions = lookups.hispanic_origin || [];
  const militaryStatusOptions = lookups.military_status || [];
  const patientClassOptions = lookups.patient_class || [];
  const referralSourceOptions = lookups.referral_source || [];
  const dischargeStatusOptions = lookups.discharge_status || [];
  const typeOfResidenceOptions = lookups.type_of_residence || [];
  const schoolAttendanceOptions = lookups.school_attendance || [];
  const educationOptions = lookups.education || [];
  const employmentOptions = lookups.employment || [];
  const priorEpisodesOptions = lookups.prior_episodes || [];
  const drugTypeOptions = lookups.drug_type || [];
  const methodOfUseOptions = lookups.method_of_use || [];
  const frequencyOfUseOptions = lookups.frequency_of_use || [];
  const ageFirstUseOptions = lookups.age_first_use || [];
  const yesNoOptions = lookups.yes_no || [];
  const genderIdentityOptions = lookups.gender_identity || [];
  const smiSedOptions = lookups.smi_sed || [];
  const insuranceTypeOptions = lookups.insurance_type || [];
  const diagnosisTypeOptions = lookups.diagnosis_type || [];
  const messageTypeOptions = lookups.message_type || [];
  const transactionTypeOptions = lookups.transaction_type || [];
  const stateOptions = lookups.state || [];

  // Load patient list on mount
  useEffect(() => {
    fetchPatients();
  }, []);

  async function fetchPatients() {
    try {
      const response = await fetch('/api/admissions');
      if (response.ok) {
        const data = await response.json();
        setPatients(data.patients || []);
      }
    } catch (error) {
      console.error('Failed to fetch patients:', error);
    } finally {
      setLoadingPatients(false);
    }
  }

  async function loadPatient(patientId: number) {
    try {
      const response = await fetch(`/api/admissions?id=${patientId}`);
      if (response.ok) {
        const data = await response.json();
        if (data.patient) {
          // Map API response to form data
          setFormData({
            consumer_id: data.patient.consumer_id || '',
            first_name: data.patient.first_name || '',
            last_name: data.patient.last_name || '',
            middle_name: data.patient.middle_name || '',
            date_of_birth: data.patient.date_of_birth || '',
            gender_code: data.patient.gender_code || '',
            race_code: data.patient.race_code || '',
            hispanic_origin_code: data.patient.hispanic_origin_code || '',
            military_status: data.patient.military_status || '',
            ssn: data.patient.ssn || '',
            street_address: data.patient.street_address || '',
            city: data.patient.city || '',
            state: data.patient.state || 'VA',
            zip_code: data.patient.zip_code || '',
            phone: data.patient.phone || '',
            county_fips: data.patient.county_fips || '',
            visit_number: data.visit?.visit_number || '',
            patient_class: data.visit?.patient_class || 'O',
            referral_source_code: data.visit?.referral_source_code || '',
            admission_date: data.visit?.admission_date || '',
            discharge_date: data.visit?.discharge_date || '',
            discharge_status: data.visit?.discharge_status || '',
            message_type: data.visit?.message_type || 'A01',
            client_transaction_type: data.zaa?.client_transaction_type || 'A',
            discharge_client_transaction_type: data.zaa?.discharge_client_transaction_type || '',
            type_of_residence: data.zaa?.type_of_residence || '',
            school_attendance: data.zaa?.school_attendance || '',
            education_level: data.zaa?.education_level || '',
            employment_status: data.zaa?.employment_status || '',
            prior_episodes: data.zaa?.prior_episodes || '',
            drug_type_primary: data.zaa?.drug_type_primary || '',
            method_primary: data.zaa?.method_primary || '',
            frequency_primary: data.zaa?.frequency_primary || '',
            age_first_use_primary: data.zaa?.age_first_use_primary || '',
            drug_type_secondary: data.zaa?.drug_type_secondary || '',
            method_secondary: data.zaa?.method_secondary || '',
            frequency_secondary: data.zaa?.frequency_secondary || '',
            age_first_use_secondary: data.zaa?.age_first_use_secondary || '',
            drug_type_tertiary: data.zaa?.drug_type_tertiary || '',
            method_tertiary: data.zaa?.method_tertiary || '',
            frequency_tertiary: data.zaa?.frequency_tertiary || '',
            age_first_use_tertiary: data.zaa?.age_first_use_tertiary || '',
            pregnant_status: data.zaa?.pregnant_status || '',
            gender_identity: data.zaa?.gender_identity || '',
            smi_sed_status: data.zaa?.smi_sed_status || '',
            independent_living_status: data.zaa?.independent_living_status || '',
            first_available_appointment: data.zaa?.first_available_appointment || '',
            system_transaction_type: data.zaa?.system_transaction_type || 'A',
            arrests_prior_30_days: data.zaa?.arrests_prior_30_days || '',
            social_connectedness: data.zaa?.social_connectedness || '',
            female_with_dependent_children: data.zaa?.female_with_dependent_children || '',
            // Assessment fields (ZAA.29-52)
            assessment_columbia_date: data.zaa?.assessment_columbia_date || '',
            assessment_columbia_value: data.zaa?.assessment_columbia_value || '',
            assessment_bmi_date: data.zaa?.assessment_bmi_date || '',
            assessment_bmi_value: data.zaa?.assessment_bmi_value || '',
            assessment_bmi_followup_date: data.zaa?.assessment_bmi_followup_date || '',
            assessment_bmi_followup_value: data.zaa?.assessment_bmi_followup_value || '',
            assessment_phq9_date: data.zaa?.assessment_phq9_date || '',
            assessment_phq9_value: data.zaa?.assessment_phq9_value || '',
            assessment_same_day_access_date: data.zaa?.assessment_same_day_access_date || '',
            assessment_same_day_access_value: data.zaa?.assessment_same_day_access_value || '',
            assessment_first_appt_offered_date: data.zaa?.assessment_first_appt_offered_date || '',
            assessment_first_appt_offered_value: data.zaa?.assessment_first_appt_offered_value || '',
            assessment_primary_care_date: data.zaa?.assessment_primary_care_date || '',
            assessment_primary_care_value: data.zaa?.assessment_primary_care_value || '',
            assessment_antipsychotic_date: data.zaa?.assessment_antipsychotic_date || '',
            assessment_antipsychotic_value: data.zaa?.assessment_antipsychotic_value || '',
            assessment_metabolic_date: data.zaa?.assessment_metabolic_date || '',
            assessment_metabolic_value: data.zaa?.assessment_metabolic_value || '',
            assessment_dla20_date: data.zaa?.assessment_dla20_date || '',
            assessment_dla20_value: data.zaa?.assessment_dla20_value || '',
            assessment_referral_dest_date: data.zaa?.assessment_referral_dest_date || '',
            assessment_referral_dest_value: data.zaa?.assessment_referral_dest_value || '',
            assessment_tuberculosis_date: data.zaa?.assessment_tuberculosis_date || '',
            assessment_tuberculosis_value: data.zaa?.assessment_tuberculosis_value || '',
            diagnoses: data.diagnoses?.length > 0
              ? data.diagnoses.map((d: { diagnosis_code: string; diagnosis_description: string; diagnosis_start_date: string; diagnosis_end_date: string; diagnosis_type: string }) => ({
                  diagnosis_code: d.diagnosis_code || '',
                  diagnosis_description: d.diagnosis_description || '',
                  diagnosis_start_date: d.diagnosis_start_date || '',
                  diagnosis_end_date: d.diagnosis_end_date || '',
                  diagnosis_type: d.diagnosis_type || 'A',
                }))
              : [{ diagnosis_code: '', diagnosis_description: '', diagnosis_start_date: '', diagnosis_end_date: '', diagnosis_type: 'A' }],
            insurances: data.insurances?.length > 0
              ? data.insurances.map((i: { plan_id: string; company_id: string; insurance_type: string; medicaid_number: string }) => ({
                  plan_id: i.plan_id || '',
                  company_id: i.company_id || '',
                  insurance_type: i.insurance_type || '',
                  medicaid_number: i.medicaid_number || '',
                }))
              : [{ plan_id: '', company_id: '', insurance_type: '', medicaid_number: '' }],
          });
          setSelectedPatientId(patientId);
        }
      }
    } catch (error) {
      console.error('Failed to load patient:', error);
    }
  }

  function clearForm() {
    setFormData(initialFormData);
    setSelectedPatientId(null);
  }

  const filteredPatients = patients.filter(
    (p) =>
      p.consumer_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.first_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.last_name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const updateField = (field: keyof FormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const addDiagnosis = () => {
    setFormData((prev) => ({
      ...prev,
      diagnoses: [...prev.diagnoses, { diagnosis_code: '', diagnosis_description: '', diagnosis_start_date: '', diagnosis_end_date: '', diagnosis_type: 'A' }],
    }));
  };

  const removeDiagnosis = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      diagnoses: prev.diagnoses.filter((_, i) => i !== index),
    }));
  };

  const updateDiagnosis = (index: number, field: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      diagnoses: prev.diagnoses.map((d, i) => (i === index ? { ...d, [field]: value } : d)),
    }));
  };

  const addInsurance = () => {
    setFormData((prev) => ({
      ...prev,
      insurances: [...prev.insurances, { plan_id: '', company_id: '', insurance_type: '', medicaid_number: '' }],
    }));
  };

  const removeInsurance = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      insurances: prev.insurances.filter((_, i) => i !== index),
    }));
  };

  const updateInsurance = (index: number, field: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      insurances: prev.insurances.map((ins, i) => (i === index ? { ...ins, [field]: value } : ins)),
    }));
  };

  const validateForm = (): string[] => {
    const errors: string[] = [];
    if (!formData.consumer_id) errors.push('Consumer ID is required');
    if (!formData.first_name) errors.push('First Name is required');
    if (!formData.last_name) errors.push('Last Name is required');
    if (!formData.visit_number) errors.push('Visit Number is required');
    if (!formData.admission_date) errors.push('Admission Date is required');
    if (formData.message_type === 'A03' && !formData.discharge_date) {
      errors.push('Discharge Date is required for A03 messages');
    }
    return errors;
  };

  const handleSave = async () => {
    const validationErrors = validateForm();
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSaving(true);
    setErrors([]);

    try {
      const response = await fetch('/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        throw new Error('Failed to save admission');
      }

      setSuccess(true);
      setTimeout(() => {
        router.push('/');
      }, 2000);
    } catch {
      setErrors(['Failed to save admission. Please try again.']);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndProcess = async () => {
    const validationErrors = validateForm();
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSaving(true);
    setErrors([]);

    try {
      const response = await fetch('/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, processImmediately: true }),
      });

      if (!response.ok) {
        throw new Error('Failed to save admission');
      }

      router.push('/pipeline?autoStart=true');
    } catch {
      setErrors(['Failed to save admission. Please try again.']);
    } finally {
      setSaving(false);
    }
  };

  const currentTabIndex = tabs.findIndex((t) => t.id === activeTab);
  const goToPrevTab = () => {
    if (currentTabIndex > 0) {
      setActiveTab(tabs[currentTabIndex - 1].id);
    }
  };
  const goToNextTab = () => {
    if (currentTabIndex < tabs.length - 1) {
      setActiveTab(tabs[currentTabIndex + 1].id);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Patient Selector Sidebar */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-xl shadow-lg p-4 sticky top-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Patients</h2>
              <button
                onClick={clearForm}
                className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800"
              >
                <UserPlus className="w-4 h-4" />
                New
              </button>
            </div>

            {/* Search */}
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-600" />
              <input
                type="text"
                placeholder="Search patients..."
                aria-label="Search patients"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            {/* Patient List */}
            <div className="max-h-[600px] overflow-y-auto space-y-2">
              {loadingPatients ? (
                <div className="text-center text-gray-800 py-4">Loading...</div>
              ) : filteredPatients.length === 0 ? (
                <div className="text-center text-gray-800 py-4 text-sm">
                  No patients found
                </div>
              ) : (
                filteredPatients.map((patient) => (
                  <button
                    key={patient.id}
                    onClick={() => loadPatient(patient.id)}
                    className={`w-full text-left p-3 rounded-lg border-2 transition-colors ${
                      selectedPatientId === patient.id
                        ? 'border-blue-600 bg-blue-100'
                        : 'border-gray-300 hover:bg-gray-100 hover:border-gray-400'
                    }`}
                  >
                    <div className="font-bold text-gray-900 text-sm">
                      {patient.last_name}, {patient.first_name}
                    </div>
                    <div className="text-sm text-gray-700 font-medium">
                      {patient.consumer_id}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-xs font-bold px-2 py-1 rounded ${
                        patient.message_type === 'A01'
                          ? 'bg-green-200 text-green-900'
                          : patient.message_type === 'A03'
                          ? 'bg-purple-200 text-purple-900'
                          : 'bg-gray-200 text-gray-900'
                      }`}>
                        {patient.message_type}
                      </span>
                      {patient.date_of_birth && (
                        <span className="text-xs text-gray-800 font-medium">
                          DOB: {patient.date_of_birth}
                        </span>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Main Form Area */}
        <div className="lg:col-span-3">
          {/* Header */}
          <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  {selectedPatientId ? 'Edit Patient' : 'New Admission'}
                </h1>
                <p className="text-gray-900 mt-1">
                  {selectedPatientId
                    ? `Editing: ${formData.first_name} ${formData.last_name} (${formData.consumer_id})`
                    : 'State Reporting — Admission Record'
                  }
                </p>
              </div>
              <div className="flex items-center gap-2">
                <SelectField
                  label="Message Type"
                  value={formData.message_type}
                  onChange={(v) => updateField('message_type', v)}
                  options={messageTypeOptions}
                />
              </div>
            </div>
          </div>

      {/* Success Message */}
      {success && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6 flex items-center gap-3">
          <CheckCircle className="w-5 h-5 text-green-600" />
          <span className="text-green-800">Admission saved successfully! Redirecting...</span>
        </div>
      )}

      {/* Error Messages */}
      {errors.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <span className="font-medium text-red-800">Please fix the following errors:</span>
          </div>
          <ul className="list-disc list-inside text-red-700 text-sm">
            {errors.map((error, i) => (
              <li key={i}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-lg overflow-hidden">
        {/* Tab Navigation */}
        <div className="border-b border-gray-200">
          <div className="flex overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600 bg-blue-50'
                    : 'border-transparent text-gray-900 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.name}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {/* Patient Tab */}
          {activeTab === 'patient' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <InputField label="Consumer ID" value={formData.consumer_id} onChange={(v) => updateField('consumer_id', v)} required />
              <InputField label="First Name" value={formData.first_name} onChange={(v) => updateField('first_name', v)} required />
              <InputField label="Last Name" value={formData.last_name} onChange={(v) => updateField('last_name', v)} required />
              <InputField label="Middle Name" value={formData.middle_name} onChange={(v) => updateField('middle_name', v)} />
              <InputField label="Date of Birth" value={formData.date_of_birth} onChange={(v) => updateField('date_of_birth', v)} type="date" required />
              <SelectField label="Gender" value={formData.gender_code} onChange={(v) => updateField('gender_code', v)} options={genderOptions} required />
              <SelectField label="Race" value={formData.race_code} onChange={(v) => updateField('race_code', v)} options={raceOptions} />
              <SelectField label="Hispanic Origin" value={formData.hispanic_origin_code} onChange={(v) => updateField('hispanic_origin_code', v)} options={hispanicOptions} />
              <SelectField label="Military Status" value={formData.military_status} onChange={(v) => updateField('military_status', v)} options={militaryStatusOptions} />
              <InputField label="SSN" value={formData.ssn} onChange={(v) => updateField('ssn', v)} placeholder="XXX-XX-XXXX" />
              <InputField label="Street Address" value={formData.street_address} onChange={(v) => updateField('street_address', v)} />
              <InputField label="City" value={formData.city} onChange={(v) => updateField('city', v)} />
              <SelectField label="State" value={formData.state} onChange={(v) => updateField('state', v)} options={stateOptions} />
              <InputField label="ZIP Code" value={formData.zip_code} onChange={(v) => updateField('zip_code', v)} />
              <InputField label="County FIPS Code" value={formData.county_fips} onChange={(v) => updateField('county_fips', v)} placeholder="e.g. 51059" />
              <InputField label="Phone" value={formData.phone} onChange={(v) => updateField('phone', v)} />
            </div>
          )}

          {/* Visit Tab */}
          {activeTab === 'visit' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <InputField label="Visit Number" value={formData.visit_number} onChange={(v) => updateField('visit_number', v)} required />
              <SelectField label="Patient Class" value={formData.patient_class} onChange={(v) => updateField('patient_class', v)} options={patientClassOptions} required />
              <SelectField label="Referral Source" value={formData.referral_source_code} onChange={(v) => updateField('referral_source_code', v)} options={referralSourceOptions} />
              <InputField label="Admission Date" value={formData.admission_date} onChange={(v) => updateField('admission_date', v)} type="date" required />
              <InputField label="Discharge Date" value={formData.discharge_date} onChange={(v) => updateField('discharge_date', v)} type="date" required={formData.message_type === 'A03'} />
              <SelectField label="Discharge Status" value={formData.discharge_status} onChange={(v) => updateField('discharge_status', v)} options={dischargeStatusOptions} required={formData.message_type === 'A03'} />
              <SelectField label="Client Transaction Type" value={formData.client_transaction_type} onChange={(v) => updateField('client_transaction_type', v)} options={transactionTypeOptions} />
              <SelectField label="Discharge Transaction Type" value={formData.discharge_client_transaction_type} onChange={(v) => updateField('discharge_client_transaction_type', v)} options={transactionTypeOptions} />
            </div>
          )}

          {/* Substance Primary Tab */}
          {activeTab === 'substance1' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-semibold text-gray-800 mb-4">Social/Environmental</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <SelectField label="Type of Residence" value={formData.type_of_residence} onChange={(v) => updateField('type_of_residence', v)} options={typeOfResidenceOptions} />
                  <SelectField label="School Attendance" value={formData.school_attendance} onChange={(v) => updateField('school_attendance', v)} options={schoolAttendanceOptions} />
                  <SelectField label="Education Level" value={formData.education_level} onChange={(v) => updateField('education_level', v)} options={educationOptions} />
                  <SelectField label="Employment Status" value={formData.employment_status} onChange={(v) => updateField('employment_status', v)} options={employmentOptions} />
                  <SelectField label="Prior Episodes" value={formData.prior_episodes} onChange={(v) => updateField('prior_episodes', v)} options={priorEpisodesOptions} />
                </div>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-800 mb-4">Primary Substance</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <SelectField label="Drug Type" value={formData.drug_type_primary} onChange={(v) => updateField('drug_type_primary', v)} options={drugTypeOptions} />
                  <SelectField label="Method of Use" value={formData.method_primary} onChange={(v) => updateField('method_primary', v)} options={methodOfUseOptions} />
                  <SelectField label="Frequency of Use" value={formData.frequency_primary} onChange={(v) => updateField('frequency_primary', v)} options={frequencyOfUseOptions} />
                  <SelectField label="Age at First Use" value={formData.age_first_use_primary} onChange={(v) => updateField('age_first_use_primary', v)} options={ageFirstUseOptions} />
                </div>
              </div>
            </div>
          )}

          {/* Substance Secondary/Tertiary Tab */}
          {activeTab === 'substance2' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-semibold text-gray-800 mb-4">Secondary Substance</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <SelectField label="Drug Type" value={formData.drug_type_secondary} onChange={(v) => updateField('drug_type_secondary', v)} options={drugTypeOptions} />
                  <SelectField label="Method of Use" value={formData.method_secondary} onChange={(v) => updateField('method_secondary', v)} options={methodOfUseOptions} />
                  <SelectField label="Frequency of Use" value={formData.frequency_secondary} onChange={(v) => updateField('frequency_secondary', v)} options={frequencyOfUseOptions} />
                  <SelectField label="Age at First Use" value={formData.age_first_use_secondary} onChange={(v) => updateField('age_first_use_secondary', v)} options={ageFirstUseOptions} />
                </div>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-800 mb-4">Tertiary Substance</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <SelectField label="Drug Type" value={formData.drug_type_tertiary} onChange={(v) => updateField('drug_type_tertiary', v)} options={drugTypeOptions} />
                  <SelectField label="Method of Use" value={formData.method_tertiary} onChange={(v) => updateField('method_tertiary', v)} options={methodOfUseOptions} />
                  <SelectField label="Frequency of Use" value={formData.frequency_tertiary} onChange={(v) => updateField('frequency_tertiary', v)} options={frequencyOfUseOptions} />
                  <SelectField label="Age at First Use" value={formData.age_first_use_tertiary} onChange={(v) => updateField('age_first_use_tertiary', v)} options={ageFirstUseOptions} />
                </div>
              </div>
            </div>
          )}

          {/* Clinical Tab */}
          {activeTab === 'clinical' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <SelectField label="Pregnant Status" value={formData.pregnant_status} onChange={(v) => updateField('pregnant_status', v)} options={yesNoOptions} />
              <SelectField label="Gender Identity" value={formData.gender_identity} onChange={(v) => updateField('gender_identity', v)} options={genderIdentityOptions} />
              <SelectField label="SMI/SED Status" value={formData.smi_sed_status} onChange={(v) => updateField('smi_sed_status', v)} options={smiSedOptions} />
              <SelectField label="Independent Living Status" value={formData.independent_living_status} onChange={(v) => updateField('independent_living_status', v)} options={yesNoOptions} />
              <InputField label="First Available Appointment" value={formData.first_available_appointment} onChange={(v) => updateField('first_available_appointment', v)} type="date" />
              <SelectField label="System Transaction Type" value={formData.system_transaction_type} onChange={(v) => updateField('system_transaction_type', v)} options={transactionTypeOptions} />
              <InputField label="Arrests Prior 30 Days" value={formData.arrests_prior_30_days} onChange={(v) => updateField('arrests_prior_30_days', v)} placeholder="e.g. 00" />
              <SelectField label="Social Connectedness" value={formData.social_connectedness} onChange={(v) => updateField('social_connectedness', v)} options={yesNoOptions} />
              <SelectField label="Female with Dependent Children" value={formData.female_with_dependent_children} onChange={(v) => updateField('female_with_dependent_children', v)} options={yesNoOptions} />
            </div>
          )}

          {/* Assessments Tab - ZAA.29-52 */}
          {activeTab === 'assessments' && (
            <div className="space-y-6">
              <div className="bg-blue-50 p-4 rounded-lg">
                <p className="text-sm text-blue-800">
                  Assessment fields capture clinical screening and outcome data per DBHDS specifications (ZAA.29-52).
                  Each assessment requires a Date and Value. Leave blank if not applicable.
                </p>
              </div>

              {/* Row 1: Columbia, BMI, BMI Follow-up */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-3">Columbia Suicide Severity (C-SSRS)</h4>
                  <div className="space-y-3">
                    <InputField label="Assessment Date" value={formData.assessment_columbia_date} onChange={(v) => updateField('assessment_columbia_date', v)} type="date" />
                    <InputField label="Score/Value" value={formData.assessment_columbia_value} onChange={(v) => updateField('assessment_columbia_value', v)} placeholder="0-10" />
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-3">BMI Assessment</h4>
                  <div className="space-y-3">
                    <InputField label="Assessment Date" value={formData.assessment_bmi_date} onChange={(v) => updateField('assessment_bmi_date', v)} type="date" />
                    <InputField label="BMI Value" value={formData.assessment_bmi_value} onChange={(v) => updateField('assessment_bmi_value', v)} placeholder="e.g., 24.5" />
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-3">BMI Follow-up</h4>
                  <div className="space-y-3">
                    <InputField label="Follow-up Date" value={formData.assessment_bmi_followup_date} onChange={(v) => updateField('assessment_bmi_followup_date', v)} type="date" />
                    <InputField label="BMI Value" value={formData.assessment_bmi_followup_value} onChange={(v) => updateField('assessment_bmi_followup_value', v)} placeholder="e.g., 23.8" />
                  </div>
                </div>
              </div>

              {/* Row 2: PHQ-9, Same Day Access, First Appt Offered */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-3">PHQ-9 Depression Screening</h4>
                  <div className="space-y-3">
                    <InputField label="Screening Date" value={formData.assessment_phq9_date} onChange={(v) => updateField('assessment_phq9_date', v)} type="date" />
                    <InputField label="PHQ-9 Score" value={formData.assessment_phq9_value} onChange={(v) => updateField('assessment_phq9_value', v)} placeholder="0-27" />
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-3">Same Day Access</h4>
                  <div className="space-y-3">
                    <InputField label="Access Date" value={formData.assessment_same_day_access_date} onChange={(v) => updateField('assessment_same_day_access_date', v)} type="date" />
                    <InputField label="Value" value={formData.assessment_same_day_access_value} onChange={(v) => updateField('assessment_same_day_access_value', v)} placeholder="Y/N" />
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-3">First Available Appt Offered</h4>
                  <div className="space-y-3">
                    <InputField label="Offered Date" value={formData.assessment_first_appt_offered_date} onChange={(v) => updateField('assessment_first_appt_offered_date', v)} type="date" />
                    <InputField label="Value" value={formData.assessment_first_appt_offered_value} onChange={(v) => updateField('assessment_first_appt_offered_value', v)} placeholder="Y/N" />
                  </div>
                </div>
              </div>

              {/* Row 3: Primary Care, Antipsychotic, Metabolic */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-3">Primary Care Screening</h4>
                  <div className="space-y-3">
                    <InputField label="Screening Date" value={formData.assessment_primary_care_date} onChange={(v) => updateField('assessment_primary_care_date', v)} type="date" />
                    <InputField label="Value" value={formData.assessment_primary_care_value} onChange={(v) => updateField('assessment_primary_care_value', v)} placeholder="Y/N" />
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-3">Anti-psychotic Medications</h4>
                  <div className="space-y-3">
                    <InputField label="Assessment Date" value={formData.assessment_antipsychotic_date} onChange={(v) => updateField('assessment_antipsychotic_date', v)} type="date" />
                    <InputField label="Value" value={formData.assessment_antipsychotic_value} onChange={(v) => updateField('assessment_antipsychotic_value', v)} placeholder="Y/N" />
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-3">Metabolic Screening</h4>
                  <div className="space-y-3">
                    <InputField label="Screening Date" value={formData.assessment_metabolic_date} onChange={(v) => updateField('assessment_metabolic_date', v)} type="date" />
                    <InputField label="Value" value={formData.assessment_metabolic_value} onChange={(v) => updateField('assessment_metabolic_value', v)} placeholder="Y/N" />
                  </div>
                </div>
              </div>

              {/* Row 4: DLA-20, Referral Destination, Tuberculosis */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-3">DLA-20 Score</h4>
                  <div className="space-y-3">
                    <InputField label="Assessment Date" value={formData.assessment_dla20_date} onChange={(v) => updateField('assessment_dla20_date', v)} type="date" />
                    <InputField label="DLA-20 Score" value={formData.assessment_dla20_value} onChange={(v) => updateField('assessment_dla20_value', v)} placeholder="20-80" />
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg p-4">
                  <h4 className="font-medium text-gray-800 mb-3">Referral Destination</h4>
                  <div className="space-y-3">
                    <InputField label="Referral Date" value={formData.assessment_referral_dest_date} onChange={(v) => updateField('assessment_referral_dest_date', v)} type="date" />
                    <InputField label="Destination Code" value={formData.assessment_referral_dest_value} onChange={(v) => updateField('assessment_referral_dest_value', v)} placeholder="Code" />
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg p-4 bg-yellow-50">
                  <h4 className="font-medium text-gray-800 mb-3">Tuberculosis (Program 300 Only)</h4>
                  <div className="space-y-3">
                    <InputField label="Screening Date" value={formData.assessment_tuberculosis_date} onChange={(v) => updateField('assessment_tuberculosis_date', v)} type="date" />
                    <InputField label="Result" value={formData.assessment_tuberculosis_value} onChange={(v) => updateField('assessment_tuberculosis_value', v)} placeholder="Y/N" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Diagnosis Tab */}
          {activeTab === 'diagnosis' && (
            <div className="space-y-4">
              {formData.diagnoses.map((dx, index) => (
                <div key={index} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-medium text-gray-800">Diagnosis #{index + 1}</h4>
                    {formData.diagnoses.length > 1 && (
                      <button
                        onClick={() => removeDiagnosis(index)}
                        className="text-red-600 hover:text-red-800 text-sm"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                    <InputField
                      label="ICD-10 Code"
                      value={dx.diagnosis_code}
                      onChange={(v) => updateDiagnosis(index, 'diagnosis_code', v)}
                      placeholder="F32.1"
                    />
                    <InputField
                      label="Description"
                      value={dx.diagnosis_description}
                      onChange={(v) => updateDiagnosis(index, 'diagnosis_description', v)}
                    />
                    <InputField
                      label="Start Date"
                      value={dx.diagnosis_start_date}
                      onChange={(v) => updateDiagnosis(index, 'diagnosis_start_date', v)}
                      type="date"
                    />
                    <InputField
                      label="End Date"
                      value={dx.diagnosis_end_date}
                      onChange={(v) => updateDiagnosis(index, 'diagnosis_end_date', v)}
                      type="date"
                    />
                    <SelectField
                      label="Type"
                      value={dx.diagnosis_type}
                      onChange={(v) => updateDiagnosis(index, 'diagnosis_type', v)}
                      options={diagnosisTypeOptions}
                    />
                  </div>
                </div>
              ))}
              <button
                onClick={addDiagnosis}
                className="text-blue-600 hover:text-blue-800 font-medium text-sm"
              >
                + Add Another Diagnosis
              </button>
            </div>
          )}

          {/* Insurance Tab */}
          {activeTab === 'insurance' && (
            <div className="space-y-4">
              {formData.insurances.map((ins, index) => (
                <div key={index} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-medium text-gray-800">Insurance #{index + 1}</h4>
                    {formData.insurances.length > 1 && (
                      <button
                        onClick={() => removeInsurance(index)}
                        className="text-red-600 hover:text-red-800 text-sm"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <InputField
                      label="Plan ID"
                      value={ins.plan_id}
                      onChange={(v) => updateInsurance(index, 'plan_id', v)}
                    />
                    <InputField
                      label="Company ID"
                      value={ins.company_id}
                      onChange={(v) => updateInsurance(index, 'company_id', v)}
                    />
                    <SelectField
                      label="Insurance Type"
                      value={ins.insurance_type}
                      onChange={(v) => updateInsurance(index, 'insurance_type', v)}
                      options={insuranceTypeOptions}
                    />
                    <InputField
                      label="Medicaid Number"
                      value={ins.medicaid_number}
                      onChange={(v) => updateInsurance(index, 'medicaid_number', v)}
                    />
                  </div>
                </div>
              ))}
              <button
                onClick={addInsurance}
                className="text-blue-600 hover:text-blue-800 font-medium text-sm"
              >
                + Add Another Insurance
              </button>
            </div>
          )}
        </div>

        {/* Tab Navigation Buttons */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
          <button
            onClick={goToPrevTab}
            disabled={currentTabIndex === 0}
            className="flex items-center gap-1 px-4 py-2 text-gray-900 hover:text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>
          <div className="text-sm text-gray-800">
            Tab {currentTabIndex + 1} of {tabs.length}
          </div>
          <button
            onClick={goToNextTab}
            disabled={currentTabIndex === tabs.length - 1}
            className="flex items-center gap-1 px-4 py-2 text-gray-900 hover:text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="px-6 py-4 bg-gray-100 border-t border-gray-200 flex items-center justify-end gap-3">
          <button
            onClick={() => router.push('/')}
            className="px-4 py-2 text-gray-700 hover:text-gray-900"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            Save
          </button>
          <button
            onClick={handleSaveAndProcess}
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            <PlayCircle className="w-4 h-4" />
            Save & Process
          </button>
        </div>
      </div>
        </div>
      </div>
    </div>
  );
}
