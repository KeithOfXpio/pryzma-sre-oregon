# ETL Queue Architecture and Status Vocabulary

**Status:** CANONICAL DESIGN — applies to all SRE instances  
**Established:** 2026-05-01  
**Applies to:** Virginia-NextGen SRE (current); all future SRE instances

---

## 1. Core Design Rule

The SRE maintains a strict two-dimension model for tracking record state:

| Dimension | Carried by | Answers |
|-----------|-----------|---------|
| **ETL state** | `status` column on the record table | Where is this record in the extract → validate → transform → load chain? |
| **Queue state** | Separate queue table | Has this record been authorized for release, and are there blocking errors? |

These two dimensions must never be conflated. A record table's `status` column must not encode hold, release, or error information — that belongs exclusively in the queue table.

---

## 2. Canonical ETL Status Vocabulary

The following status values are the authoritative vocabulary for all SRE record tables. Every submission path in every SRE instance must use these exact values. No path-specific synonyms.

| Status | Meaning | Who sets it |
|--------|---------|-------------|
| `unprocessed` | Ingested from EHR/Mirth, not yet touched by pipeline | Mirth ingest handler / seed |
| `queued` | Pre-flight passed; record is in the release queue | Pre-flight on clean validation |
| `submitted` | Sent to state agency in a batch | Batch submit handler |
| `accepted` | State agency confirmed receipt | ACK / response handler |
| `rejected` | State agency permanently rejected; requires human decision | NAK / response handler |
| `superseded` | Replaced by a newer record for the same source document | Ingest handler on locked-document replacement |

### When `superseded` applies

`superseded` is required for any submission path whose source EHR document type is subject to **electronic signing (locking)**. A locked document cannot be edited in the EHR — it can only be replaced by an amendment, which Mirth detects and forwards as a new record.

| Source document type | Locked? | `superseded` required |
|---------------------|---------|----------------------|
| Demographics / visit data (ADT-equivalent) | No — freely mutable | No |
| Clinical assessments (VIDES WaMS) | Yes — locked on completion | Yes |
| Individual Support Plans (ISP) | Yes — electronically signed | Yes |
| Any future signed clinical document | Yes | Yes |

This rule applies regardless of state or EHR system. When building a new SRE instance, classify each submission path's source document type first; include or exclude `superseded` accordingly.

### Locked-document correction pattern (canonical)

When an error is detected on a locked-document record:

```
1. Error detected by pre-flight
2. NextGen task sent to clinician (modified_by user, fallback to created_by)
3. Clinician creates amendment / replacement in EHR, re-locks
4. Mirth detects change, forwards new record to SRE ingest endpoint
5. New record enters SRE as status = 'unprocessed'
6. Ingest handler marks old record status = 'superseded'
7. Pre-flight processes new record on next run
```

The old record is never corrected in place. It is permanently `superseded`. This is not an error condition — it is the designed resolution path for locked-document paths.

---

## 3. Queue Table Design

Every submission path requires its own queue table. The queue table carries release authorization and error state independently of the record's ETL status.

### Canonical queue table schema

```sql
CREATE TABLE {path}_queue (
  {path}_queue_id   SERIAL PRIMARY KEY,
  assessment_table  TEXT,                    -- discriminator when a path covers multiple record tables
                                             -- (e.g. 'adult' | 'child' | 'infant' for VIDES)
  assessment_id     INTEGER NOT NULL,        -- FK to path-specific record table (no FK constraint — spans tables)
  customer_id       INTEGER NOT NULL REFERENCES customers(id),

  -- Hold management (time-relative state — derived at read time, never stored as a label)
  -- hold_until NULL  = no hold; eligible for next scheduled batch
  -- hold_until set   = held until timestamp; auto-released when expired or staff releases early
  hold_until        TIMESTAMPTZ,
  released_at       TIMESTAMPTZ,             -- NULL = in queue; NOT NULL = removed from active view
  released_by       VARCHAR(50),             -- staff ID or 'auto' for scheduled release

  -- Error / reconciliation state (event-driven; quantitative)
  -- error_count 0    = clean; eligible for batch (subject to hold)
  -- error_count > 0  = trapped; pre-flight reconciliation must clear before batch eligibility
  error_count       INTEGER NOT NULL DEFAULT 0,
  error_details     JSONB,                   -- preflight error payload ONLY — NOT a status store
                                             -- shape: { "errors": [{ "code", "message", "severity" }] }
  last_preflight_at TIMESTAMPTZ,

  -- Flag state (event-driven; dedicated typed columns — NEVER stored in error_details JSONB)
  -- Set by explicit staff action; cleared by unflag action
  flag_reason       TEXT,                    -- NULL = not flagged
  flagged_by        VARCHAR(50),
  flagged_at        TIMESTAMPTZ,

  -- Notification deduplication
  -- Prevents NextGen task spam on every pre-flight cycle for the same standing error
  notified_at       TIMESTAMPTZ,
  notification_type VARCHAR(50),             -- 'task' | 'email' | etc.

  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### Queue state derivation

Display status is **derived at read time** from the columns above using a single `deriveStatus()` function. It is never stored as an explicit value. Canonical precedence (any path):

```
1. released_at IS NOT NULL  → 'manually_released'   (event-driven; invisible to queue GET)
2. flag_reason IS NOT NULL  → 'flagged_for_review'  (event-driven; dedicated column)
3. error_count > 0          → 'trapped'             (event-driven; quantitative)
4. hold_until <= NOW()      → 'ready_to_release'    (time-derived)
5. (else)                   → 'holding'             (time-derived)
```

The visibility gate for all queue GET queries is always `WHERE released_at IS NULL`.

**Two state categories drive this design:**
- **Time-relative** (`holding`, `ready_to_release`): computed at read time from `hold_until`; never stored as a column value, because they become true due to time passing with no application action.
- **Event-driven** (`flagged`, `trapped`, `released`): stored in dedicated typed columns because they are set by discrete, intentional application events. Never bury event-driven state in the `error_details` JSONB.

See also: `memory/design_queue_state_management.md` (user-level) for full rationale.

### Queue state logic

A record in the queue is eligible for the next submission batch when ALL of the following are true:

1. `error_count = 0`
2. `hold_until IS NULL` OR `hold_until <= NOW()`
3. `released_at IS NOT NULL` OR SRE scheduler config has no mandatory hold for this customer

A record is **trapped** (cannot leave the queue) when `error_count > 0`, regardless of hold state.

### "Queued" vs "Held" — terminology

- **Queued** — the top-level concept; a record is in the queue
- **Held** — a property of a queued record; it has a `hold_until` set
- A queued record without a hold will submit at the next scheduled batch with no staff action required
- A queued record with a hold requires either time expiry or staff release before it is eligible

"Pending" is **retired from the SRE vocabulary at all layers** — database values, API responses, and UI labels. It is ambiguous and must not be reintroduced.

---

## 4. Pre-Flight as Reconciliation Engine

Pre-flight serves two roles on every run:

### Role 1 — Forward path (always runs)
Validates all `unprocessed` records. Outcome:
- **Clean** → set record status to `queued`, insert queue record
- **Errors** → insert queue record with `error_count > 0`, send NextGen task

### Role 2 — Reconciliation pass (always runs)
Re-validates all queued records where `error_count > 0`. Outcome:
- **Cleared** → set `error_count = 0`, update `error_details = null` → record becomes eligible
- **Changed errors** → update `error_details`, re-send NextGen task (check `notified_at` for dedup)
- **Same errors** → update `last_preflight_at`, suppress notification (dedup guard)

The reconciliation pass is the mechanism by which corrected ADT records re-enter eligibility without staff manually tracking which records have been fixed. It is the primary operational workflow for the ADT path.

For locked-document paths (VIDES, ISP), the reconciliation pass will almost never find anything to clear — resolution comes via the locked-document correction pattern (Section 2), not via in-place data correction.

---

## 5. Path-Specific Usage Profiles

### ADT path

- **Error frequency:** Common — the normal operating condition
- **Volume:** High (orders of magnitude more than VIDES)
- **Primary workflow:** Pre-flight reconciliation loop runs frequently; staff correct data in NextGen; next pre-flight clears errors and moves records to eligible
- **`superseded`:** Not applicable (ADT demographics/visits are freely mutable; updates arrive as A08 messages)
- **Queue table:** `submission_hold_queue` (v1 — see Section 6)

### VIDES path

- **Error frequency:** Rare (strong guards in EHR prevent most errors reaching SRE)
- **Volume:** Low
- **Primary workflow:** Pre-flight validates new `unprocessed` records; reconciliation pass is an edge case
- **`superseded`:** Required — locked assessments that have errors are replaced, not corrected
- **Queue table:** `vides_queue` — implemented (migrations 028 + 030)

### ISP path (future)

- **Error frequency:** TBD
- **Volume:** TBD
- **`superseded`:** Required — ISP documents are electronically signed
- **Queue table:** `isp_queue` (to be created when ISP path is built)

---

## 6. Current Implementation Status

### VIDES — fully aligned (as of 2026-05-04)

`vides_queue` was created in migration 028 and extended in migrations 029 and 030.

| Canonical requirement | Status |
|-----------------------|--------|
| Dedicated queue table with canonical columns | ✅ `vides_queue` (migration 028) |
| Flag columns (`flag_reason`, `flagged_by`, `flagged_at`) | ✅ migration 030 |
| `error_details` JSONB restricted to preflight payloads only | ✅ migration 030 stripped flag keys |
| Partial index on `flag_reason WHERE NOT NULL` | ✅ migration 030 |
| Pre-flight run history (`vides_preflight_runs`) | ✅ migration 029 |
| Pre-flight forward path (Role 1) | ✅ `POST /api/vides/preflight` |
| Identifier reconciliation recheck (Role 2, VIDES variant) | ✅ `POST /api/vides/preflight` |
| `deriveStatus()` reads dedicated columns, not JSONB | ✅ `app/api/vides/pending/route.ts` |
| Assessment `status` values: `unprocessed` → `queued` → `submitted` | ✅ assessment tables |

**VIDES-specific note on reconciliation:** Because assessments are locked documents, the reconciliation pass does not re-run validation rule-by-rule. It checks whether the patient now has at least one valid WaMS identifier. Records become untrapped when identifier data is added to the `patients` or `insurances` tables. Full re-validation of a locked assessment requires a superseded/replacement record.

### ADT `submission_hold_queue` — v1 approximation, alignment required

The existing `submission_hold_queue` table predates this canonical design. Do not build new features on top of the v1 schema.

**Known gaps:**
- `hold_status` column uses the old vocabulary (`holding`, `manually_released`, `auto_released`, `submitted`) rather than the canonical column design (`hold_until`, `released_at`, `released_by`)
- `error_count`, `error_details`, `last_preflight_at`, `flag_reason`, `flagged_by`, `flagged_at`, `notified_at` columns do not exist
- Pre-flight reconciliation pass (Role 2) not yet implemented for ADT

**Required migration:** Align `submission_hold_queue` to the canonical schema before building ADT-specific queue features.

### ISP — not yet built

`isp_queue` table does not exist. When ISP path is built, follow the canonical schema exactly (including flag columns from day one).

---

## 7. UI Vocabulary Rules

These rules apply to all SRE instances:

| Concept | Required label | Prohibited labels |
|---------|---------------|-------------------|
| Queue page (records awaiting release) | **Queued** | ~~Pending~~, ~~Hold Queue~~, ~~Waiting~~ |
| ETL initial state display | **Unprocessed** | ~~Pending~~, ~~New~~, ~~Waiting~~ |
| Locked-document replacement | **Superseded** | ~~Voided~~, ~~Replaced~~, ~~Cancelled~~ |
| Record sent to agency | **Submitted** | ~~Sent~~, ~~Transmitted~~ |

"Pending" may not appear in any database value, API response field, UI label, page title, or menu item in any SRE instance.

---

## 9. The Four Canonical SRE Pages

Every submission path in every SRE instance exposes exactly four operational pages. The names, purposes, and data contracts below are canonical across paths (ADT, VIDES, ISP, any future path). Path-specific details (column names, file formats, agency endpoints) vary; the page structure and workflow role do not.

---

### Page 1 — Pipeline

**URL pattern:** `/pipeline/{path}` (e.g., `/pipeline/vides`, `/pipeline/adt`)
**Menu location:** Operations

**Purpose:** The operational control panel for a submission path. Shows live counts of records awaiting each pipeline stage and lets authorized staff manually trigger a submission run or monitor a run in progress.

**What it displays:**
- Count of records at each ETL stage: `unprocessed`, `queued`, `submitted`, and any trapped or flagged records
- Last-run timestamp and result summary (records processed, errors found, files generated)
- Real-time activity log during a running submission (extract → validate → build → stage/transmit)
- Environment mode indicator (preflight mode vs. production mode)

**What it writes:**
- Triggers a submission run when staff click "Run" — this is a POST that calls the builder, creates a batch record, advances ETL status to `submitted`, and dispatches files (SFTP/Mirth/API)
- In preflight mode: validates and reports only; does not advance ETL status or dispatch files

**Data sources:** Assessment record tables (`vides_adult/child/infant_assessments`, patient visits for ADT) + `customers` + `batches` table for last-run summary.

**Does NOT do:** Pre-flight validation (that is Pre-Flight's job) or queue management (that is Queue's job). The Pipeline page triggers the actual submission after staff have already reviewed and approved records in the Queue page.

---

### Page 2 — Pre-Flight

**URL pattern:** `/preflight/{path}` (e.g., `/preflight/vides`, `/preflight/adt`)
**Menu location:** Operations

**Purpose:** Dry-run validation before submission. Staff use this to find and understand errors before records reach the queue. Also serves as the reconciliation trigger for previously-trapped records.

**What it displays:**
- Count of `unprocessed` records ready to be evaluated
- Count of currently-trapped queue records (drives the Run Pre-flight button even when unprocessed count = 0)
- Validation error list grouped by severity (FATAL blocks submission; WARNING is advisory)
- Per-error detail: patient, record ID, error code, field, message, current value
- Run history: list of recent preflight runs with timestamps and pass/fail counts (backed by `{path}_preflight_runs` table)

**What it writes on "Run Pre-flight":**
1. **Forward path:** Validates all `unprocessed` records → UPSERTs them into `{path}_queue` → advances record status to `queued`
2. **Reconciliation pass:** Re-checks all trapped queue records (`error_count > 0`, `released_at IS NULL`) against current data → clears `error_count` for any that now pass → returns `recheckCount` in response
3. Inserts a row into `{path}_preflight_runs` for run history

**What it does NOT write:** Flag columns (`flag_reason`, `flagged_by`, `flagged_at`). These are event-driven staff actions owned by the Queue page. A preflight run must never touch them.

**No "Refresh" button.** Fetching current counts is done on page load. A refresh-like action that also re-evaluates data belongs in "Run Pre-flight" (which writes). A button that only re-fetches the same data without changing state adds no operational value.

**Run Pre-flight enabled when:** `unprocessed count > 0` OR `trapped count > 0`. Disabled only when both are zero.

---

### Page 3 — Queue

**URL pattern:** `/pending/{path}` (e.g., `/pending/vides`, `/pending/adt`)  
**Menu location:** Operations  
**Note:** Page title and menu label is "Queued" — never "Pending."

**Purpose:** Staff review and authorize records before they are included in a submission batch. This is the human approval gate. No record leaves for a state agency without passing through this page's release mechanism.

**What it displays:**
- All active queue records (`released_at IS NULL`) for the customer
- Records grouped by patient (one row per patient, expand to see individual assessments)
- Per-record derived status: `holding`, `ready_to_release`, `trapped`, `flagged_for_review`
- Identifier information for WaMS-matching paths (Medicaid, SSN, WaMS Person ID with cascade explanation)
- Summary bar: count by status, releasable count (drives Release Clean button)
- "Release Clean" count = assessments with `error_count = 0` and `flag_reason IS NULL`, regardless of hold timing

**What it writes:**
| Action | What changes |
|--------|-------------|
| Release (individual) | `released_at`, `released_by` on one queue row |
| Release group (all for patient) | `released_at`, `released_by` on all patient's rows with `error_count = 0` |
| Release clean (all releasable) | `released_at`, `released_by` on all rows with `error_count = 0` and `flag_reason IS NULL` |
| Extend hold | `hold_until` extended by N days on one queue row |
| Flag | `flag_reason`, `flagged_by`, `flagged_at` set on one queue row |
| Unflag | `flag_reason`, `flagged_by`, `flagged_at` NULLed on one queue row |
| Notify | Sends NextGen task to clinician (stub — not yet wired to NextGen task API) |

**Critical design constraint:** Flag state lives in dedicated columns (`flag_reason`, `flagged_by`, `flagged_at`). It must never be read from or written to `error_details` JSONB. JSONB is for preflight error payloads only.

**What it does NOT do:** Run validation (Pre-Flight's job) or show batch history (Batches' job). Released records disappear from this page immediately.

---

### Page 4 — Batches

**URL pattern:** `/batches/{path}` (e.g., `/batches/vides`, `/batches/adt`)
**Menu location:** Operations

**Purpose:** Historical record of every submission batch sent (or attempted) to the state agency. Provides audit trail, SFTP/file path references, and agency response status.

**What it displays:**
- List of all batches in reverse chronological order (paginated)
- Per-batch: batch ID, submission timestamp, record count by type, SFTP path or HL7 file path, batch status, agency response status
- Expandable detail drawer: individual records in the batch with per-record response codes
- Agency response status: `accepted`, `partial_reject`, `pending_response` (or ACK/NAK for HL7 paths)

**Batch creation — two sources:**
1. **Automated** — scheduler triggers the Pipeline POST at configured times (e.g., 15:00 EST daily). No staff action required. This is the normal operating mode.
2. **Manual** — staff can enqueue a manual batch from the Batches page. This does NOT immediately submit; it schedules submission at the next configured submission window. Use case: staff have approved a set of records mid-day and want them included in the next scheduled run without waiting for the next day's automatic trigger.

**The manual "Create Batch" action:**
- Available as a button in the Batches page header
- Marks approved (released) queue records as "batched" and queues them for next scheduled submission
- Does NOT bypass the submission window — time-of-day scheduling is enforced by the pipeline layer, not the UI
- Shows a confirmation dialog: number of records to be included, estimated submission window

**What it does NOT do:** Release records from the queue (that is Queue's job) or show validation errors (that is Pre-Flight's job). The Batches page is read-mostly — the only write action is the manual batch enqueue.

**Data tables:** `batches` (ADT), `vides_batches` (VIDES), `hl7_messages`, and path-specific response tables.

---

### Page sequence and data flow summary

```
Pre-Flight ─────────────────────────────────────────────────────────────────┐
  Validates unprocessed records                                              │
  UPSERTs into {path}_queue (error_count, error_details, last_preflight_at) │
  Advances record status: unprocessed → queued                               │
  Reconciliation: clears error_count on trapped records with fixed data      │
                                                                             ▼
Queue ───────────────────────────────────────────────────────────────────────┐
  Staff review, hold, flag, release records                                  │
  Writes: released_at, hold_until, flag_reason/flagged_by/flagged_at        │
  Releasable = error_count = 0 AND flag_reason IS NULL                      │
                                                                             ▼
Pipeline ────────────────────────────────────────────────────────────────────┐
  Reads released queue records (released_at IS NOT NULL)                    │
  Builds submission files (HL7 batch / VIDES JSON / ISP JSON)               │
  Dispatches files (Mirth Connect / SFTP / direct API)                      │
  Advances record status: queued → submitted                                 │
  Creates batch record                                                       │
                                                                             ▼
Batches ─────────────────────────────────────────────────────────────────────
  Read-only history of submitted batches
  Agency response tracking: accepted / partial_reject / pending_response
  Manual "enqueue for next window" action
```

---

## 10. Canonical Table Inventory

Every submit path requires exactly the six table families below. Names follow the `{path}_` prefix convention. `{path}` is the short lowercase identifier for the submission type (e.g., `vides`, `adt`, `isp`).

**Before creating any new table:** verify it does not already exist under one of these family names. The existence of `vides_preflight_runs` alongside `vides_preflight_batches` is the canonical example of what happens when this check is skipped.

The `{path}_{subtype}` notation applies to paths whose source documents come in multiple types (e.g., VIDES adult / child / infant assessments). Single-document paths use a single record table.

---

### Family 1 — Record tables: `{path}_{subtype}_records`

One table per document subtype (or one table if the path has no subtypes). Carries all EHR source data plus a small set of Pryzma submission-tracking columns appended at the end. The EHR source columns are path- and EHR-specific; the Pryzma tracking columns below are universal.

**Pryzma tracking columns (universal — append after all EHR source columns):**

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL PRIMARY KEY | `{path}_{subtype}_record_id` in new paths |
| `patient_id` | INT NOT NULL REFERENCES patients(id) | |
| `customer_id` | INT NOT NULL REFERENCES customers(id) | |
| `status` | VARCHAR(20) NOT NULL DEFAULT `'unprocessed'` | Canonical ETL vocabulary only (Section 2). Never `'pending'`. |
| `ingest_change_type` | VARCHAR(20) | `'new'` \| `'update'` \| `'superseded'`. Required for locked-document paths. |
| `batch_id` | INTEGER | FK to `{path}_batches.id` — set when submitted. No FK constraint (set after batch creation). |
| `submitted_at` | TIMESTAMPTZ | |
| `response_code` | VARCHAR(10) | Agency-specific response code |
| `response_message` | VARCHAR(200) | |
| `response_at` | TIMESTAMPTZ | |
| `created_at` | TIMESTAMPTZ NOT NULL DEFAULT NOW() | |
| `updated_at` | TIMESTAMPTZ NOT NULL DEFAULT NOW() | |

**EHR source identifiers (conditional on EHR system):**

| Column | Type | Notes |
|--------|------|-------|
| `ng_person_id` | UUID | NextGen only — global patient UUID |
| `ng_enc_id` | UUID | NextGen only — global encounter UUID |
| `ng_created_by` | INTEGER | NextGen only — user_mstr.user_id |
| `ng_modified_by` | INTEGER | NextGen only |
| `ng_create_timestamp` | TIMESTAMPTZ | NextGen only |
| `ng_modify_timestamp` | TIMESTAMPTZ | NextGen only |

**Required indexes:** `(patient_id)`, `(customer_id)`, `(status)`, `(ng_person_id)` if NextGen path.

**Current divergence — VIDES:** `status DEFAULT 'pending'` on `vides_adult/child/infant_assessments` — should be `'unprocessed'`. Correct when the ADT refactor migration is written for VIDES as well.

---

### Family 2 — Queue table: `{path}_queue`

One table per path. Full canonical schema is in Section 3. Summary of required columns:

| Column | Type | Notes |
|--------|------|-------|
| `{path}_queue_id` | SERIAL PRIMARY KEY | |
| `assessment_table` | TEXT | Subtype discriminator — only for multi-subtype paths. Omit for single-type paths. |
| `assessment_id` | INTEGER NOT NULL | FK to source record table (no FK constraint — polymorphic for multi-subtype paths) |
| `customer_id` | INTEGER NOT NULL REFERENCES customers(id) | |
| `hold_until` | TIMESTAMPTZ | NULL = no hold |
| `released_at` | TIMESTAMPTZ | NULL = in queue; NOT NULL = removed from active view |
| `released_by` | VARCHAR(50) | Staff ID or `'auto'` |
| `error_count` | INTEGER NOT NULL DEFAULT 0 | 0 = clean; >0 = trapped |
| `error_details` | JSONB | Preflight error payload only — NOT a status store |
| `flag_reason` | TEXT | NULL = not flagged. Event-driven — dedicated column, never JSONB. |
| `flagged_by` | VARCHAR(50) | |
| `flagged_at` | TIMESTAMPTZ | |
| `notified_at` | TIMESTAMPTZ | Notification dedup guard |
| `notification_type` | VARCHAR(50) | `'task'` \| `'email'` \| etc. |
| `last_preflight_at` | TIMESTAMPTZ | |
| `created_at` | TIMESTAMPTZ NOT NULL DEFAULT NOW() | |
| `updated_at` | TIMESTAMPTZ NOT NULL DEFAULT NOW() | |

**Required constraints:** `UNIQUE (assessment_table, assessment_id)` for multi-subtype paths; `UNIQUE (assessment_id)` for single-type paths.

**Required indexes:** `(customer_id)`, partial index on `flag_reason WHERE flag_reason IS NOT NULL`.

**DO NOT CREATE:** A separate `{path}_preflight_runs` table. `{path}_preflight_batches` (Family 3) is the run history table. `vides_preflight_runs` is a known duplicate that will be removed.

---

### Family 3 — Preflight batch table: `{path}_preflight_batches`

One table per path. One row per POST to `/preflight/{path}`. This IS the run history table — the Pre-Flight page's Run History tab reads from it.

| Column | Type | Notes |
|--------|------|-------|
| `{path}_preflight_batch_id` | SERIAL PRIMARY KEY | Current VIDES impl uses `id` — new paths use the named convention |
| `customer_id` | INT NOT NULL REFERENCES customers(id) | |
| `preflight_id` | VARCHAR(50) NOT NULL UNIQUE | Format: `{PATH}-PF-{yyyymmdd}-{seq}` e.g. `VIDES-PF-20260504-001` |
| `status` | VARCHAR(20) NOT NULL DEFAULT `'running'` | `running` \| `errors_found` \| `all_clean` \| `failed` |
| `total_records` | INT NOT NULL DEFAULT 0 | Total records evaluated (current VIDES uses `total_assessments`) |
| `valid_records` | INT NOT NULL DEFAULT 0 | Records with no FATAL errors |
| `error_records` | INT NOT NULL DEFAULT 0 | Records with ≥1 FATAL error |
| `fix_file_path` | VARCHAR(500) | XLSX/CSV fix file generated for staff (optional) |
| `created_at` | TIMESTAMPTZ NOT NULL DEFAULT NOW() | Run start timestamp |
| `completed_at` | TIMESTAMPTZ | Run end timestamp |

**Conditional (multi-subtype paths only):**

| Column | Type | Notes |
|--------|------|-------|
| `{subtype_a}_count` | INT NOT NULL DEFAULT 0 | e.g. `adult_count` |
| `{subtype_b}_count` | INT NOT NULL DEFAULT 0 | e.g. `child_count` |
| `{subtype_c}_count` | INT NOT NULL DEFAULT 0 | e.g. `infant_count` |

**Required indexes:** `(customer_id, created_at DESC)`.

**Current divergence — VIDES:** Columns named `total_assessments`, `valid_assessments`, `error_assessments` instead of the canonical `total_records`, `valid_records`, `error_records`. Correct when the table is rebuilt or when ISP/ADT preflight tables are created.

---

### Family 4 — Preflight errors table: `{path}_preflight_errors`

One table per path. One row per validation error found during a preflight run. This is the persistent error store — the Validation Errors tab reads from it. Joined display fields (patient name, consumer_id, record_id) are resolved at query time via JOINs, not stored here.

| Column | Type | Notes |
|--------|------|-------|
| `{path}_preflight_error_id` | SERIAL PRIMARY KEY | Current VIDES impl uses `id` |
| `preflight_batch_id` | INT NOT NULL REFERENCES `{path}_preflight_batches`(id) ON DELETE CASCADE | |
| `patient_id` | INT NOT NULL REFERENCES patients(id) | |
| `record_id` | INT NOT NULL | FK to source record table |
| `record_subtype` | VARCHAR(20) | Subtype discriminator for multi-subtype paths (`'adult'` \| `'child'` \| `'infant'`). Omit for single-type paths. |
| `error_code` | VARCHAR(50) NOT NULL | Structured code e.g. `VIDES_001`, `ADT_REQ_PID_07` |
| `error_field` | VARCHAR(100) NOT NULL | Field name or question key that failed |
| `error_section` | VARCHAR(100) NOT NULL | Logical grouping for UI display |
| `error_message` | TEXT NOT NULL | Human-readable description |
| `original_value` | TEXT | Value that failed (NULL if field was absent) |
| `severity` | VARCHAR(7) NOT NULL | `'FATAL'` \| `'WARNING'` — CHECK constraint required |
| `status` | VARCHAR(10) NOT NULL DEFAULT `'pending'` | `'pending'` \| `'fixed'` — this is error fix-tracking status, NOT ETL status vocabulary |
| `fixed_value` | TEXT | Corrected value, if staff entered one |
| `fixed_at` | TIMESTAMPTZ | |
| `fixed_by` | VARCHAR(100) | Username or `'dashboard'` |
| `created_at` | TIMESTAMPTZ NOT NULL DEFAULT NOW() | |

**Required indexes:** `(preflight_batch_id)`, `(patient_id)`, `(record_id, record_subtype)`, partial on `(status) WHERE status = 'pending'`, `(severity)`.

**Note on `status` vocabulary:** The values `'pending'` and `'fixed'` here are error resolution states, not ETL states. They do not belong to the canonical ETL vocabulary (Section 2). The prohibition on `'pending'` applies to ETL status columns only.

---

### Family 5 — Submission batch table: `{path}_batches`

One table per path. One row per submission dispatch to the state agency.

| Column | Type | Notes |
|--------|------|-------|
| `{path}_batch_id` | SERIAL PRIMARY KEY | Current ADT/VIDES impls use `id` |
| `customer_id` | INT NOT NULL REFERENCES customers(id) | Missing from ADT `batches` — add in ADT refactor |
| `batch_id` | VARCHAR(50) NOT NULL UNIQUE | Format: `{PATH}-B-{yyyymmdd}-{6-digit-suffix}` |
| `status` | VARCHAR(20) NOT NULL DEFAULT `'processing'` | `processing` \| `completed` \| `failed` \| `partial` |
| `total_records` | INT NOT NULL DEFAULT 0 | |
| `accepted_count` | INT NOT NULL DEFAULT 0 | |
| `rejected_count` | INT NOT NULL DEFAULT 0 | |
| `submission_file_path` | VARCHAR(500) | Path of submitted file (SFTP path, HL7 file path, etc.). Current ADT uses `hl7_file_path`; VIDES uses `sftp_file_path`. Canon is `submission_file_path`. |
| `response_status` | VARCHAR(20) | `NULL` \| `pending_response` \| `accepted` \| `partial_reject` \| `rejected` |
| `started_at` | TIMESTAMPTZ | |
| `completed_at` | TIMESTAMPTZ | |
| `created_at` | TIMESTAMPTZ NOT NULL DEFAULT NOW() | |

**Conditional (multi-subtype paths only):**

| Column | Type | Notes |
|--------|------|-------|
| `{subtype_a}_count` | INT NOT NULL DEFAULT 0 | |
| `{subtype_b}_count` | INT NOT NULL DEFAULT 0 | |
| `{subtype_c}_count` | INT NOT NULL DEFAULT 0 | |

**Required indexes:** `(customer_id)`, `(status)`, `(created_at DESC)`.

**Current divergences:**
- ADT `batches`: missing `customer_id`, missing `response_status`, column named `hl7_file_path` instead of `submission_file_path`
- VIDES `vides_batches`: column named `sftp_file_path` instead of `submission_file_path`

---

### Family 6 — Submission messages table: `{path}_messages`

One table per path. One row per individual record within a submission batch. Optional — only needed when per-record response tracking is required (HL7 ACK/NAK paths always need it; SFTP-response paths may need it).

| Column | Type | Notes |
|--------|------|-------|
| `{path}_message_id` | SERIAL PRIMARY KEY | Current ADT impl uses `id` in `hl7_messages` |
| `batch_id` | INT NOT NULL REFERENCES `{path}_batches`(id) ON DELETE CASCADE | |
| `patient_id` | INT REFERENCES patients(id) ON DELETE SET NULL | |
| `record_id` | INT | FK to source record table |
| `record_subtype` | VARCHAR(20) | Subtype discriminator for multi-subtype paths |
| `message_control_id` | TEXT UNIQUE | Path-specific unique message identifier |
| `status` | VARCHAR(20) DEFAULT `'pending'` | Transmission status — not ETL vocabulary |
| `sent_at` | TIMESTAMPTZ | |
| `ack_received_at` | TIMESTAMPTZ | |
| `response_code` | VARCHAR(10) | Agency response code (`AA` / `AE` / `AR` for HL7; path-specific for others) |
| `response_message` | TEXT | |
| `created_at` | TIMESTAMPTZ NOT NULL DEFAULT NOW() | |
| `updated_at` | TIMESTAMPTZ NOT NULL DEFAULT NOW() | |

**HL7-specific additions (ADT path only):**

| Column | Type | Notes |
|--------|------|-------|
| `message_type` | TEXT | `A01` \| `A03` \| `A08` \| `A05` |
| `hl7_content` | TEXT | Full HL7 message text |
| `validation_status` | TEXT | Pre-send validation result |
| `validation_errors_json` | TEXT | Serialized validation errors |

**Required indexes:** `(batch_id)`, `(patient_id)`, `(message_control_id)`.

---

### Cross-path shared tables

These tables are NOT prefixed with a path name. They are shared infrastructure used by all paths.

| Table | Purpose |
|-------|---------|
| `customers` | Customer/agency configuration |
| `patients` | Patient demographics + EHR identifiers |
| `insurances` | Coverage records (Medicaid number source for VIDES WaMS cascade) |
| `customer_submission_types` | Which paths are active per customer; drives SubmissionTypeContext toggle |
| `nextgen_users` | Cached NextGen staff directory |
| `nextgen_tasks` | Outbound NextGen task tracking (one per patient error notification) |
| `pipeline_logs` | Cross-path pipeline audit log |
| `ai_audit_log` | All AI interactions for compliance |

---

### Current implementation summary

| Table family | VIDES | ADT | ISP |
|---|---|---|---|
| Record tables | `vides_adult/child/infant_assessments` ⚠ | `patient_visits` + `patients` | — |
| Queue table | `vides_queue` ✅ | `submission_hold_queue` ⚠ | — |
| Preflight batches | `vides_preflight_batches` ✅ | `preflight_batches` ⚠ | — |
| Preflight errors | `vides_preflight_errors` ✅ | `validation_errors` ⚠ | — |
| Submission batches | `vides_batches` ⚠ | `batches` ⚠ | — |
| Submission messages | *(not yet built)* | `hl7_messages` ⚠ | — |

**Key:** ✅ Aligned to canon · ⚠ Exists but diverges from canon · — Not yet built

**VIDES record table ⚠:** `status DEFAULT 'pending'` — should be `'unprocessed'`.

**ADT queue ⚠:** `submission_hold_queue` predates canonical design; missing `error_count`, `error_details`, `flag_reason`, `flagged_by`, `flagged_at`, `last_preflight_at`, `notified_at`. Alignment required before new ADT queue features are built.

**ADT preflight ⚠:** `preflight_batches` and `validation_errors` predate canonical design; column naming diverges. Evaluate during ADT queue refactor.

**Both batch tables ⚠:** `submission_file_path` column is named `hl7_file_path` (ADT) and `sftp_file_path` (VIDES). Rename in next migration touching each table.

**ADT batch ⚠:** Missing `customer_id` and `response_status`.

**Deprecated — remove:** `vides_preflight_runs` (migration 029). Route now writes to `vides_preflight_batches`. Drop this table once the route is fully wired to the correct table.

---

## 8. Future SRE Instance Checklist

When building a new SRE instance (new state, new EHR, or new submission path):

1. **Classify each submission path's source document type** — mutable or locked?
2. **Include `superseded`** in status vocabulary for all locked-document paths
3. **Create a dedicated queue table** per canonical schema for each path (Section 3), including flag columns from day one
4. **Do not reuse `submission_hold_queue`** — create a new path-specific queue table
5. **Implement pre-flight with both roles** (forward path + reconciliation pass)
6. **Use canonical status values only** — no path-specific synonyms
7. **Apply UI vocabulary rules** — "Queued" not "Pending"
8. **Build all four canonical pages** (Section 9): Pipeline, Pre-Flight, Queue, Batches — one set per path
9. **Create all six table families** (Section 10) using the canonical column sets — check the inventory before creating any new table
