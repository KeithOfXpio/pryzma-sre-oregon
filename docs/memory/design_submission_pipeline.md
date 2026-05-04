---
name: Submission Pipeline Architecture
description: Builder factory pattern, HL7/VIDES/AKAIMS builders, preflight-to-pending-to-submission flow, NextGen staging — reference when modifying pipeline or adding new submission types
type: reference
---

## Builder Factory Pattern

**Files:** `lib/submission/builder-factory.ts`, `lib/submission/index.ts`

Two separate factory functions (not a single polymorphic factory):

```typescript
// ADT/HL7
getSubmissionBuilder('hl7_v28') → HL7Builder (cached singleton)

// VIDES/JSON
getVidesBuilder() → VidesBuilder (singleton)
```

**Why separate:** ADT and VIDES have fundamentally different interfaces (`SubmissionBuilder` vs `VidesSubmissionBuilder`) because their inputs, outputs, and file formats are completely different.

### SubmissionBuilder Interface (ADT)
```typescript
interface SubmissionBuilder {
  buildRecord(record, diagnoses, insurances, config): BuildResult
  buildBatch(records, config): BatchBuildResult
}
// BuildResult: { content: string, fileName: string, recordId: string }
```

### VidesSubmissionBuilder Interface
```typescript
interface VidesSubmissionBuilder {
  buildRecord(assessment, patient, config): VidesBuildResult
  buildBatch(records, config): VidesBatchBuildResult
  generateFileName(recordId, config): string
}
```

## HL7 Builder (`lib/submission/hl7-builder.ts`)

**Target:** DBHDS spec v2.2 (`DBHDS-EDW-Modernization-CSB-EHR-Interface-Design-v2.2`)

### Segments Generated (in order)
1. **FHS/BHS** — File/batch header (wraps multiple messages)
2. **MSH** — Message header (sending app, timestamp, version 2.8)
3. **EVN** — Event type + timestamp
4. **PID** — Patient identification (name, SSN, address, phone)
5. **PV1** — Patient visit (class, admit/discharge dates, visit number)
6. **ZAA** — Custom behavioral health (60 fields: ZAA.1-28 core, ZAA.29-52 assessments, ZAA.53-60 v2.2 expansion)
7. **DG1** — Diagnosis (repeating, ICD-10, set ID indexed)
8. **IN1** — Insurance (repeating, with plan effective/expiration dates)
9. **PR1** — Procedures (repeating, conditional — only when populated)
10. **ZBB** — Preadmission screening (conditional — only when populated, v2.1+)
11. **BTS/FTS** — Batch/file trailer

### Date Formatting
- `formatHL7Date()` → `YYYYMMDD` (8 digits)
- `formatHL7DateTime()` → `YYYYMMDDHHmmss` (14 digits)

### Batch File Wrapping
HL7 batch wraps multiple messages in FHS/BHS → [messages] → BTS/FTS per DBHDS spec.

## VIDES Builder (`lib/submission/vides-builder.ts`)

**Target:** WaMS VIDES DD eligibility assessments

### Key Differences from HL7
- **One JSON file per assessment** (not one combined batch file)
- **Flat JSON output:** `{ Version, ActionType, RecordID, q_0a, q_0b, ... }`
- **Three assessment types:** Adult (49 questions), Child (additional child-specific), Infant (milestone-based)
- **File naming:** `EHR_{CSBCode}_VIDES01_{FileID}_{RecordID}_{yyyymmdd}_{hhmmss}.json`

### Assessment Question Mapping
Questions stored as `q_{key}` columns in DB (e.g., `q_1a`, `q_2nc`) and mapped to JSON output keys.

## AKAIMS Builder (`lib/submission/akaims-builder.ts`)

CSV format for Alaska AKAIMS agency. Least developed of the three — exists for multi-agency architecture proof.

## Pipeline Flow: Pre-Flight → Queue → Pipeline → Batches

**For the canonical page-by-page design** — what each page does, what data it reads/writes, how the four pages relate to each other — see `design_etl_queue_and_status.md` Section 9. This document covers the builder/transport layer below those pages.

### Phase 1: Pre-Flight (manual or scheduled)
- **VIDES endpoint:** `POST /api/vides/preflight`
- **ADT endpoint:** `POST /api/pipeline/preflight`
- Validates all `unprocessed` records; UPSERTs into `{path}_queue`; advances status to `queued`
- Reconciliation pass clears `error_count` on trapped queue records whose source data has since been corrected
- Run history recorded in `{path}_preflight_runs`; returned on GET for the Run History tab

### Phase 2: Queue (staff review and release)
- **VIDES endpoint:** `GET/POST /api/vides/pending`
- **ADT endpoint:** `GET/PATCH /api/pending`
- Staff review errors, extend holds, flag for review, or release clean records
- Release writes `released_at` + `released_by` on queue row; record becomes eligible for next batch
- Flag/unflag writes dedicated `flag_reason`, `flagged_by`, `flagged_at` columns — never JSONB

### Phase 3: Submission (manual trigger or scheduled ~15:00 EST)
- **VIDES endpoint:** `POST /api/pipeline/vides`
- **ADT endpoint:** `POST /api/pipeline`
- Reads released queue records; calls builder; dispatches files
- **ADT:** HL7 file → Mirth Connect pickup → TCP/IP to DBHDS
- **VIDES:** JSON files → SFTP to WaMS
- Creates `batches` + path-specific message records; advances record status to `submitted`

### Phase 4: ACK/NAK Processing
- **Endpoint:** `POST /api/pipeline/nak` or `POST /api/ack/process`
- DBHDS returns HL7 ACK (AA=accept, AE=data error, AR=fatal reject)
- Rejected records enter `rejection_queue` with error details
- AI analysis available via `/api/ai/analyze`

## NextGen Staging Integration

**Files:** Migration 015, `/api/sp/*` routes, `/app/nextgen-sim/page.tsx`

### Staging Tables
- **`nextgen_staging_outbound`** — patient records waiting to be sent to Pryzma (NextGen → Pryzma direction)
- **`nextgen_staging_inbound`** — ACK/NAK feedback from Pryzma back to NextGen (Pryzma → NextGen direction)

### Simulation Routes (`/api/sp/*`)
| Route | Purpose |
|-------|---------|
| `/api/sp/save` | Writes form data to `nextgen_staging_outbound` (simulates clinician save) |
| `/api/sp/run` | Reads pending staging records, transforms, POSTs batch to `/api/v1/extract` |
| `/api/sp/feedback` | Reads pipeline results, writes to `nextgen_staging_inbound` |
| `/api/sp/status` | Returns status counts from both staging tables |

### NextGen Simulator Page (`/nextgen-sim`)
- Demo/testing page with its own chrome (bypasses LayoutShell)
- Full patient entry form with all DBHDS code tables
- Two submission modes: via staging (production path) or direct to extract (testing)

### Production Path (Designed but Pending NextGen Decision)
```
NextGen EHR Clinician
  → nextgen_staging_outbound (via Mirth or new NextGen API — TBD)
    → /api/sp/run (or production equivalent)
      → /api/v1/extract
        → validation + storage
          → pipeline processing
            → /api/sp/feedback
              → nextgen_staging_inbound
                → NextGen reads back results
```

**Status:** The inbound data transport mechanism (how data gets from NextGen into the staging table) is pending NextGen's decision on whether to use Mirth Connect or build a new API. See memory: `project_nextgen_data_transport.md`.

## Submission Type Routing

The `customer_submission_types` table (migration 019) controls which submission types each customer can use. The UI reads this via `SubmissionTypeContext` to toggle between ADT and VIDES views. The pipeline routes check the submission type to call the correct builder.
