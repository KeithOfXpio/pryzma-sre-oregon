-- ============================================================================
-- NextGen SQL Server — Stored Procedure: pryzma_stage_vides
-- ============================================================================
--
-- Version  Date        Author          Change
-- -------  ----------  --------------  ----------------------------------------
-- 1.0      2026-04-28  Keith Clark   Initial — adult and child VIDES staging
--                                      for Mirth → Pryzma SRE ingest pipeline.
--                                      Infant section to be added when NextGen
--                                      completes tls_va_vides_infant_ build.
--
-- Owner:   Keith Clark, Xpio Health on behalf of NextGen
-- Target:  NextGen SQL Server (Fairfax-Falls Church CSB instance)
-- Schedule: SQL Server Agent — 06:00 and 18:00 daily (off-peak hours)
-- Manual:   EXEC dbo.pryzma_stage_vides
--
-- ─────────────────────────────────────────────────────────────────────────────
-- Purpose
-- ─────────────────────────────────────────────────────────────────────────────
-- Identifies VIDES assessments that are ready for Pryzma SRE ingest and writes
-- them to pryzma_vides_staging for the Mirth channel to forward.
--
-- Two conditions trigger staging:
--
--   NEW      enc_id is not yet in pryzma_vides_sync_log for this vides_type.
--            These are assessments the SRE has never seen.
--
--   VIOLATION  enc_id is already in pryzma_vides_sync_log but modify_timestamp
--              has advanced since the last staging run. Because NextGen locks
--              are permanent (e-signature = immutable record), this condition
--              should NEVER occur under normal EHR operations. If it does, a
--              direct database-level write bypassed NextGen application controls.
--              The SRE will flag these records as "EHR Lock Violation" and will
--              NOT overwrite the assessment data it already holds.
--
-- ─────────────────────────────────────────────────────────────────────────────
-- Lock gate
-- ─────────────────────────────────────────────────────────────────────────────
-- Only records where patient_encounters.locked_by IS NOT NULL are considered.
-- Clinicians e-sign (lock) an encounter when the VIDES assessment is complete
-- and reviewed. An unlocked encounter means the assessment is still in progress
-- and must not be staged. This makes the lock the authoritative "ready" signal.
--
-- ─────────────────────────────────────────────────────────────────────────────
-- Idempotency
-- ─────────────────────────────────────────────────────────────────────────────
-- Both the new and violation queries exclude enc_ids that already have a pending
-- row in pryzma_vides_staging. This prevents duplicate staging when Mirth is
-- behind (e.g., after a Mirth outage) and the SP runs again before Mirth has
-- cleared the backlog.
--
-- ─────────────────────────────────────────────────────────────────────────────
-- Temp tables
-- ─────────────────────────────────────────────────────────────────────────────
-- Candidate enc_ids are identified into temp tables first, then used for both
-- the staging INSERT and the sync_log INSERT/UPDATE. This avoids reading the
-- VIDES source tables twice with duplicate join logic.
--
-- ─────────────────────────────────────────────────────────────────────────────
-- Payload JSON structure
-- ─────────────────────────────────────────────────────────────────────────────
-- The payload is a flat JSON object. Prefixes disambiguate columns that share
-- names across joined tables (enc_*, ng_*). The SRE ingest endpoint maps these
-- directly to the vides_adult_assessments / vides_child_assessments columns.
--
--   vides_type, change_type                     routing meta
--   ng_person_id .. medicaid_number             patient demographics
--   ng_enc_id, enc_locked_by ..                 encounter identity and lock evidence
--   ng_enterprise_id .. ng_modify_timestamp_tz  assessment record identifiers
--   opt_*, chk_*, mem_*, txt_*, seldir_*        all VIDES assessment data columns
--
-- ─────────────────────────────────────────────────────────────────────────────
-- Verification required before first execution (marked TODO inline)
-- ─────────────────────────────────────────────────────────────────────────────
--   1. Person link column in tls_va_vides_adult_ and tls_va_vides_child_:
--      assumed [person_id] (UNIQUEIDENTIFIER). Confirm exact column name.
--   2. Modification tracking column in VIDES tables:
--      assumed [modified_by] and [modify_timestamp]. Confirm vs. [modify_by].
--   3. patient_encounters modification column:
--      assumed [modify_by] per existing SRE documentation. Confirm.
--   4. Medicaid insurance filter:
--      assumed Insurance.InsuranceType = 'Medicaid'. Confirm the exact
--      value used at Fairfax or substitute the appropriate filter expression.
--   5. locked_by data type in patient_encounters:
--      assumed INTEGER (FK to user_mstr.user_id). Adjust if VARCHAR.
-- ============================================================================

CREATE PROCEDURE [dbo].[pryzma_stage_vides]
AS
BEGIN
    SET NOCOUNT ON;


    -- =========================================================================
    -- ADULT — Stage new assessments
    -- =========================================================================

    -- Identify locked adult assessments the SRE has not yet received.
    -- Excluding enc_ids already pending in staging prevents duplicate delivery
    -- if Mirth has not yet processed the last SP run.
    SELECT
        tls_va_vides_adult_.enc_id,
        tls_va_vides_adult_.create_timestamp    AS create_ts,
        tls_va_vides_adult_.modify_timestamp    AS modify_ts
    INTO #new_adult
    FROM  [dbo].[tls_va_vides_adult_]
    INNER JOIN [dbo].[patient_encounters]
        ON [patient_encounters].[enc_id] = [tls_va_vides_adult_].[enc_id]
    WHERE
        [patient_encounters].[locked_by]        IS NOT NULL
        AND [patient_encounters].[lock_timestamp] IS NOT NULL
        AND [tls_va_vides_adult_].[enc_id] NOT IN (
            SELECT [pryzma_vides_sync_log].[enc_id]
            FROM   [dbo].[pryzma_vides_sync_log]
            WHERE  [pryzma_vides_sync_log].[vides_type] = 'adult'
        )
        AND [tls_va_vides_adult_].[enc_id] NOT IN (
            SELECT [pryzma_vides_staging].[enc_id]
            FROM   [dbo].[pryzma_vides_staging]
            WHERE  [pryzma_vides_staging].[vides_type] = 'adult'
              AND  [pryzma_vides_staging].[status]     = 'pending'
        );

    INSERT INTO [dbo].[pryzma_vides_staging]
        ([enc_id], [vides_type], [change_type], [payload])
    SELECT
        [tls_va_vides_adult_].[enc_id],
        'adult',
        'new',
        (SELECT
            -- Routing
            'adult'                                                     AS [vides_type],
            'new'                                                       AS [change_type],
            -- Patient demographics
            [tls_va_vides_adult_].[person_id]                          AS [ng_person_id],           -- TODO: verify column name
            [Person].[FirstName]                                        AS [first_name],
            [Person].[LastName]                                         AS [last_name],
            FORMAT([Person].[DateOfBirth], 'yyyy-MM-dd')                AS [date_of_birth],
            [Person].[SSN]                                              AS [ssn],
            [Person].[ConsumerID]                                       AS [consumer_id],
            [Addresses].[StreetAddress1]                                AS [street_address],
            [Addresses].[City]                                          AS [city],
            [Addresses].[State]                                         AS [state],
            [Addresses].[ZipCode]                                       AS [zip_code],
            [Addresses].[CountyFIPS]                                    AS [county_fips],
            [PhoneNumbers].[PhoneNumber]                                AS [phone],
            [pryzma_medicaid].[MedicaidNumber]                          AS [medicaid_number],
            -- Encounter identity and lock evidence
            [tls_va_vides_adult_].[enc_id]                             AS [ng_enc_id],
            [patient_encounters].[locked_by]                           AS [enc_locked_by],          -- INTEGER user_id — TODO: confirm type
            [patient_encounters].[lock_timestamp]                      AS [enc_lock_timestamp],
            [patient_encounters].[created_by]                          AS [enc_created_by],
            [patient_encounters].[create_timestamp]                    AS [enc_create_timestamp],
            [patient_encounters].[modify_by]                           AS [enc_modified_by],         -- TODO: confirm modify_by vs modified_by
            [patient_encounters].[modify_timestamp]                    AS [enc_modify_timestamp],
            -- Assessment record identifiers
            [tls_va_vides_adult_].[enterprise_id]                      AS [ng_enterprise_id],
            [tls_va_vides_adult_].[practice_id]                        AS [ng_practice_id],
            [tls_va_vides_adult_].[created_by]                         AS [ng_created_by],
            [tls_va_vides_adult_].[create_timestamp]                   AS [ng_create_timestamp],
            [tls_va_vides_adult_].[create_timestamp_tz]                AS [ng_create_timestamp_tz],
            [tls_va_vides_adult_].[modified_by]                        AS [ng_modified_by],          -- TODO: confirm modified_by vs modify_by
            [tls_va_vides_adult_].[modify_timestamp]                   AS [ng_modify_timestamp],
            [tls_va_vides_adult_].[modify_timestamp_tz]                AS [ng_modify_timestamp_tz],
            -- Assessment data — Health Supports
            [tls_va_vides_adult_].[opt_hs_med_admin],
            [tls_va_vides_adult_].[opt_hs_skilled_nursing_care],
            [tls_va_vides_adult_].[opt_hs_seizure_monitoring],
            [tls_va_vides_adult_].[opt_hs_learn_rx_regimen],
            [tls_va_vides_adult_].[opt_hs_chronic_care_mgmt],
            [tls_va_vides_adult_].[opt_hs_otpt_adl_supports],
            [tls_va_vides_adult_].[opt_hs_choke_protocol],
            [tls_va_vides_adult_].[opt_hs_adaptive_equip_support],
            [tls_va_vides_adult_].[opt_hs_dx_nutrition_concerns],
            [tls_va_vides_adult_].[mem_hs_comments],
            [tls_va_vides_adult_].[chk_hs_met],
            [tls_va_vides_adult_].[chk_hs_not_met],
            [tls_va_vides_adult_].[hs_q6_answer4_count],
            [tls_va_vides_adult_].[hs_q7_answer4_count],
            [tls_va_vides_adult_].[hs_q8_answer4_count],
            [tls_va_vides_adult_].[hs_q9_answer4_count],
            -- Assessment data — Communication
            [tls_va_vides_adult_].[opt_comm_share_info],
            [tls_va_vides_adult_].[opt_comm_wants_needs],
            [tls_va_vides_adult_].[comm_q2_answer],
            [tls_va_vides_adult_].[opt_comm_simple_words],
            [tls_va_vides_adult_].[comm_q3_answer],
            [tls_va_vides_adult_].[opt_comm_use_appropriate_names],
            [tls_va_vides_adult_].[comm_q4_answer],
            [tls_va_vides_adult_].[opt_comm_understand_simple],
            [tls_va_vides_adult_].[comm_q5_answer],
            [tls_va_vides_adult_].[opt_comm_initiate_convo],
            [tls_va_vides_adult_].[comm_q6_answer],
            [tls_va_vides_adult_].[opt_comm_id_self_home_others],
            [tls_va_vides_adult_].[comm_q7_answer],
            [tls_va_vides_adult_].[comm_answer_total],
            [tls_va_vides_adult_].[chk_comm_met],
            [tls_va_vides_adult_].[chk_comm_not_met],
            -- Assessment data — Task Learning Skills
            [tls_va_vides_adult_].[opt_learn_do_activities_5_mins],
            [tls_va_vides_adult_].[opt_learn_do_task_no_remind],
            [tls_va_vides_adult_].[learn_q2_answer],
            [tls_va_vides_adult_].[opt_learn_tell_time],
            [tls_va_vides_adult_].[learn_q3_answer],
            [tls_va_vides_adult_].[opt_learn_count_objects],
            [tls_va_vides_adult_].[learn_q4_answer],
            [tls_va_vides_adult_].[opt_learn_add_subtract_digit],
            [tls_va_vides_adult_].[learn_q5_answer],
            [tls_va_vides_adult_].[opt_learn_write_words],
            [tls_va_vides_adult_].[learn_q6_answer],
            [tls_va_vides_adult_].[opt_learn_id_shape_size_color],
            [tls_va_vides_adult_].[learn_q7_answer],
            [tls_va_vides_adult_].[opt_learn_id_things_in_comm],
            [tls_va_vides_adult_].[learn_q8_answer],
            [tls_va_vides_adult_].[opt_learn_know_quantity],
            [tls_va_vides_adult_].[learn_q9_answer],
            [tls_va_vides_adult_].[chk_learn_met],
            [tls_va_vides_adult_].[chk_learn_not_met],
            -- Assessment data — Personal / Self-Care
            [tls_va_vides_adult_].[opt_personal_hygiene],
            [tls_va_vides_adult_].[opt_personal_dining],
            [tls_va_vides_adult_].[personal_q2_answer],
            [tls_va_vides_adult_].[opt_personal_bathing],
            [tls_va_vides_adult_].[personal_q3_answer],
            [tls_va_vides_adult_].[opt_personal_grooming],
            [tls_va_vides_adult_].[personal_q4_answer],
            [tls_va_vides_adult_].[chk_personal_met],
            [tls_va_vides_adult_].[chk_personal_not_met],
            -- Assessment data — Motor Skills
            [tls_va_vides_adult_].[opt_ms_move_safely],
            [tls_va_vides_adult_].[opt_ms_bed_in_out_mobility],
            [tls_va_vides_adult_].[ms_q2_answer],
            [tls_va_vides_adult_].[opt_ms_bed_positioning],
            [tls_va_vides_adult_].[ms_q3_answer],
            [tls_va_vides_adult_].[opt_ms_fine_motor_control],
            [tls_va_vides_adult_].[ms_q4_answer],
            [tls_va_vides_adult_].[ms_q1_answer],
            [tls_va_vides_adult_].[chk_ms_met],
            [tls_va_vides_adult_].[chk_ms_not_met],
            -- Assessment data — Behavior
            [tls_va_vides_adult_].[opt_beh_harm_to_self],
            [tls_va_vides_adult_].[opt_beh_aggr_threat_others],
            [tls_va_vides_adult_].[beh_q2_answer],
            [tls_va_vides_adult_].[opt_beh_aggr_property_destruct],
            [tls_va_vides_adult_].[beh_q3_answer],
            [tls_va_vides_adult_].[opt_beh_inapp_public_behavior],
            [tls_va_vides_adult_].[beh_q4_answer],
            [tls_va_vides_adult_].[chk_beh_met],
            [tls_va_vides_adult_].[chk_beh_not_met],
            -- Assessment data — Community Living Skills
            [tls_va_vides_adult_].[opt_livskl_prep_food],
            [tls_va_vides_adult_].[opt_livskl_housechores],
            [tls_va_vides_adult_].[livskl_q2_answer],
            [tls_va_vides_adult_].[opt_livskl_count_money],
            [tls_va_vides_adult_].[livskl_q3_answer],
            [tls_va_vides_adult_].[opt_livskl_use_phone],
            [tls_va_vides_adult_].[livskl_q4_answer],
            [tls_va_vides_adult_].[opt_livskl_recognize_danger],
            [tls_va_vides_adult_].[livskl_q5_answer],
            [tls_va_vides_adult_].[opt_livskl_remain_in_community],
            [tls_va_vides_adult_].[livskl_q6_answer],
            [tls_va_vides_adult_].[opt_livskl_minor_purchases],
            [tls_va_vides_adult_].[livskl_q7_answer],
            [tls_va_vides_adult_].[chk_livskl_met],
            [tls_va_vides_adult_].[chk_livskl_not_met],
            -- Assessment data — Self Direction Skills
            [tls_va_vides_adult_].[opt_selfdir_daily_decisions],
            [tls_va_vides_adult_].[opt_selfdir_major_life_choices],
            [tls_va_vides_adult_].[opt_selfdir_social_skills],
            [tls_va_vides_adult_].[opt_selfdir_coping_skills],
            [tls_va_vides_adult_].[opt_selfdir_manage_finances],
            [tls_va_vides_adult_].[opt_selfdir_community_engage],
            [tls_va_vides_adult_].[opt_selfdir_job_school_ready],
            [tls_va_vides_adult_].[opt_selfdir_vocational_pref],
            [tls_va_vides_adult_].[opt_selfdir_self_protection],
            [tls_va_vides_adult_].[chk_selfdir_met],
            [tls_va_vides_adult_].[chk_selfdir_not_met],
            [tls_va_vides_adult_].[seldir_q2_answer],
            [tls_va_vides_adult_].[seldir_q3_answer],
            [tls_va_vides_adult_].[seldir_q4_answer],
            [tls_va_vides_adult_].[seldir_q5_answer],
            [tls_va_vides_adult_].[seldir_q6_answer],
            [tls_va_vides_adult_].[seldir_q7_answer],
            [tls_va_vides_adult_].[seldir_q8_answer],
            [tls_va_vides_adult_].[seldir_q9_answer],
            [tls_va_vides_adult_].[seldir_answer_total],
            -- Summary and eligibility determination
            [tls_va_vides_adult_].[chk_hs_met_summary],
            [tls_va_vides_adult_].[chk_comm_met_summary],
            [tls_va_vides_adult_].[chk_learn_met_summary],
            [tls_va_vides_adult_].[chk_personal_met_summary],
            [tls_va_vides_adult_].[chk_ms_met_summary],
            [tls_va_vides_adult_].[chk_beh_met_summary],
            [tls_va_vides_adult_].[chk_livskl_met_summary],
            [tls_va_vides_adult_].[chk_selfdir_met_summary],
            [tls_va_vides_adult_].[chk_hs_not_met_summary],
            [tls_va_vides_adult_].[chk_comm_not_met_summary],
            [tls_va_vides_adult_].[chk_learn_not_met_summary],
            [tls_va_vides_adult_].[chk_personal_not_met_summary],
            [tls_va_vides_adult_].[chk_ms_not_met_summary],
            [tls_va_vides_adult_].[chk_beh_not_met_summary],
            [tls_va_vides_adult_].[chk_livskl_not_met_summary],
            [tls_va_vides_adult_].[chk_selfdir_not_met_summary],
            [tls_va_vides_adult_].[chk_eligible],
            [tls_va_vides_adult_].[chk_not_eligible],
            [tls_va_vides_adult_].[opt_hs_met],
            [tls_va_vides_adult_].[opt_hs_met_summary],
            [tls_va_vides_adult_].[opt_comm_met],
            [tls_va_vides_adult_].[opt_comm_met_summary],
            [tls_va_vides_adult_].[opt_learn_met],
            [tls_va_vides_adult_].[opt_learn_met_summary],
            [tls_va_vides_adult_].[opt_personal_met],
            [tls_va_vides_adult_].[opt_personal_met_summary],
            [tls_va_vides_adult_].[opt_ms_met],
            [tls_va_vides_adult_].[opt_ms_met_summary],
            [tls_va_vides_adult_].[opt_beh_met],
            [tls_va_vides_adult_].[opt_beh_met_summary],
            [tls_va_vides_adult_].[opt_livskl_met],
            [tls_va_vides_adult_].[opt_livskl_met_summary],
            [tls_va_vides_adult_].[opt_selfdir_met],
            [tls_va_vides_adult_].[opt_selfdir_met_summary],
            [tls_va_vides_adult_].[txt_total_cat_met],
            [tls_va_vides_adult_].[opt_overall_eligibility],
            -- Evaluator and provider
            [tls_va_vides_adult_].[txt_evaluator_name],
            [tls_va_vides_adult_].[txt_evaluator_title],
            [tls_va_vides_adult_].[txt_provider_credentials],
            [tls_va_vides_adult_].[txt_provider_title],
            [tls_va_vides_adult_].[chk_template_complete],
            -- Long-text notes
            [tls_va_vides_adult_].[mem_beh_comments],
            [tls_va_vides_adult_].[mem_comm_comments],
            [tls_va_vides_adult_].[mem_hs_notes],
            [tls_va_vides_adult_].[mem_learn_comments],
            [tls_va_vides_adult_].[mem_livskl_comments],
            [tls_va_vides_adult_].[mem_ms_notes],
            [tls_va_vides_adult_].[mem_personal_comments],
            [tls_va_vides_adult_].[mem_selfdir_comments],
            -- Assessment date and face-to-face indicator
            [tls_va_vides_adult_].[assessment_date],
            [tls_va_vides_adult_].[chk_face_to_face],
            [tls_va_vides_adult_].[opt_face_to_face]

         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER)

    FROM  [dbo].[tls_va_vides_adult_]
    INNER JOIN [#new_adult]
        ON [#new_adult].[enc_id] = [tls_va_vides_adult_].[enc_id]
    INNER JOIN [dbo].[patient_encounters]
        ON [patient_encounters].[enc_id] = [tls_va_vides_adult_].[enc_id]
    INNER JOIN [dbo].[Person]
        ON [Person].[PersonID] = [tls_va_vides_adult_].[person_id]              -- TODO: verify column name
    LEFT JOIN [dbo].[Addresses]
        ON [Addresses].[PersonID] = [Person].[PersonID]
        AND [Addresses].[IsPrimary] = 1
    LEFT JOIN [dbo].[PhoneNumbers]
        ON [PhoneNumbers].[PersonID] = [Person].[PersonID]
        AND [PhoneNumbers].[IsPrimary] = 1
    OUTER APPLY (
        -- Active Medicaid record only. ExpirationDate check excludes lapsed coverage.
        SELECT TOP 1 [Insurance].[MedicaidNumber]
        FROM   [dbo].[Insurance]
        WHERE  [Insurance].[PersonID]      = [Person].[PersonID]
          AND  [Insurance].[InsuranceType] = 'Medicaid'                         -- TODO: confirm InsuranceType value at Fairfax
          AND  ([Insurance].[ExpirationDate] IS NULL
                OR [Insurance].[ExpirationDate] >= GETDATE())
        ORDER BY [Insurance].[EffectiveDate] DESC
    ) [pryzma_medicaid];

    -- Record what was staged so this enc_id is not re-staged on the next run
    INSERT INTO [dbo].[pryzma_vides_sync_log]
        ([enc_id], [vides_type], [last_staged_create_ts], [last_staged_modify_ts], [staged_at])
    SELECT
        [#new_adult].[enc_id],
        'adult',
        [#new_adult].[create_ts],
        [#new_adult].[modify_ts],
        GETDATE()
    FROM [#new_adult];

    DROP TABLE [#new_adult];


    -- =========================================================================
    -- ADULT — Detect lock violations
    --
    -- This section should produce zero rows under normal operations. A non-zero
    -- result means a locked record was modified at the SQL Server level, bypassing
    -- NextGen application controls. The SRE will refuse to overwrite its data and
    -- will display an "EHR Lock Violation" badge on the VIDES Pending page.
    -- =========================================================================

    SELECT
        [tls_va_vides_adult_].[enc_id],
        [tls_va_vides_adult_].[modify_timestamp]    AS [new_modify_ts]
    INTO [#violation_adult]
    FROM  [dbo].[tls_va_vides_adult_]
    INNER JOIN [dbo].[patient_encounters]
        ON [patient_encounters].[enc_id] = [tls_va_vides_adult_].[enc_id]
    INNER JOIN [dbo].[pryzma_vides_sync_log]
        ON [pryzma_vides_sync_log].[enc_id]     = [tls_va_vides_adult_].[enc_id]
        AND [pryzma_vides_sync_log].[vides_type] = 'adult'
    WHERE
        [patient_encounters].[locked_by]          IS NOT NULL
        AND [patient_encounters].[lock_timestamp]   IS NOT NULL
        AND ISNULL([tls_va_vides_adult_].[modify_timestamp], '19000101')
            > ISNULL([pryzma_vides_sync_log].[last_staged_modify_ts], '19000101')
        -- Do not stage a second violation for this enc_id if the first is still unprocessed by Mirth
        AND [tls_va_vides_adult_].[enc_id] NOT IN (
            SELECT [pryzma_vides_staging].[enc_id]
            FROM   [dbo].[pryzma_vides_staging]
            WHERE  [pryzma_vides_staging].[vides_type]   = 'adult'
              AND  [pryzma_vides_staging].[change_type]  = 'violation'
              AND  [pryzma_vides_staging].[status]       = 'pending'
        );

    INSERT INTO [dbo].[pryzma_vides_staging]
        ([enc_id], [vides_type], [change_type], [payload])
    SELECT
        [tls_va_vides_adult_].[enc_id],
        'adult',
        'violation',
        (SELECT
            'adult'                                                     AS [vides_type],
            'violation'                                                 AS [change_type],
            [tls_va_vides_adult_].[person_id]                          AS [ng_person_id],
            [Person].[FirstName]                                        AS [first_name],
            [Person].[LastName]                                         AS [last_name],
            FORMAT([Person].[DateOfBirth], 'yyyy-MM-dd')                AS [date_of_birth],
            [Person].[SSN]                                              AS [ssn],
            [Person].[ConsumerID]                                       AS [consumer_id],
            [Addresses].[StreetAddress1]                                AS [street_address],
            [Addresses].[City]                                          AS [city],
            [Addresses].[State]                                         AS [state],
            [Addresses].[ZipCode]                                       AS [zip_code],
            [Addresses].[CountyFIPS]                                    AS [county_fips],
            [PhoneNumbers].[PhoneNumber]                                AS [phone],
            [pryzma_medicaid].[MedicaidNumber]                          AS [medicaid_number],
            [tls_va_vides_adult_].[enc_id]                             AS [ng_enc_id],
            [patient_encounters].[locked_by]                           AS [enc_locked_by],
            [patient_encounters].[lock_timestamp]                      AS [enc_lock_timestamp],
            [patient_encounters].[created_by]                          AS [enc_created_by],
            [patient_encounters].[create_timestamp]                    AS [enc_create_timestamp],
            [patient_encounters].[modify_by]                           AS [enc_modified_by],
            [patient_encounters].[modify_timestamp]                    AS [enc_modify_timestamp],
            [tls_va_vides_adult_].[enterprise_id]                      AS [ng_enterprise_id],
            [tls_va_vides_adult_].[practice_id]                        AS [ng_practice_id],
            [tls_va_vides_adult_].[created_by]                         AS [ng_created_by],
            [tls_va_vides_adult_].[create_timestamp]                   AS [ng_create_timestamp],
            [tls_va_vides_adult_].[create_timestamp_tz]                AS [ng_create_timestamp_tz],
            [tls_va_vides_adult_].[modified_by]                        AS [ng_modified_by],
            [tls_va_vides_adult_].[modify_timestamp]                   AS [ng_modify_timestamp],
            [tls_va_vides_adult_].[modify_timestamp_tz]                AS [ng_modify_timestamp_tz],
            [tls_va_vides_adult_].[opt_hs_med_admin],
            [tls_va_vides_adult_].[opt_hs_skilled_nursing_care],
            [tls_va_vides_adult_].[opt_hs_seizure_monitoring],
            [tls_va_vides_adult_].[opt_hs_learn_rx_regimen],
            [tls_va_vides_adult_].[opt_hs_chronic_care_mgmt],
            [tls_va_vides_adult_].[opt_hs_otpt_adl_supports],
            [tls_va_vides_adult_].[opt_hs_choke_protocol],
            [tls_va_vides_adult_].[opt_hs_adaptive_equip_support],
            [tls_va_vides_adult_].[opt_hs_dx_nutrition_concerns],
            [tls_va_vides_adult_].[mem_hs_comments],
            [tls_va_vides_adult_].[chk_hs_met],
            [tls_va_vides_adult_].[chk_hs_not_met],
            [tls_va_vides_adult_].[hs_q6_answer4_count],
            [tls_va_vides_adult_].[hs_q7_answer4_count],
            [tls_va_vides_adult_].[hs_q8_answer4_count],
            [tls_va_vides_adult_].[hs_q9_answer4_count],
            [tls_va_vides_adult_].[opt_comm_share_info],
            [tls_va_vides_adult_].[opt_comm_wants_needs],
            [tls_va_vides_adult_].[comm_q2_answer],
            [tls_va_vides_adult_].[opt_comm_simple_words],
            [tls_va_vides_adult_].[comm_q3_answer],
            [tls_va_vides_adult_].[opt_comm_use_appropriate_names],
            [tls_va_vides_adult_].[comm_q4_answer],
            [tls_va_vides_adult_].[opt_comm_understand_simple],
            [tls_va_vides_adult_].[comm_q5_answer],
            [tls_va_vides_adult_].[opt_comm_initiate_convo],
            [tls_va_vides_adult_].[comm_q6_answer],
            [tls_va_vides_adult_].[opt_comm_id_self_home_others],
            [tls_va_vides_adult_].[comm_q7_answer],
            [tls_va_vides_adult_].[comm_answer_total],
            [tls_va_vides_adult_].[chk_comm_met],
            [tls_va_vides_adult_].[chk_comm_not_met],
            [tls_va_vides_adult_].[opt_learn_do_activities_5_mins],
            [tls_va_vides_adult_].[opt_learn_do_task_no_remind],
            [tls_va_vides_adult_].[learn_q2_answer],
            [tls_va_vides_adult_].[opt_learn_tell_time],
            [tls_va_vides_adult_].[learn_q3_answer],
            [tls_va_vides_adult_].[opt_learn_count_objects],
            [tls_va_vides_adult_].[learn_q4_answer],
            [tls_va_vides_adult_].[opt_learn_add_subtract_digit],
            [tls_va_vides_adult_].[learn_q5_answer],
            [tls_va_vides_adult_].[opt_learn_write_words],
            [tls_va_vides_adult_].[learn_q6_answer],
            [tls_va_vides_adult_].[opt_learn_id_shape_size_color],
            [tls_va_vides_adult_].[learn_q7_answer],
            [tls_va_vides_adult_].[opt_learn_id_things_in_comm],
            [tls_va_vides_adult_].[learn_q8_answer],
            [tls_va_vides_adult_].[opt_learn_know_quantity],
            [tls_va_vides_adult_].[learn_q9_answer],
            [tls_va_vides_adult_].[chk_learn_met],
            [tls_va_vides_adult_].[chk_learn_not_met],
            [tls_va_vides_adult_].[opt_personal_hygiene],
            [tls_va_vides_adult_].[opt_personal_dining],
            [tls_va_vides_adult_].[personal_q2_answer],
            [tls_va_vides_adult_].[opt_personal_bathing],
            [tls_va_vides_adult_].[personal_q3_answer],
            [tls_va_vides_adult_].[opt_personal_grooming],
            [tls_va_vides_adult_].[personal_q4_answer],
            [tls_va_vides_adult_].[chk_personal_met],
            [tls_va_vides_adult_].[chk_personal_not_met],
            [tls_va_vides_adult_].[opt_ms_move_safely],
            [tls_va_vides_adult_].[opt_ms_bed_in_out_mobility],
            [tls_va_vides_adult_].[ms_q2_answer],
            [tls_va_vides_adult_].[opt_ms_bed_positioning],
            [tls_va_vides_adult_].[ms_q3_answer],
            [tls_va_vides_adult_].[opt_ms_fine_motor_control],
            [tls_va_vides_adult_].[ms_q4_answer],
            [tls_va_vides_adult_].[ms_q1_answer],
            [tls_va_vides_adult_].[chk_ms_met],
            [tls_va_vides_adult_].[chk_ms_not_met],
            [tls_va_vides_adult_].[opt_beh_harm_to_self],
            [tls_va_vides_adult_].[opt_beh_aggr_threat_others],
            [tls_va_vides_adult_].[beh_q2_answer],
            [tls_va_vides_adult_].[opt_beh_aggr_property_destruct],
            [tls_va_vides_adult_].[beh_q3_answer],
            [tls_va_vides_adult_].[opt_beh_inapp_public_behavior],
            [tls_va_vides_adult_].[beh_q4_answer],
            [tls_va_vides_adult_].[chk_beh_met],
            [tls_va_vides_adult_].[chk_beh_not_met],
            [tls_va_vides_adult_].[opt_livskl_prep_food],
            [tls_va_vides_adult_].[opt_livskl_housechores],
            [tls_va_vides_adult_].[livskl_q2_answer],
            [tls_va_vides_adult_].[opt_livskl_count_money],
            [tls_va_vides_adult_].[livskl_q3_answer],
            [tls_va_vides_adult_].[opt_livskl_use_phone],
            [tls_va_vides_adult_].[livskl_q4_answer],
            [tls_va_vides_adult_].[opt_livskl_recognize_danger],
            [tls_va_vides_adult_].[livskl_q5_answer],
            [tls_va_vides_adult_].[opt_livskl_remain_in_community],
            [tls_va_vides_adult_].[livskl_q6_answer],
            [tls_va_vides_adult_].[opt_livskl_minor_purchases],
            [tls_va_vides_adult_].[livskl_q7_answer],
            [tls_va_vides_adult_].[chk_livskl_met],
            [tls_va_vides_adult_].[chk_livskl_not_met],
            [tls_va_vides_adult_].[opt_selfdir_daily_decisions],
            [tls_va_vides_adult_].[opt_selfdir_major_life_choices],
            [tls_va_vides_adult_].[opt_selfdir_social_skills],
            [tls_va_vides_adult_].[opt_selfdir_coping_skills],
            [tls_va_vides_adult_].[opt_selfdir_manage_finances],
            [tls_va_vides_adult_].[opt_selfdir_community_engage],
            [tls_va_vides_adult_].[opt_selfdir_job_school_ready],
            [tls_va_vides_adult_].[opt_selfdir_vocational_pref],
            [tls_va_vides_adult_].[opt_selfdir_self_protection],
            [tls_va_vides_adult_].[chk_selfdir_met],
            [tls_va_vides_adult_].[chk_selfdir_not_met],
            [tls_va_vides_adult_].[seldir_q2_answer],
            [tls_va_vides_adult_].[seldir_q3_answer],
            [tls_va_vides_adult_].[seldir_q4_answer],
            [tls_va_vides_adult_].[seldir_q5_answer],
            [tls_va_vides_adult_].[seldir_q6_answer],
            [tls_va_vides_adult_].[seldir_q7_answer],
            [tls_va_vides_adult_].[seldir_q8_answer],
            [tls_va_vides_adult_].[seldir_q9_answer],
            [tls_va_vides_adult_].[seldir_answer_total],
            [tls_va_vides_adult_].[chk_hs_met_summary],
            [tls_va_vides_adult_].[chk_comm_met_summary],
            [tls_va_vides_adult_].[chk_learn_met_summary],
            [tls_va_vides_adult_].[chk_personal_met_summary],
            [tls_va_vides_adult_].[chk_ms_met_summary],
            [tls_va_vides_adult_].[chk_beh_met_summary],
            [tls_va_vides_adult_].[chk_livskl_met_summary],
            [tls_va_vides_adult_].[chk_selfdir_met_summary],
            [tls_va_vides_adult_].[chk_hs_not_met_summary],
            [tls_va_vides_adult_].[chk_comm_not_met_summary],
            [tls_va_vides_adult_].[chk_learn_not_met_summary],
            [tls_va_vides_adult_].[chk_personal_not_met_summary],
            [tls_va_vides_adult_].[chk_ms_not_met_summary],
            [tls_va_vides_adult_].[chk_beh_not_met_summary],
            [tls_va_vides_adult_].[chk_livskl_not_met_summary],
            [tls_va_vides_adult_].[chk_selfdir_not_met_summary],
            [tls_va_vides_adult_].[chk_eligible],
            [tls_va_vides_adult_].[chk_not_eligible],
            [tls_va_vides_adult_].[opt_hs_met],           [tls_va_vides_adult_].[opt_hs_met_summary],
            [tls_va_vides_adult_].[opt_comm_met],         [tls_va_vides_adult_].[opt_comm_met_summary],
            [tls_va_vides_adult_].[opt_learn_met],        [tls_va_vides_adult_].[opt_learn_met_summary],
            [tls_va_vides_adult_].[opt_personal_met],     [tls_va_vides_adult_].[opt_personal_met_summary],
            [tls_va_vides_adult_].[opt_ms_met],           [tls_va_vides_adult_].[opt_ms_met_summary],
            [tls_va_vides_adult_].[opt_beh_met],          [tls_va_vides_adult_].[opt_beh_met_summary],
            [tls_va_vides_adult_].[opt_livskl_met],       [tls_va_vides_adult_].[opt_livskl_met_summary],
            [tls_va_vides_adult_].[opt_selfdir_met],      [tls_va_vides_adult_].[opt_selfdir_met_summary],
            [tls_va_vides_adult_].[txt_total_cat_met],
            [tls_va_vides_adult_].[opt_overall_eligibility],
            [tls_va_vides_adult_].[txt_evaluator_name],
            [tls_va_vides_adult_].[txt_evaluator_title],
            [tls_va_vides_adult_].[txt_provider_credentials],
            [tls_va_vides_adult_].[txt_provider_title],
            [tls_va_vides_adult_].[chk_template_complete],
            [tls_va_vides_adult_].[mem_beh_comments],
            [tls_va_vides_adult_].[mem_comm_comments],
            [tls_va_vides_adult_].[mem_hs_notes],
            [tls_va_vides_adult_].[mem_learn_comments],
            [tls_va_vides_adult_].[mem_livskl_comments],
            [tls_va_vides_adult_].[mem_ms_notes],
            [tls_va_vides_adult_].[mem_personal_comments],
            [tls_va_vides_adult_].[mem_selfdir_comments],
            [tls_va_vides_adult_].[assessment_date],
            [tls_va_vides_adult_].[chk_face_to_face],
            [tls_va_vides_adult_].[opt_face_to_face]

         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER)

    FROM  [dbo].[tls_va_vides_adult_]
    INNER JOIN [#violation_adult]
        ON [#violation_adult].[enc_id] = [tls_va_vides_adult_].[enc_id]
    INNER JOIN [dbo].[patient_encounters]
        ON [patient_encounters].[enc_id] = [tls_va_vides_adult_].[enc_id]
    INNER JOIN [dbo].[Person]
        ON [Person].[PersonID] = [tls_va_vides_adult_].[person_id]
    LEFT JOIN [dbo].[Addresses]
        ON [Addresses].[PersonID] = [Person].[PersonID]
        AND [Addresses].[IsPrimary] = 1
    LEFT JOIN [dbo].[PhoneNumbers]
        ON [PhoneNumbers].[PersonID] = [Person].[PersonID]
        AND [PhoneNumbers].[IsPrimary] = 1
    OUTER APPLY (
        SELECT TOP 1 [Insurance].[MedicaidNumber]
        FROM   [dbo].[Insurance]
        WHERE  [Insurance].[PersonID]      = [Person].[PersonID]
          AND  [Insurance].[InsuranceType] = 'Medicaid'
          AND  ([Insurance].[ExpirationDate] IS NULL
                OR [Insurance].[ExpirationDate] >= GETDATE())
        ORDER BY [Insurance].[EffectiveDate] DESC
    ) [pryzma_medicaid];

    -- Advance the sync_log to reflect the new modify_timestamp so the next
    -- SP run does not re-stage the same violation
    UPDATE [dbo].[pryzma_vides_sync_log]
    SET    [pryzma_vides_sync_log].[last_staged_modify_ts] = [#violation_adult].[new_modify_ts],
           [pryzma_vides_sync_log].[staged_at]             = GETDATE()
    FROM   [dbo].[pryzma_vides_sync_log]
    INNER JOIN [#violation_adult]
        ON [#violation_adult].[enc_id] = [pryzma_vides_sync_log].[enc_id]
    WHERE  [pryzma_vides_sync_log].[vides_type] = 'adult';

    DROP TABLE [#violation_adult];


    -- =========================================================================
    -- CHILD — Stage new assessments
    -- Same logic as adult; tls_va_vides_child_ has categorically named columns
    -- (opt_cat{N}_{section}_question{N}_rating) rather than the adult naming.
    -- =========================================================================

    SELECT
        [tls_va_vides_child_].[enc_id],
        [tls_va_vides_child_].[create_timestamp]    AS [create_ts],
        [tls_va_vides_child_].[modify_timestamp]    AS [modify_ts]
    INTO [#new_child]
    FROM  [dbo].[tls_va_vides_child_]
    INNER JOIN [dbo].[patient_encounters]
        ON [patient_encounters].[enc_id] = [tls_va_vides_child_].[enc_id]
    WHERE
        [patient_encounters].[locked_by]          IS NOT NULL
        AND [patient_encounters].[lock_timestamp]   IS NOT NULL
        AND [tls_va_vides_child_].[enc_id] NOT IN (
            SELECT [pryzma_vides_sync_log].[enc_id]
            FROM   [dbo].[pryzma_vides_sync_log]
            WHERE  [pryzma_vides_sync_log].[vides_type] = 'child'
        )
        AND [tls_va_vides_child_].[enc_id] NOT IN (
            SELECT [pryzma_vides_staging].[enc_id]
            FROM   [dbo].[pryzma_vides_staging]
            WHERE  [pryzma_vides_staging].[vides_type] = 'child'
              AND  [pryzma_vides_staging].[status]     = 'pending'
        );

    INSERT INTO [dbo].[pryzma_vides_staging]
        ([enc_id], [vides_type], [change_type], [payload])
    SELECT
        [tls_va_vides_child_].[enc_id],
        'child',
        'new',
        (SELECT
            'child'                                                     AS [vides_type],
            'new'                                                       AS [change_type],
            [tls_va_vides_child_].[person_id]                          AS [ng_person_id],
            [Person].[FirstName]                                        AS [first_name],
            [Person].[LastName]                                         AS [last_name],
            FORMAT([Person].[DateOfBirth], 'yyyy-MM-dd')                AS [date_of_birth],
            [Person].[SSN]                                              AS [ssn],
            [Person].[ConsumerID]                                       AS [consumer_id],
            [Addresses].[StreetAddress1]                                AS [street_address],
            [Addresses].[City]                                          AS [city],
            [Addresses].[State]                                         AS [state],
            [Addresses].[ZipCode]                                       AS [zip_code],
            [Addresses].[CountyFIPS]                                    AS [county_fips],
            [PhoneNumbers].[PhoneNumber]                                AS [phone],
            [pryzma_medicaid].[MedicaidNumber]                          AS [medicaid_number],
            [tls_va_vides_child_].[enc_id]                             AS [ng_enc_id],
            [patient_encounters].[locked_by]                           AS [enc_locked_by],
            [patient_encounters].[lock_timestamp]                      AS [enc_lock_timestamp],
            [patient_encounters].[created_by]                          AS [enc_created_by],
            [patient_encounters].[create_timestamp]                    AS [enc_create_timestamp],
            [patient_encounters].[modify_by]                           AS [enc_modified_by],
            [patient_encounters].[modify_timestamp]                    AS [enc_modify_timestamp],
            [tls_va_vides_child_].[enterprise_id]                      AS [ng_enterprise_id],
            [tls_va_vides_child_].[practice_id]                        AS [ng_practice_id],
            [tls_va_vides_child_].[created_by]                         AS [ng_created_by],
            [tls_va_vides_child_].[create_timestamp]                   AS [ng_create_timestamp],
            [tls_va_vides_child_].[create_timestamp_tz]                AS [ng_create_timestamp_tz],
            [tls_va_vides_child_].[modified_by]                        AS [ng_modified_by],
            [tls_va_vides_child_].[modify_timestamp]                   AS [ng_modify_timestamp],
            [tls_va_vides_child_].[modify_timestamp_tz]                AS [ng_modify_timestamp_tz],
            [tls_va_vides_child_].[chk_template_complete],
            -- Category 1: Health Supports
            [tls_va_vides_child_].[opt_cat1_hs_question1_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question2_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question3_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question4_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question5_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question6_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question7_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question8_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question9_rating],
            [tls_va_vides_child_].[opt_cat1_hs_status],
            -- Category 2: Communication
            [tls_va_vides_child_].[opt_cat2_comm_question1_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question2_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question3_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question4_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question5_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question6_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question7_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question8_rating],
            [tls_va_vides_child_].[opt_cat2_comm_status],
            -- Category 3: Task Learning Skills
            [tls_va_vides_child_].[opt_cat3_tls_question1_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question2_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question3_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question4_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question5_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question6_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question7_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question8_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question9_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question10_rating],
            [tls_va_vides_child_].[opt_cat3_tls_status],
            -- Category 4: Personal / Self-Care
            [tls_va_vides_child_].[opt_cat4_psc_question1_rating],
            [tls_va_vides_child_].[opt_cat4_psc_question2_rating],
            [tls_va_vides_child_].[opt_cat4_psc_question3_rating],
            [tls_va_vides_child_].[opt_cat4_psc_question4_rating],
            [tls_va_vides_child_].[opt_cat4_psc_question5_rating],
            [tls_va_vides_child_].[opt_cat4_psc_status],
            -- Category 5: Motor Skills
            [tls_va_vides_child_].[opt_cat5_ms_question1_rating],
            [tls_va_vides_child_].[opt_cat5_ms_question2_rating],
            [tls_va_vides_child_].[opt_cat5_ms_question3_rating],
            [tls_va_vides_child_].[opt_cat5_ms_question4_rating],
            [tls_va_vides_child_].[opt_cat5_ms_status],
            -- Category 6: Behavior
            [tls_va_vides_child_].[opt_cat6_bh_question1_rating],
            [tls_va_vides_child_].[opt_cat6_bh_question2_rating],
            [tls_va_vides_child_].[opt_cat6_bh_question3_rating],
            [tls_va_vides_child_].[opt_cat6_bh_question4_rating],
            [tls_va_vides_child_].[opt_cat6_bh_question5_rating],
            [tls_va_vides_child_].[opt_cat6_bh_status],
            -- Category 7: Community Living Skills
            [tls_va_vides_child_].[opt_cat7_cls_question1_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question2_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question3_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question4_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question5_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question6_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question7_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question8_rating],
            [tls_va_vides_child_].[opt_cat7_cls_status],
            -- Category 8: Self Direction Skills
            [tls_va_vides_child_].[opt_cat8_sds_question1_rating],
            [tls_va_vides_child_].[opt_cat8_sds_question2_rating],
            [tls_va_vides_child_].[opt_cat8_sds_question3_rating],
            [tls_va_vides_child_].[opt_cat8_sds_question4_rating],
            [tls_va_vides_child_].[opt_cat8_sds_question5_rating],
            [tls_va_vides_child_].[opt_cat8_sds_question6_rating],
            [tls_va_vides_child_].[opt_cat8_sds_status],
            -- Eligibility status per section
            [tls_va_vides_child_].[opt_es_hs],
            [tls_va_vides_child_].[opt_es_comm],
            [tls_va_vides_child_].[opt_es_tls],
            [tls_va_vides_child_].[opt_es_psc],
            [tls_va_vides_child_].[opt_es_ms],
            [tls_va_vides_child_].[opt_es_bh],
            [tls_va_vides_child_].[opt_es_cls],
            [tls_va_vides_child_].[opt_es_sds],
            [tls_va_vides_child_].[opt_face_to_face],
            -- NOTE: opt_overall_eligiblity and txt_total_catgory_met are intentional
            -- typos preserved from the NextGen source schema. Do not correct them.
            [tls_va_vides_child_].[opt_overall_eligiblity],
            [tls_va_vides_child_].[txt_total_catgory_met],
            [tls_va_vides_child_].[txt_assessment_date],
            [tls_va_vides_child_].[txt_patient_age],
            [tls_va_vides_child_].[txt_provider_credentials],
            [tls_va_vides_child_].[txt_provider_name],
            [tls_va_vides_child_].[txt_provider_title],
            [tls_va_vides_child_].[txt_cat1_hs_notes],
            -- NOTE: txt_category2_comm_notes uses a different prefix than all other
            -- note columns in tls_va_vides_child_. This is a NextGen source schema
            -- inconsistency; the column name is preserved exactly as-is.
            [tls_va_vides_child_].[txt_category2_comm_notes],
            [tls_va_vides_child_].[txt_cat3_tls_notes],
            [tls_va_vides_child_].[txt_cat4_psc_notes],
            [tls_va_vides_child_].[txt_cat5_ms_notes],
            [tls_va_vides_child_].[txt_cat6_bh_notes],
            [tls_va_vides_child_].[txt_cat7_cls_notes],
            [tls_va_vides_child_].[txt_cat8_sds_notes]

         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER)

    FROM  [dbo].[tls_va_vides_child_]
    INNER JOIN [#new_child]
        ON [#new_child].[enc_id] = [tls_va_vides_child_].[enc_id]
    INNER JOIN [dbo].[patient_encounters]
        ON [patient_encounters].[enc_id] = [tls_va_vides_child_].[enc_id]
    INNER JOIN [dbo].[Person]
        ON [Person].[PersonID] = [tls_va_vides_child_].[person_id]
    LEFT JOIN [dbo].[Addresses]
        ON [Addresses].[PersonID] = [Person].[PersonID]
        AND [Addresses].[IsPrimary] = 1
    LEFT JOIN [dbo].[PhoneNumbers]
        ON [PhoneNumbers].[PersonID] = [Person].[PersonID]
        AND [PhoneNumbers].[IsPrimary] = 1
    OUTER APPLY (
        SELECT TOP 1 [Insurance].[MedicaidNumber]
        FROM   [dbo].[Insurance]
        WHERE  [Insurance].[PersonID]      = [Person].[PersonID]
          AND  [Insurance].[InsuranceType] = 'Medicaid'
          AND  ([Insurance].[ExpirationDate] IS NULL
                OR [Insurance].[ExpirationDate] >= GETDATE())
        ORDER BY [Insurance].[EffectiveDate] DESC
    ) [pryzma_medicaid];

    INSERT INTO [dbo].[pryzma_vides_sync_log]
        ([enc_id], [vides_type], [last_staged_create_ts], [last_staged_modify_ts], [staged_at])
    SELECT
        [#new_child].[enc_id],
        'child',
        [#new_child].[create_ts],
        [#new_child].[modify_ts],
        GETDATE()
    FROM [#new_child];

    DROP TABLE [#new_child];


    -- =========================================================================
    -- CHILD — Detect lock violations
    -- =========================================================================

    SELECT
        [tls_va_vides_child_].[enc_id],
        [tls_va_vides_child_].[modify_timestamp]    AS [new_modify_ts]
    INTO [#violation_child]
    FROM  [dbo].[tls_va_vides_child_]
    INNER JOIN [dbo].[patient_encounters]
        ON [patient_encounters].[enc_id] = [tls_va_vides_child_].[enc_id]
    INNER JOIN [dbo].[pryzma_vides_sync_log]
        ON [pryzma_vides_sync_log].[enc_id]      = [tls_va_vides_child_].[enc_id]
        AND [pryzma_vides_sync_log].[vides_type]  = 'child'
    WHERE
        [patient_encounters].[locked_by]          IS NOT NULL
        AND [patient_encounters].[lock_timestamp]   IS NOT NULL
        AND ISNULL([tls_va_vides_child_].[modify_timestamp], '19000101')
            > ISNULL([pryzma_vides_sync_log].[last_staged_modify_ts], '19000101')
        AND [tls_va_vides_child_].[enc_id] NOT IN (
            SELECT [pryzma_vides_staging].[enc_id]
            FROM   [dbo].[pryzma_vides_staging]
            WHERE  [pryzma_vides_staging].[vides_type]  = 'child'
              AND  [pryzma_vides_staging].[change_type] = 'violation'
              AND  [pryzma_vides_staging].[status]      = 'pending'
        );

    INSERT INTO [dbo].[pryzma_vides_staging]
        ([enc_id], [vides_type], [change_type], [payload])
    SELECT
        [tls_va_vides_child_].[enc_id],
        'child',
        'violation',
        (SELECT
            'child'                                                     AS [vides_type],
            'violation'                                                 AS [change_type],
            [tls_va_vides_child_].[person_id]                          AS [ng_person_id],
            [Person].[FirstName]                                        AS [first_name],
            [Person].[LastName]                                         AS [last_name],
            FORMAT([Person].[DateOfBirth], 'yyyy-MM-dd')                AS [date_of_birth],
            [Person].[SSN]                                              AS [ssn],
            [Person].[ConsumerID]                                       AS [consumer_id],
            [Addresses].[StreetAddress1]                                AS [street_address],
            [Addresses].[City]                                          AS [city],
            [Addresses].[State]                                         AS [state],
            [Addresses].[ZipCode]                                       AS [zip_code],
            [Addresses].[CountyFIPS]                                    AS [county_fips],
            [PhoneNumbers].[PhoneNumber]                                AS [phone],
            [pryzma_medicaid].[MedicaidNumber]                          AS [medicaid_number],
            [tls_va_vides_child_].[enc_id]                             AS [ng_enc_id],
            [patient_encounters].[locked_by]                           AS [enc_locked_by],
            [patient_encounters].[lock_timestamp]                      AS [enc_lock_timestamp],
            [patient_encounters].[created_by]                          AS [enc_created_by],
            [patient_encounters].[create_timestamp]                    AS [enc_create_timestamp],
            [patient_encounters].[modify_by]                           AS [enc_modified_by],
            [patient_encounters].[modify_timestamp]                    AS [enc_modify_timestamp],
            [tls_va_vides_child_].[enterprise_id]                      AS [ng_enterprise_id],
            [tls_va_vides_child_].[practice_id]                        AS [ng_practice_id],
            [tls_va_vides_child_].[created_by]                         AS [ng_created_by],
            [tls_va_vides_child_].[create_timestamp]                   AS [ng_create_timestamp],
            [tls_va_vides_child_].[create_timestamp_tz]                AS [ng_create_timestamp_tz],
            [tls_va_vides_child_].[modified_by]                        AS [ng_modified_by],
            [tls_va_vides_child_].[modify_timestamp]                   AS [ng_modify_timestamp],
            [tls_va_vides_child_].[modify_timestamp_tz]                AS [ng_modify_timestamp_tz],
            [tls_va_vides_child_].[chk_template_complete],
            [tls_va_vides_child_].[opt_cat1_hs_question1_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question2_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question3_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question4_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question5_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question6_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question7_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question8_rating],
            [tls_va_vides_child_].[opt_cat1_hs_question9_rating],
            [tls_va_vides_child_].[opt_cat1_hs_status],
            [tls_va_vides_child_].[opt_cat2_comm_question1_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question2_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question3_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question4_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question5_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question6_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question7_rating],
            [tls_va_vides_child_].[opt_cat2_comm_question8_rating],
            [tls_va_vides_child_].[opt_cat2_comm_status],
            [tls_va_vides_child_].[opt_cat3_tls_question1_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question2_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question3_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question4_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question5_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question6_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question7_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question8_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question9_rating],
            [tls_va_vides_child_].[opt_cat3_tls_question10_rating],
            [tls_va_vides_child_].[opt_cat3_tls_status],
            [tls_va_vides_child_].[opt_cat4_psc_question1_rating],
            [tls_va_vides_child_].[opt_cat4_psc_question2_rating],
            [tls_va_vides_child_].[opt_cat4_psc_question3_rating],
            [tls_va_vides_child_].[opt_cat4_psc_question4_rating],
            [tls_va_vides_child_].[opt_cat4_psc_question5_rating],
            [tls_va_vides_child_].[opt_cat4_psc_status],
            [tls_va_vides_child_].[opt_cat5_ms_question1_rating],
            [tls_va_vides_child_].[opt_cat5_ms_question2_rating],
            [tls_va_vides_child_].[opt_cat5_ms_question3_rating],
            [tls_va_vides_child_].[opt_cat5_ms_question4_rating],
            [tls_va_vides_child_].[opt_cat5_ms_status],
            [tls_va_vides_child_].[opt_cat6_bh_question1_rating],
            [tls_va_vides_child_].[opt_cat6_bh_question2_rating],
            [tls_va_vides_child_].[opt_cat6_bh_question3_rating],
            [tls_va_vides_child_].[opt_cat6_bh_question4_rating],
            [tls_va_vides_child_].[opt_cat6_bh_question5_rating],
            [tls_va_vides_child_].[opt_cat6_bh_status],
            [tls_va_vides_child_].[opt_cat7_cls_question1_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question2_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question3_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question4_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question5_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question6_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question7_rating],
            [tls_va_vides_child_].[opt_cat7_cls_question8_rating],
            [tls_va_vides_child_].[opt_cat7_cls_status],
            [tls_va_vides_child_].[opt_cat8_sds_question1_rating],
            [tls_va_vides_child_].[opt_cat8_sds_question2_rating],
            [tls_va_vides_child_].[opt_cat8_sds_question3_rating],
            [tls_va_vides_child_].[opt_cat8_sds_question4_rating],
            [tls_va_vides_child_].[opt_cat8_sds_question5_rating],
            [tls_va_vides_child_].[opt_cat8_sds_question6_rating],
            [tls_va_vides_child_].[opt_cat8_sds_status],
            [tls_va_vides_child_].[opt_es_hs],
            [tls_va_vides_child_].[opt_es_comm],
            [tls_va_vides_child_].[opt_es_tls],
            [tls_va_vides_child_].[opt_es_psc],
            [tls_va_vides_child_].[opt_es_ms],
            [tls_va_vides_child_].[opt_es_bh],
            [tls_va_vides_child_].[opt_es_cls],
            [tls_va_vides_child_].[opt_es_sds],
            [tls_va_vides_child_].[opt_face_to_face],
            [tls_va_vides_child_].[opt_overall_eligiblity],
            [tls_va_vides_child_].[txt_total_catgory_met],
            [tls_va_vides_child_].[txt_assessment_date],
            [tls_va_vides_child_].[txt_patient_age],
            [tls_va_vides_child_].[txt_provider_credentials],
            [tls_va_vides_child_].[txt_provider_name],
            [tls_va_vides_child_].[txt_provider_title],
            [tls_va_vides_child_].[txt_cat1_hs_notes],
            [tls_va_vides_child_].[txt_category2_comm_notes],
            [tls_va_vides_child_].[txt_cat3_tls_notes],
            [tls_va_vides_child_].[txt_cat4_psc_notes],
            [tls_va_vides_child_].[txt_cat5_ms_notes],
            [tls_va_vides_child_].[txt_cat6_bh_notes],
            [tls_va_vides_child_].[txt_cat7_cls_notes],
            [tls_va_vides_child_].[txt_cat8_sds_notes]

         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER)

    FROM  [dbo].[tls_va_vides_child_]
    INNER JOIN [#violation_child]
        ON [#violation_child].[enc_id] = [tls_va_vides_child_].[enc_id]
    INNER JOIN [dbo].[patient_encounters]
        ON [patient_encounters].[enc_id] = [tls_va_vides_child_].[enc_id]
    INNER JOIN [dbo].[Person]
        ON [Person].[PersonID] = [tls_va_vides_child_].[person_id]
    LEFT JOIN [dbo].[Addresses]
        ON [Addresses].[PersonID] = [Person].[PersonID]
        AND [Addresses].[IsPrimary] = 1
    LEFT JOIN [dbo].[PhoneNumbers]
        ON [PhoneNumbers].[PersonID] = [Person].[PersonID]
        AND [PhoneNumbers].[IsPrimary] = 1
    OUTER APPLY (
        SELECT TOP 1 [Insurance].[MedicaidNumber]
        FROM   [dbo].[Insurance]
        WHERE  [Insurance].[PersonID]      = [Person].[PersonID]
          AND  [Insurance].[InsuranceType] = 'Medicaid'
          AND  ([Insurance].[ExpirationDate] IS NULL
                OR [Insurance].[ExpirationDate] >= GETDATE())
        ORDER BY [Insurance].[EffectiveDate] DESC
    ) [pryzma_medicaid];

    UPDATE [dbo].[pryzma_vides_sync_log]
    SET    [pryzma_vides_sync_log].[last_staged_modify_ts] = [#violation_child].[new_modify_ts],
           [pryzma_vides_sync_log].[staged_at]             = GETDATE()
    FROM   [dbo].[pryzma_vides_sync_log]
    INNER JOIN [#violation_child]
        ON [#violation_child].[enc_id] = [pryzma_vides_sync_log].[enc_id]
    WHERE  [pryzma_vides_sync_log].[vides_type] = 'child';

    DROP TABLE [#violation_child];

END;
GO


-- ============================================================================
-- SQL Server Agent Job
-- ============================================================================
--
-- Job name    : Pryzma VIDES Staging
-- Step name   : Stage VIDES assessments for Mirth
-- Command     : EXEC dbo.pryzma_stage_vides
-- Database    : <NextGen application database>
-- Schedule 1  : Daily recurring at 06:00 — feeds the noon WaMS send window
-- Schedule 2  : Daily recurring at 18:00 — feeds the midnight WaMS send window
--
-- Diagnostic queries:
--   EXEC dbo.pryzma_stage_vides
--   SELECT * FROM dbo.pryzma_vides_staging  ORDER BY created_at DESC
--   SELECT * FROM dbo.pryzma_vides_sync_log ORDER BY staged_at  DESC
-- ============================================================================
