# NextGen Stored Procedure ↔ Pryzma SRE Integration Plan

**Prepared for:** Keith
**Date:** February 18, 2026
**Status:** Architecture Proposal — Not Yet Built

---

## 1. Executive Summary

This plan describes a closed-loop integration between NextGen EHR and the Pryzma State Reporting Engine (SRE). A NextGen stored procedure (SP) runs **3 times per day**, extracts patient records, pushes them to Pryzma, and expects back per-record status so it knows what was accepted, rejected, and why — before the next SP run.

The core value proposition: **Pryzma mirrors the state's validation rules**, catching quality issues *before* submission. The state's own rejections become a secondary feedback loop, not the primary one. Unknown/uncollected data codes (97A, 98A) are flagged proactively rather than discovered after submission.

---

## 2. The Full Cycle (3x/Day)

```
 ┌─────────────────────────────────────────────────────────────────────┐
 │                     ONE CYCLE (runs 3x/day)                         │
 │                                                                     │
 │  ┌──────────┐    ┌──────────────┐    ┌──────────────┐               │
 │  │ PHASE 1  │───▶│   PHASE 2    │───▶│   PHASE 3    │               │
 │  │ SP Push  │    │  Preflight   │    │  HL7 Submit  │               │
 │  │ (NextGen)│    │  Validate    │    │  to State    │               │
 │  └──────────┘    └──────────────┘    └──────────────┘               │
 │       │                │                    │                        │
 │       │                ▼                    ▼                        │
 │       │         ┌──────────────┐    ┌──────────────┐                │
 │       │         │   PHASE 4    │    │   PHASE 5    │                │
 │       │         │  Push Errors │    │  ACK/NAK     │                │
 │       │         │  to NextGen  │    │  from State   │               │
 │       │         └──────────────┘    └──────────────┘                │
 │       │                │                    │                        │
 │       │                ▼                    ▼                        │
 │       │         ┌───────────────────────────────┐                   │
 │       │         │         PHASE 6               │                   │
 │       │         │  SP Queries Results API       │                   │
 │       │         │  Writes status back to NextGen│                   │
 │       │         └───────────────────────────────┘                   │
 │       │                       │                                     │
 │       └───────────────────────┘                                     │
 │              Next SP run skips accepted,                            │
 │              retries corrected records                              │
 └─────────────────────────────────────────────────────────────────────┘
```

---

## 3. Phase-by-Phase Design

### Phase 1: NextGen SP Pushes Records to Pryzma

**What happens:** The NextGen stored procedure extracts new/changed patient records and calls Pryzma's existing extract API.

**Existing infrastructure (already built):**
- `POST /api/v1/extract` — receives patient records, authenticates via API key, validates, stores
- `ehr_api_keys` table — maps API key to agency code (e.g., "23A" for Fairfax)
- Customer resolution — agency code → customer → state agency → validation rules

**What the SP sends:**
```
POST /api/v1/extract
Authorization: Bearer <api_key>

{
  "agency_code": "23A",
  "extraction_run_id": "SP-RUN-20260218-080000",
  "records": [
    {
      "determined_msg_type": "A01",
      "consumer_id": "FC-2024-001234",
      "visit_number": "V-2024-5678",
      "first_name": "Jane",
      "last_name": "Smith",
      "date_of_birth": "19850315",
      "gender_code": "02A",
      ...all demographic, visit, ZAA, diagnosis, insurance fields...
    }
  ]
}
```

**What Pryzma returns (already built):**
```json
{
  "success": true,
  "extraction_id": "EXT-23A-20260218080000",
  "total_received": 45,
  "accepted": 40,
  "rejected": 5,
  "records": [
    {
      "consumer_id": "FC-2024-001234",
      "visit_number": "V-2024-5678",
      "status": "accepted",
      "preflight_errors": []
    },
    {
      "consumer_id": "FC-2024-001235",
      "visit_number": "V-2024-5679",
      "status": "rejected",
      "preflight_errors": [
        {
          "field": "gender",
          "code": "REQ-PID-08",
          "message": "Gender code is required",
          "severity": "FATAL"
        }
      ]
    }
  ]
}
```

**SP responsibility after this call:** Write the extraction_id and per-record status into a NextGen tracking table so it knows what it sent and what was immediately rejected at intake.

**Work needed:** Minimal. The extract API already exists and returns per-record accept/reject with error details. The SP just needs to parse the JSON response.

---

### Phase 2: Pryzma Preflight Validation (Mirror the State's Rules)

**What happens:** After records are stored, Pryzma runs its preflight validation engine — which uses the **same business rules the state uses** — to catch quality issues before HL7 generation.

**This is the key insight:** We don't need to wait for the state to reject records. We already have their rules in our `validation_rules` table (31 rules for DBHDS, with code table validation across 24 tables and 226+ coded values). We catch what they would catch.

**Existing infrastructure (already built):**
- `POST /api/pipeline/preflight` — runs validation, generates fix files
- `validation_rules` table — all DBHDS rules, loaded per agency_id
- `agency_code_tables` + `agency_code_values` — all 24 DBHDS code tables
- 12 custom validators (SSN, drug cascades, pregnant/gender cross-check, SMI/SED age rules, etc.)
- Fix file generator (XLSX with dropdowns showing valid values)

**What preflight catches that the state would reject:**
| Issue | Our Rule | State Rule | Example |
|-------|----------|------------|---------|
| Missing required field | REQ-PID-07 | Same | DOB blank |
| Invalid code | CODE-ZAA-07 | Same | Gender = "M" instead of "01A" |
| Unknown/uncollected overuse | Custom threshold | Warning | >15% of records have 97A/98A |
| Drug cascade violation | drug_cascade_* | Same | Primary=None but secondary=Heroin |
| Pregnant male | pregnant_gender | Same | Gender=01A + Pregnant=01A |
| SMI/SED age mismatch | smi_sed_age | Same | Adult (SMI) code on 5-year-old |
| Invalid SSN format | ssn_complex | Same | SSN starts with 000 or 666 |
| Future dates | date validators | Same | Admission date is next month |

**Unknown data quality rule (NEW — needs to be built):**
A new validation rule type that flags when a batch exceeds a configurable threshold of unknown/uncollected codes:
- If >X% of records in a batch have `97A` (Unknown) or `98A` (Not Collected) for a given field, flag the entire batch with a WARNING
- Configurable per field and per customer (some fields naturally have higher unknown rates)
- This addresses the "constant issue" of unknown data percentages

**Work needed:**
- Add unknown-data-percentage threshold rule type (new rule_type in `validation_rules`)
- Add batch-level validation summary to preflight response (already partially there)
- Everything else exists

---

### Phase 3: HL7 Generation and State Submission

**What happens:** Records that pass preflight are built into HL7 v2.8 ADT messages and submitted to DBHDS.

**Existing infrastructure (already built):**
- `POST /api/pipeline` — generates HL7, submits via configured mode (direct API / Mirth / SFTP)
- `HL7Builder` — generates spec-compliant HL7 v2.8 messages (MSH, EVN, PID, PV1, ZAA, ZBB, DG1, IN1, PR1)
- `batches` table — tracks each submission batch
- `hl7_messages` table — tracks each individual message with content and status
- Three submission modes: direct HTTPS, Mirth Connect file drop, SFTP

**Work needed:** None. This pipeline exists and works.

---

### Phase 4: Push Preflight Errors Back to NextGen Clinicians

**What happens:** For records that fail preflight, Pryzma pushes structured error notifications to the NextGen clinician worklist so staff can fix data in the EHR before the next SP run.

**Existing infrastructure (already built):**
- `pushErrorsToNextGen()` in `lib/nextgen-client.ts` — formats and sends errors
- Error payload includes: field name, current value, valid values, error message, priority
- `buildNextGenPayload()` — groups errors by patient/visit
- `getNextGenPushStatus()` — poll for delivery confirmation
- Preflight already queues notifications in `preflight_notifications` table

**What clinicians see in NextGen (pushed payload):**
```json
{
  "preflightId": "PF-20260218-080500",
  "timestamp": "2026-02-18T08:05:00Z",
  "agencyCode": "23A",
  "scheduledSubmission": "2026-02-18T15:00:00Z",
  "totalErrors": 12,
  "fatalErrors": 5,
  "warnings": 7,
  "patients": [
    {
      "consumerId": "FC-2024-001235",
      "patientName": "Doe, John",
      "visitNumber": "V-2024-5679",
      "errors": [
        {
          "field": "gender_code",
          "segment": "PID",
          "currentValue": null,
          "validValues": ["01A", "02A", "97A", "98A"],
          "message": "Gender code is required for state reporting",
          "ruleId": "REQ-PID-08",
          "priority": "FATAL"
        }
      ]
    }
  ]
}
```

**Work needed:**
- Make `agencyCode` dynamic (currently hardcoded to "23A") — minor fix
- Wire the notification processor to actually call `pushErrorsToNextGen()` (the queue exists, the sender exists, the connection between them needs activation)
- Confirm NextGen API endpoint accepts this payload format (coordination with NextGen team)

---

### Phase 5: State ACK/NAK Processing

**What happens:** After HL7 submission, DBHDS returns ACK (accepted) or NAK (rejected with reasons) messages. Pryzma parses these and updates its records.

**Existing infrastructure (already built):**
- `POST /api/ack/process` — receives and processes ACK files
- `parseAckMessage()` / `parseAckBatch()` — HL7 ACK/NAK parser
- ERR segment decoder (extracts: error location, HL7 code, severity, DBHDS rule code, message)
- `categorizeError()` — assigns category (invalid_code, missing_field, format_error, etc.)
- `generateFixSuggestion()` — human-readable fix guidance
- Updates: `hl7_messages` status, creates `hl7_ack` rows, creates `rejection_queue` entries
- All in a transaction (atomic state update)

**ACK codes from DBHDS:**
| Code | Meaning | Action |
|------|---------|--------|
| AA | Application Accept | Mark message accepted, done |
| AE | Application Error | Data error — add to rejection queue, can retry after fix |
| AR | Application Reject | Fatal error — add to rejection queue, needs investigation |

**What Pryzma stores per NAK:**
- Error segment + field location (e.g., PID.8 = gender)
- HL7 error code (101=required, 103=invalid value, 207=app error)
- Severity (Fatal/Warning/Info)
- DBHDS rule code (from detailed message)
- Suggested fix
- Mapped to patient + visit for tracking

**State warnings:** DBHDS also sends warnings (severity=W) in ACK messages. These are stored in the rejection queue with lower priority but ARE tracked. This is how we capture the state's quality feedback even for accepted records.

**Work needed:** None for core ACK processing. See Phase 6 for the new results API.

---

### Phase 6: SP Queries Results + Writes Back to NextGen (BUILT)

**What happens:** Before the next SP run, the wrapper script calls Pryzma's submission status API to get the state of everything that's been sent — combining submission status and state ACK/NAK results. The wrapper writes status back to NextGen custom fields so clinicians see it, then SP1 uses the same data to determine what to export.

**This is now built.** See migration `007_submission_status_view.sql` and `app/api/v1/submission-status/route.ts`.

**Architecture simplification (2026-02-23):** This is a single read from Pryzma that serves two purposes:
1. **Write status to NextGen** — clinicians see Accepted/Rejected/Pending in their custom fields
2. **Determine export delta** — SP1 knows what's accepted (skip), rejected (re-send if fixed), or never sent (new)

Keith's SP reads this FIRST, writes status to NextGen, then exports the delta. One SP, one read, both directions.

#### Built API: `GET /api/v1/submission-status`

```
GET /api/v1/submission-status?since=2026-02-18T00:00:00Z
X-API-Key: fairfax-23a-demo-key-2026

-- Filter by status --
GET /api/v1/submission-status?status=rejected

-- CSV format for easy SP consumption --
GET /api/v1/submission-status?since=2026-02-18T00:00:00Z&format=csv
```

**Response (JSON — default):**
```json
{
  "agency_code": "23A",
  "record_count": 4,
  "as_of": "2026-02-23T14:30:00Z",
  "since": "2026-02-18T00:00:00Z",
  "records": [
    {
      "consumer_id": "FC-2024-001234",
      "visit_number": "V-2024-5678",
      "message_type": "A01",
      "admission_date": "2026-02-10",
      "discharge_date": null,
      "status": "accepted",
      "last_sent_at": "2026-02-18T15:00:00Z",
      "ack_received_at": "2026-02-18T15:00:05Z",
      "error_summary": null,
      "open_error_count": 0,
      "visit_updated_at": "2026-02-18T08:00:00Z",
      "updated_since": "2026-02-18T15:00:05Z",
      "message_control_id": "MSG-20260218-150000-001"
    },
    {
      "consumer_id": "FC-2024-001240",
      "visit_number": "V-2024-5685",
      "message_type": "A08",
      "admission_date": "2026-01-15",
      "discharge_date": null,
      "status": "rejected",
      "last_sent_at": "2026-02-18T15:00:00Z",
      "ack_received_at": "2026-02-18T15:02:00Z",
      "error_summary": "ZAA.6: Primary drug code 20A is not a valid value",
      "open_error_count": 1,
      "visit_updated_at": "2026-02-18T08:00:00Z",
      "updated_since": "2026-02-18T15:02:00Z",
      "message_control_id": "MSG-20260218-150000-006"
    },
    {
      "consumer_id": "FC-2024-001242",
      "visit_number": "V-2024-5690",
      "message_type": "A01",
      "admission_date": "2026-02-18",
      "discharge_date": null,
      "status": "pending",
      "last_sent_at": "2026-02-18T15:00:00Z",
      "ack_received_at": null,
      "error_summary": null,
      "open_error_count": 0,
      "visit_updated_at": "2026-02-18T08:00:00Z",
      "updated_since": "2026-02-18T15:00:00Z",
      "message_control_id": "MSG-20260218-150000-008"
    },
    {
      "consumer_id": "FC-2024-001250",
      "visit_number": "V-2024-5700",
      "message_type": "A01",
      "admission_date": "2026-02-20",
      "discharge_date": null,
      "status": "never_sent",
      "last_sent_at": null,
      "ack_received_at": null,
      "error_summary": null,
      "open_error_count": 0,
      "visit_updated_at": "2026-02-20T10:00:00Z",
      "updated_since": "2026-02-20T10:00:00Z",
      "message_control_id": null
    }
  ]
}
```

**CSV format** (add `&format=csv`) — easier for SP consumption via `bcp` or `OPENROWSET`:
```
consumer_id,visit_number,message_type,admission_date,discharge_date,status,last_sent_at,ack_received_at,error_summary,open_error_count,updated_since,message_control_id
FC-2024-001234,V-2024-5678,A01,2026-02-10,,accepted,2026-02-18T15:00:00Z,2026-02-18T15:00:05Z,,0,2026-02-18T15:00:05Z,MSG-20260218-150000-001
FC-2024-001240,V-2024-5685,A08,2026-01-15,,rejected,2026-02-18T15:00:00Z,2026-02-18T15:02:00Z,"ZAA.6: Primary drug code 20A is not valid",1,2026-02-18T15:02:00Z,MSG-20260218-150000-006
```

**Backed by a PostgreSQL view (`submission_status`)** that joins `patients → patient_visits → hl7_messages → rejection_queue`. The view uses `LATERAL JOIN` to get only the latest submission per visit. See `database/migrations/007_submission_status_view.sql`.
```

**Status lifecycle for each record:**

```
  SP sends record
       │
       ▼
  ┌─────────────────┐
  │ rejected_by_     │──── FATAL preflight error ──▶ SP marks in NextGen
  │ pryzma           │                                "Fix required"
  └─────────────────┘
       │ (passed)
       ▼
  ┌─────────────────┐
  │ submitted        │──── HL7 sent to state
  └─────────────────┘
       │
       ├──▶ accepted_by_state (AA) ──▶ SP marks in NextGen "Accepted"
       │
       ├──▶ rejected_by_state (AE/AR) ──▶ SP marks in NextGen
       │                                   "State rejected: <reason>"
       │
       └──▶ pending_state_response ──▶ SP skips (wait for next cycle)
```

#### What the Wrapper Script Does With This Data (One Read, Two Uses)

**Use 1: Write status to NextGen custom data collection fields**

The wrapper reads the JSON/CSV, then updates a custom field per patient/visit in NextGen so all 250 clinicians can see submission status where they work — no separate dashboard.

```
NextGen custom field: "State Report Status"
  - (blank)                    → never sent
  - Pending                    → sent, waiting on state ACK
  - Accepted                   → state confirmed receipt
  - Rejected: [error_summary]  → fix needed in NextGen
```

**Use 2: Feed SP1's export delta logic**

The wrapper writes the same data to the local `sre_submission_status` table. SP1 reads it at the start of the next run:

```sql
-- SP1's export logic (what to send this cycle)
SELECT p.*
FROM patient_data p
LEFT JOIN sre_submission_status ss
  ON ss.consumer_id = p.consumer_id
  AND ss.enrollment_id = p.enrollment_id
WHERE
  -- New records (never sent)
  ss.id IS NULL
  OR
  -- Rejected AND clinician fixed it (modified since last submission)
  (ss.ack_code IN ('AR', 'AE')
   AND p.modify_timestamp > ss.submitted_at)
  -- Note: skip accepted (AA) and pending (NULL ack_code)
```

**This is one SP, one scheduled job, one read from Pryzma, both directions handled.**

---

## 4. Unknown Data Quality Rules

This is a specific concern: too many records with `97A` (Unknown) and `98A` (Not Collected) codes. The state tracks this and it affects data quality metrics.

### Current State
Our validation engine already checks that codes are valid (e.g., gender must be 01A/02A/97A/98A). But it does NOT flag when too many records use 97A/98A — those are technically valid codes.

### Proposed: Batch-Level Quality Thresholds

Add a new rule type: `quality_threshold`

```
validation_rules row:
  rule_code: 'QT-ZAA-07'
  rule_type: 'quality_threshold'
  field_name: 'primary_drug'
  severity: 'WARNING'
  description: 'Primary drug unknown/uncollected rate exceeds threshold'
  condition_json: {
    "threshold_percent": 15,
    "flagged_codes": ["97A", "98A"],
    "scope": "batch"
  }
```

**How it works:**
- During preflight, after individual record validation, run batch-level analysis
- Count records using 97A/98A per field
- If any field exceeds threshold → WARNING on the batch summary
- Push this to NextGen as a batch-level alert (not per-record)

**Configurable per customer:** Some sites may have legitimate reasons for higher unknown rates on certain fields. The threshold is set per rule, per agency.

**Fields most commonly affected:**
- `primary_drug` / `secondary_drug` / `tertiary_drug` — clinicians skip substance use fields
- `employment` — often left as unknown
- `referral_source` — frequently not collected at intake
- `hispanic_origin` — patients decline to answer

---

## 5. Rule Parity with the State

### Goal: Match DBHDS Validation Exactly

"Aren't we just doing exactly what the state does but in our system?"

**Yes.** Our `validation_rules` table should mirror DBHDS's rules 1:1. Here's the current status:

| Rule Category | Our Rules | DBHDS Rules | Gap |
|--------------|-----------|-------------|-----|
| Required fields | 15 | ~15 | Covered |
| Code table validation | 24 tables, 226+ codes | Same tables | Need to verify code values match state's current published list |
| Date logic | 4 rules | ~6 | May need: discharge >= admission, DOB not future by >1 day |
| Cross-field | 4 validators | ~8 | Need to audit DBHDS spec for all cross-field rules |
| Format/length | 3 rules | ~5 | Need SSN length, zip format, phone format |
| Custom business logic | 4 validators | Unknown | Need DBHDS rule documentation |

### Action Items for Rule Parity
1. **Obtain DBHDS's current validation rule set** — they publish this in their spec document. Our rules come from spec v1.8; we need to verify against v2.1.
2. **Compare code tables** — export their published code values vs. our `agency_code_values`. Flag any discrepancies.
3. **Add missing cross-field rules** — DBHDS likely has rules we haven't implemented yet (e.g., discharge-related validations only on A03, admission fields required only on A01).
4. **Test with known-good and known-bad records** — submit test batches where we know the expected state response, compare our preflight to actual state result.

### Ongoing Sync Process
When DBHDS updates their spec (they do this periodically):
1. Compare new spec rules against our `validation_rules` table
2. INSERT/UPDATE rules via admin endpoint or seed script
3. Update code values if any changed
4. No code deploy needed — rules are database-driven

---

## 6. Timing and Schedule

### 3x/Day SP Run Schedule (Example)

| Time | Phase | What Happens |
|------|-------|------------|
| **8:00 AM** | SP Run #1 | SP extracts overnight changes, pushes to Pryzma |
| 8:05 AM | Preflight | Pryzma validates all new records |
| 8:10 AM | Error Push | Pryzma pushes errors to NextGen clinician worklist |
| 8:10 – 11:59 AM | Clinician Fix Window | Staff fix data in NextGen |
| **12:00 PM** | SP Run #2 | SP pushes corrected records + new records since 8 AM |
| 12:05 PM | Preflight | Validate new batch |
| 12:10 PM | Error Push | Push new errors |
| 12:10 – 3:00 PM | Fix Window | Staff fix remaining issues |
| **3:00 PM** | HL7 Submission | Pryzma generates HL7, submits to DBHDS |
| 3:00 – 5:00 PM | State Processing | DBHDS processes, returns ACK/NAK |
| **4:00 PM** | SP Run #3 | SP queries results API, writes status to NextGen tracking table |
| 4:05 PM | Error Push | Push any state NAK errors to clinician worklist |
| Next morning | SP Run #1 | Picks up any remaining fixes + new overnight data |

**Note:** Exact times TBD based on DBHDS submission windows and NextGen SP scheduling. The pattern is: push → validate → fix window → submit → get results → push results back.

---

## 7. What Exists vs. What Needs to Be Built

### Already Built and Working

| Component | Status | Notes |
|-----------|--------|-------|
| Extract API (`POST /api/v1/extract`) | Done | Receives records, validates, stores |
| API key auth + customer resolution | Done | Agency code → customer → agency → rules |
| DB-driven validation engine | Done | 31 rules, 24 code tables, 12 custom validators |
| Preflight pipeline | Done | Validates, generates fix files (XLSX) |
| HL7 v2.8 builder | Done | Generates compliant ADT messages |
| Pipeline submission (3 modes) | Done | Direct API / Mirth / SFTP |
| ACK/NAK parser | Done | Parses all HL7 ACK codes + ERR segments |
| ACK processor | Done | Updates messages, creates rejection queue entries |
| Rejection queue + tracking | Done | Per-record error tracking with fix workflow |
| NextGen error push client | Done | Formats + sends errors to clinician worklist |
| Fix file generator (XLSX) | Done | Color-coded, with valid-value dropdowns |
| Field metadata / lineage system | Done | End-to-end field mapping (EHR → Pryzma → State) |
| Multi-agency support | Done | All config is DB-driven, no hardcoded agencies |

### Needs to Be Built

| Component | Effort | Description |
|-----------|--------|-------------|
| **Results API** (`GET /api/v1/extraction-results`) | Medium | New endpoint combining preflight + submission + ACK status per record. Queries across `ehr_extractions`, `hl7_messages`, `hl7_ack`, `rejection_queue`. |
| **Unknown data threshold rules** | Small | New `quality_threshold` rule type in validation engine. Batch-level aggregation of 97A/98A usage. |
| **Notification processor activation** | Small | Wire preflight notification queue to actually call `pushErrorsToNextGen()`. The queue and the sender both exist; they need to be connected. |
| **Dynamic agency code in NextGen push** | Trivial | Remove hardcoded "23A" in `buildNextGenPayload()`, pass from customer context. |
| **State NAK → NextGen push** | Small | When ACK processor creates rejection queue entries from state NAKs, also push those errors to NextGen (same mechanism as preflight push, different error_source). |
| **DBHDS rule parity audit** | Medium | Compare our rules against DBHDS spec v2.1. Data-only changes (INSERT/UPDATE in `validation_rules`), no code changes. |
| **NextGen SP (on NextGen side)** | NextGen Team | The stored procedure itself — data extraction query, HTTP calls to Pryzma APIs, tracking table management, result write-back. |

### Not Needed (Already Covered)

| Concern | Why It's Covered |
|---------|-----------------|
| "How does the SP know what it sent?" | Extract API returns `extraction_id` + per-record status |
| "How do we track fixes?" | Rejection queue tracks status (pending → fixed), fix file provides clinician workflow |
| "How do we get state feedback back?" | ACK processor already parses NAKs into rejection queue with field-level detail |
| "How do we push errors to clinicians?" | NextGen push client already built, just needs activation |
| "How do we handle multiple agencies?" | All config is DB-driven — add rows, no code changes |

---

## 8. Data Flow Diagram (Complete)

```
 NextGen SQL Server                    Pryzma SRE                        DBHDS
 ─────────────────                    ──────────                        ─────
       │                                  │                               │
  SP runs 3x/day                          │                               │
       │                                  │                               │
       ├──POST /api/v1/extract───────────▶│                               │
       │   (patient records)              │                               │
       │                                  ├── Validate (preflight)        │
       │                                  │   - Required fields           │
       │                                  │   - Code table lookups        │
       │                                  │   - Cross-field rules         │
       │                                  │   - Unknown data thresholds   │
       │◀──extraction_id + status────────│                               │
       │   (accepted/rejected per record) │                               │
       │                                  │                               │
       │                                  ├── Push errors to NextGen ────▶│ (clinician worklist)
       │                                  │   (FATAL + WARNING)           │
       │                                  │                               │
       │       ╔═══════════════════╗      │                               │
       │       ║ CLINICIAN FIX     ║      │                               │
       │       ║ WINDOW            ║      │                               │
       │       ╚═══════════════════╝      │                               │
       │                                  │                               │
  SP sends fixes                          │                               │
       ├──POST /api/v1/extract───────────▶│                               │
       │   (corrected records)            │                               │
       │                                  │                               │
       │                                  ├── Generate HL7 v2.8 ─────────▶│
       │                                  │   (accepted records only)      │
       │                                  │                               │
       │                                  │◀── ACK/NAK ──────────────────│
       │                                  │   (AA=accept, AE=error,       │
       │                                  │    AR=reject, warnings)        │
       │                                  │                               │
       │                                  ├── Parse ACK/NAK               │
       │                                  │   - Update message status     │
       │                                  │   - Create rejection entries  │
       │                                  │   - Push NAK errors to NextGen│
       │                                  │                               │
       ├──GET /api/v1/extraction-results─▶│                               │
       │   (query by extraction_id)       │                               │
       │◀──per-record status─────────────│                               │
       │   (preflight + submission + ACK) │                               │
       │                                  │                               │
  SP writes to                            │                               │
  NextGen tracking table                  │                               │
       │                                  │                               │
  ─ ─ ─ ─ NEXT CYCLE ─ ─ ─ ─             │                               │
       │                                  │                               │
  SP skips accepted,                      │                               │
  retries fixed records                   │                               │
```

---

## 9. Risk / Open Questions

| # | Question | Impact | Who Decides |
|---|----------|--------|-------------|
| 1 | What exact NextGen API endpoint accepts the error push payload? Need to confirm format with NextGen team. | Blocks Phase 4 | NextGen team |
| 2 | Can the NextGen SP make HTTP calls directly (CLR/OLE)? Or do we need middleware? | Affects SP design | NextGen DBA |
| 3 | What are the exact DBHDS submission windows? Does 3x/day align with their processing schedule? | Timing | DBHDS liaison |
| 4 | Do we have DBHDS spec v2.1 validation rules documented? Need for rule parity audit. | Accuracy | Compliance |
| 5 | Should the NextGen tracking table live in NextGen's DB or in a shared staging DB? | Architecture | Keith |
| 6 | How does the SP detect that a clinician has "fixed" a record in NextGen? Modified date? Audit trail? Status field? | SP logic | NextGen team |
| 7 | What's the SLA for DBHDS ACK responses? If they're slow, the 3rd SP run may not have results yet. | Timing | DBHDS liaison |
| 8 | Should Pryzma hold records below quality thresholds (don't submit) or submit with warnings? | Policy | Keith / Compliance |

---

## 10. Summary

The architecture for this integration is largely in place. The extract API, validation engine, HL7 builder, ACK processor, rejection queue, and NextGen push client all exist and work. The main new work is:

1. ~~**Results API**~~ **DONE** — `GET /api/v1/submission-status` built with JSON + CSV output, backed by `submission_status` DB view (migration 007)
2. **Unknown data quality thresholds** — new rule type for batch-level quality checks
3. **Activation of the notification pipeline** — connecting existing components
4. **DBHDS rule parity audit** — ensuring our rules match the state's exactly
5. **NextGen SP** — the stored procedure itself (NextGen team's responsibility)

The design principle throughout: **catch what the state would catch, before the state sees it.** The SRE becomes a quality gate that mirrors the state's rules engine, with the added capability of pushing actionable errors directly to clinicians in their EHR workflow.

---

## 11. CRITICAL: ZBB Field Corrections (2026-02-23)

**The ZBB field definitions in this document and in `SP1_ARCHITECTURE_ROADMAP_FOR_KEITH.md` are based on an early draft and DO NOT match the actual DBHDS V2.1 spec (dated 2026-02-02).** The staging table column names and descriptions need to be corrected before Keith builds the UDF extraction queries.

### ZBB Field Mapping — Corrected per V2.1 Spec

| Position | Old (Wrong) | Correct per V2.1 | Type | R/O |
|----------|-------------|-------------------|------|-----|
| ZBB.1 | Screening Date | Screening Date | Date | **R** |
| ZBB.2 | Screening Notes (free text) | Screening **Location** (free text) | VARCHAR | **R** |
| ZBB.3 | Primary Screening Result | **Referral Source** (lkpReferral) | VARCHAR(5) | **R** |
| ZBB.4 | Secondary Screening Result | **Evaluating CSB** (lkpAgency) | VARCHAR(5) | **R** |
| ZBB.5 | MH Screening (lkpYESNO) | **CSB of Residence** (lkpAgency) | VARCHAR(5) | O |
| ZBB.6 | SU Screening (lkpYESNO) | **CSB Contacted** (lkpYESNO) | VARCHAR(5) | O |
| ZBB.7 | DD Screening (lkpYESNO) | **REACH Program Contacted** (lkpYESNO) | VARCHAR(5) | **R** |
| ZBB.8 | Crisis Screening (lkpYESNO) | **ECO** (lkpECO: 01A/02A/03A) | VARCHAR(5) | **R** |
| ZBB.9 | Screening Indicators (tilde-sep) | **Disposition** (lkpDisposition, multiselect ~) | VARCHAR(200) | **R** |
| ZBB.10 | Followup Required (lkpYESNO) | **Currently in Treatment** (lkpYESNO) | VARCHAR(5) | O |
| ZBB.11 | Referral Made (lkpYESNO) | **History of Treatment** (lkpYESNO) | VARCHAR(5) | O |
| ZBB.12 | Additional Notes (free text) | **Diagnosis from Pre-screener** (ICD-10 free text) | VARCHAR | O |
| ZBB.13 | Screening Status (P/C) | **Diagnosis Type** (P=Provisional / H=Historical) | VARCHAR(1) | O |
| ZBB.14 | Services Recommended (tilde-sep) | **Symptoms** (lkpSymptoms, multiselect ~) | VARCHAR(200) | O |
| ZBB.15 | Priority Level (code) | **Capacity** (lkpYESNO) | VARCHAR(5) | O |
| ZBB.16 | Disposition (D/A/R) | **Transaction Type** (A=Add / C=Change / D=Delete) | VARCHAR(1) | **R** |

### New Lookup Tables Required

These are new in V2.1 and not yet in Pryzma's `agency_code_values`:

| Lookup | Values |
|--------|--------|
| **lkpECO** | 01A (No ECO), 02A (Magistrate Issued), 03A (Law Enforcement Initiated) |
| **lkpDisposition** | 01A (Release), 02A (Referral) — multiselect with `~` separator |
| **lkpSymptoms** | 01A (High Anxiety/Stress), 02A (Hopelessness) — additional values TBD from DBHDS |

### Action Required

1. **Keith:** Update `sre_staging` table ZBB column names and types in both docs
2. **Keith:** Confirm which NextGen UDF tables hold preadmission screening data matching these corrected field definitions
3. **Thadd:** Add lkpECO, lkpDisposition, lkpSymptoms to `agency_code_tables` + `agency_code_values`
4. **Thadd:** Update Pryzma's HL7 builder ZBB segment to match corrected field positions
5. **Thadd:** Update `SPEC_COMPLIANCE.md` ZBB section to reflect corrected field names
