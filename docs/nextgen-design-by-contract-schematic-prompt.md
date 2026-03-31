# Fairfax State Reporting — Architecture Schematic

## Context

Whiteboard-ready architecture schematic for Damon and Simon at NextGen to iterate on. Fairfax-Falls Church CSB must submit behavioral health data to Virginia DBHDS via HL7 v2.8. Pryzma SRE is the middleware between NextGen and the state.

## Three Systems, Clear Boundaries

```
┌─────────────────────────────────┐
│         NextGen EHR             │
│                                 │
│  Clinicians enter data:         │
│  - Patient demographics         │
│  - Program enrollment/discharge │
│  - Diagnoses                    │
│  - Substance use assessments    │
│  - Insurance                    │
│  - Services / encounters        │
│                                 │
│  NextGen sends base clinical    │
│  values via API (NOT HL7).      │
│  No conversion, no mapping —    │
│  just the data as collected.    │
│                                 │
│  Delivery: W3C webhook to       │
│  Pryzma when data is ready.     │
└──────────────┬──────────────────┘
               │
               │  JSON payload (base clinical values)
               │
               ▼
┌─────────────────────────────────┐
│         Pryzma SRE              │
│                                 │
│  1. Receives clinical data      │
│  2. Maps to DBHDS code tables   │
│     (gender → 01A, race → 04A)  │
│  3. Validates against 70+       │
│     DBHDS business rules        │
│  4. Converts to HL7 v2.8 ADT   │
│     (MSH, PID, PV1, ZAA, etc.) │
│  5. Submits to DBHDS API        │
│  6. Receives ACK/NAK            │
│  7. Routes errors back to       │
│     NextGen via API/webhook     │
│                                 │
│  All HL7 conversion and state   │
│  mapping happens HERE, not in   │
│  NextGen.                       │
└──────────────┬──────────────────┘
               │
               │  HL7 v2.8 ADT messages
               │
               ▼
┌─────────────────────────────────┐
│         Virginia DBHDS          │
│                                 │
│  Receives HL7, validates,       │
│  returns AA/AE/AR per message.  │
│  Webhook notifies Pryzma when   │
│  results are ready.             │
└─────────────────────────────────┘
```

## Webhook Architecture (W3C-Style HTTP Callbacks)

Three webhook flows in the system. All use standard HTTP POST with JSON payload, signature verification, and acknowledgment response.

### Webhook 1: NextGen → Pryzma (Data Ready)

NextGen fires this when clinical data is ready to send (event-driven or scheduled batch).

**NextGen sends:**
```
POST https://pryzma-sre.example.com/api/v1/extract
Headers:
  Content-Type: application/json
  X-API-Key: [shared secret]
  X-Webhook-Event: data_ready
  X-Webhook-Timestamp: 2026-03-30T15:00:00Z
  X-Webhook-Signature: sha256=[HMAC of body]
```

**Pryzma responds:**
```json
{
  "received": true,
  "records_accepted": 47,
  "records_rejected": 3,
  "next_pipeline_run": "2026-03-30T15:30:00Z"
}
```

### Webhook 2: DBHDS → Pryzma (Results Ready)

DBHDS fires this when ACK/NAK results are available after processing our HL7 submission.

**DBHDS sends:**
```
POST https://pryzma-sre.example.com/api/webhook/dbhds
Headers:
  Content-Type: application/json
  X-Webhook-Secret: [shared secret]
  X-Webhook-Event: submission_processed
```
```json
{
  "event": "submission_processed",
  "batch_id": "BATCH-20260330-407956",
  "message_control_id": "202603301500000001",
  "ack_code": "AR",
  "errors": [
    {
      "segment": "PID",
      "field": "PID.11.4",
      "code": "PID-1104",
      "message": "FIPS value must be from the lookup table",
      "severity": "fatal"
    }
  ]
}
```

**Pryzma responds:**
```json
{ "received": true, "processed": true }
```

### Webhook 3: Pryzma → NextGen (Errors to Fix)

Pryzma pushes errors to clinician worklist via NextGen Enterprise API Tasking endpoint (not a webhook per se, but part of the callback chain).

```
POST https://nge-api.nextgen.com/nge-api/api/users/{userId}/tasks
Headers:
  Authorization: Bearer [OAuth2 access_token]
  Content-Type: application/json
```

See Tasking API section below for full payload detail.

### Webhook Security

| Aspect | Implementation |
|--------|---------------|
| Authentication | Shared secret in header (X-API-Key or X-Webhook-Secret) |
| Integrity | HMAC-SHA256 signature of request body |
| Timestamp | X-Webhook-Timestamp to prevent replay attacks |
| Idempotency | Webhook ID in header — Pryzma deduplicates |
| Retry | Sender retries on non-200 response (3 attempts, exponential backoff) |
| Acknowledgment | Always return 200 to prevent retry storms, even if processing fails internally |

### DBHDS API Rate Limits (from DBHDS connectivity documentation)

Per-call batch limits with 45-second timeout:

| Message Complexity | Max per API Call | Our Profile |
|-------------------|-----------------|-------------|
| Simple (no repeating segments) | 30 messages | — |
| **Normal (3-5 repeating: DG1, IN1, PR1)** | **15-20 messages** | **This is us** |
| Heavy (50+ repeating) | 5-10 messages | — |

- Can invoke API multiple times concurrently
- If batch exceeds 45s timeout, messages still process but ACKs go to SFTP outbound instead
- **Our chunk size: 15 messages per call** (per DBHDS recommendation for our complexity)

## What NextGen Sends (the API Contract)

NextGen sends **base clinical values** — no HL7, no state codes, no mapping. Just the data as the clinician entered it.

```json
{
  "records": [{
    "consumer_id": "12345",
    "first_name": "Sarah",
    "last_name": "Johnson",
    "date_of_birth": "1992-03-15",
    "gender": "Female",
    "race": "White",
    "hispanic_origin": "Not Hispanic",
    "ssn": "567891234",
    "address": "200 Oak St",
    "city": "Fairfax",
    "state": "VA",
    "zip": "22030",
    "county": "Fairfax",
    "phone": "703-555-1234",

    "program": "Adult MH Outpatient",
    "enrollment_date": "2026-03-01",
    "discharge_date": null,
    "discharge_reason": null,
    "referral_source": "Self",

    "diagnoses": ["F33.1", "F41.1"],
    "primary_substance": "Alcohol",
    "substance_frequency": "Daily",
    "substance_route": "Oral",
    "age_first_use": 16,

    "insurance_plan": "VA Medicaid",
    "insurance_type": "Medicaid",

    "services": [
      {"code": "90834", "date": "2026-03-15", "modifier": "F2"}
    ]
  }]
}
```

**Pryzma does the conversion:**
- "Female" → `02A` (DBHDS gender code)
- "White" → `05B` (DBHDS race code)
- "Fairfax" → `059` (FIPS county code)
- "Adult MH Outpatient" → `MOT` (client transaction type)
- "Alcohol" → `02A` (DBHDS drug type)
- Builds HL7 segments: MSH, EVN, PID, PV1, ZAA (60 fields), DG1, IN1, PR1

NextGen never touches HL7. They just send what the clinician entered.

## What NextGen Receives Back (Errors)

When DBHDS rejects a record, Pryzma translates the error and sends it back to NextGen in plain terms:

```json
{
  "consumer_id": "12345",
  "status": "rejected",
  "errors": [
    {
      "field": "county",
      "submitted_value": "Fairfax City",
      "message": "County must be a valid FIPS code. Did you mean Fairfax County (059)?",
      "severity": "fatal",
      "fix_type": "admin"
    },
    {
      "field": "primary_substance",
      "submitted_value": null,
      "message": "Primary substance is required for SUD clients",
      "severity": "fatal",
      "fix_type": "clinical"
    }
  ]
}
```

NextGen routes `fix_type: "admin"` to office staff and `fix_type: "clinical"` to the clinician's worklist.

## NextGen Enterprise API — Tasking Endpoint (Confirmed)

The NextGen Enterprise API (v8.4.0) has a **Tasking** category with full CRUD for clinician tasks. This is how Pryzma pushes state reporting errors directly to the clinician's workspace inside NextGen EHR.

**Source:** NextGen API Developer Portal → Enterprise API → Tasking (verified 2026-03-30)

### Create Task: `POST /users/{userId}/tasks`

Creates a task on a specific user's worklist inside NextGen EHR.

**Request body:**
```json
{
  "priority": "High",
  "subject": "State Reporting Error — Patient Johnson, Sarah (F10.20)",
  "description": "DBHDS rejected record: County code 'Fairfax City' is not valid. Use FIPS code 059 (Fairfax County). Fix in Patient Demographics > Address > County.",
  "dueDate": "2026-04-02T00:00:00Z",
  "personId": "18f6b4bc-58e8-47a7-932a-9bfb0a5f20ff",
  "encounterId": "2e739e56-ec72-495b-9d24-ab7216da3023",
  "type": "EHR",
  "itemType": "StateReportingFix",
  "itemId": "rejection-queue-id-123",
  "itemDescription": "DBHDS Error: PID.11.4 County FIPS invalid",
  "assignedUserIds": [42],
  "assignedGroupIds": [],
  "assignedCategoryIds": []
}
```

**Schema fields:**

| Field | Type | Purpose |
|-------|------|---------|
| `priority` | string | "High", "Normal", "Low" — fatal errors = High |
| `subject` | string | One-line summary shown in worklist |
| `description` | string | Full error detail with fix instructions |
| `dueDate` | datetime | When the fix is needed by |
| `personId` | UUID | NextGen person ID for the patient |
| `encounterId` | UUID | Link to the specific encounter (optional) |
| `type` | string | "EHR" for clinical tasks |
| `itemType` | string | Custom label (e.g., "StateReportingFix") |
| `itemId` | string | Our rejection_queue ID for tracking |
| `itemDescription` | string | Technical error code/detail |
| `assignedUserIds` | int[] | NextGen user ID(s) for the clinician |
| `assignedGroupIds` | int[] | Assign to a group instead of individual |
| `assignedCategoryIds` | UUID[] | Task categories |

### Other Tasking Endpoints

| Method | Endpoint | Use |
|--------|----------|-----|
| `GET /users/{userId}/tasks` | List all tasks for a clinician | Check what's pending |
| `GET /users/{userId}/tasks/{taskId}` | Get task detail | Check if fix was done |
| `PUT /users/{userId}/tasks/{taskId}` | Update task | Mark resolved after resubmission accepted |
| `DELETE /users/{userId}/tasks/{taskId}` | Remove task | Clean up after fix confirmed |
| `POST /users/{userId}/tasks/{taskId}/comments` | Add comment | Add resubmission result as comment |
| `GET /users/{userId}/tasks/{taskId}/assignees` | Get assignees | Check who owns the fix |
| `PUT /users/{userId}/tasks/{taskId}/assignees/{id}` | Reassign | Route admin vs clinical fixes |

### Flow: Error → Task → Fix → Resubmit

```
DBHDS rejects record (AE/AR)
        │
        ▼
Pryzma parses ACK/NAK, creates rejection_queue entry
        │
        ▼
Pryzma calls POST /users/{clinicianId}/tasks
  - subject: "State Reporting Error — Patient Name"
  - description: plain English fix instructions
  - priority: High (fatal) or Normal (warning)
  - personId: NextGen patient UUID
  - assignedUserIds: [clinician who entered the data]
        │
        ▼
Clinician sees task in NextGen EHR worklist
        │
        ▼
Clinician opens patient record, fixes the data
        │
        ▼
NextGen webhook fires (data changed)
        │
        ▼
Pryzma receives updated data, detects hash change
        │
        ▼
Pryzma marks record as "fixed", includes in next batch
        │
        ▼
DBHDS accepts corrected record (AA)
        │
        ▼
Pryzma calls PUT /users/{clinicianId}/tasks/{taskId}
  - marks task as resolved
  - OR adds comment: "Resubmitted and accepted by DBHDS"
```

### Authentication

Uses NextGen Enterprise API OAuth2 GSA (Global Service Account) flow:
- `POST /nge-api/token` with client_id + client_secret
- Returns access_token (Bearer)
- Token used for all /users/{userId}/tasks calls
- Our credentials are already configured (NEXTGEN_CLIENT_ID, NEXTGEN_CLIENT_SECRET)

## The Full Cycle

```
1. Clinician enters data in NextGen
         │
         ▼
2. NextGen fires webhook → Pryzma receives clinical data
         │
         ▼
3. Pryzma maps values to DBHDS codes + validates
         │
         ▼
4. Pryzma builds HL7 v2.8 and submits to DBHDS (4x daily batches)
         │
         ▼
5. DBHDS returns ACK (accepted) or NAK (rejected) per record
         │
         ▼
6. Pryzma translates errors to plain English
         │
         ▼
7. Pryzma sends errors back to NextGen via API/webhook
         │
         ▼
8. Clinician/admin sees error in NextGen worklist, fixes data
         │
         ▼
9. NextGen fires webhook with corrected data → back to step 2
         │
         ▼
10. Pryzma detects data changed, sends only the correction to DBHDS
```

## Event Triggers in NextGen

These clinical events should fire the webhook:

| Event | What Happened | What Pryzma Does |
|-------|--------------|-----------------|
| Note signed on eligible encounter | Clinician completed a visit | Queue for next batch |
| Program enrollment created | New client admitted | Queue as new admission |
| Program status changed | Data updated on active client | Queue as update |
| Discharge form completed | Client leaving program | Queue as discharge |
| Preadmission screening done | Pre-admit assessment | Queue as pre-admit |

## Submission Cadence

- **~3,000 records per day** (Fairfax production estimate)
- **4 pipeline runs per day** (7am, 11am, 3pm, 7pm)
- **~750 records per batch**
- **~4-8 minutes per batch** (15 per DBHDS API call)
- **New admissions:** captured within hours (meets 7-day requirement)
- **90-day updates:** automatic (every active client submitted regularly)
- **Discharged clients:** reported for 21 days after discharge, then dropped

## Fairfax-Falls Church CSB — Client Profile

- **Organization:** Fairfax-Falls Church Community Services Board (CSB)
- **State:** Virginia
- **State Agency:** DBHDS (Department of Behavioral Health and Developmental Services)
- **EHR:** NextGen Enterprise
- **Services:** Mental health, substance use disorder, co-occurring, crisis, preadmission screening
- **Active Caseload:** ~5,000+ clients
- **Daily Message Volume:** ~3,000 HL7 ADT messages
- **Submission Format:** HL7 v2.8 ADT (A01 Admission, A03 Discharge, A05 Pre-Admit, A08 Update)
- **HL7 Segments:** MSH, EVN, PID, PV1, ZAA (60 behavioral health fields), ZBB (preadmission), DG1, IN1, PR1
- **Test Agency Code:** 101A (isolates from Credible EHR traffic)
- **Production Agency Code:** 23A

## Code Table Mapping (Pryzma Converts)

NextGen sends plain clinical values. Pryzma maps to DBHDS state codes:

| Clinical Value (from NextGen) | DBHDS Code (Pryzma converts) | Field |
|-------------------------------|------------------------------|-------|
| "Male" | 01A | Gender (PID.8) |
| "Female" | 02A | Gender (PID.8) |
| "Black/African American" | 04A | Race (PID.10) |
| "White" | 05B | Race (PID.10) |
| "Not Hispanic" | 98A | Hispanic Origin (PID.22) |
| "Fairfax County" | 059 | County FIPS (PID.11.9) |
| "Alcohol" | 02A | Drug Type Primary (ZAA.6) |
| "Heroin" | 05A | Drug Type Primary (ZAA.6) |
| "Methamphetamine" | 10A | Drug Type Primary (ZAA.6) |
| "MH Outpatient" | MOT | Client Transaction Type (ZAA.22) |
| "Drug/Alcohol Program" | DAP | Client Transaction Type (ZAA.22) |
| "Discharge" | D | Discharge Client Tran Type (ZAA.23) |
| "Grade 12" | 12A | Education Level (ZAA.3) |
| 24 code tables total | 502 validated values | All mapped by Pryzma |

## Correction Cycle — Change Detection

When DBHDS rejects a record and the clinician fixes it:

1. **Hash Detection:** Pryzma computes SHA256 hash of all key fields (demographics, BH data, diagnoses, substances) at time of submission
2. **Rejection Stored:** DBHDS error saved with the hash at time of rejection
3. **SP Re-Extracts:** NextGen webhook fires with updated data
4. **Hash Comparison:** New hash ≠ rejected hash → record marked as "fixed"
5. **Corrections-Only File:** Next pipeline run generates a batch containing ONLY fixed records — never re-sends already-accepted records
6. **New Batch Number:** Each correction file gets a unique batch number per DBHDS spec

**Status Tracking per Client:**
```
pending → submitted → accepted (done — in DBHDS, not resubmitted)
                    → rejected → [clinician fixes] → fixed → submitted → accepted
```

## UAT Test Results (101A Agency Code)

All 12 DBHDS UAT scenarios + 8 additional tests passed with 101A test code:

| Category | Tests | Result |
|----------|-------|--------|
| Auth (Cognito token exchange) | 2 | PASS |
| A01 Admission (fully populated) | 1 | AA — Accepted |
| A08 Update (address, employment change) | 1 | AA — Accepted |
| A03 Discharge (CDC code D, discharge status) | 1 | AA — Accepted |
| PR1 + IN1 (services, insurance dates) | 3 | AA — Accepted |
| ZAA.53-60 (v2.2 fields, WHODAS domains) | 2 | AA — Accepted |
| A05 + ZBB (preadmission screening) | 3 | AA — Accepted |
| Error capture (intentional bad data) | 2 | AE — Captured correctly |
| Delete transactions (entered in error) | 3 | AA — Accepted |
| CDC round-trip (enroll MOT → discharge D) | 2 | AA — Accepted |
| **Total** | **20** | **20/20 PASS** |

## Volume Testing

- **200 records extracted** via batched API calls — all processed successfully
- **3.5 seconds per record** on Railway demo tier (estimated 0.5s on AWS production)
- **Projected production:** 3,000 records/day in 4 batches of 750, ~4-8 minutes per batch
- **DBHDS chunking:** 15 messages per API call, ~50 chunks per batch
- **Infrastructure:** Railway for demo/sandbox, AWS (RDS + ECS) for production

## Questions for Damon/Simon

1. What's the webhook payload format NextGen prefers to send?
2. Can NextGen fire per-event webhooks (~3K/day), or batch and fire once with a manifest?
3. How does NextGen want to receive error feedback — webhook callback or API they poll?
4. Tasking API (`POST /users/{userId}/tasks`) confirmed in Enterprise API v8.4.0 — can we use it for state reporting error routing?
5. What's the contract versioning plan — how do we handle payload schema changes over time?
6. Does NextGen have event hooks on note signing and program status changes for real-time webhook triggers?
