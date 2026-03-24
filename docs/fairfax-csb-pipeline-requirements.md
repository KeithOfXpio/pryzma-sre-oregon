# Fairfax CSB — Submission Pipeline Requirements for SRE

**Author:** Keith (Xpio Health)
**Date:** March 2026
**For:** Thad Dickson — implementation in Pryzma SRE codebase

> **Note:** Keith is separately designing the pre-flight pending records UI (with optional AI-enabled search) and the transmission metadata process. Those designs will be delivered as follow-up documents.

---

## 1. Context

These requirements originate from Fairfax CSB's operational needs around their DBHDS submission pipeline. Currently, records flow from NextGen → SRE → DBHDS without hold periods, document validation, or per-client-per-day grouping. The three requirements below address gaps identified in coordination with Fairfax CSB and NextGen (Tera Olds).

---

## 2. Requirement 1: Document Validation Gate

### Problem

Admissions (A01) should not be submitted to DBHDS if no accompanying document record exists. An admission without a locked encounter document is an "empty" admission — it indicates the patient was admitted but there's no proof of service. DBHDS considers these invalid.

### Current State

The codebase has no concept of "document records" or "patient_encounter." A visit (`patient_visits`) is the only unit. The pipeline submits any record that passes validation, regardless of whether a document exists.

### Proposed Changes

#### New Table: `patient_encounter_documents`

Tracks document/encounter records received from NextGen. This is the "proof of service" that validates an admission.

```sql
CREATE TABLE IF NOT EXISTS patient_encounter_documents (
    id SERIAL PRIMARY KEY,
    patient_id INTEGER REFERENCES patients(id),
    visit_id INTEGER REFERENCES patient_visits(id),
    encounter_id VARCHAR(100) NOT NULL,         -- NextGen encounter identifier
    template_reference VARCHAR(255),            -- NextGen template name/ID
    document_status VARCHAR(20) NOT NULL        -- 'pending', 'locked', 'voided'
        DEFAULT 'pending',
    locked_at TIMESTAMP,                        -- When the document was locked
    received_at TIMESTAMP DEFAULT NOW(),        -- When the SRE received it
    nextgen_created_at TIMESTAMP,               -- NextGen's creation timestamp
    metadata_json JSONB,                        -- Additional encounter metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_ped_visit_id ON patient_encounter_documents(visit_id);
CREATE INDEX idx_ped_patient_id ON patient_encounter_documents(patient_id);
CREATE INDEX idx_ped_status ON patient_encounter_documents(document_status);
```

#### New Extract Endpoint or Extension

NextGen needs a way to push document/encounter metadata to the SRE. Two options:

1. **Extend existing `/api/v1/extract`** — Add a `documents` array to the existing payload. The extract route already handles patients, visits, and ZAA segments; documents would be a natural addition.

2. **Dedicated `/api/v1/documents` route** — Separate endpoint for document metadata. Cleaner separation of concerns but requires a second API call from the NextGen SP.

**Recommendation:** Option 1 (extend existing extract) if documents always arrive with patient data. Option 2 if documents arrive independently (e.g., a document gets locked hours after the admission was pushed).

#### Pipeline Gate Logic

In `app/api/pipeline/route.ts`, before including an A01 record in a batch, check that at least one locked document exists for that visit:

```sql
-- Records eligible for submission (A01 only gated by document)
SELECT pv.*, shq.*
FROM patient_visits pv
JOIN submission_hold_queue shq ON shq.visit_id = pv.id
WHERE shq.hold_status = 'holding'
  AND shq.hold_until <= NOW()
  AND shq.validation_passed = true
  AND (
    pv.message_type != 'A01'
    OR EXISTS (
      SELECT 1 FROM patient_encounter_documents ped
      WHERE ped.visit_id = pv.id
        AND ped.document_status = 'locked'
    )
  );
```

Records without documents are **not rejected** — they remain in the hold queue with status `awaiting_document`. They are eligible once a locked document arrives.

#### New Validation Rule

```sql
INSERT INTO validation_rules (
    agency_id, rule_code, rule_type, severity,
    field_name, description, error_message_template,
    custom_validator_key, active
) VALUES (
    1, 'GATE-DOC-01', 'custom', 'HOLD',
    'document_status', 'Admission requires at least one locked encounter document',
    'A01 admission for {consumer_id} is held pending a locked encounter document',
    'document_gate', true
);
```

**Note:** This introduces a new severity level `HOLD` — distinct from `FATAL` (blocks submission permanently) and `WARNING` (informational). `HOLD` means the record is valid but not yet eligible for submission.

#### Files to Modify

| File | Change |
|------|--------|
| `lib/db.ts` | Add `documentQueries` object with CRUD operations |
| `lib/types.ts` | Add `PatientEncounterDocument` interface |
| `app/api/v1/extract/route.ts` | Handle `documents` array in payload (or new route) |
| `app/api/pipeline/route.ts` | Add document gate check before batch inclusion |
| `lib/validation-engine-db.ts` | Support `HOLD` severity level |
| New migration | Create `patient_encounter_documents` table |

---

## 3. Requirement 2: Configurable Hold Duration

### Problem

Fairfax CSB holds records for a period before submission to DBHDS, allowing time for corrections. Currently they hold for ~7 days but may reduce to 2 days. The current preflight system has a hardcoded 11am-to-3pm window with no configurable hold duration concept.

### Current State

The `customers.config_json` field currently contains `receivingApp` and `batchReceivingApp` values. There is no hold duration configuration. The pipeline processes all valid records immediately.

### Proposed Changes

#### Extend `customers.config_json`

Add hold configuration fields:

```json
{
  "receivingApp": "CSBDX",
  "batchReceivingApp": "CSBDX",
  "holdEnabled": true,
  "holdDurationDays": 7
}
```

- `holdEnabled` (boolean, default `false`) — Whether this customer uses a hold period
- `holdDurationDays` (integer, default `7`) — Number of days records are held before auto-release

#### New Table: `submission_hold_queue`

Tracks each record's hold status and release timing.

```sql
CREATE TABLE IF NOT EXISTS submission_hold_queue (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER REFERENCES customers(id) NOT NULL,
    patient_id INTEGER REFERENCES patients(id) NOT NULL,
    visit_id INTEGER REFERENCES patient_visits(id) NOT NULL,
    message_type VARCHAR(10) NOT NULL,           -- A01, A03, A05, A08
    record_date DATE NOT NULL,                   -- Service date, used for grouping

    -- Hold management
    hold_status VARCHAR(30) NOT NULL DEFAULT 'holding',
        -- 'holding', 'manually_released', 'auto_released',
        -- 'flagged_for_review', 'awaiting_document', 'submitted'
    hold_until TIMESTAMP NOT NULL,               -- created_at + holdDurationDays
    entered_hold_at TIMESTAMP DEFAULT NOW(),
    released_at TIMESTAMP,
    release_type VARCHAR(20),                    -- 'auto', 'manual', 'flagged'

    -- Validation snapshot
    validation_passed BOOLEAN DEFAULT false,
    validation_errors_json JSONB,

    -- Tracking
    extraction_id VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_shq_customer_id ON submission_hold_queue(customer_id);
CREATE INDEX idx_shq_hold_status ON submission_hold_queue(hold_status);
CREATE INDEX idx_shq_hold_until ON submission_hold_queue(hold_until);
CREATE INDEX idx_shq_patient_date ON submission_hold_queue(patient_id, record_date);
```

#### Pipeline Query Filter

The pipeline route should only include records where the hold has elapsed:

```sql
WHERE shq.hold_status IN ('holding', 'manually_released')
  AND (
    shq.hold_status = 'manually_released'
    OR shq.hold_until <= NOW()
  )
  AND shq.validation_passed = true
```

Records with `hold_status = 'manually_released'` bypass the timer (staff explicitly released them). All others must wait for `hold_until` to pass.

#### Files to Modify

| File | Change |
|------|--------|
| `lib/db.ts` | Add `holdQueueQueries` object |
| `lib/types.ts` | Add `SubmissionHoldQueueEntry` interface |
| `app/api/pipeline/route.ts` | Filter by hold_until and hold_status |
| `app/api/v1/extract/route.ts` | After validation, insert into hold queue with hold_until |
| `app/api/customers/route.ts` | Validate new config_json fields on update |
| New migration | Create `submission_hold_queue` table, extend config_json |

---

## 4. Requirement 3: Per-Client-Per-Day Batching

### Problem

All records for a single client on a single day should be submitted together. Currently, batching is ad-hoc and API-driven — `POST /api/pipeline` processes all visits or a specific `visitIds` list with no per-client-per-day grouping logic.

### Current State

The pipeline route in `app/api/pipeline/route.ts` builds HL7 messages for whatever records are passed to it. Batch IDs follow the format `BATCH-YYYYMMDD-NNNNNN` (per-run), but there's no internal grouping to ensure a client's daily records are contiguous.

### Proposed Changes

#### Group Records Before Building HL7

In the pipeline route, after selecting eligible records from the hold queue, group them by `(patient_id, record_date)` before passing to the HL7 builder:

```typescript
// Group eligible records by patient + service date
const grouped = eligibleRecords.reduce((acc, record) => {
  const key = `${record.patient_id}-${record.record_date}`;
  if (!acc[key]) acc[key] = [];
  acc[key].push(record);
  return acc;
}, {} as Record<string, typeof eligibleRecords>);

// Build HL7 messages per group — all messages for one client/day are contiguous
for (const [groupKey, records] of Object.entries(grouped)) {
  const messages = await submissionBuilder.buildBatch(records, config);
  // ... add to batch
}
```

#### Hold Queue Naturally Supports Grouping

The `submission_hold_queue` table has `patient_id` and `record_date` columns, making it straightforward to present and query records in client-per-day groups. The pre-flight pending UI (Keith's design, coming separately) will use this grouping as its default view.

#### Files to Modify

| File | Change |
|------|--------|
| `app/api/pipeline/route.ts` | Add grouping logic before HL7 build |
| `lib/submission/hl7-builder.ts` | Ensure batch builder handles grouped record sets |

---

## 5. Migration Order

These changes should be implemented in this order:

1. **Migration: `submission_hold_queue` table** — Foundation for hold duration and the pending UI
2. **Migration: `patient_encounter_documents` table** — Foundation for document gate
3. **Migration: `pipeline_locks` table** — Mutual exclusion for extraction/submission/ACK (see transmission metadata architecture document)
4. **Extend `customers.config_json`** — Add `holdEnabled` and `holdDurationDays`
5. **Add `GATE-DOC-01` validation rule** — Document gate rule with `HOLD` severity
6. **Update pipeline route** — Hold queue filtering, document gate, per-client-per-day grouping
7. **Update extract route** — Insert into hold queue after validation
8. **Extend `submission_status` view** — Include hold states for SP consumption

---

## 6. Pending Design Work (Keith)

The following items are being designed separately by Keith and will be delivered as follow-up documents:

- **Pre-flight Pending Records Interface** — Table-like UI showing held/pending HL7 messages with filtering, manual release/extend/flag actions, and optional AI-enabled natural language search
- **Transmission Metadata Architecture** — Decision on where submission status data lives (SRE vs. NextGen), how the SQL SP queries it, and the mutual exclusion mechanism for extraction/submission/ACK processing
- **ACK Rejection Routing to NextGen** — Process for routing DBHDS AE/AR rejections and manual flags from the pending UI back to NextGen so clinicians can act on corrections
