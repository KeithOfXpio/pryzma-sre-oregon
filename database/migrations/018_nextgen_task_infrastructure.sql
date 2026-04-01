-- Migration 018: NextGen Task Infrastructure
--
-- Adds database support for pushing validation errors back to NextGen as
-- clinician tasks via the NextGen Enterprise API (POST /users/{userId}/tasks).
--
-- This migration:
--   1. Adds NextGen internal identifiers to patients and patient_visits
--   2. Creates a nextgen_users lookup table (synced via GET /users OData API)
--   3. Creates a nextgen_tasks table for tracking outbound tasks
--   4. Creates a nextgen_task_config table for per-customer settings
--
-- ═══════════════════════════════════════════════════════════════════════════
-- NextGen Database Reference
-- ═══════════════════════════════════════════════════════════════════════════
--
-- NextGen Table: person
--   person_id        UNIQUEIDENTIFIER  — Global patient identifier (UUID)
--   created_by       INT               — FK to user_mstr.user_id
--   modify_by        INT               — FK to user_mstr.user_id (note: "modify_by" not "modified_by")
--   create_timestamp DATETIME          — Record creation time
--   modify_timestamp DATETIME          — Last modification time
--
-- NextGen Table: patient_encounters
--   enc_id           UNIQUEIDENTIFIER  — Global encounter identifier (UUID)
--   created_by       INT               — FK to user_mstr.user_id
--   modify_by        INT               — FK to user_mstr.user_id
--   create_timestamp DATETIME          — Record creation time
--   modify_timestamp DATETIME          — Last modification time
--
-- NextGen Table: user_mstr
--   user_id          INT               — Staff user identifier (PK)
--   first_name       VARCHAR           — Staff first name
--   last_name        VARCHAR           — Staff last name
--   mi               VARCHAR           — Middle initial
--   deact_user_ind   CHAR(1)           — 'Y' = deactivated/inactive, 'N' = active
--
-- NextGen Enterprise API: POST /users/{userId}/tasks
--   Creates a task assigned to a NextGen user. Requires PersonId (UUID)
--   and optionally EncounterId (UUID) to link the task to a patient/visit.
--
-- NextGen Enterprise API: GET /users
--   Returns user list via OData query. Used for periodic sync of
--   nextgen_users lookup table.
--
-- ═══════════════════════════════════════════════════════════════════════════


-- ─────────────────────────────────────────────────────────────────────────
-- 1. Add NextGen identifiers to patients
--    Source: NextGen person table
-- ─────────────────────────────────────────────────────────────────────────

ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS ng_person_id    UUID,         -- person.person_id (NextGen global patient GUID)
  ADD COLUMN IF NOT EXISTS ng_created_by   INT,          -- person.created_by → user_mstr.user_id
  ADD COLUMN IF NOT EXISTS ng_modified_by  INT;          -- person.modify_by  → user_mstr.user_id

COMMENT ON COLUMN patients.ng_person_id   IS 'NextGen person.person_id — global patient UUID, used for Task API PersonId';
COMMENT ON COLUMN patients.ng_created_by  IS 'NextGen person.created_by — FK to user_mstr.user_id, staff who created the patient record';
COMMENT ON COLUMN patients.ng_modified_by IS 'NextGen person.modify_by — FK to user_mstr.user_id, staff who last modified the patient record';

CREATE INDEX IF NOT EXISTS idx_patients_ng_person_id ON patients(ng_person_id);


-- ─────────────────────────────────────────────────────────────────────────
-- 2. Add NextGen identifiers to patient_visits
--    Source: NextGen patient_encounters table
-- ─────────────────────────────────────────────────────────────────────────

ALTER TABLE patient_visits
  ADD COLUMN IF NOT EXISTS ng_encounter_id  UUID,        -- patient_encounters.enc_id (NextGen global encounter GUID)
  ADD COLUMN IF NOT EXISTS ng_created_by    INT,         -- patient_encounters.created_by → user_mstr.user_id
  ADD COLUMN IF NOT EXISTS ng_modified_by   INT;         -- patient_encounters.modify_by  → user_mstr.user_id

COMMENT ON COLUMN patient_visits.ng_encounter_id IS 'NextGen patient_encounters.enc_id — global encounter UUID, used for Task API EncounterId';
COMMENT ON COLUMN patient_visits.ng_created_by   IS 'NextGen patient_encounters.created_by — FK to user_mstr.user_id, staff who created the visit';
COMMENT ON COLUMN patient_visits.ng_modified_by  IS 'NextGen patient_encounters.modify_by — FK to user_mstr.user_id, staff who last modified the visit';

CREATE INDEX IF NOT EXISTS idx_patient_visits_ng_encounter_id ON patient_visits(ng_encounter_id);


-- ─────────────────────────────────────────────────────────────────────────
-- 3. NextGen Users — cached lookup from user_mstr
--    Synced periodically via GET /users (OData)
--    Source: NextGen user_mstr table
-- ─────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS nextgen_users (
  id              SERIAL PRIMARY KEY,
  customer_id     INT NOT NULL REFERENCES customers(id),
  ng_user_id      INT NOT NULL,                          -- user_mstr.user_id
  first_name      TEXT,                                  -- user_mstr.first_name
  last_name       TEXT,                                  -- user_mstr.last_name
  mi              TEXT,                                  -- user_mstr.mi (middle initial)
  active          BOOLEAN NOT NULL DEFAULT true,         -- derived: user_mstr.deact_user_ind = 'N' → true, 'Y' → false
  last_synced_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_nextgen_users_customer_user UNIQUE (customer_id, ng_user_id)
);

COMMENT ON TABLE  nextgen_users              IS 'Cached NextGen user_mstr records — synced via GET /users OData API';
COMMENT ON COLUMN nextgen_users.ng_user_id   IS 'NextGen user_mstr.user_id — staff identifier, matches person.created_by / person.modify_by';
COMMENT ON COLUMN nextgen_users.first_name   IS 'NextGen user_mstr.first_name';
COMMENT ON COLUMN nextgen_users.last_name    IS 'NextGen user_mstr.last_name';
COMMENT ON COLUMN nextgen_users.mi           IS 'NextGen user_mstr.mi — middle initial';
COMMENT ON COLUMN nextgen_users.active       IS 'Derived from user_mstr.deact_user_ind: N=active (true), Y=deactivated (false)';

CREATE INDEX IF NOT EXISTS idx_nextgen_users_customer ON nextgen_users(customer_id);
CREATE INDEX IF NOT EXISTS idx_nextgen_users_active   ON nextgen_users(customer_id, active);


-- ─────────────────────────────────────────────────────────────────────────
-- 4. NextGen Tasks — outbound task tracking
--    One task per patient per preflight run. Consolidates all validation
--    errors for that patient into a single task description.
--
--    Deduplication: no automated resend if errors persist across preflight
--    runs. Manual resend allowed (user choice, e.g. supervisor follow-up)
--    with optional custom message via UI modal.
--
--    Target API: POST /users/{ng_user_id}/tasks
-- ─────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS nextgen_tasks (
  id                 SERIAL PRIMARY KEY,
  customer_id        INT NOT NULL REFERENCES customers(id),
  patient_id         INT NOT NULL REFERENCES patients(id),
  visit_id           INT REFERENCES patient_visits(id),       -- nullable: task may span multiple visits
  preflight_batch_id INT REFERENCES preflight_batches(id),    -- which preflight run triggered this

  -- NextGen identifiers (snapshot at send time)
  ng_person_id       UUID,                                    -- copied from patients.ng_person_id
  ng_encounter_id    UUID,                                    -- copied from patient_visits.ng_encounter_id
  ng_user_id         INT NOT NULL,                            -- target user (from ng_modified_by or manual selection)

  -- Task content
  task_subject       TEXT NOT NULL,                           -- e.g. "State Reporting: 3 errors for Allen, Amanda (VOL-1280)"
  task_description   TEXT NOT NULL,                           -- consolidated error list
  task_priority      TEXT NOT NULL DEFAULT 'Normal',          -- High / Normal / Low
  custom_message     TEXT,                                    -- user-provided message for manual resends

  -- Error snapshot (what was included in this task)
  error_summary      JSONB NOT NULL DEFAULT '[]',             -- array of {field, rule, message, severity}

  -- NextGen API response
  ng_task_id         TEXT,                                    -- task ID returned by NextGen API (if available)
  ng_response        JSONB,                                   -- raw API response

  -- Status tracking
  task_status        TEXT NOT NULL DEFAULT 'queued',           -- queued → sent → acknowledged → failed → cancelled
  attempt_count      INT NOT NULL DEFAULT 0,
  last_error         TEXT,                                    -- error message from last failed attempt
  sent_at            TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by         TEXT                                     -- SRE user who initiated the task send
);

COMMENT ON TABLE  nextgen_tasks                IS 'Outbound tasks sent to NextGen via POST /users/{userId}/tasks';
COMMENT ON COLUMN nextgen_tasks.ng_task_id     IS 'Task ID returned by NextGen Task API — used for GET/PUT/DELETE operations';
COMMENT ON COLUMN nextgen_tasks.error_summary  IS 'JSON snapshot of validation errors included in this task at send time';
COMMENT ON COLUMN nextgen_tasks.custom_message IS 'Optional user-provided message for manual resends (e.g. supervisor follow-up)';
COMMENT ON COLUMN nextgen_tasks.task_status    IS 'Lifecycle: queued (pending send) → sent (API returned success) → acknowledged (confirmed by NextGen) → failed (API error) → cancelled';

CREATE INDEX IF NOT EXISTS idx_nextgen_tasks_customer     ON nextgen_tasks(customer_id);
CREATE INDEX IF NOT EXISTS idx_nextgen_tasks_patient      ON nextgen_tasks(patient_id);
CREATE INDEX IF NOT EXISTS idx_nextgen_tasks_status       ON nextgen_tasks(task_status);
CREATE INDEX IF NOT EXISTS idx_nextgen_tasks_ng_user      ON nextgen_tasks(ng_user_id);
CREATE INDEX IF NOT EXISTS idx_nextgen_tasks_preflight    ON nextgen_tasks(preflight_batch_id);


-- ─────────────────────────────────────────────────────────────────────────
-- 5. NextGen Task Config — per-customer feature settings
--    Controls whether task push-back is enabled and default values
--    for task creation.
-- ─────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS nextgen_task_config (
  id                      SERIAL PRIMARY KEY,
  customer_id             INT NOT NULL REFERENCES customers(id),
  enabled                 BOOLEAN NOT NULL DEFAULT false,     -- feature toggle per customer
  default_priority        TEXT NOT NULL DEFAULT 'Normal',     -- High / Normal / Low
  due_date_offset_hours   INT NOT NULL DEFAULT 48,            -- hours from send time for task due date
  task_type               TEXT DEFAULT 'Data Correction',     -- NextGen Task.Type value
  item_type               TEXT DEFAULT 'State Reporting',     -- NextGen Task.ItemType value
  default_group_ids       JSONB DEFAULT '[]',                 -- NextGen AssignedGroupIds (array of int)
  default_category_ids    JSONB DEFAULT '[]',                 -- NextGen AssignedCategoryIds (array of UUID strings)
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_nextgen_task_config_customer UNIQUE (customer_id)
);

COMMENT ON TABLE  nextgen_task_config                     IS 'Per-customer configuration for NextGen task push-back feature';
COMMENT ON COLUMN nextgen_task_config.default_group_ids   IS 'Default NextGen AssignedGroupIds — JSON array of integers';
COMMENT ON COLUMN nextgen_task_config.default_category_ids IS 'Default NextGen AssignedCategoryIds — JSON array of UUID strings';
