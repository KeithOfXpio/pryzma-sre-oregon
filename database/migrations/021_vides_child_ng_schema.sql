-- Migration 021: Rebuild vides_child_assessments to mirror NextGen source schema
--
-- Migration 019 created vides_child_assessments with WaMS JSON output field names.
-- This migration replaces that with an exact mirror of the NextGen source table
-- (tls_va_vides_child_) so the VidesBuilder can read native columns and produce
-- the WaMS JSON v1.1 file for SFTP submission.
--
-- ═══════════════════════════════════════════════════════════════════════════
-- NextGen Source Reference: tls_va_vides_child_
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Column naming convention differs from adult table:
--   opt_cat{N}_{section}_question{N}_rating  — per-question score
--   opt_cat{N}_{section}_status              — section-level met/not-met
--   opt_es_{section}                         — eligibility status per section
--
-- Sections:
--   cat1 = hs   (Health Supports, 9 questions)
--   cat2 = comm (Communication, 8 questions)
--   cat3 = tls  (Task Learning Skills, 10 questions)
--   cat4 = psc  (Personal/Self-Care, 5 questions)
--   cat5 = ms   (Motor Skills, 4 questions)
--   cat6 = bh   (Behavior, 5 questions)
--   cat7 = cls  (Community Living Skills, 8 questions)
--   cat8 = sds  (Self Direction Skills, 6 questions)
--
-- IMPORTANT: Two typos exist in the NextGen source schema and are preserved
-- here intentionally so column names match what NextGen sends:
--   opt_overall_eligiblity  (missing 'i' — "eligiblity" not "eligibility")
--   txt_total_catgory_met   (missing 'e' — "catgory" not "category")
--
-- enc_id is the primary key in tls_va_vides_child_ (pk=1, nullable=0).
-- Stored as ng_enc_id here alongside Pryzma's own serial PK.
--
-- NextGen Type → PostgreSQL Type:
--   char(N)           → VARCHAR(N)
--   uniqueidentifier  → UUID
--   int               → INTEGER
--   datetime          → TIMESTAMPTZ
--   smallint          → SMALLINT
--   timestamp         → omitted (SQL Server rowversion)
--   varchar(-1)       → TEXT  (varchar(max))
--   varchar(N)        → VARCHAR(N)
-- ═══════════════════════════════════════════════════════════════════════════


-- Drop old table created in migration 019 (used WaMS JSON field names)
DROP TABLE IF EXISTS vides_child_assessments;


CREATE TABLE vides_child_assessments (

  -- ─────────────────────────────────────────────────────────────────────────
  -- Pryzma metadata (not in NextGen source)
  -- ─────────────────────────────────────────────────────────────────────────
  id                                  SERIAL PRIMARY KEY,
  patient_id                          INT NOT NULL REFERENCES patients(id),
  customer_id                         INT NOT NULL REFERENCES customers(id),

  -- ─────────────────────────────────────────────────────────────────────────
  -- NextGen source identifiers (from tls_va_vides_child_)
  -- enc_id is the PK in NextGen; stored as ng_enc_id here
  -- ─────────────────────────────────────────────────────────────────────────
  ng_enterprise_id                    VARCHAR(5),
  ng_practice_id                      VARCHAR(4),
  ng_person_id                        UUID,
  ng_enc_id                           UUID,              -- PK in NextGen source
  ng_created_by                       INTEGER,           -- FK → NextGen user_mstr.user_id
  ng_create_timestamp                 TIMESTAMPTZ,
  ng_modified_by                      INTEGER,           -- FK → NextGen user_mstr.user_id
  ng_modify_timestamp                 TIMESTAMPTZ,
  ng_create_timestamp_tz              SMALLINT,
  ng_modify_timestamp_tz              SMALLINT,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Template completion flag
  -- ─────────────────────────────────────────────────────────────────────────
  chk_template_complete               INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Category 1: Health Supports (9 questions)
  -- ─────────────────────────────────────────────────────────────────────────
  opt_cat1_hs_question1_rating        INTEGER,
  opt_cat1_hs_question2_rating        INTEGER,
  opt_cat1_hs_question3_rating        INTEGER,
  opt_cat1_hs_question4_rating        INTEGER,
  opt_cat1_hs_question5_rating        INTEGER,
  opt_cat1_hs_question6_rating        INTEGER,
  opt_cat1_hs_question7_rating        INTEGER,
  opt_cat1_hs_question8_rating        INTEGER,
  opt_cat1_hs_question9_rating        INTEGER,
  opt_cat1_hs_status                  INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Category 2: Communication (8 questions)
  -- ─────────────────────────────────────────────────────────────────────────
  opt_cat2_comm_question1_rating      INTEGER,
  opt_cat2_comm_question2_rating      INTEGER,
  opt_cat2_comm_question3_rating      INTEGER,
  opt_cat2_comm_question4_rating      INTEGER,
  opt_cat2_comm_question5_rating      INTEGER,
  opt_cat2_comm_question6_rating      INTEGER,
  opt_cat2_comm_question7_rating      INTEGER,
  opt_cat2_comm_question8_rating      INTEGER,
  opt_cat2_comm_status                INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Category 3: Task Learning Skills (10 questions)
  -- Note: NextGen stores as question1..question10 (not sequential in source)
  -- ─────────────────────────────────────────────────────────────────────────
  opt_cat3_tls_question1_rating       INTEGER,
  opt_cat3_tls_question2_rating       INTEGER,
  opt_cat3_tls_question3_rating       INTEGER,
  opt_cat3_tls_question4_rating       INTEGER,
  opt_cat3_tls_question5_rating       INTEGER,
  opt_cat3_tls_question6_rating       INTEGER,
  opt_cat3_tls_question7_rating       INTEGER,
  opt_cat3_tls_question8_rating       INTEGER,
  opt_cat3_tls_question9_rating       INTEGER,
  opt_cat3_tls_question10_rating      INTEGER,
  opt_cat3_tls_status                 INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Category 4: Personal / Self-Care (5 questions)
  -- ─────────────────────────────────────────────────────────────────────────
  opt_cat4_psc_question1_rating       INTEGER,
  opt_cat4_psc_question2_rating       INTEGER,
  opt_cat4_psc_question3_rating       INTEGER,
  opt_cat4_psc_question4_rating       INTEGER,
  opt_cat4_psc_question5_rating       INTEGER,
  opt_cat4_psc_status                 INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Category 5: Motor Skills (4 questions)
  -- ─────────────────────────────────────────────────────────────────────────
  opt_cat5_ms_question1_rating        INTEGER,
  opt_cat5_ms_question2_rating        INTEGER,
  opt_cat5_ms_question3_rating        INTEGER,
  opt_cat5_ms_question4_rating        INTEGER,
  opt_cat5_ms_status                  INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Category 6: Behavior (5 questions)
  -- ─────────────────────────────────────────────────────────────────────────
  opt_cat6_bh_question1_rating        INTEGER,
  opt_cat6_bh_question2_rating        INTEGER,
  opt_cat6_bh_question3_rating        INTEGER,
  opt_cat6_bh_question4_rating        INTEGER,
  opt_cat6_bh_question5_rating        INTEGER,
  opt_cat6_bh_status                  INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Category 7: Community Living Skills (8 questions)
  -- ─────────────────────────────────────────────────────────────────────────
  opt_cat7_cls_question1_rating       INTEGER,
  opt_cat7_cls_question2_rating       INTEGER,
  opt_cat7_cls_question3_rating       INTEGER,
  opt_cat7_cls_question4_rating       INTEGER,
  opt_cat7_cls_question5_rating       INTEGER,
  opt_cat7_cls_question6_rating       INTEGER,
  opt_cat7_cls_question7_rating       INTEGER,
  opt_cat7_cls_question8_rating       INTEGER,
  opt_cat7_cls_status                 INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Category 8: Self Direction Skills (6 questions)
  -- ─────────────────────────────────────────────────────────────────────────
  opt_cat8_sds_question1_rating       INTEGER,
  opt_cat8_sds_question2_rating       INTEGER,
  opt_cat8_sds_question3_rating       INTEGER,
  opt_cat8_sds_question4_rating       INTEGER,
  opt_cat8_sds_question5_rating       INTEGER,
  opt_cat8_sds_question6_rating       INTEGER,
  opt_cat8_sds_status                 INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Eligibility status per section (es = eligibility status)
  -- ─────────────────────────────────────────────────────────────────────────
  opt_es_hs                           INTEGER,
  opt_es_comm                         INTEGER,
  opt_es_tls                          INTEGER,
  opt_es_psc                          INTEGER,
  opt_es_ms                           INTEGER,
  opt_es_bh                           INTEGER,
  opt_es_cls                          INTEGER,
  opt_es_sds                          INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Overall eligibility and summary
  -- NOTE: "eligiblity" and "catgory" are typos in the NextGen source schema;
  -- preserved exactly so column names match incoming NextGen data.
  -- ─────────────────────────────────────────────────────────────────────────
  opt_face_to_face                    INTEGER,
  opt_overall_eligiblity              INTEGER,           -- sic: NextGen source typo
  txt_total_catgory_met               INTEGER,           -- sic: NextGen source typo

  -- ─────────────────────────────────────────────────────────────────────────
  -- Assessment date, patient age, and provider info
  -- ─────────────────────────────────────────────────────────────────────────
  txt_assessment_date                 VARCHAR(10),
  txt_patient_age                     INTEGER,
  txt_provider_credentials            VARCHAR(100),
  txt_provider_name                   VARCHAR(125),
  txt_provider_title                  VARCHAR(100),

  -- ─────────────────────────────────────────────────────────────────────────
  -- Long-text notes per section (varchar(max) in NextGen → TEXT)
  -- ─────────────────────────────────────────────────────────────────────────
  txt_cat1_hs_notes                   TEXT,
  txt_category2_comm_notes            TEXT,              -- note: different naming pattern from cat1
  txt_cat3_tls_notes                  TEXT,
  txt_cat4_psc_notes                  TEXT,
  txt_cat5_ms_notes                   TEXT,
  txt_cat6_bh_notes                   TEXT,
  txt_cat7_cls_notes                  TEXT,
  txt_cat8_sds_notes                  TEXT,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Pryzma submission tracking (not in NextGen source)
  -- ─────────────────────────────────────────────────────────────────────────
  status                              VARCHAR(20) NOT NULL DEFAULT 'pending',
  batch_id                            INTEGER,
  submitted_at                        TIMESTAMPTZ,
  response_code                       VARCHAR(10),       -- WaMS return code (1001, 2001, etc.)
  response_message                    VARCHAR(200),
  response_at                         TIMESTAMPTZ,

  created_at                          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vides_child_patient   ON vides_child_assessments(patient_id);
CREATE INDEX IF NOT EXISTS idx_vides_child_customer  ON vides_child_assessments(customer_id);
CREATE INDEX IF NOT EXISTS idx_vides_child_status    ON vides_child_assessments(status);
CREATE INDEX IF NOT EXISTS idx_vides_child_ng_person ON vides_child_assessments(ng_person_id);
CREATE INDEX IF NOT EXISTS idx_vides_child_ng_enc    ON vides_child_assessments(ng_enc_id);

COMMENT ON TABLE vides_child_assessments IS
  'VIDES Child assessments (age 3-17). Mirrors NextGen tls_va_vides_child_ column for column. '
  'Uses categorical naming: opt_cat{N}_{section}_question{N}_rating. '
  'Typos in source schema preserved: opt_overall_eligiblity, txt_total_catgory_met.';

COMMENT ON COLUMN vides_child_assessments.opt_overall_eligiblity IS
  'Intentional typo — matches NextGen source column name (missing second "i" in eligibility).';

COMMENT ON COLUMN vides_child_assessments.txt_total_catgory_met IS
  'Intentional typo — matches NextGen source column name (missing "e" in category).';

COMMENT ON COLUMN vides_child_assessments.txt_category2_comm_notes IS
  'Inconsistent naming in NextGen source — uses "txt_category2_comm_notes" while all other '
  'notes columns use "txt_cat{N}_" prefix. Preserved exactly.';
