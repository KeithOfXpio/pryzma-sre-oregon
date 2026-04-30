# CLAUDE.md - Pryzma State Reporting Engine (SRE)

## 1. Overview

**Pryzma SRE** is a multi-agency Next.js web application that automates behavioral health state reporting. It handles the entire submission lifecycle: receiving patient data from EHR systems (NextGen, CareLogic), validating against agency-specific business rules, generating submission files (HL7 v2.8, CSV), and processing acknowledgments.

### Multi-Agency Architecture (Current)

The system is **database-driven** — no hardcoded agency codes, customer names, or validation rules. All configuration lives in PostgreSQL:

| Customer | State | Agency | EHR System | Submission Format |
|----------|-------|--------|------------|-------------------|
| Fairfax-Falls Church CSB | VA | DBHDS | NextGen | HL7 v2.8 ADT |
| Assets Inc. | AK | AKAIMS | CareLogic | Clinical CSV |

**Key design principle:** Zero hardcoded fallbacks. If a customer/agency lookup fails, the system returns a clear error — never silently defaults to Fairfax or agency ID 1.

### Who This Is For
- **CSB Staff** - Data entry via admission forms, review validation errors
- **Data Quality Staff** - Review and fix validation errors before submission
- **IT/Admin** - Monitor pipeline status, configure schedules, manage customers
- **Compliance Officers** - Track submission rates and rejection trends

### Key Value Proposition
- **Pre-flight validation** catches errors before submission
- **AI-powered fix suggestions** using Claude to help staff correct data issues
- **Fix file generation** (XLSX/CSV) for staff to track corrections needed in their EHR
- **Automatic retry** of corrected records in subsequent batches
- **Multi-agency** - one platform serves multiple customers/states

---

## 2. Architecture

### High-Level Data Flow

```
                    ┌──────────────────────────────────────────────┐
                    │              PRYZMA SRE                       │
                    │                                               │
┌─────────────┐     │  ┌───────────┐  ┌──────────┐  ┌──────────┐  │     ┌──────────┐
│ NextGen EHR │────▶│  │ Extract   │─▶│ Validate │─▶│ Build    │──│───▶│  DBHDS   │
│ (Push API)  │     │  │ /api/v1/  │  │ (DB rules│  │ HL7/CSV  │  │     │  (State) │
└─────────────┘     │  │ extract   │  │  engine) │  │          │  │     └──────────┘
                    │  └───────────┘  └──────────┘  └──────────┘  │
┌─────────────┐     │       │              │              │        │     ┌──────────┐
│ CareLogic   │────▶│       ▼              ▼              ▼        │     │  AKAIMS  │
│ (Future)    │     │  ┌─────────────────────────────────────┐     │────▶│  (State) │
└─────────────┘     │  │         PostgreSQL (Railway)         │     │     └──────────┘
                    │  │  patients, visits, zaa_segments,     │     │
┌─────────────┐     │  │  customers, validation_rules,       │     │
│ Manual Entry│────▶│  │  field_catalog, ehr_field_mappings,  │     │
│ (Web UI)    │     │  │  agency_field_mappings, batches,     │     │
└─────────────┘     │  │  rejection_queue, ai_audit_log      │     │
                    │  └─────────────────────────────────────┘     │
                    └──────────────────────────────────────────────┘
```

### Data Flow: NextGen → Pryzma → DBHDS

1. **NextGen EHR pushes** patient records to `POST /api/v1/extract` with API key auth
2. **Pryzma validates** the API key against `ehr_api_keys` table
3. **Customer resolved** via `customers.agency_reporting_code` (e.g., "23A" → Fairfax CSB → DBHDS agency)
4. **DB-driven validation** loads rules from `validation_rules` table for that agency
5. **Code table validation** checks values against `agency_code_values` for that agency
6. **Accepted records** are stored in patients/visits/zaa_segments tables
7. **Pipeline** generates HL7 v2.8 ADT messages using `SubmissionBuilder` interface
8. **Mirth Connect** picks up HL7 files and transmits to DBHDS via TCP/IP
9. **ACK/NAK responses** from DBHDS are parsed and fed back to rejection queue

### Customer Resolution (No Fallbacks)

```
agency_code "23A" in request
        │
        ▼
ehr_api_keys table ──▶ validates API key matches agency_code
        │
        ▼
customerQueries.getByAgencyReportingCode("23A")
        │
        ▼
customers table ──▶ agency_reporting_code = "23A" → Fairfax CSB
        │                                            agency_id = 1
        ▼
state_agencies table ──▶ id = 1 → DBHDS
        │
        ▼
validation_rules WHERE agency_id = 1 ──▶ 31 DBHDS rules
agency_code_tables WHERE agency_id = 1 ──▶ 24 code tables, 226+ values
```

If any lookup fails, the API returns an explicit error (404/400/500) — never silently defaults.

### NextGen EHR Integration

| Component | File | Purpose |
|-----------|------|---------|
| OAuth2 Auth | `lib/nextgen-auth.ts` | GSA (backend) and EAL (SMART launch) auth modes |
| Error Push-back | `lib/nextgen-client.ts` | Push validation errors to NextGen clinician worklist |
| Extract Endpoint | `app/api/v1/extract/route.ts` | Receives patient data FROM NextGen |

**Data direction:** NextGen pushes TO Pryzma. Pryzma can push errors BACK to NextGen (configurable via `NEXTGEN_PUSH_ENABLED`).

### NextGen Enterprise API Reference

Authentication: OAuth2 via GSA (Client Credentials) — see `lib/nextgen-auth.ts`.
Base URL: `NEXTGEN_API_BASE_URL` (e.g., `https://nge-api.nextgen.com/nge-api/api`).

#### Tasking APIs (`POST /users/{userId}/tasks`)

Used to push validation/rejection errors back to clinicians as actionable tasks in NextGen.

```
POST   /users/{userId}/tasks                          — Create task
GET    /users/{userId}/tasks                          — List user's tasks
GET    /users/{userId}/tasks/{taskId}                 — Get task detail
PUT    /users/{userId}/tasks/{taskId}                 — Update task
DELETE /users/{userId}/tasks/{taskId}                 — Delete task
GET    /users/{userId}/tasks/{taskId}/assignees       — List task assignees
GET    /users/{userId}/tasks/{taskId}/assignees/{id}  — Get assignee detail
PUT    /users/{userId}/tasks/{taskId}/assignees/{id}  — Update assignee
POST   /users/{userId}/tasks/{taskId}/comments        — Add comment to task
GET    /users/{userId}/task-sets                      — List task sets
GET    /users/{userId}/task-sets/{setId}/tasks        — List tasks in set
GET    /users/{userId}/tasks/favorite-assignees       — List favorite assignees
```

**Create Task request body:**
```json
{
  "Priority": "Normal",
  "Subject": "State Reporting: 3 errors for Allen, Amanda (VOL-1280)",
  "Description": "Errors requiring correction before DBHDS submission...",
  "DueDate": "2026-04-03T19:00:00.000Z",
  "Type": "Data Correction",
  "ItemType": "State Reporting",
  "PersonId": "27f4d66e-0041-4fe7-bafc-d85d9e33cd52",
  "EncounterId": "60ca093c-61b8-4331-a921-7e9d9c8273b9",
  "AssignedUserIds": [4827],
  "AssignedGroupIds": [],
  "AssignedCategoryIds": []
}
```

Key fields:
- `PersonId` (UUID) — from NextGen `person.person_id`, stored as `patients.ng_person_id`
- `EncounterId` (UUID) — from NextGen `patient_encounters.enc_id`, stored as `patient_visits.ng_encounter_id`
- `AssignedUserIds` (int[]) — target staff, from `user_mstr.user_id` via `patients.ng_modified_by`

#### Users API (`GET /users`)

OData-enabled endpoint for syncing staff user data into `nextgen_users` lookup table.

```
GET /users?$filter=...&$top=...&$skip=...&$orderby=...&$count=true
```

Query parameters (OData):
- `$top` (int) — page size
- `$skip` (int) — offset
- `$filter` (string) — OData filter expression
- `$orderby` (string) — sort expression
- `$inlinecount` (string) — include total count
- `$count` (boolean) — return count only

**Pryzma sync strategy:** Daily scheduled sync pulls all active users. Maps to `nextgen_users` table.

### NextGen Database Tables (Source Reference)

These NextGen SQL Server tables are the source for data Pryzma stores. Column names here are the authoritative NextGen schema — referenced in migration 018 and throughout the codebase.

| NextGen Table | Column | Type | Pryzma Column | Purpose |
|---------------|--------|------|---------------|---------|
| `person` | `person_id` | UNIQUEIDENTIFIER | `patients.ng_person_id` | Global patient UUID |
| `person` | `created_by` | INT | `patients.ng_created_by` | FK → user_mstr.user_id |
| `person` | `modify_by` | INT | `patients.ng_modified_by` | FK → user_mstr.user_id |
| `person` | `create_timestamp` | DATETIME | `patients.ng_create_timestamp` | Record creation time |
| `person` | `modify_timestamp` | DATETIME | `patients.ng_modify_timestamp` | Last modification time |
| `patient_encounters` | `enc_id` | UNIQUEIDENTIFIER | `patient_visits.ng_encounter_id` | Global encounter UUID |
| `patient_encounters` | `created_by` | INT | `patient_visits.ng_created_by` | FK → user_mstr.user_id |
| `patient_encounters` | `modify_by` | INT | `patient_visits.ng_modified_by` | FK → user_mstr.user_id |
| `patient_encounters` | `create_timestamp` | DATETIME | `patient_visits.ng_create_timestamp` | Record creation time |
| `patient_encounters` | `modify_timestamp` | DATETIME | `patient_visits.ng_modify_timestamp` | Last modification time |
| `user_mstr` | `user_id` | INT | `nextgen_users.ng_user_id` | Staff identifier (PK) |
| `user_mstr` | `first_name` | VARCHAR | `nextgen_users.first_name` | Staff first name |
| `user_mstr` | `last_name` | VARCHAR | `nextgen_users.last_name` | Staff last name |
| `user_mstr` | `mi` | VARCHAR | `nextgen_users.mi` | Middle initial |
| `user_mstr` | `deact_user_ind` | CHAR(1) | `nextgen_users.active` | Y=inactive, N=active |

**Note:** NextGen uses `modify_by` (not `modified_by`) and `deact_user_ind` where Y=deactivated.

### Submission Format Abstraction

```typescript
// lib/submission/index.ts
interface SubmissionBuilder {
  buildBatch(records, config): { content, fileName, contentType }
}

// lib/submission/builder-factory.ts
getSubmissionBuilder("hl7_v28")  → HL7Builder
getSubmissionBuilder("akaims_csv") → AkaimsBuilder
```

### What Talks to What

| Component | Talks To | Protocol | Purpose |
|-----------|----------|----------|---------|
| NextGen EHR | Extract API | HTTPS POST | Push patient data |
| Extract API | PostgreSQL | pg driver | Store + validate records |
| Pipeline API | SubmissionBuilder | Internal | Generate HL7/CSV |
| Pipeline API | Mirth Connect | File write | Stage HL7 for pickup |
| Mirth Connect | DBHDS | TCP/IP | Transmit ADT messages |
| DBHDS | Pryzma | HL7 ACK files | Return accept/reject |
| AI Analyzer | Claude API | HTTPS | Get fix suggestions |
| Pryzma | NextGen | HTTPS | Push errors back (optional) |
| Pryzma | NextGen Task API | HTTPS POST | Push validation errors as clinician tasks |
| Pryzma | NextGen Users API | HTTPS GET | Sync staff user directory (daily OData query) |

---

## 3. Database Schema — Multi-Agency Tables

### `state_agencies`
Represents a state reporting system (DBHDS, AKAIMS, OHA-ROADS, etc.)
```sql
id, code (UNIQUE e.g. 'DBHDS'), name, full_name, state_code,
agency_type, website_url, spec_url, hl7_version, message_types (JSON),
active, created_at, updated_at
```

### `customers`
Links an organization to a state agency (1:1). This is the central config table.
```sql
id, code (UNIQUE e.g. 'fairfax_csb'), name, short_name,
agency_id (FK → state_agencies), state_code, ehr_system ('NextGen'/'CareLogic'),
submission_format ('hl7_v28'/'akaims_csv'), agency_reporting_code ('23A'),
timezone, active, config_json (JSONB), created_at, updated_at
```

### `ehr_api_keys`
API key authentication for EHR systems pushing data.
```sql
id, api_key (UNIQUE), agency_code ('23A'), csb_name, ehr_system,
enabled, last_used_at, created_at
```

### `validation_rules`
DB-driven business rules per agency. The validation engine does `record[rule.field_name]`.
```sql
id, agency_id (FK), rule_code (e.g. 'REQ-PID-07'), rule_type, severity ('FATAL'/'WARNING'),
field_name (MUST match RecordToValidate keys e.g. 'dob' not 'date_of_birth'),
segment, field_number, applies_to_message_types (text array),
description, error_message_template,
code_table_name, validation_regex, min_length, max_length,
custom_validator_key, condition_json (JSONB),
active, version, effective_date, source_document, updated_at
```

**CRITICAL:** `field_name` must exactly match the keys in `RecordToValidate` (the output of `mapToValidationRecord()` in the extract route). Mismatches cause valid records to be falsely rejected.

### `agency_code_tables` + `agency_code_values`
Agency-specific lookup codes (gender, race, drug types, etc.)
```sql
-- agency_code_tables
id, agency_id (FK), table_name, hl7_segment, hl7_field, description, version, status

-- agency_code_values
id, code_table_id (FK), code ('01A'), description ('Male'), display_text, sort_order, active
```

### Field Metadata Catalog (Migrations 005 + 006)

Three tables that document every field's journey from EHR input through Pryzma storage to state agency output. Adding a new EHR system or agency is a data-only change — INSERT rows, no code deploy.

### `field_catalog`
Central registry of every field Pryzma knows about.
```sql
id, pryzma_table, pryzma_column, display_name, data_type,
hl7_segment, hl7_field_number, code_table_name,
validation_key (bridges canonical DB names → SHORT validation keys, e.g. 'date_of_birth' → 'dob'),
active, created_at
```

### `ehr_field_mappings`
Where each field comes from in a specific EHR system (e.g., NextGen).
```sql
id, field_catalog_id (FK), ehr_system ('NextGen'/'CareLogic'),
source_type ('api'/'hl7'/'file'), source_field_name (EHR API field),
source_table (EHR location e.g. 'Person > Demographics'),
source_column (specific EHR field e.g. 'dateOfBirth'),
transform_type ('direct'/'code_map'/'date_format'/'calculated'),
transform_config (JSONB), active, created_at
```

### `agency_field_mappings`
Where each field goes in the output to a specific state agency.
```sql
id, field_catalog_id (FK), agency_id (FK),
target_format ('hl7_v28'/'akaims_csv'), target_segment ('ZAA'),
target_field ('ZAA.7'), target_position (7),
required_by_agency, notes, active, created_at
```

**Usage:** The shared module `lib/field-metadata.ts` provides cached lookups (5-min TTL) that extract, pipeline, preflight, and HL7 builder all use. The `/api/field-lineage` endpoint and Field Lineage GUI page expose this data to staff.

### Core Patient Tables

| Table | Purpose |
|-------|---------|
| `patients` | Demographics (consumer_id, name, DOB, gender, SSN, address) + NextGen GUIDs (ng_person_id, ng_created_by, ng_modified_by) |
| `patient_visits` | Admission/discharge records per patient + NextGen GUIDs (ng_encounter_id, ng_created_by, ng_modified_by) |
| `zaa_segments` | Custom behavioral health data (54 columns: core ZAA.1-28, assessments ZAA.29-52, v2.1 extensions ZAA.53-60) |
| `diagnoses` | ICD-10 codes per visit |
| `insurances` | Coverage information per patient |
| `batches` | Submission batch tracking |
| `hl7_messages` | Individual HL7 messages per batch |
| `rejection_queue` | Failed records with AI fix suggestions |
| `preflight_batches` | Pre-submission validation runs |
| `ai_audit_log` | All AI interactions for compliance |
| `nextgen_users` | Cached NextGen user_mstr records (user_id, first/last name, mi, active). Synced daily via GET /users |
| `nextgen_tasks` | Outbound task tracking — one per patient, error snapshot, status lifecycle, retry tracking |
| `nextgen_task_config` | Per-customer settings for NextGen task push-back (enabled, priority, due date offset, group/category IDs) |

---

## 4. API Routes

### EHR Integration APIs

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/v1/extract` | POST | **Primary intake.** NextGen pushes patient records here. Authenticates via API key, resolves customer by `agency_reporting_code`, validates via DB rules, stores accepted records. |
| `/api/customers` | GET | List all customers (admin) or assigned customer (user) |
| `/api/lookups` | GET | `?agency_id=1&table=gender` — single table; `?agency_id=1` — all tables |

### Validation APIs

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/validation` | GET | List all validation rules for an agency |
| `/api/validation` | POST | Inline validation of a single record |

### Pipeline APIs

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/pipeline` | POST | Execute HL7 generation + submission for a customer |
| `/api/pipeline/preflight` | POST | Pre-submission validation, generates fix files |
| `/api/pipeline` | GET | Get pipeline status |

### Data APIs

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/etl/patients` | GET | List patients with latest visits |
| `/api/patients` | GET, POST | Patient CRUD |
| `/api/patients/[id]` | GET, PUT, DELETE | Patient detail |
| `/api/patients/[id]/visits` | GET, POST | Patient visits |
| `/api/rejections` | GET | Rejection queue |
| `/api/rejections/[id]/fix` | POST | Mark rejection as fixed |
| `/api/batches` | GET | Batch history |
| `/api/batches/[id]` | GET | Batch detail |

### Field Lineage APIs

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/field-lineage?ehr_system=NextGen` | GET | EHR source lineage — where each field comes from in NextGen |
| `/api/field-lineage?agency_id=1&format=hl7_v28` | GET | Agency output lineage — what position each field occupies in HL7 |
| `/api/field-lineage?ehr_system=NextGen&agency_id=1` | GET | End-to-end lineage — full EHR → Pryzma → State journey |

Supports `&segment=ZAA` and `&search=drug` filters on all modes.

### AI & Monitoring APIs

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/ai/analyze` | POST | AI error analysis for a single rejection |
| `/api/ai/batch-analyze` | POST | Batch AI analysis |
| `/api/ack/upload` | POST | Upload ACK file from state |
| `/api/ack/process` | POST | Process pending ACKs into rejection queue |
| `/api/stats` | GET | Dashboard statistics |
| `/api/logs` | GET | Pipeline execution logs |
| `/api/scheduler` | GET, PUT | Scheduler config |
| `/api/admin/seed` | POST | Seed all test data (idempotent upserts) |
| `/api/dbhds/test-connection` | GET | Test DBHDS API auth + connectivity (`?forceFresh=true` to force new token) |

---

## 5. Key Domain Concepts

### HL7 ADT Message Types
- **A01** - Admission (new patient episode)
- **A03** - Discharge (episode end)
- **A05** - Pre-Admit (scheduled admission)
- **A08** - Update (demographic or visit changes)

### HL7 v2.8 Segments
- **MSH** - Message Header (sender, receiver, timestamp, control ID)
- **EVN** - Event (event type, timestamp, facility)
- **PID** - Patient Identification (demographics, SSN, address, county FIPS)
- **PV1** - Patient Visit (class, admission/discharge dates, status)
- **ZAA** - Custom DBHDS segment for behavioral health data (60 fields, spec v2.1)
- **ZBB** - Custom DBHDS extended data segment (v2.1 addition, emitted when populated)
- **DG1** - Diagnosis (ICD-10 codes, repeatable)
- **IN1** - Insurance (repeatable, includes plan effective/expiration dates)
- **PR1** - Procedures (repeatable, emitted when `procedures` array populated)

### RecordToValidate Field Mapping (Metadata-Driven)

Field mapping is now **metadata-driven** via `field_catalog.validation_key`. The shared module `lib/field-metadata.ts` provides `buildValidationRecord()` (for pipeline/preflight DB rows) and `buildValidationRecordFromExtract()` (for extract API payloads) which read from the metadata tables with a static fallback.

The `validation_key` column bridges canonical DB column names to SHORT keys used by all 12 custom validators:

| DB Column (canonical) | validation_key (SHORT) | DB Rule field_name |
|----------------------|----------------------|-------------------|
| `date_of_birth` | `dob` | `dob` |
| `gender_code` | `gender` | `gender` |
| `race_code` | `race` | `race` |
| `hispanic_origin_code` | `hispanic_origin` | `hispanic_origin` |
| `zip_code` | `zip` | `zip` |
| `referral_source_code` | `referral_source` | `referral_source` |
| `employment_status` | `employment` | `employment` |
| `drug_type_primary` | `primary_drug` | `primary_drug` |
| `smi_sed_status` | `smi_sed` | `smi_sed` |
| `pregnant_status` | `pregnant` | `pregnant` |

**To add a new validated field:** INSERT a row in `field_catalog` with `validation_key` set, add a `validation_rules` row with matching `field_name`, and optionally add `ehr_field_mappings` / `agency_field_mappings` rows. No code changes needed.

### DBHDS Code Tables (24 tables, 226+ codes)
All fields use specific coded values, not plain text. Examples:
- Gender: 01A=Male, 02A=Female, 97A=Unknown, 98A=Not Collected
- Race: 01A-15A plus 97A/98A
- Drug Types: 01A-19A, 96A=N/A, 97A=Unknown, 99A=None reported
- Employment: 01A-09A, 96A-98A

Code tables are loaded from `agency_code_tables` + `agency_code_values` in PostgreSQL, scoped by agency_id.

### NAK Rejections
When DBHDS rejects a message:
- **AA** - Application Accept (success)
- **AE** - Application Error (data error, can retry)
- **AR** - Application Reject (fatal error)

ERR segment contains: error location, HL7 error code, severity (F/W/I), DBHDS rule code.

---

## 6. UI Architecture — Dynamic Multi-Agency

All UI pages use `useRole()` context hook which provides:
```typescript
{
  currentCustomer: Customer | null,  // Active customer selection
  currentAgency: Agency,             // Derived from customer
  availableCustomers: Customer[],    // All customers (admin sees all)
  setCurrentCustomer: (c) => void,   // Switch customer (admin only)
}
```

Pages that are fully dynamic (no hardcoded agency references):
- Dashboard (`app/page.tsx`)
- Help / Technical Reference (`app/help/page.tsx`)
- Architecture Diagram (`app/architecture/page.tsx`) — includes metadata layer visualization
- Demo Page (`app/demo/page.tsx`)
- Admission Form (`app/admission/page.tsx`)
- Field Lineage (`app/field-lineage/page.tsx`) — end-to-end data journey explorer (EHR → Pryzma → State)
- NavBar (`components/NavBar.tsx`) — includes agency switcher for admins

Code tables in the UI are loaded via `useLookups()` hook which calls `/api/lookups?agency_id=X`.

---

## 7. Environment Variables

```bash
# Database
DATABASE_URL=postgresql://user:pass@host:5432/db

# NextGen EHR Integration
NEXTGEN_CLIENT_ID=your-client-id
NEXTGEN_CLIENT_SECRET=your-client-secret
NEXTGEN_OAUTH_CALLBACK_URL=https://your-pryzma-url/api/auth/nextgen/callback
NEXTGEN_API_BASE_URL=https://nge-api.nextgen.com/nge-api/api
NEXTGEN_TOKEN_URL=https://nge-api.nextgen.com/nge-api/token
NEXTGEN_PUSH_ENABLED=false
NEXTGEN_API_URL=https://nextgen.example.com/api/errors

# DBHDS Direct API (auth credentials rotated every 90 days by DBHDS)
DBHDS_DIRECT_ENABLED=true|false
DBHDS_AUTH_ENDPOINT=https://biapit.dbhds.virginia.gov/auth
DBHDS_CLIENT_ID=xxx
DBHDS_CLIENT_SECRET=xxx
DBHDS_USERNAME=xxx
DBHDS_REFRESH_TOKEN=xxx
DBHDS_API_ENDPOINT=https://biapit.dbhds.virginia.gov/adt-hl7-file-upload/adt-hl7-submit
DBHDS_TIMEOUT_MS=45000
DBHDS_CHUNK_SIZE=15

# Environment
PRYZMA_ENV_MODE=preflight|production

# AI
ANTHROPIC_API_KEY=sk-ant-xxx

# App
NEXT_PUBLIC_APP_URL=https://pryzma-sre-demo-production.up.railway.app
```

---

## 8. Deployment

### Railway (Demo/Sandbox)
- **URL:** `https://pryzma-sre-demo-production.up.railway.app`
- **Repo:** `https://github.com/thaddickson/pryzma-sre-demo.git`
- **Branch:** `master` (auto-deploys on push)
- **DB:** Railway PostgreSQL

### Seeding Data
```bash
# Seed all test data (agencies, customers, code tables, validation rules, patients, NAK rejections)
curl -X POST https://pryzma-sre-demo-production.up.railway.app/api/admin/seed

# The seed endpoint is idempotent — upserts all records including validation rules
```

### Testing All APIs
```powershell
# Run the full test suite (9 tests)
.\test_apis.ps1
```

| Test | Endpoint | What It Checks |
|------|----------|---------------|
| 1 | `GET /api/customers` | Customer list returns Fairfax + Assets |
| 2 | `GET /api/lookups?agency_id=1&table=gender` | Single code table |
| 3 | `GET /api/lookups?agency_id=1` | All 24 code tables |
| 4 | `GET /api/validation` | 31 validation rules |
| 5 | `POST /api/v1/extract` (valid A01) | Accepted with 0 errors |
| 6 | `POST /api/v1/extract` (invalid) | Correctly rejected |
| 7 | `POST /api/validation` (inline) | Inline validation works |
| 8 | `GET /api/etl/patients` | Patients with visits in DB |
| 9 | `POST /api/pipeline` | HL7 generated, 0 rejections |

### Build Check
```bash
npm run build  # Must pass before pushing
```

---

## 9. File Map

### Core Library Files (`/lib`)

| File | Purpose |
|------|---------|
| `db.ts` | PostgreSQL pool, all query objects (patientQueries, customerQueries, validationRuleQueries, fieldMetadataQueries, etc.) |
| `field-metadata.ts` | Shared metadata module — cached EHR/agency field lookups, `buildValidationRecord()`, `buildValidationRecordFromExtract()` |
| `validation-engine-db.ts` | DB-driven validation engine — loads rules from `validation_rules` table |
| `db-lookups.ts` | Cached DB lookup provider for code tables |
| `ehr-auth.ts` | API key authentication via `ehr_api_keys` table |
| `nextgen-auth.ts` | NextGen OAuth2 (GSA + EAL modes) |
| `nextgen-client.ts` | Push validation errors back to NextGen clinician worklist |
| `types.ts` | TypeScript interfaces for all entities |
| `lookups.ts` | Legacy static code tables (consumed only by seed scripts) |
| `validation-engine.ts` | Legacy static validation engine (kept as reference) |
| `ack-parser.ts` | Parse HL7 ACK/NAK messages from DBHDS |
| `fix-file-generator.ts` | Generate XLSX fix files with dropdowns |
| `dbhds-client.ts` | DBHDS submission (direct API, SFTP, Mirth) |
| `role-context.tsx` | React context for multi-customer/agency switching |

### Submission Builders (`/lib/submission`)

| File | Purpose |
|------|---------|
| `index.ts` | `SubmissionBuilder` interface + `SubmissionRecord` types |
| `hl7-builder.ts` | Generates HL7 v2.8 ADT messages |
| `akaims-builder.ts` | Generates AKAIMS clinical file CSV |
| `builder-factory.ts` | `getSubmissionBuilder(format)` factory |

### React Hooks (`/lib/hooks`)

| File | Purpose |
|------|---------|
| `use-lookups.ts` | `useLookup(table)` / `useLookups(tables[])` — DB-driven code table loading |

### Database (`/database`)

| File | Purpose |
|------|---------|
| `schema-postgres.sql` | Full schema including multi-agency tables |
| `migrations/001_preflight_tables.sql` | Preflight batch tracking |
| `migrations/002_ai_rule_detection_and_ack.sql` | AI analysis + ACK tracking |
| `migrations/003_multi_agency_tables.sql` | customers, validation_rules, submission_configs |
| `migrations/005_metadata_architecture.sql` | field_catalog, ehr_field_mappings, agency_field_mappings (~320 rows) |
| `migrations/006_validation_key_column.sql` | Adds validation_key bridge column to field_catalog (~70 mappings) |
| `migrations/018_nextgen_task_infrastructure.sql` | NextGen task push-back: ng_person_id/ng_encounter_id columns, nextgen_users, nextgen_tasks, nextgen_task_config |

---

## 10. Rules for Sub-Agents

### Critical Rules

1. **No hardcoded fallbacks.** Never write `?? 1` or hardcode agency codes/names. If a lookup fails, return an explicit error.

2. **field_name must match RecordToValidate keys.** The validation engine does `record[rule.field_name]`. If you add a validation rule, the `field_name` must match the SHORT validation_key from `field_catalog` (e.g., `dob` not `date_of_birth`, `gender` not `gender_code`). The `buildValidationRecord()` function in `lib/field-metadata.ts` uses `field_catalog.validation_key` to produce these SHORT keys.

3. **Database is the source of truth.** Code tables, validation rules, and customer config all come from PostgreSQL. Never hardcode DBHDS codes in route handlers.

4. **All queries go through `/lib/db.ts`.** Never write raw SQL in routes. Use the provided query objects.

5. **API routes follow Next.js 15 app router conventions.** Use `NextRequest`/`NextResponse`. Return consistent JSON shapes.

6. **HL7 message format precisely matches DBHDS spec v1.8.** Field positions are critical. Do not change without consulting the spec.

7. **Seed endpoint must upsert.** The `POST /api/admin/seed` route checks for existing records and UPDATEs them (not just INSERT if new). This ensures field_name fixes and other corrections propagate on re-seed.

### SQL Artifacts

When writing or modifying any SQL (views, stored procedures, migration scripts, query templates), follow the standards in **`docs/SQL_STANDARDS.md`**. Key rules:
- Meaningful aliases with `AS` keyword on every table and column alias
- Full `TableAlias.ColumnName` qualification throughout, including JOIN conditions
- Header block on every artifact; inline comments where business logic warrants explanation
- Uppercase SQL keywords, 4-space indentation, standard `AS AliasName` syntax (no `[brackets]` or `'quoted'` aliases)
- Hardcoded literals must carry an inline comment explaining why they are hardcoded and their source

### Context Management

**DO NOT load on startup:**
- `lib/validation-engine.ts` (legacy, 1200+ lines)
- `lib/lookups.ts` (legacy, 600+ lines)
- Multiple files "to understand the project"

**DO this instead:**
- Read this CLAUDE.md first
- `git log --oneline -5` — what was just done?
- Read ONE file when you're about to edit it
- Run `npm run build` to check for errors

### Domain Terminology

| Term | Meaning |
|------|---------|
| Consumer ID | DBHDS patient identifier (not internal DB id) |
| Agency Reporting Code | Code used in HL7 MSH-4 (e.g., "23A" for Fairfax) |
| Visit | Patient episode (admission to discharge) |
| Batch | Group of HL7 messages submitted together |
| Preflight | Pre-submission validation run |
| Fix file | XLSX/CSV for staff to track corrections in their EHR |
| NAK | Negative acknowledgment from state |
| ZAA | Custom HL7 segment for behavioral health data |
| RecordToValidate | Internal validation interface with SHORT field keys |
| Field Catalog | Central registry of every field Pryzma knows about (`field_catalog` table) |
| Field Lineage | End-to-end data journey: EHR source → Pryzma column → state agency output |
| validation_key | Bridge column mapping canonical DB names to SHORT validation keys |

---

## 11. Coding Standards & Conventions

### SQL — Aliases & Qualification

**Table aliases must be meaningful.** Use the full table name or a descriptive English word. Never use single-letter aliases (`a`, `b`, `p`) or cryptic abbreviations (`fc`, `efm`, `afm`, `ct`).

```sql
-- WRONG
SELECT a.id, b.name
FROM field_catalog a
JOIN ehr_field_mappings b ON b.field_catalog_id = a.id;

-- RIGHT
SELECT catalog.field_catalog_id, ehr_mapping.source_field_name
FROM field_catalog         AS catalog
JOIN ehr_field_mappings    AS ehr_mapping  ON ehr_mapping.field_catalog_id = catalog.field_catalog_id;
```

**Every column must be table-qualified in any query that touches more than one table.** Do not rely on implicit resolution — always prefix with the alias.

**JOIN conditions must read as English.** `ON ehr_mapping.field_catalog_id = catalog.field_catalog_id` is self-documenting. `ON b.id = a.id` is not.

### SQL — Migration Scripts (DBeaver Compatibility)

Migration files run in DBeaver by developers as well as by automated tooling. DBeaver's statement splitter halts execution silently when it encounters `--` line comments inside a multi-statement script.

**Rules:**
- Place a single `/* */` block comment at the very top of each migration file (description + date + author).
- **No `--` comments anywhere inside the script body.** This includes inside `VALUES(...)` blocks, after column definitions, and between statements.
- Use `/* inline comment */` if a comment is necessary mid-statement.

```sql
/* Migration 028 — Add customer_submission_types table — 2026-04-30 */

CREATE TABLE customer_submission_types (
    customer_submission_type_id SERIAL PRIMARY KEY,
    customer_id                 INTEGER NOT NULL REFERENCES customers(id),
    submission_type_code        VARCHAR(20) NOT NULL  /* 'ADT_HL7' | 'VIDES' | 'ISP' */
);
```

### SQL — Schema Naming Conventions

**Table names are plural** (`patients`, `agency_code_tables`, `validation_rules`, `customer_submission_types`).

**Primary key columns follow `{singular_table_name}_id`** (e.g., `patient_id`, `agency_code_table_id`, `validation_rule_id`). This makes every PK self-documenting and eliminates `ON a.id = b.id` ambiguity.

- All **new tables** created after 2026-04-30 must use `{singular_table_name}_id` for the PK.
- Existing tables retain their `id` PK column — a bulk rename is deferred to a future cleanup migration (tracked separately) due to the volume of SQL and TypeScript references involved.

**Foreign key columns** already follow `{singular}_id` (e.g., `field_catalog_id`, `agency_id`, `patient_id`). Maintain this.

### API Routes — No Sample Data in Live Handlers

Routes that have corresponding real database tables must query the database. Sample/stub data generators may remain in the file for reference but **must not be called** by the live GET/POST handlers.

Pattern required for any route that touches the database:

```typescript
const dbAvailable = await isDatabaseAvailable();
if (!dbAvailable) {
  return NextResponse.json({ ...zeroCountFallback, demoMode: true });
}
// real queries here
```

`demoMode: true` signals to the UI that the response is a fallback. Zero-count fallbacks are preferred over fictional patient data — never return made-up consumer IDs or names in a production route.
