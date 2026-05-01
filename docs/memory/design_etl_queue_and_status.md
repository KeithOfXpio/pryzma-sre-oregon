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
  record_id         INTEGER NOT NULL,        -- FK to path-specific record table
  customer_id       INTEGER NOT NULL REFERENCES customers(id),

  -- Hold management
  -- hold_until NULL  = no hold; eligible for next scheduled batch
  -- hold_until set   = held until timestamp; auto-released when expired or staff releases early
  hold_until        TIMESTAMPTZ,
  released_at       TIMESTAMPTZ,
  released_by       VARCHAR(50),             -- staff ID or 'auto' for scheduled release

  -- Error / reconciliation state
  -- error_count 0    = clean; eligible for batch (subject to hold)
  -- error_count > 0  = trapped; pre-flight reconciliation must clear before batch eligibility
  error_count       INTEGER NOT NULL DEFAULT 0,
  error_details     JSONB,                   -- current validation errors from last pre-flight run
  last_preflight_at TIMESTAMPTZ,

  -- Notification deduplication
  -- Prevents NextGen task spam on every pre-flight cycle for the same standing error
  notified_at       TIMESTAMPTZ,
  notification_type VARCHAR(50),             -- 'task' | 'email' | etc.

  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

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
- **Queue table:** `vides_queue` (to be created — see Section 6)

### ISP path (future)

- **Error frequency:** TBD
- **Volume:** TBD
- **`superseded`:** Required — ISP documents are electronically signed
- **Queue table:** `isp_queue` (to be created when ISP path is built)

---

## 6. Current Implementation vs Target Design

### ADT `submission_hold_queue` — v1 approximation

The existing `submission_hold_queue` table predates this design. It partially implements the queue concept but does not fully match the canonical schema.

**Known gaps:**
- `hold_status` column uses the old vocabulary (`holding`, `manually_released`, `auto_released`, `submitted`) rather than the canonical column design (`hold_until`, `released_at`, `released_by`)
- `error_count`, `error_details`, `last_preflight_at`, `notified_at` columns do not exist
- Pre-flight reconciliation pass (Role 2 above) not yet implemented for ADT

**Required migration:** Align `submission_hold_queue` to the canonical schema. This is a significant but required task. Do not build new features on top of the v1 schema.

### VIDES queue table — not yet created

`vides_queue` table does not exist. VIDES assessment records currently use `status = 'pending'` on the assessment table to serve both ETL state and queue state — a direct violation of the two-dimension rule.

**Required work:**
1. Create `vides_queue` table per canonical schema
2. Rename assessment table status value `'pending'` → `'unprocessed'`
3. Implement VIDES pre-flight as reconciliation engine (both roles)
4. Update all queries and API routes that reference `status = 'pending'` on assessment tables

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

## 8. Future SRE Instance Checklist

When building a new SRE instance (new state, new EHR, or new submission path):

1. **Classify each submission path's source document type** — mutable or locked?
2. **Include `superseded`** in status vocabulary for all locked-document paths
3. **Create a dedicated queue table** per canonical schema for each path
4. **Do not reuse `submission_hold_queue`** — create a new path-specific queue table
5. **Implement pre-flight with both roles** (forward path + reconciliation pass)
6. **Use canonical status values only** — no path-specific synonyms
7. **Apply UI vocabulary rules** — "Queued" not "Pending"
