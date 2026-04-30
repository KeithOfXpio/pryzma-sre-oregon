---
name: CLAUDE.md Issues — Contradictions, Staleness, and Ambiguities
description: Items where CLAUDE.md contradicts the codebase or is stale — needs Keith's review to establish ground truth before further work
type: project
---

## Contradictions (CLAUDE.md says X, code says Y)

### 1. Migration 005 reference is stale — FUTURE ACTION NEEDED
**CLAUDE.md says:** "migrations/005_metadata_architecture.sql" created field_catalog, ehr_field_mappings, agency_field_mappings (~320 rows)
**Reality:** Migration 005 was discarded — the field_catalog setup required too much manual effort to combine correctly. The file never made it into the repo. Files jump from 004 → 006.
**Status:** RESOLVED (2026-04-09). CLAUDE.md reference needs to be corrected when we resume work. Remove the 005 reference from Section 9 (File Map) and clarify where field_catalog data actually originates.
**Related:** Item #10 (where did field_catalog data originate?) remains open.

### 2. DBHDS spec version — v2.1 vs v2.2
**CLAUDE.md says:** "ZAA — Custom DBHDS segment for behavioral health data (54 columns: core ZAA.1-28, assessments ZAA.29-52, v2.1 extensions ZAA.53-60)" and references "spec v1.8" in multiple places
**Reality:** The HL7 builder header explicitly says `DBHDS-EDW-Modernization-CSB-EHR-Interface-Design-v2.2`. Migration `013_v22_zaa_rename.sql` exists. ZAA now has 60 fields total.
**Recommendation:** Update all CLAUDE.md spec version references to v2.2. Change "54 columns" to "60 fields" for ZAA.

### 3. SubmissionTypeContext missing from UI Architecture
**CLAUDE.md says:** Section 6 (UI Architecture) only mentions `useRole()` context hook.
**Reality:** `SubmissionTypeContext` (`lib/submission-type-context.tsx`) is now a core context alongside RoleContext. It controls ADT vs VIDES toggle across pending, batches, and pipeline pages. Wrapped at root in Providers.
**Recommendation:** Add SubmissionTypeContext to Section 6 alongside RoleContext.

### 4. Submission Format Abstraction incomplete
**CLAUDE.md says:** Two formats — `hl7_v28` → HL7Builder, `akaims_csv` → AkaimsBuilder
**Reality:** Three formats now. VIDES JSON builder (`VidesBuilder`) exists with its own interface (`VidesSubmissionBuilder`). Two separate factory functions: `getSubmissionBuilder()` for ADT, `getVidesBuilder()` for VIDES.
**Recommendation:** Update the Submission Format Abstraction section to include VIDES and document the two-factory pattern.

### 5. `customer_submission_types` table not documented
**CLAUDE.md says:** Nothing about this table.
**Reality:** Migration 019 adds `customer_submission_types` which maps customers to their enabled submission types (ADT, VIDES, ISP) with `builder_key` for routing. This is the database backing for the SubmissionTypeContext.
**Recommendation:** Add to Section 3 (Database Schema).

## Staleness (CLAUDE.md is outdated but not wrong)

### 6. NextGen staging tables and simulation routes undocumented
**CLAUDE.md mentions:** NextGen pushing to extract API, NextGen OAuth, task push-back.
**Missing:** The full staging table system (migration 015: `nextgen_staging_outbound`/`nextgen_staging_inbound`), the `/api/sp/*` simulation routes, and the `/nextgen-sim` page. These represent the designed production integration path.
**Recommendation:** Add staging tables to schema section and document the `/api/sp/*` routes.

### 7. API routes table is incomplete
Several routes exist that aren't in CLAUDE.md Section 4:
- `/api/submission-types` — customer submission type config
- `/api/sp/save`, `/api/sp/run`, `/api/sp/feedback`, `/api/sp/status` — NextGen staging simulation
- `/api/pipeline/vides` — VIDES submission pipeline
- `/api/pipeline/nak` — NAK processing
- `/api/v1/submission-status` — submission status for EHR systems
- `/api/spec-manager/*` — spec version management

### 8. Pending page / hold queue not in API routes
The `/api/pending` endpoint (GET for grouped data, PATCH for release/hold) is a core workflow but not listed in Section 4.

### 9. File Map section is incomplete
Section 9 doesn't list:
- `lib/submission-type-context.tsx`
- `lib/pipeline-logger.ts`
- `lib/dbhds-auth.ts`
- `lib/email-notifier.ts`
- `components/ui/` shared components (Button, Card, StatusBadge, InteractionModal, Drawer, Pagination, SearchInput, AlertBanner, PageHeader)
- `components/LayoutShell.tsx`

## Ambiguities (Need clarification)

### 10. Field catalog data has no reproducible source — FUTURE ACTION NEEDED
The ~320 rows across `field_catalog`, `ehr_field_mappings`, and `agency_field_mappings` were likely inserted manually into the Railway database (possibly by Thad running SQL directly). Migration 005 was intended to contain them but was discarded. No seed script or migration populates these tables.
**Impact:** If the database is rebuilt from scratch (migrations + seed), these three tables will be empty. Migration 006 (validation_key UPDATEs) will silently do nothing. Field lineage page will be empty. `buildValidationRecord()` falls back to non-metadata paths (silent degradation via `lib/field-metadata.ts` fallback).
**Status:** RESOLVED (2026-04-09). Needs a seed script or migration that populates all three tables. Related to Item #1 (migration 005 stale reference). Both are future work items when we resume.

### 11. react-hook-form and zod — RESOLVED, keep for future use
**Status:** RESOLVED (2026-04-09). These are intentionally kept. Zod schema-driven form validation is the planned architectural direction for the admission form (400+ fields across 8 tabs). Currently unused but will replace the manual `useState` + `handleChange` pattern. Potential to share zod schemas between client-side form validation and server-side API validation.

### 12. Error response shape standardization — RESOLVED, Pattern A is standard. FUTURE ACTION NEEDED
**Standard:** Pattern A — `{ success: boolean, error?: string, data?: T }` — is the correct pattern. 6 of 8 core routes already use it.
**Outliers:** `/api/batches` and `/api/submission-types` still use Pattern B (data at top level, no `success` wrapper). These exist because alignment work was interrupted.
**Status:** RESOLVED (2026-04-09). Align the two outlier routes to Pattern A when work resumes. Do not introduce any new routes using Pattern B.

### 13. Mirth Connect's role — RESOLVED
**Inbound (NextGen → SRE):** Mirth Connect is the intended pathway. An API will pull data from NextGen and store it in the SRE for bundling into messages (HL7) or files (VIDES JSON). This is still pending NextGen building the API.
**Outbound (SRE → DBHDS):** Mirth Connect picks up HL7 files and transmits to DBHDS via TCP/IP (unchanged from CLAUDE.md).
**Status:** RESOLVED (2026-04-09). Inbound path is designed but blocked on NextGen. Outbound path is stable.

### 14. AKAIMS builder — RESOLVED, proof-of-concept only. FUTURE REMOVAL
**Status:** RESOLVED (2026-04-09). AKAIMS is a proof-of-concept embedded in the SRE but invisible and unused. Not a real integration. Will likely be removed in the future but cannot be at present.
**How to apply:** Do not invest in AKAIMS robustness, validation rules, or CSV edge cases. Do not reference AKAIMS as a supported format in new documentation or UI. If code changes touch AKAIMS paths incidentally, leave them as-is.
