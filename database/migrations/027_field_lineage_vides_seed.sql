-- Migration 027: Field Lineage Seed — VIDES + ADT Stub Entries
--
-- Populates field_catalog, ehr_field_mappings, and agency_field_mappings
-- so the Field Lineage page has real data to display.
--
-- Part 1: VIDES Adult  — vides_adult_assessments opt_* columns → WaMS JSON q_* keys
-- Part 2: VIDES Child  — vides_child_assessments opt_cat{N}_* columns → WaMS JSON q_* keys
-- Part 3: ADT Stubs    — key patients / patient_visits / zaa_segments fields with HL7 positions
--                        (NextGen source locations TBD — ehr_field_mappings left sparse)
--
-- All INSERTs use ON CONFLICT DO NOTHING (idempotent).
-- target_format discriminators:  'vides_json'  for VIDES,  'hl7_v28'  for ADT.
-- target_segment for VIDES = section name (used as grouping key in Field Lineage UI).
-- target_segment for ADT   = HL7 segment code (PID, PV1, ZAA, etc.).
-- ═══════════════════════════════════════════════════════════════════════════


-- ───────────────────────────────────────────────────────────────────────────
-- PART 1A: field_catalog — VIDES Adult (vides_adult_assessments)
-- ───────────────────────────────────────────────────────────────────────────

INSERT INTO field_catalog
  (pryzma_table, pryzma_column, display_name, data_type, description, active)
VALUES
  -- Section 0: Assessment Header
  ('vides_adult_assessments', 'opt_face_to_face',               'Face-to-Face Assessment',         'integer', 'S0: Assessment was conducted face-to-face (0/1)',              TRUE),
  ('vides_adult_assessments', 'opt_overall_eligibility',        'Overall Eligibility',             'integer', 'S0: Overall VIDES eligibility determination (0/1)',             TRUE),
  ('vides_adult_assessments', 'assessment_date',                'Assessment Date',                 'text',    'S0: Date the assessment was completed (YYYY-MM-DD)',            TRUE),

  -- Section 1: Health Supports
  ('vides_adult_assessments', 'opt_hs_med_admin',               'Medication Administration',       'integer', 'S1a: Needs support administering medications (0–4)',            TRUE),
  ('vides_adult_assessments', 'opt_hs_skilled_nursing_care',    'Skilled Nursing Care',            'integer', 'S1b: Requires skilled nursing care (0–4)',                      TRUE),
  ('vides_adult_assessments', 'opt_hs_seizure_monitoring',      'Seizure Monitoring',              'integer', 'S1c: Needs seizure monitoring (0–4)',                           TRUE),
  ('vides_adult_assessments', 'opt_hs_learn_rx_regimen',        'Learn Medication Regimen',        'integer', 'S1d: Needs help learning medication regimen (0–4)',             TRUE),
  ('vides_adult_assessments', 'opt_hs_chronic_care_mgmt',       'Chronic Care Management',         'integer', 'S1e: Needs chronic care management support (0–4)',              TRUE),
  ('vides_adult_assessments', 'opt_hs_otpt_adl_supports',       'OT/PT ADL Supports',              'integer', 'S1f: Needs OT/PT for ADL supports (0–4)',                       TRUE),
  ('vides_adult_assessments', 'opt_hs_choke_protocol',          'Choke/Aspiration Protocol',       'integer', 'S1g: Requires choke/aspiration protocol (0–4)',                 TRUE),
  ('vides_adult_assessments', 'opt_hs_adaptive_equip_support',  'Adaptive Equipment Support',      'integer', 'S1h: Needs support with adaptive equipment (0–4)',              TRUE),
  ('vides_adult_assessments', 'opt_hs_dx_nutrition_concerns',   'Nutrition Concerns',              'integer', 'S1i: Has diagnosed nutrition concerns (0–4)',                   TRUE),
  ('vides_adult_assessments', 'opt_hs_met',                     'Health Supports — Section Met',   'integer', 'S1nc: Section 1 eligibility criteria met (null/0/1)',            TRUE),

  -- Section 2: Communication
  ('vides_adult_assessments', 'opt_comm_share_info',            'Share Information',               'integer', 'S2a: Ability to share information with others (0–4)',           TRUE),
  ('vides_adult_assessments', 'opt_comm_wants_needs',           'Express Wants and Needs',         'integer', 'S2b: Ability to express wants and needs (0–4)',                 TRUE),
  ('vides_adult_assessments', 'opt_comm_simple_words',          'Use Simple Words/Signs',          'integer', 'S2c: Uses simple words or signs (0–4)',                         TRUE),
  ('vides_adult_assessments', 'opt_comm_use_appropriate_names', 'Use Appropriate Names',           'integer', 'S2d: Uses appropriate names for people/places (0–4)',           TRUE),
  ('vides_adult_assessments', 'opt_comm_understand_simple',     'Understand Simple Directions',    'integer', 'S2e: Understands simple directions (0–4)',                      TRUE),
  ('vides_adult_assessments', 'opt_comm_initiate_convo',        'Initiate Conversation',           'integer', 'S2f: Initiates conversation (0–4)',                             TRUE),
  ('vides_adult_assessments', 'opt_comm_id_self_home_others',   'ID Self, Home, Others',           'integer', 'S2g1: Can identify self, home environment, and others (0–4)',   TRUE),
  ('vides_adult_assessments', 'opt_comm_met',                   'Communication — Section Met',     'integer', 'S2nc: Section 2 eligibility criteria met (null/0/1)',            TRUE),

  -- Section 3: Task Learning Skills
  ('vides_adult_assessments', 'opt_learn_do_activities_5_mins', 'Sustain Activity 5 Minutes',      'integer', 'S3a: Can do activities for at least 5 minutes (0–4)',           TRUE),
  ('vides_adult_assessments', 'opt_learn_do_task_no_remind',    'Complete Task Without Reminders', 'integer', 'S3b: Completes a task without reminders (0–4)',                 TRUE),
  ('vides_adult_assessments', 'opt_learn_tell_time',            'Tell Time',                       'integer', 'S3c: Can tell time (0–4)',                                      TRUE),
  ('vides_adult_assessments', 'opt_learn_count_objects',        'Count Objects',                   'integer', 'S3d: Can count objects (0–4)',                                  TRUE),
  ('vides_adult_assessments', 'opt_learn_add_subtract_digit',   'Add/Subtract Single Digits',      'integer', 'S3e: Can add/subtract single digit numbers (0–4)',              TRUE),
  ('vides_adult_assessments', 'opt_learn_write_words',          'Write Words',                     'integer', 'S3f: Can write words (0–4)',                                    TRUE),
  ('vides_adult_assessments', 'opt_learn_id_shape_size_color',  'ID Shape/Size/Color',             'integer', 'S3g: Can identify shapes, sizes, and colors (0–4)',             TRUE),
  ('vides_adult_assessments', 'opt_learn_id_things_in_comm',    'ID Things in Community',          'integer', 'S3h: Can identify things in the community (0–4)',               TRUE),
  ('vides_adult_assessments', 'opt_learn_know_quantity',        'Understand Quantity',             'integer', 'S3i: Understands the concept of quantity (0–4)',                TRUE),
  ('vides_adult_assessments', 'opt_learn_met',                  'Task Learning — Section Met',     'integer', 'S3nc: Section 3 eligibility criteria met (null/0/1)',            TRUE),

  -- Section 4: Personal / Self-Care
  ('vides_adult_assessments', 'opt_personal_hygiene',           'Personal Hygiene',                'integer', 'S4a1: Needs support with personal hygiene (0–4)',               TRUE),
  ('vides_adult_assessments', 'opt_personal_dining',            'Dining / Eating',                 'integer', 'S4b: Needs support with dining/eating (0–4)',                   TRUE),
  ('vides_adult_assessments', 'opt_personal_bathing',           'Bathing',                         'integer', 'S4c: Needs support with bathing (0–4)',                         TRUE),
  ('vides_adult_assessments', 'opt_personal_grooming',          'Grooming',                        'integer', 'S4d: Needs support with grooming (0–4)',                        TRUE),
  ('vides_adult_assessments', 'opt_personal_met',               'Personal Self-Care — Section Met','integer', 'S4nc: Section 4 eligibility criteria met (null/0/1)',            TRUE),

  -- Section 5: Motor Skills
  ('vides_adult_assessments', 'opt_ms_move_safely',             'Move Safely',                     'integer', 'S5a: Can move about safely in environment (0–4)',               TRUE),
  ('vides_adult_assessments', 'opt_ms_bed_in_out_mobility',     'Bed In/Out Mobility',             'integer', 'S5b: Can get in/out of bed independently (0–4)',                TRUE),
  ('vides_adult_assessments', 'opt_ms_bed_positioning',         'Bed Positioning',                 'integer', 'S5c: Requires bed positioning support (0–4)',                   TRUE),
  ('vides_adult_assessments', 'opt_ms_fine_motor_control',      'Fine Motor Control',              'integer', 'S5d: Has adequate fine motor control (0–4)',                    TRUE),
  ('vides_adult_assessments', 'opt_ms_met',                     'Motor Skills — Section Met',      'integer', 'S5nc: Section 5 eligibility criteria met (null/0/1)',            TRUE),

  -- Section 6: Behavior
  ('vides_adult_assessments', 'opt_beh_harm_to_self',           'Harm to Self',                    'integer', 'S6a: Exhibits behavior harmful to self (0–4)',                  TRUE),
  ('vides_adult_assessments', 'opt_beh_aggr_threat_others',     'Aggression / Threats to Others',  'integer', 'S6b: Exhibits aggression or threats toward others (0–4)',       TRUE),
  ('vides_adult_assessments', 'opt_beh_aggr_property_destruct', 'Property Destruction',            'integer', 'S6c: Exhibits property destruction behavior (0–4)',             TRUE),
  ('vides_adult_assessments', 'opt_beh_inapp_public_behavior',  'Inappropriate Public Behavior',   'integer', 'S6d: Exhibits inappropriate behavior in public (0–4)',          TRUE),
  ('vides_adult_assessments', 'opt_beh_met',                    'Behavior — Section Met',          'integer', 'S6nc: Section 6 eligibility criteria met (null/0/1)',            TRUE),

  -- Section 7: Community Living Skills
  ('vides_adult_assessments', 'opt_livskl_prep_food',           'Prepare Food',                    'integer', 'S7a: Can prepare food independently (0–4)',                     TRUE),
  ('vides_adult_assessments', 'opt_livskl_housechores',         'Household Chores',                'integer', 'S7b: Can perform household chores (0–4)',                       TRUE),
  ('vides_adult_assessments', 'opt_livskl_count_money',         'Count / Handle Money',            'integer', 'S7c: Can count and handle money (0–4)',                         TRUE),
  ('vides_adult_assessments', 'opt_livskl_use_phone',           'Use Telephone',                   'integer', 'S7d: Can use telephone independently (0–4)',                    TRUE),
  ('vides_adult_assessments', 'opt_livskl_recognize_danger',    'Recognize Danger',                'integer', 'S7e: Can recognize dangerous situations (0–4)',                 TRUE),
  ('vides_adult_assessments', 'opt_livskl_remain_in_community', 'Remain Safely in Community',      'integer', 'S7f: Can remain safely in the community (0–4)',                 TRUE),
  ('vides_adult_assessments', 'opt_livskl_minor_purchases',     'Make Minor Purchases',            'integer', 'S7g: Can make minor purchases independently (0–4)',             TRUE),
  ('vides_adult_assessments', 'opt_livskl_met',                 'Community Living — Section Met',  'integer', 'S7nc: Section 7 eligibility criteria met (null/0/1)',            TRUE),

  -- Section 8: Self Direction Skills
  ('vides_adult_assessments', 'opt_selfdir_daily_decisions',    'Make Daily Decisions',            'integer', 'S8a: Can make decisions about daily activities (0–4)',          TRUE),
  ('vides_adult_assessments', 'opt_selfdir_major_life_choices', 'Make Major Life Choices',         'integer', 'S8b: Can make major life choices (0–4)',                        TRUE),
  ('vides_adult_assessments', 'opt_selfdir_social_skills',      'Social Skills',                   'integer', 'S8c: Has appropriate social skills (0–4)',                      TRUE),
  ('vides_adult_assessments', 'opt_selfdir_coping_skills',      'Coping Skills',                   'integer', 'S8d: Has adequate coping skills (0–4)',                         TRUE),
  ('vides_adult_assessments', 'opt_selfdir_manage_finances',    'Manage Finances',                 'integer', 'S8e: Can manage personal finances (0–4)',                       TRUE),
  ('vides_adult_assessments', 'opt_selfdir_community_engage',   'Community Engagement',            'integer', 'S8f: Engages in community activities (0–4)',                    TRUE),
  ('vides_adult_assessments', 'opt_selfdir_job_school_ready',   'Job / School Readiness',          'integer', 'S8g: Ready for job or school participation (0–4)',              TRUE),
  ('vides_adult_assessments', 'opt_selfdir_vocational_pref',    'Vocational Preferences',          'integer', 'S8h: Has identifiable vocational preferences (0–4)',            TRUE),
  ('vides_adult_assessments', 'opt_selfdir_self_protection',    'Self-Protection',                 'integer', 'S8i: Can protect self from exploitation (0–4)',                 TRUE),
  ('vides_adult_assessments', 'opt_selfdir_met',                'Self Direction — Section Met',    'integer', 'S8nc: Section 8 eligibility criteria met (null/0/1)',            TRUE)
ON CONFLICT (pryzma_table, pryzma_column) DO NOTHING;


-- ───────────────────────────────────────────────────────────────────────────
-- PART 1B: ehr_field_mappings — VIDES Adult (NextGen tls_va_vides_adult_)
-- ───────────────────────────────────────────────────────────────────────────
-- source_type='form' = data arrives via Mirth Connect from NextGen form template
-- source_column = NextGen column name in tls_va_vides_adult_ (same as pryzma_column)

INSERT INTO ehr_field_mappings
  (field_catalog_id, ehr_system, source_type, source_field_name, source_table, source_column, transform_type)
SELECT
  fc.id,
  'NextGen',
  'form',
  fc.pryzma_column,
  'NextGen > VIDES Adult Assessment Form (tls_va_vides_adult_)',
  fc.pryzma_column,
  'direct'
FROM field_catalog fc
WHERE fc.pryzma_table = 'vides_adult_assessments'
  AND fc.active = TRUE
ON CONFLICT (field_catalog_id, ehr_system, source_type) DO NOTHING;


-- ───────────────────────────────────────────────────────────────────────────
-- PART 1C: agency_field_mappings — VIDES Adult → WaMS JSON (target_format='vides_json')
-- ───────────────────────────────────────────────────────────────────────────
-- target_segment = WaMS section name (used as grouping label in UI)
-- target_field   = WaMS JSON q_* key
-- target_position = sequential sort within section

INSERT INTO agency_field_mappings
  (field_catalog_id, agency_id, target_format, target_segment, target_field, target_position, required_by_agency, notes)
VALUES
  -- Assessment Header
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_face_to_face'),
   1, 'vides_json', 'Assessment Header', 'q_0h', 1, TRUE, 'Face-to-face indicator'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_overall_eligibility'),
   1, 'vides_json', 'Assessment Header', 'q_0i', 2, TRUE, 'Overall eligibility determination'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='assessment_date'),
   1, 'vides_json', 'Assessment Header', 'q_0e', 3, TRUE, 'Assessment completion date (yyyymmdd)'),

  -- Section 1: Health Supports
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_hs_med_admin'),
   1, 'vides_json', 'S1: Health Supports', 'q_1a', 1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_hs_skilled_nursing_care'),
   1, 'vides_json', 'S1: Health Supports', 'q_1b', 2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_hs_seizure_monitoring'),
   1, 'vides_json', 'S1: Health Supports', 'q_1c', 3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_hs_learn_rx_regimen'),
   1, 'vides_json', 'S1: Health Supports', 'q_1d', 4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_hs_chronic_care_mgmt'),
   1, 'vides_json', 'S1: Health Supports', 'q_1e', 5, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_hs_otpt_adl_supports'),
   1, 'vides_json', 'S1: Health Supports', 'q_1f', 6, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_hs_choke_protocol'),
   1, 'vides_json', 'S1: Health Supports', 'q_1g', 7, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_hs_adaptive_equip_support'),
   1, 'vides_json', 'S1: Health Supports', 'q_1h', 8, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_hs_dx_nutrition_concerns'),
   1, 'vides_json', 'S1: Health Supports', 'q_1i', 9, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_hs_met'),
   1, 'vides_json', 'S1: Health Supports', 'q_1nc', 10, FALSE, 'Section met indicator; null = not applicable'),

  -- Section 2: Communication
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_comm_share_info'),
   1, 'vides_json', 'S2: Communication', 'q_2a', 1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_comm_wants_needs'),
   1, 'vides_json', 'S2: Communication', 'q_2b', 2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_comm_simple_words'),
   1, 'vides_json', 'S2: Communication', 'q_2c', 3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_comm_use_appropriate_names'),
   1, 'vides_json', 'S2: Communication', 'q_2d', 4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_comm_understand_simple'),
   1, 'vides_json', 'S2: Communication', 'q_2e', 5, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_comm_initiate_convo'),
   1, 'vides_json', 'S2: Communication', 'q_2f', 6, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_comm_id_self_home_others'),
   1, 'vides_json', 'S2: Communication', 'q_2g1', 7, TRUE, 'Maps to q_2g1 (adult); child uses q_2g for standard + q_2g1 for age variant'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_comm_met'),
   1, 'vides_json', 'S2: Communication', 'q_2nc', 8, FALSE, 'Section met indicator'),

  -- Section 3: Task Learning Skills
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_learn_do_activities_5_mins'),
   1, 'vides_json', 'S3: Task Learning', 'q_3a', 1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_learn_do_task_no_remind'),
   1, 'vides_json', 'S3: Task Learning', 'q_3b', 2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_learn_tell_time'),
   1, 'vides_json', 'S3: Task Learning', 'q_3c', 3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_learn_count_objects'),
   1, 'vides_json', 'S3: Task Learning', 'q_3d', 4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_learn_add_subtract_digit'),
   1, 'vides_json', 'S3: Task Learning', 'q_3e', 5, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_learn_write_words'),
   1, 'vides_json', 'S3: Task Learning', 'q_3f', 6, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_learn_id_shape_size_color'),
   1, 'vides_json', 'S3: Task Learning', 'q_3g', 7, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_learn_id_things_in_comm'),
   1, 'vides_json', 'S3: Task Learning', 'q_3h', 8, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_learn_know_quantity'),
   1, 'vides_json', 'S3: Task Learning', 'q_3i', 9, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_learn_met'),
   1, 'vides_json', 'S3: Task Learning', 'q_3nc', 10, FALSE, 'Section met indicator'),

  -- Section 4: Personal / Self-Care
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_personal_hygiene'),
   1, 'vides_json', 'S4: Personal / Self-Care', 'q_4a1', 1, TRUE, 'Maps to q_4a1 (hygiene); child adds q_4a for ages 3-5'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_personal_dining'),
   1, 'vides_json', 'S4: Personal / Self-Care', 'q_4b', 2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_personal_bathing'),
   1, 'vides_json', 'S4: Personal / Self-Care', 'q_4c', 3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_personal_grooming'),
   1, 'vides_json', 'S4: Personal / Self-Care', 'q_4d', 4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_personal_met'),
   1, 'vides_json', 'S4: Personal / Self-Care', 'q_4nc', 5, FALSE, 'Section met indicator'),

  -- Section 5: Motor Skills
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_ms_move_safely'),
   1, 'vides_json', 'S5: Motor Skills', 'q_5a', 1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_ms_bed_in_out_mobility'),
   1, 'vides_json', 'S5: Motor Skills', 'q_5b', 2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_ms_bed_positioning'),
   1, 'vides_json', 'S5: Motor Skills', 'q_5c', 3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_ms_fine_motor_control'),
   1, 'vides_json', 'S5: Motor Skills', 'q_5d', 4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_ms_met'),
   1, 'vides_json', 'S5: Motor Skills', 'q_5nc', 5, FALSE, 'Section met indicator'),

  -- Section 6: Behavior
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_beh_harm_to_self'),
   1, 'vides_json', 'S6: Behavior', 'q_6a', 1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_beh_aggr_threat_others'),
   1, 'vides_json', 'S6: Behavior', 'q_6b', 2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_beh_aggr_property_destruct'),
   1, 'vides_json', 'S6: Behavior', 'q_6c', 3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_beh_inapp_public_behavior'),
   1, 'vides_json', 'S6: Behavior', 'q_6d', 4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_beh_met'),
   1, 'vides_json', 'S6: Behavior', 'q_6nc', 5, FALSE, 'Section met indicator; q_6e (fixed value) is pipeline-generated, not stored'),

  -- Section 7: Community Living Skills
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_livskl_prep_food'),
   1, 'vides_json', 'S7: Community Living', 'q_7a', 1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_livskl_housechores'),
   1, 'vides_json', 'S7: Community Living', 'q_7b', 2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_livskl_count_money'),
   1, 'vides_json', 'S7: Community Living', 'q_7c', 3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_livskl_use_phone'),
   1, 'vides_json', 'S7: Community Living', 'q_7d', 4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_livskl_recognize_danger'),
   1, 'vides_json', 'S7: Community Living', 'q_7e', 5, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_livskl_remain_in_community'),
   1, 'vides_json', 'S7: Community Living', 'q_7f', 6, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_livskl_minor_purchases'),
   1, 'vides_json', 'S7: Community Living', 'q_7g', 7, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_livskl_met'),
   1, 'vides_json', 'S7: Community Living', 'q_7nc', 8, FALSE, 'Section met indicator; child adds q_7c1 for ages 6-7'),

  -- Section 8: Self Direction Skills
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_selfdir_daily_decisions'),
   1, 'vides_json', 'S8: Self Direction', 'q_8a', 1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_selfdir_major_life_choices'),
   1, 'vides_json', 'S8: Self Direction', 'q_8b', 2, TRUE, 'Adult only; not in child assessment'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_selfdir_social_skills'),
   1, 'vides_json', 'S8: Self Direction', 'q_8c', 3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_selfdir_coping_skills'),
   1, 'vides_json', 'S8: Self Direction', 'q_8d', 4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_selfdir_manage_finances'),
   1, 'vides_json', 'S8: Self Direction', 'q_8e', 5, TRUE, 'Adult only; not in child assessment'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_selfdir_community_engage'),
   1, 'vides_json', 'S8: Self Direction', 'q_8f', 6, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_selfdir_job_school_ready'),
   1, 'vides_json', 'S8: Self Direction', 'q_8g', 7, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_selfdir_vocational_pref'),
   1, 'vides_json', 'S8: Self Direction', 'q_8h', 8, TRUE, 'Adult only; not in child assessment'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_selfdir_self_protection'),
   1, 'vides_json', 'S8: Self Direction', 'q_8i', 9, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_adult_assessments' AND pryzma_column='opt_selfdir_met'),
   1, 'vides_json', 'S8: Self Direction', 'q_8nc', 10, FALSE, 'Section met indicator')
ON CONFLICT (field_catalog_id, agency_id, target_format) DO NOTHING;


-- ───────────────────────────────────────────────────────────────────────────
-- PART 2A: field_catalog — VIDES Child (vides_child_assessments)
-- ───────────────────────────────────────────────────────────────────────────
-- Child uses ordinal naming: opt_cat{N}_{section}_question{N}_rating
-- cat1=hs, cat2=comm, cat3=tls, cat4=psc, cat5=ms, cat6=bh, cat7=cls, cat8=sds

INSERT INTO field_catalog
  (pryzma_table, pryzma_column, display_name, data_type, description, active)
VALUES
  -- Section 1: Health Supports (9 questions)
  ('vides_child_assessments', 'opt_cat1_hs_question1_rating', 'Medication Administration',      'integer', 'S1a: Needs support administering medications (0–4)',          TRUE),
  ('vides_child_assessments', 'opt_cat1_hs_question2_rating', 'Skilled Nursing Care',           'integer', 'S1b: Requires skilled nursing care (0–4)',                     TRUE),
  ('vides_child_assessments', 'opt_cat1_hs_question3_rating', 'Seizure Monitoring',             'integer', 'S1c: Needs seizure monitoring (0–4)',                          TRUE),
  ('vides_child_assessments', 'opt_cat1_hs_question4_rating', 'Learn Medication Regimen',       'integer', 'S1d: Needs help learning medication regimen (0–4)',            TRUE),
  ('vides_child_assessments', 'opt_cat1_hs_question5_rating', 'Chronic Care Management',        'integer', 'S1e: Needs chronic care management support (0–4)',             TRUE),
  ('vides_child_assessments', 'opt_cat1_hs_question6_rating', 'OT/PT ADL Supports',             'integer', 'S1f: Needs OT/PT for ADL supports (0–4)',                      TRUE),
  ('vides_child_assessments', 'opt_cat1_hs_question7_rating', 'Choke/Aspiration Protocol',      'integer', 'S1g: Requires choke/aspiration protocol (0–4)',                TRUE),
  ('vides_child_assessments', 'opt_cat1_hs_question8_rating', 'Adaptive Equipment Support',     'integer', 'S1h: Needs support with adaptive equipment (0–4)',             TRUE),
  ('vides_child_assessments', 'opt_cat1_hs_question9_rating', 'Nutrition Concerns',             'integer', 'S1i: Has diagnosed nutrition concerns (0–4)',                  TRUE),
  ('vides_child_assessments', 'opt_cat1_hs_status',           'Health Supports — Section Met',  'integer', 'S1nc: Section 1 eligibility criteria met (null/0/1)',           TRUE),

  -- Section 2: Communication (8 questions; q_2g is child-specific, q_2g1 is age variant)
  ('vides_child_assessments', 'opt_cat2_comm_question1_rating', 'Share Information',             'integer', 'S2a: Ability to share information (0–4)',                      TRUE),
  ('vides_child_assessments', 'opt_cat2_comm_question2_rating', 'Express Wants and Needs',       'integer', 'S2b: Ability to express wants and needs (0–4)',                TRUE),
  ('vides_child_assessments', 'opt_cat2_comm_question3_rating', 'Use Simple Words/Signs',        'integer', 'S2c: Uses simple words or signs (0–4)',                        TRUE),
  ('vides_child_assessments', 'opt_cat2_comm_question4_rating', 'Use Appropriate Names',         'integer', 'S2d: Uses appropriate names for people/places (0–4)',          TRUE),
  ('vides_child_assessments', 'opt_cat2_comm_question5_rating', 'Understand Simple Directions',  'integer', 'S2e: Understands simple directions (0–4)',                     TRUE),
  ('vides_child_assessments', 'opt_cat2_comm_question6_rating', 'Initiate Conversation',         'integer', 'S2f: Initiates conversation (0–4)',                            TRUE),
  ('vides_child_assessments', 'opt_cat2_comm_question7_rating', 'ID Self, Home, Others (Base)',  'integer', 'S2g: Can identify self, home, others — base question (0–4)',   TRUE),
  ('vides_child_assessments', 'opt_cat2_comm_question8_rating', 'ID Self, Home, Others (Variant)','integer','S2g1: Age-specific variant of q_2g (0–4)',                     TRUE),
  ('vides_child_assessments', 'opt_cat2_comm_status',           'Communication — Section Met',   'integer', 'S2nc: Section 2 eligibility criteria met (null/0/1)',           TRUE),

  -- Section 3: Task Learning Skills (10 questions; q_3c1 is age 6-9 variant)
  ('vides_child_assessments', 'opt_cat3_tls_question1_rating',  'Sustain Activity 5 Minutes',    'integer', 'S3a: Can do activities for at least 5 minutes (0–4)',          TRUE),
  ('vides_child_assessments', 'opt_cat3_tls_question2_rating',  'Complete Task Without Reminders','integer', 'S3b: Completes a task without reminders (0–4)',               TRUE),
  ('vides_child_assessments', 'opt_cat3_tls_question3_rating',  'Tell Time (Base)',               'integer', 'S3c: Can tell time — base question (0–4)',                     TRUE),
  ('vides_child_assessments', 'opt_cat3_tls_question4_rating',  'Tell Time (Ages 6-9 Variant)',   'integer', 'S3c1: Age-specific variant of tell-time question (0–4)',       TRUE),
  ('vides_child_assessments', 'opt_cat3_tls_question5_rating',  'Count Objects',                 'integer', 'S3d: Can count objects (0–4)',                                 TRUE),
  ('vides_child_assessments', 'opt_cat3_tls_question6_rating',  'Add/Subtract Single Digits',    'integer', 'S3e: Can add/subtract single digit numbers (0–4)',             TRUE),
  ('vides_child_assessments', 'opt_cat3_tls_question7_rating',  'Write Words',                   'integer', 'S3f: Can write words (0–4)',                                   TRUE),
  ('vides_child_assessments', 'opt_cat3_tls_question8_rating',  'ID Shape/Size/Color',           'integer', 'S3g: Can identify shapes, sizes, and colors (0–4)',            TRUE),
  ('vides_child_assessments', 'opt_cat3_tls_question9_rating',  'ID Things in Community',        'integer', 'S3h: Can identify things in the community (0–4)',              TRUE),
  ('vides_child_assessments', 'opt_cat3_tls_question10_rating', 'Understand Quantity',           'integer', 'S3i: Understands the concept of quantity (0–4)',               TRUE),
  ('vides_child_assessments', 'opt_cat3_tls_status',            'Task Learning — Section Met',   'integer', 'S3nc: Section 3 eligibility criteria met (null/0/1)',           TRUE),

  -- Section 4: Personal / Self-Care (5 questions; q_4a is ages 3-5 only)
  ('vides_child_assessments', 'opt_cat4_psc_question1_rating',  'Personal Hygiene (Base)',       'integer', 'S4a1: Needs support with personal hygiene (0–4)',              TRUE),
  ('vides_child_assessments', 'opt_cat4_psc_question2_rating',  'Personal Hygiene (Ages 3-5)',   'integer', 'S4a: Age-specific hygiene question for children 3-5 (0–4)',    TRUE),
  ('vides_child_assessments', 'opt_cat4_psc_question3_rating',  'Dining / Eating',               'integer', 'S4b: Needs support with dining/eating (0–4)',                  TRUE),
  ('vides_child_assessments', 'opt_cat4_psc_question4_rating',  'Bathing',                       'integer', 'S4c: Needs support with bathing (0–4)',                        TRUE),
  ('vides_child_assessments', 'opt_cat4_psc_question5_rating',  'Grooming',                      'integer', 'S4d: Needs support with grooming (0–4)',                       TRUE),
  ('vides_child_assessments', 'opt_cat4_psc_status',            'Personal Self-Care — Section Met','integer','S4nc: Section 4 eligibility criteria met (null/0/1)',          TRUE),

  -- Section 5: Motor Skills (4 questions)
  ('vides_child_assessments', 'opt_cat5_ms_question1_rating',   'Move Safely',                   'integer', 'S5a: Can move about safely in environment (0–4)',              TRUE),
  ('vides_child_assessments', 'opt_cat5_ms_question2_rating',   'Bed In/Out Mobility',           'integer', 'S5b: Can get in/out of bed independently (0–4)',               TRUE),
  ('vides_child_assessments', 'opt_cat5_ms_question3_rating',   'Bed Positioning',               'integer', 'S5c: Requires bed positioning support (0–4)',                  TRUE),
  ('vides_child_assessments', 'opt_cat5_ms_question4_rating',   'Fine Motor Control',            'integer', 'S5d: Has adequate fine motor control (0–4)',                   TRUE),
  ('vides_child_assessments', 'opt_cat5_ms_status',             'Motor Skills — Section Met',    'integer', 'S5nc: Section 5 eligibility criteria met (null/0/1)',           TRUE),

  -- Section 6: Behavior (5 questions)
  ('vides_child_assessments', 'opt_cat6_bh_question1_rating',   'Harm to Self',                  'integer', 'S6a: Exhibits behavior harmful to self (0–4)',                 TRUE),
  ('vides_child_assessments', 'opt_cat6_bh_question2_rating',   'Aggression / Threats to Others','integer', 'S6b: Exhibits aggression or threats toward others (0–4)',      TRUE),
  ('vides_child_assessments', 'opt_cat6_bh_question3_rating',   'Property Destruction',          'integer', 'S6c: Exhibits property destruction behavior (0–4)',            TRUE),
  ('vides_child_assessments', 'opt_cat6_bh_question4_rating',   'Inappropriate Public Behavior', 'integer', 'S6d: Exhibits inappropriate behavior in public (0–4)',         TRUE),
  ('vides_child_assessments', 'opt_cat6_bh_question5_rating',   'Other Challenging Behavior',    'integer', 'S6e: Other challenging behaviors (0–4)',                       TRUE),
  ('vides_child_assessments', 'opt_cat6_bh_status',             'Behavior — Section Met',        'integer', 'S6nc: Section 6 eligibility criteria met (null/0/1)',           TRUE),

  -- Section 7: Community Living Skills (8 questions; q_7c1 is ages 6-7 variant)
  ('vides_child_assessments', 'opt_cat7_cls_question1_rating',  'Prepare Food',                  'integer', 'S7a: Can prepare food independently (0–4)',                    TRUE),
  ('vides_child_assessments', 'opt_cat7_cls_question2_rating',  'Household Chores',              'integer', 'S7b: Can perform household chores (0–4)',                      TRUE),
  ('vides_child_assessments', 'opt_cat7_cls_question3_rating',  'Count / Handle Money',          'integer', 'S7c: Can count and handle money (0–4)',                        TRUE),
  ('vides_child_assessments', 'opt_cat7_cls_question4_rating',  'Count / Handle Money (Ages 6-7)','integer','S7c1: Age-specific money question for ages 6-7 (0–4)',         TRUE),
  ('vides_child_assessments', 'opt_cat7_cls_question5_rating',  'Use Telephone',                 'integer', 'S7d: Can use telephone independently (0–4)',                   TRUE),
  ('vides_child_assessments', 'opt_cat7_cls_question6_rating',  'Recognize Danger',              'integer', 'S7e: Can recognize dangerous situations (0–4)',                TRUE),
  ('vides_child_assessments', 'opt_cat7_cls_question7_rating',  'Remain Safely in Community',    'integer', 'S7f: Can remain safely in the community (0–4)',                TRUE),
  ('vides_child_assessments', 'opt_cat7_cls_question8_rating',  'Make Minor Purchases',          'integer', 'S7g: Can make minor purchases independently (0–4)',            TRUE),
  ('vides_child_assessments', 'opt_cat7_cls_status',            'Community Living — Section Met','integer', 'S7nc: Section 7 eligibility criteria met (null/0/1)',           TRUE),

  -- Section 8: Self Direction Skills (6 questions — child subset of adult)
  ('vides_child_assessments', 'opt_cat8_sds_question1_rating',  'Make Daily Decisions',          'integer', 'S8a: Can make decisions about daily activities (0–4)',         TRUE),
  ('vides_child_assessments', 'opt_cat8_sds_question2_rating',  'Social Skills',                 'integer', 'S8c: Has appropriate social skills (0–4)',                     TRUE),
  ('vides_child_assessments', 'opt_cat8_sds_question3_rating',  'Coping Skills',                 'integer', 'S8d: Has adequate coping skills (0–4)',                        TRUE),
  ('vides_child_assessments', 'opt_cat8_sds_question4_rating',  'Community Engagement',          'integer', 'S8f: Engages in community activities (0–4)',                   TRUE),
  ('vides_child_assessments', 'opt_cat8_sds_question5_rating',  'Job / School Readiness',        'integer', 'S8g: Ready for job or school participation (0–4)',             TRUE),
  ('vides_child_assessments', 'opt_cat8_sds_question6_rating',  'Self-Protection',               'integer', 'S8i: Can protect self from exploitation (0–4)',                TRUE),
  ('vides_child_assessments', 'opt_cat8_sds_status',            'Self Direction — Section Met',  'integer', 'S8nc: Section 8 eligibility criteria met (null/0/1)',           TRUE)
ON CONFLICT (pryzma_table, pryzma_column) DO NOTHING;


-- ───────────────────────────────────────────────────────────────────────────
-- PART 2B: ehr_field_mappings — VIDES Child (NextGen tls_va_vides_child_)
-- ───────────────────────────────────────────────────────────────────────────

INSERT INTO ehr_field_mappings
  (field_catalog_id, ehr_system, source_type, source_field_name, source_table, source_column, transform_type)
SELECT
  fc.id,
  'NextGen',
  'form',
  fc.pryzma_column,
  'NextGen > VIDES Child Assessment Form (tls_va_vides_child_)',
  fc.pryzma_column,
  'direct'
FROM field_catalog fc
WHERE fc.pryzma_table = 'vides_child_assessments'
  AND fc.active = TRUE
ON CONFLICT (field_catalog_id, ehr_system, source_type) DO NOTHING;


-- ───────────────────────────────────────────────────────────────────────────
-- PART 2C: agency_field_mappings — VIDES Child → WaMS JSON (target_format='vides_json')
-- ───────────────────────────────────────────────────────────────────────────

INSERT INTO agency_field_mappings
  (field_catalog_id, agency_id, target_format, target_segment, target_field, target_position, required_by_agency, notes)
VALUES
  -- Section 1: Health Supports
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat1_hs_question1_rating'), 1, 'vides_json', 'S1: Health Supports', 'q_1a', 1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat1_hs_question2_rating'), 1, 'vides_json', 'S1: Health Supports', 'q_1b', 2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat1_hs_question3_rating'), 1, 'vides_json', 'S1: Health Supports', 'q_1c', 3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat1_hs_question4_rating'), 1, 'vides_json', 'S1: Health Supports', 'q_1d', 4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat1_hs_question5_rating'), 1, 'vides_json', 'S1: Health Supports', 'q_1e', 5, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat1_hs_question6_rating'), 1, 'vides_json', 'S1: Health Supports', 'q_1f', 6, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat1_hs_question7_rating'), 1, 'vides_json', 'S1: Health Supports', 'q_1g', 7, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat1_hs_question8_rating'), 1, 'vides_json', 'S1: Health Supports', 'q_1h', 8, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat1_hs_question9_rating'), 1, 'vides_json', 'S1: Health Supports', 'q_1i', 9, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat1_hs_status'),           1, 'vides_json', 'S1: Health Supports', 'q_1nc', 10, FALSE, 'Section met indicator'),

  -- Section 2: Communication
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat2_comm_question1_rating'), 1, 'vides_json', 'S2: Communication', 'q_2a', 1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat2_comm_question2_rating'), 1, 'vides_json', 'S2: Communication', 'q_2b', 2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat2_comm_question3_rating'), 1, 'vides_json', 'S2: Communication', 'q_2c', 3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat2_comm_question4_rating'), 1, 'vides_json', 'S2: Communication', 'q_2d', 4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat2_comm_question5_rating'), 1, 'vides_json', 'S2: Communication', 'q_2e', 5, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat2_comm_question6_rating'), 1, 'vides_json', 'S2: Communication', 'q_2f', 6, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat2_comm_question7_rating'), 1, 'vides_json', 'S2: Communication', 'q_2g',  7, TRUE, 'Child-specific base question'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat2_comm_question8_rating'), 1, 'vides_json', 'S2: Communication', 'q_2g1', 8, TRUE, 'Child age-specific variant'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat2_comm_status'),           1, 'vides_json', 'S2: Communication', 'q_2nc', 9, FALSE, 'Section met indicator'),

  -- Section 3: Task Learning Skills
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat3_tls_question1_rating'),  1, 'vides_json', 'S3: Task Learning', 'q_3a',  1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat3_tls_question2_rating'),  1, 'vides_json', 'S3: Task Learning', 'q_3b',  2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat3_tls_question3_rating'),  1, 'vides_json', 'S3: Task Learning', 'q_3c',  3, TRUE, 'Base tell-time question'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat3_tls_question4_rating'),  1, 'vides_json', 'S3: Task Learning', 'q_3c1', 4, TRUE, 'Ages 6-9 variant'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat3_tls_question5_rating'),  1, 'vides_json', 'S3: Task Learning', 'q_3d',  5, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat3_tls_question6_rating'),  1, 'vides_json', 'S3: Task Learning', 'q_3e',  6, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat3_tls_question7_rating'),  1, 'vides_json', 'S3: Task Learning', 'q_3f',  7, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat3_tls_question8_rating'),  1, 'vides_json', 'S3: Task Learning', 'q_3g',  8, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat3_tls_question9_rating'),  1, 'vides_json', 'S3: Task Learning', 'q_3h',  9, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat3_tls_question10_rating'), 1, 'vides_json', 'S3: Task Learning', 'q_3i', 10, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat3_tls_status'),            1, 'vides_json', 'S3: Task Learning', 'q_3nc',11, FALSE, 'Section met indicator'),

  -- Section 4: Personal / Self-Care
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat4_psc_question1_rating'), 1, 'vides_json', 'S4: Personal / Self-Care', 'q_4a1', 1, TRUE, 'Base hygiene question'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat4_psc_question2_rating'), 1, 'vides_json', 'S4: Personal / Self-Care', 'q_4a',  2, TRUE, 'Child-specific: ages 3-5'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat4_psc_question3_rating'), 1, 'vides_json', 'S4: Personal / Self-Care', 'q_4b',  3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat4_psc_question4_rating'), 1, 'vides_json', 'S4: Personal / Self-Care', 'q_4c',  4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat4_psc_question5_rating'), 1, 'vides_json', 'S4: Personal / Self-Care', 'q_4d',  5, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat4_psc_status'),           1, 'vides_json', 'S4: Personal / Self-Care', 'q_4nc', 6, FALSE, 'Section met indicator'),

  -- Section 5: Motor Skills
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat5_ms_question1_rating'), 1, 'vides_json', 'S5: Motor Skills', 'q_5a',  1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat5_ms_question2_rating'), 1, 'vides_json', 'S5: Motor Skills', 'q_5b',  2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat5_ms_question3_rating'), 1, 'vides_json', 'S5: Motor Skills', 'q_5c',  3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat5_ms_question4_rating'), 1, 'vides_json', 'S5: Motor Skills', 'q_5d',  4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat5_ms_status'),           1, 'vides_json', 'S5: Motor Skills', 'q_5nc', 5, FALSE, 'Section met indicator'),

  -- Section 6: Behavior
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat6_bh_question1_rating'), 1, 'vides_json', 'S6: Behavior', 'q_6a',  1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat6_bh_question2_rating'), 1, 'vides_json', 'S6: Behavior', 'q_6b',  2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat6_bh_question3_rating'), 1, 'vides_json', 'S6: Behavior', 'q_6c',  3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat6_bh_question4_rating'), 1, 'vides_json', 'S6: Behavior', 'q_6d',  4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat6_bh_question5_rating'), 1, 'vides_json', 'S6: Behavior', 'q_6e',  5, TRUE, 'Child has q_6e; adult q_6e is pipeline-generated'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat6_bh_status'),           1, 'vides_json', 'S6: Behavior', 'q_6nc', 6, FALSE, 'Section met indicator'),

  -- Section 7: Community Living Skills
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat7_cls_question1_rating'), 1, 'vides_json', 'S7: Community Living', 'q_7a',  1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat7_cls_question2_rating'), 1, 'vides_json', 'S7: Community Living', 'q_7b',  2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat7_cls_question3_rating'), 1, 'vides_json', 'S7: Community Living', 'q_7c',  3, TRUE, 'Base money question'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat7_cls_question4_rating'), 1, 'vides_json', 'S7: Community Living', 'q_7c1', 4, TRUE, 'Child-specific: ages 6-7'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat7_cls_question5_rating'), 1, 'vides_json', 'S7: Community Living', 'q_7d',  5, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat7_cls_question6_rating'), 1, 'vides_json', 'S7: Community Living', 'q_7e',  6, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat7_cls_question7_rating'), 1, 'vides_json', 'S7: Community Living', 'q_7f',  7, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat7_cls_question8_rating'), 1, 'vides_json', 'S7: Community Living', 'q_7g',  8, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat7_cls_status'),           1, 'vides_json', 'S7: Community Living', 'q_7nc', 9, FALSE, 'Section met indicator'),

  -- Section 8: Self Direction Skills (child subset: a, c, d, f, g, i only)
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat8_sds_question1_rating'), 1, 'vides_json', 'S8: Self Direction', 'q_8a',  1, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat8_sds_question2_rating'), 1, 'vides_json', 'S8: Self Direction', 'q_8c',  2, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat8_sds_question3_rating'), 1, 'vides_json', 'S8: Self Direction', 'q_8d',  3, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat8_sds_question4_rating'), 1, 'vides_json', 'S8: Self Direction', 'q_8f',  4, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat8_sds_question5_rating'), 1, 'vides_json', 'S8: Self Direction', 'q_8g',  5, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat8_sds_question6_rating'), 1, 'vides_json', 'S8: Self Direction', 'q_8i',  6, TRUE, NULL),
  ((SELECT id FROM field_catalog WHERE pryzma_table='vides_child_assessments' AND pryzma_column='opt_cat8_sds_status'),           1, 'vides_json', 'S8: Self Direction', 'q_8nc', 7, FALSE, 'Section met indicator')
ON CONFLICT (field_catalog_id, agency_id, target_format) DO NOTHING;


-- ───────────────────────────────────────────────────────────────────────────
-- PART 3A: field_catalog — ADT Key Fields (patients / patient_visits / zaa_segments)
-- NextGen source locations TBD — ehr_field_mappings intentionally omitted for now.
-- ───────────────────────────────────────────────────────────────────────────

INSERT INTO field_catalog
  (pryzma_table, pryzma_column, display_name, data_type, hl7_segment, code_table_name, validation_key, description, active)
VALUES
  -- patients — demographic core
  ('patients', 'consumer_id',           'Consumer ID',              'text',    'PID', NULL,             NULL,              'DBHDS consumer identifier (PID-3.1)', TRUE),
  ('patients', 'first_name',            'First Name',               'text',    'PID', NULL,             NULL,              'Patient first name (PID-5.2)', TRUE),
  ('patients', 'last_name',             'Last Name',                'text',    'PID', NULL,             NULL,              'Patient last name (PID-5.1)', TRUE),
  ('patients', 'middle_name',           'Middle Name',              'text',    'PID', NULL,             NULL,              'Patient middle name / initial (PID-5.3)', TRUE),
  ('patients', 'date_of_birth',         'Date of Birth',            'date',    'PID', NULL,             'dob',             'Patient DOB in YYYYMMDD format (PID-7)', TRUE),
  ('patients', 'gender_code',           'Gender',                   'text',    'PID', 'gender',         'gender',          'DBHDS gender code e.g. 01A=Male (PID-8)', TRUE),
  ('patients', 'ssn',                   'Social Security Number',   'text',    'PID', NULL,             NULL,              'Patient SSN (PID-19)', TRUE),
  ('patients', 'zip_code',              'ZIP Code',                 'text',    'PID', NULL,             'zip',             'Patient ZIP code (PID-11.5)', TRUE),
  ('patients', 'county_fips',           'County FIPS Code',         'text',    'PID', NULL,             NULL,              'County FIPS code (PID-11.9)', TRUE),
  ('patients', 'race_code',             'Race',                     'text',    'PID', 'race',           'race',            'DBHDS race code e.g. 01A=White (PID-10)', TRUE),
  ('patients', 'hispanic_origin_code',  'Hispanic Origin',          'text',    'PID', 'hispanic_origin','hispanic_origin', 'Hispanic/Latino origin indicator (PID-22)', TRUE),

  -- patient_visits — episode data
  ('patient_visits', 'admission_date',          'Admission Date',         'date',    'PV1', NULL,                    NULL,              'Episode admission date YYYYMMDD (PV1-44)', TRUE),
  ('patient_visits', 'discharge_date',          'Discharge Date',         'date',    'PV1', NULL,                    NULL,              'Episode discharge date YYYYMMDD (PV1-45)', TRUE),
  ('patient_visits', 'service_type_code',       'Service Type',           'text',    'PV1', 'service_type',          NULL,              'Type of service (PV1-10)', TRUE),
  ('patient_visits', 'patient_class_code',      'Patient Class',          'text',    'PV1', 'patient_class',         NULL,              'Patient class / visit type (PV1-2)', TRUE),

  -- zaa_segments — behavioral health extension
  ('zaa_segments', 'referral_source_code',      'Referral Source',        'text',    'ZAA', 'referral_source',       'referral_source', 'Source of referral (ZAA.8)', TRUE),
  ('zaa_segments', 'employment_status',         'Employment Status',      'text',    'ZAA', 'employment',            'employment',      'Employment status code (ZAA.12)', TRUE),
  ('zaa_segments', 'drug_type_primary',         'Primary Drug Type',      'text',    'ZAA', 'drug_type',             'primary_drug',    'Primary substance of abuse (ZAA.7)', TRUE),
  ('zaa_segments', 'drug_type_secondary',       'Secondary Drug Type',    'text',    'ZAA', 'drug_type',             NULL,              'Secondary substance of abuse (ZAA.8)', TRUE),
  ('zaa_segments', 'smi_sed_status',            'SMI/SED Status',         'text',    'ZAA', 'smi_sed',               'smi_sed',         'Serious Mental Illness / SED indicator (ZAA.9)', TRUE),
  ('zaa_segments', 'pregnant_status',           'Pregnant Status',        'text',    'ZAA', 'pregnant',              'pregnant',        'Pregnancy status at admission (ZAA.10)', TRUE),
  ('zaa_segments', 'living_arrangement_code',   'Living Arrangement',     'text',    'ZAA', 'living_arrangement',    NULL,              'Living situation at admission (ZAA.13)', TRUE),
  ('zaa_segments', 'income_code',               'Income / Poverty Level', 'text',    'ZAA', 'income',                NULL,              'Income / poverty level indicator (ZAA.14)', TRUE),
  ('zaa_segments', 'veteran_status',            'Veteran Status',         'text',    'ZAA', 'veteran',               NULL,              'Military veteran status (ZAA.15)', TRUE),
  ('zaa_segments', 'discharge_reason_code',     'Discharge Reason',       'text',    'ZAA', 'discharge_reason',      NULL,              'Reason for discharge (ZAA.22)', TRUE)
ON CONFLICT (pryzma_table, pryzma_column) DO NOTHING;


-- ───────────────────────────────────────────────────────────────────────────
-- PART 3B: agency_field_mappings — ADT → HL7 v2.8 (target_format='hl7_v28')
-- ───────────────────────────────────────────────────────────────────────────

INSERT INTO agency_field_mappings
  (field_catalog_id, agency_id, target_format, target_segment, target_field, target_position, required_by_agency, notes)
VALUES
  -- PID segment
  ((SELECT id FROM field_catalog WHERE pryzma_table='patients' AND pryzma_column='consumer_id'),
   1, 'hl7_v28', 'PID', 'PID-3.1', 3, TRUE,  'CX.1 — Patient identifier'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patients' AND pryzma_column='last_name'),
   1, 'hl7_v28', 'PID', 'PID-5.1', 5, TRUE,  'XPN.1 — Family name'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patients' AND pryzma_column='first_name'),
   1, 'hl7_v28', 'PID', 'PID-5.2', 5, TRUE,  'XPN.2 — Given name'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patients' AND pryzma_column='middle_name'),
   1, 'hl7_v28', 'PID', 'PID-5.3', 5, FALSE, 'XPN.3 — Middle initial/name'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patients' AND pryzma_column='date_of_birth'),
   1, 'hl7_v28', 'PID', 'PID-7',   7, TRUE,  'Date of birth YYYYMMDD'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patients' AND pryzma_column='gender_code'),
   1, 'hl7_v28', 'PID', 'PID-8',   8, TRUE,  'DBHDS coded gender value'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patients' AND pryzma_column='race_code'),
   1, 'hl7_v28', 'PID', 'PID-10',  10, TRUE, 'DBHDS coded race value'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patients' AND pryzma_column='zip_code'),
   1, 'hl7_v28', 'PID', 'PID-11.5', 11, TRUE, 'XAD.5 — ZIP/postal code'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patients' AND pryzma_column='county_fips'),
   1, 'hl7_v28', 'PID', 'PID-11.9', 11, TRUE, 'XAD.9 — County/parish FIPS'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patients' AND pryzma_column='ssn'),
   1, 'hl7_v28', 'PID', 'PID-19',  19, FALSE, 'Patient SSN — when available'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patients' AND pryzma_column='hispanic_origin_code'),
   1, 'hl7_v28', 'PID', 'PID-22',  22, TRUE,  'Hispanic origin indicator'),

  -- PV1 segment
  ((SELECT id FROM field_catalog WHERE pryzma_table='patient_visits' AND pryzma_column='patient_class_code'),
   1, 'hl7_v28', 'PV1', 'PV1-2',  2, TRUE,  'Patient class code'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patient_visits' AND pryzma_column='service_type_code'),
   1, 'hl7_v28', 'PV1', 'PV1-10', 10, TRUE, 'Service type code'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patient_visits' AND pryzma_column='admission_date'),
   1, 'hl7_v28', 'PV1', 'PV1-44', 44, TRUE,  'Admit date/time YYYYMMDD'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='patient_visits' AND pryzma_column='discharge_date'),
   1, 'hl7_v28', 'PV1', 'PV1-45', 45, FALSE, 'Discharge date/time YYYYMMDD'),

  -- ZAA segment
  ((SELECT id FROM field_catalog WHERE pryzma_table='zaa_segments' AND pryzma_column='drug_type_primary'),
   1, 'hl7_v28', 'ZAA', 'ZAA.7',  7, TRUE,  'Primary substance of abuse'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='zaa_segments' AND pryzma_column='drug_type_secondary'),
   1, 'hl7_v28', 'ZAA', 'ZAA.8',  8, FALSE, 'Secondary substance (96A if N/A)'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='zaa_segments' AND pryzma_column='smi_sed_status'),
   1, 'hl7_v28', 'ZAA', 'ZAA.9',  9, TRUE,  'Serious Mental Illness / SED status'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='zaa_segments' AND pryzma_column='pregnant_status'),
   1, 'hl7_v28', 'ZAA', 'ZAA.10', 10, TRUE,  'Pregnancy status'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='zaa_segments' AND pryzma_column='referral_source_code'),
   1, 'hl7_v28', 'ZAA', 'ZAA.8',  8, TRUE,  'Source of referral'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='zaa_segments' AND pryzma_column='employment_status'),
   1, 'hl7_v28', 'ZAA', 'ZAA.12', 12, TRUE, 'Employment status'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='zaa_segments' AND pryzma_column='living_arrangement_code'),
   1, 'hl7_v28', 'ZAA', 'ZAA.13', 13, FALSE, 'Living arrangement'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='zaa_segments' AND pryzma_column='income_code'),
   1, 'hl7_v28', 'ZAA', 'ZAA.14', 14, FALSE, 'Income level'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='zaa_segments' AND pryzma_column='veteran_status'),
   1, 'hl7_v28', 'ZAA', 'ZAA.15', 15, FALSE, 'Veteran status'),
  ((SELECT id FROM field_catalog WHERE pryzma_table='zaa_segments' AND pryzma_column='discharge_reason_code'),
   1, 'hl7_v28', 'ZAA', 'ZAA.22', 22, FALSE, 'Discharge reason')
ON CONFLICT (field_catalog_id, agency_id, target_format) DO NOTHING;
