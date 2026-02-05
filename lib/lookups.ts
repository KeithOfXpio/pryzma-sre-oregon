// Pryzma SRE POC Demo - DBHDS Lookup Tables
// Source: DBHDS CCS3 Sunset Business Requirements / TEDS Standards

export interface LookupOption {
  code: string;
  description: string;
}

// ============================================
// Gender (PID-8)
// ============================================
export const genderOptions: LookupOption[] = [
  { code: '01A', description: 'Male' },
  { code: '02A', description: 'Female' },
  { code: '97A', description: 'Unknown' },
  { code: '98A', description: 'Not Collected' },
];

// ============================================
// Race (PID-10)
// ============================================
export const raceOptions: LookupOption[] = [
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
];

// ============================================
// Hispanic Origin (PID-22)
// ============================================
export const hispanicOptions: LookupOption[] = [
  { code: '01A', description: 'Mexican' },
  { code: '02A', description: 'Puerto Rican' },
  { code: '03A', description: 'Cuban' },
  { code: '04A', description: 'Other Hispanic or Latino' },
  { code: '05A', description: 'Not of Hispanic or Latino Origin' },
  { code: '06A', description: 'Hispanic or Latino, origin not specified' },
  { code: '97A', description: 'Unknown' },
  { code: '98A', description: 'Not Collected' },
];

// ============================================
// Military Status (PID-27)
// ============================================
export const militaryStatusOptions: LookupOption[] = [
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
];

// ============================================
// Patient Class (PV1-2)
// ============================================
export const patientClassOptions: LookupOption[] = [
  { code: 'E', description: 'Emergency' },
  { code: 'O', description: 'Outpatient' },
  { code: 'I', description: 'Inpatient' },
  { code: 'P', description: 'Preadmit' },
  { code: 'N', description: 'Not Applicable' },
];

// ============================================
// Referral Source (PV1-16)
// ============================================
export const referralSourceOptions: LookupOption[] = [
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
];

// ============================================
// Discharge Status (PV1-36)
// ============================================
export const dischargeStatusOptions: LookupOption[] = [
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
];

// ============================================
// Type of Residence (ZAA-1)
// ============================================
export const typeOfResidenceOptions: LookupOption[] = [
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
];

// ============================================
// School Attendance (ZAA-2)
// ============================================
export const schoolAttendanceOptions: LookupOption[] = [
  { code: '01A', description: 'Yes - Attending School' },
  { code: '02A', description: 'No - Not Attending School' },
  { code: '96A', description: 'Not Applicable' },
  { code: '97A', description: 'Unknown' },
  { code: '98A', description: 'Not Collected' },
];

// ============================================
// Education Level (ZAA-3)
// ============================================
export const educationOptions: LookupOption[] = [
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
];

// ============================================
// Employment Status (ZAA-4)
// ============================================
export const employmentOptions: LookupOption[] = [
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
];

// ============================================
// Prior Episodes (ZAA-5)
// ============================================
export const priorEpisodesOptions: LookupOption[] = [
  { code: '00A', description: 'No Prior Episodes' },
  { code: '01A', description: 'One Prior Episode' },
  { code: '02A', description: 'Two Prior Episodes' },
  { code: '03A', description: 'Three Prior Episodes' },
  { code: '04A', description: 'Four Prior Episodes' },
  { code: '05A', description: 'Five or More Prior Episodes' },
  { code: '97A', description: 'Unknown' },
  { code: '98A', description: 'Not Collected' },
];

// ============================================
// Type of Drug (ZAA-6 thru ZAA-18)
// ============================================
export const drugTypeOptions: LookupOption[] = [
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
];

// ============================================
// Method of Use (ZAA-7 thru ZAA-19)
// ============================================
export const methodOfUseOptions: LookupOption[] = [
  { code: '01A', description: 'Oral' },
  { code: '02A', description: 'Smoking' },
  { code: '03A', description: 'Inhalation' },
  { code: '04A', description: 'Injection (IV)' },
  { code: '05A', description: 'Injection (Intramuscular)' },
  { code: '06A', description: 'Injection (Subcutaneous)' },
  { code: '96A', description: 'Not Applicable' },
  { code: '97A', description: 'Unknown' },
  { code: '98A', description: 'Not Collected' },
];

// ============================================
// Frequency of Use (ZAA-8 thru ZAA-20)
// ============================================
export const frequencyOfUseOptions: LookupOption[] = [
  { code: '01A', description: 'No Use in Past Month' },
  { code: '02A', description: '1-3 Times in Past Month' },
  { code: '03A', description: '1-2 Times per Week' },
  { code: '04A', description: '3-6 Times per Week' },
  { code: '05A', description: 'Daily' },
  { code: '96A', description: 'Not Applicable' },
  { code: '97A', description: 'Unknown' },
  { code: '98A', description: 'Not Collected' },
];

// ============================================
// Age at First Use (ZAA-9 thru ZAA-21)
// ============================================
export const ageFirstUseOptions: LookupOption[] = [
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
];

// ============================================
// Yes/No (Various)
// ============================================
export const yesNoOptions: LookupOption[] = [
  { code: '01A', description: 'Yes' },
  { code: '02A', description: 'No' },
  { code: '96A', description: 'Not Applicable' },
  { code: '97A', description: 'Unknown' },
  { code: '98A', description: 'Not Collected' },
];

// ============================================
// Gender Identity (ZAA-33)
// ============================================
export const genderIdentityOptions: LookupOption[] = [
  { code: '01A', description: 'Male' },
  { code: '02A', description: 'Female' },
  { code: '03A', description: 'Transgender Male' },
  { code: '04A', description: 'Transgender Female' },
  { code: '06A', description: 'Non-Binary' },
  { code: '07A', description: 'Genderqueer' },
  { code: '08A', description: 'Other' },
  { code: '97A', description: 'Unknown' },
  { code: '98A', description: 'Not Collected' },
];

// ============================================
// SMI/SED Status (ZAA-20)
// ============================================
export const smiSedOptions: LookupOption[] = [
  { code: '01A', description: 'SMI - Serious Mental Illness (18+ years)' },
  { code: '02A', description: 'SED - Serious Emotional Disturbance (<18 years)' },
  { code: '03A', description: 'At Risk for SED (<8 years)' },
  { code: '96A', description: 'Not Applicable' },
  { code: '97A', description: 'Unknown' },
  { code: '98A', description: 'Not Collected' },
];

// ============================================
// Social Connectedness (ZAA-19)
// ============================================
export const socialConnectednessOptions: LookupOption[] = [
  { code: '01A', description: 'Adequate Social Support' },
  { code: '02A', description: 'Some Social Support' },
  { code: '03A', description: 'Limited Social Support' },
  { code: '04A', description: 'No Social Support' },
  { code: '96A', description: 'Not Applicable' },
  { code: '97A', description: 'Unknown' },
  { code: '98A', description: 'Not Collected' },
];

// ============================================
// Client Transaction Type (ZAA-22)
// Per DBHDS: Mental Health and Substance Abuse program codes
// ============================================
export const clientTransactionTypeOptions: LookupOption[] = [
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
];

// ============================================
// Discharge Client Transaction Type (ZAA-23)
// ============================================
export const dischargeClientTransactionTypeOptions: LookupOption[] = [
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
];

// ============================================
// Insurance Type (IN1-15)
// ============================================
export const insuranceTypeOptions: LookupOption[] = [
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
];

// ============================================
// Diagnosis Type (DG1-6)
// ============================================
export const diagnosisTypeOptions: LookupOption[] = [
  { code: 'A', description: 'Admitting Diagnosis' },
  { code: 'F', description: 'Final Diagnosis' },
  { code: 'W', description: 'Working Diagnosis' },
  { code: 'D', description: 'Discharge Diagnosis' },
];

// ============================================
// Message Type
// ============================================
export const messageTypeOptions: LookupOption[] = [
  { code: 'A01', description: 'Admit/Visit' },
  { code: 'A03', description: 'Discharge/End Visit' },
  { code: 'A05', description: 'Pre-Admit' },
  { code: 'A08', description: 'Update Patient Information' },
];

// ============================================
// Transaction Type (ZAA-52)
// ============================================
export const transactionTypeOptions: LookupOption[] = [
  { code: 'A', description: 'Add' },
  { code: 'C', description: 'Change' },
  { code: 'D', description: 'Delete' },
];

// ============================================
// US States
// ============================================
export const stateOptions: LookupOption[] = [
  { code: 'AL', description: 'Alabama' },
  { code: 'AK', description: 'Alaska' },
  { code: 'AZ', description: 'Arizona' },
  { code: 'AR', description: 'Arkansas' },
  { code: 'CA', description: 'California' },
  { code: 'CO', description: 'Colorado' },
  { code: 'CT', description: 'Connecticut' },
  { code: 'DE', description: 'Delaware' },
  { code: 'DC', description: 'District of Columbia' },
  { code: 'FL', description: 'Florida' },
  { code: 'GA', description: 'Georgia' },
  { code: 'HI', description: 'Hawaii' },
  { code: 'ID', description: 'Idaho' },
  { code: 'IL', description: 'Illinois' },
  { code: 'IN', description: 'Indiana' },
  { code: 'IA', description: 'Iowa' },
  { code: 'KS', description: 'Kansas' },
  { code: 'KY', description: 'Kentucky' },
  { code: 'LA', description: 'Louisiana' },
  { code: 'ME', description: 'Maine' },
  { code: 'MD', description: 'Maryland' },
  { code: 'MA', description: 'Massachusetts' },
  { code: 'MI', description: 'Michigan' },
  { code: 'MN', description: 'Minnesota' },
  { code: 'MS', description: 'Mississippi' },
  { code: 'MO', description: 'Missouri' },
  { code: 'MT', description: 'Montana' },
  { code: 'NE', description: 'Nebraska' },
  { code: 'NV', description: 'Nevada' },
  { code: 'NH', description: 'New Hampshire' },
  { code: 'NJ', description: 'New Jersey' },
  { code: 'NM', description: 'New Mexico' },
  { code: 'NY', description: 'New York' },
  { code: 'NC', description: 'North Carolina' },
  { code: 'ND', description: 'North Dakota' },
  { code: 'OH', description: 'Ohio' },
  { code: 'OK', description: 'Oklahoma' },
  { code: 'OR', description: 'Oregon' },
  { code: 'PA', description: 'Pennsylvania' },
  { code: 'RI', description: 'Rhode Island' },
  { code: 'SC', description: 'South Carolina' },
  { code: 'SD', description: 'South Dakota' },
  { code: 'TN', description: 'Tennessee' },
  { code: 'TX', description: 'Texas' },
  { code: 'UT', description: 'Utah' },
  { code: 'VT', description: 'Vermont' },
  { code: 'VA', description: 'Virginia' },
  { code: 'WA', description: 'Washington' },
  { code: 'WV', description: 'West Virginia' },
  { code: 'WI', description: 'Wisconsin' },
  { code: 'WY', description: 'Wyoming' },
];

// ============================================
// Service Modality (PR1-6.1) - Rule #55
// ============================================
export const serviceModalityOptions: LookupOption[] = [
  { code: '01A', description: 'Individual' },
  { code: '02A', description: 'Group' },
  { code: '03A', description: 'Family' },
  { code: '04A', description: 'Collateral' },
  { code: '05A', description: 'Crisis' },
  { code: '06A', description: 'Medication' },
  { code: '07A', description: 'Peer Support' },
  { code: '08A', description: 'Residential' },
  { code: '09A', description: 'Inpatient' },
  { code: '10A', description: 'Other' },
  { code: '96A', description: 'Not Applicable' },
  { code: '97A', description: 'Unknown' },
  { code: '98A', description: 'Not Collected' },
];

// ============================================
// Procedure Modifiers (PR1-16) - Rule #54
// ============================================
export const modifierOptions: LookupOption[] = [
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
];

// ============================================
// Assessment Action Codes - Rule #56, #58
// ============================================
export const assessmentActionOptions: LookupOption[] = [
  { code: 'A', description: 'Add - New assessment' },
  { code: 'C', description: 'Change - Update existing' },
  { code: 'D', description: 'Delete - Remove assessment' },
];

// ============================================
// ZBB Segment - Preadmission Screening (V2.1)
// ============================================

// Screening Status (ZBB-1)
export const screeningStatusOptions: LookupOption[] = [
  { code: 'P', description: 'Pending' },
  { code: 'C', description: 'Complete' },
];

// Screening Disposition (ZBB-16)
export const dispositionOptions: LookupOption[] = [
  { code: 'D', description: 'Discharged' },
  { code: 'A', description: 'Admitted' },
  { code: 'R', description: 'Referred' },
];

// ============================================
// Virginia Agency Codes
// ============================================
export const agencyOptions: LookupOption[] = [
  { code: '01A', description: 'Alexandria CSB' },
  { code: '03A', description: 'Alleghany Highlands CSB' },
  { code: '05A', description: 'Arlington CSB' },
  { code: '07A', description: 'Blue Ridge CSB' },
  { code: '09A', description: 'Chesapeake CSB' },
  { code: '11A', description: 'Chesterfield CSB' },
  { code: '13A', description: 'Colonial CSB' },
  { code: '15A', description: 'Crossroads CSB' },
  { code: '17A', description: 'Cumberland Mountain CSB' },
  { code: '19A', description: 'Danville-Pittsylvania CSB' },
  { code: '21A', description: 'Dickenson County CSB' },
  { code: '23A', description: 'Fairfax-Falls Church CSB' },
  { code: '25A', description: 'Eastern Shore CSB' },
  { code: '27A', description: 'District 19 CSB' },
  { code: '29A', description: 'Goochland-Powhatan CSB' },
  { code: '31A', description: 'Hampton-Newport News CSB' },
  { code: '33A', description: 'Hanover CSB' },
  { code: '35A', description: 'Harrisonburg-Rockingham CSB' },
  { code: '37A', description: 'Henrico CSB' },
  { code: '39A', description: 'Highland CSB' },
  { code: '41A', description: 'Horizon CSB' },
  { code: '43A', description: 'Loudoun County CSB' },
  { code: '45A', description: 'Lynchburg CSB' },
  { code: '47A', description: 'Middle Peninsula-Northern Neck CSB' },
  { code: '49A', description: 'Mount Rogers CSB' },
  { code: '51A', description: 'New River Valley CSB' },
  { code: '53A', description: 'Norfolk CSB' },
  { code: '55A', description: 'Northwestern CSB' },
  { code: '57A', description: 'Piedmont CSB' },
  { code: '59A', description: 'Planning District 1 CSB' },
  { code: '61A', description: 'Portsmouth CSB' },
  { code: '63A', description: 'Prince William CSB' },
  { code: '65A', description: 'Rappahannock Area CSB' },
  { code: '67A', description: 'Rappahannock-Rapidan CSB' },
  { code: '69A', description: 'Region Ten CSB' },
  { code: '71A', description: 'Richmond CSB' },
  { code: '73A', description: 'Rockbridge Area CSB' },
  { code: '75A', description: 'Southside CSB' },
  { code: '77A', description: 'Valley CSB' },
];

// ============================================
// All Lookups Map
// ============================================
export const allLookups = {
  gender: genderOptions,
  race: raceOptions,
  hispanic: hispanicOptions,
  military_status: militaryStatusOptions,
  patient_class: patientClassOptions,
  referral_source: referralSourceOptions,
  discharge_status: dischargeStatusOptions,
  type_of_residence: typeOfResidenceOptions,
  school_attendance: schoolAttendanceOptions,
  education: educationOptions,
  employment: employmentOptions,
  prior_episodes: priorEpisodesOptions,
  drug_type: drugTypeOptions,
  method_of_use: methodOfUseOptions,
  frequency_of_use: frequencyOfUseOptions,
  age_first_use: ageFirstUseOptions,
  yes_no: yesNoOptions,
  gender_identity: genderIdentityOptions,
  smi_sed: smiSedOptions,
  social_connectedness: socialConnectednessOptions,
  client_transaction_type: clientTransactionTypeOptions,
  discharge_client_transaction_type: dischargeClientTransactionTypeOptions,
  insurance_type: insuranceTypeOptions,
  diagnosis_type: diagnosisTypeOptions,
  message_type: messageTypeOptions,
  transaction_type: transactionTypeOptions,
  state: stateOptions,
  agency: agencyOptions,
  service_modality: serviceModalityOptions,
  modifier: modifierOptions,
  assessment_action: assessmentActionOptions,
  // ZBB Segment (V2.1)
  screening_status: screeningStatusOptions,
  disposition: dispositionOptions,
};

// Helper function to get description by code
export function getDescription(lookupType: keyof typeof allLookups, code: string): string {
  const options = allLookups[lookupType];
  const option = options.find(o => o.code === code);
  return option?.description || code;
}

// Helper function to get options for a lookup type
export function getLookupOptions(lookupType: keyof typeof allLookups): LookupOption[] {
  return allLookups[lookupType] || [];
}
