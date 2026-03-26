/**
 * NextGen T-SQL Stored Procedure Template — Pryzma SRE Integration
 *
 * PURPOSE: Extract patient data from NextGen EHR (including UDF custom fields)
 *          and write to a staging table that Mirth reads and POSTs to Pryzma.
 *
 * OWNER: Keith Dickson / NextGen DBA
 * TARGET: NextGen SQL Server (Fairfax-Falls Church CSB instance)
 *
 * FLOW:
 *   1. This SP runs on a schedule (or trigger) on NextGen SQL Server
 *   2. Extracts new/modified patient records from NextGen tables + UDF tables
 *   3. Writes to [PryzmaStagingOutbound] table
 *   4. Mirth channel reads [PryzmaStagingOutbound] WHERE processed = 0
 *   5. Mirth POSTs each row as JSON to Pryzma POST /api/v1/extract
 *   6. Mirth marks row as processed = 1
 *
 * FEEDBACK LOOP:
 *   7. Mirth polls Pryzma GET /api/feedback?since=<last_poll>&status=pending
 *   8. Mirth writes results to [PryzmaFeedbackInbound] table
 *   9. This SP (or a companion SP) reads [PryzmaFeedbackInbound]
 *  10. Pushes errors to NextGen clinician task/worklist
 *
 * NOTE: Field names in the staging table MUST match the Pryzma ExtractRecord
 *       interface exactly. Pryzma validates and rejects mismatched fields.
 */

-- ============================================================================
-- STAGING TABLE: NextGen → Mirth → Pryzma (outbound)
-- ============================================================================
-- Mirth reads rows where processed = 0, POSTs to Pryzma, then sets processed = 1

CREATE TABLE [dbo].[PryzmaStagingOutbound] (
    id                          INT IDENTITY(1,1) PRIMARY KEY,
    processed                   BIT DEFAULT 0,
    processed_at                DATETIME NULL,
    created_at                  DATETIME DEFAULT GETDATE(),

    -- Message metadata
    determined_msg_type         VARCHAR(3) NOT NULL,      -- A01, A03, A05, A08
    consumer_id                 VARCHAR(20) NOT NULL,     -- DBHDS patient identifier
    visit_number                VARCHAR(20) NOT NULL,     -- Enrollment/visit ID

    -- NextGen change tracking (optional, for dedup)
    create_timestamp            VARCHAR(30) NULL,
    modify_timestamp            VARCHAR(30) NULL,
    extraction_id               VARCHAR(50) NULL,

    -- PID (Patient Identification)
    first_name                  VARCHAR(50) NOT NULL,
    last_name                   VARCHAR(50) NOT NULL,
    middle_name                 VARCHAR(50) NULL,
    date_of_birth               VARCHAR(8) NULL,          -- YYYYMMDD
    gender_code                 VARCHAR(5) NULL,          -- lkpGender: 01A, 02A, 97A, 98A
    race_code                   VARCHAR(5) NULL,          -- lkpRace
    hispanic_origin_code        VARCHAR(5) NULL,          -- lkpHispanic (REQUIRED for A01/A03)
    military_status             VARCHAR(5) NULL,          -- lkpMilitaryStatus (REQUIRED for A01/A03)
    ssn                         VARCHAR(9) NULL,          -- 9 digits, no dashes
    street_address              VARCHAR(100) NULL,
    city                        VARCHAR(50) NULL,
    state                       VARCHAR(2) NULL,          -- 'VA'
    zip_code                    VARCHAR(10) NULL,
    county_fips                 VARCHAR(5) NULL,          -- Virginia FIPS code
    phone                       VARCHAR(15) NULL,
    email                       VARCHAR(100) NULL,

    -- PV1 (Patient Visit)
    patient_class               VARCHAR(2) NULL,          -- E/O/I/P/N
    referral_source_code        VARCHAR(5) NULL,          -- lkpReferral
    admission_date              VARCHAR(8) NULL,          -- YYYYMMDD
    discharge_date              VARCHAR(8) NULL,          -- YYYYMMDD (A03 only)
    discharge_status            VARCHAR(5) NULL,          -- lkpDischargeStatus (REQUIRED for A03)

    -- ZAA Core (ZAA.1-28)
    zaa_type_of_residence       VARCHAR(5) NULL,
    zaa_school_attendance       VARCHAR(5) NULL,
    zaa_education_level         VARCHAR(5) NULL,
    zaa_employment_status       VARCHAR(5) NULL,
    zaa_prior_episodes          VARCHAR(5) NULL,
    zaa_drug_type_primary       VARCHAR(5) NULL,
    zaa_method_primary          VARCHAR(5) NULL,
    zaa_frequency_primary       VARCHAR(5) NULL,
    zaa_age_first_use_primary   VARCHAR(5) NULL,
    zaa_drug_type_secondary     VARCHAR(5) NULL,
    zaa_method_secondary        VARCHAR(5) NULL,
    zaa_frequency_secondary     VARCHAR(5) NULL,
    zaa_age_first_use_secondary VARCHAR(5) NULL,
    zaa_drug_type_tertiary      VARCHAR(5) NULL,
    zaa_method_tertiary         VARCHAR(5) NULL,
    zaa_frequency_tertiary      VARCHAR(5) NULL,
    zaa_age_first_use_tertiary  VARCHAR(5) NULL,
    zaa_arrests_prior_30        VARCHAR(5) NULL,
    zaa_social_connectedness    VARCHAR(5) NULL,
    zaa_smi_sed_status          VARCHAR(5) NULL,
    zaa_system_transaction_type VARCHAR(5) NULL,           -- A=Add, C=Change, D=Delete
    zaa_client_transaction_type VARCHAR(5) NULL,           -- lkpClientTranType
    zaa_discharge_client_tran_type VARCHAR(5) NULL,        -- lkpDischargeClientTranType (A03)
    zaa_first_available_appt    VARCHAR(8) NULL,           -- YYYYMMDD
    zaa_female_with_dependents  VARCHAR(5) NULL,
    zaa_independent_living      VARCHAR(5) NULL,
    zaa_pregnant_status         VARCHAR(5) NULL,           -- lkpYESNO
    zaa_gender_identity         VARCHAR(5) NULL,           -- lkpGenderIdentity

    -- ZAA Assessments (ZAA.29-52) — 12 date/value pairs
    zaa_columbia_date           VARCHAR(8) NULL,
    zaa_columbia_value          VARCHAR(5) NULL,
    zaa_bmi_date                VARCHAR(8) NULL,
    zaa_bmi_value               VARCHAR(10) NULL,
    zaa_bmi_followup_date       VARCHAR(8) NULL,
    zaa_bmi_followup_value      VARCHAR(5) NULL,
    zaa_phq9_date               VARCHAR(8) NULL,
    zaa_phq9_value              VARCHAR(10) NULL,
    zaa_sda_date                VARCHAR(8) NULL,
    zaa_sda_value               VARCHAR(10) NULL,
    zaa_first_appt_offered_date VARCHAR(8) NULL,
    zaa_first_appt_offered_value VARCHAR(10) NULL,
    zaa_primary_care_date       VARCHAR(8) NULL,
    zaa_primary_care_value      VARCHAR(5) NULL,
    zaa_antipsychotic_date      VARCHAR(8) NULL,
    zaa_antipsychotic_value     VARCHAR(5) NULL,
    zaa_metabolic_date          VARCHAR(8) NULL,
    zaa_metabolic_value         VARCHAR(5) NULL,
    zaa_dla20_date              VARCHAR(8) NULL,
    zaa_dla20_value             VARCHAR(10) NULL,
    zaa_referral_dest_date      VARCHAR(8) NULL,
    zaa_referral_dest_value     VARCHAR(5) NULL,
    zaa_tuberculosis_date       VARCHAR(8) NULL,
    zaa_tuberculosis_value      VARCHAR(5) NULL,

    -- ZAA V2.2 Expansion (ZAA.53-60)
    zaa_iv_drug_user            VARCHAR(5) NULL,           -- lkpYESNO
    zaa_interim_services        VARCHAR(5) NULL,           -- lkpYESNO
    zaa_housing_stability       VARCHAR(5) NULL,           -- 00-95 numeric or 96A-99A
    zaa_allowed_to_contact      VARCHAR(5) NULL,           -- lkpYESNO
    zaa_first_episode_psychosis_date VARCHAR(8) NULL,      -- YYYYMMDD
    zaa_crisis_referral_timestamp VARCHAR(14) NULL,        -- YYYYMMDDhhmmss
    zaa_whodas_date             VARCHAR(8) NULL,           -- YYYYMMDD
    zaa_whodas_cognition        VARCHAR(5) NULL,           -- 0-100 or 99A

    -- ZBB Preadmission Screening (optional)
    zbb_screening_date          VARCHAR(8) NULL,
    zbb_screening_location      VARCHAR(100) NULL,
    zbb_referral_source         VARCHAR(5) NULL,
    zbb_evaluating_csb          VARCHAR(5) NULL,
    zbb_csb_of_residence        VARCHAR(5) NULL,
    zbb_csb_contacted           VARCHAR(5) NULL,
    zbb_reach_contacted         VARCHAR(5) NULL,
    zbb_eco                     VARCHAR(5) NULL,
    zbb_disposition             VARCHAR(50) NULL,          -- multiselect ~
    zbb_currently_in_treatment  VARCHAR(5) NULL,
    zbb_history_of_treatment    VARCHAR(5) NULL,
    zbb_prescreener_diagnosis   VARCHAR(10) NULL,          -- ICD-10
    zbb_prescreener_diagnosis_type VARCHAR(2) NULL,        -- P or H
    zbb_symptoms                VARCHAR(50) NULL,          -- multiselect ~
    zbb_capacity                VARCHAR(5) NULL,
    zbb_preadmission_transaction_type VARCHAR(2) NULL,     -- A/C/D

    -- Diagnoses (JSON array, Mirth sends as-is)
    diagnoses_json              NVARCHAR(MAX) NULL,
    -- Procedures (JSON array)
    procedures_json             NVARCHAR(MAX) NULL,
    -- Insurances (JSON array)
    insurances_json             NVARCHAR(MAX) NULL,
);

CREATE INDEX IX_PryzmaStagingOutbound_Processed ON [dbo].[PryzmaStagingOutbound](processed) WHERE processed = 0;

-- ============================================================================
-- FEEDBACK TABLE: Pryzma → Mirth → NextGen (inbound)
-- ============================================================================
-- Mirth polls GET /api/feedback?since=<last_poll>&status=pending
-- and INSERTs results here. The NextGen SP or a worklist view reads this.

CREATE TABLE [dbo].[PryzmaFeedbackInbound] (
    id                          INT IDENTITY(1,1) PRIMARY KEY,
    processed                   BIT DEFAULT 0,
    processed_at                DATETIME NULL,
    created_at                  DATETIME DEFAULT GETDATE(),

    -- From Pryzma feedback endpoint
    feedback_id                 INT NOT NULL,              -- Pryzma rejection_queue.id
    consumer_id                 VARCHAR(20) NOT NULL,
    visit_number                VARCHAR(20) NOT NULL,
    patient_first_name          VARCHAR(50) NULL,
    patient_last_name           VARCHAR(50) NULL,
    message_type                VARCHAR(3) NULL,
    batch_id                    VARCHAR(50) NULL,
    error_source                VARCHAR(30) NULL,          -- prevalidation | dbhds_ack
    error_category              VARCHAR(30) NULL,
    error_code                  VARCHAR(30) NULL,
    error_field                 VARCHAR(50) NULL,
    error_segment               VARCHAR(10) NULL,
    error_description           VARCHAR(500) NULL,
    current_value               VARCHAR(100) NULL,
    suggested_fix               VARCHAR(500) NULL,
    severity                    VARCHAR(10) NULL,          -- FATAL | WARNING
    status                      VARCHAR(20) NULL,          -- pending | fixed | dismissed
    priority                    INT NULL,
    submission_status           VARCHAR(20) NULL,          -- accepted | rejected | pending
    dbhds_ack_code              VARCHAR(5) NULL,           -- AA | AE | AR
    pryzma_created_at           VARCHAR(30) NULL,
);

CREATE INDEX IX_PryzmaFeedbackInbound_Processed ON [dbo].[PryzmaFeedbackInbound](processed) WHERE processed = 0;

-- ============================================================================
-- SAMPLE SP: Extract new/modified records for Pryzma
-- ============================================================================
-- Keith: Adapt this to your actual NextGen table/UDF structure.
-- The column names in the INSERT MUST match the staging table above exactly.

/*
CREATE PROCEDURE [dbo].[SP_ExtractForPryzma]
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO [dbo].[PryzmaStagingOutbound] (
        determined_msg_type, consumer_id, visit_number,
        first_name, last_name, date_of_birth, gender_code, race_code,
        hispanic_origin_code, military_status, ssn,
        street_address, city, state, zip_code, county_fips,
        phone, patient_class, referral_source_code,
        admission_date, discharge_date, discharge_status,
        zaa_type_of_residence, zaa_school_attendance, zaa_education_level,
        zaa_employment_status, zaa_prior_episodes,
        zaa_drug_type_primary, zaa_method_primary, zaa_frequency_primary,
        zaa_age_first_use_primary,
        zaa_smi_sed_status, zaa_system_transaction_type,
        zaa_pregnant_status, zaa_gender_identity,
        diagnoses_json, insurances_json
    )
    SELECT
        -- Determine message type based on NextGen event
        CASE
            WHEN e.EventType = 'Admission' THEN 'A01'
            WHEN e.EventType = 'Discharge' THEN 'A03'
            WHEN e.EventType = 'PreAdmit'  THEN 'A05'
            ELSE 'A08'
        END as determined_msg_type,

        p.ConsumerID as consumer_id,
        e.EnrollmentID as visit_number,

        -- PID from Person table
        p.FirstName as first_name,
        p.LastName as last_name,
        FORMAT(p.DateOfBirth, 'yyyyMMdd') as date_of_birth,
        udf_gender.Value as gender_code,
        udf_race.Value as race_code,
        udf_hispanic.Value as hispanic_origin_code,
        udf_military.Value as military_status,
        p.SSN as ssn,
        a.StreetAddress1 as street_address,
        a.City as city,
        a.State as state,
        a.ZipCode as zip_code,
        a.CountyFIPS as county_fips,
        ph.PhoneNumber as phone,

        -- PV1
        'N' as patient_class,
        udf_referral.Value as referral_source_code,
        FORMAT(e.AdmissionDate, 'yyyyMMdd') as admission_date,
        FORMAT(e.DischargeDate, 'yyyyMMdd') as discharge_date,
        udf_discharge_status.Value as discharge_status,

        -- ZAA from UDF tables
        udf_residence.Value as zaa_type_of_residence,
        udf_school.Value as zaa_school_attendance,
        udf_education.Value as zaa_education_level,
        udf_employment.Value as zaa_employment_status,
        udf_prior_episodes.Value as zaa_prior_episodes,
        udf_drug_primary.Value as zaa_drug_type_primary,
        udf_method_primary.Value as zaa_method_primary,
        udf_freq_primary.Value as zaa_frequency_primary,
        udf_age_primary.Value as zaa_age_first_use_primary,
        udf_smi_sed.Value as zaa_smi_sed_status,
        'A' as zaa_system_transaction_type,
        udf_pregnant.Value as zaa_pregnant_status,
        udf_gender_id.Value as zaa_gender_identity,

        -- Diagnoses as JSON array
        (SELECT
            ROW_NUMBER() OVER (ORDER BY d.DiagnosisID) as set_id,
            d.ICDCode as code,
            d.Description as description,
            FORMAT(d.StartDate, 'yyyyMMdd') as start_date,
            d.DiagnosisType as type
         FROM Diagnoses d
         WHERE d.EnrollmentID = e.EnrollmentID
         FOR JSON PATH) as diagnoses_json,

        -- Insurances as JSON array
        (SELECT
            ROW_NUMBER() OVER (ORDER BY i.InsuranceID) as set_id,
            i.PlanID as plan_id,
            i.CompanyID as company_id,
            i.InsuranceType as insurance_type,
            i.MedicaidNumber as medicaid_number,
            FORMAT(i.EffectiveDate, 'yyyyMMdd') as plan_effective_date,
            FORMAT(i.ExpirationDate, 'yyyyMMdd') as plan_expiration_date
         FROM Insurance i
         WHERE i.PersonID = p.PersonID
         FOR JSON PATH) as insurances_json

    FROM Enrollments e
    JOIN Person p ON e.PersonID = p.PersonID
    LEFT JOIN Addresses a ON p.PersonID = a.PersonID AND a.IsPrimary = 1
    LEFT JOIN PhoneNumbers ph ON p.PersonID = ph.PersonID AND ph.IsPrimary = 1
    -- UDF joins (adapt table/column names to your NextGen UDF structure)
    LEFT JOIN UDF_Values udf_gender ON p.PersonID = udf_gender.EntityID AND udf_gender.FieldName = 'DBHDS_Gender'
    LEFT JOIN UDF_Values udf_race ON p.PersonID = udf_race.EntityID AND udf_race.FieldName = 'DBHDS_Race'
    LEFT JOIN UDF_Values udf_hispanic ON p.PersonID = udf_hispanic.EntityID AND udf_hispanic.FieldName = 'DBHDS_Hispanic'
    LEFT JOIN UDF_Values udf_military ON p.PersonID = udf_military.EntityID AND udf_military.FieldName = 'DBHDS_Military'
    LEFT JOIN UDF_Values udf_referral ON e.EnrollmentID = udf_referral.EntityID AND udf_referral.FieldName = 'DBHDS_Referral'
    LEFT JOIN UDF_Values udf_discharge_status ON e.EnrollmentID = udf_discharge_status.EntityID AND udf_discharge_status.FieldName = 'DBHDS_DischargeStatus'
    LEFT JOIN UDF_Values udf_residence ON e.EnrollmentID = udf_residence.EntityID AND udf_residence.FieldName = 'DBHDS_Residence'
    LEFT JOIN UDF_Values udf_school ON e.EnrollmentID = udf_school.EntityID AND udf_school.FieldName = 'DBHDS_School'
    LEFT JOIN UDF_Values udf_education ON e.EnrollmentID = udf_education.EntityID AND udf_education.FieldName = 'DBHDS_Education'
    LEFT JOIN UDF_Values udf_employment ON e.EnrollmentID = udf_employment.EntityID AND udf_employment.FieldName = 'DBHDS_Employment'
    LEFT JOIN UDF_Values udf_prior_episodes ON e.EnrollmentID = udf_prior_episodes.EntityID AND udf_prior_episodes.FieldName = 'DBHDS_PriorEpisodes'
    LEFT JOIN UDF_Values udf_drug_primary ON e.EnrollmentID = udf_drug_primary.EntityID AND udf_drug_primary.FieldName = 'DBHDS_DrugPrimary'
    LEFT JOIN UDF_Values udf_method_primary ON e.EnrollmentID = udf_method_primary.EntityID AND udf_method_primary.FieldName = 'DBHDS_MethodPrimary'
    LEFT JOIN UDF_Values udf_freq_primary ON e.EnrollmentID = udf_freq_primary.EntityID AND udf_freq_primary.FieldName = 'DBHDS_FreqPrimary'
    LEFT JOIN UDF_Values udf_age_primary ON e.EnrollmentID = udf_age_primary.EntityID AND udf_age_primary.FieldName = 'DBHDS_AgePrimary'
    LEFT JOIN UDF_Values udf_smi_sed ON e.EnrollmentID = udf_smi_sed.EntityID AND udf_smi_sed.FieldName = 'DBHDS_SMI_SED'
    LEFT JOIN UDF_Values udf_pregnant ON p.PersonID = udf_pregnant.EntityID AND udf_pregnant.FieldName = 'DBHDS_Pregnant'
    LEFT JOIN UDF_Values udf_gender_id ON p.PersonID = udf_gender_id.EntityID AND udf_gender_id.FieldName = 'DBHDS_GenderIdentity'
    WHERE e.ModifyTimestamp > @LastRunTimestamp
      OR p.ModifyTimestamp > @LastRunTimestamp;

END
*/

-- ============================================================================
-- SAMPLE SP: Process feedback from Pryzma (read PryzmaFeedbackInbound)
-- ============================================================================

/*
CREATE PROCEDURE [dbo].[SP_ProcessPryzmaFeedback]
AS
BEGIN
    SET NOCOUNT ON;

    -- Read unprocessed feedback
    DECLARE @feedback TABLE (
        id INT, consumer_id VARCHAR(20), visit_number VARCHAR(20),
        error_description VARCHAR(500), severity VARCHAR(10),
        suggested_fix VARCHAR(500)
    );

    INSERT INTO @feedback
    SELECT id, consumer_id, visit_number, error_description, severity, suggested_fix
    FROM [dbo].[PryzmaFeedbackInbound]
    WHERE processed = 0;

    -- TODO: Push to NextGen clinician task/worklist
    -- This depends on NextGen's task API or custom worklist tables.
    -- Keith: adapt to your NextGen worklist mechanism.

    -- Mark as processed
    UPDATE [dbo].[PryzmaFeedbackInbound]
    SET processed = 1, processed_at = GETDATE()
    WHERE id IN (SELECT id FROM @feedback);

END
*/
