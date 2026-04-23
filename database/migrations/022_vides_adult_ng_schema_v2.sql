-- Migration 022: Rebuild vides_adult_assessments against current NextGen schema
--
-- Migration 020 mirrored an older version of tls_va_vides_adult_ that contained
-- 82 columns since removed by NextGen. This migration replaces it with the current
-- schema, which drops all intermediate scoring columns and retains only:
--   - opt_*         per-question ratings
--   - opt_*_met / opt_*_met_summary  section-level summaries
--   - mem_*         long-form notes
--   - txt_*         provider info and totals
--   - assessment_date, chk_template_complete, opt_face_to_face, opt_overall_eligibility
--
-- ═══════════════════════════════════════════════════════════════════════════
-- Columns removed from NextGen since migration 020 (not in current schema):
--   - All *_q*_answer columns (per-question raw answers, all sections)
--   - All chk_*_met / chk_*_not_met (section checkboxes)
--   - All chk_*_met_summary / chk_*_not_met_summary (16 summary checkboxes)
--   - chk_eligible, chk_not_eligible, chk_face_to_face
--   - hs_q6-9_answer4_count (4 HS count fields)
--   - mem_hs_comments (VARCHAR(1) flag — superseded by mem_hs_notes TEXT)
--   - txt_evaluator_name, txt_evaluator_title (VARCHAR(1))
-- ═══════════════════════════════════════════════════════════════════════════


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
  -- ─────────────────────────────────────────────────────────────────────────
  ng_enterprise_id                VARCHAR(5),
  ng_practice_id                  VARCHAR(4),
  ng_person_id                    UUID,
  ng_enc_id                       UUID,
  ng_created_by                   INTEGER,
  ng_create_timestamp             TIMESTAMPTZ,
  ng_modified_by                  INTEGER,
  ng_modify_timestamp             TIMESTAMPTZ,
  ng_create_timestamp_tz          SMALLINT,
  ng_modify_timestamp_tz          SMALLINT,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Assessment header
  -- ─────────────────────────────────────────────────────────────────────────
  assessment_date                 VARCHAR(10),
  chk_template_complete           INTEGER,
  opt_face_to_face                INTEGER,
  opt_overall_eligibility         INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section 1: Health Supports — question ratings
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
  opt_hs_met                      INTEGER,
  opt_hs_met_summary              INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section 2: Communication — question ratings
  -- ─────────────────────────────────────────────────────────────────────────
  opt_comm_share_info             INTEGER,
  opt_comm_wants_needs            INTEGER,
  opt_comm_simple_words           INTEGER,
  opt_comm_use_appropriate_names  INTEGER,
  opt_comm_understand_simple      INTEGER,
  opt_comm_initiate_convo         INTEGER,
  opt_comm_id_self_home_others    INTEGER,
  opt_comm_met                    INTEGER,
  opt_comm_met_summary            INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section 3: Task Learning Skills — question ratings
  -- ─────────────────────────────────────────────────────────────────────────
  opt_learn_do_activities_5_mins  INTEGER,
  opt_learn_do_task_no_remind     INTEGER,
  opt_learn_tell_time             INTEGER,
  opt_learn_count_objects         INTEGER,
  opt_learn_add_subtract_digit    INTEGER,
  opt_learn_write_words           INTEGER,
  opt_learn_id_shape_size_color   INTEGER,
  opt_learn_id_things_in_comm     INTEGER,
  opt_learn_know_quantity         INTEGER,
  opt_learn_met                   INTEGER,
  opt_learn_met_summary           INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section 4: Personal / Self-Care — question ratings
  -- ─────────────────────────────────────────────────────────────────────────
  opt_personal_hygiene            INTEGER,
  opt_personal_dining             INTEGER,
  opt_personal_bathing            INTEGER,
  opt_personal_grooming           INTEGER,
  opt_personal_met                INTEGER,
  opt_personal_met_summary        INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section 5: Motor Skills — question ratings
  -- ─────────────────────────────────────────────────────────────────────────
  opt_ms_move_safely              INTEGER,
  opt_ms_bed_in_out_mobility      INTEGER,
  opt_ms_bed_positioning          INTEGER,
  opt_ms_fine_motor_control       INTEGER,
  opt_ms_met                      INTEGER,
  opt_ms_met_summary              INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section 6: Behavior — question ratings
  -- ─────────────────────────────────────────────────────────────────────────
  opt_beh_harm_to_self            INTEGER,
  opt_beh_aggr_threat_others      INTEGER,
  opt_beh_aggr_property_destruct  INTEGER,
  opt_beh_inapp_public_behavior   INTEGER,
  opt_beh_met                     INTEGER,
  opt_beh_met_summary             INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section 7: Community Living Skills — question ratings
  -- ─────────────────────────────────────────────────────────────────────────
  opt_livskl_prep_food            INTEGER,
  opt_livskl_housechores          INTEGER,
  opt_livskl_count_money          INTEGER,
  opt_livskl_use_phone            INTEGER,
  opt_livskl_recognize_danger     INTEGER,
  opt_livskl_remain_in_community  INTEGER,
  opt_livskl_minor_purchases      INTEGER,
  opt_livskl_met                  INTEGER,
  opt_livskl_met_summary          INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Section 8: Self Direction Skills — question ratings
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
  opt_selfdir_met                 INTEGER,
  opt_selfdir_met_summary         INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Summary
  -- ─────────────────────────────────────────────────────────────────────────
  txt_total_cat_met               INTEGER,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Provider info
  -- ─────────────────────────────────────────────────────────────────────────
  txt_provider_credentials        VARCHAR(100),
  txt_provider_title              VARCHAR(100),

  -- ─────────────────────────────────────────────────────────────────────────
  -- Long-text notes (varchar(max) in NextGen → TEXT)
  -- ─────────────────────────────────────────────────────────────────────────
  mem_hs_notes                    TEXT,
  mem_comm_comments               TEXT,
  mem_learn_comments              TEXT,
  mem_personal_comments           TEXT,
  mem_ms_notes                    TEXT,
  mem_beh_comments                TEXT,
  mem_livskl_comments             TEXT,
  mem_selfdir_comments            TEXT,

  -- ─────────────────────────────────────────────────────────────────────────
  -- Pryzma submission tracking (not in NextGen source)
  -- ─────────────────────────────────────────────────────────────────────────
  status                          VARCHAR(20) NOT NULL DEFAULT 'pending',
  batch_id                        INTEGER,
  submitted_at                    TIMESTAMPTZ,
  response_code                   VARCHAR(10),
  response_message                VARCHAR(200),
  response_at                     TIMESTAMPTZ,

  created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vides_adult_patient   ON vides_adult_assessments(patient_id);
CREATE INDEX IF NOT EXISTS idx_vides_adult_customer  ON vides_adult_assessments(customer_id);
CREATE INDEX IF NOT EXISTS idx_vides_adult_status    ON vides_adult_assessments(status);
CREATE INDEX IF NOT EXISTS idx_vides_adult_ng_person ON vides_adult_assessments(ng_person_id);
CREATE INDEX IF NOT EXISTS idx_vides_adult_ng_enc    ON vides_adult_assessments(ng_enc_id);

COMMENT ON TABLE vides_adult_assessments IS
  'VIDES Adult assessments (age >= 18). Mirrors current NextGen tls_va_vides_adult_ schema. '
  '82 intermediate scoring columns removed from original NextGen schema (migration 020) are not present. '
  'VidesBuilder reads opt_* columns to produce WaMS JSON v1.1 for SFTP submission.';
