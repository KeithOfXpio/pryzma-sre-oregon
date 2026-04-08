# DBHDS Lookup Tables — CCS3 Sunset Business Requirements V1.10

**Source document:** `CCS3 Sunset Business Requirements V1.10.docx` (provided by DBHDS)
**Interface design reference:** `DBHDS EDW Interface Design V1.8`
**Date compiled:** 2026-03-05
**Purpose:** Reference for all DBHDS lookup tables seeded into `agency_code_tables` / `agency_code_values` in Pryzma SRE. Used to validate incoming NextGen data before HL7 submission.

---

## How These Tables Are Used

Every field that DBHDS validates against a lookup table is checked by the Pryzma validation engine at intake (`POST /api/v1/extract`). Valid codes are stored in the `agency_code_values` table scoped to `agency_id = 1` (DBHDS). The seed endpoint (`POST /api/admin/seed`) upserts all tables from the data below — re-running the seed will correct any stale descriptions.

---

## Tables Added / Corrected from CCS3 V1.10

The following tables were either missing from the seed or had incorrect codes. All have been corrected and are now seeded.

### NEW: lkpFIPS — Virginia County/City FIPS Codes
**Segment:** PID-11.9 | **Validation rule:** CT-PID-11-9 (WARNING)

| Code | Jurisdiction |
|------|-------------|
| 001 | Accomack County |
| 003 | Albemarle County |
| 005 | Alleghany County |
| 007 | Amelia County |
| 009 | Amherst County |
| 011 | Appomattox County |
| 013 | Arlington County |
| 015 | Augusta County |
| 017 | Bath County |
| 019 | Bedford County |
| 021 | Bland County |
| 023 | Botetourt County |
| 025 | Brunswick County |
| 027 | Buchanan County |
| 029 | Buckingham County |
| 031 | Campbell County |
| 033 | Caroline County |
| 035 | Carroll County |
| 036 | Charles City County |
| 037 | Charlotte County |
| 041 | Chesterfield County |
| 043 | Clarke County |
| 045 | Craig County |
| 047 | Culpeper County |
| 049 | Cumberland County |
| 051 | Dickenson County |
| 053 | Dinwiddie County |
| 057 | Essex County |
| 059 | Fairfax County |
| 061 | Fauquier County |
| 063 | Floyd County |
| 065 | Fluvanna County |
| 067 | Franklin County |
| 069 | Frederick County |
| 071 | Giles County |
| 073 | Gloucester County |
| 075 | Goochland County |
| 077 | Grayson County |
| 079 | Greene County |
| 081 | Greensville County |
| 083 | Halifax County |
| 085 | Hanover County |
| 087 | Henrico County |
| 089 | Henry County |
| 091 | Highland County |
| 093 | Isle of Wight County |
| 095 | James City County |
| 097 | King and Queen County |
| 099 | King George County |
| 101 | King William County |
| 103 | Lancaster County |
| 105 | Lee County |
| 107 | Loudoun County |
| 109 | Louisa County |
| 111 | Lunenburg County |
| 113 | Madison County |
| 115 | Mathews County |
| 117 | Mecklenburg County |
| 119 | Middlesex County |
| 121 | Montgomery County |
| 125 | Nelson County |
| 127 | New Kent County |
| 131 | Northampton County |
| 133 | Northumberland County |
| 135 | Nottoway County |
| 137 | Orange County |
| 139 | Page County |
| 141 | Patrick County |
| 143 | Pittsylvania County |
| 145 | Powhatan County |
| 147 | Prince Edward County |
| 149 | Prince George County |
| 153 | Prince William County |
| 155 | Pulaski County |
| 157 | Rappahannock County |
| 159 | Richmond County |
| 161 | Roanoke County |
| 163 | Rockbridge County |
| 165 | Rockingham County |
| 167 | Russell County |
| 169 | Scott County |
| 171 | Shenandoah County |
| 173 | Smyth County |
| 175 | Southampton County |
| 177 | Spotsylvania County |
| 179 | Stafford County |
| 181 | Surry County |
| 183 | Sussex County |
| 185 | Tazewell County |
| 187 | Warren County |
| 191 | Washington County |
| 193 | Westmoreland County |
| 195 | Wise County |
| 197 | Wythe County |
| 199 | York County |
| 510 | Alexandria City |
| 515 | Bedford City |
| 520 | Bristol City |
| 530 | Buena Vista City |
| 540 | Charlottesville City |
| 550 | Chesapeake City |
| 560 | Clifton Forge City |
| 570 | Colonial Heights City |
| 580 | Covington City |
| 590 | Danville City |
| 595 | Emporia City |
| 600 | Fairfax City |
| 610 | Falls Church City |
| 620 | Franklin City |
| 630 | Fredericksburg City |
| 640 | Galax City |
| 650 | Hampton City |
| 660 | Harrisonburg City |
| 670 | Hopewell City |
| 678 | Lexington City |
| 680 | Lynchburg City |
| 683 | Manassas City |
| 685 | Manassas Park City |
| 690 | Martinsville City |
| 700 | Newport News City |
| 710 | Norfolk City |
| 720 | Norton City |
| 730 | Petersburg City |
| 735 | Poquoson City |
| 740 | Portsmouth City |
| 750 | Radford City |
| 760 | Richmond City |
| 770 | Roanoke City |
| 775 | Salem City |
| 780 | South Boston City |
| 790 | Staunton City |
| 800 | Suffolk City |
| 810 | Virginia Beach City |
| 820 | Waynesboro City |
| 830 | Williamsburg City |
| 840 | Winchester City |
| 997 | Out of State |
| 998 | Homeless |

---

### NEW: lkpServiceMod — Service Modality
**Segment:** PR1-6.1 | **Business Rule:** PR1.6.1 (Rule #55, WARNING severity — optional field)
**Validation rule:** CT-PR1-06-1 (WARNING)

| Code | Description |
|------|-------------|
| F2 | Face to face |
| NF | Non-face to face |
| GT | Telehealth |

---

### NEW: lkpServiceLocation — Service Location
**Segment:** PR1-23.1 | **Business Rule:** PR1.23.1 (WARNING severity)
**Validation rule:** CT-PR1-23-1 (WARNING)

| Code | Description |
|------|-------------|
| 01A | Consumer Residence |
| 02A | CSB Program Site |
| 03A | Court |
| 04A | Local or Regional Jail |
| 05A | Local or Regional Juvenile Detention Center |
| 06A | Law Enforcement Facility |
| 07A | Non-State Medical Hospital |
| 08A | Non-State Psychiatric Hospital or Psychiatric Unit in a Non-State Medical Hospital |
| 09A | State Hospital or Training Center |
| 10A | Educational Facility |
| 11A | Assisted Living Facility |
| 12A | Nursing Home |
| 13A | Shelter |
| 14A | Other Community Setting |
| 15A | CSB or CSB-Contracted Residential Facility |
| 16A | Congregate Residential Facilities |
| 17A | Peer Run Centers |

---

### NEW: lkpClientTranType — Client Transaction Type
**Segment:** ZAA-22 | **Validation rule:** CT-ZAA-22 (WARNING)

| Code | Description |
|------|-------------|
| MOT | Mental Health Mandatory Outpatient Treatment (MOT) Orders |
| DAP | Discharge Assistance Program (DAP) |
| MHI | Mental Health Child and Adolescent Services Initiative |
| JDC | Mental Health Services for Children and Adolescents in Juvenile Detention Centers |
| ACT | Program of Assertive Community Treatment (PACT) |
| ATH | Projects for Assistance in Transition from Homelessness (PATH) |
| WAV | Developmental Disability (DD) Home and Community-Based Waiver Services (HCBS) - Medicaid funded |
| ECM | Developmental Disability Enhanced Case Management Services (DD-ECM) |
| MAT | Substance Use Disorder Medication Assisted Treatment |
| RSS | Substance Use Disorder Recovery Support Services |
| LNK | Project LINK |
| PSH | Permanent Supportive Housing |
| SVA | Step-VA |
| 96A | Not Applicable |

---

### NEW: lkpDischargeClientTranType — Discharge Update Client Transaction Type
**Segment:** ZAA-23 | **Validation rule:** CT-ZAA-23 (WARNING, A03 only)

Includes all lkpClientTranType codes plus the following discharge-specific codes:

| Code | Description |
|------|-------------|
| D | Discharge (SA Client) |
| E | Discharge (MH Client) |
| U | Data Update (MH Client) |
| L | Discharge (ID/DD Client) |
| S | Discharge (Crisis Client) |

_(Plus all 14 codes from lkpClientTranType above, including 96A=Not Applicable)_

---

### NEW: lkpReferralDestination — Referral Destination
**Segment:** ZAA-49/50 | **Validation rule:** CT-ZAA-49 (WARNING)

| Code | Description |
|------|-------------|
| 01A | School System or Educational Authority |
| 02A | Part C Provider |
| 03A | Psychiatric Residential Treatment (PRTF) |
| 04A | Family Assessment and Planning Team/CSA Office |
| 05A | Other Behavioral Health Provider, including Health Dept. |
| 06A | School System or Educational Authority (adult) |
| 07A | Private MH/SUD Outpatient Practitioner |
| 08A | State Operated Hospital |
| 09A | Developmental Disabilities (DD) Services Care Provider |
| 10A | Intermediate Care Facilities for Intellectual Disabilities (ICF/IID) |
| 11A | Private Hospital |
| 12A | Other Virginia CSB/BHA |
| 13A | Department for Aging and Rehabilitative Services (DARS) |
| 14A | Department of Social Services |
| 15A | State Probation and Parole/Court System/Criminal Justice System |
| 16A | Specialty Provider/Clinician External not associated with the CSB |
| 17A | Residential Substance Abuse Treatment Facility |
| 18A | Nursing Facility |
| 19A | Federal Veterans Health Administration (VHA) |
| 20A | Virginia Department of Veteran Services (DVS) |
| 21A | Military Treatment Facility (MTF) |
| 22A | Public Health Department |
| 23A | Primary Care Physician |

---

## Tables Corrected from CCS3 V1.10

The following existing tables had incorrect codes or descriptions and were corrected:

### lkpMilitaryStatus (PID-27)
**Was:** Generic 00A/01A/02A/03A format
**Now (CCS3):** Sub-coded format (01A/01B/02A/02B/02C/02D)

| Code | Description |
|------|-------------|
| 01A | Armed Forces or National Guard Retired |
| 01B | Armed Forces or National Guard Discharged |
| 02A | Armed Forces on Active Duty |
| 02B | Armed Forces Reserve |
| 02C | National Guard |
| 02D | Armed Forces or National Guard Dependent Family Member |
| 96A | Not Applicable |
| 97A | Unknown |
| 98A | Not collected |

### lkpTypeOfResidence (ZAA-1)
**Was:** 10 generic codes
**Now (CCS3):** 20 codes with sub-coded institutional categories

Key codes: 01A=Shelter, 01B=Homeless, 02A–02J=Institutional types, 03A=Private Residence, 42A/42B/42C=Crisis settings, 72A=Lives with Relatives, 97A/97B/98A

### lkpSchoolAttendance (ZAA-2)
**Was:** 01A=Full time, 02A=Part time, 03A=Not enrolled
**Now (CCS3):** 01A=Yes, 02A=No, 96A=Not Applicable, 97A=Unknown, 98A=Not collected

### lkpEducation (ZAA-3)
**Was:** 00D/01D/... format (wrong)
**Now (CCS3):** 00A/00B/00C/01A–19A format (25 codes from Never Attended through Doctorate)

### lkpMethodOfUse (ZAA-7/11/15)
**Was:** 04A=Injection(IV), 05A=Injection(IM), 06A=Other
**Now (CCS3):** 04A=Injection (IV or IM), 20A=Other (removed separate IM code)

### lkpGenderIdentity (ZAA-28)
**Was:** 01A=Male, 02A=Female (reversed); also mapped to wrong ZAA field
**Now (CCS3):** 01A=Female, 02A=Male; field corrected to ZAA-28; added 06A/07A/08A codes

### lkpSMISED (ZAA-20)
**Was:** 03A=Both SMI and SED
**Now (CCS3):** 03A=At Risk of SED; added 04A=None

### lkpInsuranceType (IN1-15)
**Was:** Simplified 5-code list
**Now (CCS3):** 18 codes with proper sub-coding (04A/04B/04C/04E for Medicaid variants, 20A–20F for supplemental types)

### lkpDischargeStatus (PV1-36)
**Added:** 03B=Administratively discontinued, CSB lost contact; 99A=Admission entered in error

### lkpSocialConnectedness (ZAA-19)
**Was:** Qualitative descriptors (Highly/Moderately/Somewhat/Isolated)
**Now (CCS3):** Frequency-based codes (01A=No participation, 02A–05A=frequency ranges); field corrected to ZAA-19

### lkpPriorEpisodes (ZAA-5)
**Added:** 05A=5 or More Previous Episodes

### lkpAgeFirstUse (ZAA-9/13/17)
**Corrected:** Actual age is numeric value 00–98. Table now contains only the 3 special codes: 96A=Not Applicable, 97A=Unknown, 98A=Not Collected

---

## Unchanged Tables (Confirmed Correct)

These tables were already seeded correctly and match CCS3 V1.10:

- **lkpGender** (PID-8): 01A=Male, 02A=Female, 97A=Unknown, 98A=Not collected
- **lkpRace** (PID-10): 01A–07A + 10A–15A + 97A/98A
- **lkpHispanic** (PID-22): 01A–05A + 96A/97A/98A
- **lkpReferral** (PV1-16): 01A–10A + 97A/98A
- **lkpTypeOfDrug** (ZAA-6/10/14): 01A–19A + 96A/97A/99A
- **lkpFrequencyOfUse** (ZAA-8/12/16): 01A–05A + 96A/97A/98A
- **lkpEmployment** (ZAA-4): 01A–09A + 96A/97A/98A
- **lkpYESNO** (ZAA-25/26/27): 01A=Yes, 02A=No + 96A/97A/98A

---

## Notes for Thad

1. **Re-run the seed endpoint** after this PR merges to propagate all corrections to Railway: `curl -X POST https://pryzma-sre-demo-production.up.railway.app/api/admin/seed`

2. **NextGen field mapping**: The codes above represent what DBHDS expects. When the NextGen SP extracts data, the values in the HL7 fields must match these codes exactly. Any value not in these tables will generate a WARNING validation error in Pryzma (the extract will still be accepted since these are WARNING-severity rules, but the issue will appear in the rejection queue).

3. **New fields not yet in the SP**: `service_modality` (PR1.6.1), `service_location` (PR1.23.1), `client_tran_type` (ZAA.22), `discharge_client_tran_type` (ZAA.23), and `referral_destination` (ZAA.49/50) are validated against these tables but the NextGen SP (`nextgen-sp-pryzma-push.sql`) does not yet populate these fields. These are lower-priority fields — coordinate with NextGen on when to add them to the SP payload.

4. **FIPS codes**: The county FIPS code in NextGen's patient address (county field) maps to PID-11.9 in the HL7 output. Fairfax County = `059`, Falls Church City = `610`.
