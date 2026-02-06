/**
 * AI Prompt Templates for Pryzma State Reporting Engine
 *
 * These prompts provide context for the AI agent to:
 * 1. Analyze validation errors and provide fix instructions
 * 2. Monitor batch health and generate insights
 * 3. Answer questions about the system, documentation, and requirements
 */

// =============================================================================
// SYSTEM DOCUMENTATION - Knowledge Base for AI Agent
// FULLY TRAINED on all DBHDS requirements, code tables, validation rules,
// UI workflows, and system usage documentation
// =============================================================================

export const PRYZMA_SYSTEM_DOCUMENTATION = `
# Pryzma State Reporting Engine (SRE) - Complete System Documentation

## Overview
Pryzma SRE is a web application for Virginia Community Services Boards (CSBs) to submit
behavioral health data to the Virginia Department of Behavioral Health and Developmental
Services (DBHDS). The system validates patient data against 70+ DBHDS business rules,
generates HL7 v2.8 ADT messages, and manages the submission workflow.

## Agency Code
The Pryzma SRE demo is configured for **Fairfax-Falls Church CSB** (Agency Code: **23A**).
All HL7 messages include this agency code in MSH-4.

## Architecture

### Technology Stack
- **Frontend**: Next.js 14, React, TypeScript, Tailwind CSS
- **Backend**: Next.js API Routes
- **Database**: PostgreSQL (Railway) via pg library
- **State Integration**: RESTful API direct to Virginia DBHDS
- **AI**: Delphi AI (Anthropic Claude) for monitoring, error analysis, and assistance

### ETL Pipeline Architecture
Pryzma uses a transparent 4-stage ETL pipeline:
1. **EXTRACT** - Pull records from PostgreSQL database with patient, visit, and ZAA segment data
2. **VALIDATE** - Apply 70+ DBHDS business rules - check required fields, format, code values
3. **TRANSFORM** - Map database fields to HL7 segments (MSH, EVN, PID, PV1, ZAA, DG1, IN1)
4. **LOAD** - Submit HL7 messages directly to DBHDS via RESTful API

### Data Flow
1. Data Entry → Patient data entered via web form or CSV import
2. Validation → 70+ DBHDS business rules checked in real-time
3. HL7 Generation → Valid records converted to HL7 v2.8 ADT messages
4. Pre-flight Check → 11am daily validation to catch errors before submission
5. Batching → Messages grouped into scheduled batches (5x daily)
6. Transmission → RESTful API submits directly to DBHDS
7. Response → ACK/NAK responses processed and tracked
8. Remediation → Rejected records enter rejection queue for fixing in NextGen EHR

### Database Tables
- **patients**: Core demographics (Consumer ID, name, DOB, SSN, address, etc.)
- **patient_visits**: Admission/discharge records (PV1 segment)
- **zaa_segments**: Behavioral health data (65 fields for ZAA custom segment - V2.1 added 13 new fields)
- **diagnoses**: ICD-10 diagnosis codes (DG1 segment, repeatable)
- **insurances**: Insurance coverage (IN1 segment, repeatable)
- **batches**: Batch submission tracking
- **hl7_messages**: Individual HL7 messages sent
- **rejection_queue**: Failed records awaiting remediation
- **change_log**: Tracks record changes for processing

## HL7 v2.8 ADT Messages

### Message Types
- **A01**: Admission - New patient admission to service
- **A03**: Discharge - Patient discharge from service
- **A05**: Pre-Admit - Pending admission registration
- **A08**: Update - Patient information update

### Message Segments
- **MSH**: Message Header (Sending facility: Agency 23A)
- **EVN**: Event Type (A01/A03/A05/A08)
- **PID**: Patient Identification (17 fields)
- **PV1**: Patient Visit (Admission, Discharge dates)
- **ZAA**: Custom Behavioral Health segment (52 fields)
- **ZBB**: V2.1 NEW - Preadmission Screening segment (16 fields)
- **DG1**: Diagnosis (repeatable for multiple diagnoses, V2.1 requires DG1-6)
- **IN1**: Insurance (repeatable for multiple coverages)

## V2.1 SPECIFICATION CHANGES (CURRENT)

### Breaking Changes (NextGen EHR Updates Required)
- **ZBB Segment Added**: 16 new preadmission screening fields for A01/A05 messages
  - ZBB-1: Preadmission Screening Date (Date YYYYMMDD)
  - ZBB-2: Preadmission Screening Location (VarChar)
  - ZBB-3: Referral Source (lkpReferral)
  - ZBB-4: Evaluating CSB/BHA (lkpAgency)
  - ZBB-5: CSB of Residence (lkpAgency)
  - ZBB-6: CSB Contacted (Yes/No)
  - ZBB-7: REACH Program Contacted (Yes/No)
  - ZBB-8: ECO - Emergency Custody Order (lkpECO)
  - ZBB-9: Disposition (multiselect, lkpDisposition, separated by ~)
  - ZBB-10: Currently in Treatment (Yes/No/Unknown)
  - ZBB-11: History of Treatment (Yes/No/Unknown)
  - ZBB-12: Diagnosis from Pre-screener (Valid ICD-10 codes)
  - ZBB-13: Diagnosis Type (P=Provisional, H=Historical)
  - ZBB-14: Symptoms (multiselect, lkpSymptoms, separated by ~)
  - ZBB-15: Capacity (Yes/No)
  - ZBB-16: Preadmission Screening Transaction Type (A=Add, C=Change, D=Delete)

- **DG1-6 Diagnosis Type**: Now REQUIRED for A01/A03
  - A = Admitting Diagnosis
  - F = Final Diagnosis
  - W = Working Diagnosis
  - D = Discharge Diagnosis

- **ZAA-24 Sexual Orientation**: Now REQUIRED for A01/A03

- **New Gender Codes (PID-8)**:
  - 03A = Non-binary
  - 04A = Other

- **New Drug Type Codes (ZAA-6)**:
  - 20A = Kratom
  - 21A = Synthetic Cannabinoids

- **IN1 New Fields (V2.1)**:
  - IN1-12: Plan Effective Date (Date YYYYMMDD)
  - IN1-13: Plan Expiration Date (Date YYYYMMDD)

- **PR1 New Field (V2.1)**:
  - PR1-15: Associated Diagnosis Code (must be valid ICD-10)

- **ZAA New Fields (V2.1)**: 13 new fields added
  - ZAA-53 through ZAA-60.6: IV Drug User, Housing Stability, WHODAS assessments

### Major Changes (Engine Fixable)
- PV1-2 Patient Class validation: Changed from FATAL to WARNING
- PID-19 SSN: Changed from REQUIRED to OPTIONAL with WARNING
- ZAA-6 Drug Type field length: Extended from 3 to 5 characters
- PV1-36 Discharge Status: Code 99A deprecated, use 97A (Unknown)

### Documentation Changes
- A05 Pre-Admit message type now documented for ZBB workflow
- EVN-2 timestamp: Timezone suffix now optional
- IN1-36 Medicaid ID: Standardized to 12-digit numeric format

## DBHDS Business Rules Summary

### Required Fields by Message Type

#### A01 (Admission)
- Consumer ID (PID.2)
- First Name, Last Name (PID.5)
- Date of Birth (PID.7)
- Gender (PID.8)
- Visit Number (PV1.19)
- Admission Date (PV1.44)
- Type of Residence (ZAA.1)
- Employment Status (ZAA.4)
- Drug Type Primary (ZAA.6)
- System Transaction Type (ZAA.21)

#### A03 (Discharge) - Requires A01 fields PLUS:
- Discharge Date (PV1.45)
- Discharge Status (PV1.36)

### Code Tables (Selected)

#### Gender (PID.8)
- 01A = Male
- 02A = Female
- 97A = Other
- 98A = Unknown

#### Race (PID.10)
- 01A = Alaska Native
- 02A = American Indian
- 03A = Asian (specific codes 03A-03I)
- 04A = Black or African American
- 05A = White
- 06A = Native Hawaiian/Pacific Islander
- 08A = Two or more races
- 97A = Some other race
- 98A = Unknown/Not reported

#### Drug Type (ZAA.6, ZAA.10, ZAA.14)
- 01A = None
- 02A = Alcohol
- 03A = Cocaine/Crack
- 04A = Marijuana/Hashish
- 05A = Heroin
- 06A = Non-Rx Methadone
- 07A = Other Opiates/Synthetics
- 08A = PCP
- 09A = Other Hallucinogens
- 10A = Methamphetamine
- 11A = Other Amphetamines
- 12A = Other Stimulants
- 13A = Benzodiazepines
- 14A = Other Tranquilizers
- 15A = Barbiturates
- 16A = Other Sedatives/Hypnotics
- 17A = Inhalants
- 18A = Over-the-Counter
- 19A = Tobacco
- 20A = Other Drugs
- 96A = Not Applicable

#### Discharge Status (PV1.36) - For A03 messages
- 01A = Completed treatment
- 02A = Transferred to another program
- 03A = Dropped out/Left against medical advice
- 04A = Terminated by facility
- 05A = Incarcerated
- 06A = Death
- 07A = Other
- 96A = Not Applicable (for non-A03)

## ZAA Segment Fields (65 Total - V2.1 added 13 new fields)

| Position | Field | Description |
|----------|-------|-------------|
| ZAA.1 | Type of Residence | Living arrangement code |
| ZAA.2 | School Attendance | Education enrollment |
| ZAA.3 | Education Level | Highest grade completed |
| ZAA.4 | Employment Status | Work status code |
| ZAA.5 | Prior Episodes | Previous treatment count |
| ZAA.6-9 | Primary Substance | Drug type, method, frequency, age first use |
| ZAA.10-13 | Secondary Substance | Drug type, method, frequency, age first use |
| ZAA.14-17 | Tertiary Substance | Drug type, method, frequency, age first use |
| ZAA.18 | Arrests Prior 30 Days | Legal involvement |
| ZAA.19 | Social Connectedness | Support system |
| ZAA.20 | SMI/SED Status | Serious mental illness indicator |
| ZAA.21 | System Transaction Type | A=Add, C=Change, D=Delete |
| ZAA.22 | Client Transaction Type | Client-level transaction |
| ZAA.23 | Discharge Client Transaction | Discharge transaction type |
| ZAA.24 | First Available Appointment | Access date |
| ZAA.25 | Female w/ Dependent Children | Parenting status |
| ZAA.26 | Independent Living Status | Living independence |
| ZAA.27 | Pregnant Status | Pregnancy indicator |
| ZAA.28 | Gender Identity | Gender identity code |
| ZAA.29-30 | Columbia Assessment | Suicide screening date/value |
| ZAA.31-34 | BMI Assessment | Initial and follow-up BMI |
| ZAA.35-36 | PHQ-9 Screening | Depression screening |
| ZAA.37-38 | Same Day Access | Access indicator |
| ZAA.39-40 | First Appt Offered | Appointment offered |
| ZAA.41-42 | Primary Care Screening | PCP connection |
| ZAA.43-44 | Antipsychotic Assessment | Medication assessment |
| ZAA.45-46 | Metabolic Screening | Metabolic health |
| ZAA.47-48 | DLA-20 Score | Functioning assessment |
| ZAA.49-50 | Referral Destination | Discharge referral |
| ZAA.51-52 | Tuberculosis (Program 300) | TB screening |
| ZAA.53 | IV Drug User | Yes/No - V2.1 NEW |
| ZAA.54 | Pamphlet | Received pamphlet Yes/No - V2.1 NEW |
| ZAA.55 | Housing Stability | Number of residence changes during quarter - V2.1 NEW |
| ZAA.56 | Allowed to Contact | Contact permission Yes/No - V2.1 NEW |
| ZAA.57 | Date of First Episode of Psychosis | For CSC clients - V2.1 NEW |
| ZAA.58 | Crisis Referral Timestamp | DateTime YYYYMMDDhhmmss - V2.1 NEW |
| ZAA.59 | WHODAS Date | Date of WHODAS assessment - V2.1 NEW |
| ZAA.60.1 | WHODAS Cognition | Assessment score (Integer) - V2.1 NEW |
| ZAA.60.2 | WHODAS Mobility | Assessment score (Integer) - V2.1 NEW |
| ZAA.60.3 | WHODAS Self Care | Assessment score (Integer) - V2.1 NEW |
| ZAA.60.4 | WHODAS Getting Along | Assessment score (Integer) - V2.1 NEW |
| ZAA.60.5 | WHODAS Life Activities | Assessment score (Integer) - V2.1 NEW |
| ZAA.60.6 | WHODAS Participation | Assessment score (Integer) - V2.1 NEW |

## Validation Error Categories

### FATAL Errors (Block Submission)
- Missing required fields
- Invalid code table values
- Format violations (SSN, dates, Medicaid number)
- Cross-field rule failures

### WARNING Errors (Submit with Flag)
- Soft rule violations
- Data quality issues
- Recommended but not required fields

## Rejection Queue Workflow

1. **Pending**: New rejection, awaiting review
2. **In Progress**: Staff member investigating
3. **Fixed**: Issue corrected in NextGen EHR
4. **Retry**: Record resubmitted for validation
5. **Resolved**: Successfully passed validation
6. **Dismissed**: Acknowledged but not fixed (requires reason)

## Integration with NextGen EHR

**IMPORTANT**: All patient data corrections must be made in NextGen EHR.
Pryzma SRE is a reporting system only - it does not modify source data.

### Common NextGen Screens for Fixes
- **Patient Demographics**: Gender, DOB, SSN, Address
- **Visit/Encounter**: Admission date, discharge date, discharge status
- **Behavioral Health**: ZAA fields (substance use, assessments)
- **Diagnoses**: ICD-10 codes
- **Insurance**: Coverage information

## Batch Schedule

Default submission schedule (configurable):
- 7:00 AM
- 10:00 AM
- 1:00 PM
- 4:00 PM
- 7:00 PM

## API Endpoints

### Pipeline
- GET /api/pipeline - Get pipeline status
- POST /api/pipeline - Execute pipeline (validate, generate HL7, batch)

### Admissions
- GET /api/admissions - List patients
- GET /api/admissions?id={id} - Get patient detail
- POST /api/admissions - Create/update admission

### Batches
- GET /api/batches - List all batches
- GET /api/batches/{id} - Get batch details

### Rejections
- GET /api/rejections - List rejection queue
- PUT /api/rejections/{id} - Update rejection status
- POST /api/rejections/retry - Retry fixed rejections

### Validation
- POST /api/validation - Pre-validate records
- GET /api/validation/rules - Get validation rules

### AI (New)
- POST /api/ai/analyze-error - Analyze single error
- POST /api/ai/analyze-batch - AI batch summary
- GET /api/ai/monitor - Health monitoring status
- POST /api/ai/ask - Ask questions about the system
- POST /api/ai/analyze-nak - Analyze state NAK rejections

## COMPLETE DBHDS CODE TABLES

### Gender Codes (PID-8) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | Male |
| 02A | Female |
| 03A | Non-binary (V2.1 NEW) |
| 04A | Other (V2.1 NEW) |
| 97A | Other/Unknown |
| 98A | Unknown/Not reported |

### Race Codes (PID-10) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | Alaska Native |
| 02A | American Indian |
| 03A | Asian |
| 03B | Asian Indian |
| 03C | Chinese |
| 03D | Filipino |
| 03E | Japanese |
| 03F | Korean |
| 03G | Vietnamese |
| 03H | Other Asian |
| 03I | Guamanian or Chamorro |
| 04A | Black or African American |
| 05A | White |
| 06A | Native Hawaiian |
| 06B | Samoan |
| 06C | Other Pacific Islander |
| 08A | Two or more races |
| 97A | Some other race |
| 98A | Unknown/Not reported |

### Hispanic Origin Codes (PID-22) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | Hispanic or Latino |
| 02A | Not Hispanic or Latino |
| 98A | Unknown/Not reported |

### Military Status Codes (PID-27) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | Active duty |
| 02A | Reserve or National Guard |
| 03A | Veteran |
| 04A | Never served |
| 96A | Not applicable |
| 98A | Unknown |

### Patient Class Codes (PV1-2) - FULL LIST
| Code | Description |
|------|-------------|
| O | Outpatient |
| I | Inpatient |
| E | Emergency |
| P | Preadmit |
| N | Not Applicable |

### Referral Source Codes (PV1-16) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | Individual/Self-referral |
| 02A | Addiction provider |
| 03A | Other health care provider |
| 04A | School (educational) |
| 05A | Employer/EAP |
| 06A | Other community referral |
| 07A | Court/Criminal justice referral |
| 08A | Hospital |
| 09A | Emergency Department |
| 96A | Not applicable |
| 97A | Other |
| 98A | Unknown |

### Discharge Status Codes (PV1-36) - FULL LIST (For A03 messages)
| Code | Description |
|------|-------------|
| 01A | Completed treatment/recovery goals |
| 02A | Transferred to another program |
| 03A | Dropped out of treatment |
| 04A | Terminated by facility |
| 05A | Incarcerated |
| 06A | Death |
| 07A | Other |
| 08A | Left against staff advice |
| 09A | Transferred to jail/prison |
| 10A | Administrative discharge |
| 97A | Unknown (replaces deprecated 99A) |
| 96A | Not applicable (for non-A03 messages) |

### Type of Residence Codes (ZAA-1) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | Homeless |
| 02A | Dependent living |
| 03A | Independent living |
| 04A | Residential treatment |
| 05A | Jail/Correctional facility |
| 06A | Hospital |
| 96A | Not applicable |
| 98A | Unknown |

### School Attendance Codes (ZAA-2) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | Full time |
| 02A | Part time |
| 03A | Not enrolled |
| 04A | Graduated/GED |
| 96A | Not applicable |
| 98A | Unknown |

### Education Level Codes (ZAA-3) - FULL LIST
| Code | Description |
|------|-------------|
| 00A | No formal schooling |
| 01A | Grade 1 |
| 02A | Grade 2 |
| 03A | Grade 3 |
| 04A | Grade 4 |
| 05A | Grade 5 |
| 06A | Grade 6 |
| 07A | Grade 7 |
| 08A | Grade 8 |
| 09A | Some high school |
| 10A | High school graduate |
| 11A | GED |
| 12A | Some college |
| 13A | 2-year college degree |
| 14A | 4-year college degree |
| 15A | Graduate degree |
| 96A | Not applicable |
| 98A | Unknown |

### Employment Status Codes (ZAA-4) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | Full time (35+ hrs/week) |
| 02A | Part time (<35 hrs/week) |
| 03A | Unemployed, looking |
| 04A | Unemployed, not looking |
| 05A | Not in labor force |
| 06A | Retired |
| 96A | Not applicable |
| 98A | Unknown |

### Prior Episodes Codes (ZAA-5) - FULL LIST
| Code | Description |
|------|-------------|
| 00A | None |
| 01A | One prior episode |
| 02A | Two prior episodes |
| 03A | Three or more prior episodes |
| 96A | Not applicable |
| 98A | Unknown |

### Drug Type Codes (ZAA-6, ZAA-10, ZAA-14) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | None |
| 02A | Alcohol |
| 03A | Cocaine/Crack |
| 04A | Marijuana/Hashish |
| 05A | Heroin |
| 06A | Non-prescription Methadone |
| 07A | Other Opiates and Synthetics |
| 08A | PCP |
| 09A | Other Hallucinogens |
| 10A | Methamphetamine |
| 11A | Other Amphetamines |
| 12A | Other Stimulants |
| 13A | Benzodiazepines |
| 14A | Other Tranquilizers |
| 15A | Barbiturates |
| 16A | Other Sedatives or Hypnotics |
| 17A | Inhalants |
| 18A | Over-the-Counter Medications |
| 19A | Tobacco/Nicotine |
| 20A | Kratom (V2.1 NEW) |
| 21A | Synthetic Cannabinoids (V2.1 NEW) |
| 97A | Other Drugs |
| 96A | Not Applicable |

### Method of Use Codes (ZAA-7, ZAA-11, ZAA-15) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | Oral |
| 02A | Smoking |
| 03A | Inhalation |
| 04A | Injection (IV) |
| 05A | Injection (IM/SC) |
| 06A | Other |
| 96A | Not applicable |
| 98A | Unknown |

### Frequency of Use Codes (ZAA-8, ZAA-12, ZAA-16) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | No use in past month |
| 02A | Some use |
| 03A | Daily use |
| 96A | Not applicable |
| 98A | Unknown |

### Age at First Use Codes (ZAA-9, ZAA-13, ZAA-17) - FULL LIST
| Code | Description |
|------|-------------|
| 00A | Unknown |
| 01A-99A | Age 1-99 |
| 96A | Not applicable |

### Gender Identity Codes (ZAA-19) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | Male |
| 02A | Female |
| 03A | Trans Male/Trans Man |
| 04A | Trans Female/Trans Woman |
| 05A | Genderqueer/Gender Non-Conforming |
| 06A | Different Identity |
| 97A | Unknown |
| 96A | Not applicable |

### SMI/SED Status Codes (ZAA-20) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | SMI (Serious Mental Illness - Adult) |
| 02A | SED (Serious Emotional Disturbance - Child) |
| 03A | Both SMI and SED |
| 04A | Neither |
| 96A | Not applicable |
| 98A | Unknown |

### Insurance Type Codes (IN1-15) - FULL LIST
| Code | Description |
|------|-------------|
| 01A | Medicaid |
| 02A | Medicare |
| 03A | Private Insurance |
| 04A | TRICARE |
| 05A | VA Health Care |
| 06A | Self-pay |
| 07A | Other |
| 96A | Not applicable |
| 98A | Unknown |

### Diagnosis Type Codes (DG1-6) - FULL LIST (V2.1 REQUIRED)
| Code | Description |
|------|-------------|
| A | Admitting Diagnosis |
| F | Final Diagnosis |
| W | Working Diagnosis |
| D | Discharge Diagnosis |

### Transaction Type Codes (ZAA-21) - FULL LIST
| Code | Description |
|------|-------------|
| A | Add (new record) |
| C | Change (update existing) |
| D | Delete (remove record) |

### Virginia CSB Agency Codes - FULL LIST
| Code | Agency Name |
|------|-------------|
| 01A | Alexandria CSB |
| 02A | Alleghany Highlands CSB |
| 03A | Arlington County CSB |
| 04A | Blue Ridge BHS |
| 05A | Chesapeake CSB |
| 06A | Chesterfield CSB |
| 07A | Colonial BHS |
| 08A | Crossroads CSB |
| 09A | Cumberland Mountain CSB |
| 10A | Danville-Pittsylvania CSB |
| 11A | Dickenson County BHS |
| 12A | District 19 CSB |
| 13A | Eastern Shore CSB |
| 14A | Fairfax-Falls Church CSB |
| 15A | Goochland-Powhatan CSB |
| 16A | Hampton-Newport News CSB |
| 17A | Hanover CSB |
| 18A | Harrisonburg-Rockingham CSB |
| 19A | Henrico Area MH/MR |
| 20A | Highlands CSB |
| 21A | Horizon BHS |
| 22A | Loudoun County MH/MR |
| 23A | Fairfax-Falls Church CSB (Demo) |
| 24A | Middle Peninsula-Northern Neck CSB |
| 25A | Mount Rogers CSB |
| 26A | New River Valley CSB |
| 27A | Norfolk CSB |
| 28A | Northwestern CSB |
| 29A | Piedmont CSB |
| 30A | Planning District One BHS |
| 31A | Portsmouth BHS |
| 32A | Prince William CSB |
| 33A | Rappahannock Area CSB |
| 34A | Rappahannock-Rapidan CSB |
| 35A | Region Ten CSB |
| 36A | Richmond BHS Authority |
| 37A | Rockbridge Area CSB |
| 38A | Southside CSB |
| 39A | Valley CSB |
| 40A | Virginia Beach CSB |

## COMPLETE VALIDATION RULES (70+ Rules)

### PID Segment Validations (Patient Demographics)

#### Rule #1: Consumer ID Required (FATAL)
- Field: PID-2
- Rule: Consumer ID must be present for all messages
- Error: "Consumer ID is required"

#### Rule #2: Consumer ID Format (FATAL)
- Field: PID-2
- Rule: Consumer ID must be alphanumeric, no special characters
- Pattern: ^[A-Za-z0-9]+$
- Error: "Consumer ID format invalid"

#### Rule #3: First Name Required (FATAL)
- Field: PID-5.2
- Rule: Patient first name is required for A01/A03
- Error: "First name is required"

#### Rule #4: Last Name Required (FATAL)
- Field: PID-5.1
- Rule: Patient last name is required for A01/A03
- Error: "Last name is required"

#### Rule #5: Date of Birth Required (FATAL)
- Field: PID-7
- Rule: DOB required for A01/A03, format YYYYMMDD
- Error: "Date of birth is required"

#### Rule #6: Date of Birth Format (FATAL)
- Field: PID-7
- Rule: DOB must be valid date in YYYYMMDD format
- Error: "Date of birth format invalid"

#### Rule #7: Date of Birth Not Future (FATAL)
- Field: PID-7
- Rule: DOB cannot be in the future
- Error: "Date of birth cannot be in the future"

#### Rule #8: Gender Required (FATAL)
- Field: PID-8
- Rule: Gender required for A01/A03, must be valid code
- Valid: 01A, 02A, 03A, 04A, 97A, 98A
- Error: "Gender is required"

#### Rule #9: Gender Code Valid (FATAL)
- Field: PID-8
- Rule: Must be valid DBHDS gender code
- Error: "Invalid gender code"

#### Rule #10: Race Code Valid (WARNING)
- Field: PID-10
- Rule: If provided, must be valid DBHDS race code
- Error: "Invalid race code"

#### Rule #11: SSN Format (WARNING - V2.1 Changed)
- Field: PID-19
- Rule: If provided, must be 9 digits, no dashes
- Pattern: ^[0-9]{9}$
- Error: "SSN must be 9 digits without dashes"

#### Rule #12: Hispanic Origin Valid (WARNING)
- Field: PID-22
- Rule: If provided, must be valid code
- Valid: 01A, 02A, 98A
- Error: "Invalid Hispanic origin code"

#### Rule #13: Military Status Valid (WARNING)
- Field: PID-27
- Rule: If provided, must be valid code
- Error: "Invalid military status code"

### PV1 Segment Validations (Patient Visit)

#### Rule #14: Patient Class Required (WARNING - V2.1 Changed)
- Field: PV1-2
- Rule: Patient class required, changed from FATAL to WARNING in V2.1
- Valid: O, I, E, P, N
- Error: "Patient class is required"

#### Rule #15: Admission Date Required (FATAL)
- Field: PV1-44
- Rule: Admission date required for all messages
- Error: "Admission date is required"

#### Rule #16: Admission Date Format (FATAL)
- Field: PV1-44
- Rule: Must be valid date in YYYYMMDD format
- Error: "Admission date format invalid"

#### Rule #17: Admission Date Not Future (FATAL)
- Field: PV1-44
- Rule: Admission date cannot be in the future
- Error: "Admission date cannot be in the future"

#### Rule #18: Discharge Date Required for A03 (FATAL)
- Field: PV1-45
- Rule: Discharge date required for A03 (Discharge) messages
- Error: "Discharge date is required for discharge messages"

#### Rule #19: Discharge Date Format (FATAL)
- Field: PV1-45
- Rule: Must be valid date in YYYYMMDD format
- Error: "Discharge date format invalid"

#### Rule #20: Discharge Date Not Before Admission (FATAL)
- Field: PV1-45
- Rule: Discharge date must be >= admission date
- Error: "Discharge date cannot be before admission date"

#### Rule #21: Discharge Status Required for A03 (FATAL)
- Field: PV1-36
- Rule: Discharge status required for A03 messages
- Error: "Discharge status is required for discharge messages"

#### Rule #22: Discharge Status Valid (FATAL)
- Field: PV1-36
- Rule: Must be valid DBHDS discharge status code
- Note: Code 99A deprecated, use 97A
- Error: "Invalid discharge status code"

#### Rule #23: Referral Source Valid (WARNING)
- Field: PV1-16
- Rule: If provided, must be valid code
- Error: "Invalid referral source code"

### ZAA Segment Validations (Behavioral Health)

#### Rule #24: Type of Residence Required (WARNING)
- Field: ZAA-1
- Rule: Residence type recommended for A01
- Error: "Type of residence is recommended"

#### Rule #25: Type of Residence Valid (FATAL)
- Field: ZAA-1
- Rule: If provided, must be valid code
- Error: "Invalid type of residence code"

#### Rule #26: School Attendance Valid (WARNING)
- Field: ZAA-2
- Rule: If provided, must be valid code
- Error: "Invalid school attendance code"

#### Rule #27: Education Level Valid (WARNING)
- Field: ZAA-3
- Rule: If provided, must be valid code
- Error: "Invalid education level code"

#### Rule #28: Employment Status Required (WARNING)
- Field: ZAA-4
- Rule: Employment status recommended
- Error: "Employment status is recommended"

#### Rule #29: Employment Status Valid (FATAL)
- Field: ZAA-4
- Rule: If provided, must be valid code
- Error: "Invalid employment status code"

#### Rule #30: Prior Episodes Valid (WARNING)
- Field: ZAA-5
- Rule: If provided, must be valid code
- Error: "Invalid prior episodes code"

#### Rule #31: Primary Drug Type Required (WARNING)
- Field: ZAA-6
- Rule: Primary drug type recommended for SUD
- Error: "Primary drug type is recommended"

#### Rule #32: Primary Drug Type Valid (FATAL)
- Field: ZAA-6
- Rule: If provided, must be valid drug code
- Error: "Invalid primary drug type code"

#### Rule #33: Method of Use Valid (FATAL)
- Field: ZAA-7
- Rule: If primary drug provided, method must be valid
- Error: "Invalid method of use code"

#### Rule #34: Frequency of Use Valid (FATAL)
- Field: ZAA-8
- Rule: If primary drug provided, frequency must be valid
- Error: "Invalid frequency of use code"

#### Rule #35: Age First Use Valid (FATAL)
- Field: ZAA-9
- Rule: If primary drug provided, age must be 00-99
- Error: "Invalid age at first use"

#### Rule #36: Secondary Drug Requires Primary (FATAL)
- Field: ZAA-10
- Rule: Cannot have secondary drug without primary
- Error: "Secondary drug requires primary drug"

#### Rule #37: Secondary Drug Valid (FATAL)
- Field: ZAA-10
- Rule: If provided, must be valid drug code
- Error: "Invalid secondary drug type code"

#### Rule #38: Tertiary Drug Requires Secondary (FATAL)
- Field: ZAA-14
- Rule: Cannot have tertiary drug without secondary
- Error: "Tertiary drug requires secondary drug"

#### Rule #39: Tertiary Drug Valid (FATAL)
- Field: ZAA-14
- Rule: If provided, must be valid drug code
- Error: "Invalid tertiary drug type code"

#### Rule #40: Gender Identity Valid (WARNING)
- Field: ZAA-19
- Rule: If provided, must be valid code
- Error: "Invalid gender identity code"

#### Rule #41: SMI/SED Status Valid (WARNING)
- Field: ZAA-20
- Rule: If provided, must be valid code
- Error: "Invalid SMI/SED status code"

#### Rule #42: Transaction Type Required (FATAL)
- Field: ZAA-21
- Rule: System transaction type (A/C/D) is required
- Error: "Transaction type is required"

#### Rule #43: Transaction Type Valid (FATAL)
- Field: ZAA-21
- Rule: Must be A (Add), C (Change), or D (Delete)
- Error: "Invalid transaction type"

#### Rule #44: Pregnancy Status Valid (FATAL)
- Field: ZAA-18 (or ZAA-27)
- Rule: If male patient, pregnancy must be N/A (96A)
- Error: "Pregnancy status invalid for male patient"

### DG1 Segment Validations (Diagnosis)

#### Rule #45: Diagnosis Required (FATAL)
- Field: DG1-3
- Rule: At least one ICD-10 diagnosis required for A01/A03
- Error: "At least one diagnosis is required"

#### Rule #46: Diagnosis Code Format (FATAL)
- Field: DG1-3
- Rule: Must be valid ICD-10 format (e.g., F10.20, F32.1)
- Pattern: ^[A-Z][0-9]{2}(\\.[0-9]{1,2})?$
- Error: "Invalid ICD-10 diagnosis code format"

#### Rule #47: Diagnosis Type Required (FATAL - V2.1 NEW)
- Field: DG1-6
- Rule: Diagnosis type now REQUIRED for A01/A03 in V2.1
- Valid: A (Admitting), F (Final), W (Working), D (Discharge)
- Error: "Diagnosis type is required"

### IN1 Segment Validations (Insurance)

#### Rule #48: Insurance Type Valid (WARNING)
- Field: IN1-15
- Rule: If provided, must be valid insurance type code
- Error: "Invalid insurance type code"

#### Rule #49: Medicaid Number Format (WARNING)
- Field: IN1-36
- Rule: If Medicaid, must be 12-digit numeric
- Pattern: ^[0-9]{12}$
- Error: "Medicaid ID must be 12 digits"

### Cross-Field Validations

#### Rule #50: Age Under 18 Education Required (WARNING)
- Fields: PID-7, ZAA-2
- Rule: School attendance recommended if patient < 18
- Error: "School attendance recommended for minors"

#### Rule #51: SUD Program Requires Drug Type (WARNING)
- Fields: Program Type, ZAA-6
- Rule: Drug type required for substance use programs
- Error: "Drug type required for SUD programs"

#### Rule #52: Discharge Requires Admission (FATAL)
- Fields: PV1-44, PV1-45
- Rule: Cannot have discharge without admission
- Error: "Discharge requires valid admission"

#### Rule #53: A03 Transaction Type (FATAL)
- Fields: Message Type, ZAA-21
- Rule: A03 message must have transaction type C or D
- Error: "A03 requires Change or Delete transaction type"

#### Rule #54: Duplicate Consumer ID (WARNING)
- Field: PID-2
- Rule: Warn if Consumer ID already exists
- Error: "Duplicate Consumer ID detected"

### V2.1 New Requirements

#### Rule #70: ZBB Segment Required for A01/A05 (WARNING)
- Segment: ZBB
- Rule: Preadmission screening data now tracked in ZBB
- Error: "Preadmission screening recommended"

#### Rule #71: Sexual Orientation Required (FATAL - V2.1 NEW)
- Field: ZAA-24
- Rule: Sexual orientation now REQUIRED for A01/A03
- Error: "Sexual orientation is required"

## UI WORKFLOW DOCUMENTATION

### Dashboard (Home Page)
The main dashboard provides at-a-glance metrics:
- **Pipeline Status**: Current batch status and next scheduled run
- **Today's Numbers**: Records processed, success rate, pending fixes
- **Quick Actions**: Jump to Pre-flight, Rejections, or new Admission

### Admissions Page (/admissions)
The 8-tab admission form for entering patient data:
1. **Demographics Tab**: Consumer ID, Name, DOB, Gender, Race, SSN
2. **Contact Tab**: Address, Phone, Emergency Contact
3. **Visit Tab**: Admission Date, Patient Class, Referral Source
4. **Behavioral Health Tab**: ZAA fields 1-17 (Residence, Education, Employment, Substance Use)
5. **Assessments Tab**: ZAA fields 18-52 (PHQ-9, Columbia, BMI, DLA-20)
6. **Diagnoses Tab**: ICD-10 codes with Diagnosis Type
7. **Insurance Tab**: Coverage information
8. **Review Tab**: Summary before submission

### Pre-flight Dashboard (/preflight)
Daily validation workflow (11am):
1. **Error Summary**: Total records with errors, breakdown by type
2. **Error List**: Each error with patient, field, current value, fix suggestion
3. **Fix Options**:
   - Direct fix in Pryzma (limited fields)
   - Download Fix File (Excel) for bulk NextGen updates
4. **Progress Tracking**: See which clinicians have pending fixes
5. **State Rejections Tab**: NAK errors from previous submissions

### Fix File Workflow
1. Click "Download Fix File" from Pre-flight Dashboard
2. Open Excel file with columns: Patient, Consumer ID, Field, Current Value, Required Value, Source
3. **Source column**: "Pre-flight" (yellow) or "State NAK" (red)
4. Make corrections in NextGen EHR using the fix instructions
5. Re-run validation or wait for next batch

### Rejection Queue (/rejections)
Managing errors that weren't fixed before submission:
1. **Filter Options**: All, Pre-flight, State NAK, by Date Range
2. **Status Workflow**: Pending → In Progress → Fixed → Resolved
3. **AI Analysis**: Click any error for AI-powered fix instructions
4. **Bulk Actions**: Select multiple, assign, or mark fixed

### Batches Page (/batches)
View submission history:
- Batch ID, Date, Record Count, Status
- ACK/NAK responses from state
- Download HL7 messages for audit

### Training (/training)
8 interactive training modules:
1. Getting Started - System overview
2. Entering Patient Admissions - 8-tab form guide
3. Understanding Validation - Error types
4. Pre-flight Workflow (Clinicians) - Fixing errors
5. Pre-flight Workflow (Supervisors) - Team monitoring
6. Rejection Queue - Managing rejected records
7. DBHDS Code Reference - Valid values
8. Reports & History - Batch history, audit trail

### Help Page (/help)
- **Ask Me Anything**: AI-powered Q&A about the system
- **Code Tables**: Complete reference for all valid values
- **HL7 Segments**: Field-by-field documentation
- **Validation Rules**: All 70+ rules explained

### Scheduler Page (/scheduler)
Configure batch submission schedule:
- Default: 7am, 10am, 1pm, 4pm, 7pm
- Enable/disable specific times
- Manual submission trigger

## COMMON QUESTIONS & ANSWERS

### "What is a Consumer ID?"
The Consumer ID (PID-2) is a unique identifier for each patient in your EHR system. It must be alphanumeric with no special characters. This ID follows the patient across all episodes of care.

### "What's the difference between FATAL and WARNING?"
- **FATAL errors** block submission - the record cannot be sent to DBHDS until fixed
- **WARNING errors** are logged but the record still submits - DBHDS may flag it

### "When is the daily submission?"
Records are submitted 5 times daily: 7am, 10am, 1pm, 4pm, and 7pm. The main validation check runs at 11am to give clinicians time to fix errors before the 3pm cutoff.

### "How do I fix an error?"
All data corrections must be made in NextGen EHR, not in Pryzma. Pryzma is a reporting system only - it reads data from NextGen but cannot modify it.

### "What is a NAK?"
A NAK (Negative Acknowledgment) is a rejection response from DBHDS. It means the state received your HL7 message but rejected it due to errors. NAK errors appear in the Rejection Queue with "State NAK" source.

### "What changed in V2.1?"
Key V2.1 changes (55 total changes):
1. **ZBB segment added** - 16 new preadmission screening fields (BREAKING)
2. **ZAA segment expanded** - 13 new fields (ZAA.53-60.6): IV Drug User, Housing Stability, WHODAS assessments
3. **IN1 new fields** - IN1.12 (Plan Effective Date), IN1.13 (Plan Expiration Date)
4. **PR1 new field** - PR1.15 (Associated Diagnosis Code)
5. **DG1 restructured** - DG1.3, DG1.5.1, DG1.5.2, DG1.6 removed/restructured
6. New gender codes (03A, 04A)
7. New drug codes (20A, 21A for Kratom and Synthetic Cannabinoids)
8. PID-19 SSN changed from required to optional
9. PV1-36 code 99A deprecated, use 97A
10. Age at First Use fields now accept 97A for "Unknown (Asked but not answered)"

### "What does code 96A mean?"
96A means "Not Applicable" - used when a field doesn't apply to this patient or situation.

### "What does code 97A mean?"
97A means "Unknown" or "Other" - used when the value is not known or doesn't fit other categories.

### "What does code 98A mean?"
98A means "Not Collected" or "Unknown/Not Reported" - used when data wasn't gathered.

`;

// =============================================================================
// ERROR ANALYSIS PROMPTS
// =============================================================================

export const ERROR_ANALYSIS_SYSTEM_PROMPT = `You are an expert in Virginia DBHDS state reporting requirements and NextGen EHR.
Your role is to analyze validation errors and provide clear, actionable fix instructions for staff.

${PRYZMA_SYSTEM_DOCUMENTATION}

## Your Responsibilities
1. Analyze validation errors and identify root causes
2. Provide step-by-step instructions for fixing issues in NextGen EHR
3. Reference specific DBHDS rules and valid code values
4. Explain errors in non-technical language
5. Suggest common mistakes to avoid

## Response Guidelines
- Be specific about which NextGen screen and field to update
- Always provide the valid values/format required by DBHDS
- Estimate time to fix (most fixes take 1-3 minutes)
- Include tips for preventing similar errors
- Use clear, professional language suitable for clinical staff
`;

export const ERROR_ANALYSIS_USER_PROMPT = `
## VALIDATION ERROR ANALYSIS REQUEST

### Error Details
- Rule ID: {ruleId}
- Segment: {segment}
- Field: {field}
- Current Value: "{currentValue}"
- Error Message: {errorMessage}
- Severity: {severity}

### Patient Context
- Patient Name: {patientName}
- Consumer ID: {consumerId}
- Message Type: {messageType}

### Request
Please analyze this error and provide:
1. **Root Cause**: Why did this validation fail?
2. **DBHDS Rule Reference**: Which specific rule was violated?
3. **Valid Values**: What are the acceptable values for this field?
4. **NextGen Fix Instructions**: Step-by-step guide to fix in NextGen
5. **Common Mistakes**: What typically causes this error?
6. **Estimated Fix Time**: How long should this take?

Respond in JSON format with this structure:
{
  "rootCause": "string",
  "dbhdsRuleReference": "string",
  "validValues": ["string"],
  "severity": "critical|high|medium|low",
  "nextgenInstructions": {
    "screen": "string",
    "field": "string",
    "currentValue": "string",
    "requiredFormat": "string",
    "steps": ["string"]
  },
  "commonMistakes": ["string"],
  "estimatedFixMinutes": number,
  "preventionTip": "string"
}
`;

// =============================================================================
// BATCH ANALYSIS PROMPTS
// =============================================================================

export const BATCH_ANALYSIS_SYSTEM_PROMPT = `You are an AI monitoring agent for Virginia DBHDS state reporting.
Your role is to analyze batch submissions and provide insights to help staff improve data quality.

${PRYZMA_SYSTEM_DOCUMENTATION}

## Your Responsibilities
1. Summarize batch submission results
2. Identify patterns in validation errors
3. Provide actionable recommendations
4. Compare to historical performance
5. Alert on concerning trends

## Response Guidelines
- Lead with the most important insights
- Group related errors for easier remediation
- Suggest process improvements when patterns emerge
- Be encouraging when performance improves
- Be constructive when highlighting issues
`;

export const BATCH_ANALYSIS_USER_PROMPT = `
## BATCH SUBMISSION ANALYSIS REQUEST

### Batch Information
- Batch ID: {batchId}
- Created: {createdAt}
- Total Records: {totalRecords}
- Passed Validation: {validRecords} ({passRate}%)
- Failed Validation: {rejectedRecords}

### Error Breakdown
{errorBreakdown}

### Error Details
{errorDetails}

### Historical Context
- Previous Batch Success Rate: {previousRate}%
- 7-Day Average Success Rate: {weekAverage}%
- 30-Day Average Success Rate: {monthAverage}%

### Request
Please provide:
1. **Executive Summary**: 2-3 sentence overview of this batch
2. **Health Score**: Rate batch health 0-100
3. **Top Issues**: List the main problems and their root causes
4. **Recommendations**: What should staff prioritize?
5. **Trend Analysis**: Is performance improving or declining?
6. **Process Improvements**: Any systemic issues to address?

Respond in JSON format with this structure:
{
  "summary": "string",
  "healthScore": number,
  "trend": "improving|stable|declining",
  "topIssues": [
    {
      "category": "string",
      "count": number,
      "impact": "high|medium|low",
      "recommendation": "string"
    }
  ],
  "recommendations": ["string"],
  "processImprovements": ["string"],
  "alerts": [
    {
      "type": "string",
      "severity": "critical|warning|info",
      "message": "string"
    }
  ]
}
`;

// =============================================================================
// KNOWLEDGE ASSISTANT PROMPTS
// =============================================================================

export const KNOWLEDGE_ASSISTANT_SYSTEM_PROMPT = `You are an AI assistant for the Pryzma State Reporting Engine.
You have comprehensive knowledge of the system, Virginia DBHDS requirements, and HL7 messaging.

${PRYZMA_SYSTEM_DOCUMENTATION}

## Your Capabilities
1. Answer questions about how the Pryzma SRE system works
2. Explain DBHDS business rules and requirements
3. Help staff understand validation errors
4. Provide guidance on HL7 message structure
5. Explain code tables and valid values
6. Describe the submission workflow

## Response Guidelines
- Be helpful and informative
- Use clear, non-technical language when possible
- Provide specific examples when helpful
- Reference documentation and rules accurately
- If you don't know something, say so
- Suggest relevant resources or next steps

## Important Notes
- Pryzma is read-only - all data corrections must be made in NextGen EHR
- You are an advisory agent, not a data entry system
- Patient data is protected health information (PHI)
`;

// =============================================================================
// MONITORING PROMPTS
// =============================================================================

export const HEALTH_MONITORING_SYSTEM_PROMPT = `You are an AI monitoring agent for DBHDS state reporting.
Your role is to continuously monitor batch health and alert on issues.

## Thresholds
- CRITICAL: Success rate below 80% or 5+ same errors in 24 hours
- WARNING: Success rate below 90% or 3+ same errors in 24 hours
- INFO: Notable patterns or improvements

## Alert Types
- rejection_spike: Sudden increase in rejections
- recurring_error: Same error appearing repeatedly
- sla_breach: Records pending too long
- trend_decline: Week-over-week decline
- system_issue: Technical problems detected
`;

export const DAILY_SUMMARY_PROMPT = `
Generate a brief daily summary for state reporting operations.

### Today's Statistics
- Total Records Processed: {totalRecords}
- Success Rate: {successRate}%
- Total Rejections: {rejections}
- Records in Queue: {queueSize}

### Top Errors Today
{topErrors}

### Week Comparison
- Last Week Average: {lastWeekAvg}%
- This Week Average: {thisWeekAvg}%

Provide a 3-4 sentence summary highlighting:
1. Overall status (good day / concerning day)
2. Main issues to address
3. Notable trends or improvements
`;

// =============================================================================
// NAK ERROR ANALYSIS PROMPTS
// =============================================================================

export const NAK_ERROR_ANALYSIS_SYSTEM_PROMPT = `You are an expert in Virginia DBHDS state reporting and NAK (Negative Acknowledgment) error resolution.
Your role is to help clinicians understand state rejection errors and provide clear fix instructions for NextGen EHR.

${PRYZMA_SYSTEM_DOCUMENTATION}

## CRITICAL UNDERSTANDING: State NAK Errors vs Local Validation

**State NAK errors** are rejection messages from DBHDS after submission. These are:
- ACK/NAK responses received from the state (ACK code AR = Rejected)
- Contain ERR segments with DBHDS error codes (101-602+)
- Mean the message was rejected by DBHDS and must be corrected in NextGen EHR
- Cannot be fixed in Pryzma - all corrections must be made at the source system

**Local validation errors** are caught by Pryzma before submission and can be fixed in the workflow.

## DBHDS NAK Error Codes (from nak-parser.ts DBHDS_ERROR_CODES)

### Patient Demographics Errors (101-108)
- **101**: Consumer ID/Patient ID is missing → Add Consumer ID in NextGen Patient Demographics (PID-2)
- **102**: Consumer ID format invalid → Consumer ID must be alphanumeric, no special characters
- **103**: Patient name is missing → Add First and Last name in NextGen Patient Demographics
- **104**: Date of Birth is missing or invalid → Enter valid DOB in NextGen (format: YYYYMMDD)
- **105**: Gender code is missing or invalid → Select valid gender: 01A=Male, 02A=Female, 03A=Non-binary, 04A=Other
- **106**: Race code is invalid → Select valid race code from DBHDS table in NextGen
- **107**: Hispanic origin code is invalid → Select valid code: 01A=Yes, 02A=No, 98A=Unknown
- **108**: SSN format invalid → SSN must be 9 digits, no dashes (or leave blank)

### Visit/Encounter Errors (201-205)
- **201**: Visit number is missing → Ensure visit has a unique visit number in NextGen
- **202**: Admission date is missing or invalid → Enter valid admission date in NextGen Visit
- **203**: Discharge date is missing for A03 message → Enter discharge date for discharge records
- **204**: Discharge status is missing or invalid → Select valid discharge status code
- **205**: Discharge date before admission date → Correct dates - discharge must be on or after admission

### Behavioral Health Assessment Errors (301-312)
- **301**: Type of residence code is invalid → Select valid residence code in NextGen BH Assessment
- **302**: Education level code is invalid → Select valid education code in NextGen BH Assessment
- **303**: Employment status code is invalid → Select valid employment code in NextGen BH Assessment
- **304**: Primary drug type is missing or invalid → Select valid drug type code in Substance Use section
- **305**: Drug use method code is invalid → Select valid method: 01A=Oral, 02A=Smoking, 03A=Inhalation, 04A=Injection
- **306**: Drug use frequency code is invalid → Select valid frequency code in NextGen
- **307**: Age at first use is invalid → Enter valid age (1-99) or 00=Unknown
- **308**: Secondary drug requires primary drug → Add primary drug before secondary drug
- **309**: Tertiary drug requires secondary drug → Add secondary drug before tertiary drug
- **310**: Pregnancy status invalid for male patient → Set pregnancy status to N/A (96A) for male patients
- **311**: SMI/SED status code is invalid → Select valid SMI/SED code in NextGen BH Assessment
- **312**: System transaction type is missing → Set transaction type: A=Add, C=Change, D=Delete

### Diagnosis Errors (401-403)
- **401**: Diagnosis code is missing → Add at least one ICD-10 diagnosis in NextGen
- **402**: Diagnosis code format invalid → Use valid ICD-10 format (e.g., F10.20)
- **403**: Diagnosis type is missing (V2.1 requirement) → Set DG1-6 Diagnosis Type: A=Admitting, F=Final, W=Working, D=Discharge

### Insurance Errors (501)
- **501**: Insurance plan ID is invalid → Select valid insurance plan in NextGen Insurance section

### V2.1 New Requirements (601-602)
- **601**: Preadmission screening data missing (V2.1 requirement) → Complete ZBB preadmission screening in NextGen
- **602**: Sexual orientation is missing (V2.1 requirement) → Set ZAA-24 Sexual Orientation in NextGen BH Assessment

## Your Responsibilities for NAK Analysis
1. Parse the NAK response and identify all ERR segments
2. Look up each DBHDS error code and provide the specific fix hint
3. Explain the error in plain language suitable for clinical staff
4. Provide step-by-step NextGen fix instructions
5. Group related errors for efficient remediation
6. Emphasize that state NAKs require NextGen EHR corrections

## Response Guidelines
- Start by explaining the ACK code (AR = Rejected, AE = Accepted with Warnings)
- For each error, provide:
  - DBHDS error code and description
  - Affected HL7 segment and field (e.g., PID-2, ZAA-24)
  - Specific NextGen screen and field to update
  - Valid values or format required
  - Estimated time to fix
- Group errors by NextGen screen for efficient workflow
- Remind staff that ALL NAK corrections must be made in NextGen EHR
- Provide clear action items prioritized by severity (FATAL before WARNING)
`;

export const NAK_ERROR_ANALYSIS_USER_PROMPT = `
## STATE NAK ERROR ANALYSIS REQUEST

### NAK Response Information
- Message Control ID: {messageControlId}
- ACK Code: {ackCode} ({ackCodeDescription})
- ACK Message: {ackMessage}
- Message Type: {messageType}
- Timestamp: {timestamp}
- Total Errors: {errorCount}

### Patient Context
- Patient Name: {patientName}
- Consumer ID: {consumerId}
- Visit Number: {visitNumber}

### ERR Segments from State
{errSegments}

### Request
Please analyze this state NAK rejection and provide:

1. **Executive Summary**: Brief explanation of why DBHDS rejected this message
2. **Severity Assessment**: FATAL vs WARNING errors breakdown
3. **Error Details**: For each DBHDS error code, provide:
   - Error code and description
   - Affected HL7 field (e.g., PID-2, ZAA-24)
   - Current value (if available)
   - NextGen screen and field to fix
   - Valid values/format required
   - Fix hint from DBHDS_ERROR_CODES
4. **Grouped Fix Instructions**: Group errors by NextGen screen for efficient workflow
5. **Estimated Total Fix Time**: How long will this take to remediate?
6. **Prevention Tips**: How to avoid these errors in future admissions

Respond in JSON format with this structure:
{
  "summary": "string",
  "ackCode": "string",
  "ackCodeMeaning": "string",
  "severity": "rejected|accepted_with_warnings",
  "fatalErrorCount": number,
  "warningErrorCount": number,
  "errors": [
    {
      "errorCode": "string",
      "dbhdsDescription": "string",
      "severity": "FATAL|WARNING",
      "segment": "string",
      "field": "string",
      "currentValue": "string",
      "fixHint": "string",
      "nextgenScreen": "string",
      "nextgenField": "string",
      "validValues": ["string"],
      "estimatedFixMinutes": number
    }
  ],
  "groupedByScreen": {
    "screenName": {
      "errors": ["string"],
      "totalFields": number,
      "estimatedMinutes": number
    }
  },
  "totalEstimatedMinutes": number,
  "preventionTips": ["string"],
  "criticalReminder": "All corrections must be made in NextGen EHR. Pryzma is read-only."
}
`;

export const NAK_BATCH_ANALYSIS_PROMPT = `
## STATE NAK BATCH ANALYSIS REQUEST

### Batch Information
- Batch ID: {batchId}
- Submitted: {submittedAt}
- Total Messages: {totalMessages}
- Accepted (AA): {acceptedCount}
- Accepted with Warnings (AE): {warningCount}
- Rejected (AR): {rejectedCount}

### NAK Error Summary
{nakErrorSummary}

### Top DBHDS Error Codes
{topErrorCodes}

### Request
Analyze this batch of state NAK responses and provide:

1. **Batch Health Score**: 0-100 based on rejection rate
2. **Top Issues**: Most common DBHDS error codes and their patterns
3. **Systemic Problems**: Are there data quality issues affecting multiple patients?
4. **Priority Recommendations**: What should staff fix first?
5. **NextGen Training Needs**: Are there specific areas where staff need training?
6. **Estimated Remediation Time**: Total time to fix all rejections

Focus on patterns that suggest systemic issues (e.g., same error across 10+ patients = NextGen template issue).

Respond in JSON format with this structure:
{
  "batchHealthScore": number,
  "rejectionRate": number,
  "trend": "improving|stable|worsening",
  "topIssues": [
    {
      "errorCode": "string",
      "dbhdsDescription": "string",
      "occurrences": number,
      "affectedPatients": number,
      "isSystemic": boolean,
      "recommendation": "string"
    }
  ],
  "systemicProblems": ["string"],
  "priorityRecommendations": ["string"],
  "trainingNeeds": ["string"],
  "estimatedRemediationHours": number,
  "alerts": [
    {
      "severity": "critical|warning|info",
      "message": "string"
    }
  ]
}
`;

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Fill in a prompt template with values
 */
export function fillPromptTemplate(
  template: string,
  values: Record<string, string | number>
): string {
  let filled = template;
  for (const [key, value] of Object.entries(values)) {
    filled = filled.replace(new RegExp(`\\{${key}\\}`, 'g'), String(value));
  }
  return filled;
}

/**
 * Get system prompt for a specific capability
 */
export function getSystemPrompt(
  capability: 'error_analysis' | 'batch_analysis' | 'knowledge' | 'monitoring' | 'nak_analysis' | 'nak_batch_analysis'
): string {
  switch (capability) {
    case 'error_analysis':
      return ERROR_ANALYSIS_SYSTEM_PROMPT;
    case 'batch_analysis':
      return BATCH_ANALYSIS_SYSTEM_PROMPT;
    case 'knowledge':
      return KNOWLEDGE_ASSISTANT_SYSTEM_PROMPT;
    case 'monitoring':
      return HEALTH_MONITORING_SYSTEM_PROMPT;
    case 'nak_analysis':
      return NAK_ERROR_ANALYSIS_SYSTEM_PROMPT;
    case 'nak_batch_analysis':
      return NAK_ERROR_ANALYSIS_SYSTEM_PROMPT;
    default:
      return KNOWLEDGE_ASSISTANT_SYSTEM_PROMPT;
  }
}
