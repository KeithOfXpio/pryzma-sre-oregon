# CHANGELOG: V1.7 → V2.1 Update

**Date:** 2026-02-05
**Source Documents:**
- `DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1-20260202.docx`
- `CSB Data Business Rules V2.1.xlsx`
- `CCS3 Sunset Business Requirements V1.12.docx`

---

## Document Analysis Summary

### Changes Detected from V2.1 Documents

| Change ID | Type | Document Source | Description |
|-----------|------|-----------------|-------------|
| CHG-001 | NEW SEGMENT | Interface Design v2.1, "ZBB Section" | New ZBB segment for Preadmission Screening |
| CHG-002 | RULE REMOVED | Business Rules V2.1, Version History V1.6 | Rule #54 (Modifier validation) removed |
| CHG-003 | RULE ADDED | Business Rules V2.1, Version History V1.6 | Rule #70 (Patient Class warning) |
| CHG-004 | RULE ADDED | Business Rules V2.1, Version History V1.6 | Rule #71 (Diagnosis Type fatal) |
| CHG-005 | LOOKUP UPDATE | Business Rules V2.1, Version History V1.5 | Added 97A to Age at First Use |
| CHG-006 | LOOKUP UPDATE | Business Rules V2.1, Version History V1.6 | Drug Type Secondary/Tertiary use 97A |
| CHG-007 | NEW LOOKUP | Interface Design v2.1, ZBB segment | lkpScreeningStatus (P/C) |
| CHG-008 | NEW LOOKUP | Interface Design v2.1, ZBB segment | lkpDisposition (D/A/R) |

---

## Code Changes Applied

### 1. models.py

**Change:** Added `ZBBSegment` dataclass (CHG-001)

```diff
+ @dataclass
+ class ZBBSegment:
+     """
+     Custom ZBB segment - Preadmission Screening data (NEW in V2.1)
+     Source: DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1
+     """
+     screening_date: Optional[date] = None           # ZBB.1
+     screening_notes: Optional[str] = None           # ZBB.2
+     primary_result: Optional[str] = None            # ZBB.3
+     secondary_result: Optional[str] = None          # ZBB.4
+     mental_health_screening: Optional[str] = None   # ZBB.5
+     substance_use_screening: Optional[str] = None   # ZBB.6
+     dd_screening: Optional[str] = None              # ZBB.7
+     crisis_screening: Optional[str] = None          # ZBB.8
+     screening_indicators: Optional[List[str]] = None # ZBB.9 (repeatable)
+     followup_required: Optional[str] = None         # ZBB.10
+     referral_made: Optional[str] = None             # ZBB.11
+     additional_notes: Optional[str] = None          # ZBB.12
+     screening_status: Optional[str] = None          # ZBB.13 (P/C)
+     services_recommended: Optional[List[str]] = None # ZBB.14 (repeatable)
+     priority_level: Optional[str] = None            # ZBB.15
+     disposition: Optional[str] = None               # ZBB.16 (D/A/R)
```

**Change:** Added `zbb` field to `ADTMessage` class

```diff
  class ADTMessage:
      # Custom segments
      zaa: Optional[ZAASegment] = None
+     zbb: Optional[ZBBSegment] = None  # NEW in V2.1 - Preadmission Screening
```

**Change:** Updated version header

```diff
- """
- Pryzma State Reporting Engine - Data Models
- """
+ """
+ Pryzma State Reporting Engine - Data Models
+
+ Version: 2.1 (Updated per DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1-20260202)
+ Changes from V1.7:
+   - Added ZBBSegment for Preadmission Screening data
+   - Updated field documentation references
+ """
```

---

### 2. hl7_builder.py

**Change:** Added `ZBBSegment` import

```diff
  from models import (
      ADTMessage, Patient, PatientVisit, Diagnosis, Procedure, Insurance, ZAASegment,
-     MessageType, BatchFile
+     ZBBSegment, MessageType, BatchFile
  )
```

**Change:** Added ZBB segment to message building (CHG-001)

```diff
  def build_message(self, message: ADTMessage) -> str:
      # ... existing segments ...

      if message.zaa:
          segments.append(self._build_zaa(message.zaa))

+     # ZBB - Preadmission Screening (NEW in V2.1, optional)
+     if message.zbb:
+         segments.append(self._build_zbb(message.zbb))
```

**Change:** Added `_build_zbb()` method

```diff
+ def _build_zbb(self, zbb: ZBBSegment) -> str:
+     """
+     Build ZBB (Preadmission Screening) segment - NEW in V2.1
+
+     Document Reference: DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1
+     Sample: ZBB|20251210|freetext|01A|01A|01A|01A|01A|01A|01A~02A|...
+     """
+     # Handle repeatable fields with ~ separator
+     indicators = self.REPEAT_SEP.join(zbb.screening_indicators) if zbb.screening_indicators else ""
+     services = self.REPEAT_SEP.join(zbb.services_recommended) if zbb.services_recommended else ""
+
+     fields = [
+         "ZBB",
+         self._format_date(zbb.screening_date),   # ZBB.1
+         zbb.screening_notes or "",               # ZBB.2
+         zbb.primary_result or "",                # ZBB.3
+         # ... (16 total fields)
+     ]
+     return self._join_fields(fields)
```

---

### 3. rules_engine.py

**Change:** Updated version header

```diff
- """
- Pryzma State Reporting Engine - DBHDS Business Rules Validation
- Implements 70+ validation rules from CSB Data Business Rules V1.7
- """
+ """
+ Pryzma State Reporting Engine - DBHDS Business Rules Validation
+ Implements 70+ validation rules from CSB Data Business Rules V2.1
+
+ Version: 2.1 (Updated per CSB Data Business Rules V2.1.xlsx - 20260202)
+ Changes from V1.7:
+   - Added ZBB segment validation (Preadmission Screening)
+   - Rule #54 REMOVED: Modifier field no longer validated against lookup
+   - Rule #70: Patient Class warning (already implemented)
+   - Rule #71: Diagnosis Type fatal (already implemented)
+   - Updated lookup references for 97A values
+ """
```

**Change:** Added `ZBBSegment` import

```diff
  from models import (
      ADTMessage, Patient, PatientVisit, Diagnosis, Procedure, Insurance, ZAASegment,
-     ValidationError, ErrorSeverity, MessageType
+     ZBBSegment, ValidationError, ErrorSeverity, MessageType
  )
```

**Change:** Added ZBB validation call in `validate()` method

```diff
  def validate(self, message: ADTMessage) -> List[ValidationError]:
      # ... existing validations ...

      if message.zaa:
          errors.extend(self._validate_zaa(message.zaa, message))

+     # ZBB validations (Preadmission Screening - NEW in V2.1)
+     if message.zbb:
+         errors.extend(self._validate_zbb(message.zbb, message))
```

**Change:** Added `_validate_zbb()` method (~110 lines)

```diff
+ def _validate_zbb(self, zbb: ZBBSegment, message: ADTMessage) -> List[ValidationError]:
+     """
+     ZBB custom segment validation rules - NEW in V2.1
+
+     Document Reference: DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1
+     Section: "ZBB - Custom Segment Fields - Preadmission Screening data"
+     """
+     errors = []
+
+     # Rule: Screening Date validation
+     if zbb.screening_date and zbb.screening_date > date.today():
+         errors.append(ValidationError(
+             rule_id="ZBB_0101", field="ZBB.1", segment="ZBB",
+             severity=ErrorSeverity.WARNING,
+             message="Screening Date should not be in the future"
+         ))
+
+     # ... validation for all 16 ZBB fields ...
+
+     # Rule: Screening Status must be P or C
+     if zbb.screening_status and zbb.screening_status not in ['P', 'C']:
+         errors.append(ValidationError(rule_id="ZBB_1301", ...))
+
+     # Rule: Disposition must be D, A, or R
+     if zbb.disposition and zbb.disposition not in ['D', 'A', 'R']:
+         errors.append(ValidationError(rule_id="ZBB_1601", ...))
+
+     return errors
```

---

### 4. dbhds_lookups.json

**Change:** Updated metadata (CHG-005, CHG-006, CHG-007, CHG-008)

```diff
  {
    "_meta": {
-     "version": "1.0",
-     "source": "DBHDS CCS3 Sunset Business Requirements / TEDS Standards",
-     "updated": "2026-01-23"
+     "version": "2.1",
+     "source": "DBHDS CSB Data Business Rules V2.1.xlsx / DBHDS-EDW-Modernization-D10...",
+     "updated": "2026-02-05",
+     "changes": [
+       "V2.1: Added ZBB segment lookups (lkpScreeningStatus, lkpDisposition)",
+       "V1.6: Updated Type of Drug rules - Secondary/Tertiary use 97A instead of 96A",
+       "V1.5: Added 96A, 97A, 98A to lkpAgeAtFirstUse",
+       "V1.5: Added 97A to lkpMethodOfUse and lkpFrequencyOfUse"
+     ]
    },
```

**Change:** Added new lookup tables (CHG-007, CHG-008)

```diff
+   "lkpScreeningStatus": {
+     "_comment": "NEW in V2.1 - ZBB.13 Screening Status",
+     "P": "Pending",
+     "C": "Complete"
+   },
+
+   "lkpDisposition": {
+     "_comment": "NEW in V2.1 - ZBB.16 Disposition",
+     "D": "Discharged",
+     "A": "Admitted",
+     "R": "Referred"
+   }
```

---

## Rules Status After V2.1 Update

| Rule # | Field | Status | Notes |
|--------|-------|--------|-------|
| #54 | Modifier (PR1.16) | **REMOVED** | Per V1.6 - CSBs can submit any values |
| #70 | Patient Class (PV1.2.1) | IMPLEMENTED | Warning if not E/O/I/P/N |
| #71 | Diagnosis Type (DG1.6) | IMPLEMENTED | Fatal if not A/F/W/D |
| NEW | ZBB.1-16 | IMPLEMENTED | All 16 ZBB fields validated |

---

## Generated HL7 Output Comparison

### Before (V1.7) - No ZBB segment
```
MSH|^~\&|NextGen|27A|CSBDX|DBHDS|20260205120000||ADT^A01|12345|P|2.8
EVN||20260205120000|||1001^Smith^John|20260205120000|27A
PID||CONS001|||DOE^JANE||19900115|02A||13A|...
PV1||O||||||||||||||||01B|ENROLL001|...
DG1|1||F3200||20260101|A
PR1|1||99213^^CPT-4||20260205120000|F2|...
IN1|1|PLAN001|INS001||||||||||||04A|...
ZAA|05A|96A|12A|01A|00A|...
```

### After (V2.1) - With ZBB segment
```
MSH|^~\&|NextGen|27A|CSBDX|DBHDS|20260205120000||ADT^A01|12345|P|2.8
EVN||20260205120000|||1001^Smith^John|20260205120000|27A
PID||CONS001|||DOE^JANE||19900115|02A||13A|...
PV1||O||||||||||||||||01B|ENROLL001|...
DG1|1||F3200||20260101|A
PR1|1||99213^^CPT-4||20260205120000|F2|...
IN1|1|PLAN001|INS001||||||||||||04A|...
ZAA|05A|96A|12A|01A|00A|...
ZBB|20260201|Initial screening|01A|02A|01A|02A|02A|02A|01A~02A|01A|01A|Follow-up needed|C|01A~02A|01A|A|
```

---

## Summary Statistics

| Metric | Value |
|--------|-------|
| Files Modified | 4 |
| New Lines of Code | ~250 |
| New Dataclass Fields | 16 (ZBBSegment) |
| New Validation Rules | 10 (ZBB fields) |
| New Lookup Tables | 2 |
| Rules Removed | 1 (#54) |
| Document Sources | 3 |
