-- Migration 020: Rebuild vides_adult_assessments to mirror NextGen source schema
--
-- Migration 019 created vides_adult_assessments with WaMS JSON output field names
-- (q_0a, q_0b, etc.). This migration replaces that with an exact mirror of the
-- NextGen source table (tls_va_vides_adult_) so the SRE stores all native NextGen
-- data, and the VidesBuilder reads these columns to produce the WaMS JSON file.
--
-- ═══════════════════════════════════════════════════════════════════════════
-- NextGen Source Reference: tls_va_vides_adult_
-- ═══════════════════════════════════════════════════════════════════════════
--
-- NextGen Type → PostgreSQL Type mappings:
--   char(N)           → VARCHAR(N)
--   uniqueidentifier  → UUID
--   int               → INTEGER
--   datetime          → TIMESTAMPTZ
--   smallint          → SMALLINT
--   timestamp         → omitted (SQL Server rowversion, not a real timestamp)
--   varchar(1)        → VARCHAR(1)   (memo field stored as single char in NextGen)
--   varchar(-1)       → TEXT         (SQL Server varchar(max))
--   varchar(N)        → VARCHAR(N)
--
-- The duplicate enc_id (once nullable, once NOT NULL) in the NextGen schema
-- is a schema export artifact. We store one ng_enc_id column (nullable).
--
-- Pryzma tracking columns (id, patient_id, customer_id, status, etc.) are
-- added alongside the NextGen source columns — they are NOT in NextGen.
-- ═══════════════════════════════════════════════════════════════════════════


-- Drop old table created in migration 019 (used WaMS JSON field names)
DROP TABLE IF EXISTS vides_adult_assessments;


CREATE TABLE vides_adult_assessments (

  -- ─────────────────────────────────────────────────────────────────────────
  -- Pryzma metadata (not in NextGen source)
  -- ─────────────────────────────────────────────────────────────────────────
  id                              SERIAL PRIMARY KEY,
  patient_id                      INT NOT NULL REFERENCES patients(id),
  customer_id                     INT NOT NULL REFERENCES customers(id),

  -- ─────────────────────────────────────────────────────────────────────────
  -- NextGen source identifiers (from tls_va_vides_adult_)
  -- Prefixed ng_ to distinguish from Pryzma columns
  -- ─────────────────────────────────────────────────────────────────────────
  ng_enterprise_id                VARCHAR(5),
  ng_practice_id                  VARCHAR(4),
  ng_person_id                    UUID,
  ng_created_by                   INTEGER,           -- FK → NextGen user_mstr.user_id
  ng_create_timestamp             TIMESTAMPTZ,
  ng_create_timestamp_tz          SMALLINT,
  ng_modified_by                  INTEGER,           -- FK → NextGen user_mstr.user_id
  ng_modify_timestamp             TIMESTAMPTZ,
  ng_modify_timestamp_tz          SMALLINT,
  ng_enc_id                       UUID,              -- FK → NextGen patient_encounters.enc_id

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section: Health Supports
  -- Columns: opt_hs_* (observations), chk_hs_* (met/not-met checkboxes),
  --          hs_q*_answer4_count (count of "Regularly" responses)
  -- ─────────────────────────────────────────────────────────────────────────
  opt_hs_med_admin                INTEGER,
  opt_hs_skilled_nursing_care     INTEGER,
  opt_hs_seizure_monitoring       INTEGER,
  opt_hs_learn_rx_regimen         INTEGER,
  opt_hs_chronic_care_mgmt        INTEGER,
  opt_hs_otpt_adl_supports        INTEGER,
  opt_hs_choke_protocol           INTEGER,
  opt_hs_adaptive_equip_support   INTEGER,
  opt_hs_dx_nutrition_concerns    INTEGER,
  mem_hs_comments                 VARCHAR(1),        -- Short memo flag (see mem_hs_notes for full text)
  chk_hs_met                      INTEGER,
  chk_hs_not_met                  INTEGER,
  hs_q6_answer4_count             INTEGER,
  hs_q7_answer4_count             INTEGER,
  hs_q8_answer4_count             INTEGER,
  hs_q9_answer4_count             INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section: Communication
  -- opt_comm_* = question checkboxes; comm_q*_answer = aggregated answers
  -- ─────────────────────────────────────────────────────────────────────────
  opt_comm_share_info             INTEGER,
  opt_comm_wants_needs            INTEGER,
  comm_q2_answer                  INTEGER,
  opt_comm_simple_words           INTEGER,
  comm_q3_answer                  INTEGER,
  opt_comm_use_appropriate_names  INTEGER,
  comm_q4_answer                  INTEGER,
  opt_comm_understand_simple      INTEGER,
  comm_q5_answer                  INTEGER,
  opt_comm_initiate_convo         INTEGER,
  comm_q6_answer                  INTEGER,
  opt_comm_id_self_home_others    INTEGER,
  comm_q7_answer                  INTEGER,
  comm_answer_total               INTEGER,
  chk_comm_met                    INTEGER,
  chk_comm_not_met                INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section: Task Learning Skills
  -- ─────────────────────────────────────────────────────────────────────────
  opt_learn_do_activities_5_mins  INTEGER,
  opt_learn_do_task_no_remind     INTEGER,
  learn_q2_answer                 INTEGER,
  opt_learn_tell_time             INTEGER,
  learn_q3_answer                 INTEGER,
  opt_learn_count_objects         INTEGER,
  learn_q4_answer                 INTEGER,
  opt_learn_add_subtract_digit    INTEGER,
  learn_q5_answer                 INTEGER,
  opt_learn_write_words           INTEGER,
  learn_q6_answer                 INTEGER,
  opt_learn_id_shape_size_color   INTEGER,
  learn_q7_answer                 INTEGER,
  opt_learn_id_things_in_comm     INTEGER,
  learn_q8_answer                 INTEGER,
  opt_learn_know_quantity         INTEGER,
  learn_q9_answer                 INTEGER,
  chk_learn_met                   INTEGER,
  chk_learn_not_met               INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section: Personal / Self-Care
  -- ─────────────────────────────────────────────────────────────────────────
  opt_personal_hygiene            INTEGER,
  opt_personal_dining             INTEGER,
  personal_q2_answer              INTEGER,
  opt_personal_bathing            INTEGER,
  personal_q3_answer              INTEGER,
  opt_personal_grooming           INTEGER,
  personal_q4_answer              INTEGER,
  chk_personal_met                INTEGER,
  chk_personal_not_met            INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section: Motor Skills
  -- ms_q*_answer stored as VARCHAR(1) per NextGen schema
  -- ms_q1_answer is INTEGER (appears at end of NextGen table but logically here)
  -- ─────────────────────────────────────────────────────────────────────────
  opt_ms_move_safely              INTEGER,
  opt_ms_bed_in_out_mobility      INTEGER,
  ms_q2_answer                    VARCHAR(1),
  opt_ms_bed_positioning          INTEGER,
  ms_q3_answer                    VARCHAR(1),
  opt_ms_fine_motor_control       INTEGER,
  ms_q4_answer                    VARCHAR(1),
  ms_q1_answer                    INTEGER,
  chk_ms_met                      INTEGER,
  chk_ms_not_met                  INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section: Behavior
  -- ─────────────────────────────────────────────────────────────────────────
  opt_beh_harm_to_self            INTEGER,
  opt_beh_aggr_threat_others      INTEGER,
  beh_q2_answer                   INTEGER,
  opt_beh_aggr_property_destruct  INTEGER,
  beh_q3_answer                   INTEGER,
  opt_beh_inapp_public_behavior   INTEGER,
  beh_q4_answer                   INTEGER,
  chk_beh_met                     INTEGER,
  chk_beh_not_met                 INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section: Community Living Skills
  -- ─────────────────────────────────────────────────────────────────────────
  opt_livskl_prep_food            INTEGER,
  opt_livskl_housechores          INTEGER,
  livskl_q2_answer                INTEGER,
  opt_livskl_count_money          INTEGER,
  livskl_q3_answer                INTEGER,
  opt_livskl_use_phone            INTEGER,
  livskl_q4_answer                INTEGER,
  opt_livskl_recognize_danger     INTEGER,
  livskl_q5_answer                INTEGER,
  opt_livskl_remain_in_community  INTEGER,
  livskl_q6_answer                INTEGER,
  opt_livskl_minor_purchases      INTEGER,
  livskl_q7_answer                INTEGER,
  chk_livskl_met                  INTEGER,
  chk_livskl_not_met              INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section: Self Direction Skills
  -- seldir_q*_answer = per-question scored answers
  -- ─────────────────────────────────────────────────────────────────────────
  opt_selfdir_daily_decisions     INTEGER,
  opt_selfdir_major_life_choices  INTEGER,
  opt_selfdir_social_skills       INTEGER,
  opt_selfdir_coping_skills       INTEGER,
  opt_selfdir_manage_finances     INTEGER,
  opt_selfdir_community_engage    INTEGER,
  opt_selfdir_job_school_ready    INTEGER,
  opt_selfdir_vocational_pref     INTEGER,
  opt_selfdir_self_protection     INTEGER,
  chk_selfdir_met                 INTEGER,
  chk_selfdir_not_met             INTEGER,
  seldir_q2_answer                INTEGER,
  seldir_q3_answer                INTEGER,
  seldir_q4_answer                INTEGER,
  seldir_q5_answer                INTEGER,
  seldir_q6_answer                INTEGER,
  seldir_q7_answer                INTEGER,
  seldir_q8_answer                INTEGER,
  seldir_q9_answer                INTEGER,
  seldir_answer_total             INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Summary / Eligibility
  -- chk_*_met_summary / opt_*_met_summary = section-level determination
  -- chk_eligible / chk_not_eligible = overall eligibility
  -- ─────────────────────────────────────────────────────────────────────────
  chk_hs_met_summary              INTEGER,
  chk_comm_met_summary            INTEGER,
  chk_learn_met_summary           INTEGER,
  chk_personal_met_summary        INTEGER,
  chk_ms_met_summary              INTEGER,
  chk_beh_met_summary             INTEGER,
  chk_livskl_met_summary          INTEGER,
  chk_selfdir_met_summary         INTEGER,
  chk_hs_not_met_summary          INTEGER,
  chk_comm_not_met_summary        INTEGER,
  chk_learn_not_met_summary       INTEGER,
  chk_personal_not_met_summary    INTEGER,
  chk_ms_not_met_summary          INTEGER,
  chk_beh_not_met_summary         INTEGER,
  chk_livskl_not_met_summary      INTEGER,
  chk_selfdir_not_met_summary     INTEGER,
  chk_eligible                    INTEGER,
  chk_not_eligible                INTEGER,
  opt_hs_met                      INTEGER,
  opt_hs_met_summary              INTEGER,
  opt_comm_met                    INTEGER,
  opt_comm_met_summary            INTEGER,
  opt_learn_met                   INTEGER,
  opt_learn_met_summary           INTEGER,
  opt_personal_met                INTEGER,
  opt_personal_met_summary        INTEGER,
  opt_ms_met                      INTEGER,
  opt_ms_met_summary              INTEGER,
  opt_beh_met                     INTEGER,
  opt_beh_met_summary             INTEGER,
  opt_livskl_met                  INTEGER,
  opt_livskl_met_summary          INTEGER,
  opt_selfdir_met                 INTEGER,
  opt_selfdir_met_summary         INTEGER,
  txt_total_cat_met               INTEGER,
  opt_overall_eligibility         INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Evaluator / provider fields
  -- txt_evaluator_name/title are VARCHAR(1) per NextGen schema export
  -- txt_provider_* are VARCHAR(100)
  -- ─────────────────────────────────────────────────────────────────────────
  txt_evaluator_name              VARCHAR(1),
  txt_evaluator_title             VARCHAR(1),
  txt_provider_credentials        VARCHAR(100),
  txt_provider_title              VARCHAR(100),
  chk_template_complete           INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Long-text notes (varchar(max) in NextGen → TEXT in PostgreSQL)
  -- ─────────────────────────────────────────────────────────────────────────
  mem_beh_comments                TEXT,
  mem_comm_comments               TEXT,
  mem_hs_notes                    TEXT,
  mem_learn_comments              TEXT,
  mem_livskl_comments             TEXT,
  mem_ms_notes                    TEXT,
  mem_personal_comments           TEXT,
  mem_selfdir_comments            TEXT,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Assessment date and face-to-face flags
  -- ─────────────────────────────────────────────────────────────────────────
  assessment_date                 VARCHAR(10),       -- yyyymmdd or mm/dd/yyyy per NextGen
  chk_face_to_face                INTEGER,
  opt_face_to_face                INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Pryzma submission tracking (not in NextGen source)
  -- ─────────────────────────────────────────────────────────────────────────
  status                          VARCHAR(20) NOT NULL DEFAULT 'pending',
  batch_id                        INTEGER,
  submitted_at                    TIMESTAMPTZ,
  response_code                   VARCHAR(10),       -- WaMS return code (1001, 2001, etc.)
  response_message                VARCHAR(200),
  response_at                     TIMESTAMPTZ,

  created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vides_adult_patient    ON vides_adult_assessments(patient_id);
CREATE INDEX IF NOT EXISTS idx_vides_adult_customer   ON vides_adult_assessments(customer_id);
CREATE INDEX IF NOT EXISTS idx_vides_adult_status     ON vides_adult_assessments(status);
CREATE INDEX IF NOT EXISTS idx_vides_adult_ng_person  ON vides_adult_assessments(ng_person_id);
CREATE INDEX IF NOT EXISTS idx_vides_adult_ng_enc     ON vides_adult_assessments(ng_enc_id);

COMMENT ON TABLE vides_adult_assessments IS
  'VIDES Adult assessments (age >= 18). Mirrors NextGen tls_va_vides_adult_ column for column. '
  'Native NextGen columns preserved so VidesBuilder can map them to WaMS JSON v1.1 for SFTP submission. '
  'NextGen identifiers prefixed ng_. Pryzma tracking columns (status, batch_id, etc.) appended.';

COMMENT ON COLUMN vides_adult_assessments.ng_enc_id IS
  'NextGen encounter UUID (patient_encounters.enc_id). Source schema has duplicate enc_id entries '
  '(one nullable, one not); single column stored here.';

COMMENT ON COLUMN vides_adult_assessments.txt_evaluator_name IS
  'VARCHAR(1) per NextGen source schema. May be a presence flag rather than the full name; '
  'see txt_provider_credentials / txt_provider_title for credential strings.';
