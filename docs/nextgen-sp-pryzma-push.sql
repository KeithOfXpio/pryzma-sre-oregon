/*
================================================================================
Purpose:    NextGen → Pryzma SRE Push: Stored Procedures and Supporting Objects

            Extracts new/changed behavioral health encounter records from NextGen
            and pushes them to the Pryzma State Reporting Engine (SRE) via its
            REST API.  Per-record accept/reject results are written back to a
            NextGen-side tracking table so that:
              - The next SP run skips already-accepted records
              - Clinicians can see exactly which records failed and why
              - A separate results-query run retrieves state ACK/NAK outcomes

            This file contains:
              Section 1  –  Prerequisites and configuration
              Section 2  –  Supporting table DDL
              Section 3  –  usp_pryzma_dbhds_extract_push  (main push SP)
              Section 4  –  usp_pryzma_results_query       (state ACK query SP)
              Section 5  –  SQL Agent job definitions

            Run order on first deploy:
              1. Review Section 1 (prerequisites)
              2. Execute Section 2 (create tables)
              3. Execute Section 3 (create/replace push SP)
              4. Execute Section 4 (create/replace results query SP)
              5. Execute Section 5 (create SQL Agent jobs)
              6. Seed pryzma_sync_status with initial row (see Section 2 notes)

Schedule:
              8:00 AM  –  Pryzma_Push_Morning   (usp_pryzma_dbhds_extract_push)
             12:00 PM  –  Pryzma_Push_Midday    (usp_pryzma_dbhds_extract_push)
              4:00 PM  –  Pryzma_Results_Query  (usp_pryzma_results_query)

            The 3:00 PM HL7 submission window to DBHDS is triggered by Pryzma
            internally.  The 4:00 PM run queries for ACK/NAK results from that
            submission.

Author:     Xpio Health LLC
Created:    2026-02-23

Environment: SQL Server 2016–2019 (OLE Automation for HTTP calls)
================================================================================
*/

-- ==============================================================================
-- SECTION 1 – PREREQUISITES
-- ==============================================================================
/*
Before deploying this script, a SQL Server DBA must run the following ONE TIME
on the NextGen SQL Server instance.  This enables OLE Automation, which is
required for making outbound HTTP calls from T-SQL.

    EXEC sp_configure 'show advanced options', 1;
    RECONFIGURE;
    EXEC sp_configure 'Ole Automation Procedures', 1;
    RECONFIGURE;

SECURITY NOTE: OLE Automation Procedures grants the ability to create COM
objects from within T-SQL.  Scope this permission appropriately:
  - The SQL Agent service account running these jobs needs EXECUTE on the SPs.
  - Restrict EXECUTE on usp_pryzma_* to that account only.
  - The @api_key parameter is passed at job-step level; do not hard-code it here.

NETWORK NOTE: The SQL Server instance must be able to reach:
    https://pryzma-sre-demo-production.up.railway.app
  on port 443 (HTTPS).  Confirm with network/firewall team before go-live.
*/

-- ==============================================================================
-- SECTION 2 – SUPPORTING TABLE DDL
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- pryzma_sync_status
-- One row per agency_code.  Tracks the last successful push timestamp so each
-- run only fetches records modified since the previous run.
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.pryzma_sync_status', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.pryzma_sync_status (
        agency_code         VARCHAR(10)     NOT NULL,
        last_sync_at        DATETIME        NULL,       -- NULL = never synced (full load)
        last_extraction_id  VARCHAR(100)    NULL,       -- last extraction_id returned by Pryzma
        updated_at          DATETIME        NOT NULL DEFAULT GETDATE(),
        CONSTRAINT PK_pryzma_sync_status PRIMARY KEY (agency_code)
    );

    -- Seed the initial row for Fairfax CSB.
    -- Set last_sync_at = NULL to trigger a full historical load on the first run,
    -- or set it to a specific date to limit the initial load window.
    INSERT INTO dbo.pryzma_sync_status (agency_code, last_sync_at)
    VALUES ('23A', NULL);

    PRINT 'Created dbo.pryzma_sync_status and seeded Fairfax CSB row (agency_code = ''23A'').';
END
ELSE
    PRINT 'dbo.pryzma_sync_status already exists — skipping create.';
GO

-- ------------------------------------------------------------------------------
-- pryzma_extraction_log
-- Per-record results returned by Pryzma after each push.  Accumulates across
-- runs; the push SP upserts (MERGE) on (consumer_id, visit_number).
-- state_status is NULL until the results-query SP fills it in.
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.pryzma_extraction_log', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.pryzma_extraction_log (
        id                  INT             NOT NULL IDENTITY(1,1),
        extraction_id       VARCHAR(100)    NOT NULL,   -- EXT-23A-20260218080000
        consumer_id         VARCHAR(50)     NOT NULL,
        visit_number        VARCHAR(50)     NOT NULL,
        message_type        VARCHAR(4)      NULL,       -- A01, A03, A08
        overall_status      VARCHAR(50)     NULL,       -- 'accepted' | 'rejected'
        preflight_errors    NVARCHAR(MAX)   NULL,       -- JSON blob of error details
        state_status        VARCHAR(10)     NULL,       -- AA | AE | AR (from DBHDS ACK)
        last_updated_at     DATETIME        NOT NULL DEFAULT GETDATE(),
        CONSTRAINT PK_pryzma_extraction_log PRIMARY KEY (id),
        CONSTRAINT UQ_pryzma_extraction_log UNIQUE (consumer_id, visit_number, extraction_id)
    );
    PRINT 'Created dbo.pryzma_extraction_log.';
END
ELSE
    PRINT 'dbo.pryzma_extraction_log already exists — skipping create.';
GO

-- ------------------------------------------------------------------------------
-- pryzma_sp_run_log
-- One row per SP execution.  Used for monitoring, alerting, and debugging.
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.pryzma_sp_run_log', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.pryzma_sp_run_log (
        id              INT             NOT NULL IDENTITY(1,1),
        run_at          DATETIME        NOT NULL DEFAULT GETDATE(),
        agency_code     VARCHAR(10)     NOT NULL,
        run_type        VARCHAR(20)     NOT NULL,   -- 'push' | 'results_query'
        records_sent    INT             NULL,
        accepted        INT             NULL,
        rejected        INT             NULL,
        status          VARCHAR(20)     NOT NULL,   -- 'success' | 'partial' | 'error' | 'nothing_to_push'
        error_message   NVARCHAR(MAX)   NULL,
        extraction_id   VARCHAR(100)    NULL,
        CONSTRAINT PK_pryzma_sp_run_log PRIMARY KEY (id)
    );
    PRINT 'Created dbo.pryzma_sp_run_log.';
END
ELSE
    PRINT 'dbo.pryzma_sp_run_log already exists — skipping create.';
GO


-- ==============================================================================
-- SECTION 3 – usp_pryzma_dbhds_extract_push
-- ==============================================================================
/*
Main push stored procedure.

Execution modes:
  @force_full_sync = 0  (default)  –  incremental: only records modified since
                                       last successful push
  @force_full_sync = 1             –  full load: ignores last_sync_at, sends all
                                       records from vw_pryzma_dbhds_extract

Batching:
  Records are pushed in batches of @batch_size (default 100) to keep HTTP
  payloads manageable.  Each batch produces one HTTP POST and one
  extraction_id in Pryzma.  All batch extraction_ids are recorded.

Sync timestamp update:
  pryzma_sync_status.last_sync_at is set to @run_start_time ONLY after all
  batches complete successfully.  A partial failure leaves the timestamp
  unchanged so the next run re-fetches the same window and retries.

Error handling:
  Any unrecoverable error is caught, written to pryzma_sp_run_log, and
  re-raised so that SQL Agent marks the job step as failed.
*/
IF OBJECT_ID('dbo.usp_pryzma_dbhds_extract_push', 'P') IS NOT NULL
    DROP PROCEDURE dbo.usp_pryzma_dbhds_extract_push;
GO

CREATE PROCEDURE dbo.usp_pryzma_dbhds_extract_push
    @agency_code        VARCHAR(10)     = '23A',
    @api_key            VARCHAR(200),               -- passed from SQL Agent job step
    @pryzma_url         VARCHAR(500)    = 'https://pryzma-sre-demo-production.up.railway.app',
    @batch_size         INT             = 100,
    @force_full_sync    BIT             = 0
AS
BEGIN
    SET NOCOUNT ON;

    -- ── Local variables ────────────────────────────────────────────────────
    DECLARE @run_start_time     DATETIME        = GETDATE();
    DECLARE @last_sync          DATETIME;
    DECLARE @extraction_run_id  VARCHAR(100);
    DECLARE @endpoint           VARCHAR(600);
    DECLARE @total_records      INT             = 0;
    DECLARE @total_accepted     INT             = 0;
    DECLARE @total_rejected     INT             = 0;
    DECLARE @batch_offset       INT             = 0;
    DECLARE @batch_num          INT             = 0;
    DECLARE @batch_json         NVARCHAR(MAX);
    DECLARE @response_json      NVARCHAR(MAX);
    DECLARE @extraction_id      VARCHAR(100);
    DECLARE @run_status         VARCHAR(20)     = 'success';
    DECLARE @error_message      NVARCHAR(MAX)   = NULL;
    DECLARE @last_extraction_id VARCHAR(100)    = NULL;

    -- OLE Automation variables
    DECLARE @obj                INT;
    DECLARE @hr                 INT;
    DECLARE @auth_header        VARCHAR(300);
    DECLARE @status_code        INT;

    -- ── Build endpoint and auth header ─────────────────────────────────────
    SET @endpoint      = @pryzma_url + '/api/v1/extract';
    SET @auth_header   = 'Bearer ' + @api_key;
    SET @extraction_run_id = 'SP-RUN-' + REPLACE(REPLACE(REPLACE(CONVERT(VARCHAR(19), @run_start_time, 120), '-', ''), ' ', '-'), ':', '');

    BEGIN TRY

        -- ── 1. Determine sync window ────────────────────────────────────────
        IF @force_full_sync = 1
        BEGIN
            SET @last_sync = '2000-01-01 00:00:00';
            PRINT 'Force full sync requested — using cutoff date 2000-01-01.';
        END
        ELSE
        BEGIN
            SELECT @last_sync = last_sync_at
            FROM   dbo.pryzma_sync_status
            WHERE  agency_code = @agency_code;

            -- NULL means never synced — do a full historical load
            IF @last_sync IS NULL
            BEGIN
                SET @last_sync = '2000-01-01 00:00:00';
                PRINT 'No previous sync found — performing initial full load.';
            END
        END

        -- ── 2. Fetch records into temp table ───────────────────────────────
        -- Column names must exactly match the ExtractRecord interface in
        -- app/api/v1/extract/route.ts.  The view provides them in that shape.
        -- NOTE: vw_pryzma_dbhds_extract must be present in this database.
        --       See docs/nextgen-sql-view-template.sql for the view definition.
        SELECT
            -- Row number for batching (not sent to Pryzma)
            ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS rn,

            -- Message identification
            determined_msg_type,
            consumer_id,
            visit_number,

            -- PID – demographics
            first_name,
            last_name,
            middle_name,
            date_of_birth,
            gender_code,
            race_code,
            hispanic_origin_code,
            military_status,
            ssn,
            street_address,
            city,
            state,
            zip_code,
            phone,
            email,

            -- PV1 – visit
            patient_class,
            referral_source_code,
            admission_date,
            discharge_date,
            discharge_status,

            -- ZAA – behavioral health (fields 1-28)
            zaa_type_of_residence,
            zaa_school_attendance,
            zaa_education_level,
            zaa_employment_status,
            zaa_prior_episodes,
            zaa_drug_type_primary,
            zaa_method_primary,
            zaa_frequency_primary,
            zaa_age_first_use_primary,
            zaa_drug_type_secondary,
            zaa_method_secondary,
            zaa_frequency_secondary,
            zaa_age_first_use_secondary,
            zaa_drug_type_tertiary,
            zaa_method_tertiary,
            zaa_frequency_tertiary,
            zaa_age_first_use_tertiary,
            zaa_arrests_prior_30,
            zaa_social_connectedness,
            zaa_smi_sed_status,
            zaa_system_transaction_type,
            zaa_client_transaction_type,
            zaa_discharge_client_tran_type,
            zaa_first_available_appt,
            zaa_female_dependent_children,
            zaa_independent_living,
            zaa_pregnant_status,
            zaa_gender_identity,

            -- ZAA – assessments (fields 29-52)
            zaa_assessment_columbia_date,
            zaa_assessment_columbia_value,
            zaa_assessment_bmi_date,
            zaa_assessment_bmi_value,
            zaa_assessment_bmi_followup_date,
            zaa_assessment_bmi_followup_value,
            zaa_assessment_phq9_date,
            zaa_assessment_phq9_value,
            zaa_assessment_same_day_access_date,
            zaa_assessment_same_day_access_value,
            zaa_assessment_first_appt_offered_date,
            zaa_assessment_first_appt_offered_value,
            zaa_assessment_primary_care_date,
            zaa_assessment_primary_care_value,
            zaa_assessment_antipsychotic_date,
            zaa_assessment_antipsychotic_value,
            zaa_assessment_metabolic_date,
            zaa_assessment_metabolic_value,
            zaa_assessment_dla20_date,
            zaa_assessment_dla20_value,
            zaa_assessment_referral_dest_date,
            zaa_assessment_referral_dest_value,
            zaa_assessment_tuberculosis_date,
            zaa_assessment_tuberculosis_value,

            -- Diagnosis (primary only; Pryzma accepts diagnoses[] array)
            primary_diagnosis_code,
            primary_diagnosis_description,
            primary_diagnosis_start_date,

            -- Insurance (primary only)
            insurance_type,
            plan_name,
            medicaid_number,
            policy_number,

            -- Change tracking
            source_modified_at

        INTO #records_to_push
        FROM dbo.vw_pryzma_dbhds_extract
        WHERE source_modified_at > @last_sync;

        SET @total_records = @@ROWCOUNT;

        -- ── 3. Nothing to push? ─────────────────────────────────────────────
        IF @total_records = 0
        BEGIN
            INSERT INTO dbo.pryzma_sp_run_log
                (agency_code, run_type, records_sent, accepted, rejected, status)
            VALUES
                (@agency_code, 'push', 0, 0, 0, 'nothing_to_push');

            PRINT 'No records modified since last sync (' + CONVERT(VARCHAR(20), @last_sync, 120) + '). Nothing to push.';
            RETURN;
        END

        PRINT CAST(@total_records AS VARCHAR) + ' record(s) to push in batches of ' + CAST(@batch_size AS VARCHAR) + '.';

        -- ── 4. Batch loop ───────────────────────────────────────────────────
        WHILE @batch_offset < @total_records
        BEGIN
            SET @batch_num = @batch_num + 1;

            -- ── 4a. Build JSON payload ──────────────────────────────────────
            -- Wrap the batch in the envelope Pryzma expects:
            --   { "agency_code": "23A", "extraction_run_id": "...", "records": [...] }
            -- Each record's NULL fields are included as JSON null — Pryzma's
            -- validation engine handles them per business rules.
            -- diagnoses and insurances are nested arrays.

            DECLARE @records_json NVARCHAR(MAX);

            SELECT @records_json = (
                SELECT
                    r.determined_msg_type,
                    r.consumer_id,
                    r.visit_number,
                    r.first_name,
                    r.last_name,
                    r.middle_name,
                    r.date_of_birth,
                    r.gender_code,
                    r.race_code,
                    r.hispanic_origin_code,
                    r.military_status,
                    r.ssn,
                    r.street_address,
                    r.city,
                    r.state,
                    r.zip_code,
                    r.phone,
                    r.email,
                    r.patient_class,
                    r.referral_source_code,
                    r.admission_date,
                    r.discharge_date,
                    r.discharge_status,
                    r.zaa_type_of_residence,
                    r.zaa_school_attendance,
                    r.zaa_education_level,
                    r.zaa_employment_status,
                    r.zaa_prior_episodes,
                    r.zaa_drug_type_primary,
                    r.zaa_method_primary,
                    r.zaa_frequency_primary,
                    r.zaa_age_first_use_primary,
                    r.zaa_drug_type_secondary,
                    r.zaa_method_secondary,
                    r.zaa_frequency_secondary,
                    r.zaa_age_first_use_secondary,
                    r.zaa_drug_type_tertiary,
                    r.zaa_method_tertiary,
                    r.zaa_frequency_tertiary,
                    r.zaa_age_first_use_tertiary,
                    r.zaa_arrests_prior_30,
                    r.zaa_social_connectedness,
                    r.zaa_smi_sed_status,
                    r.zaa_system_transaction_type,
                    r.zaa_client_transaction_type,
                    r.zaa_discharge_client_tran_type,
                    r.zaa_first_available_appt,
                    r.zaa_female_dependent_children,
                    r.zaa_independent_living,
                    r.zaa_pregnant_status,
                    r.zaa_gender_identity,
                    r.zaa_assessment_columbia_date,
                    r.zaa_assessment_columbia_value,
                    r.zaa_assessment_bmi_date,
                    r.zaa_assessment_bmi_value,
                    r.zaa_assessment_bmi_followup_date,
                    r.zaa_assessment_bmi_followup_value,
                    r.zaa_assessment_phq9_date,
                    r.zaa_assessment_phq9_value,
                    r.zaa_assessment_same_day_access_date,
                    r.zaa_assessment_same_day_access_value,
                    r.zaa_assessment_first_appt_offered_date,
                    r.zaa_assessment_first_appt_offered_value,
                    r.zaa_assessment_primary_care_date,
                    r.zaa_assessment_primary_care_value,
                    r.zaa_assessment_antipsychotic_date,
                    r.zaa_assessment_antipsychotic_value,
                    r.zaa_assessment_metabolic_date,
                    r.zaa_assessment_metabolic_value,
                    r.zaa_assessment_dla20_date,
                    r.zaa_assessment_dla20_value,
                    r.zaa_assessment_referral_dest_date,
                    r.zaa_assessment_referral_dest_value,
                    r.zaa_assessment_tuberculosis_date,
                    r.zaa_assessment_tuberculosis_value,
                    -- Diagnoses as a single-element array (primary only)
                    -- Expand this to a subquery array when multi-diagnosis
                    -- support is added via vw_pryzma_dbhds_diagnoses
                    (
                        SELECT
                            1 AS set_id,
                            r.primary_diagnosis_code AS code,
                            r.primary_diagnosis_description AS [description],
                            r.primary_diagnosis_start_date AS start_date
                        WHERE r.primary_diagnosis_code IS NOT NULL
                        FOR JSON PATH
                    ) AS diagnoses,
                    -- Insurances as a single-element array (primary only)
                    (
                        SELECT
                            1 AS set_id,
                            r.insurance_type,
                            r.plan_name,
                            r.medicaid_number,
                            r.policy_number
                        WHERE r.medicaid_number IS NOT NULL OR r.policy_number IS NOT NULL
                        FOR JSON PATH
                    ) AS insurances
                FROM #records_to_push r
                WHERE r.rn > @batch_offset
                  AND r.rn <= @batch_offset + @batch_size
                FOR JSON PATH
            );

            SET @batch_json =
                '{"agency_code":"' + @agency_code + '",' +
                '"extraction_run_id":"' + @extraction_run_id + '-B' + CAST(@batch_num AS VARCHAR) + '",' +
                '"records":' + ISNULL(@records_json, '[]') + '}';

            -- ── 4b. HTTP POST via OLE Automation ────────────────────────────
            -- Creates a WinHttp.WinHttpRequest COM object, sends the JSON
            -- payload, and reads the response synchronously.
            --
            -- Alternative (SQL Server 2022 / Azure SQL):
            -- Uncomment the block below and remove the OLE Automation block
            -- if the SQL Server instance is upgraded to 2022+.
            --
            -- EXEC sp_invoke_external_rest_endpoint
            --     @url     = @endpoint,
            --     @method  = 'POST',
            --     @headers = N'{"Authorization":"' + @auth_header + '","Content-Type":"application/json"}',
            --     @payload = @batch_json,
            --     @response = @response_json OUTPUT;

            SET @response_json = NULL;

            -- Create WinHttp COM object
            EXEC @hr = sp_OACreate 'WinHttp.WinHttpRequest.5.1', @obj OUT;
            IF @hr <> 0
            BEGIN
                SET @error_message = 'sp_OACreate failed (hr=' + CAST(@hr AS VARCHAR) + '). Ensure OLE Automation Procedures is enabled.';
                RAISERROR(@error_message, 16, 1);
            END

            -- Open POST request
            EXEC @hr = sp_OAMethod @obj, 'Open', NULL, 'POST', @endpoint, FALSE;
            IF @hr <> 0
            BEGIN
                EXEC sp_OADestroy @obj;
                SET @error_message = 'WinHttpRequest.Open failed (hr=' + CAST(@hr AS VARCHAR) + ').';
                RAISERROR(@error_message, 16, 1);
            END

            -- Set headers
            EXEC @hr = sp_OAMethod @obj, 'SetRequestHeader', NULL, 'Authorization', @auth_header;
            EXEC @hr = sp_OAMethod @obj, 'SetRequestHeader', NULL, 'Content-Type', 'application/json';
            EXEC @hr = sp_OAMethod @obj, 'SetRequestHeader', NULL, 'Accept', 'application/json';

            -- Send request
            EXEC @hr = sp_OAMethod @obj, 'Send', NULL, @batch_json;
            IF @hr <> 0
            BEGIN
                EXEC sp_OADestroy @obj;
                SET @error_message = 'WinHttpRequest.Send failed (hr=' + CAST(@hr AS VARCHAR) + '). Check network connectivity to ' + @endpoint + '.';
                RAISERROR(@error_message, 16, 1);
            END

            -- Read HTTP status code
            EXEC sp_OAGetProperty @obj, 'Status', @status_code OUT;

            -- Read response body
            EXEC sp_OAGetProperty @obj, 'ResponseText', @response_json OUT;

            -- Clean up COM object
            EXEC sp_OADestroy @obj;

            -- ── 4c. Check HTTP status ────────────────────────────────────────
            IF @status_code NOT IN (200, 201)
            BEGIN
                SET @run_status = 'error';
                SET @error_message = 'Pryzma returned HTTP ' + CAST(@status_code AS VARCHAR) +
                                     ' for batch ' + CAST(@batch_num AS VARCHAR) + '.' +
                                     ' Response: ' + LEFT(ISNULL(@response_json, '(empty)'), 500);
                RAISERROR(@error_message, 16, 1);
            END

            -- ── 4d. Parse response and upsert per-record results ─────────────
            -- Extract the top-level extraction_id
            SELECT @extraction_id = JSON_VALUE(@response_json, '$.extraction_id');

            -- Track the last extraction_id for updating pryzma_sync_status
            SET @last_extraction_id = @extraction_id;

            -- Upsert per-record results from the response records[] array
            -- JSON_VALUE path indexes are 0-based; we cross-apply with a numbers
            -- table approach using STRING_SPLIT on a generated sequence.
            -- SQL 2016+ supports OPENJSON which is cleaner:
            MERGE dbo.pryzma_extraction_log AS tgt
            USING (
                SELECT
                    @extraction_id                              AS extraction_id,
                    rec.consumer_id,
                    rec.visit_number,
                    rec.message_type,
                    rec.status                                  AS overall_status,
                    rec.preflight_errors_json                   AS preflight_errors
                FROM OPENJSON(@response_json, '$.records')
                WITH (
                    consumer_id             VARCHAR(50)     '$.consumer_id',
                    visit_number            VARCHAR(50)     '$.visit_number',
                    message_type            VARCHAR(4)      '$.message_type',
                    status                  VARCHAR(50)     '$.status',
                    preflight_errors_json   NVARCHAR(MAX)   '$.preflight_errors' AS JSON
                ) AS rec
            ) AS src
            ON  tgt.consumer_id    = src.consumer_id
            AND tgt.visit_number   = src.visit_number
            AND tgt.extraction_id  = src.extraction_id
            WHEN MATCHED THEN
                UPDATE SET
                    tgt.overall_status    = src.overall_status,
                    tgt.preflight_errors  = src.preflight_errors,
                    tgt.last_updated_at   = GETDATE()
            WHEN NOT MATCHED THEN
                INSERT (extraction_id, consumer_id, visit_number, message_type, overall_status, preflight_errors, last_updated_at)
                VALUES (src.extraction_id, src.consumer_id, src.visit_number, src.message_type, src.overall_status, src.preflight_errors, GETDATE());

            -- Accumulate totals from this batch
            SELECT
                @total_accepted = @total_accepted + ISNULL(JSON_VALUE(@response_json, '$.accepted'), 0),
                @total_rejected = @total_rejected + ISNULL(JSON_VALUE(@response_json, '$.rejected'), 0);

            PRINT 'Batch ' + CAST(@batch_num AS VARCHAR) + ' complete. extraction_id=' + ISNULL(@extraction_id, 'N/A') +
                  '  accepted=' + CAST(ISNULL(JSON_VALUE(@response_json, '$.accepted'), 0) AS VARCHAR) +
                  '  rejected=' + CAST(ISNULL(JSON_VALUE(@response_json, '$.rejected'), 0) AS VARCHAR);

            SET @batch_offset = @batch_offset + @batch_size;
        END -- batch loop

        -- ── 5. Update sync timestamp on full success ────────────────────────
        -- Only advance the timestamp if ALL batches succeeded.
        -- Using @run_start_time (not GETDATE()) so records modified during this
        -- run are caught by the next incremental sync.
        UPDATE dbo.pryzma_sync_status
        SET    last_sync_at       = @run_start_time,
               last_extraction_id = @last_extraction_id,
               updated_at         = GETDATE()
        WHERE  agency_code = @agency_code;

        IF @total_accepted < @total_records
            SET @run_status = 'partial';  -- some records rejected by Pryzma preflight

        -- ── 6. Log run summary ──────────────────────────────────────────────
        INSERT INTO dbo.pryzma_sp_run_log
            (agency_code, run_type, records_sent, accepted, rejected, status, extraction_id)
        VALUES
            (@agency_code, 'push', @total_records, @total_accepted, @total_rejected, @run_status, @last_extraction_id);

        PRINT 'Push complete. Total sent=' + CAST(@total_records AS VARCHAR) +
              '  accepted=' + CAST(@total_accepted AS VARCHAR) +
              '  rejected=' + CAST(@total_rejected AS VARCHAR) +
              '  status=' + @run_status;

    END TRY
    BEGIN CATCH

        -- Ensure COM object is cleaned up if an error occurred mid-request
        IF @obj IS NOT NULL
            EXEC sp_OADestroy @obj;

        SET @error_message = 'ERROR ' + CAST(ERROR_NUMBER() AS VARCHAR) +
                             ' in ' + ISNULL(ERROR_PROCEDURE(), 'usp_pryzma_dbhds_extract_push') +
                             ' at line ' + CAST(ERROR_LINE() AS VARCHAR) + ': ' +
                             ERROR_MESSAGE();

        -- Log the failure (sync timestamp NOT updated — next run will retry)
        INSERT INTO dbo.pryzma_sp_run_log
            (agency_code, run_type, records_sent, accepted, rejected, status, error_message)
        VALUES
            (@agency_code, 'push', @total_records, @total_accepted, @total_rejected, 'error', @error_message);

        -- Re-raise so SQL Agent marks the job step FAILED
        RAISERROR(@error_message, 16, 1);

    END CATCH

    DROP TABLE IF EXISTS #records_to_push;
END
GO


-- ==============================================================================
-- SECTION 4 – usp_pryzma_results_query
-- ==============================================================================
/*
Results query stored procedure.  Runs at 4:00 PM after Pryzma has submitted
HL7 messages to DBHDS and (ideally) received ACK/NAK responses.

For each extraction_id where we pushed records but have no state_status yet,
this SP calls Pryzma's GET /api/v1/extraction-results endpoint and writes
the AA/AE/AR status back to pryzma_extraction_log.

NOTE: GET /api/v1/extraction-results is a planned Pryzma endpoint that has
not yet been built (as of 2026-02-23).  This SP is scaffolded against the
agreed API contract and will be inoperable until that endpoint exists.
See NextGen-SP-Integration-Plan.md §3 Phase 6 for the full response schema.
*/
IF OBJECT_ID('dbo.usp_pryzma_results_query', 'P') IS NOT NULL
    DROP PROCEDURE dbo.usp_pryzma_results_query;
GO

CREATE PROCEDURE dbo.usp_pryzma_results_query
    @agency_code    VARCHAR(10)     = '23A',
    @api_key        VARCHAR(200),
    @pryzma_url     VARCHAR(500)    = 'https://pryzma-sre-demo-production.up.railway.app'
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @endpoint           VARCHAR(600);
    DECLARE @auth_header        VARCHAR(300)    = 'Bearer ' + @api_key;
    DECLARE @extraction_id      VARCHAR(100);
    DECLARE @response_json      NVARCHAR(MAX);
    DECLARE @obj                INT;
    DECLARE @hr                 INT;
    DECLARE @status_code        INT;
    DECLARE @error_message      NVARCHAR(MAX);
    DECLARE @records_updated    INT             = 0;
    DECLARE @run_status         VARCHAR(20)     = 'success';

    BEGIN TRY

        -- ── Find extraction_ids awaiting state ACK ──────────────────────────
        -- These are records Pryzma accepted (passed preflight and were submitted
        -- to DBHDS) but for which we have not yet received an AA/AE/AR result.
        DECLARE eid_cursor CURSOR LOCAL FAST_FORWARD FOR
            SELECT DISTINCT extraction_id
            FROM   dbo.pryzma_extraction_log
            WHERE  overall_status = 'accepted'
              AND  state_status   IS NULL;

        OPEN eid_cursor;
        FETCH NEXT FROM eid_cursor INTO @extraction_id;

        WHILE @@FETCH_STATUS = 0
        BEGIN
            SET @endpoint = @pryzma_url + '/api/v1/extraction-results?extraction_id=' + @extraction_id;
            SET @response_json = NULL;

            -- ── HTTP GET via OLE Automation ─────────────────────────────────
            -- SQL 2022 alternative (commented):
            -- EXEC sp_invoke_external_rest_endpoint
            --     @url      = @endpoint,
            --     @method   = 'GET',
            --     @headers  = N'{"Authorization":"' + @auth_header + '"}',
            --     @response = @response_json OUTPUT;

            EXEC @hr = sp_OACreate 'WinHttp.WinHttpRequest.5.1', @obj OUT;
            IF @hr <> 0
            BEGIN
                SET @error_message = 'sp_OACreate failed (hr=' + CAST(@hr AS VARCHAR) + ').';
                RAISERROR(@error_message, 16, 1);
            END

            EXEC sp_OAMethod @obj, 'Open',             NULL, 'GET', @endpoint, FALSE;
            EXEC sp_OAMethod @obj, 'SetRequestHeader', NULL, 'Authorization', @auth_header;
            EXEC sp_OAMethod @obj, 'SetRequestHeader', NULL, 'Accept', 'application/json';
            EXEC sp_OAMethod @obj, 'Send';

            EXEC sp_OAGetProperty @obj, 'Status',       @status_code   OUT;
            EXEC sp_OAGetProperty @obj, 'ResponseText', @response_json OUT;
            EXEC sp_OADestroy @obj;
            SET @obj = NULL;

            IF @status_code = 200
            BEGIN
                -- ── Update state_status from response records[] ─────────────
                UPDATE tgt
                SET    tgt.state_status    = src.state_status,
                       tgt.last_updated_at = GETDATE()
                FROM   dbo.pryzma_extraction_log tgt
                INNER JOIN (
                    SELECT
                        rec.consumer_id,
                        rec.visit_number,
                        rec.state_status
                    FROM OPENJSON(@response_json, '$.records')
                    WITH (
                        consumer_id     VARCHAR(50)  '$.consumer_id',
                        visit_number    VARCHAR(50)  '$.visit_number',
                        state_status    VARCHAR(10)  '$.state_status'
                    ) AS rec
                    WHERE rec.state_status IS NOT NULL
                ) AS src
                    ON  tgt.consumer_id   = src.consumer_id
                    AND tgt.visit_number  = src.visit_number
                    AND tgt.extraction_id = @extraction_id;

                SET @records_updated = @records_updated + @@ROWCOUNT;
            END
            ELSE
            BEGIN
                -- Non-200 for this extraction_id — log but continue to next
                PRINT 'WARNING: Pryzma returned HTTP ' + CAST(@status_code AS VARCHAR) +
                      ' for extraction_id ' + @extraction_id + '. Skipping.';
                SET @run_status = 'partial';
            END

            FETCH NEXT FROM eid_cursor INTO @extraction_id;
        END

        CLOSE eid_cursor;
        DEALLOCATE eid_cursor;

        INSERT INTO dbo.pryzma_sp_run_log
            (agency_code, run_type, records_sent, accepted, rejected, status)
        VALUES
            (@agency_code, 'results_query', @records_updated, NULL, NULL, @run_status);

        PRINT 'Results query complete. State statuses updated for ' + CAST(@records_updated AS VARCHAR) + ' record(s).';

    END TRY
    BEGIN CATCH

        IF @obj IS NOT NULL EXEC sp_OADestroy @obj;
        IF CURSOR_STATUS('local', 'eid_cursor') > -1
        BEGIN
            CLOSE eid_cursor;
            DEALLOCATE eid_cursor;
        END

        SET @error_message = 'ERROR ' + CAST(ERROR_NUMBER() AS VARCHAR) +
                             ' in usp_pryzma_results_query at line ' +
                             CAST(ERROR_LINE() AS VARCHAR) + ': ' + ERROR_MESSAGE();

        INSERT INTO dbo.pryzma_sp_run_log
            (agency_code, run_type, status, error_message)
        VALUES
            (@agency_code, 'results_query', 'error', @error_message);

        RAISERROR(@error_message, 16, 1);

    END CATCH
END
GO


-- ==============================================================================
-- SECTION 5 – SQL AGENT JOB DEFINITIONS
-- ==============================================================================
/*
Three SQL Agent jobs implement the 3x/day schedule.

The @api_key and @pryzma_url values MUST be substituted before running this
script.  Replace the placeholder strings with actual values.

If your NextGen instance uses a named SQL Server instance, change the
@server_name variable at the top of each job block accordingly.

NOTE: These jobs run under the SQL Server Agent service account.  Ensure that
account has EXECUTE permission on the three stored procedures above.
*/

USE msdb;
GO

-- ------------------------------------------------------------------------------
-- Job 1: Pryzma_Push_Morning  (8:00 AM daily)
-- ------------------------------------------------------------------------------
IF NOT EXISTS (SELECT 1 FROM msdb.dbo.sysjobs WHERE name = 'Pryzma_Push_Morning')
BEGIN
    EXEC msdb.dbo.sp_add_job
        @job_name       = N'Pryzma_Push_Morning',
        @description    = N'Extracts new/changed NextGen records since the last push and sends them to the Pryzma SRE (morning run).',
        @enabled        = 1,
        @notify_level_eventlog = 2;  -- log on failure

    EXEC msdb.dbo.sp_add_jobstep
        @job_name       = N'Pryzma_Push_Morning',
        @step_name      = N'Push records to Pryzma',
        @subsystem      = N'TSQL',
        @database_name  = N'NextGenDBName',   -- TODO: replace with actual NextGen DB name
        @command        = N'EXEC dbo.usp_pryzma_dbhds_extract_push
    @agency_code    = ''23A'',
    @api_key        = ''REPLACE_WITH_PRYZMA_API_KEY'',
    @pryzma_url     = ''https://pryzma-sre-demo-production.up.railway.app'';',
        @on_success_action = 1,  -- quit with success
        @on_fail_action    = 2;  -- quit with failure

    EXEC msdb.dbo.sp_add_schedule
        @schedule_name  = N'Pryzma_Push_Morning_Schedule',
        @freq_type      = 4,        -- daily
        @freq_interval  = 1,
        @active_start_time = 080000; -- 08:00:00

    EXEC msdb.dbo.sp_attach_schedule
        @job_name       = N'Pryzma_Push_Morning',
        @schedule_name  = N'Pryzma_Push_Morning_Schedule';

    EXEC msdb.dbo.sp_add_jobserver
        @job_name       = N'Pryzma_Push_Morning',
        @server_name    = N'(LOCAL)';

    PRINT 'Created SQL Agent job: Pryzma_Push_Morning (8:00 AM daily).';
END
ELSE
    PRINT 'SQL Agent job Pryzma_Push_Morning already exists — skipping.';
GO

-- ------------------------------------------------------------------------------
-- Job 2: Pryzma_Push_Midday  (12:00 PM daily)
-- ------------------------------------------------------------------------------
IF NOT EXISTS (SELECT 1 FROM msdb.dbo.sysjobs WHERE name = 'Pryzma_Push_Midday')
BEGIN
    EXEC msdb.dbo.sp_add_job
        @job_name       = N'Pryzma_Push_Midday',
        @description    = N'Extracts new/changed NextGen records since the morning push and sends them to the Pryzma SRE (midday run, picks up clinician corrections).',
        @enabled        = 1,
        @notify_level_eventlog = 2;

    EXEC msdb.dbo.sp_add_jobstep
        @job_name       = N'Pryzma_Push_Midday',
        @step_name      = N'Push records to Pryzma',
        @subsystem      = N'TSQL',
        @database_name  = N'NextGenDBName',   -- TODO: replace with actual NextGen DB name
        @command        = N'EXEC dbo.usp_pryzma_dbhds_extract_push
    @agency_code    = ''23A'',
    @api_key        = ''REPLACE_WITH_PRYZMA_API_KEY'',
    @pryzma_url     = ''https://pryzma-sre-demo-production.up.railway.app'';',
        @on_success_action = 1,
        @on_fail_action    = 2;

    EXEC msdb.dbo.sp_add_schedule
        @schedule_name  = N'Pryzma_Push_Midday_Schedule',
        @freq_type      = 4,
        @freq_interval  = 1,
        @active_start_time = 120000; -- 12:00:00

    EXEC msdb.dbo.sp_attach_schedule
        @job_name       = N'Pryzma_Push_Midday',
        @schedule_name  = N'Pryzma_Push_Midday_Schedule';

    EXEC msdb.dbo.sp_add_jobserver
        @job_name       = N'Pryzma_Push_Midday',
        @server_name    = N'(LOCAL)';

    PRINT 'Created SQL Agent job: Pryzma_Push_Midday (12:00 PM daily).';
END
ELSE
    PRINT 'SQL Agent job Pryzma_Push_Midday already exists — skipping.';
GO

-- ------------------------------------------------------------------------------
-- Job 3: Pryzma_Results_Query  (4:00 PM daily)
-- ------------------------------------------------------------------------------
/*
Runs after the 3:00 PM DBHDS submission window.  Queries Pryzma for the
state ACK/NAK results (AA/AE/AR) on records submitted in today's HL7 batch.

DEPENDENCY: Requires GET /api/v1/extraction-results to be deployed in Pryzma.
            This job will produce HTTP errors until that endpoint exists.
*/
IF NOT EXISTS (SELECT 1 FROM msdb.dbo.sysjobs WHERE name = 'Pryzma_Results_Query')
BEGIN
    EXEC msdb.dbo.sp_add_job
        @job_name       = N'Pryzma_Results_Query',
        @description    = N'Queries Pryzma for DBHDS ACK/NAK state results and writes them back to the NextGen tracking table.',
        @enabled        = 1,
        @notify_level_eventlog = 2;

    EXEC msdb.dbo.sp_add_jobstep
        @job_name       = N'Pryzma_Results_Query',
        @step_name      = N'Query results from Pryzma',
        @subsystem      = N'TSQL',
        @database_name  = N'NextGenDBName',   -- TODO: replace with actual NextGen DB name
        @command        = N'EXEC dbo.usp_pryzma_results_query
    @agency_code    = ''23A'',
    @api_key        = ''REPLACE_WITH_PRYZMA_API_KEY'',
    @pryzma_url     = ''https://pryzma-sre-demo-production.up.railway.app'';',
        @on_success_action = 1,
        @on_fail_action    = 2;

    EXEC msdb.dbo.sp_add_schedule
        @schedule_name  = N'Pryzma_Results_Query_Schedule',
        @freq_type      = 4,
        @freq_interval  = 1,
        @active_start_time = 160000; -- 16:00:00

    EXEC msdb.dbo.sp_attach_schedule
        @job_name       = N'Pryzma_Results_Query',
        @schedule_name  = N'Pryzma_Results_Query_Schedule';

    EXEC msdb.dbo.sp_add_jobserver
        @job_name       = N'Pryzma_Results_Query',
        @server_name    = N'(LOCAL)';

    PRINT 'Created SQL Agent job: Pryzma_Results_Query (4:00 PM daily).';
END
ELSE
    PRINT 'SQL Agent job Pryzma_Results_Query already exists — skipping.';
GO

USE master;
GO

-- ==============================================================================
-- END OF SCRIPT
-- ==============================================================================
/*
DEPLOYMENT CHECKLIST:
  [ ] OLE Automation Procedures enabled (Section 1)
  [ ] Tables created (Section 2)
  [ ] pryzma_sync_status seeded with correct initial last_sync_at
  [ ] usp_pryzma_dbhds_extract_push created (Section 3)
  [ ] usp_pryzma_results_query created (Section 4)
  [ ] SQL Agent jobs created (Section 5)
  [ ] Replace 'NextGenDBName' in all three job steps with actual DB name
  [ ] Replace 'REPLACE_WITH_PRYZMA_API_KEY' in all three job steps
  [ ] Confirm SQL Server can reach pryzma-sre-demo-production.up.railway.app:443
  [ ] Run manual test: EXEC dbo.usp_pryzma_dbhds_extract_push @agency_code='23A',
          @api_key='<key>', @pryzma_url='https://...', @force_full_sync=1
  [ ] Verify pryzma_extraction_log populated after test run
  [ ] Verify pryzma_sp_run_log shows 'success' or 'partial' (not 'error')
  [ ] Confirm DBHDS program exclusion filter in vw_pryzma_dbhds_extract with
      Fairfax CSB (affects ZAA.24 first-available-appointment subquery)

PENDING (not blocking push SP):
  [ ] GET /api/v1/extraction-results endpoint must be built in Pryzma before
      Pryzma_Results_Query job will function
*/
