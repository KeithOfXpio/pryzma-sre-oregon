# CLAUDE.md - Pryzma SRE: Oregon / OHA ROADS / AdvancedMD

## 1. Instance Identity

| Property | Value |
|----------|-------|
| State | Oregon (OR) |
| State Agency | Oregon Health Authority (OHA) |
| Submission System | ROADS (Resilience Outcomes Analysis & Data Submission) |
| EHR Vendor | AdvancedMD |
| Submission Format | Asterisk-delimited flat files (STATUS/NMS) |
| Generation method | Forked from Virginia/NextGen skeleton (ADR-002 nearest-neighbor rule) |

**Starting point:** Virginia/NextGen SRE (`thaddickson/pryzma-sre-demo`) — Layer 1 universal core kept intact, Layer 2 swapped from DBHDS → OHA, Layer 3 swapped from NextGen → AdvancedMD. See `docs/adr/ADR-002-layered-portability-architecture.md`.

---

## 2. Layer Architecture (ADR-002)

`lib/` is organized into four explicit layers with enforced import boundaries.

| Layer | Directory | Contents |
|-------|-----------|----------|
| 1 — Universal Core | `lib/` root | DB patterns, validation engine, field metadata, types, API conventions, React contexts, pipeline logger, email notifier, fix file generator, `environment.ts` |
| 2 — State (OHA) | `lib/agencies/oha/` | ROADS builders (`roads-builder.ts`, `segment-builders.ts`), SFTP client (`sftp-client.ts`), results XML parser (`results-parser.ts`), cert phase state machine (`cert-phases.ts`) |
| 3 — EHR (AdvancedMD) | `lib/ehr/advancedmd/` | AMD API client (`client.ts`), field mapper (`mapper.ts`), credential manager (`credentials.ts`), sync orchestrator (`sync.ts`) |
| 4 — Customer Config | DB tables + env vars | Provider credentials, facility IDs, ROADS IDs — no code files |

**Import rules:**
- `lib/agencies/` cannot import from `lib/ehr/`
- `lib/ehr/` cannot import from `lib/agencies/`
- Both can import from `lib/` root (Layer 1)
- `lib/submission/builder-factory.ts` is the only Layer 1 file that imports Layer 2

**Cross-layer contract:** The AdvancedMD mapper (`lib/ehr/advancedmd/mapper.ts`) produces `ROADSTransaction`-compatible payloads (defined in `lib/submission/index.ts`). The OHA builders (`lib/agencies/oha/roads-builder.ts`) consume those payloads. Neither layer references the other directly.

---

## 3. High-Level Data Flow

```
AdvancedMD EHR ──HTTPS──▶ /api/v1/extract
                                │
                          lib/ehr/advancedmd/mapper.ts
                                │  (AMD response → ROADSTransaction)
                                ▼
                          lib/validation-engine-db.ts
                                │  (DB-driven ROADS rules)
                                ▼
                          lib/agencies/oha/roads-builder.ts
                                │  (ROADSTransaction → STATUS/NMS flat files)
                                ▼
                          lib/agencies/oha/sftp-client.ts
                                │  (SFTP to OHA ROADS server)
                                ▼
                          lib/agencies/oha/results-parser.ts
                                │  (XML results.xml → accept/reject per transaction)
                                ▼
                          rejection_queue + AI fix suggestions
```

---

## 4. OHA ROADS Submission Format

**File format:** Asterisk-delimited flat files (`*` field delimiter, `~` segment terminator, `|` multi-value separator, `:` sub-element separator).

**File types:**
- `STATUS` — behavioral health data (CPD + BHD + optional ADD/MCD/MOB/INS/SSI/SSD/BRN/RLD)
- `NMS` — non-Medicaid services (CPD + NMS segment)

**Certification phases** (tracked in `providers.certification_status` via `lib/agencies/oha/cert-phases.ts`):
1. STATUS cert pass 1 → OHA approval
2. STATUS cert pass 2 → OHA approval
3. NMS cert pass 1 → OHA approval
4. NMS cert pass 2 → OHA approval
5. Production

**Certification files** are prefixed with `CERT`. Production files use `STATUS` or `SERVICE`.

**File naming:** `[CERT]{STATUS|SERVICE}{15-digit-facility-id}{CCYYMMDD}{HHMMSS}`

**Segment types:**
| Segment | Name | When emitted |
|---------|------|-------------|
| HDR | Header | Every file |
| CPD | Client Profile Data | Every transaction |
| BHD | Behavioral Health Data | STATUS transactions |
| ADD | Addiction Detail | When substance problem exists |
| MCD | Mental Health Crisis | When crisis data present |
| MOB | Mobile Crisis | When mobile crisis data present |
| INS | Involuntary Service | When involuntary data present |
| SSI | Stabilization Intake | When stabilization intake present |
| SSD | Stabilization Discharge | When stabilization discharge present |
| BRN | BHRN | When BHRN present |
| RLD | REALD/SOGI | When identity data present |
| NMS | Non-Medicaid Service | NMS file only |
| TRL | Trailer | Every file (transaction counts) |

---

## 5. AdvancedMD Integration

| Component | File | Purpose |
|-----------|------|---------|
| AMD API Client | `lib/ehr/advancedmd/client.ts` | Two-step auth (redirect-based), rate-limited API calls, test mode |
| Field Mapper | `lib/ehr/advancedmd/mapper.ts` | AMD API responses → ROADS segment payloads; ZIP→county lookup |
| Credentials | `lib/ehr/advancedmd/credentials.ts` | Encrypted credential storage/retrieval |
| Sync | `lib/ehr/advancedmd/sync.ts` | Pull patient data from AMD API, POST to `/api/v1/extract` |

**Data direction:** AdvancedMD does NOT push to Pryzma. Pryzma pulls (via sync) or a webhook triggers the sync. See `lib/ehr/advancedmd/sync.ts`.

---

## 6. Database Schema

### Core Tables (different from Virginia — Oregon-specific)

| Table | Purpose |
|-------|---------|
| `providers` | Facility registration (facility_id 9-digit MMIS, roads_id, certification_status, config_json) |
| `ehr_api_keys` | API key auth (provider_id, ehr_system references) |
| `client_profiles` | CPD segment data (demographics, identity, status) |
| `behavioral_health_data` | BHD segment (admission dates, diagnoses, insurance, service elements as JSONB) |
| `addiction_details` | ADD segment (substance problems, self-help) |
| `mental_health_crises` | MCD segment |
| `mobile_crises` | MOB segment |
| `involuntary_services` | INS segment |
| `stabilization_data` | SSI/SSD segments |
| `non_medicaid_services` | NMS segment |
| `submissions` | Batch tracking (file type, batch number, cert phase, submission status) |
| `submission_items` | Transaction-level tracking (accepted/rejected per transaction) |
| `intake_errors` | Validation errors from extract endpoint |
| `rejections` | Parsed OHA rejection details per transaction |
| `validation_rules` | DB-driven rules (segment, field_number, rule_type, severity) |
| `code_tables` | OHA lookup codes (county codes, treatment types, insurance codes, diagnoses) |

**Note:** `lib/db.ts` was cloned from Virginia and retains Virginia query objects. OHA-specific query objects need to be added for the tables above. This is the primary remaining Layer 1 adaptation task.

---

## 7. API Routes

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/v1/extract` | POST | AMD sync pushes client records here |
| `/api/pipeline` | GET, POST | ROADS STATUS/NMS file generation and submission |
| `/api/pipeline/download` | GET | Download generated ROADS files |
| `/api/pipeline/nms` | GET, POST | Non-Medicaid Service batch building |
| `/api/results/upload` | POST | Process OHA results.xml → accept/reject |
| `/api/results/feedback` | POST | AI fix suggestions for rejections |
| `/api/validation` | GET, POST | List/inline validation rules |
| `/api/lookups` | GET | OHA code tables |
| `/api/customers` | GET | List providers |
| `/api/admin/seed` | POST | Seed validation rules, code tables, provider configs |
| `/api/admin/seed-cert` | POST | Seed certification phase requirements |
| `/api/admin/amd/credentials` | POST | Store encrypted AMD credentials |
| `/api/admin/amd/test-connection` | POST | Test AMD API connectivity |
| `/api/advancedmd/sync` | POST | Trigger manual AMD sync |

---

## 8. Environment Variables

```bash
# Database
DATABASE_URL=postgresql://user:pass@host:5432/db

# AdvancedMD
AMD_CLIENT_ID=your-client-id
AMD_CLIENT_SECRET=your-client-secret
AMD_API_BASE_URL=https://providerapi.advancedmd.com

# OHA ROADS SFTP
OHA_SFTP_HOST=sftp.oha.oregon.gov
OHA_SFTP_PORT=22
OHA_SFTP_USER=your-username
OHA_SFTP_KEY_PATH=/path/to/private-key
OHA_SFTP_REMOTE_DIR=/roads/submissions

# Environment
PRYZMA_ENV_MODE=preflight|production

# AI
ANTHROPIC_API_KEY=sk-ant-xxx

# App
NEXT_PUBLIC_APP_URL=https://pryzma-sre-oregon.up.railway.app
```

---

## 9. File Map

### Core Library (`/lib`)

| File | Purpose |
|------|---------|
| `db.ts` | PostgreSQL pool + query objects (Virginia Layer 1 — OHA queries pending) |
| `types.ts` | Oregon domain types (ROADSFileType, ClientProfile, BehavioralHealthData, etc.) |
| `validation-engine-db.ts` | DB-driven validation engine (Layer 1, unchanged from Virginia) |
| `field-metadata.ts` | Shared metadata module (Layer 1, unchanged from Virginia) |
| `environment.ts` | Environment mode helpers (Layer 1, unchanged from Virginia) |
| `pipeline-logger.ts` | Pipeline audit logger (Layer 1, unchanged from Virginia) |
| `email-notifier.ts` | Email notifications (Layer 1, unchanged from Virginia) |
| `ehr-auth.ts` | API key authentication (Layer 1, unchanged from Virginia) |

### OHA ROADS Layer (`/lib/agencies/oha`)

| File | Purpose |
|------|---------|
| `roads-builder.ts` | StatusFileBuilder + ServiceFileBuilder — generates asterisk-delimited flat files |
| `segment-builders.ts` | Individual builders for all 13 ROADS segment types (CPD, BHD, ADD, etc.) |
| `sftp-client.ts` | SFTP upload/download to OHA ROADS server (ssh2-sftp-client) |
| `results-parser.ts` | XML parser for OHA results.xml responses |
| `cert-phases.ts` | Certification state machine (2-pass cert before production) |

### AdvancedMD EHR Layer (`/lib/ehr/advancedmd`)

| File | Purpose |
|------|---------|
| `client.ts` | AdvancedMD API client — two-step auth, rate limiting, test mode |
| `mapper.ts` | AMD responses → ROADS payloads; ZIP→county lookup; drug pattern detection |
| `credentials.ts` | Encrypted AMD credential storage |
| `sync.ts` | Pulls patient data from AMD API, posts to `/api/v1/extract` |

### Submission (`/lib/submission`)

| File | Purpose |
|------|---------|
| `index.ts` | `ROADSFileBuilder` interface + `ROADSTransaction`, `ROADSFileResult` types |
| `builder-factory.ts` | `getROADSBuilder('status'|'nms')` — wires factory to OHA builders |

---

## 10. Rules for Sub-Agents

1. **No hardcoded fallbacks.** If a provider/facility lookup fails, return a clear error — never default to provider_id 1.

2. **Layer boundaries are enforced.** Never import `lib/ehr/advancedmd` from `lib/agencies/oha` or vice versa. Route data through `ROADSTransaction` (defined in `lib/submission/index.ts`).

3. **All queries through `lib/db.ts`.** Never write raw SQL in route handlers.

4. **ROADS file format is spec-precise.** `*` field delimiter, `~` segment terminator, `|` multi-value, `:` sub-element. Segment order within a transaction is fixed per EDI spec.

5. **Certification phase must be checked before production SFTP.** Use `lib/agencies/oha/cert-phases.ts` state machine. Do not emit production files until `certification_status = 'production'`.

6. **`lib/db.ts` needs OHA query objects.** The current `db.ts` retains Virginia query objects. Before building any route that touches OHA tables (client_profiles, behavioral_health_data, submissions, etc.), add the corresponding query object following the Virginia pattern.

---

## 11. Known Gaps (Skeleton State)

This repository is an **initial skeleton** demonstrating the ADR-002 layer methodology. The following work remains before this instance is functional:

| Gap | Priority | Notes |
|-----|----------|-------|
| OHA query objects in `lib/db.ts` | High | Add `clientProfileQueries`, `submissionQueries`, etc. |
| Route handlers for all `/api/` endpoints | High | Port Oregon's route shells, adapted for layered imports |
| Database migrations | High | Port Oregon's schema; run against Railway PostgreSQL |
| `nextgen_users`, `nextgen_tasks` tables removed | Medium | Virginia-specific migrations can be skipped |
| `lib/submission/akaims-builder.ts` removed | Low | Was Virginia proof-of-concept only; not applicable |
| AdvancedMD sync integration test | Medium | Test `lib/ehr/advancedmd/sync.ts` against AMD sandbox |

---

## 12. Design Reference

| Document | When to read |
|----------|-------------|
| `docs/adr/ADR-002-layered-portability-architecture.md` | Before any structural decision — full rationale for the four-layer model |
| Virginia SRE CLAUDE.md (`thaddickson/pryzma-sre-demo`) | Reference for Layer 1 patterns (db.ts, query objects, validation engine) |
| OHA ROADS EDI Spec v1.52 | Before adding/modifying segment builders — field positions are critical |
