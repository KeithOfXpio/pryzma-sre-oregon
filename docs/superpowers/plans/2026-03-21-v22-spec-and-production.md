# V2.2 Spec Implementation + Production Readiness Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement DBHDS Interface Design v2.2 changes (WHODAS 2.0, expanded ZAA/ZBB/PR1/IN1, new validation rules) and make the system production-ready for live DBHDS submission.

**Architecture:** Two workstreams executed sequentially: (A) v2.2 spec compliance — wire new fields into HL7 builder, add validation rules, update code tables; (B) Production readiness — verify pipeline end-to-end with DBHDS test API, fix line endings in batch mode, add test/prod URL switching.

**Tech Stack:** Next.js 15 App Router, TypeScript, PostgreSQL (Railway), pg driver

**Spec Sources:**
- `docs/superpowers/specs/2026-03-20-dbhds-api-integration-design.md`
- `docs/superpowers/specs/2026-03-20-dbhds-test-results.md`
- Extracted: `C:\Users\Thadd\Downloads\HL7_Expansion\HL7 Expansion\DBHDS-EDW-Modernization-D10-CSB-EHR-Interface-Design-v2.2-20260226.docx`
- Extracted: `C:\Users\Thadd\Downloads\HL7_Expansion\HL7 Expansion\CSB Data Business Rules V2.2.xlsx`

---

## Workstream A: V2.2 Spec Implementation

### Task 1: Rename ZAA.54 (Pamphlet → Interim Services) + Wire ZAA.53-60 in HL7 Builder

**Files:**
- Modify: `lib/submission/hl7-builder.ts` (ZAA segment builder, ~lines 95-150)
- Modify: `lib/submission/index.ts` (PatientRecord interface, ~lines 34-117)
- Modify: `database/schema-postgres.sql` (zaa_segments table)

**Context:** The DB schema already has columns for ZAA.53-60 (iv_drug_user, pamphlet, housing_stability, allowed_to_contact, first_episode_psychosis_date, crisis_referral_timestamp, whodas_date, whodas_cognition-participation). The HL7 builder currently only emits ZAA.1-52 (28 core + 24 assessment). Need to:
1. Rename `pamphlet` column to `interim_services` (migration)
2. Add ZAA.53-60 fields to the HL7 builder's ZAA segment output
3. Add WHODAS fields (ZAA.59 date + ZAA.60.1-60.6 domain scores) to PatientRecord if missing

- [ ] **Step 1: Create migration to rename pamphlet → interim_services**

Create `database/migrations/013_v22_zaa_rename.sql`:
```sql
-- Migration 013: V2.2 — Rename ZAA.54 from 'pamphlet' to 'interim_services'
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'zaa_segments' AND column_name = 'pamphlet') THEN
        ALTER TABLE zaa_segments RENAME COLUMN pamphlet TO interim_services;
    END IF;
END $$;
```

- [ ] **Step 2: Add ZAA.53-60 to HL7 builder**

In `lib/submission/hl7-builder.ts`, after the existing ZAA.1-52 fields (~line 150), add fields 53-60:

```typescript
// V2.2 expansion fields (ZAA.53-60)
const ivDrugUser = record.iv_drug_user || '';                    // ZAA.53
const interimServices = record.interim_services || '';            // ZAA.54 (renamed from pamphlet)
const housingStability = record.housing_stability || '';          // ZAA.55
const allowedToContact = record.allowed_to_contact || '';         // ZAA.56
const firstEpisodePsychosis = record.first_episode_psychosis_date
  ? formatHL7Date(record.first_episode_psychosis_date) : '';      // ZAA.57
const crisisReferralTs = record.crisis_referral_timestamp || '';  // ZAA.58
const whodasDate = record.whodas_date
  ? formatHL7Date(record.whodas_date) : '';                       // ZAA.59
// ZAA.60 — WHODAS domains as repeating components (60.1~60.2~60.3~60.4~60.5~60.6)
const whodasDomains = [
  record.whodas_cognition || '',
  record.whodas_mobility || '',
  record.whodas_self_care || '',
  record.whodas_getting_along || '',
  record.whodas_life_activities || '',
  record.whodas_participation || '',
].join('~');
const whodasField = whodasDomains.replace(/^~+$/, ''); // Empty if all blank
```

Then append these to the zaaFields array before the `segments.push()` call.

- [ ] **Step 3: Ensure PatientRecord has all v2.2 fields**

In `lib/submission/index.ts`, verify the PatientRecord interface includes:
```typescript
// V2.2 expansion (ZAA.53-60)
iv_drug_user?: string;
interim_services?: string;      // Renamed from pamphlet
housing_stability?: string;
allowed_to_contact?: string;
first_episode_psychosis_date?: string | Date;
crisis_referral_timestamp?: string;
whodas_date?: string | Date;
whodas_cognition?: string;
whodas_mobility?: string;
whodas_self_care?: string;
whodas_getting_along?: string;
whodas_life_activities?: string;
whodas_participation?: string;
```

The `[key: string]: any` index signature may already cover these, but explicit fields improve type safety.

- [ ] **Step 4: Update field_catalog seed with validation_key mappings for new fields**

In seed route, add field_catalog entries for ZAA.53-60 with appropriate validation_keys.

- [ ] **Step 5: Build check**

Run: `npm run build`

- [ ] **Step 6: Commit**

```bash
git commit -m "feat: wire ZAA.53-60 in HL7 builder + rename pamphlet to interim_services (v2.2)"
```

---

### Task 2: Expand PR1 Segment (First Contact + Associated Diagnosis)

**Files:**
- Modify: `lib/submission/hl7-builder.ts` (PR1 builder, ~lines 170-189)
- Modify: `lib/submission/index.ts` (ProcedureRecord type if needed)
- Modify: `database/schema-postgres.sql` (procedures table)

**Context:** v2.2 adds PR1.5 (First Contact Date) and PR1.15 (Associated Diagnosis Code). The procedures table already has `procedure_date` and `associated_diagnosis_code` columns. The HL7 builder uses a 23-field array.

- [ ] **Step 1: Wire PR1.5 and PR1.15 in HL7 builder**

In the PR1 builder loop, add:
```typescript
pr1Fields[5] = proc.first_contact_date ? formatHL7Date(proc.first_contact_date) : '';
pr1Fields[15] = proc.associated_diagnosis_code || '';
```

- [ ] **Step 2: Build check + commit**

---

### Task 3: Expand IN1 Segment (Date Validation + Alphanumeric Medicaid)

**Files:**
- Modify: `lib/submission/hl7-builder.ts` (IN1 builder, ~lines 161-168)
- Modify: `lib/submission/index.ts` (InsuranceRecord type)

**Context:** v2.2 requires IN1.12 (Plan Effective Date ≥ DOB), IN1.13 (Expiration Date), IN1.36 now accepts alphanumeric for Medicaid numbers. The insurances table already has plan_effective_date and plan_expiration_date.

- [ ] **Step 1: Wire IN1.12, IN1.13 in HL7 builder**

Ensure the IN1 builder includes:
```typescript
// IN1.12 = Plan Effective Date, IN1.13 = Plan Expiration Date
ins1Fields[12] = ins.plan_effective_date ? formatHL7Date(ins.plan_effective_date) : '';
ins1Fields[13] = ins.plan_expiration_date ? formatHL7Date(ins.plan_expiration_date) : '';
```

- [ ] **Step 2: Build check + commit**

---

### Task 4: Add v2.2 Validation Rules

**Files:**
- Modify: `app/api/admin/seed/route.ts` (validation rules section)
- Modify: `lib/validation-engine-db.ts` (if new custom validators needed)

**Context:** v2.2 adds/changes these validation requirements:
- ZAA.53 (IV Drug User): must match lkpYESNO
- ZAA.54 (Interim Services): must match lkpYESNO
- ZAA.55 (Housing Stability): numeric 00-95 or 96A-99A
- ZAA.56 (Allowed to Contact): must match lkpYESNO
- ZAA.57 (First Episode Psychosis): valid date if present
- ZAA.58 (Crisis Referral Timestamp): valid datetime if present
- ZAA.59 (WHODAS Date): valid date if present
- ZAA.60.1-6 (WHODAS Domains): numeric 0-100 or 99A
- PR1.5 (First Contact): valid date
- IN1.12 (Plan Effective Date): valid date ≥ DOB
- IN1.13 (Plan Expiration Date): valid date if present

- [ ] **Step 1: Add validation rules to seed**

Add new `validation_rules` entries for each v2.2 field. Use existing rule types where possible (required_field, code_table, format, date). Add custom validators only for WHODAS range check and housing stability range.

- [ ] **Step 2: Add custom validators if needed**

In `lib/validation-engine-db.ts`, add:
- `validateWHODASDomainScore`: 0-100 numeric or '99A'
- `validateHousingStability`: 00-95 numeric or 96A-99A
- `validateCrisisTimestamp`: YYYYMMDDhhmmss format

- [ ] **Step 3: Build check + commit**

---

### Task 5: Update Code Tables for v2.2

**Files:**
- Modify: `app/api/admin/seed/route.ts` (code tables section)

**Context:** v2.2 changes:
- lkpDisposition needs expansion (currently only 2 values: 01A/02A)
- lkpSymptoms needs expansion per v2.2 spec
- Assessment fields (ZAA.30, 32, 34, etc.): 99A now valid for all assessment value fields
- Some severity changes: assessment rules escalated from WARNING to FATAL when date is present

- [ ] **Step 1: Update code tables in seed route**

Review CSB Data Business Rules V2.2.xlsx sheets and update seed data for changed tables.

- [ ] **Step 2: Build check + commit**

---

## Workstream B: Production Readiness

### Task 6: Verify Pipeline End-to-End with DBHDS Test API

**Files:**
- Modify: `lib/submission/hl7-builder.ts` (batch file line endings)
- Modify: `app/api/pipeline/route.ts` (if needed)

**Context:** The HL7 builder now uses `\n` for individual messages (line 216). The batch file wrapper (line 357) uses `\r\n`. Need to verify:
1. Individual messages submitted via API use `\n` — confirmed working
2. Batch file for Mirth uses `\r\n` — keep as-is for file-based submission
3. Pipeline route correctly submits via `submitBatchChunked()` with auth

- [ ] **Step 1: Run pipeline with a small batch (3-5 test visits) through deployed app**

```bash
curl -X POST https://pryzma-sre-demo-production.up.railway.app/api/pipeline \
  -H "Content-Type: application/json" \
  -d '{"visitIds": [1,2,3], "customer_id": 1}'
```

Expected: Messages accepted by DBHDS (AA) or meaningful business rule errors (AE/AR).

- [ ] **Step 2: Verify ACK parsing works for real DBHDS responses**

Check that the pipeline correctly parses AA/AE/AR responses and stores them in the hl7_messages and rejection_queue tables.

- [ ] **Step 3: Commit any fixes**

---

### Task 7: Test/Prod URL Switching

**Files:**
- Modify: `app/api/admin/seed/route.ts` (customer config_json)
- Modify: `.env.example`

**Context:** Need ability to switch between test and production DBHDS URLs:
- Test auth: `https://biapit.dbhds.virginia.gov/auth`
- Test submit: `https://biapit.dbhds.virginia.gov/adt-hl7-file-upload/adt-hl7-submit`
- Prod auth: `https://biapiauthp.dbhds.virginia.gov/auth`
- Prod submit: `https://biapip.dbhds.virginia.gov/adt-hl7-file-upload/adt-hl7-submit`

The env vars `DBHDS_AUTH_ENDPOINT` and `DBHDS_API_ENDPOINT` already handle this — just swap the values in Railway when going to production. Document the switch procedure.

- [ ] **Step 1: Document the test→prod switchover procedure**

Add to CLAUDE.md or a deployment doc:
```
## Switching to DBHDS Production
1. In Railway, update DBHDS_AUTH_ENDPOINT to https://biapiauthp.dbhds.virginia.gov/auth
2. Update DBHDS_API_ENDPOINT to https://biapip.dbhds.virginia.gov/adt-hl7-file-upload/adt-hl7-submit
3. Update DBHDS_REFRESH_TOKEN with production token (separate from test token)
4. Update PRYZMA_ENV_MODE to 'production'
5. Verify with GET /api/dbhds/test-connection?forceFresh=true
```

- [ ] **Step 2: Commit**

---

### Task 8: Clean Up Debug Code + Final Build

**Files:**
- Modify: `lib/dbhds-auth.ts` (remove DBHDS_USER fallback if not needed)
- Verify: all debug endpoints removed (already done)

- [ ] **Step 1: Remove DBHDS_USER fallback**

In `lib/dbhds-auth.ts`, change:
```typescript
username: process.env.DBHDS_USERNAME || process.env.DBHDS_USER || '',
```
Back to:
```typescript
username: process.env.DBHDS_USERNAME || '',
```

- [ ] **Step 2: Full build check**

Run: `npm run build`

- [ ] **Step 3: Run test_apis.ps1 to verify nothing broke**

```powershell
.\test_apis.ps1
```

- [ ] **Step 4: Final commit + push**

---

## Execution Summary

| Task | Workstream | What | Dependencies |
|------|-----------|------|-------------|
| 1 | A | ZAA.53-60 in HL7 builder + rename | None |
| 2 | A | PR1.5 + PR1.15 expansion | None |
| 3 | A | IN1.12/13 date wiring | None |
| 4 | A | v2.2 validation rules | Tasks 1-3 |
| 5 | A | Code table updates | None |
| 6 | B | Pipeline end-to-end verification | Tasks 1-5 |
| 7 | B | Test/prod URL switching docs | None |
| 8 | B | Debug cleanup + final build | All |

Tasks 1-3 and 5 are independent. Task 4 depends on 1-3. Tasks 6-8 are sequential after workstream A.
