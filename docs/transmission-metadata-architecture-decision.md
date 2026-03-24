# Transmission Metadata Architecture Decision — SRE as Single Source of Truth

**Author:** Keith (Xpio Health)
**Date:** March 2026
**For:** Thad Dickson — architecture decision for Pryzma SRE and NextGen SQL SP integration

---

## 1. Decision Summary

The SRE's PostgreSQL database is the **sole authoritative source** for per-record submission status. The NextGen SQL SP queries the SRE API at the start of each extraction cycle and holds results in **temporary/session-scoped storage only**. No permanent submission status tables are created in NextGen.

This document explains the decision, the alternatives we evaluated, why they were rejected, and the guardrails that must be maintained.

---

## 2. Architecture: SRE Truth + SP Temp Storage

The SQL SP's core delta logic determines which records to pull from NextGen:

```
FOR EACH record in NextGen:
  IF no ng_modify_timestamp → new record, pull it
  IF ng_modify_timestamp > last accepted submission date → changed record, pull it
  ELSE → skip (already submitted, no changes)
```

### How the SP Gets Submission Status

```
┌───────────────────────────────────────────────────────────────┐
│                    SP EXTRACTION CYCLE                         │
│                                                               │
│  1. SP calls GET /api/v1/submission-status?since={last_run}  │
│     → One bulk HTTPS call, returns all records updated since  │
│       last extraction                                         │
│                                                               │
│  2. SP stores results in SQL Server temp table                │
│     → Session-scoped, discarded when SP completes             │
│                                                               │
│  3. SP joins NextGen records against temp table               │
│     → Determines new, changed, and rejected records           │
│     → Sub-millisecond local join performance                  │
│                                                               │
│  4. SP pushes new/changed records to SRE                      │
│     → POST /api/v1/extract                                    │
│                                                               │
│  5. SP completes, temp storage naturally discarded            │
│     → Every cycle starts clean from the SRE                   │
└───────────────────────────────────────────────────────────────┘
```

### SP Temp Table Structure

```sql
-- In NextGen SQL Server — created at start of each SP execution, discarded on completion
CREATE TABLE #sre_submission_status (
    consumer_id        VARCHAR(50),
    visit_number       VARCHAR(50),
    sre_status         VARCHAR(20),    -- never_sent, pending, holding, accepted, rejected,
                                       -- flagged_for_review, awaiting_document
    last_sent_at       DATETIME,
    ack_received_at    DATETIME,
    hold_until         DATETIME,       -- NULL if not held
    error_summary      NVARCHAR(MAX),  -- NULL if no errors
    PRIMARY KEY (consumer_id, visit_number)
);
```

### SP Delta Query

```sql
-- New records: exist in NextGen, not in SRE status
SELECT ng.*
FROM NextGen_Records ng
LEFT JOIN #sre_submission_status ss
    ON ng.consumer_id = ss.consumer_id
    AND ng.visit_number = ss.visit_number
WHERE ss.consumer_id IS NULL

UNION ALL

-- Changed records: NextGen modify_timestamp > SRE's last accepted date
SELECT ng.*
FROM NextGen_Records ng
JOIN #sre_submission_status ss
    ON ng.consumer_id = ss.consumer_id
    AND ng.visit_number = ss.visit_number
WHERE ss.sre_status = 'accepted'
    AND ng.modify_timestamp > ss.ack_received_at

UNION ALL

-- Previously rejected, may have been fixed
SELECT ng.*
FROM NextGen_Records ng
JOIN #sre_submission_status ss
    ON ng.consumer_id = ss.consumer_id
    AND ng.visit_number = ss.visit_number
WHERE ss.sre_status = 'rejected'
    AND ng.modify_timestamp > ss.ack_received_at
```

---

## 3. Why NOT a Permanent NextGen Table

We evaluated three options before arriving at this architecture:

### Option A: Query the SRE Remotely (Direct API)

The SP calls the SRE API for every delta comparison, with no local storage at all.

- **Pros:** Always real-time, no stale data risk, simplest architecture
- **Cons:** Network latency on every comparison; if SRE is down, SP can't run at all
- **Verdict:** Viable but fragile. A single network failure blocks the entire extraction cycle.

### Option B: Permanent `sre_submission_cache` Table in NextGen

After the SRE processes a batch, it pushes status back to a permanent NextGen table. The SP queries this local table for delta comparison.

- **Pros:** Sub-millisecond query speed, no network dependency during SP execution
- **Cons:**
  - **Stale data** — If sync fails, SP makes decisions on outdated status. A record marked "pending" locally might actually be "rejected" in the SRE.
  - **Dual source of truth** — SRE says "rejected" but NextGen table says "pending." Which is correct? Staff and systems get conflicting answers.
  - **Sync maintenance burden** — Requires a push mechanism from SRE → NextGen, failure handling, retry logic, and monitoring — all for a table that exists only as a cache.
  - **Sync failure integrity risk** — If the SRE accepts a record but the push to NextGen times out, the SP may re-send already-accepted records or skip records that were actually rejected.

- **Verdict:** Rejected. The maintenance burden and data integrity risks outweigh the performance benefit.

### Option C (Selected): SRE Truth + SP Temp Storage

One bulk API call at the start of each cycle, results in a temp table, all joins local.

- **Pros:**
  - Sub-millisecond join performance (local temp table)
  - SRE remains single source of truth — no divergence possible
  - No stale data risk — temp table is always fresh (populated at cycle start, discarded at cycle end)
  - Minimal network dependency — one HTTPS call per cycle (~5K records × ~500 bytes = ~2.5MB payload)
  - If the API call fails, SP aborts the cycle (safe) rather than using stale data
- **Cons:** Requires SRE to be reachable at the start of each cycle (mitigated by retry logic and scheduling)
- **Verdict:** Selected. Best balance of performance, data integrity, and maintainability.

### Performance Comparison

| Scenario | Network Calls | Query Speed | Data Integrity | Maintenance |
|----------|--------------|-------------|----------------|-------------|
| A: Query SRE directly | 1 bulk call/cycle | ~200ms network + view query | Perfect (single source) | Low |
| B: Permanent NextGen table | Push after every batch | Sub-ms | Risky (sync failures) | High |
| **C: SRE truth + temp storage** | **1 bulk call/cycle** | **Sub-ms (local join)** | **Strong (fresh every cycle)** | **Low** |

---

## 4. What Already Exists in the SRE

The SRE is already built for this pattern:

- **Migration 010** created the `submission_status` view that exposes: `status` (never_sent / pending / accepted / rejected), `last_sent_at`, `ack_received_at`, `ng_create_timestamp`, `ng_modify_timestamp`, `extraction_id`
- **`GET /api/v1/submission-status`** endpoint provides API key authenticated access with delta filtering (`?since=`) and extraction scoping
- The view joins `patients → patient_visits → hl7_messages` with a `LEFT JOIN LATERAL` for the latest message per visit

### Required Extensions

The `submission_status` view needs to include the new hold states (once the hold queue from the pipeline requirements document is implemented):

```sql
-- Extend the CASE statement in submission_status view:
CASE
    WHEN shq.hold_status = 'holding' AND ped.id IS NULL THEN 'awaiting_document'
    WHEN shq.hold_status = 'holding' THEN 'holding'
    WHEN shq.hold_status = 'flagged_for_review' THEN 'flagged_for_review'
    WHEN m.id IS NULL THEN 'never_sent'
    WHEN m.status = 'accepted' THEN 'accepted'
    WHEN m.status = 'rejected' THEN 'rejected'
    WHEN m.status = 'pending' THEN 'pending'
    ELSE 'unknown'
END
```

And the endpoint response needs a `hold_until` column so the SP temp table can store it.

---

## 5. Mutual Exclusion: Three-Way Pipeline Lock

Three processes modify the same underlying tables. They **must be mutually exclusive** to prevent race conditions.

### The Three Processes

| Process | What It Does | Tables Modified |
|---------|-------------|-----------------|
| **Extraction** | SP pushes new/changed records into SRE | `patients`, `patient_visits`, `zaa_segments`, `submission_hold_queue` |
| **Submission** | Pipeline builds HL7, submits to DBHDS | `hl7_messages`, `batches`, `submission_hold_queue` |
| **ACK Processing** | Parse DBHDS responses, update statuses | `hl7_messages`, `hl7_ack_responses`, `rejection_queue` |

### Race Conditions Without Locking

**ACK vs. Submission:**
```
14:00:00  Pipeline starts — selects visit #500, status is "pending" from last batch
14:00:05  ACK arrives for visit #500 from yesterday's batch — marks it "rejected"
14:00:10  Pipeline didn't see the rejection — builds a NEW HL7 for visit #500
Result:   Visit #500 re-sent WITHOUT fixing the error DBHDS already rejected it for
```

**ACK vs. Extraction:**
```
06:00:00  SP queries submission_status — visit #500 shows "pending"
06:00:03  ACK arrives — visit #500 changes to "rejected"
06:00:05  SP already cached "pending" — doesn't flag visit #500 as needing a fix
Result:   SP's temp data says "pending" when SRE says "rejected" — fix cycle delayed 24 hours
```

### Compatibility Matrix — All Mutually Exclusive

|                 | Extraction | Submission | ACK Processing |
|-----------------|-----------|------------|----------------|
| **Extraction**  | :x:       | :x:        | :x:            |
| **Submission**  | :x:       | :x:        | :x:            |
| **ACK Processing** | :x:   | :x:        | :x:            |

Any lock held blocks all other operations. Simple, safe, no edge cases.

### Pipeline Locks Table

```sql
CREATE TABLE IF NOT EXISTS pipeline_locks (
    lock_name TEXT PRIMARY KEY,           -- 'extraction', 'submission', 'ack_processing'
    customer_id INTEGER REFERENCES customers(id),
    locked_by TEXT NOT NULL,              -- 'sp_extraction', 'pipeline', 'ack_processor'
    locked_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP NOT NULL,        -- Auto-expire to prevent deadlocks
    lock_token UUID DEFAULT gen_random_uuid(),  -- Caller must present to release
    metadata_json JSONB                   -- extraction_id, batch_id, etc.
);
```

### Coordination Sequence

```
┌─────────────────────────────────────────────────────────────┐
│                    EXTRACTION CYCLE (SP)                      │
│                                                               │
│  1. SP calls GET /api/v1/submission-status?since=...         │
│     → SRE checks: is ANY lock held?                          │
│     → If YES: return 409 Conflict ("pipeline active, retry") │
│     → If NO: return status data                              │
│                                                               │
│  2. SP calls POST /api/v1/extract/lock                       │
│     → SRE acquires 'extraction' lock (expires in 30 min)     │
│     → Returns lock_token                                     │
│                                                               │
│  3. SP pushes records via POST /api/v1/extract (N calls)     │
│                                                               │
│  4. SP calls POST /api/v1/extract/unlock {lock_token}        │
│     → SRE releases 'extraction' lock                         │
└─────────────────────────────────────────────────────────────┘
          ↕ These windows cannot overlap ↕
┌─────────────────────────────────────────────────────────────┐
│                  SUBMISSION CYCLE (Pipeline)                  │
│                                                               │
│  1. Pipeline trigger (scheduled or manual)                   │
│     → Check: is ANY lock held?                               │
│     → If YES: abort, log "another process active, skipping"  │
│     → If NO: acquire 'submission' lock                       │
│                                                               │
│  2. Pipeline selects records from hold queue where            │
│     hold_until <= NOW() AND validation_passed = true         │
│                                                               │
│  3. Pipeline builds HL7, submits to DBHDS                    │
│                                                               │
│  4. Pipeline updates hl7_messages, submission_hold_queue      │
│                                                               │
│  5. Release 'submission' lock                                │
└─────────────────────────────────────────────────────────────┘
          ↕ These windows cannot overlap ↕
┌─────────────────────────────────────────────────────────────┐
│                  ACK PROCESSING CYCLE                         │
│                                                               │
│  1. ACK arrives (file upload or API call)                    │
│     → Check: is ANY lock held?                               │
│     → If YES: return 409 Conflict ("retry after lock clears")│
│     → If NO: acquire 'ack_processing' lock                   │
│                                                               │
│  2. Parse HL7 ACK messages (AA/AE/AR)                        │
│                                                               │
│  3. Match to original messages via control_id                │
│                                                               │
│  4. Update hl7_messages status, populate rejection_queue      │
│                                                               │
│  5. Release 'ack_processing' lock                            │
└─────────────────────────────────────────────────────────────┘
```

### Safeguards

| Safeguard | Why |
|-----------|-----|
| **Expiring locks** | If a process crashes mid-execution, the lock auto-expires after 30 min — other processes aren't blocked forever |
| **Lock tokens** | Only the process that acquired the lock can release it — prevents accidental release by another process |
| **409 Conflict on status query** | The SP knows immediately that it shouldn't trust the data right now because another process is actively changing it |
| **Pipeline skips, doesn't queue** | If another process is running, the pipeline simply skips that cycle — the next scheduled run picks up the records. No queuing complexity. |
| **Idempotent extraction** | The extract endpoint already upserts via `ON CONFLICT` — if the SP accidentally pushes the same record twice, it's an update not a duplicate |

### Scheduling: First Line of Defense

Beyond the lock mechanism, Fairfax should schedule these windows predictably:

```
Example daily schedule:
  06:00 AM  — SP extraction cycle runs (pull new/changed from NextGen)
  06:30 AM  — Preflight validation runs on new records
  07:00 AM  — Records enter hold queue (hold_until = N days from now)
     ...records accumulate over hold duration...
  02:00 PM  — Pipeline submission runs (releases held records where hold elapsed)
  02:30 PM  — ACK processing window opens
```

Scheduling is the first line of defense to keep the windows naturally separated. The locks are the safety net for when schedules slip or manual runs happen.

---

## 6. Required SRE Changes

| Change | File / Location |
|--------|----------------|
| New `pipeline_locks` table | New migration |
| Lock acquisition/release API | New routes: `POST /api/pipeline/lock`, `POST /api/pipeline/unlock` |
| Lock check in extract route | `app/api/v1/extract/route.ts` — check for conflicting locks |
| Lock check in pipeline route | `app/api/pipeline/route.ts` — acquire/release submission lock |
| Lock check in ACK route | `app/api/ack/process/route.ts` — acquire/release ack_processing lock |
| 409 Conflict response | All three routes — when a conflicting lock is held |
| Extend `submission_status` view | Add hold queue states (holding, awaiting_document, flagged_for_review) |
| Add `hold_until` to status endpoint | `app/api/v1/submission-status/route.ts` |

---

## 7. Anti-Pattern Warning

> **:warning: Do NOT create a permanent `sre_submission_cache`, `submission_tracking`, or similar table in NextGen.**
>
> The architecture intentionally centralizes all submission status in the SRE. The NextGen SP uses temporary/session-scoped storage only — a `#temp` table or table variable that is populated at the start of each extraction cycle and discarded when the cycle completes.
>
> If future requirements seem to demand persistent status in NextGen, route back through the SRE API. The SRE's `submission_status` view and `/api/v1/submission-status` endpoint already provide everything needed. Creating a permanent local copy introduces:
>
> - **Stale data risk** — If sync fails, decisions are made on outdated status
> - **Dual source of truth** — SRE and NextGen disagree on a record's status
> - **Sync maintenance burden** — Push/pull mechanism, failure handling, retry logic
>
> All three risks are eliminated by the temp-storage-only approach. Every extraction cycle starts fresh from the SRE.
