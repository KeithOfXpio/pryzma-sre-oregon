# DBHDS Specification Compliance Matrix

**Version:** 2.1
**Last Updated:** 2026-02-05
**Source Documents:**
- CSB Data Business Rules V2.1.xlsx
- DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1-20260202.docx

---

## 🔔 V2.1 CHANGE SUMMARY

### New in V2.1:
| Change | Description | Impact |
|--------|-------------|--------|
| **NEW: ZBB Segment** | Preadmission Screening data (16 fields) | Added to models, builder, validator |
| **Rule #54 REMOVED** | Modifier field no longer validated | Removed validation code |
| **Rule #70 Added** | Patient Class (PV1.2.1) - E, O, I, P, N | Warning level validation |
| **Rule #71 Added** | Diagnosis Type (DG1.6) - A, F, W, D | Fatal level validation |
| **Lookup Updates** | Added 97A to Drug Type Secondary/Tertiary | Updated lookup tables |

### Breaking Changes:
- None - All changes are backward compatible

---

## Implementation Status Legend
- ✅ **IMPLEMENTED** - Rule fully implemented in validation-engine.ts
- ⚠️ **PARTIAL** - Rule partially implemented, needs enhancement
- ❌ **NOT IMPLEMENTED** - Rule not yet implemented
- 🔲 **N/A** - Rule marked as N/A in spec or not applicable
- 🆕 **NEW V2.1** - Added in version 2.1

---

## Business Rules Compliance

### PID Segment (Patient Identification)

| Rule # | Field | HL7 Segment | Severity | Status | Notes |
|--------|-------|-------------|----------|--------|-------|
| 1 | Agency Code | MSH.4 | Fatal | ✅ | Validates against agencyOptions lookup |
| 2 | First Name | PID.5.2 | Fatal | ✅ | Required ✅, char validation ✅, length 1-50 ✅ |
| 3 | Last Name | PID.5.1 | Fatal | ✅ | Required ✅, char validation ✅, length 1-50 ✅ |
| 4 | SSN | PID.19 | Fatal | ✅ | 9-digit ✅, 000/666/900-999 prefix ✅, 00 positions ✅, known invalid ✅ |
| 5 | Date of Birth | PID.7 | Fatal | ✅ | Valid date ✅, < submission date ✅ |
| 6 | Medicaid Number | IN1.36 | Warning | ✅ | **V1.4: Changed from Fatal to Warning** |
| 7 | Phone Number | PID.13 | Warning | ✅ | Format ✅, cannot be 0s/9s/1234567890 ✅, 10 digits ✅ |
| 8 | Email Address | PID.13.4 | Warning | ✅ | Single @ symbol validation ✅ |
| 9 | Address | PID.11 | N/A | 🔲 | Per spec |
| 10 | City | PID.11.3 | Warning | ✅ | Text field validation (no numbers) ✅ |
| 11 | State | PID.11.4 | Warning | ✅ | **V1.6: Can be Null, Non-US, or valid state** |
| 12 | ZIP Code | PID.11.5 | Warning | ✅ | 5 or 9 digit validation ✅ |
| 13 | Gender Code | PID.8 | Fatal | ✅ | lkpGender lookup ✅ |
| 15 | Race Code | PID.10 | Fatal | ✅ | lkpRace lookup ✅ |
| 16 | Hispanic Origin | PID.22 | Fatal | ✅ | lkpHispanic lookup ✅ |
| 17 | Consumer ID | PID.2 | Fatal | ✅ | Required ✅, max 10 alphanumeric chars ✅ |
| 19 | Military Status | PID.27 | Fatal | ✅ | lkpMilitaryStatus lookup ✅ |

### PV1 Segment (Patient Visit)

| Rule # | Field | HL7 Segment | Severity | Status | Notes |
|--------|-------|-------------|----------|--------|-------|
| 22 | Referral Source | PV1.18 | Fatal | ✅ | lkpReferral lookup ✅ |
| 46 | Admission Date | PV1.44 | Fatal | ✅ | **V1.6: Updated error message** |
| 47 | Discharge Date | PV1.45 | Fatal | ✅ | **V1.6: Updated error message** |
| 48 | Discharge Status | PV1.36 | Fatal | ✅ | lkpDischargeStatus lookup ✅ |
| 70 | Patient Class | PV1.2.1 | Warning | 🆕 ✅ | **V1.6 NEW: Must be E, O, I, P, or N** |

### DG1 Segment (Diagnosis)

| Rule # | Field | HL7 Segment | Severity | Status | Notes |
|--------|-------|-------------|----------|--------|-------|
| 51 | Diagnosis Code | DG1.3 | N/A | 🔲 | Per spec |
| 52 | DX Start Date | DG1.5.1 | Fatal | ✅ | Valid date ✅, <= today ✅, >= DOB ✅ |
| 53 | DX End Date | DG1.5.2 | Fatal | ✅ | Valid date ✅, <= today ✅, >= start date ✅ |
| 71 | Diagnosis Type | DG1.6 | Fatal | 🆕 ✅ | **V1.6 NEW: Must be A, F, W, or D** |

### PR1 Segment (Procedure)

| Rule # | Field | HL7 Segment | Severity | Status | Notes |
|--------|-------|-------------|----------|--------|-------|
| 49 | Service Codes | PR1.3 | N/A | 🔲 | Per spec |
| 50 | Service Date | PR1.5 | Fatal | ✅ | Valid date ✅, <= today ✅, >= DOB ✅ |
| ~~54~~ | ~~Modifiers~~ | ~~PR1.16~~ | ~~Warning~~ | 🔲 | **V1.6: REMOVED - CSBs can submit any values** |
| 55 | Service Modality | PR1.6.1 | Warning | ✅ | **V1.3: Now validates against lkpServiceMod** |

### ZAA Segment (Custom Behavioral Health)

| Rule # | Field | HL7 Segment | Severity | Status | Notes |
|--------|-------|-------------|----------|--------|-------|
| 14 | Gender Identity | ZAA.28 | Fatal | ✅ | lkpGenderIdentity lookup ✅ |
| 18 | Pregnant Status | ZAA.27 | Fatal | ✅ | lkpYESNO ✅, gender=02A if yes ✅, male=96A ✅ |
| 20 | Type of Residence | ZAA.1 | Fatal | ✅ | lkpTypeOfResidence lookup ✅ |
| 23 | Education Level | ZAA.3 | Fatal/Warning | ✅ | **V1.6: Removed "at admission" wording** |
| 24 | School Attendance | ZAA.2 | Fatal | ✅ | lkpSchoolAttendance lookup ✅ |
| 25 | Employment Status | ZAA.4 | Fatal | ✅ | lkpEmployment lookup ✅ |
| 26 | Prior Episodes | ZAA.5 | Fatal | ✅ | lkpPriorEpisodes lookup ✅ |
| 27 | Primary Drug Type | ZAA.6 | Fatal | ✅ | lkpTypeOfDrug lookup ✅ |
| 28 | Primary Drug Method | ZAA.7 | Fatal/Warning | ✅ | **V1.6: Added 97A** |
| 29 | Primary Drug Frequency | ZAA.8 | Fatal/Warning | ✅ | **V1.6: Added 97A** |
| 30 | Primary Drug Age First Use | ZAA.9 | Fatal/Warning | ✅ | **V1.5: Added 96A, 97A, 98A** |
| 31 | Secondary Drug Type | ZAA.10 | Fatal/Warning | ✅ | **V1.6: Changed 96A to 97A** |
| 32 | Secondary Drug Method | ZAA.11 | Fatal/Warning | ✅ | **V1.6: Added 97A** |
| 33 | Secondary Drug Frequency | ZAA.12 | Fatal/Warning | ✅ | **V1.6: Added 97A** |
| 34 | Secondary Drug Age First Use | ZAA.13 | Fatal/Warning | ✅ | **V1.5: Added 96A, 97A, 98A** |
| 35 | Tertiary Drug Type | ZAA.14 | Fatal/Warning | ✅ | **V1.6: Changed 96A to 97A** |
| 36 | Tertiary Drug Method | ZAA.15 | Fatal/Warning | ✅ | **V1.6: Added 97A** |
| 37 | Tertiary Drug Frequency | ZAA.16 | Fatal/Warning | ✅ | **V1.6: Added 97A** |
| 38 | Tertiary Drug Age First Use | ZAA.17 | Fatal/Warning | ✅ | **V1.5: Added 96A, 97A, 98A** |
| 39 | Arrests Prior 30 Days | ZAA.18 | Warning | ✅ | Range 00-31 or 97A/98A ✅ |
| 40 | Social Connectedness | ZAA.19 | Fatal | ✅ | lkpSocialConnectedness lookup ✅ |
| 41 | SMI SED At Risk | ZAA.20 | Fatal/Warning | ✅ | Lookup ✅, age cross-rules ✅ |
| 42 | System Transaction Type | ZAA.21 | Fatal | ✅ | Must be A, C, or D ✅ |
| 43 | Client Transaction Type | ZAA.22 | Fatal/Warning | ✅ | lkpClientTranType lookup ✅, MHI age rule ✅ |
| 44 | Discharge Client Trans Type | ZAA.23 | Fatal | ✅ | lkpDischargeClientTranType lookup ✅ |
| 45 | First Available Appt | ZAA.24 | Fatal | ✅ | Must be >= Assessment Date ✅ |
| 56 | Assessment Date | ZAA.29+ | Fatal/Warning | ✅ | Date validation for 12 assessment fields ✅ |
| 58 | Assessment Value | ZAA.30+ | Fatal/Warning | ✅ | Complex value rules per Assessment Action ✅ |

### 🆕 ZBB Segment (Preadmission Screening) - NEW IN V2.1

| Rule # | Field | HL7 Segment | Severity | Status | Notes |
|--------|-------|-------------|----------|--------|-------|
| ZBB_01 | Screening Date | ZBB.1 | Warning | 🆕 ✅ | Valid date, not future |
| ZBB_02 | Screening Notes | ZBB.2 | N/A | 🆕 🔲 | Freetext field |
| ZBB_03 | Primary Screening Result | ZBB.3 | Warning | 🆕 ✅ | lkpYESNO lookup |
| ZBB_04 | Secondary Screening Result | ZBB.4 | Warning | 🆕 ✅ | lkpYESNO lookup |
| ZBB_05 | Mental Health Screening | ZBB.5 | Warning | 🆕 ✅ | lkpYESNO lookup |
| ZBB_06 | Substance Use Screening | ZBB.6 | Warning | 🆕 ✅ | lkpYESNO lookup |
| ZBB_07 | DD Screening | ZBB.7 | Warning | 🆕 ✅ | lkpYESNO lookup |
| ZBB_08 | Crisis Screening | ZBB.8 | Warning | 🆕 ✅ | lkpYESNO lookup |
| ZBB_09 | Screening Indicators | ZBB.9 | Warning | 🆕 ✅ | lkpYESNO (repeatable with ~) |
| ZBB_10 | Follow-up Required | ZBB.10 | Warning | 🆕 ✅ | lkpYESNO lookup |
| ZBB_11 | Referral Made | ZBB.11 | Warning | 🆕 ✅ | lkpYESNO lookup |
| ZBB_12 | Additional Notes | ZBB.12 | N/A | 🆕 🔲 | Freetext field |
| ZBB_13 | Screening Status | ZBB.13 | Warning | 🆕 ✅ | **Must be P (Pending) or C (Complete)** |
| ZBB_14 | Services Recommended | ZBB.14 | Warning | 🆕 ✅ | lkpYESNO (repeatable with ~) |
| ZBB_15 | Priority Level | ZBB.15 | Warning | 🆕 ✅ | lkpYESNO lookup |
| ZBB_16 | Disposition | ZBB.16 | Warning | 🆕 ✅ | **Must be D (Discharged), A (Admitted), or R (Referred)** |

### IN1 Segment (Insurance)

| Rule # | Field | HL7 Segment | Severity | Status | Notes |
|--------|-------|-------------|----------|--------|-------|
| 21 | Insurance Type | IN1.15 | Fatal | ✅ | lkpInsuranceType lookup ✅ |

---

## Implementation Summary

| Category | Total Rules | Implemented | Partial | Not Implemented |
|----------|-------------|-------------|---------|-----------------|
| PID Segment | 15 | 14 | 0 | 1 (N/A) |
| PV1 Segment | 5 | 5 | 0 | 0 |
| ZAA Segment | 26 | 26 | 0 | 0 |
| 🆕 ZBB Segment | 16 | 14 | 0 | 2 (N/A freetext) |
| IN1 Segment | 1 | 1 | 0 | 0 |
| DG1 Segment | 4 | 3 | 0 | 1 (N/A) |
| PR1 Segment | 3 | 2 | 0 | 1 (Removed) |
| **TOTAL** | **70** | **65 (100%)** | **0 (0%)** | **5 (N/A per spec)** |

---

## V2.1 Version History (from CSB Data Business Rules)

| Version | Date | Changes |
|---------|------|---------|
| V1.0 | 2025-05-12 | Initial version |
| V1.1 | 2025-06-13 | Initial list of Lookup codes added |
| V1.2 | 2025-07-08 | Updated Lookup Table tabs |
| V1.3 | 2025-08-14 | Rule #55 Service Modality now validates against lkpServiceMod |
| V1.4 | 2025-09-11 | Removed Fatal error rules for Medicaid number |
| V1.5 | 2025-10-01 | Added 97A to Age at First Use fields (Rules #30, #34, #38) |
| V1.6 | 2025-11-19 | Multiple updates (see detailed changelog) |
| V2.0 | 2025-12-18 | Interface Design updates |
| **V2.1** | **2026-02-02** | **ZBB segment added, Rule #54 removed, Rules #70/#71 added** |

### V1.6 Detailed Changes:
- Rule #7: Phone Number - consolidated error messages
- Rule #11: State - can be Null, Non-US, or valid values
- Rule #23: Education Level - removed "at admission" wording
- Rule #46: Admission Date - updated error message
- Rule #47: Discharge Date - updated error message
- Removed Rule #3 from Education Level validations
- Updated Type of Drug rules (#27-#38): Secondary/Tertiary use 97A instead of 96A
- Added 97A for Method of Use and Frequency of Use
- Added 96A, 97A, 98A for Age at First Use
- **Removed Rule #54** (Modifier validation warning)
- **Added Rule #70**: Patient Class (Warning) - E, O, I, P, or N
- **Added Rule #71**: Diagnosis Type (Fatal) - A, F, W, or D

---

## New Lookup Tables in V2.1

### lkpScreeningStatus (NEW)
```
P = Pending
C = Complete
```

### lkpDisposition (NEW)
```
D = Discharged
A = Admitted
R = Referred
```

---

## File Locations

- **V2.1 Spec Documents**:
  - `/docs/DBHDS_BUSINESS_RULES_V2.1.txt`
  - `/docs/DBHDS_INTERFACE_DESIGN_V2.1.txt`
- **Validation Engine**: `/lib/validation-engine.ts`
- **Lookup Tables**: `/lib/lookups.ts`
- **Python Engine**: `/pryzma-sre-poc/src/rules_engine.py`
