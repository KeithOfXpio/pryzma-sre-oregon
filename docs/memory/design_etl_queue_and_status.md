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
