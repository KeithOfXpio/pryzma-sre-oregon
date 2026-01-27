# DBHDS Specification Compliance Matrix

**Version:** 2.0
**Last Updated:** 2026-01-26
**Source Documents:**
- CSB Data Business Rules V1.7.xlsx
- DBHDS-EDW-Modernization-CSB-EHR-Interface-Design-v1.8.docx

---

## Implementation Status Legend
- ✅ **IMPLEMENTED** - Rule fully implemented in validation-engine.ts
- ⚠️ **PARTIAL** - Rule partially implemented, needs enhancement
- ❌ **NOT IMPLEMENTED** - Rule not yet implemented
- 🔲 **N/A** - Rule marked as N/A in spec or not applicable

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
| 6 | Medicaid Number | IN1.36 | Fatal | ✅ | Numeric only ✅, length 12 ✅ |
| 7 | Phone Number | PID.13 | Warning | ✅ | Format ✅, cannot be 0s/9s/1234567890 ✅, 10 digits ✅ |
| 8 | Email Address | PID.13.4 | Warning | ✅ | Single @ symbol validation ✅ |
| 9 | Address | PID.11 | N/A | 🔲 | Per spec |
| 10 | City | PID.11.3 | Warning | ✅ | Text field validation (no numbers) ✅ |
| 11 | State | PID.11.4 | Warning | ✅ | 59 states or Non-US validation ✅ |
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
| 46 | Admission Date | PV1.44 | Fatal | ✅ | Required ✅, >= DOB ✅, <= recorded date ✅ |
| 47 | Discharge Date | PV1.45 | Fatal | ✅ | Required for A03 ✅, >= admission ✅, <= recorded date ✅ |
| 48 | Discharge Status | PV1.36 | Fatal | ✅ | lkpDischargeStatus lookup ✅ |

### ZAA Segment (Custom Behavioral Health)

| Rule # | Field | HL7 Segment | Severity | Status | Notes |
|--------|-------|-------------|----------|--------|-------|
| 14 | Gender Identity | ZAA.28 | Fatal | ✅ | lkpGenderIdentity lookup ✅ |
| 18 | Pregnant Status | ZAA.27 | Fatal | ✅ | lkpYESNO ✅, gender=02A if yes ✅, male=96A ✅ |
| 20 | Type of Residence | ZAA.1 | Fatal | ✅ | lkpTypeOfResidence lookup ✅ |
| 23 | Education Level | ZAA.3 | Fatal/Warning | ⚠️ | Lookup ✅, age rules ❌ |
| 24 | School Attendance | ZAA.2 | Fatal | ✅ | lkpSchoolAttendance lookup ✅ |
| 25 | Employment Status | ZAA.4 | Fatal | ✅ | lkpEmployment lookup ✅ |
| 26 | Prior Episodes | ZAA.5 | Fatal | ✅ | lkpPriorEpisodes lookup ✅ |
| 27 | Primary Drug Type | ZAA.6 | Fatal | ✅ | lkpTypeOfDrug lookup ✅ |
| 28 | Primary Drug Method | ZAA.7 | Fatal/Warning | ✅ | Lookup ✅, cross-rules ✅ |
| 29 | Primary Drug Frequency | ZAA.8 | Fatal/Warning | ✅ | Lookup ✅, cross-rules ✅ |
| 30 | Primary Drug Age First Use | ZAA.9 | Fatal/Warning | ✅ | Lookup ✅, cross-rules ✅ |
| 31 | Secondary Drug Type | ZAA.10 | Fatal/Warning | ✅ | Lookup ✅, cross-rules ✅ |
| 32 | Secondary Drug Method | ZAA.11 | Fatal/Warning | ✅ | Lookup ✅, cross-rules ✅ |
| 33 | Secondary Drug Frequency | ZAA.12 | Fatal/Warning | ✅ | Lookup ✅, cross-rules ✅ |
| 34 | Secondary Drug Age First Use | ZAA.13 | Fatal/Warning | ✅ | Lookup ✅, cross-rules ✅ |
| 35 | Tertiary Drug Type | ZAA.14 | Fatal/Warning | ✅ | Lookup ✅, cross-rules ✅ |
| 36 | Tertiary Drug Method | ZAA.15 | Fatal/Warning | ✅ | Lookup ✅, cross-rules ✅ |
| 37 | Tertiary Drug Frequency | ZAA.16 | Fatal/Warning | ✅ | Lookup ✅, cross-rules ✅ |
| 38 | Tertiary Drug Age First Use | ZAA.17 | Fatal/Warning | ✅ | Lookup ✅, cross-rules ✅ |
| 39 | Arrests Prior 30 Days | ZAA.18 | Warning | ✅ | Range 00-31 or 97A/98A ✅ |
| 40 | Social Connectedness | ZAA.19 | Fatal | ✅ | lkpSocialConnectedness lookup ✅ |
| 41 | SMI SED At Risk | ZAA.20 | Fatal/Warning | ✅ | Lookup ✅, age cross-rules ✅ |
| 42 | System Transaction Type | ZAA.21 | Fatal | ✅ | Must be A, C, or D ✅ |
| 43 | Client Transaction Type | ZAA.22 | Fatal/Warning | ✅ | lkpClientTranType lookup ✅, MHI age rule ✅ |
| 44 | Discharge Client Trans Type | ZAA.23 | Fatal | ✅ | lkpDischargeClientTranType lookup ✅ |
| 45 | First Available Appt | ZAA.24 | Fatal | ❌ | Must be >= Assessment Date |
| 56 | Assessment Date | ZAA.29+ | Fatal/Warning | ❌ | Date validation for 12 assessment fields |
| 58 | Assessment Value | ZAA.30+ | Fatal/Warning | ❌ | Complex value rules per Assessment Action |

### IN1 Segment (Insurance)

| Rule # | Field | HL7 Segment | Severity | Status | Notes |
|--------|-------|-------------|----------|--------|-------|
| 21 | Insurance Type | IN1.15 | Fatal | ✅ | lkpInsuranceType lookup ✅ |

### DG1/PR1 Segments (Diagnosis/Procedure)

| Rule # | Field | HL7 Segment | Severity | Status | Notes |
|--------|-------|-------------|----------|--------|-------|
| 49 | Service Codes | PR1.3 | N/A | 🔲 | Per spec |
| 50 | Service Date | PR1.5 | Fatal | ❌ | Valid date, <= today, >= DOB |
| 51 | Diagnosis Code | DG1.3 | N/A | 🔲 | Per spec |
| 52 | DX Start Date | DG1.5.1 | Fatal | ❌ | Valid date, <= today, >= DOB |
| 53 | DX End Date | DG1.5.2 | Fatal | ❌ | Valid date rules |
| 54 | Modifiers | PR1.16 | Warning | ❌ | lkpModifiers lookup |
| 55 | Service Modality | PR1.6.1 | Warning | ❌ | lkpServiceMod lookup |

---

## Implementation Summary

| Category | Total Rules | Implemented | Partial | Not Implemented |
|----------|-------------|-------------|---------|-----------------|
| PID Segment | 15 | 14 | 0 | 1 (N/A) |
| PV1 Segment | 4 | 4 | 0 | 0 |
| ZAA Segment | 26 | 21 | 1 | 4 |
| IN1 Segment | 1 | 1 | 0 | 0 |
| DG1/PR1 Segments | 6 | 0 | 0 | 6 |
| **TOTAL** | **52** | **40 (77%)** | **1 (2%)** | **11 (21%)** |

---

## Recently Implemented (2026-01-26)

### Critical Rules Now Complete:
1. **Rule #1 - Agency Code (MSH.4)**: Validates against agencyOptions lookup
2. **Rule #4 - SSN Pattern Rules**: Full validation including:
   - 9 digits required
   - Cannot start with '000', '666', or '900'-'999'
   - Cannot have '00' in positions 4-5 or '0000' in last 4
   - Cannot be '000000000', '999999999', or '123456789'
3. **Rule #17 - Consumer ID**: Max 10 alphanumeric characters
4. **Rule #42 - System Transaction Type**: Must be A, C, or D

### Cross-Field Rules Now Complete:
5. **Rules #28-38 - Drug Cross-Rules**: When drug type is 01A/97A/98A, method/frequency/age must be 96A/97A/98A
6. **Rule #46 - Admission Date**: Must be <= recorded date (EVN.2.1), >= DOB
7. **Rule #47 - Discharge Date**: Must be <= recorded date (EVN.2.1), >= admission date
8. **Rule #18 - Pregnant Status**: Gender must be 02A if pregnant=01A; if male, pregnant must be 96A
9. **Rule #41 - SMI/SED Age Rules**: SED/At-Risk requires <18, SMI requires >=18, At-Risk SED requires <8
10. **Rule #43 - MHI Age Rule**: If ClientTranType='MHI', consumer must be <19

### New Lookup Tables Added:
11. **Rule #40 - Social Connectedness**: lkpSocialConnectedness lookup
12. **Rule #43 - Client Transaction Type**: lkpClientTranType lookup
13. **Rule #44 - Discharge Client Trans Type**: lkpDischargeClientTranType lookup

### Format Validations Complete:
14. **Rule #2 - First Name**: 1-50 chars, special chars allowed: ' - ` ï Ï ñ Ñ é É â Â
15. **Rule #3 - Last Name**: 1-50 chars, special chars allowed
16. **Rule #6 - Medicaid Number**: Numeric only, exactly 12 digits
17. **Rule #7 - Phone**: Cannot be all 0s, 9s, or 1234567890; must be 10 digits
18. **Rule #8 - Email**: Single @ symbol validation
19. **Rule #10 - City**: Text only (no numbers)
20. **Rule #11 - State**: 59 US states or Non-US
21. **Rule #12 - ZIP**: 5 or 9 digits

---

## Remaining Items (Lower Priority)

### Assessment Rules (Not Currently Used):
- Rule #45: First Available Appointment validation
- Rule #56: Assessment Date validation (12 fields)
- Rule #58: Assessment Value validation (complex rules per action type)

### Diagnosis/Procedure Rules (Service-Level):
- Rule #50: Service Date validation
- Rule #52: DX Start Date validation
- Rule #53: DX End Date validation
- Rule #54: Modifiers lookup
- Rule #55: Service Modality lookup

These rules apply to service/procedure records (PR1/DG1 segments) which are typically handled separately from ADT messages.

---

## Error Code Reference

All error codes now match DBHDS spec format:

| Field | Error Code | Description |
|-------|------------|-------------|
| First Name | PID 0501 | Missing, invalid chars, or length not 1-50 |
| Last Name | PID 0502 | Missing, invalid chars, or length not 1-50 |
| SSN | PID 1901-1905 | Various SSN validation failures |
| DOB | PID 0701-0702 | Invalid date or future date |
| Gender | PID 0801 | Invalid gender code |
| Consumer ID | PID 0201-0202 | Required/length validation |
| Admission Date | PV1 4401-4403 | Future date, required, or before DOB |
| Discharge Date | PV1 4501-4503 | Future date, required, or before admission |
| All ZAA fields | ZAA XXYY | Segment-specific codes per rule |

---

## File Locations

- **Spec Documents**: `/docs/DBHDS_BUSINESS_RULES_V1.7.txt`, `/docs/DBHDS_INTERFACE_DESIGN_V1.8.txt`
- **Validation Engine**: `/lib/validation-engine.ts`
- **Lookup Tables**: `/lib/lookups.ts`
