# NextGen Design by Contract — Architecture Schematic

## Context for NotebookLM

Create a whiteboard-ready architecture schematic for the Pryzma State Reporting Engine (Fairfax VA / DBHDS). This is for Damon and Simon at NextGen to iterate on. The architecture is changing from stored-procedure-based data extraction to API-based "design by contract."

## The Problem Being Solved

Fairfax-Falls Church CSB uses NextGen EHR. They must submit behavioral health data to Virginia DBHDS (Department of Behavioral Health and Developmental Services) via HL7 v2.8 ADT messages. Pryzma SRE is the middleware that validates, transforms, and submits data to the state.

## Old Architecture (SP-Based)

```
NextGen SQL Server
  └── T-SQL Stored Procedure (we maintain)
        └── Reads from UDF tables, Person, Demographics, Programs
              └── Writes to Mirth staging table
                    └── Mirth Integration Engine
                          └── POSTs to Pryzma /api/v1/extract
                                └── Pryzma validates, builds HL7, submits to DBHDS
```

Problems:
- SP breaks when NextGen upgrades or changes schema
- We maintain code running on THEIR database server
- No contract — we're coupled to internal table structures
- Schema changes are invisible until the SP fails

## New Architecture (Design by Contract)

```
NextGen Internal Systems
  ├── Person / Demographics
  ├── Programs / Encounters
  ├── UDF Templates (State Reporting)
  ├── Diagnoses
  └── Insurance
        │
        ▼
┌─────────────────────────────────────┐
│  NextGen API Layer (THEY OWN THIS)  │
│                                     │
│  Contract: defined payload schema   │
│  - Patient demographics             │
│  - Visit/episode data               │
│  - Behavioral health fields (ZAA)   │
│  - Diagnoses (DG1)                  │
│  - Insurance (IN1)                  │
│  - Services (PR1)                   │
│                                     │
│  Trigger: on clinical event or      │
│  scheduled (weekly full book)       │
└──────────────┬──────────────────────┘
               │
               │  Two delivery options:
               │
    ┌──────────┼──────────────┐
    │          │              │
    ▼          ▼              ▼
  W3C       Mirth         Direct
 Webhook   Channel       API Push
    │          │              │
    └──────────┼──────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│     Pryzma SRE (WE OWN THIS)       │
│                                     │
│  POST /api/v1/extract               │
│  - Accepts the contract payload     │
│  - Validates against DBHDS rules    │
│  - Stores in Pryzma DB              │
│  - Computes data hash (change det.) │
│  - Tracks submission status          │
│                                     │
│  POST /api/pipeline                 │
│  - Builds HL7 v2.8 ADT messages    │
│  - MSH, EVN, PID, PV1, ZAA, ZBB   │
│  - DG1, IN1, PR1 segments          │
│  - Submits to DBHDS API            │
│  - Chunked at 15 msgs per call     │
│                                     │
│  POST /api/webhook/dbhds            │
│  - Receives ACK/NAK from DBHDS     │
│  - Updates submission status         │
│  - Populates rejection queue         │
│                                     │
│  Feedback Loop:                     │
│  - Errors → NextGen API (push back) │
│  - Or → Mirth → NextGen feedback    │
│  - Clinician sees in worklist       │
│  - Fix in NextGen → next cycle      │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│      DBHDS (STATE OWNS THIS)        │
│                                     │
│  - Receives HL7 v2.8 ADT           │
│  - Validates against EDW rules      │
│  - Returns AA/AE/AR per message     │
│  - Webhook notification when done   │
│  - Auth: Cognito OAuth2             │
│  - Test code: 101A                  │
│  - Production code: 23A             │
└─────────────────────────────────────┘
```

## The Contract Boundary

This is the key concept for Damon/Simon. The CONTRACT is the payload schema between NextGen and Pryzma:

```json
{
  "agency_code": "101A",
  "records": [{
    // PID - Patient
    "consumer_id": "...",
    "first_name": "...",
    "last_name": "...",
    "date_of_birth": "YYYYMMDD",
    "gender_code": "01A",
    "race_code": "04A",
    ...

    // PV1 - Visit
    "visit_number": "...",
    "admission_date": "YYYYMMDD",
    "discharge_date": "YYYYMMDD",
    "message_type": "A01|A03|A05|A08",
    ...

    // ZAA - Behavioral Health (60 fields)
    "zaa_type_of_residence": "01B",
    "zaa_employment_status": "01A",
    "zaa_drug_type_primary": "02A",
    ...

    // DG1 - Diagnoses
    "diagnoses": [{"code": "F10.20", ...}],

    // IN1 - Insurance
    "insurances": [{"plan_id": "...", ...}],

    // PR1 - Services
    "services": [{"code": "90834", ...}]
  }]
}
```

NextGen is responsible for:
1. Collecting data from clinicians (templates, forms)
2. Mapping internal fields to the contract schema
3. Delivering the payload on schedule or on event
4. Consuming feedback (rejected records, errors)

Pryzma is responsible for:
1. Validating against state business rules
2. Transforming to HL7 v2.8 format
3. Submitting to DBHDS
4. Processing ACK/NAK responses
5. Routing errors back to NextGen

## Feedback Loop (Errors Back to NextGen)

```
DBHDS rejects record
        │
        ▼
Pryzma parses ACK/NAK
        │
        ▼
Rejection queue populated
  - consumer_id
  - field_name
  - error_message
  - severity (fatal/warning)
        │
        ▼
Push to NextGen via:
  Option A: NextGen Enterprise API (direct)
  Option B: Mirth → feedback table → NextGen reads
  Option C: W3C Webhook to NextGen endpoint
        │
        ▼
Clinician sees error in NextGen worklist
        │
        ▼
Clinician fixes data in NextGen
        │
        ▼
NextGen API fires on next cycle
        │
        ▼
Pryzma detects hash change → marks as "fixed"
        │
        ▼
Corrections-only file generated (only fixed records)
        │
        ▼
Submit to DBHDS → accepted
```

## Submission Cadence — Event-Driven + 4x Daily Batching

DBHDS processes submissions continuously. Fairfax generates up to **3,000 messages per day**.

### Event Triggers in NextGen

These clinical events should fire the webhook to Pryzma:

| Event | ADT Type | Trigger |
|-------|----------|---------|
| Note signed on eligible encounter (CPT/HCPCS/NSC) | A01 or A08 | Clinician signs/completes note |
| Program enrollment created | A01 | Client enrolled in a program |
| Program status changed | A08 | Any data update on active client |
| Discharge form completed | A03 | Client discharged from program |
| Preadmission screening completed | A05 | Pre-admit assessment done |

### Flow: Event → Queue → Batch → Submit

```
Throughout the day:
  NextGen clinical event fires
        │
        ▼
  NextGen webhook → Pryzma /api/v1/extract
        │
        ▼
  Pryzma validates + stores (queued, status = "pending")

4x daily pipeline runs (e.g. 7am, 11am, 3pm, 7pm):
  1. Pryzma collects all pending + fixed records
  2. Runs preflight validation
  3. Generates HL7 batch
  4. Submits to DBHDS API (chunked, 15 per call)
  5. DBHDS returns ACK/NAK per message
  6. Webhook notification → Pryzma /api/webhook/dbhds
  7. Pryzma routes errors back to NextGen via API/webhook
  8. Clinicians fix → NextGen fires event → queued for next batch

Between pipeline runs:
  - Records accumulate in Pryzma (validated, ready)
  - Clinicians can fix rejected records anytime
  - Fixes queued for next batch automatically
```

### State Reporting Deadlines
- **New admission (A01):** within 7 days of enrollment
- **Status update (A08):** minimum every 90 days (4x daily covers this automatically)
- **Discharge (A03):** within 30 days of discharge
- **Discharged clients:** continue reporting for 21 days after discharge, then drop off

### Volume

- **~3,000 messages per day** (Fairfax production estimate)
- **4 pipeline runs per day** = ~750 messages per batch
- **15 messages per DBHDS API chunk** = ~50 chunks per batch
- **~4-8 minutes per batch** at 5 sec/chunk
- **Auth token:** 15-minute validity, auto-refresh mid-batch
- **Refresh token:** 90-day rotation (DBHDS Cognito)
- **Test agency code:** 101A
- **Production agency code:** 23A

## Questions for Damon/Simon

1. Does NextGen have event hooks on note signing and program status changes, or only scheduled batch export?
2. They want webhook (push to Pryzma) — confirmed. What's the event payload format they prefer?
3. How does NextGen want to receive feedback — webhook callback, REST API poll, or Mirth channel?
4. What's the contract versioning strategy — how do we handle payload schema changes over time?
5. Can NextGen fire per-event webhooks at the volume needed (~3K/day), or should they batch and fire once with a manifest?
3. How does NextGen want to receive feedback — API callback, Mirth, or webhook?
4. What's the contract versioning strategy — how do we handle payload schema changes?
5. Does NextGen have an existing webhook/event infrastructure, or is this new?
