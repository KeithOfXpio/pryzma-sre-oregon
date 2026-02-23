# Pryzma SRE + NextGen Integration — Architecture Roadmap

**For:** Keith (Xpio — SP Author)
**From:** Thadd / Xpio (Pryzma SRE Team)
**Date:** 2026-02-10
**DBHDS Spec Version:** V2.1
**CSB ID:** 23A (Fairfax-Falls Church)
**EHR:** NextGen (migrating from Credible)

> **Interactive Visual Guide:** [https://pryzma-sre-demo-production.up.railway.app/sp1-guide](https://pryzma-sre-demo-production.up.railway.app/sp1-guide)
> This is a visual walkthrough of the same architecture covered in this document — tabbed sections for the big picture, data ownership, SP1 steps, event detection, data flow timeline, and table schemas. Share this link with anyone who wants the quick visual version.

---

## What This Document Covers

This is the internal Xpio handoff doc between the Pryzma SRE team and the NextGen SP team.

The architecture is a **hybrid** — Pryzma pulls most data directly from NextGen via the Enterprise API (800+ REST routes, OAuth2/GSA auth), but the behavioral health custom fields (ZAA/ZBB) that DBHDS requires are stored in NextGen's UDF tables and are **not exposed through the API**. That's where SP1 comes in.

There are three integration paths working together:

1. **NextGen Enterprise API** — Pryzma pulls demographics, encounters, diagnoses, procedures, insurance, screening tools directly via REST. This is ~70% of the DBHDS payload. Pryzma's scheduled job calls the API, not the other way around.

2. **SP1 (T-SQL Stored Procedure)** — Keith writes this. It runs on Fairfax's NextGen SQL Server. It extracts ZAA/ZBB custom fields from UDF tables and writes them to a local staging table. It also handles **event detection** (what's new, what changed, what's a discharge) since it has direct access to enrollment/encounter status.

3. **Wrapper Script** — A PowerShell or Python script that runs alongside SP1. It reads the local staging table and POSTs the ZAA/ZBB + event metadata to Pryzma's REST API. It also polls Pryzma for ACK status and writes results back to a local table so SP1 knows what's been accepted/rejected.

**Data flow:**
```
NextGen Enterprise API ──(REST/OAuth2)──▶ Pryzma pulls demographics, dx, procedures, insurance
NextGen SQL Server ──(SP1)──▶ local staging ──(wrapper)──▶ Pryzma receives ZAA/ZBB + event type
Pryzma ──(merges both sources)──▶ validates ──▶ builds HL7 v2.8 ──▶ submits to DBHDS
```

This document covers:
1. What Pryzma pulls via the Enterprise API (and what it can't)
2. What SP1 must provide (the ZAA/ZBB custom fields + event detection)
3. The dependency chain (A01 before A08/A03)
4. The feedback loop (how SP1 knows what's been accepted/rejected)
5. The REST API contract the wrapper script calls
6. Authentication (NextGen OAuth2/GSA + Pryzma API key)

---

## 1. High-Level Architecture — Hybrid API + SP1

```
                    NEXTGEN SIDE                              PRYZMA SIDE
              (Fairfax SQL Server)                     (AWS / PostgreSQL)
              Keith writes & maintains                 Thadd's team writes & maintains
              ──────────────────────                   ────────────────────────────────

              ┌─────────────────────────┐
              │ NextGen Enterprise API   │───── OAuth2/GSA ──────────────┐
              │ (800+ REST routes)       │                                │
              │                          │                                ▼
              │ GET /persons/{id}        │              ┌─────────────────────────────────┐
              │ GET /chart/encounters    │              │ Pryzma SRE                      │
              │ GET /chart/diagnoses     │              │                                 │
              │ GET /chart/procedures    │   pulls ◀──  │ Scheduled Job (2x/day)          │
              │ GET /chart/insurances    │   via API    │ 1. Pull persons/demographics    │
              │ GET /chart/socialhistory │              │ 2. Pull encounters/diagnoses    │
              └─────────────────────────┘              │ 3. Pull procedures/insurance    │
                                                       │ 4. Receive ZAA/ZBB from SP1     │
              ┌─────────────────────────┐              │ 5. Merge into full record        │
              │ SP1 (T-SQL)             │              │ 6. Detect event type (A01/A03/A08)│
              │ Runs 2x/day             │              │ 7. Validate 71 DBHDS rules       │
              │ (10:30am, 2:30pm)       │              │ 8. Build HL7 v2.8 message        │
              │                         │              │ 9. Submit to DBHDS               │
              │ Reads UDF tables:       │              │ 10. Process ACK response         │
              │  - ZAA fields (52)      │              └──────────┬──────────────────────┘
              │  - ZBB fields (16)      │                         │
              │  - Program enrollment   │                         │
              │  - Event detection      │                         │
              │         │               │                         │
              │  writes ▼               │                         │
              │ ┌───────────────┐       │                         │
              │ │ sre_staging   │       │        HTTPS            │
              │ │ (local table) │       │ ◀─── POST /api/v1/extract ─┘
              │ └──────┬────────┘       │
              └────────┼────────────────┘
                       │
                       ▼
              ┌─────────────────────────┐
              │ Wrapper Script          │              HTTPS
              │ (PowerShell/Python)     │  ──────────────────────────────┐
              │                         │                                 │
              │ A: Read local staging   │                                 ▼
              │ B: POST /api/v1/extract │──── POST ZAA/ZBB + event ───▶ Pryzma receives,
              │ C: GET /api/v1/status   │◀─── ACK results ◀──────────── merges with API data
              │ D: Write ACKs locally   │
              │         │               │
              │  writes ▼               │
              │ ┌────────────────┐      │
              │ │ sre_submission │      │
              │ │ _status (local)│      │  ← SP1 reads on next run
              │ └────────────────┘      │
              └─────────────────────────┘
```

### Who Owns What

| Component | Owner | Where It Runs |
|-----------|-------|---------------|
| NextGen Enterprise API OAuth2 integration | Thadd (Xpio) | Pryzma (AWS) |
| API data pull (demographics, dx, procedures, insurance) | Thadd (Xpio) | Pryzma (AWS) |
| SP1 stored procedure (ZAA/ZBB + event detection) | Keith (Xpio) | NextGen SQL Server |
| `sre_staging` table | Keith (Xpio) | NextGen SQL Server |
| `sre_submission_status` table | Keith (Xpio) | NextGen SQL Server |
| `sp1_run_log` table | Keith (Xpio) | NextGen SQL Server |
| `nextgen_to_dbhds_program_map` table | Keith (Xpio) | NextGen SQL Server |
| Wrapper script (PS/Python) | Keith (Xpio) | Fairfax server |
| Pryzma SRE API endpoints | Thadd (Xpio) | AWS |
| Record merge logic (API data + SP1 data) | Thadd (Xpio) | AWS |
| Validation engine (71 rules) | Thadd (Xpio) | AWS |
| HL7 v2.8 message builder | Thadd (Xpio) | AWS |
| DBHDS submission pipeline | Thadd (Xpio) | AWS |

### What Pryzma Pulls via Enterprise API (no SP1 needed)

| DBHDS Segment | NextGen API Category | Key Endpoints |
|---------------|---------------------|---------------|
| PID (Demographics) | Persons | `GET /persons/{id}`, `GET /persons/{id}/addresses`, `GET /persons/{id}/chart/demographics/races`, `GET /persons/{id}/chart/demographics/ethnicities` |
| PID.8 (Gender) | Persons | `GET /persons/{id}/genderIdentities` |
| PV1 (Encounters) | Chart | `GET /chart/encounters`, encounter details |
| DG1 (Diagnoses) | Chart | `GET /chart/diagnoses`, `GET /chart/encounters/{id}/diagnoses` |
| PR1 (Procedures) | Chart | `GET /chart/procedures`, `GET /chart/encounters/{id}/procedures` |
| IN1 (Insurance) | Persons | `GET /persons/{id}/chart/insurances`, `GET /persons/{id}/eligibilities` |
| EVN (Operator) | Users | `GET /users/{id}` (who signed/locked the encounter) |
| Screening tools | Chart | `GET /chart/screeningTools`, PHQ-9, Columbia, etc. |
| Social history | Chart | `GET /chart/socialHistory` (smoking, substance use) |

### What SP1 Must Provide (not in the API)

| DBHDS Segment | Why SP1 | Fields |
|---------------|---------|--------|
| ZAA (all 52 fields) | Custom UDF tables, not exposed via API | ZAA.1-ZAA.52 |
| ZBB (all 16 fields) | Custom preadmission screening, not exposed via API | ZBB.1-ZBB.16 |
| Program enrollment mapping | Custom mapping table, not in API | `nextgen_program_id` → `dbhds_client_tran_type` |
| Event detection | Requires enrollment status + submission history | A01/A03/A08 determination |
| ZAA.21 (System Transaction Type) | SP1 decides based on event | A (Add) / C (Change) / D (Delete) |

### What Pryzma Does NOT Need

- No direct access to NextGen SQL Server
- No VPN or network tunnel to Fairfax
- No NextGen database credentials

Pryzma talks to NextGen **only** through the Enterprise API (OAuth2/GSA) and receives SP1 data through the wrapper script.

---

## 2. NextGen Enterprise API Authentication

### GSA (Global Service Account) — Backend Automation

This is what Pryzma uses for automated daily pulls. No user session required.

- **App registered:** Client ID `bdf247c2-844c-4559-9d0d-72860bbde1c5`
- **Auth type:** OAuth2 Client Credentials (GSA)
- **Scope:** Broad read access on most GET routes, plus some write routes
- **Session:** "Anytime" — no user login needed, runs as a service account
- **Rate limits:** TBD per NextGen documentation

### EAL (External Application Launch) — Clinician Use

When clinicians launch Pryzma from inside NextGen to review fix files or submission status.

- **Auth type:** OAuth2 Authorization Code (EAL / SMART launch)
- **Scope:** Full route access based on launching user's permissions
- **Session:** User-context SSO from NextGen EHR

### Production Onboarding

Before going live with Fairfax's production NextGen instance:
1. Complete NextGen API Onboarding form
2. Become contracted developer
3. Sandbox development and testing (no PHI)
4. Beta phase with Fairfax (production data, limited rollout)
5. GA (General Availability)

---

## 3. The Five Events SP1 Must Detect

SP1 still owns event detection because it has direct access to enrollment status and the `sre_submission_status` table. Pryzma can pull the current data snapshot via API, but SP1 tells Pryzma **what kind of message to send**.

### Event 1: New Admission → A01

A patient was enrolled in a reportable program and the encounter is locked/signed.

```sql
-- Pseudocode
WHERE enrollment.open_date IS NOT NULL
  AND enrollment.program_code IN (@reportable_programs)  -- See Section 8
  AND encounter.signoff_date IS NOT NULL                  -- encounter is locked
  AND NOT EXISTS (
    SELECT 1 FROM sre_submission_status ss
    WHERE ss.consumer_id = person.consumer_id
      AND ss.enrollment_id = enrollment.enrollment_id
      AND ss.message_type = 'A01'
      AND ss.ack_code = 'AA'                              -- already accepted
  )
  AND NOT EXISTS (
    SELECT 1 FROM sre_submission_status ss
    WHERE ss.consumer_id = person.consumer_id
      AND ss.enrollment_id = enrollment.enrollment_id
      AND ss.ack_code IS NULL                              -- in flight, waiting for ACK
  )
```

**Set:** `ZAA.21 (System Transaction Type) = 'A'` (Add)

### Event 2: Discharge → A03

A previously accepted enrollment has been closed.

```sql
WHERE enrollment.close_date IS NOT NULL
  AND enrollment.close_date > @last_extract_timestamp
  AND encounter.signoff_date IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM sre_submission_status ss
    WHERE ss.consumer_id = person.consumer_id
      AND ss.enrollment_id = enrollment.enrollment_id
      AND ss.message_type = 'A01'
      AND ss.ack_code = 'AA'                              -- A01 was accepted
  )
  AND NOT EXISTS (
    SELECT 1 FROM sre_submission_status ss
    WHERE ss.consumer_id = person.consumer_id
      AND ss.enrollment_id = enrollment.enrollment_id
      AND ss.message_type = 'A03'
      AND ss.ack_code = 'AA'                              -- haven't already sent A03
  )
```

**Set:** `ZAA.21 = 'C'` (Change)

### Event 3: Update to Open Enrollment → A08

Data changed on a record that DBHDS already has.

```sql
WHERE (person.modify_timestamp > @last_extract_timestamp
       OR encounter.modify_timestamp > @last_extract_timestamp
       OR udf_zaa.modify_timestamp > @last_extract_timestamp
       OR diagnosis.modify_timestamp > @last_extract_timestamp
       OR insurance.modify_timestamp > @last_extract_timestamp
       OR procedure.modify_timestamp > @last_extract_timestamp)
  AND encounter.signoff_date IS NOT NULL
  AND enrollment.close_date IS NULL                        -- still open
  AND EXISTS (
    SELECT 1 FROM sre_submission_status ss
    WHERE ss.consumer_id = person.consumer_id
      AND ss.enrollment_id = enrollment.enrollment_id
      AND ss.message_type = 'A01'
      AND ss.ack_code = 'AA'                              -- A01 was accepted
  )
```

**Set:** `ZAA.21 = 'C'` (Change)

### Event 4: Correction to Rejected Record → Retry Same Type

Staff fixed data in NextGen for a record DBHDS previously rejected.

```sql
WHERE EXISTS (
    SELECT 1 FROM sre_submission_status ss
    WHERE ss.consumer_id = person.consumer_id
      AND ss.enrollment_id = enrollment.enrollment_id
      AND ss.ack_code IN ('AR', 'AE')                     -- was rejected
  )
  AND person.modify_timestamp > (
    SELECT MAX(ss.submitted_at) FROM sre_submission_status ss
    WHERE ss.consumer_id = person.consumer_id
      AND ss.enrollment_id = enrollment.enrollment_id
  )
  AND encounter.signoff_date IS NOT NULL
```

**Set:** Same message_type as the one that was rejected (the `sre_submission_status` table tells you which)

### Event 5: No-op / Skip

Record changed but encounter is NOT locked, or program is not reportable.

```sql
-- Don't extract these. They stay in NextGen until they meet criteria.
WHERE encounter.signoff_date IS NULL           -- not locked → skip
   OR enrollment.program_code NOT IN (...)     -- not reportable → skip
   OR EXISTS (pending submission, no ACK yet)  -- in flight → skip
```

---

## 4. The Dependency Chain (CRITICAL)

This is the most important architectural constraint:

```
A01 MUST be accepted by DBHDS before A08 or A03 can be sent.
```

DBHDS uses `Consumer ID (PID.2.1) + Enrollment ID (PV1.19)` as the compound key to locate a patient's record. If you send an A08 or A03 for an enrollment that DBHDS hasn't received via an A01 yet, they will reject it -- they don't have the record to update.

### Decision Matrix

| Current Status in sre_submission_status | What Happened | SP1 Action |
|----------------------------------------|---------------|------------|
| No row exists for this enrollment | Brand new | Extract as **A01** |
| `message_type='A01', ack_code=NULL` | A01 sent, waiting for ACK | **SKIP** - don't re-extract |
| `message_type='A01', ack_code='AA'` | A01 accepted | Eligible for **A08** or **A03** |
| `message_type='A01', ack_code='AR'` | A01 rejected | Only extract if data was **fixed** (modify_timestamp > submitted_at), then re-extract as **A01** |
| `message_type='A01', ack_code='AE'` | A01 accepted with warnings | Treat as accepted -- eligible for A08/A03. Warnings don't block. |
| `message_type='A08', ack_code='AR'` | A08 rejected | Re-extract as **A08** if data fixed |
| `message_type='A03', ack_code='AR'` | A03 rejected | Re-extract as **A03** if data fixed |

**Key distinction:** `AE` (Acknowledged Error) means the message WAS processed but with non-fatal warnings. The record IS in DBHDS's system. `AR` (Acknowledged Reject) means the message was NOT processed -- the record is NOT in their system.

---

## 5. The Feedback Table: `sre_submission_status`

This table lives **in NextGen's SQL Server** (Keith's side). It closes the feedback loop between SP1 and the Pryzma API. The wrapper script writes to it after polling Pryzma's `/api/v1/status` endpoint, and SP1 reads it at the start of every run to know what's been accepted/rejected.

```sql
CREATE TABLE sre_submission_status (
    id                INT IDENTITY(1,1) PRIMARY KEY,
    consumer_id       VARCHAR(10) NOT NULL,       -- PID.2.1
    enrollment_id     VARCHAR(50) NOT NULL,        -- PV1.19
    message_type      VARCHAR(3) NOT NULL,         -- A01, A03, A08
    message_control_id VARCHAR(50),                -- MSH.10.1 - ties back to HL7 message
    ack_code          VARCHAR(3),                  -- AA, AE, AR, NULL (pending)
    ack_text          VARCHAR(500),                -- MSA.3 text from DBHDS
    error_codes       VARCHAR(MAX),                -- ERR segment details if rejected
    submitted_at      DATETIME NOT NULL,
    ack_received_at   DATETIME,
    extraction_run_id VARCHAR(50),                 -- which SP1 run produced this
    created_at        DATETIME DEFAULT GETDATE(),
    updated_at        DATETIME DEFAULT GETDATE(),

    -- Compound index for SP1 lookups
    INDEX IX_sre_status_lookup (consumer_id, enrollment_id, message_type)
);
```

**The wrapper script writes to this table** by polling `GET /api/v1/status` from Pryzma and inserting the results. SP1 reads it at the start of every run. Pryzma never connects to this table directly.

### SP1 Read Pattern

```sql
-- Get latest status for each enrollment
;WITH latest_status AS (
    SELECT *,
        ROW_NUMBER() OVER (
            PARTITION BY consumer_id, enrollment_id
            ORDER BY submitted_at DESC
        ) AS rn
    FROM sre_submission_status
)
SELECT * FROM latest_status WHERE rn = 1
```

---

## 6. SP1 Output Contract — What SP1 Sends to Pryzma

Since Pryzma pulls most data via the Enterprise API, SP1's staging table is **much lighter** than in a full-extraction model. SP1 only needs to provide:

1. **Event metadata** — consumer_id, enrollment_id, determined message type (A01/A03/A08), ZAA.21
2. **ZAA fields** — all 52 custom behavioral health fields from UDF tables
3. **ZBB fields** — all 16 preadmission screening fields (optional, V2.1)
4. **Program mapping** — the DBHDS client transaction type (ZAA.22)

### Staging Table: `sre_staging`

```sql
CREATE TABLE sre_staging (
    id                    INT IDENTITY(1,1) PRIMARY KEY,
    extraction_run_id     VARCHAR(50) NOT NULL,       -- unique ID per SP1 run
    extracted_at          DATETIME DEFAULT GETDATE(),

    -- Event metadata (SP1 decides these)
    determined_msg_type   VARCHAR(3) NOT NULL,         -- A01, A03, A08
    consumer_id           VARCHAR(10) NOT NULL,        -- PID.2.1 - links to API data
    enrollment_id         VARCHAR(50) NOT NULL,        -- PV1.19 - links to API data

    -- ZAA fields (Custom Behavioral Health — NOT in Enterprise API)
    zaa_type_of_residence           VARCHAR(5),   -- ZAA.1
    zaa_school_attendance           VARCHAR(5),   -- ZAA.2
    zaa_education_level             VARCHAR(5),   -- ZAA.3
    zaa_employment_status           VARCHAR(5),   -- ZAA.4
    zaa_prior_episodes              VARCHAR(5),   -- ZAA.5
    zaa_drug_type_primary           VARCHAR(5),   -- ZAA.6
    zaa_method_primary              VARCHAR(5),   -- ZAA.7
    zaa_frequency_primary           VARCHAR(5),   -- ZAA.8
    zaa_age_first_use_primary       VARCHAR(5),   -- ZAA.9
    zaa_drug_type_secondary         VARCHAR(5),   -- ZAA.10
    zaa_method_secondary            VARCHAR(5),   -- ZAA.11
    zaa_frequency_secondary         VARCHAR(5),   -- ZAA.12
    zaa_age_first_use_secondary     VARCHAR(5),   -- ZAA.13
    zaa_drug_type_tertiary          VARCHAR(5),   -- ZAA.14
    zaa_method_tertiary             VARCHAR(5),   -- ZAA.15
    zaa_frequency_tertiary          VARCHAR(5),   -- ZAA.16
    zaa_age_first_use_tertiary      VARCHAR(5),   -- ZAA.17
    zaa_arrests_prior_30            VARCHAR(5),   -- ZAA.18
    zaa_social_connectedness        VARCHAR(5),   -- ZAA.19
    zaa_smi_sed_status              VARCHAR(5),   -- ZAA.20
    zaa_system_transaction_type     VARCHAR(1),   -- ZAA.21 (A/C/D - SP sets this)
    zaa_client_transaction_type     VARCHAR(5),   -- ZAA.22 (program code: MHI, DAP, etc.)
    zaa_discharge_client_tran_type  VARCHAR(5),   -- ZAA.23 (D, E, U)
    zaa_first_available_appt        DATE,         -- ZAA.24
    zaa_female_with_dependents      VARCHAR(5),   -- ZAA.25
    zaa_independent_living          VARCHAR(5),   -- ZAA.26
    zaa_pregnant_status             VARCHAR(5),   -- ZAA.27
    zaa_gender_identity             VARCHAR(5),   -- ZAA.28
    -- Assessment pairs (date + value) x 12
    zaa_columbia_date               DATE,         -- ZAA.29
    zaa_columbia_value              VARCHAR(10),  -- ZAA.30
    zaa_bmi_date                    DATE,         -- ZAA.31
    zaa_bmi_value                   VARCHAR(10),  -- ZAA.32
    zaa_bmi_followup_date           DATE,         -- ZAA.33
    zaa_bmi_followup_value          VARCHAR(10),  -- ZAA.34
    zaa_phq9_date                   DATE,         -- ZAA.35
    zaa_phq9_value                  VARCHAR(10),  -- ZAA.36
    zaa_sda_date                    DATE,         -- ZAA.37
    zaa_sda_value                   VARCHAR(10),  -- ZAA.38
    zaa_first_appt_offered_date     DATE,         -- ZAA.39
    zaa_first_appt_offered_value    VARCHAR(10),  -- ZAA.40
    zaa_primary_care_date           DATE,         -- ZAA.41
    zaa_primary_care_value          VARCHAR(10),  -- ZAA.42
    zaa_antipsychotic_date          DATE,         -- ZAA.43
    zaa_antipsychotic_value         VARCHAR(10),  -- ZAA.44
    zaa_metabolic_date              DATE,         -- ZAA.45
    zaa_metabolic_value             VARCHAR(10),  -- ZAA.46
    zaa_dla20_date                  DATE,         -- ZAA.47
    zaa_dla20_value                 VARCHAR(10),  -- ZAA.48
    zaa_referral_dest_date          DATE,         -- ZAA.49
    zaa_referral_dest_value         VARCHAR(10),  -- ZAA.50
    zaa_tuberculosis_date           DATE,         -- ZAA.51
    zaa_tuberculosis_value          VARCHAR(10),  -- ZAA.52

    -- ZBB fields (Preadmission Screening - NEW in V2.1, optional)
    zbb_screening_date              DATE,         -- ZBB.1
    zbb_screening_notes             VARCHAR(MAX), -- ZBB.2
    zbb_primary_result              VARCHAR(5),   -- ZBB.3
    zbb_secondary_result            VARCHAR(5),   -- ZBB.4
    zbb_mh_screening                VARCHAR(5),   -- ZBB.5
    zbb_su_screening                VARCHAR(5),   -- ZBB.6
    zbb_dd_screening                VARCHAR(5),   -- ZBB.7
    zbb_crisis_screening            VARCHAR(5),   -- ZBB.8
    zbb_screening_indicators        VARCHAR(200), -- ZBB.9 (tilde-separated if multiple)
    zbb_followup_required           VARCHAR(5),   -- ZBB.10
    zbb_referral_made               VARCHAR(5),   -- ZBB.11
    zbb_additional_notes            VARCHAR(MAX), -- ZBB.12
    zbb_screening_status            VARCHAR(1),   -- ZBB.13 (P=Pending, C=Complete)
    zbb_services_recommended        VARCHAR(200), -- ZBB.14 (tilde-separated if multiple)
    zbb_priority_level              VARCHAR(5),   -- ZBB.15
    zbb_disposition                 VARCHAR(1),   -- ZBB.16 (D/A/R)

    -- Metadata
    source_modify_timestamp DATETIME,              -- latest modify_timestamp from any source table
    processing_status       VARCHAR(20) DEFAULT 'pending'  -- pending, picked_up, processed, error
);
```

**Note:** SP1 does NOT need to extract demographics, diagnoses, procedures, or insurance. Pryzma gets those from the Enterprise API. The staging table is ZAA/ZBB + event type only.

**Field mapping:** The `enrollment_id` column in `sre_staging` maps to the `visit_number` field in the API contract (`POST /api/v1/extract`). The wrapper script must rename the column when building the JSON payload. See Section 17 for the mapping pattern.

**Why the API examples include demographics:** The `/api/v1/extract` endpoint *accepts* demographics (name, DOB, SSN, address, etc.) as an optional fallback for CSBs where the Enterprise API isn't yet configured. For Fairfax, Pryzma will pull demographics via the Enterprise API, so the wrapper only *needs* to send ZAA/ZBB + event metadata + consumer_id + enrollment_id. However, including demographics in the POST doesn't hurt — Pryzma will use API data as the authoritative source and treat POSTed demographics as a secondary reference. During initial testing, sending everything is fine.

---

## 7. Inclusion / Exclusion Rules

### Include (extract for reporting):

| Criterion | How to Check |
|-----------|-------------|
| Program is reportable | `enrollment.program_code IN (...)` -- see Section 8 |
| Encounter is locked/signed | `encounter.signoff_date IS NOT NULL` |
| Patient is not a test record | `person.test_flag = 0` or equivalent |
| Encounter is not voided | `encounter.void_flag = 0` or equivalent |
| Data actually changed | `modify_timestamp > @last_extract_timestamp` or no previous submission |
| Dependency chain is clear | A01 accepted before A08/A03 (see Section 4) |

### Exclude (do NOT extract):

| Criterion | Why |
|-----------|-----|
| Encounter not signed/locked | Clinical staff hasn't finalized it yet |
| Non-reportable program | Not all programs report to DBHDS |
| Record in flight (pending ACK) | Already submitted, waiting for response |
| A01 rejected and data NOT fixed | Re-sending same bad data wastes everyone's time |
| Voided/deleted encounter | Was entered in error at the EHR level |

---

## 8. Reportable Program Codes (ZAA.22)

These are the DBHDS Client Transaction Types. A program must map to one of these to be reportable:

| Code | Program Type |
|------|-------------|
| M | Mental Health (Adult) |
| MHI | Mental Health (Child/Adolescent, age < 19) |
| A | Substance Abuse |
| MAT | Medication-Assisted Treatment |
| I | Intellectual/Developmental Disability |
| ACT | Assertive Community Treatment |
| MOT | Mental Health Outpatient |
| DAP | Drug/Alcohol Program |
| E | Emergency Services |
| RES | Residential |

**You will need a mapping table** from NextGen program IDs to these DBHDS codes. Fairfax will need to provide this mapping.

```sql
-- Example mapping table
CREATE TABLE nextgen_to_dbhds_program_map (
    nextgen_program_id    VARCHAR(50) PRIMARY KEY,
    nextgen_program_name  VARCHAR(200),
    dbhds_client_tran_type VARCHAR(5) NOT NULL,  -- maps to ZAA.22
    reportable            BIT DEFAULT 1,
    notes                 VARCHAR(500)
);
```

---

## 9. Multi-Program Enrollment (Concurrent Episodes)

A single patient can be enrolled in multiple programs simultaneously (e.g., Mental Health + Substance Abuse). Each enrollment is a **separate reporting episode** to DBHDS with its own:

- Visit Number / Enrollment ID (PV1.19) -- must be unique per enrollment
- Client Transaction Type (ZAA.22) -- the program code
- Admission Date (PV1.44) -- when they entered that specific program
- Its own A01 → A08 → A03 lifecycle

**This means one patient can generate multiple A01 messages,** one per program enrollment. The compound key `Consumer ID + Enrollment ID` keeps them separate.

```
Patient DOE, JOHN (Consumer ID: 57063)
├── Enrollment 105967 (MH Program)  → A01, A08, A08, A03
└── Enrollment 105968 (SA Program)  → A01, A08, A03
```

SP1 must iterate per enrollment, not per patient.

---

## 10. Setting ZAA.21 (System Transaction Type)

This is a field the SP sets based on the event type. It tells DBHDS what kind of operation this is:

| Value | Meaning | When SP1 Sets It |
|-------|---------|-----------------|
| `A` | Add | New admission (A01) or pre-admit (A05) |
| `C` | Change | Update (A08) or discharge (A03) |
| `D` | Delete | Admission was entered in error. Must also set PV1.36 = '99A' |

**Delete logic:** If staff voids/deletes an enrollment in NextGen that was already accepted by DBHDS, SP1 should extract it one final time with `ZAA.21 = 'D'` and `PV1.36 = '99A'` (Discharge Status = "Admission Entered in Error").

---

## 11. A08 Messages Are Full Snapshots

**Every A08 is a complete record, not a delta.** DBHDS replaces their entire record with whatever you send.

This means:
- You don't need to track which specific field changed
- You just need to know that *something* changed (any modify_timestamp bumped)
- Pryzma will pull the full current state from the Enterprise API + SP1's ZAA/ZBB and send the complete record
- If A08 #1 is rejected and A08 #2 passes, #2 is accurate on its own

---

## 12. SP1 Run Log

Keep a log of every SP1 execution so you can audit and troubleshoot:

```sql
CREATE TABLE sp1_run_log (
    run_id              VARCHAR(50) PRIMARY KEY,    -- GUID or timestamp-based
    started_at          DATETIME NOT NULL,
    completed_at        DATETIME,
    records_scanned     INT DEFAULT 0,
    a01_extracted       INT DEFAULT 0,
    a03_extracted       INT DEFAULT 0,
    a08_extracted       INT DEFAULT 0,
    skipped_unlocked    INT DEFAULT 0,
    skipped_in_flight   INT DEFAULT 0,
    skipped_dependency  INT DEFAULT 0,              -- blocked by A01 not accepted
    errors              INT DEFAULT 0,
    error_details       VARCHAR(MAX),
    status              VARCHAR(20) DEFAULT 'running' -- running, completed, failed
);
```

---

## 13. Handling the Delete Scenario (ZAA.21 = 'D')

When an enrollment that was already submitted to DBHDS is voided/entered in error in NextGen:

1. SP1 detects the void (encounter voided or enrollment marked in error)
2. SP1 checks `sre_submission_status` -- was this enrollment accepted by DBHDS?
3. If yes, extract one final record with:
   - `ZAA.21 = 'D'` (Delete)
   - `PV1.36 = '99A'` (Admission Entered in Error)
   - Message type = A08 (update to correct the record)
4. Pryzma sends this to DBHDS, which marks the record as entered in error

If the enrollment was never accepted by DBHDS (A01 was rejected or never sent), no delete is needed -- DBHDS doesn't have the record.

---

## 14. Error Handling / Edge Cases

| Scenario | What SP1 Should Do |
|----------|-------------------|
| NextGen is down / SP1 can't run | Log failure, alert ops team, next run catches up |
| `sre_submission_status` table is unreachable | **STOP.** Do not extract without knowing current state. You could create duplicates. |
| A patient has no enrollment | Skip -- no enrollment = no episode to report |
| Enrollment has no encounters | Skip -- nothing to report yet |
| Multiple encounters on same enrollment | Use the most recent locked encounter's data |
| Same record changed twice between SP1 runs | Extract once with latest data (A08 is a full snapshot) |
| Staff re-opens a discharged enrollment | If A03 was accepted, send a new A01. New episode of care. |

---

## 15. Performance Considerations

- SP1 is lighter now — it only extracts ZAA/ZBB fields + event metadata, not full demographics/dx/procedures
- The heavy lifting (demographics, dx, procedures, insurance) is done by Pryzma via the Enterprise API
- For Fairfax (~5000 daily submissions, ~900 active clients), SP1 should still run in seconds
- Index the modify_timestamp columns you're checking
- Use `@last_extract_timestamp` from the most recent successful `sp1_run_log` entry, not a hardcoded value

---

## 16. Connectivity: Pryzma SRE REST API

The wrapper script reads from SP1's local staging table and pushes ZAA/ZBB + event metadata to Pryzma's REST API. Pryzma merges this with data pulled from the Enterprise API, validates, builds HL7, submits to DBHDS, and returns ACK status.

### Base URL

```
https://pryzma-sre-demo-production.up.railway.app/api/v1
```

**Status:** LIVE and tested as of 2026-02-11. All four endpoints are deployed and responding.

(Production URL will move to AWS — we'll update this doc when that happens.)

### Authentication

All `/api/v1/*` endpoints (except `/health`) require an API key in the `X-API-Key` HTTP header:

```
X-API-Key: fairfax-23a-demo-key-2026
```

This is the Fairfax (23A) demo key. Each CSB gets their own key tied to their agency code. For production we'll rotate to a stronger key — same header, same pattern.

**Important:** Do NOT commit this key to source control or store it in SP1 source code. Store it in a Windows Credential Manager entry or an environment variable on the Fairfax server. The wrapper script should read it at runtime (e.g., `$API_KEY = $env:PRYZMA_SRE_API_KEY`). Production keys will be longer (UUID-based) and rotated periodically — Thadd will provide the new key when that happens.

**Quick connectivity test from PowerShell:**
```powershell
# No auth needed — just verify you can reach the SRE from Fairfax's network
Invoke-RestMethod -Uri "https://pryzma-sre-demo-production.up.railway.app/api/v1/health" -Method GET
```

Expected response:
```json
{
  "status": "healthy",
  "version": "2.1",
  "database": "up",
  "pipeline": "queued (3 pending)",
  "accepted_api_versions": ["v1"],
  "db_latency_ms": 144
}
```

If this doesn't work, Fairfax's network may be blocking outbound HTTPS to Railway. We'll need to whitelist or move to an AWS endpoint with a static IP.

### Endpoint 1: POST /api/v1/extract — Push SP1 Records

Accepts a batch of ZAA/ZBB + event metadata extracted by SP1. Pryzma merges these with Enterprise API data to build the full DBHDS record.

**Tested 2026-02-11** — this is a real request/response from the live API.

**Request:**
```powershell
$headers = @{ "X-API-Key" = "fairfax-23a-demo-key-2026" }
$body = @{
    agency_code = "23A"
    extraction_run_id = "TEST-RUN-002"
    records = @(
        @{
            determined_msg_type = "A01"
            consumer_id = "57063"
            visit_number = "ENR-105967"
            first_name = "JANE"
            last_name = "DOE"
            date_of_birth = "19900115"
            gender_code = "02A"
            race_code = "13A"
            hispanic_origin_code = "05A"
            military_status = "96A"
            ssn = "111223333"
            street_address = "100 Test Lane"
            city = "Fairfax"
            state = "VA"
            zip_code = "22030"
            county_fips = "059"
            phone = "7035559999"
            patient_class = "O"
            referral_source_code = "01A"
            admission_date = "20260210"
            zaa_type_of_residence = "05A"
            zaa_school_attendance = "96A"
            zaa_education_level = "12D"
            zaa_employment_status = "01A"
            zaa_prior_episodes = "00A"
            zaa_drug_type_primary = "02A"
            zaa_method_primary = "01A"
            zaa_frequency_primary = "02A"
            zaa_age_first_use_primary = "05A"
            zaa_pregnant_status = "02A"
            zaa_gender_identity = "02A"
            zaa_smi_sed_status = "01A"
            zaa_system_transaction_type = "A"
            zaa_client_transaction_type = "A"
            diagnoses = @(
                @{ set_id = 1; code = "F32.1"; description = "Major depressive disorder"; start_date = "20260210"; type = "A" }
            )
            insurances = @(
                @{ set_id = 1; plan_id = "BCBS001"; company_id = "002"; insurance_type = "01A" }
            )
        }
    )
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri "https://pryzma-sre-demo-production.up.railway.app/api/v1/extract" `
    -Method Post -Headers $headers -Body $body -ContentType "application/json"
```

**Actual Response (200) — tested live:**
```json
{
  "success": true,
  "extraction_id": "EXT-23A-20260211150722",
  "total_received": 1,
  "accepted": 1,
  "rejected": 0,
  "records": [
    {
      "consumer_id": "57063",
      "visit_number": "ENR-105967",
      "status": "accepted",
      "preflight_errors": []
    }
  ]
}
```

**What rejection looks like** (also tested live — bad military_status + consumer_id too long):
```json
{
  "success": true,
  "extraction_id": "EXT-23A-20260211150458",
  "total_received": 1,
  "accepted": 0,
  "rejected": 1,
  "records": [
    {
      "consumer_id": "EHR-TEST-001",
      "visit_number": "VISIT-EHR-001",
      "status": "rejected",
      "preflight_errors": [
        {
          "field": "military_status",
          "code": "PID 2701",
          "message": "Must match a value in lookup table. Invalid: \"00A\"",
          "severity": "FATAL"
        },
        {
          "field": "consumer_id",
          "code": "PID 0202",
          "message": "Consumer ID must be 10 or less alphanumeric characters",
          "severity": "FATAL"
        }
      ]
    }
  ]
}
```

**Key behavior:**
- Records with **FATAL** preflight errors are `"rejected"` and NOT persisted. Fix the data in NextGen first, then re-extract on the next SP1 run.
- Records with only **warnings** are `"accepted"` and warnings are returned in `preflight_errors` for informational purposes.
- The `extraction_id` is auto-generated. Use it for troubleshooting with Thadd.
- Pryzma validates against all 71 DBHDS V2.1 business rules before accepting. This catches problems BEFORE they get to DBHDS.

### Endpoint 2: GET /api/v1/status — Poll for ACK Results

Call this after the 3pm submission window to get DBHDS ACK results. **Tested live 2026-02-11.**

**Request:**
```powershell
$headers = @{ "X-API-Key" = "fairfax-23a-demo-key-2026" }
Invoke-RestMethod -Uri "https://pryzma-sre-demo-production.up.railway.app/api/v1/status?since=2026-02-10T10:30:00&limit=200" `
    -Method GET -Headers $headers
```

**Response (200):**
```json
{
  "success": true,
  "statuses": [
    {
      "consumer_id": "57063",
      "visit_number": "ENROLL-105967",
      "message_type": "A01",
      "message_control_id": "20260210150000001",
      "ack_code": "AA",
      "ack_text": null,
      "error_codes": null,
      "submitted_at": "2026-02-10T15:00:00Z",
      "ack_received_at": "2026-02-10T15:00:05Z"
    }
  ],
  "count": 1
}
```

The wrapper script should write these results to the local `sre_submission_status` table so SP1 can read them on the next run.

### Endpoint 3: GET /api/v1/status/:consumerId/:visitNumber — Per-Enrollment History

Full submission history for a single enrollment. **Tested live 2026-02-11.**

**Request:**
```powershell
$headers = @{ "X-API-Key" = "fairfax-23a-demo-key-2026" }
Invoke-RestMethod -Uri "https://pryzma-sre-demo-production.up.railway.app/api/v1/status/57063/ENR-105967" `
    -Method GET -Headers $headers
```

**Response (200) — when enrollment has been submitted and ACK'd:**
```json
{
  "success": true,
  "consumer_id": "57063",
  "visit_number": "ENR-105967",
  "current_status": "accepted",
  "latest_message_type": "A01",
  "history": [
    {
      "message_type": "A01",
      "ack_code": "AA",
      "submitted_at": "2026-02-10T15:00:00Z",
      "ack_received_at": "2026-02-10T15:00:05Z"
    }
  ],
  "count": 1
}
```

**Response (200) — when enrollment has been extracted but not yet submitted to DBHDS:**
```json
{
  "success": true,
  "consumer_id": "57063",
  "visit_number": "ENR-105967",
  "current_status": "no_submissions",
  "latest_message_type": null,
  "history": [],
  "count": 0
}
```

This is normal — records extracted via POST `/api/v1/extract` sit in queue until Pryzma's scheduled submission window (3pm ET). After submission + ACK, this endpoint will return the full history.

### Endpoint 4: GET /api/v1/health — Health Check

No API key required. Call before pushing to verify SRE is up. **Tested live 2026-02-11.**

**Request:**
```powershell
# No auth needed — just verify you can reach the SRE from Fairfax's network
Invoke-RestMethod -Uri "https://pryzma-sre-demo-production.up.railway.app/api/v1/health" -Method GET
```

**Actual Response (200) — tested live:**
```json
{
  "status": "healthy",
  "version": "2.1",
  "database": "up",
  "pipeline": "queued (3 pending)",
  "accepted_api_versions": ["v1"],
  "db_latency_ms": 144
}
```

If `status` is `"unhealthy"` or HTTP status is 503, do NOT push records. Wait and retry.

**Quick connectivity test from cmd.exe (no PowerShell needed):**
```cmd
curl -s https://pryzma-sre-demo-production.up.railway.app/api/v1/health
```

If this doesn't work, Fairfax's network may be blocking outbound HTTPS to Railway. We'll need to whitelist or move to an AWS endpoint with a static IP.

---

## 17. Wrapper Script Pattern

SP1 is pure SQL — it can't make HTTP calls. A small PowerShell or Python script bridges the gap:

```
┌─────────────────────────────────────────────────────────────┐
│ Scheduled Task: Run every SP1 cycle (10:30am, 2:30pm)       │
│                                                              │
│  1. Run SP1 stored procedure (populates local staging        │
│     with ZAA/ZBB + event metadata only)                      │
│  2. Run wrapper script:                                      │
│     a. Check SRE health (GET /api/v1/health)                 │
│     b. Read records from local staging table                  │
│     c. POST to /api/v1/extract (ZAA/ZBB + event type)       │
│     d. Log preflight results                                 │
│     e. GET /api/v1/status?since=<last_poll>                  │
│     f. Write ACK results to local sre_submission_status      │
│  3. SP1 reads sre_submission_status on next run              │
└─────────────────────────────────────────────────────────────┘
```

**Example PowerShell wrapper (production-ready pattern):**
```powershell
# ============================================================
# SRE Wrapper Script — runs after SP1 on Fairfax server
# Schedule: Windows Scheduled Task, immediately after SP1
# ============================================================

# Configuration — update these for production
# For production: read API key from environment variable, not hardcoded
# $API_KEY = $env:PRYZMA_SRE_API_KEY
$SRE_BASE = "https://pryzma-sre-demo-production.up.railway.app"
$API_KEY  = "fairfax-23a-demo-key-2026"
$AGENCY   = "23A"
$headers  = @{ "X-API-Key" = $API_KEY }
$MAX_RETRIES = 3

# Generate run ID from timestamp
$RUN_ID = "SP1-RUN-" + (Get-Date -Format "yyyyMMdd-HHmmss")

# Get last poll time from local tracking (or default to 24 hours ago)
$LAST_POLL = (Get-Date).AddHours(-24).ToString("yyyy-MM-ddTHH:mm:ss")

# ── Retry helper ─────────────────────────────────────────
function Invoke-WithRetry {
    param([scriptblock]$Action, [int]$MaxRetries = 3, [string]$Label = "request")
    for ($attempt = 1; $attempt -le $MaxRetries; $attempt++) {
        try {
            return (& $Action)
        } catch {
            $waitSec = [math]::Pow(2, $attempt)  # 2s, 4s, 8s
            Write-Host "  $Label failed (attempt $attempt/$MaxRetries): $($_.Exception.Message)" -ForegroundColor Yellow
            if ($attempt -eq $MaxRetries) { throw $_ }
            Write-Host "  Retrying in ${waitSec}s..." -ForegroundColor Yellow
            Start-Sleep -Seconds $waitSec
        }
    }
}

# ── Step 1: Check SRE health (with retry) ─────────────────
Write-Host "Checking SRE health..." -ForegroundColor Cyan
$health = Invoke-WithRetry -Label "Health check" -Action {
    Invoke-RestMethod -Uri "$SRE_BASE/api/v1/health" -Method GET -TimeoutSec 10
}
if ($health.status -ne "healthy") {
    Write-Error "SRE is unhealthy: $($health.status). Aborting."
    exit 1
}
Write-Host "SRE is healthy (DB: $($health.database), latency: $($health.db_latency_ms)ms)" -ForegroundColor Green

# ── Step 2: Read staged records from local SQL Server ─────
$records = Invoke-Sqlcmd -Query "SELECT * FROM sre_staging WHERE processing_status = 'pending'"
if ($records.Count -eq 0) {
    Write-Host "No pending records to push." -ForegroundColor Yellow
} else {
    # ── Step 3: Push ZAA/ZBB + event metadata to SRE ─────
    Write-Host "Pushing $($records.Count) records to SRE..." -ForegroundColor Cyan
    $body = @{
        agency_code = $AGENCY
        extraction_run_id = $RUN_ID
        records = $records | ForEach-Object {
            # Map local staging columns to API contract
            # (adjust column names to match your sre_staging table)
            @{
                determined_msg_type = $_.determined_msg_type
                consumer_id = $_.consumer_id
                visit_number = $_.enrollment_id
                # ... map all ZAA/ZBB fields ...
                zaa_system_transaction_type = $_.zaa_system_transaction_type
                zaa_client_transaction_type = $_.zaa_client_transaction_type
            }
        }
    } | ConvertTo-Json -Depth 5

    $result = Invoke-WithRetry -Label "POST /extract" -Action {
        Invoke-RestMethod -Uri "$SRE_BASE/api/v1/extract" `
            -Method POST -Headers $headers -Body $body -ContentType "application/json" -TimeoutSec 30
    }

    Write-Host "Result: $($result.accepted) accepted, $($result.rejected) rejected" -ForegroundColor Green

    # ── Step 4: Update local staging with preflight results ─
    foreach ($r in $result.records) {
        if ($r.status -eq "rejected") {
            $errors = ($r.preflight_errors | ForEach-Object { "$($_.field): $($_.message)" }) -join "; "
            Invoke-Sqlcmd -Query "UPDATE sre_staging SET processing_status = 'error' WHERE consumer_id = '$($r.consumer_id)' AND enrollment_id = '$($r.visit_number)'"
            Write-Host "  REJECTED: $($r.consumer_id) — $errors" -ForegroundColor Red
        } else {
            Invoke-Sqlcmd -Query "UPDATE sre_staging SET processing_status = 'picked_up' WHERE consumer_id = '$($r.consumer_id)' AND enrollment_id = '$($r.visit_number)'"
        }
    }
}

# ── Step 5: Poll for ACK results from previous submissions ─
Write-Host "Polling for ACK results since $LAST_POLL..." -ForegroundColor Cyan
$statuses = Invoke-WithRetry -Label "GET /status" -Action {
    Invoke-RestMethod -Uri "$SRE_BASE/api/v1/status?since=$LAST_POLL&limit=500" `
        -Method GET -Headers $headers -TimeoutSec 15
}

Write-Host "Got $($statuses.count) status updates" -ForegroundColor Green

foreach ($s in $statuses.statuses) {
    # Write ACK results to local sre_submission_status table
    # SP1 reads this on its next run to know what's been accepted/rejected
    Invoke-Sqlcmd -Query "
        INSERT INTO sre_submission_status (consumer_id, enrollment_id, message_type, message_control_id, ack_code, ack_text, submitted_at, ack_received_at, extraction_run_id)
        VALUES ('$($s.consumer_id)', '$($s.visit_number)', '$($s.message_type)', '$($s.message_control_id)', '$($s.ack_code)', '$($s.ack_text)', '$($s.submitted_at)', '$($s.ack_received_at)', '$RUN_ID')
    "

    $color = if ($s.ack_code -eq "AA") { "Green" } elseif ($s.ack_code -eq "AE") { "Yellow" } else { "Red" }
    Write-Host "  $($s.consumer_id)/$($s.visit_number): $($s.message_type) → $($s.ack_code)" -ForegroundColor $color
}

Write-Host "`nWrapper complete. SP1 will read sre_submission_status on next run." -ForegroundColor Cyan
```

---

## 18. Pryzma's Record Merge Process

When Pryzma receives SP1 data via `/api/v1/extract`, it performs a merge:

```
1. Wrapper POSTs: consumer_id=57063, enrollment_id=ENROLL-105967, msg_type=A01, ZAA fields...

2. Pryzma receives the POST and:
   a. Looks up consumer_id in its local patients table
   b. If not found, pulls from NextGen Enterprise API:
      - GET /persons/{id}           → demographics (PID)
      - GET /persons/{id}/addresses → address (PID.11)
      - GET /chart/encounters       → visit data (PV1)
      - GET /chart/diagnoses        → diagnoses (DG1)
      - GET /chart/procedures       → procedures (PR1)
      - GET /persons/{id}/chart/insurances → insurance (IN1)
   c. Stores/updates in Pryzma's PostgreSQL
   d. Merges with ZAA/ZBB from SP1's POST
   e. Now has complete record: PID + PV1 + DG1 + PR1 + IN1 + ZAA + ZBB

3. Pryzma validates all 71 DBHDS rules against the merged record
4. Builds HL7 v2.8 message
5. Submits to DBHDS at the scheduled submission time (3pm ET)
6. Processes ACK response
7. Status available via GET /api/v1/status
```

---

## 19. Checklist Before Going Live

### Keith's Side (NextGen SQL Server / Fairfax)

- [ ] Get NextGen SQL Server access from Fairfax (read + limited write for staging tables)
- [ ] Get program → DBHDS code mapping from Fairfax (which NextGen programs are reportable)
- [ ] Confirm which NextGen UDF tables hold ZAA behavioral health fields
- [ ] Confirm which NextGen UDF tables hold ZBB preadmission screening fields
- [ ] Confirm the modify_timestamp column names in enrollment/encounter/UDF tables
- [ ] Confirm how encounter lock/signoff is represented in NextGen
- [ ] Confirm how voided encounters are flagged in NextGen
- [ ] Create `sre_staging` table in NextGen SQL Server (Section 6)
- [ ] Create `sre_submission_status` table in NextGen SQL Server (Section 5)
- [ ] Create `sp1_run_log` table in NextGen SQL Server (Section 12)
- [ ] Create `nextgen_to_dbhds_program_map` table in NextGen SQL Server (Section 8)
- [ ] Write SP1 stored procedure — ZAA/ZBB extraction + event detection (Sections 3-4, 7-13)
- [ ] Write wrapper script — PowerShell or Python (Section 17)
- [ ] Set up Windows Scheduled Task: SP1 at 10:30am + 2:30pm ET, wrapper runs immediately after

### Thadd's Side (Pryzma SRE / AWS)

- [ ] Complete NextGen API Onboarding form (become contracted developer)
- [ ] Sandbox testing with NextGen Enterprise API (GSA auth, Postman collection)
- [ ] Build NextGen OAuth2/GSA token management module
- [ ] Build NextGen Enterprise API data pull layer (persons, encounters, dx, procedures, insurance)
- [ ] Build record merge logic (API data + SP1 ZAA/ZBB)
- [ ] Deploy API endpoints (already built: `/api/v1/extract`, `/api/v1/status`, `/api/v1/health`)
- [ ] Generate API key for Fairfax and give to Keith
- [ ] Confirm Pryzma health endpoint is reachable from Fairfax network

### Joint Testing

- [ ] Keith: Test wrapper script against `GET /api/v1/health` — confirm HTTPS connectivity from Fairfax
- [ ] Keith: POST 5-10 known ZAA/ZBB records to `/api/v1/extract` — review preflight results
- [ ] Thadd: Confirm Enterprise API pulls match the posted consumer_ids
- [ ] Keith: Poll `/api/v1/status` — confirm ACK results come back correctly
- [ ] Keith: Verify SP1 reads `sre_submission_status` and skips already-accepted records on next run
- [ ] Both: End-to-end dry run — SP1 extracts ZAA/ZBB → wrapper POSTs → Pryzma pulls API data → merges → validates → HL7 built (but NOT submitted to DBHDS)
- [ ] Both: Beta phase — enable DBHDS submission with limited patient set
- [ ] Both: Go-live — full production submission

---

## Quick Reference: DBHDS Compound Key

Everything revolves around two fields:

```
Consumer ID (PID.2.1) + Enrollment ID / Visit Number (PV1.19)
```

These two fields together uniquely identify a reporting episode in DBHDS's system. Every A01, A08, and A03 for the same enrollment must use the same values. DBHDS uses them to locate the record.

**Consumer ID** = NextGen's patient/person ID (max 10 alphanumeric chars)
**Enrollment ID** = NextGen's program enrollment ID (unique per enrollment episode)

---

## Quick Reference: Data Source per DBHDS Segment

| HL7 Segment | Source | How |
|-------------|--------|-----|
| MSH (Message Header) | Pryzma generates | Built during HL7 assembly |
| EVN (Event) | Pryzma generates | Timestamp + operator from API |
| PID (Demographics) | NextGen Enterprise API | `GET /persons/{id}` |
| PV1 (Visit/Enrollment) | NextGen Enterprise API | `GET /chart/encounters` |
| DG1 (Diagnoses) | NextGen Enterprise API | `GET /chart/diagnoses` |
| PR1 (Procedures) | NextGen Enterprise API | `GET /chart/procedures` |
| IN1 (Insurance) | NextGen Enterprise API | `GET /persons/{id}/chart/insurances` |
| ZAA (Behavioral Health) | **SP1** | UDF tables → staging → wrapper → POST |
| ZBB (Preadmission) | **SP1** | UDF tables → staging → wrapper → POST |
