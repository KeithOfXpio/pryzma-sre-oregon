# Pryzma SRE: Document-to-Code Transformation System

## How New State Documents Drive Code Changes

This document demonstrates how the Pryzma State Reporting Engine adapts when new Virginia DBHDS specifications are released.

---

## Transformation Flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    STATE DOCUMENT RELEASED                               │
│  DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1-20260202.docx │
│  CSB Data Business Rules V2.1.xlsx                                       │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    DOCUMENT ANALYSIS PHASE                               │
│  1. Extract new/changed segments (e.g., ZBB Preadmission Screening)     │
│  2. Identify rule changes (Version History tab in Excel)                 │
│  3. Map lookup table updates (96A→97A changes)                          │
│  4. Note removed validations (Rule #54 Modifier)                         │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    CODE TRANSFORMATION MAPPING                           │
│                                                                          │
│  Document Section              →  Code File             →  Change Type   │
│  ──────────────────────────────────────────────────────────────────────  │
│  "ZBB - Custom Segment Fields" →  models.py             →  New dataclass │
│  "ZBB Sample Message"          →  hl7_builder.py        →  New builder   │
│  "Business Rules V2.1"         →  rules_engine.py       →  New validator │
│  "Lookup Tables"               →  dbhds_lookups.json    →  New entries   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## V2.1 Changes Applied

### 1. New ZBB Segment (Preadmission Screening)

**Document Source:** Interface Design v2.1, Section "ZBB - Custom Segment Fields"

| Doc Field | Doc Sample | Code Location | Implementation |
|-----------|------------|---------------|----------------|
| ZBB.1 | 20251210 | `models.py:137` | `screening_date: Optional[date]` |
| ZBB.2 | freetext | `models.py:140` | `screening_notes: Optional[str]` |
| ZBB.3-8 | 01A | `models.py:143-158` | Lookup-validated fields |
| ZBB.9 | 01A~02A | `models.py:161` | `screening_indicators: Optional[List[str]]` |
| ZBB.13 | P | `models.py:173` | `screening_status: Optional[str]` |
| ZBB.16 | D | `models.py:183` | `disposition: Optional[str]` |

**HL7 Output:** `ZBB|20251210|notes|01A|01A|01A|01A|01A|01A|01A~02A|01A|01A|notes|P|01A~02A|01A|D|`

### 2. Business Rules Version History Changes

**Document Source:** CSB Data Business Rules V2.1.xlsx, "Version History" tab

| Version | Rule Change | Code Impact |
|---------|-------------|-------------|
| V1.3 | Rule #55 Service Modality now validates against lkpServiceMod | Already in `rules_engine.py:561-570` |
| V1.4 | Removed Fatal errors for Medicaid number | Downgrade to WARNING only |
| V1.5 | Added 97A to Age at First Use fields | Update `lkpAgeAtFirstUse` |
| V1.6 | **Removed Rule #54** - Modifier no longer validated | Remove validation code |
| V1.6 | Added Rule #70 - Patient Class (E,O,I,P,N) | Already in `rules_engine.py:411-419` |
| V1.6 | Added Rule #71 - Diagnosis Type (A,F,W,D) | Already in `rules_engine.py:518-527` |
| V2.1 | Added ZBB segment | New segment implementation |

### 3. Lookup Table Updates

**Document Source:** CSB Data Business Rules V2.1.xlsx, cross-referenced with Interface Design

```json
// NEW in V2.1
"lkpScreeningStatus": { "P": "Pending", "C": "Complete" }
"lkpDisposition": { "D": "Discharged", "A": "Admitted", "R": "Referred" }

// Updated per V1.5/V1.6
"lkpAgeAtFirstUse": { ..., "96A": "Not Applicable", "97A": "Unknown", "98A": "Not Collected" }
```

---

## How the System Surfaces Changes

### Step 1: Document Ingestion
When a new state document is uploaded, the system:
1. Extracts text/tables from .docx and .xlsx files
2. Parses HL7 segment definitions and sample messages
3. Identifies lookup table references

### Step 2: Diff Analysis
Compare against existing implementation:
```
EXISTING (V1.7)                    NEW (V2.1)
─────────────────────────────────────────────────────────
Segments: MSH,EVN,PID,PV1,        Segments: MSH,EVN,PID,PV1,
          DG1,PR1,IN1,ZAA                   DG1,PR1,IN1,ZAA,ZBB  ← NEW

Rule #54: Modifier validation     Rule #54: REMOVED
Rule #70: Not present             Rule #70: Patient Class (Warning)
Rule #71: Not present             Rule #71: Diagnosis Type (Fatal)
```

### Step 3: Change Mapping
Each document change maps to specific code files:

| Change Type | Document Location | Code File | Action |
|-------------|-------------------|-----------|--------|
| New Segment | Interface Design "ZBB Section" | `models.py` | Add dataclass |
| | | `hl7_builder.py` | Add `_build_zbb()` |
| | | `rules_engine.py` | Add `_validate_zbb()` |
| Rule Removed | Version History "V1.6" | `rules_engine.py` | Remove validation |
| New Lookup | Interface Design table | `dbhds_lookups.json` | Add entries |
| Rule Added | Business Rules tab | `rules_engine.py` | Add validation method |

---

## Files Modified for V2.1 Update

```
pryzma-sre-poc/
├── src/
│   ├── models.py           ✓ Added ZBBSegment dataclass (lines 128-183)
│   ├── hl7_builder.py      ✓ Added _build_zbb() method (lines 351-388)
│   ├── rules_engine.py     ✓ Added _validate_zbb() method (lines 805-918)
│   ├── data_loader.py      (may need ZBB field mapping)
│   └── main.py             (no changes needed)
└── data/lookups/
    └── dbhds_lookups.json  ✓ Added lkpScreeningStatus, lkpDisposition
```

---

## Validation: Document ↔ Code Traceability

Every code element traces back to the source document:

```python
# models.py - ZBBSegment
@dataclass
class ZBBSegment:
    """
    Custom ZBB segment - Preadmission Screening data (NEW in V2.1)
    Source: DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1

    Document Reference: "ZBB - Custom Segment Fields - Preadmission Screening data"
    Sample: ZBB|20251210|freetext|01A|01A|01A|01A|01A|01A|01A~02A|...
    """
```

```python
# rules_engine.py - _validate_zbb()
def _validate_zbb(self, zbb: ZBBSegment, message: ADTMessage):
    """
    ZBB custom segment validation rules - NEW in V2.1

    Document Reference: DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.1
    Section: "ZBB - Custom Segment Fields - Preadmission Screening data"
    """
```

---

## Future Document Updates

When the next version (e.g., V2.2) is released:

1. **Upload** the new documents to the project folder
2. **Analyze** using the same process:
   - Check Version History for rule changes
   - Scan for new segment definitions
   - Compare lookup tables
3. **Map** changes to code files
4. **Implement** following the established patterns
5. **Document** with source references

This ensures the system remains compliant with Virginia DBHDS requirements as they evolve.
