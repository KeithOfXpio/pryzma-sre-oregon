// Seed DBHDS code tables into agency_code_tables + agency_code_values
// Migrates hardcoded lib/lookups.ts arrays into the database scoped to the DBHDS agency
// Idempotent: uses ON CONFLICT DO UPDATE
import { Pool } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('DATABASE_URL environment variable is required');
  process.exit(1);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

// Each code table maps a lookup key to its HL7 segment/field metadata
interface CodeTableDef {
  table_name: string;
  hl7_segment: string;
  hl7_field: string;
  description: string;
  values: { code: string; description: string }[];
}

const codeTables: CodeTableDef[] = [
  {
    table_name: 'gender',
    hl7_segment: 'PID',
    hl7_field: '8',
    description: 'Gender (PID-8)',
    values: [
      { code: '01A', description: 'Male' },
      { code: '02A', description: 'Female' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'race',
    hl7_segment: 'PID',
    hl7_field: '10',
    description: 'Race (PID-10)',
    values: [
      { code: '01A', description: 'Alaska Native' },
      { code: '02A', description: 'American Indian' },
      { code: '04A', description: 'Asian' },
      { code: '05A', description: 'Black or African American' },
      { code: '06A', description: 'Native Hawaiian or Other Pacific Islander' },
      { code: '13A', description: 'White' },
      { code: '23A', description: 'Asian Indian' },
      { code: '31A', description: 'Chinese' },
      { code: '32A', description: 'Filipino' },
      { code: '33A', description: 'Japanese' },
      { code: '34A', description: 'Korean' },
      { code: '35A', description: 'Vietnamese' },
      { code: '36A', description: 'Other Asian' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'hispanic',
    hl7_segment: 'PID',
    hl7_field: '22',
    description: 'Hispanic Origin (PID-22)',
    values: [
      { code: '01A', description: 'Mexican' },
      { code: '02A', description: 'Puerto Rican' },
      { code: '03A', description: 'Cuban' },
      { code: '04A', description: 'Other Hispanic or Latino' },
      { code: '05A', description: 'Not of Hispanic or Latino Origin' },
      { code: '06A', description: 'Hispanic or Latino, origin not specified' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'military_status',
    hl7_segment: 'PID',
    hl7_field: '27',
    description: 'Military Status (PID-27)',
    values: [
      { code: '01A', description: 'Active Duty' },
      { code: '01B', description: 'Active Duty - Combat Zone' },
      { code: '02A', description: 'Veteran' },
      { code: '03A', description: 'Reserves' },
      { code: '04A', description: 'National Guard' },
      { code: '05A', description: 'Military Dependent' },
      { code: '06A', description: 'Never Served' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'patient_class',
    hl7_segment: 'PV1',
    hl7_field: '2',
    description: 'Patient Class (PV1-2)',
    values: [
      { code: 'E', description: 'Emergency' },
      { code: 'O', description: 'Outpatient' },
      { code: 'I', description: 'Inpatient' },
      { code: 'P', description: 'Preadmit' },
      { code: 'N', description: 'Not Applicable' },
    ],
  },
  {
    table_name: 'referral_source',
    hl7_segment: 'PV1',
    hl7_field: '18',
    description: 'Referral Source (PV1-18)',
    values: [
      { code: '01A', description: 'Individual (Self)' },
      { code: '01B', description: 'Individual (Family/Friend)' },
      { code: '02A', description: 'Alcohol/Drug Abuse Provider' },
      { code: '06A', description: 'Other Health Care Provider' },
      { code: '07A', description: 'Criminal Justice - General' },
      { code: '08A', description: 'Criminal Justice - DUI/DWI' },
      { code: '09A', description: 'Criminal Justice - Other' },
      { code: '10A', description: 'School' },
      { code: '13A', description: 'Employer/EAP' },
      { code: '16A', description: 'Community Referral' },
      { code: '17A', description: 'Court/Judge' },
      { code: '21A', description: 'Other Community Organization' },
      { code: '22A', description: 'Transfer within Facility' },
      { code: '24A', description: 'Child Protective Services' },
      { code: '27A', description: 'Social Services' },
      { code: '31A', description: 'Hospital' },
      { code: '32A', description: 'Mental Health Provider' },
      { code: '33A', description: 'Physician' },
      { code: '34A', description: 'Clergy' },
      { code: '35A', description: 'Attorney' },
      { code: '36A', description: 'Nursing Home' },
      { code: '37A', description: 'Probation/Parole' },
      { code: '38A', description: 'Drug Court' },
      { code: '39A', description: 'Veterans Administration' },
      { code: '40A', description: 'TANF' },
      { code: '41A', description: 'Virginia Premier' },
      { code: '42A', description: 'Anthem Healthkeepers' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'discharge_status',
    hl7_segment: 'PV1',
    hl7_field: '36',
    description: 'Discharge Status (PV1-36)',
    values: [
      { code: '01A', description: 'Treatment Completed' },
      { code: '02A', description: 'Dropped Out/Left Against Staff Advice' },
      { code: '03A', description: 'Terminated by Facility' },
      { code: '04A', description: 'Transferred to Another Treatment Program' },
      { code: '05A', description: 'Incarcerated' },
      { code: '06A', description: 'Death' },
      { code: '07A', description: 'Other' },
      { code: '99A', description: 'Admission Entered in Error' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'type_of_residence',
    hl7_segment: 'ZAA',
    hl7_field: '1',
    description: 'Type of Residence (ZAA-1)',
    values: [
      { code: '01A', description: 'Homeless' },
      { code: '01B', description: 'Homeless - Shelter' },
      { code: '02A', description: 'Dependent Living' },
      { code: '03A', description: 'Residential Care' },
      { code: '04A', description: 'Jail/Correctional Facility' },
      { code: '05A', description: 'Private Residence - Independent' },
      { code: '06A', description: 'Private Residence - Dependent' },
      { code: '07A', description: '24-hour Residential' },
      { code: '08A', description: 'Halfway House' },
      { code: '09A', description: 'Hospital - Psychiatric' },
      { code: '10A', description: 'Hospital - General' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'school_attendance',
    hl7_segment: 'ZAA',
    hl7_field: '2',
    description: 'School Attendance (ZAA-2)',
    values: [
      { code: '01A', description: 'Yes - Attending School' },
      { code: '02A', description: 'No - Not Attending School' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'education',
    hl7_segment: 'ZAA',
    hl7_field: '3',
    description: 'Education Level (ZAA-3)',
    values: [
      { code: '00A', description: 'Never Attended' },
      { code: '00B', description: 'Pre-K' },
      { code: '00C', description: 'Kindergarten' },
      { code: '01A', description: 'Grade 1' },
      { code: '02A', description: 'Grade 2' },
      { code: '03A', description: 'Grade 3' },
      { code: '04A', description: 'Grade 4' },
      { code: '05A', description: 'Grade 5' },
      { code: '06A', description: 'Grade 6' },
      { code: '07A', description: 'Grade 7' },
      { code: '08A', description: 'Grade 8' },
      { code: '09A', description: 'Grade 9' },
      { code: '10A', description: 'Grade 10' },
      { code: '11A', description: 'Grade 11' },
      { code: '12A', description: 'Grade 12/High School Diploma/GED' },
      { code: '12D', description: 'High School Diploma/GED' },
      { code: '13A', description: '1 Year College' },
      { code: '14A', description: '2 Years College/Associates Degree' },
      { code: '15A', description: '3 Years College' },
      { code: '16A', description: '4 Years College/Bachelors Degree' },
      { code: '17A', description: 'Some Graduate School' },
      { code: '18A', description: 'Masters Degree' },
      { code: '19A', description: 'Doctorate/Professional Degree' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'employment',
    hl7_segment: 'ZAA',
    hl7_field: '4',
    description: 'Employment Status (ZAA-4)',
    values: [
      { code: '01A', description: 'Full-time' },
      { code: '02A', description: 'Part-time' },
      { code: '03A', description: 'Unemployed - Looking' },
      { code: '04A', description: 'Unemployed - Not Looking' },
      { code: '05A', description: 'Not in Labor Force - Retired' },
      { code: '06A', description: 'Not in Labor Force - Disabled' },
      { code: '07A', description: 'Not in Labor Force - Student' },
      { code: '08A', description: 'Not in Labor Force - Homemaker' },
      { code: '09A', description: 'Not in Labor Force - Inmate' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'prior_episodes',
    hl7_segment: 'ZAA',
    hl7_field: '5',
    description: 'Prior Episodes (ZAA-5)',
    values: [
      { code: '00A', description: 'No Prior Episodes' },
      { code: '01A', description: 'One Prior Episode' },
      { code: '02A', description: 'Two Prior Episodes' },
      { code: '03A', description: 'Three Prior Episodes' },
      { code: '04A', description: 'Four Prior Episodes' },
      { code: '05A', description: 'Five or More Prior Episodes' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'drug_type',
    hl7_segment: 'ZAA',
    hl7_field: '6',
    description: 'Type of Drug (ZAA-6 thru ZAA-18)',
    values: [
      { code: '01A', description: 'None' },
      { code: '02A', description: 'Alcohol' },
      { code: '03A', description: 'Cocaine/Crack' },
      { code: '04A', description: 'Marijuana/Hashish' },
      { code: '05A', description: 'Heroin' },
      { code: '06A', description: 'Non-Rx Methadone' },
      { code: '07A', description: 'Other Opiates/Synthetics' },
      { code: '08A', description: 'PCP' },
      { code: '09A', description: 'Hallucinogens' },
      { code: '10A', description: 'Methamphetamine/Speed' },
      { code: '11A', description: 'Other Amphetamines' },
      { code: '12A', description: 'Other Stimulants' },
      { code: '13A', description: 'Benzodiazepines' },
      { code: '14A', description: 'Other Tranquilizers' },
      { code: '15A', description: 'Barbiturates' },
      { code: '16A', description: 'Other Sedatives/Hypnotics' },
      { code: '17A', description: 'Inhalants' },
      { code: '18A', description: 'Over-the-Counter Medications' },
      { code: '19A', description: 'Other Drugs' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'method_of_use',
    hl7_segment: 'ZAA',
    hl7_field: '7',
    description: 'Method of Use (ZAA-7 thru ZAA-19)',
    values: [
      { code: '01A', description: 'Oral' },
      { code: '02A', description: 'Smoking' },
      { code: '03A', description: 'Inhalation' },
      { code: '04A', description: 'Injection (IV)' },
      { code: '05A', description: 'Injection (Intramuscular)' },
      { code: '06A', description: 'Injection (Subcutaneous)' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'frequency_of_use',
    hl7_segment: 'ZAA',
    hl7_field: '8',
    description: 'Frequency of Use (ZAA-8 thru ZAA-20)',
    values: [
      { code: '01A', description: 'No Use in Past Month' },
      { code: '02A', description: '1-3 Times in Past Month' },
      { code: '03A', description: '1-2 Times per Week' },
      { code: '04A', description: '3-6 Times per Week' },
      { code: '05A', description: 'Daily' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'age_first_use',
    hl7_segment: 'ZAA',
    hl7_field: '9',
    description: 'Age at First Use (ZAA-9 thru ZAA-21)',
    values: [
      { code: '01A', description: 'Under 11' },
      { code: '02A', description: '11-14' },
      { code: '03A', description: '15-17' },
      { code: '04A', description: '18-20' },
      { code: '05A', description: '21-24' },
      { code: '06A', description: '25-29' },
      { code: '07A', description: '30-34' },
      { code: '08A', description: '35-39' },
      { code: '09A', description: '40-44' },
      { code: '10A', description: '45-49' },
      { code: '11A', description: '50-54' },
      { code: '12A', description: '55-64' },
      { code: '13A', description: '65 and Older' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown (Asked but not answered)' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'yes_no',
    hl7_segment: 'ZAA',
    hl7_field: '27',
    description: 'Yes/No (Various ZAA fields)',
    values: [
      { code: '01A', description: 'Yes' },
      { code: '02A', description: 'No' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'gender_identity',
    hl7_segment: 'ZAA',
    hl7_field: '28',
    description: 'Gender Identity (ZAA-33)',
    values: [
      { code: '01A', description: 'Male' },
      { code: '02A', description: 'Female' },
      { code: '03A', description: 'Transgender Male' },
      { code: '04A', description: 'Transgender Female' },
      { code: '06A', description: 'Non-Binary' },
      { code: '07A', description: 'Genderqueer' },
      { code: '08A', description: 'Other' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'smi_sed',
    hl7_segment: 'ZAA',
    hl7_field: '20',
    description: 'SMI/SED Status (ZAA-20)',
    values: [
      { code: '01A', description: 'SMI - Serious Mental Illness (18+ years)' },
      { code: '02A', description: 'SED - Serious Emotional Disturbance (<18 years)' },
      { code: '03A', description: 'At Risk for SED (<8 years)' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'social_connectedness',
    hl7_segment: 'ZAA',
    hl7_field: '19',
    description: 'Social Connectedness (ZAA-19)',
    values: [
      { code: '01A', description: 'Adequate Social Support' },
      { code: '02A', description: 'Some Social Support' },
      { code: '03A', description: 'Limited Social Support' },
      { code: '04A', description: 'No Social Support' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'client_transaction_type',
    hl7_segment: 'ZAA',
    hl7_field: '22',
    description: 'Client Transaction Type (ZAA-22)',
    values: [
      { code: 'M', description: 'Mental Health - Adult' },
      { code: 'MOT', description: 'Mental Health - Outpatient Treatment' },
      { code: 'DAP', description: 'Day Activity Program' },
      { code: 'MHI', description: 'Mental Health - Infant (under 19)' },
      { code: 'JDC', description: 'Juvenile Drug Court' },
      { code: 'ACT', description: 'Assertive Community Treatment' },
      { code: 'ATH', description: 'Adult Therapeutic Home' },
      { code: 'PSH', description: 'Permanent Supportive Housing' },
      { code: 'I', description: 'ID/DD - Intellectual/Developmental Disability' },
      { code: 'ECM', description: 'Early Childhood Mental Health' },
      { code: 'WAV', description: 'Waiver Services' },
      { code: 'A', description: 'Substance Abuse - Adult' },
      { code: 'MAT', description: 'Medication Assisted Treatment' },
      { code: 'RSS', description: 'Recovery Support Services' },
    ],
  },
  {
    table_name: 'discharge_client_transaction_type',
    hl7_segment: 'ZAA',
    hl7_field: '23',
    description: 'Discharge Client Transaction Type (ZAA-23)',
    values: [
      { code: 'M', description: 'Mental Health - Adult' },
      { code: 'MOT', description: 'Mental Health - Outpatient Treatment' },
      { code: 'DAP', description: 'Day Activity Program' },
      { code: 'MHI', description: 'Mental Health - Infant (under 19)' },
      { code: 'JDC', description: 'Juvenile Drug Court' },
      { code: 'ACT', description: 'Assertive Community Treatment' },
      { code: 'ATH', description: 'Adult Therapeutic Home' },
      { code: 'PSH', description: 'Permanent Supportive Housing' },
      { code: 'I', description: 'ID/DD - Intellectual/Developmental Disability' },
      { code: 'ECM', description: 'Early Childhood Mental Health' },
      { code: 'WAV', description: 'Waiver Services' },
      { code: 'A', description: 'Substance Abuse - Adult' },
      { code: 'MAT', description: 'Medication Assisted Treatment' },
      { code: 'RSS', description: 'Recovery Support Services' },
    ],
  },
  {
    table_name: 'insurance_type',
    hl7_segment: 'IN1',
    hl7_field: '15',
    description: 'Insurance Type (IN1-15)',
    values: [
      { code: '01A', description: 'Private Insurance' },
      { code: '02A', description: 'Blue Cross/Blue Shield' },
      { code: '03A', description: 'Medicare' },
      { code: '04A', description: 'Medicaid' },
      { code: '05A', description: 'TRICARE' },
      { code: '06A', description: 'Workers Compensation' },
      { code: '07A', description: 'VA Benefits' },
      { code: '08A', description: 'Self-Pay' },
      { code: '09A', description: 'No Insurance' },
      { code: '10A', description: 'Other Government' },
      { code: '11A', description: 'Other' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
      { code: '99A', description: 'Insurance Entered in Error' },
    ],
  },
  {
    table_name: 'diagnosis_type',
    hl7_segment: 'DG1',
    hl7_field: '6',
    description: 'Diagnosis Type (DG1-6)',
    values: [
      { code: 'A', description: 'Admitting Diagnosis' },
      { code: 'F', description: 'Final Diagnosis' },
      { code: 'W', description: 'Working Diagnosis' },
      { code: 'D', description: 'Discharge Diagnosis' },
    ],
  },
  {
    table_name: 'message_type',
    hl7_segment: 'MSH',
    hl7_field: '9',
    description: 'Message Type',
    values: [
      { code: 'A01', description: 'Admit/Visit' },
      { code: 'A03', description: 'Discharge/End Visit' },
      { code: 'A05', description: 'Pre-Admit' },
      { code: 'A08', description: 'Update Patient Information' },
    ],
  },
  {
    table_name: 'transaction_type',
    hl7_segment: 'ZAA',
    hl7_field: '21',
    description: 'Transaction Type (ZAA-52)',
    values: [
      { code: 'A', description: 'Add' },
      { code: 'C', description: 'Change' },
      { code: 'D', description: 'Delete' },
    ],
  },
  {
    table_name: 'state',
    hl7_segment: 'PID',
    hl7_field: '11.4',
    description: 'US States (PID-11.4)',
    values: [
      { code: 'AL', description: 'Alabama' }, { code: 'AK', description: 'Alaska' },
      { code: 'AZ', description: 'Arizona' }, { code: 'AR', description: 'Arkansas' },
      { code: 'CA', description: 'California' }, { code: 'CO', description: 'Colorado' },
      { code: 'CT', description: 'Connecticut' }, { code: 'DE', description: 'Delaware' },
      { code: 'DC', description: 'District of Columbia' }, { code: 'FL', description: 'Florida' },
      { code: 'GA', description: 'Georgia' }, { code: 'HI', description: 'Hawaii' },
      { code: 'ID', description: 'Idaho' }, { code: 'IL', description: 'Illinois' },
      { code: 'IN', description: 'Indiana' }, { code: 'IA', description: 'Iowa' },
      { code: 'KS', description: 'Kansas' }, { code: 'KY', description: 'Kentucky' },
      { code: 'LA', description: 'Louisiana' }, { code: 'ME', description: 'Maine' },
      { code: 'MD', description: 'Maryland' }, { code: 'MA', description: 'Massachusetts' },
      { code: 'MI', description: 'Michigan' }, { code: 'MN', description: 'Minnesota' },
      { code: 'MS', description: 'Mississippi' }, { code: 'MO', description: 'Missouri' },
      { code: 'MT', description: 'Montana' }, { code: 'NE', description: 'Nebraska' },
      { code: 'NV', description: 'Nevada' }, { code: 'NH', description: 'New Hampshire' },
      { code: 'NJ', description: 'New Jersey' }, { code: 'NM', description: 'New Mexico' },
      { code: 'NY', description: 'New York' }, { code: 'NC', description: 'North Carolina' },
      { code: 'ND', description: 'North Dakota' }, { code: 'OH', description: 'Ohio' },
      { code: 'OK', description: 'Oklahoma' }, { code: 'OR', description: 'Oregon' },
      { code: 'PA', description: 'Pennsylvania' }, { code: 'RI', description: 'Rhode Island' },
      { code: 'SC', description: 'South Carolina' }, { code: 'SD', description: 'South Dakota' },
      { code: 'TN', description: 'Tennessee' }, { code: 'TX', description: 'Texas' },
      { code: 'UT', description: 'Utah' }, { code: 'VT', description: 'Vermont' },
      { code: 'VA', description: 'Virginia' }, { code: 'WA', description: 'Washington' },
      { code: 'WV', description: 'West Virginia' }, { code: 'WI', description: 'Wisconsin' },
      { code: 'WY', description: 'Wyoming' },
    ],
  },
  {
    table_name: 'agency',
    hl7_segment: 'MSH',
    hl7_field: '4',
    description: 'Virginia Agency Codes (MSH-4)',
    values: [
      { code: '01A', description: 'Alexandria CSB' }, { code: '03A', description: 'Alleghany Highlands CSB' },
      { code: '05A', description: 'Arlington CSB' }, { code: '07A', description: 'Blue Ridge CSB' },
      { code: '09A', description: 'Chesapeake CSB' }, { code: '11A', description: 'Chesterfield CSB' },
      { code: '13A', description: 'Colonial CSB' }, { code: '15A', description: 'Crossroads CSB' },
      { code: '17A', description: 'Cumberland Mountain CSB' }, { code: '19A', description: 'Danville-Pittsylvania CSB' },
      { code: '21A', description: 'Dickenson County CSB' }, { code: '23A', description: 'Fairfax-Falls Church CSB' },
      { code: '25A', description: 'Eastern Shore CSB' }, { code: '27A', description: 'District 19 CSB' },
      { code: '29A', description: 'Goochland-Powhatan CSB' }, { code: '31A', description: 'Hampton-Newport News CSB' },
      { code: '33A', description: 'Hanover CSB' }, { code: '35A', description: 'Harrisonburg-Rockingham CSB' },
      { code: '37A', description: 'Henrico CSB' }, { code: '39A', description: 'Highland CSB' },
      { code: '41A', description: 'Horizon CSB' }, { code: '43A', description: 'Loudoun County CSB' },
      { code: '45A', description: 'Lynchburg CSB' }, { code: '47A', description: 'Middle Peninsula-Northern Neck CSB' },
      { code: '49A', description: 'Mount Rogers CSB' }, { code: '51A', description: 'New River Valley CSB' },
      { code: '53A', description: 'Norfolk CSB' }, { code: '55A', description: 'Northwestern CSB' },
      { code: '57A', description: 'Piedmont CSB' }, { code: '59A', description: 'Planning District 1 CSB' },
      { code: '61A', description: 'Portsmouth CSB' }, { code: '63A', description: 'Prince William CSB' },
      { code: '65A', description: 'Rappahannock Area CSB' }, { code: '67A', description: 'Rappahannock-Rapidan CSB' },
      { code: '69A', description: 'Region Ten CSB' }, { code: '71A', description: 'Richmond CSB' },
      { code: '73A', description: 'Rockbridge Area CSB' }, { code: '75A', description: 'Southside CSB' },
      { code: '77A', description: 'Valley CSB' },
    ],
  },
  {
    table_name: 'service_modality',
    hl7_segment: 'PR1',
    hl7_field: '6',
    description: 'Service Modality (PR1-6.1)',
    values: [
      { code: '01A', description: 'Individual' }, { code: '02A', description: 'Group' },
      { code: '03A', description: 'Family' }, { code: '04A', description: 'Collateral' },
      { code: '05A', description: 'Crisis' }, { code: '06A', description: 'Medication' },
      { code: '07A', description: 'Peer Support' }, { code: '08A', description: 'Residential' },
      { code: '09A', description: 'Inpatient' }, { code: '10A', description: 'Other' },
      { code: '96A', description: 'Not Applicable' }, { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'modifier',
    hl7_segment: 'PR1',
    hl7_field: '16',
    description: 'Procedure Modifiers (PR1-16)',
    values: [
      { code: 'GT', description: 'Telehealth - Interactive Audio/Video' },
      { code: 'HO', description: 'Masters Level Clinician' },
      { code: 'HP', description: 'Doctoral Level Clinician' },
      { code: 'HQ', description: 'Group Setting' },
      { code: 'HR', description: 'Family/Couple without client present' },
      { code: 'HS', description: 'Family/Couple with client present' },
      { code: 'TG', description: 'Complex/High Tech Level of Care' },
      { code: 'TL', description: 'Early Intervention/Birth to 3' },
      { code: 'U1', description: 'Modifier U1 - Special circumstance' },
      { code: 'U2', description: 'Modifier U2 - Special circumstance' },
      { code: 'U3', description: 'Modifier U3 - Special circumstance' },
      { code: 'U4', description: 'Modifier U4 - Special circumstance' },
      { code: 'U5', description: 'Modifier U5 - Special circumstance' },
      { code: 'UA', description: 'Modifier UA' },
      { code: 'UC', description: 'Modifier UC' },
      { code: '95', description: 'Synchronous Telemedicine' },
      { code: '96A', description: 'Not Applicable' },
      { code: '97A', description: 'Unknown' },
      { code: '98A', description: 'Not Collected' },
    ],
  },
  {
    table_name: 'assessment_action',
    hl7_segment: 'ZAA',
    hl7_field: '29+',
    description: 'Assessment Action Codes (ZAA assessments)',
    values: [
      { code: 'A', description: 'Add - New assessment' },
      { code: 'C', description: 'Change - Update existing' },
      { code: 'D', description: 'Delete - Remove assessment' },
    ],
  },
];

async function seedDbhdsCodeTables() {
  // Look up DBHDS agency ID
  const agencyResult = await pool.query(
    'SELECT id FROM state_agencies WHERE code = $1',
    ['DBHDS']
  );
  const agencyId = agencyResult.rows[0]?.id;

  if (!agencyId) {
    console.error('DBHDS agency not found. Run seed-agencies.ts first.');
    process.exit(1);
  }

  let tablesUpserted = 0;
  let valuesUpserted = 0;

  for (const table of codeTables) {
    // Upsert the code table record
    const tableResult = await pool.query(`
      INSERT INTO agency_code_tables (agency_id, table_name, hl7_segment, hl7_field, description, version, status)
      VALUES ($1, $2, $3, $4, $5, '1.8', 'active')
      ON CONFLICT ON CONSTRAINT agency_code_tables_pkey DO NOTHING
      RETURNING id
    `, [agencyId, table.table_name, table.hl7_segment, table.hl7_field, table.description]);

    // If ON CONFLICT hit (no RETURNING), look up the existing ID
    let codeTableId: number;
    if (tableResult.rows.length > 0) {
      codeTableId = tableResult.rows[0].id;
    } else {
      // Table might already exist — find it
      const existingTable = await pool.query(
        'SELECT id FROM agency_code_tables WHERE agency_id = $1 AND table_name = $2',
        [agencyId, table.table_name]
      );
      if (existingTable.rows.length > 0) {
        codeTableId = existingTable.rows[0].id;
        // Update the existing table's metadata
        await pool.query(`
          UPDATE agency_code_tables SET
            hl7_segment = $1, hl7_field = $2, description = $3, version = '1.8', status = 'active', updated_at = NOW()
          WHERE id = $4
        `, [table.hl7_segment, table.hl7_field, table.description, codeTableId]);
      } else {
        console.error(`  Failed to find or create code table: ${table.table_name}`);
        continue;
      }
    }
    tablesUpserted++;

    // Upsert each code value
    for (let i = 0; i < table.values.length; i++) {
      const val = table.values[i];
      await pool.query(`
        INSERT INTO agency_code_values (code_table_id, code, description, display_text, sort_order, active)
        VALUES ($1, $2, $3, $4, $5, TRUE)
        ON CONFLICT (code_table_id, code) DO UPDATE SET
          description = EXCLUDED.description,
          display_text = EXCLUDED.display_text,
          sort_order = EXCLUDED.sort_order,
          active = TRUE
      `, [codeTableId, val.code, val.description, val.description, i + 1]);
      valuesUpserted++;
    }

    console.log(`  ${table.table_name}: ${table.values.length} values (${table.hl7_segment}-${table.hl7_field})`);
  }

  console.log(`\nDBHDS Code Tables seeded: ${tablesUpserted} tables, ${valuesUpserted} values`);
  await pool.end();
}

seedDbhdsCodeTables().catch(err => {
  console.error('Error seeding DBHDS code tables:', err);
  process.exit(1);
});
