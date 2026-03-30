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

## Questions for Damon/Simon

1. What's the webhook payload format NextGen prefers to send?
2. Can NextGen fire per-event webhooks (~3K/day), or batch and fire once with a manifest?
3. How does NextGen want to receive error feedback — webhook callback or API they poll?
4. Does NextGen have the Enterprise API available for us to push errors back to clinician worklists?
5. What's the contract versioning plan — how do we handle schema changes over time?
