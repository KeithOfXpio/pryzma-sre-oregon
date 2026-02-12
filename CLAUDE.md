# CLAUDE.md - Pryzma State Reporting Engine (SRE)

## 1. Overview

**Pryzma SRE** is a Next.js web application that automates Virginia DBHDS (Department of Behavioral Health and Developmental Services) state reporting for Community Services Boards (CSBs). It handles the entire HL7 ADT message lifecycle: extracting patient data from NextGen EHR, validating against DBHDS business rules, generating HL7 v2.8 messages, submitting to the state, and processing acknowledgments.

### Who This Is For
- **Fairfax CSB** - Primary customer, uses NextGen EHR
- **Data Quality Staff** - Review and fix validation errors before submission
- **IT/Admin Staff** - Monitor pipeline status, configure schedules
- **Compliance Officers** - Track submission rates and rejection trends

### Key Value Proposition
Transforms a manual, error-prone state reporting process into an automated workflow with:
- **Pre-flight validation** at 11am to catch errors before submission
- **AI-powered fix suggestions** using Claude to help staff correct data issues
- **Fix file generation** (XLSX) that staff can use to track what needs correction in NextGen
- **Automatic retry** of corrected records in subsequent batches

---

## 2. Architecture

### High-Level Data Flow

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   NextGen EHR   │────▶│   Pryzma SRE     │────▶│     DBHDS       │
│  (Source Data)  │     │   (This App)     │     │  (State Agency) │
└─────────────────┘     └──────────────────┘     └─────────────────┘
                               │
                               ▼
                        ┌──────────────────┐
                        │   PostgreSQL     │
                        │   (Railway)      │
                        └──────────────────┘
```

### Detailed Component Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                           PRYZMA SRE                                    │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │                     NEXT.JS APP LAYER                            │  │
│  │                                                                  │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │  │
│  │  │  Dashboard   │  │  Rejection   │  │  Spec Manager        │  │  │
│  │  │  (Stats,     │  │  Queue UI    │  │  (Agency Specs)      │  │  │
│  │  │   Batches)   │  │              │  │                      │  │  │
│  │  └──────────────┘  └──────────────┘  └──────────────────────┘  │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │                     API ROUTES (/api)                            │  │
│  │                                                                  │  │
│  │  /pipeline          - Main HL7 generation & submission           │  │
│  │  /pipeline/preflight - Pre-submission validation                 │  │
│  │  /rejections        - Rejection queue CRUD                       │  │
│  │  /patients          - Patient data management                    │  │
│  │  /batches           - Batch history & status                     │  │
│  │  /ai/analyze        - AI-powered error analysis                  │  │
│  │  /scheduler         - Scheduler config                           │  │
│  │  /ack               - ACK file upload & processing               │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │                     CORE LIBRARIES (/lib)                        │  │
│  │                                                                  │  │
│  │  db.ts              - PostgreSQL connection & queries            │  │
│  │  validation-engine  - DBHDS business rule validation             │  │
│  │  ack-parser         - HL7 ACK/NAK message parsing                │  │
│  │  fix-file-generator - XLSX fix file generation                   │  │
│  │  lookups            - DBHDS code tables                          │  │
│  │  ai/                - Claude integration for error analysis      │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │                     SCHEDULER (/scheduler)                       │  │
│  │                                                                  │  │
│  │  Runs at: 7am, 10am, 1pm, 4pm, 7pm                              │  │
│  │  Special: 11am preflight, 3pm submission                        │  │
│  └─────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────┘
```

### What Talks to What

| Component | Talks To | Protocol | Purpose |
|-----------|----------|----------|---------|
| Next.js App | PostgreSQL (Railway) | pg driver | All data persistence |
| Scheduler | API Routes | HTTP | Trigger pipeline runs |
| Pipeline API | DBHDS | HL7/SFTP or Direct API | Submit ADT messages |
| DBHDS | Pryzma | HL7 ACK files | Return acceptance/rejection |
| AI Analyzer | Claude API | HTTPS | Get fix suggestions |
| Fix File Generator | Local FS | File write | Generate XLSX for staff |

### Submission Modes

The system supports multiple submission modes configurable via environment variables:

1. **Demo Mode** (`ENVIRONMENT_MODE=demo`) - No actual submission, simulates responses
2. **Mirth Mode** (`DBHDS_SUBMISSION_MODE=mirth`) - Writes HL7 files for Mirth Connect pickup
3. **Direct API Mode** (`DBHDS_SUBMISSION_MODE=direct`) - Direct HTTPS to DBHDS API
4. **SFTP Mode** (`DBHDS_SUBMISSION_MODE=sftp`) - SFTP file drop to DBHDS

---

## 3. File Map

### Root Configuration Files

| File | Purpose |
|------|---------|
| `package.json` | Dependencies: Next.js 15, React 19, pg, exceljs, node-schedule |
| `tsconfig.json` | TypeScript config with path aliases (@/) |
| `railway.json` | Railway deployment config |
| `nixpacks.toml` | Nixpacks build config |
| `tailwind.config.ts` | Tailwind CSS with custom colors |

### App Directory (`/app`)

| Path | Purpose |
|------|---------|
| `app/layout.tsx` | Root layout with navigation |
| `app/page.tsx` | Dashboard home page |
| `app/patients/page.tsx` | Patient listing |
| `app/patients/[id]/page.tsx` | Patient detail with visits |
| `app/rejections/page.tsx` | Rejection queue management |
| `app/rejections/[id]/page.tsx` | Single rejection detail with AI analysis |
| `app/batches/page.tsx` | Batch history |
| `app/batches/[id]/page.tsx` | Batch detail with messages |
| `app/specs/page.tsx` | Spec manager - track agency spec changes |
| `app/pipeline/page.tsx` | Pipeline control panel |
| `app/logs/page.tsx` | Pipeline execution logs |
| `app/training/page.tsx` | Staff training on DBHDS codes |

### API Routes (`/app/api`)

| Route | Methods | Purpose |
|-------|---------|---------|
| `/api/pipeline` | GET, POST | Execute pipeline, get status |
| `/api/pipeline/preflight` | POST | Run 11am preflight validation |
| `/api/pipeline/notify` | POST | Send preflight notifications |
| `/api/patients` | GET, POST | List/create patients |
| `/api/patients/[id]` | GET, PUT, DELETE | Patient CRUD |
| `/api/patients/[id]/visits` | GET, POST | Patient visits |
| `/api/visits/[id]` | GET, PUT, DELETE | Visit CRUD |
| `/api/rejections` | GET | List rejection queue |
| `/api/rejections/[id]` | GET, PUT | Rejection detail/update |
| `/api/rejections/[id]/fix` | POST | Mark rejection as fixed |
| `/api/rejections/[id]/dismiss` | POST | Dismiss rejection |
| `/api/rejections/stats` | GET | Rejection statistics |
| `/api/batches` | GET | List batches |
| `/api/batches/[id]` | GET | Batch detail |
| `/api/batches/[id]/messages` | GET | Messages in batch |
| `/api/ack/upload` | POST | Upload ACK file from DBHDS |
| `/api/ack/process` | POST | Process pending ACKs |
| `/api/ai/analyze` | POST | AI error analysis |
| `/api/ai/batch-analyze` | POST | Batch AI analysis |
| `/api/scheduler` | GET, PUT | Scheduler config |
| `/api/scheduler/run` | POST | Manual pipeline trigger |
| `/api/stats` | GET | Dashboard statistics |
| `/api/logs` | GET | Pipeline logs |
| `/api/specs/agencies` | GET | List state agencies |
| `/api/lookups/[type]` | GET | Get lookup table by type |

### Library Files (`/lib`)

| File | Purpose |
|------|---------|
| `db.ts` | PostgreSQL connection pool, query helpers, all entity queries |
| `types.ts` | TypeScript interfaces for all entities |
| `lookups.ts` | DBHDS code tables (gender, race, drug types, etc.) |
| `validation-engine.ts` | 100+ DBHDS business rule validators |
| `ack-parser.ts` | Parse HL7 ACK/NAK messages from DBHDS |
| `fix-file-generator.ts` | Generate XLSX fix files with dropdowns |
| `dbhds-client.ts` | DBHDS submission (direct API, SFTP, Mirth) |

### AI Integration (`/lib/ai`)

| File | Purpose |
|------|---------|
| `claude-client.ts` | Claude API wrapper with retry logic |
| `error-analyzer.ts` | Analyze errors, generate fix instructions |
| `prompts.ts` | System and user prompts for AI |
| `index.ts` | Exports |

### Scheduler (`/scheduler`)

| File | Purpose |
|------|---------|
| `scheduler.ts` | Node.js scheduler using node-schedule |

Runs at configured times (default: 7am, 10am, 1pm, 4pm, 7pm) plus special 11am preflight and 3pm submission batches.

### Database (`/database`)

| File | Purpose |
|------|---------|
| `schema-postgres.sql` | Main PostgreSQL schema |
| `migrations/001_preflight_tables.sql` | Preflight batch tracking |
| `migrations/002_ai_rule_detection_and_ack.sql` | AI analysis tables, ACK tracking |

### Scripts (`/scripts`)

| File | Purpose |
|------|---------|
| `load-sample-patients.ts` | Load test patient data |
| `seed-agencies.ts` | Seed state agency records |
| `seed-rejections.ts` | Seed test rejections |
| `seed-test-changes.ts` | Seed change log for testing |

### Components (`/components`)

| File | Purpose |
|------|---------|
| `NavBar.tsx` | Navigation bar with active state |
| `Providers.tsx` | React Query provider wrapper |
| `RejectionBadge.tsx` | Status badge component |
| `training/ProgressTracker.tsx` | Training progress UI |

### Prompts (`/prompts`)

Contains AI prompt templates for error analysis, spec change detection, and training generation.

---

## 4. Key Domain Concepts

### DBHDS (Department of Behavioral Health and Developmental Services)
Virginia's state agency that collects behavioral health data from Community Services Boards (CSBs). Requires submission of HL7 v2.8 ADT messages for all patient admissions, updates, and discharges.

### HL7 ADT Messages
Health Level 7 (HL7) Admit-Discharge-Transfer messages. Types used:
- **A01** - Admission (new patient episode)
- **A03** - Discharge (episode end)
- **A08** - Update (demographic or visit changes)

### Message Segments
Each HL7 message contains segments:
- **MSH** - Message Header (sender, receiver, timestamp, control ID)
- **EVN** - Event (event type, timestamp, facility)
- **PID** - Patient Identification (demographics, SSN, address)
- **PV1** - Patient Visit (class, admission/discharge dates, status)
- **ZAA** - Custom segment for behavioral health data (drug use, employment, education)
- **DG1** - Diagnosis (ICD-10 codes)
- **IN1** - Insurance

### NAK Rejections
When DBHDS rejects a message, they return a NAK (Negative Acknowledgment) with error details:
- **AA** - Application Accept (success)
- **AE** - Application Error (data error, can retry)
- **AR** - Application Reject (fatal error)
- **CA** - Commit Accept
- **CE** - Commit Error
- **CR** - Commit Reject

The ERR segment contains:
- Error location (segment^sequence^field^repetition^component)
- HL7 error code (101=required missing, 103=invalid value, 207=app error)
- Severity (F=Fatal, W=Warning, I=Info)
- Error message with DBHDS rule code

### Pre-flight Validation
Runs at 11am daily to validate all pending records BEFORE submission:
1. Queries all records with pending changes
2. Validates each against ALL DBHDS business rules
3. Categorizes errors as FATAL (blocks submission) or WARNING
4. Generates fix file (XLSX) for clinicians
5. Sends notifications (email, SFTP, API)

### Fix Files
Excel files generated during preflight containing:
- Patient ID, name, visit number
- Error field and segment
- Current invalid value
- Dropdown of valid DBHDS codes
- "Corrected Value" column for staff to fill
- Instructions worksheet

**IMPORTANT:** Staff must fix data **in NextGen EHR** (not in the fix file). The fix file is a reference only. The next ETL run picks up corrections automatically.

### Submission Workflow
```
7am, 10am, 1pm, 4pm, 7pm  →  ETL scan for changes, submit clean records
              11am         →  Pre-flight validation, generate fix file
               3pm         →  Submit records that passed preflight or were fixed
```

### DBHDS Code Tables
All fields use specific DBHDS codes, not plain text:
- Gender: 01A=Male, 02A=Female, 97A=Unknown, 98A=Not Collected
- Race: 01A-13A plus 97A/98A
- Drug Types: 01A-20A, 96A
- Employment: 01A-06A, 96A-98A
- And 30+ more code tables

See `/lib/lookups.ts` for complete code tables with descriptions.

### Business Rules
DBHDS enforces 100+ validation rules including:
- Required fields per message type (A01 vs A03)
- Code value validation (must be in code table)
- Date logic (discharge date >= admission date)
- Conditional requirements (discharge status required for A03)
- Format validation (SSN must be 9 digits)
- Cross-field validation (drug method required if drug type provided)

Rule IDs follow pattern: `SEGMENT FIELDNUM` (e.g., "PID 0801" for gender validation).

### Error Categories in Rejection Queue
- `invalid_code` - Value not in DBHDS code table
- `missing_field` - Required field is empty
- `format_error` - Wrong format (date, SSN, etc.)
- `date_error` - Date validation failed
- `duplicate` - Record already submitted
- `dbhds_rejection` - Rejected by DBHDS after submission
- `fatal` - Uncategorized fatal error

---

## 5. Database Schema

### Core Tables

#### `patients`
```sql
id              SERIAL PRIMARY KEY
consumer_id     VARCHAR(50) UNIQUE NOT NULL  -- DBHDS patient ID
first_name      VARCHAR(100) NOT NULL
last_name       VARCHAR(100) NOT NULL
middle_name     VARCHAR(100)
date_of_birth   DATE
gender_code     VARCHAR(10)   -- DBHDS code (01A, 02A, etc.)
race_code       VARCHAR(10)
hispanic_origin_code VARCHAR(10)
military_status VARCHAR(10)
ssn             VARCHAR(11)
street_address  VARCHAR(200)
city            VARCHAR(100)
state           VARCHAR(2)
zip_code        VARCHAR(10)
county_fips     VARCHAR(5)
phone           VARCHAR(20)
email           VARCHAR(200)
created_at      TIMESTAMP DEFAULT NOW()
updated_at      TIMESTAMP DEFAULT NOW()
```

#### `patient_visits`
```sql
id                  SERIAL PRIMARY KEY
patient_id          INTEGER REFERENCES patients(id)
visit_number        VARCHAR(50) NOT NULL
patient_class       VARCHAR(10) DEFAULT 'O'  -- E, O, I, P, N
referral_source_code VARCHAR(10)
admission_date      DATE NOT NULL
discharge_date      DATE
discharge_status    VARCHAR(10)
message_type        VARCHAR(10) DEFAULT 'A01'  -- A01, A03, A08
last_submitted_type VARCHAR(10)
last_submitted_at   TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

#### `zaa_segments`
Custom behavioral health data per visit. Contains 52 fields including:
- ZAA.1-5: Residence, school, education, employment, prior episodes
- ZAA.6-17: Primary/secondary/tertiary drug use (type, method, frequency, age first use)
- ZAA.18-28: Arrests, social connectedness, SMI/SED status, transaction types, pregnancy, gender identity
- ZAA.29-52: Assessment fields (Columbia, BMI, PHQ-9, etc.) with date/value pairs

#### `diagnoses`
```sql
id                  SERIAL PRIMARY KEY
patient_id          INTEGER REFERENCES patients(id)
visit_id            INTEGER REFERENCES patient_visits(id)
set_id              INTEGER NOT NULL
diagnosis_code      VARCHAR(20) NOT NULL  -- ICD-10
diagnosis_description TEXT
diagnosis_start_date DATE
diagnosis_end_date  DATE
diagnosis_type      VARCHAR(10)  -- A=Admitting, W=Working, F=Final
```

#### `insurances`
```sql
id              SERIAL PRIMARY KEY
patient_id      INTEGER REFERENCES patients(id)
set_id          INTEGER NOT NULL
plan_id         VARCHAR(50)
company_id      VARCHAR(50)
insurance_type  VARCHAR(10)
medicaid_number VARCHAR(50)
```

### Batch & Message Tracking

#### `batches`
```sql
id              SERIAL PRIMARY KEY
batch_id        VARCHAR(100) UNIQUE NOT NULL  -- e.g., "BATCH-20260205-123456"
status          VARCHAR(20) DEFAULT 'pending'  -- pending, completed, failed
total_records   INTEGER DEFAULT 0
valid_records   INTEGER DEFAULT 0
rejected_records INTEGER DEFAULT 0
hl7_file_path   TEXT  -- Path if using Mirth mode
started_at      TIMESTAMP
completed_at    TIMESTAMP
created_at      TIMESTAMP DEFAULT NOW()
```

#### `hl7_messages`
```sql
id                    SERIAL PRIMARY KEY
batch_id              INTEGER REFERENCES batches(id)
patient_id            INTEGER REFERENCES patients(id)
visit_id              INTEGER REFERENCES patient_visits(id)
message_control_id    VARCHAR(100) UNIQUE NOT NULL
message_type          VARCHAR(10)  -- A01, A03, A08
hl7_content           TEXT NOT NULL
status                VARCHAR(20) DEFAULT 'pending'  -- pending, accepted, rejected
validation_status     VARCHAR(20)
validation_errors_json TEXT
ack_code              VARCHAR(10)
ack_received_at       TIMESTAMP
created_at            TIMESTAMP DEFAULT NOW()
updated_at            TIMESTAMP DEFAULT NOW()
```

#### `hl7_ack_responses`
```sql
id              SERIAL PRIMARY KEY
message_id      INTEGER REFERENCES hl7_messages(id)
ack_code        VARCHAR(10)  -- AA, AE, AR, CA, CE, CR
ack_type        VARCHAR(20)  -- accept, error, reject
error_code      VARCHAR(20)
error_segment   VARCHAR(10)
error_field     VARCHAR(20)
error_message   TEXT
raw_ack         TEXT
processed       BOOLEAN DEFAULT FALSE
processed_at    TIMESTAMP
received_at     TIMESTAMP DEFAULT NOW()
```

### Rejection Management

#### `rejection_queue`
```sql
id              SERIAL PRIMARY KEY
message_id      INTEGER REFERENCES hl7_messages(id)
batch_id        INTEGER REFERENCES batches(id)
patient_id      INTEGER REFERENCES patients(id)
visit_id        INTEGER REFERENCES patient_visits(id)
error_source    VARCHAR(20)  -- 'prevalidation' or 'dbhds_ack'
error_category  VARCHAR(50)  -- 'invalid_code', 'missing_field', etc.
error_code      VARCHAR(50)  -- Rule ID like "PID 0801"
error_field     VARCHAR(100)
error_segment   VARCHAR(10)
error_description TEXT
current_value   TEXT
valid_values_json TEXT       -- JSON array of valid codes
suggested_fix   TEXT
fix_type        VARCHAR(50)  -- 'select_valid_code', 'enter_value', etc.
status          VARCHAR(20) DEFAULT 'pending'  -- pending, in_progress, fixed, dismissed
priority        INTEGER DEFAULT 1  -- 1=low, 2=high
assigned_to     VARCHAR(100)
fixed_value     TEXT
fixed_by        VARCHAR(100)
fixed_at        TIMESTAMP
dismissed_reason TEXT
dismissed_by    VARCHAR(100)
dismissed_at    TIMESTAMP
notes           TEXT
retry_count     INTEGER DEFAULT 0
retry_message_id INTEGER
created_at      TIMESTAMP DEFAULT NOW()
updated_at      TIMESTAMP DEFAULT NOW()
```

### Pre-flight Tables

#### `preflight_batches`
```sql
id              SERIAL PRIMARY KEY
preflight_id    VARCHAR(100) UNIQUE NOT NULL  -- e.g., "PF-20260205-110000"
total_records   INTEGER
valid_records   INTEGER
error_records   INTEGER
fix_file_path   TEXT
scheduled_submission TIMESTAMP
linked_batch_id INTEGER REFERENCES batches(id)
completed_at    TIMESTAMP
created_at      TIMESTAMP DEFAULT NOW()
```

#### `preflight_error_status`
```sql
id                  SERIAL PRIMARY KEY
preflight_batch_id  INTEGER REFERENCES preflight_batches(id)
patient_id          INTEGER REFERENCES patients(id)
visit_id            INTEGER REFERENCES patient_visits(id)
error_code          VARCHAR(50)
status              VARCHAR(20) DEFAULT 'pending'  -- pending, fixed, dismissed
priority            INTEGER  -- 1=fatal, 2=warning
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

### Supporting Tables

#### `change_log`
Tracks data changes needing submission (ETL trigger mechanism)
```sql
id              SERIAL PRIMARY KEY
table_name      VARCHAR(50)
record_id       INTEGER
patient_id      INTEGER
operation       VARCHAR(20)  -- INSERT, UPDATE, DELETE, ETL_SCAN
message_type    VARCHAR(10)  -- A01, A03, A08
source_modified_at TIMESTAMP
processed       BOOLEAN DEFAULT FALSE
created_at      TIMESTAMP DEFAULT NOW()
```

#### `etl_sync_status`
Tracks ETL scan history
```sql
id                    SERIAL PRIMARY KEY
last_sync_timestamp   TIMESTAMP
records_detected      INTEGER
a01_count             INTEGER
a03_count             INTEGER
a08_count             INTEGER
sync_duration_ms      INTEGER
created_at            TIMESTAMP DEFAULT NOW()
```

#### `validation_errors`
All validation errors per batch (detailed history)

#### `pipeline_logs`
Detailed execution logs with phases, durations, error stacks

#### `ai_audit_log`
AI analysis requests and responses for auditing

#### `scheduler_config`
Scheduler enable/disable and timing configuration

#### `batch_schedule`
Individual batch run schedules (7am, 10am, etc.)

#### `lookups`
Dynamic lookup tables (codes loaded from lib/lookups.ts)

#### `state_agencies`
State agency configuration (DBHDS for Virginia)

#### `spec_documents` / `spec_changes`
Track agency spec documents and detected changes

---

## 6. API Routes Reference

### Pipeline APIs

#### `POST /api/pipeline`
Execute the main submission pipeline.

**Request:**
```json
{
  "visitIds": [1, 2, 3]  // Optional - specific visits to process
}
```

**Response:**
```json
{
  "success": true,
  "batchId": "BATCH-20260205-123456",
  "totalRecords": 50,
  "validRecords": 45,
  "rejectedRecords": 5,
  "submissionMode": "direct",
  "submissionDetails": {
    "method": "direct",
    "accepted": 44,
    "rejected": 1
  },
  "errors": [...]
}
```

#### `POST /api/pipeline/preflight`
Run pre-flight validation (11am batch).

**Request:**
```json
{
  "generateFile": true,
  "sendNotifications": true
}
```

**Response:**
```json
{
  "success": true,
  "preflightId": "PF-20260205-110000",
  "totalRecords": 100,
  "validRecords": 85,
  "errorRecords": 15,
  "fixFile": {
    "fileName": "DBHDS_FixFile_PF-20260205_20260205.xlsx",
    "filePath": "/output/..."
  },
  "scheduledSubmission": "2026-02-05T15:00:00"
}
```

#### `GET /api/pipeline`
Get pipeline status.

**Response:**
```json
{
  "pendingRecords": 25,
  "lastBatch": {...},
  "submissionMode": "direct",
  "environmentMode": "production",
  "isDemoMode": false
}
```

### Rejection APIs

#### `GET /api/rejections`
List all rejections.

**Query params:** `status`, `category`, `patientId`, `batchId`

**Response:**
```json
{
  "rejections": [...],
  "stats": {
    "total": 100,
    "pending": 25,
    "fixed": 60,
    "dismissed": 15
  }
}
```

#### `POST /api/rejections/[id]/fix`
Mark rejection as fixed.

**Request:**
```json
{
  "fixedValue": "01A",
  "fixedBy": "user@example.com"
}
```

### AI APIs

#### `POST /api/ai/analyze`
Get AI analysis for a single error.

**Request:**
```json
{
  "errorId": 123
}
```

**Response:**
```json
{
  "analysis": {
    "rootCause": "Gender code does not match DBHDS format",
    "dbhdsRuleReference": "PID 0801",
    "validValues": ["01A - Male", "02A - Female", ...],
    "severity": "high",
    "nextgenInstructions": {
      "screen": "Patient Demographics",
      "field": "Gender",
      "steps": [...]
    },
    "estimatedFixMinutes": 2,
    "preventionTip": "Use DBHDS code dropdown"
  }
}
```

### ACK APIs

#### `POST /api/ack/upload`
Upload ACK file from DBHDS (multipart/form-data with `file`)

#### `POST /api/ack/process`
Process all pending ACK responses into rejection queue

### Stats API

#### `GET /api/stats`
Dashboard statistics.

**Response:**
```json
{
  "totalPatients": 1500,
  "totalAdmissions": 2300,
  "totalDischarges": 1800,
  "pendingRecords": 45,
  "recentErrors": 12,
  "recentBatches": [...]
}
```

---

## 7. Environment Variables

```bash
# Database
DATABASE_URL=postgresql://user:pass@host:5432/db

# DBHDS Submission
DBHDS_SUBMISSION_MODE=direct|mirth|sftp
DBHDS_API_URL=https://api.dbhds.virginia.gov/v1
DBHDS_API_KEY=xxx
DBHDS_SFTP_HOST=sftp.dbhds.virginia.gov
DBHDS_SFTP_USER=fairfax_csb
DBHDS_SFTP_KEY_PATH=/path/to/key

# Environment Mode
ENVIRONMENT_MODE=production|staging|demo

# AI
ANTHROPIC_API_KEY=sk-ant-xxx

# App
NEXT_PUBLIC_APP_URL=https://pryzma-fairfax.railway.app
API_URL=http://localhost:3000  # For scheduler
```

---

## 8. Running the Application

### Development
```bash
npm install
npm run dev
```

### Production (Railway)
Deployed via `railway.json`. Scheduler runs as separate process.

### Database Setup
Schema auto-initializes on first API call via `lib/db.ts`.

### Seeding Test Data
```bash
npx tsx scripts/load-sample-patients.ts
npx tsx scripts/seed-agencies.ts
npx tsx scripts/seed-rejections.ts
```

### Common Operations

**Manual Pipeline Run:**
```bash
curl -X POST http://localhost:3000/api/scheduler/run
```

**Upload ACK File:**
```bash
curl -X POST -F "file=@ack.hl7" http://localhost:3000/api/ack/upload
```

**Check Rejection Stats:**
```bash
curl http://localhost:3000/api/rejections/stats
```

**Build Check:**
```bash
npm run build
```

---

## 9. Rules for Sub-Agents and Context Management

### Sub-Agent Guidelines

When working on this codebase:

1. **Database queries** - All queries go through `/lib/db.ts`. Never write raw SQL in routes. Use the provided query objects (`patientQueries`, `batchQueries`, `rejectionQueueQueries`, etc.).

2. **Validation changes** - All DBHDS business rules are in `/lib/validation-engine.ts`. When adding/modifying rules, include the DBHDS rule reference (e.g., "PID 0801").

3. **Code tables** - All DBHDS codes are in `/lib/lookups.ts`. Never hardcode DBHDS codes elsewhere. Always reference the lookup.

4. **API routes** - Follow Next.js 15 app router conventions. Use `NextRequest`/`NextResponse`. Return consistent JSON shapes.

5. **Error handling** - Wrap all async operations in try/catch. Log errors with context. Return appropriate HTTP status codes.

6. **HL7 message format** - Precisely matches DBHDS spec v1.8. Field positions are critical. Do not change without consulting the spec.

### Context Management Rules

**DO NOT load on startup:**
- `docs/DBHDS_BUSINESS_RULES_V1.7.txt` (huge - 70+ rules)
- `docs/DBHDS_INTERFACE_DESIGN_V1.8.txt` (large - full spec)
- `lib/validation-engine.ts` (1200+ lines)
- `lib/lookups.ts` (600+ lines)
- Multiple files "to understand the project"

**DO this instead:**
- Read ONE file when you're about to edit it
- Trust that previous work is done (check git)
- Run `npm run build` to check for errors
- Reference docs ONLY when debugging a specific rule

### After Compaction / Cold Start

1. **Read this CLAUDE.md** - Contains full project context
2. `git status` — what's uncommitted?
3. `git log --oneline -5` — what was just done?
4. Ask user: "What should I work on?"
5. Load ONLY what's needed for that task

### Key Files to Read First (If Needed)

| File | When to Read | Lines |
|------|--------------|-------|
| `/lib/db.ts` | Understanding data model | ~900 |
| `/lib/validation-engine.ts` | Adding/fixing rules | ~1200 |
| `/app/api/pipeline/route.ts` | Understanding submission workflow | ~800 |
| `/lib/ack-parser.ts` | Working on ACK processing | ~460 |
| `/lib/fix-file-generator.ts` | Working on fix files | ~420 |

### Domain Terminology Quick Reference

- **Consumer ID** = DBHDS patient identifier (not internal ID)
- **Visit** = Patient episode (admission to discharge)
- **Batch** = Group of HL7 messages submitted together
- **Preflight** = Pre-submission validation (11am)
- **Fix file** = XLSX for staff to track corrections needed
- **NAK** = Negative acknowledgment from DBHDS
- **ZAA** = Custom HL7 segment for behavioral health data

### What NOT to Change Without Consultation

1. **HL7 message format** - Precisely matches DBHDS spec v1.8
2. **DBHDS code values** - Must match state code tables exactly
3. **Database schema** - Changes require migrations
4. **Scheduler timing** - Matches Fairfax CSB's operational workflow

### Testing Approach

1. Use `scripts/seed-*` to create test data
2. Run preflight to generate rejections
3. Test AI analysis endpoints
4. Verify fix file generation
5. Check ACK parsing with sample ACK files
6. Always run `npm run build` before committing
