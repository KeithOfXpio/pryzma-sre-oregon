# Pryzma SRE — Change Specification for NextGen SP Integration
**Author:** Keith (via Claude)
**Date:** 2026-02-24
**Branch:** `claude/elastic-herschel` → PR #1
**For:** Thad
**Status:** SRE IMPLEMENTATION COMPLETE — BLOCKED ON NEXTGEN (see Current Status below)

---

## Current Status (as of 2026-02-26)

### What Thad has completed

All SRE-side changes from Sections 1–3 are implemented and merged to `master`:

- ✅ Migration 009 (`009_nextgen_timestamps_and_extraction_id.sql`) — schema columns + indexes
- ✅ Migration 010 (`010_submission_status_view_v2.sql`) — updated `submission_status` view
- ✅ `POST /api/v1/extract` — accepts and stores `create_timestamp`, `modify_timestamp`, `extraction_id`
- ✅ `GET /api/v1/submission-status` — returns new fields; supports `?extraction_id=` query param

### One outstanding SRE action (Thad)

Migrations 009 and 010 were not added to the `/api/admin/run-migration` route allowlist.
The Railway database is therefore missing the new columns, and both `/api/v1/extract` and
`/api/v1/submission-status` currently return errors when called.

**Action:** Add the two migration names to the allowlist array in
`app/api/admin/run-migration/route.ts`, deploy to Railway, then trigger each migration:

```
POST /api/admin/run-migration  { "migration": "009_nextgen_timestamps_and_extraction_id" }
POST /api/admin/run-migration  { "migration": "010_submission_status_view_v2" }
```

### Current blockers (awaiting NextGen)

Keith and Thad are both blocked on two external dependencies from NextGen. No further
development work on either side can be completed until these are resolved.

**Blocker 1 — Database access / SP-to-SRE connection**
NextGen must grant access to the SQL Server environment so the stored procedure
(`usp_pryzma_dbhds_extract_push`) can establish a live HTTP connection to the Pryzma SRE.
Until that access is granted, end-to-end testing of the push/pull flow is not possible
regardless of the SRE's readiness.

**Blocker 2 — NextGen source table development**
The SP's `vw_pryzma_dbhds_extract` view currently uses placeholder `NULL` columns for:

| Placeholder | What's needed | Why it's blocked |
|---|---|---|
| `create_timestamp` / `modify_timestamp` | Actual `table.column` from NextGen app | NextGen hasn't built/exposed the source tables yet |
| ZBB fields 1–16 (crisis screening data) | Actual `table.column` references | Same — awaiting NextGen development |

Once NextGen provides these table/column references, Keith can wire them into the view and
implement the 3-case change detection WHERE clause in the SP (Section 4.3).

### Path forward when blockers are resolved

1. Thad applies migrations 009/010 to Railway *(see outstanding action above)*
2. NextGen grants DB access and provides source table/column names
3. Keith wires `create_timestamp`, `modify_timestamp`, and ZBB 1–16 columns into `vw_pryzma_dbhds_extract`
4. Keith implements 3-case change detection logic in the push SP (Section 4.3)
5. End-to-end test: run the SP → verify records land in Pryzma → verify status query returns correct data

---

## Background

The NextGen SQL Server stored procedure (`usp_pryzma_dbhds_extract_push`) uses a delta-push
pattern: on each run it compares records in NextGen against what the SRE has already seen, and
only pushes records that are **new** or **changed**. This avoids re-pushing thousands of
unchanged records on every job execution.

For that comparison to work, the SRE must store — and return — two pieces of metadata that
currently exist in NextGen but are not stored in Pryzma:

| Metadata Field | What It Is | Why It's Needed |
|---|---|---|
| `ng_create_timestamp` | Immutable NextGen record creation timestamp | Identifies a record the SRE has never seen before |
| `ng_modify_timestamp` | NextGen last-modified timestamp (NULL until first edit) | Identifies a record the SRE has seen but that has since changed |
| `extraction_id` | SP run ID, scoped per push batch | Scopes the results query to only the records pushed in a given run |

Without these fields:
- The SP cannot perform per-record change detection — it can only use a coarse watermark
  against the SP's own `last_sync_at` timestamp.
- The results query (`usp_pryzma_results_query`) must fetch ALL records ever submitted to
  determine what changed, which grows unbounded as volume accumulates.

---

## Section 1 — PostgreSQL Schema Changes

### 1.1 Add timestamp columns to `patients`

```sql
ALTER TABLE patients
    ADD COLUMN ng_create_timestamp  TIMESTAMPTZ  NULL,
    ADD COLUMN ng_modify_timestamp  TIMESTAMPTZ  NULL;

COMMENT ON COLUMN patients.ng_create_timestamp IS
    'Verbatim create_timestamp from NextGen source record. Immutable after first push.
     Used by the NextGen SP to detect records the SRE has never received.';

COMMENT ON COLUMN patients.ng_modify_timestamp IS
    'Verbatim modify_timestamp from NextGen source record (NULL until first NextGen edit).
     Used by the NextGen SP to detect records that have changed since last push.';
```

**Index** (supports the status endpoint WHERE clause — see Section 3):

```sql
CREATE INDEX idx_patients_ng_modify_timestamp
    ON patients (ng_modify_timestamp)
    WHERE ng_modify_timestamp IS NOT NULL;
```

---

### 1.2 Add timestamp columns to `patient_visits`

```sql
ALTER TABLE patient_visits
    ADD COLUMN ng_create_timestamp  TIMESTAMPTZ  NULL,
    ADD COLUMN ng_modify_timestamp  TIMESTAMPTZ  NULL;

COMMENT ON COLUMN patient_visits.ng_create_timestamp IS
    'Verbatim create_timestamp from NextGen visit record. Immutable after first push.';

COMMENT ON COLUMN patient_visits.ng_modify_timestamp IS
    'Verbatim modify_timestamp from NextGen visit record.
     NULL until the NextGen visit record is first edited after initial creation.';
```

**Index:**

```sql
CREATE INDEX idx_patient_visits_ng_modify_timestamp
    ON patient_visits (ng_modify_timestamp)
    WHERE ng_modify_timestamp IS NOT NULL;
```

---

### 1.3 Add `extraction_id` to `patient_visits`

The `extraction_id` is generated by the push SP at the start of each run. It identifies
which batch a record was submitted in, enabling the results query to fetch only that batch.

```sql
ALTER TABLE patient_visits
    ADD COLUMN extraction_id  TEXT  NULL;

COMMENT ON COLUMN patient_visits.extraction_id IS
    'Opaque run ID assigned by the NextGen SP for the push batch in which this visit
     record was submitted. Format: {agency_code}-{YYYYMMDD}-{HHmmss} (e.g. 23A-20260224-080012).
     Used by the results query SP to scope lookups to a single batch rather than all-time.
     NULL for records pushed before this column was added.';
```

**Index** (results query filters on this):

```sql
CREATE INDEX idx_patient_visits_extraction_id
    ON patient_visits (extraction_id)
    WHERE extraction_id IS NOT NULL;
```

> **Why `patient_visits` and not `hl7_messages`?**
> The extraction_id needs to be joinable at the record level for the status query. `patient_visits`
> is the central table for per-record status and is already joined in the `submission_status` view.
> Adding it there avoids a separate lookup. If you prefer a dedicated `extraction_tracking` table
> for normalization, that's fine too — just update Section 3 accordingly.

---

### 1.4 Migration file naming

Following the existing convention, create:

```
database/migrations/009_nextgen_timestamps_and_extraction_id.sql
```

Include all four `ALTER TABLE` statements and all three `CREATE INDEX` statements.

---

## Section 2 — `POST /api/v1/extract` Changes

**File:** `app/api/v1/extract/route.ts`

### 2.1 Accept new fields in the incoming record payload

The push SP will include these fields on every record in the JSON payload:

```json
{
  "api_key": "...",
  "agency_code": "23A",
  "records": [
    {
      "consumer_id": "C-10042",
      "visit_number": "V-98231",
      "message_type": "A01",
      "create_timestamp": "2025-11-14T09:22:00Z",
      "modify_timestamp": null,
      "extraction_id": "23A-20260224-080012",
      ...all existing ZAA fields...
    }
  ]
}
```

Field definitions:

| Field | Type | Required | Notes |
|---|---|---|---|
| `create_timestamp` | ISO 8601 string or null | No (nullable) | Pass-through from NextGen; store verbatim |
| `modify_timestamp` | ISO 8601 string or null | No (nullable) | Pass-through from NextGen; NULL until first edit |
| `extraction_id` | string | No (nullable) | Identifies the SP push run; format documented in Section 1.3 |

These fields are **metadata only** — they do not affect validation logic, HL7 construction,
or existing rejection behavior.

### 2.2 Store the fields on upsert

In the patient upsert block:

```typescript
// When inserting a new patient:
await patientQueries.insert({
  ...existingFields,
  ng_create_timestamp: record.create_timestamp ?? null,
  ng_modify_timestamp: record.modify_timestamp ?? null,
});

// When updating an existing patient:
// Only update ng_modify_timestamp — never overwrite ng_create_timestamp.
await patientQueries.update(existingPatient.id, {
  ...updatedDemographics,
  ng_modify_timestamp: record.modify_timestamp ?? null,
});
```

In the visit upsert block:

```typescript
// When inserting a new visit:
await visitQueries.insert({
  ...existingFields,
  ng_create_timestamp: record.create_timestamp ?? null,
  ng_modify_timestamp: record.modify_timestamp ?? null,
  extraction_id: record.extraction_id ?? null,
});

// When updating an existing visit:
await visitQueries.update(existingVisit.id, {
  ...updatedVisitFields,
  ng_modify_timestamp: record.modify_timestamp ?? null,
  extraction_id: record.extraction_id ?? null,  // overwrite with latest run
});
```

> **Rule:** `ng_create_timestamp` is **never overwritten** on UPDATE. It reflects the
> moment NextGen first created the record and is immutable. Only `ng_modify_timestamp`
> and `extraction_id` are refreshed on subsequent pushes.

### 2.3 No change to response shape

The extract endpoint response does not need to return these fields. The results query
(Section 3) handles the read-back.

---

## Section 3 — `GET /api/v1/submission-status` Changes

**File:** `app/api/v1/submission-status/route.ts`

### 3.1 Add new fields to the response per-record object

Current response shape (per record):

```json
{
  "consumer_id": "C-10042",
  "visit_number": "V-98231",
  "message_type": "A01",
  "status": "accepted",
  "error_summary": null,
  "open_error_count": 0,
  "updated_since": "2026-02-24T08:05:00Z",
  "message_control_id": "MSG-0001234"
}
```

**New response shape** (additions in bold):

```json
{
  "consumer_id": "C-10042",
  "visit_number": "V-98231",
  "message_type": "A01",
  "status": "accepted",
  "error_summary": null,
  "open_error_count": 0,
  "updated_since": "2026-02-24T08:05:00Z",
  "message_control_id": "MSG-0001234",
  "ng_create_timestamp": "2025-11-14T09:22:00Z",
  "ng_modify_timestamp": null,
  "extraction_id": "23A-20260224-080012"
}
```

New fields:

| Field | Type | Nullable | Source |
|---|---|---|---|
| `ng_create_timestamp` | ISO 8601 string | Yes | `patient_visits.ng_create_timestamp` (or `patients.ng_create_timestamp`) |
| `ng_modify_timestamp` | ISO 8601 string | Yes | `patient_visits.ng_modify_timestamp` |
| `extraction_id` | string | Yes | `patient_visits.extraction_id` |

### 3.2 Add `?extraction_id=` query parameter

Allow the results SP to scope its query to a single push run:

```
GET /api/v1/submission-status?extraction_id=23A-20260224-080012
```

This is the primary performance lever. Without it, the query fetches all records matching
`?since=` — which grows over time. With `?extraction_id=`, the query is bounded to exactly
the records pushed in one run, regardless of total database size.

Combining with `?since=` is fine; both filters can be applied together (AND logic).

### 3.3 Update the `submission_status` view (or inline query)

If the endpoint reads from the `submission_status` view, add the new columns to the view
definition in `database/migrations/007_submission_status_view.sql` (or create a new
migration `010_submission_status_view_v2.sql` that drops and recreates the view):

```sql
-- Add to the SELECT in the submission_status view:
pv.ng_create_timestamp,
pv.ng_modify_timestamp,
pv.extraction_id
```

If the endpoint uses an inline query, add the same columns to the SELECT list and the
WHERE clause for `?extraction_id=` filtering:

```sql
WHERE (p_extraction_id IS NULL OR pv.extraction_id = p_extraction_id)
  AND (p_since IS NULL OR GREATEST(pv.updated_at, COALESCE(m.updated_at, pv.updated_at)) > p_since)
```

---

## Section 4 — NextGen Side Changes (For Reference)

These are the corresponding changes on the SQL Server / NextGen side that Keith will
implement after the Pryzma SRE changes are deployed. Documented here for alignment.

### 4.1 `dbo.pryzma_extraction_log` — add timestamp columns

```sql
ALTER TABLE dbo.pryzma_extraction_log
    ADD ng_create_timestamp  DATETIME2  NULL,
        ng_modify_timestamp  DATETIME2  NULL;
```

The push SP will populate these from NextGen source tables when it inserts/updates log rows.
The results SP will use the returned values from `/api/v1/submission-status` to keep them
current.

### 4.2 `dbo.vw_pryzma_dbhds_extract` — expose source timestamps

The view that feeds the push SP must expose `create_timestamp` and `modify_timestamp` from
the underlying NextGen application tables. The specific table/column names are pending the
NextGen application build completing — these are placeholder columns in the SP for now.

### 4.3 Change detection logic in the push SP

Once the SRE stores and returns timestamps, the push SP WHERE clause will use this logic:

```
Case 1 — New record (SRE has never seen it):
    NOT EXISTS (SELECT 1 FROM pryzma_extraction_log WHERE consumer_id = @cid AND visit_number = @vnum)

Case 2 — Seen, but unchanged (skip it):
    EXISTS (log row)
    AND (NextGen.modify_timestamp IS NULL
         OR NextGen.modify_timestamp = log.ng_modify_timestamp)

Case 3 — Seen, and changed since last push (push it again):
    EXISTS (log row)
    AND NextGen.modify_timestamp IS NOT NULL
    AND (log.ng_modify_timestamp IS NULL
         OR NextGen.modify_timestamp > log.ng_modify_timestamp)
```

Only Cases 1 and 3 result in records being included in the push payload.

---

## Section 5 — Performance Rationale

### Why per-record timestamps instead of a coarse watermark

A simple watermark (`WHERE source_modified_at > @last_sync_at`) compares **all active
records** on every run. After 12 months of data accumulation, a Monday morning job might
scan 50,000 visit records to find 200 that changed since Friday — 249x unnecessary work.

Per-record timestamp comparison limits the comparison set to only records the SP has
already seen and logged. The SP's inner join to `pryzma_extraction_log` means the
comparison set is bounded by the number of records ever pushed, not the total NextGen
population.

### Why `extraction_id` per record

Even with per-record timestamps, the results query still needs to know *which* records
to check. Without `extraction_id`, the SP would have to query
`WHERE consumer_id IN (SELECT consumer_id FROM pryzma_extraction_log WHERE
last_updated_at > @last_results_query_at)` — a full log scan.

With `extraction_id`, the query becomes:
`WHERE extraction_id = '23A-20260224-080012'` — an indexed point lookup that is O(n) in
the size of the batch, not O(n) in the size of the total log.

### Projected impact at scale

| Volume | Without extraction_id | With extraction_id |
|---|---|---|
| 500 patients, 2 runs/day | ~1,000 rows scanned | ~50 rows scanned (1-day delta) |
| 5,000 patients, 2 runs/day | ~10,000 rows scanned | ~100–500 rows scanned |
| 50,000 patients, 2 runs/day | ~100,000 rows scanned | ~500–2,000 rows scanned |

The extraction_id optimization becomes critical at 3–6 months of production data. It
costs nothing to implement now and prevents a performance cliff later.

---

## Section 6 — Migration Checklist for Thad

**Legend:** ✅ Complete · ⚠️ Outstanding · ⏸ Blocked (awaiting NextGen)

- ✅ Create `database/migrations/009_nextgen_timestamps_and_extraction_id.sql`
  - ✅ `ALTER TABLE patients ADD COLUMN ng_create_timestamp / ng_modify_timestamp`
  - ✅ `ALTER TABLE patient_visits ADD COLUMN ng_create_timestamp / ng_modify_timestamp / extraction_id`
  - ✅ Three `CREATE INDEX` statements (see Section 1)
- ✅ Update `app/api/v1/extract/route.ts`
  - ✅ Accept `create_timestamp`, `modify_timestamp`, `extraction_id` from incoming record
  - ✅ Store on patient upsert (never overwrite `ng_create_timestamp`)
  - ✅ Store on visit upsert
- ✅ Update `app/api/v1/submission-status/route.ts`
  - ✅ Return `ng_create_timestamp`, `ng_modify_timestamp`, `extraction_id` per record
  - ✅ Support `?extraction_id=` query parameter
- ✅ Update `submission_status` view (migration 010)
  - ✅ Add `ng_create_timestamp`, `ng_modify_timestamp`, `extraction_id` to SELECT
- ✅ Run `npm run build` — confirmed clean
- ✅ Deploy to Railway
- ⚠️ **Add migrations 009 and 010 to `/api/admin/run-migration` allowlist and trigger them**
  - Railway DB is currently missing the new columns — both extract and submission-status endpoints fail until this is done
- ⏸ Wire `create_timestamp` / `modify_timestamp` into `vw_pryzma_dbhds_extract` (blocked: NextGen source tables)
- ⏸ Wire ZBB fields 1–16 into `vw_pryzma_dbhds_extract` (blocked: NextGen source tables)
- ⏸ Implement 3-case change detection WHERE clause in push SP (blocked: requires above columns + DB access)

---

## Appendix A — JSON Payload Examples

### Push payload (after SP update)

```json
POST /api/v1/extract
X-API-Key: <api-key>
Content-Type: application/json

{
  "api_key": "prz-dev-xxxx",
  "agency_code": "23A",
  "records": [
    {
      "consumer_id": "C-10042",
      "visit_number": "V-98231",
      "message_type": "A01",
      "create_timestamp": "2025-11-14T09:22:00Z",
      "modify_timestamp": "2026-01-08T14:05:33Z",
      "extraction_id": "23A-20260224-080012",
      "first_name": "Jane",
      "last_name": "Smith",
      "date_of_birth": "1985-04-22",
      "gender_code": "02A",
      "admission_date": "2026-02-20",
      "...": "...all other ZAA fields..."
    }
  ]
}
```

### Status response (after endpoint update)

```json
GET /api/v1/submission-status?extraction_id=23A-20260224-080012
x-api-key: <api-key>

{
  "agency_code": "23A",
  "record_count": 47,
  "as_of": "2026-02-24T16:00:05Z",
  "extraction_id": "23A-20260224-080012",
  "records": [
    {
      "consumer_id": "C-10042",
      "visit_number": "V-98231",
      "message_type": "A01",
      "status": "accepted",
      "error_summary": null,
      "open_error_count": 0,
      "updated_since": "2026-02-24T08:05:00Z",
      "message_control_id": "MSG-0001234",
      "ng_create_timestamp": "2025-11-14T09:22:00Z",
      "ng_modify_timestamp": "2026-01-08T14:05:33Z",
      "extraction_id": "23A-20260224-080012"
    }
  ]
}
```

---

## Appendix B — Files Touched

| File | Change Type |
|---|---|
| `database/migrations/009_nextgen_timestamps_and_extraction_id.sql` | **NEW** |
| `database/migrations/010_submission_status_view_v2.sql` | **NEW** (or edit 007) |
| `app/api/v1/extract/route.ts` | **MODIFY** |
| `app/api/v1/submission-status/route.ts` | **MODIFY** |
| `database/schema-postgres.sql` | **MODIFY** (keep in sync with migrations) |

No changes required to:
- `lib/validation-engine-db.ts` (timestamps are metadata, not validated)
- `lib/submission/hl7-builder.ts` (timestamps don't appear in HL7 messages)
- `app/api/admin/seed/route.ts` (no seed data for these columns needed)
