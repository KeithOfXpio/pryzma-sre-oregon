# Changes for Merge — April 8, 2026

**PR:** https://github.com/thaddickson/pryzma-sre-demo/pull/4
**Branch:** `claude/hopeful-shaw` from `KeithOfXpio/pryzma-sre-demo`
**Commits:** 10 (from `dbb32f8` through `37f567c`)

---

## 1. Batch Submission Workflow (Major New Feature)

The system now has a complete **Pre-Flight → Pending → Batches** workflow where the Pending page acts as a gatekeeper controlling which records make it into a submission batch.

### What Changed

**New endpoint: `POST /api/batches/submit`**
- Creates submission batches exclusively from **released hold queue records**
- SQL-enforced fatal error gate: records with unresolved FATAL validation errors are never included
- No re-validation at batch time (validated at Pre-Flight, gate in SQL is the safety net)
- Returns batch ID, record counts, and DBHDS submission details
- `GET /api/batches/submit?customer_id=X` returns released count for UI confirmation

**Batches page (`app/batches/page.tsx`)**
- "Run New Batch" button replaced — was a simple link to Pipeline, now opens a confirmation modal
- Modal shows released record count with manual vs auto-released breakdown
- On confirm, creates batch from hold queue and refreshes batch list

**Pending page (`app/pending/page.tsx`)**
- New **"Release Clean"** button in page header
- Bulk releases all records that are: in `holding` status, `validation_passed = TRUE`, no FATAL errors
- Excludes: records awaiting documents, flagged for review, or with fatal errors
- Confirmation modal with clear explanation of what will/won't be released

**Pre-Flight production mode auto-release (`app/api/pipeline/preflight/route.ts`)**
- When `PRYZMA_ENV_MODE=production`, Pre-Flight auto-releases clean records immediately after validation
- Bypasses the hold timer — records go straight to `auto_released` status
- Fatal errors, document gate violations, and warnings stay in `holding` status
- Response now includes `autoReleasedCount`

**Pipeline POST deprecated (`app/api/pipeline/route.ts`)**
- Added deprecation notice directing callers to `/api/batches/submit`
- Existing endpoint retained for development/testing (bypasses hold queue)

### Database Changes (`lib/db.ts`)

| Method | Purpose |
|--------|---------|
| `holdQueueQueries.insert()` | **Fixed UPSERT**: `ON CONFLICT (patient_id, visit_id)` replacing stale `(message_id)` — aligns with migration 017 |
| `holdQueueQueries.getReleasedForSubmission()` | Full patient/visit/zaa JOIN for released records with fatal error gate |
| `holdQueueQueries.getReleasedCount()` | Lightweight count with manual/auto breakdown |
| `holdQueueQueries.autoReleaseClean()` | Production mode: release clean records from a preflight batch |
| `holdQueueQueries.bulkReleaseClean()` | Bulk release all clean holding records for a customer |
| `holdQueueQueries.getPreflightErrors()` | Get preflight errors for a specific record |
| `stagingQueries` | New export — SP simulation routes were referencing this but it didn't exist |

### Workflow Design

```
Pipeline (raw EHR data)
    ↓
Pre-Flight (validate, generate fix files)
    ↓  records enter hold queue
Pending (gatekeeper — review, release, flag)
    ↓  "Release Clean" or manual release
Batches ("Run New Batch" pulls released records)
    ↓
DBHDS Submission
```

**Two paths to batch creation:**
1. **Manual:** Staff reviews in Pending → releases records → "Run New Batch" on Batches page
2. **Automated:** Pre-Flight in production mode → clean records auto-released → "Run New Batch" (or scheduled)

**Gate rule (absolute):** No record with unresolved fatal errors ever makes it into a batch, regardless of path.

---

## 2. VIDES Context-Awareness

All pipeline pages are now context-aware for VIDES vs ADT submission types using `useSubmissionType()`.

### Pages Updated
- **Dashboard** (`app/page.tsx`) — VIDES stat cards, WaMS CSB code
- **Pre-Flight** (`app/preflight/page.tsx`) — Removed Fix button for VIDES (clinical assessment data shouldn't be edited in SRE), customer-scoped pending errors
- **Pipeline** (`app/pipeline/page.tsx`) — VIDES ETL status endpoint, assessment count badges
- **Pending** (`app/pending/page.tsx`) — VIDES assessment rendering
- **Batches** (`app/batches/page.tsx`) — VIDES batch history with assessment types
- **Scheduler** (`app/scheduler/page.tsx`) — VIDES-aware stats and schedule creation

### API Endpoints Added
- `GET /api/etl/status/vides` — Sample VIDES ETL status (14 assessments: 8 adult, 4 child, 2 infant)
- `GET /api/batches/vides` — Sample VIDES batch history
- `POST /api/pipeline/preflight/vides` — Sample VIDES pre-flight validation
- `GET /api/pending/vides` — Sample VIDES pending assessments
- `POST /api/pipeline/vides` — Sample VIDES pipeline execution

**Design principle:** VIDES and ADT are completely separate data paths sharing the same page flow. All VIDES APIs currently use `generateSample*()` functions — will be replaced with real queries once VIDES assessment tables are migrated.

---

## 3. UI Improvements

### Unified Components
- **InteractionModal** — Shared modal for confirmations, inputs, multi-field forms
- **SearchInput** — Standardized search across pages
- **Pagination** — Consistent pagination control
- **StatusBadge** — Unified status display
- **AlertBanner** — Consistent warning/error banners
- **Drawer** — Side panel for detail views
- **Button** — Variant system (primary, success, danger, ghost, etc.)

### Pending Page Fixes
- **Parent/child row differentiation**: Group header rows use bold left border (-500 shade), detail rows use lighter border (-300 shade) + tinted background, all inheriting the parent's context color (red=errors, amber=warnings, blue=ready, green=clean)
- **Detail row overflow**: Added truncation on consumer_id, dates, Msg ID, Type for extremely long values
- **LEFT JOIN fix**: Changed 7 occurrences of `JOIN hl7_messages` to `LEFT JOIN` — records without HL7 messages were being dropped (20 → 2,396 records visible)
- **Status column sort fix**: Replaced `MIN(status_priority)` column alias (PostgreSQL can't aggregate a column alias) with inline CASE expression

### Dashboard Fix
- "Pending Records" count now queries `submission_hold_queue` instead of `change_log` — matches the Pending page

### Pre-Flight Fix
- Pending error count, recent batches, and summary stats now scoped by `customer_id` (was global across all customers/time)

---

## 4. Infrastructure

### Mirth Connect
- Moved from Operations menu to Admin menu
- Renamed to "Mirth Connect" (was "Mirth Dashboard")

### NextGen Task Push-back (Migration 018)
- `nextgen_users` — Cached NextGen user directory (synced daily)
- `nextgen_tasks` — Outbound task tracking (one per patient, error snapshot, status lifecycle)
- `nextgen_task_config` — Per-customer settings (enabled, priority, due date offset, group/category IDs)
- New columns on `patients`: `ng_person_id`, `ng_created_by`, `ng_modified_by`
- New columns on `patient_visits`: `ng_encounter_id`, `ng_created_by`, `ng_modified_by`

### Build Fixes
- `holdQueueQueries.insert()` type: added `message_type?`, `preflight_batch_id?`, made `message_id` optional
- Dashboard `page.tsx`: fixed `wams_csb_code` cast, `subtitle?` on stat card arrays
- Pipeline `page.tsx`: typed implicit `any` params on validation check callbacks

---

## 5. Files Changed (Key Files)

| File | What Changed |
|------|-------------|
| `lib/db.ts` | Hold queue queries (UPSERT fix, getReleasedForSubmission, bulkReleaseClean, autoReleaseClean), stagingQueries |
| `app/api/batches/submit/route.ts` | **NEW** — Batch creation from hold queue |
| `app/api/pending/route.ts` | Added `bulk_release_clean` action |
| `app/api/pipeline/preflight/route.ts` | Production auto-release, customer-scoped queries, `isProductionMode` import |
| `app/api/pipeline/route.ts` | Deprecation notice |
| `app/batches/page.tsx` | "Run New Batch" modal, `useRole()` for customer context |
| `app/pending/page.tsx` | "Release Clean" button, parent/child styling, overflow fixes |
| `app/preflight/page.tsx` | Customer-scoped queries, `useRole()` import |
| `app/page.tsx` | Type fixes, VIDES stat cards |
| `app/pipeline/page.tsx` | VIDES ETL status, implicit any fixes |
| `app/scheduler/page.tsx` | Pagination, New Schedule modal, VIDES context |
| `components/ui/InteractionModal.tsx` | Shared modal component |
| `components/ui/Pagination.tsx` | Shared pagination component |
| `components/ui/StatusBadge.tsx` | Shared status badge |

---

## 6. Testing Notes

1. **Build:** `npm run build` passes clean (only warning is ssh2 native module for SFTP, non-blocking)
2. **Seed:** Run `POST /api/admin/seed` after merge to ensure all data is current
3. **Environment:** Set `PRYZMA_ENV_MODE=preflight` for normal workflow, `production` to test auto-release
4. **VIDES:** Toggle via the ADT/VIDES dropdown in the navbar — all VIDES pages use sample data
5. **Hold queue:** The UPSERT fix changes conflict detection from `(message_id)` to `(patient_id, visit_id)` — this aligns with the partial unique index created in migration 017
