/*
================================================================================
Purpose:    NextGen → Pryzma SRE Push: Stored Procedures and Supporting Objects

            Extracts new/changed behavioral health encounter records from the
            NextGen EHR database and pushes them to the Pryzma State Reporting
            Engine (SRE) via its REST API.  Per-record accept/reject results are
            written back to NextGen-side tracking tables so that:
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

Parameters: N/A — file-level script.  See individual SP headers for parameters.

Tables:     dbo.pryzma_sync_status      – write (created in Section 2)
            dbo.pryzma_extraction_log   – write (created in Section 2)
            dbo.pryzma_sp_run_log       – write (created in Section 2)
            dbo.vw_pryzma_dbhds_extract – read  (must exist; see nextgen-sql-view-template.sql)

Schedule:
              8:00 AM  –  Pryzma_Push_Morning   (usp_pryzma_dbhds_extract_push)
             12:00 PM  –  Pryzma_Push_Midday    (usp_pryzma_dbhds_extract_push)
              4:00 PM  –  Pryzma_Results_Query  (usp_pryzma_results_query)

            The 3:00 PM HL7 submission window to DBHDS is triggered by Pryzma
            internally.  The 4:00 PM run queries for ACK/NAK results from that
            submission.

Author:     Xpio Health LLC
Created:    2026-02-23

Notes:      - Targets SQL Server 2016–2019; uses OLE Automation for HTTP calls.
              A commented SQL Server 2022 alternative is included in each SP.
            - The results query SP (Section 4) depends on GET
              /api/v1/extraction-results, which is a planned Pryzma endpoint
              not yet built as of 2026-02-23.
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
        last_sync_at        DATETIME        NULL,       -- NULL = never synced; triggers full historical load
        last_extraction_id  VARCHAR(100)    NULL,       -- last extraction_id returned by Pryzma
        updated_at          DATETIME        NOT NULL DEFAULT GETDATE(),
        CONSTRAINT PK_pryzma_sync_status PRIMARY KEY (agency_code)
    );

    -- Seed the initial row for Fairfax CSB.
    -- Set last_sync_at = NULL to trigger a full historical load on the first run,
    -- or set it to a specific date to limit the initial load window.
    INSERT INTO dbo.pryzma_sync_status (agency_code, last_sync_at)
    VALUES (
        '23A',  -- Fairfax-Falls Church CSB agency reporting code (MSH-4); see customers table
        NULL
    );

    PRINT 'Created dbo.pryzma_sync_status and seeded Fairfax CSB row (agency_code = ''23A'').';
END
ELSE
    PRINT 'dbo.pryzma_sync_status already exists — skipping create.';
GO

-- ------------------------------------------------------------------------------
-- pryzma_extraction_log
-- Per-record results returned by Pryzma after each push.  Accumulates across
-- runs; the push SP upserts (MERGE) on (consumer_id, visit_number, extraction_id).
-- state_status is NULL until the results-query SP fills it in from DBHDS ACK.
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.pryzma_extraction_log', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.pryzma_extraction_log (
        id                  INT             NOT NULL IDENTITY(1,1),
        extraction_id       VARCHAR(100)    NOT NULL,   -- e.g. EXT-23A-20260218080000
        consumer_id         VARCHAR(50)     NOT NULL,
        visit_number        VARCHAR(50)     NOT NULL,
        message_type        VARCHAR(4)      NULL,       -- A01 | A03 | A08
        overall_status      VARCHAR(50)     NULL,       -- 'accepted' | 'rejected'
        preflight_errors    NVARCHAR(MAX)   NULL,       -- JSON blob of Pryzma preflight error details
        state_status        VARCHAR(10)     NULL,       -- AA | AE | AR (populated from DBHDS ACK)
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
================================================================================
Purpose:    Extracts new/changed behavioral health records from NextGen via
            vw_pryzma_dbhds_extract and pushes them to the Pryzma SRE
            POST /api/v1/extract endpoint in batches.

            On success, writes per-record accept/reject status to
            pryzma_extraction_log and advances the sync timestamp in
            pryzma_sync_status so the next run fetches only new changes.

            On failure, the sync timestamp is NOT advanced so the next run
            retries the same window automatically.

Parameters: @agency_code     VARCHAR(10)  – Agency reporting code used in HL7 MSH-4.
                                            Default '23A' = Fairfax-Falls Church CSB.
                                            Must match a row in pryzma_sync_status.
            @api_key         VARCHAR(200) – Pryzma bearer token. Passed from SQL
                                            Agent job step; never hard-coded here.
            @pryzma_url      VARCHAR(500) – Pryzma base URL (no trailing slash).
                                            Default targets the Railway demo environment.
            @batch_size      INT          – Records per HTTP POST. Default 100.
            @force_full_sync BIT          – 0 = incremental (default).
                                            1 = ignore last_sync_at; full historical load.

Tables:     dbo.vw_pryzma_dbhds_extract  – read  (NextGen view; field names must match
                                                   ExtractRecord interface in
                                                   app/api/v1/extract/route.ts)
            dbo.pryzma_sync_status        – read/write (sync window tracking)
            dbo.pryzma_extraction_log     – write (per-record Pryzma response)
            dbo.pryzma_sp_run_log         – write (run audit)

Author:     Xpio Health LLC
Created:    2026-02-23

Notes:      - Uses OLE Automation (WinHttp.WinHttpRequest.5.1) for HTTP POST.
              Requires 'Ole Automation Procedures' enabled (see Section 1).
            - SQL Server 2022 alternative using sp_invoke_external_rest_endpoint
              is included as a commented block within the batch loop.
================================================================================
*/
IF OBJECT_ID('dbo.usp_pryzma_dbhds_extract_push', 'P') IS NOT NULL
    DROP PROCEDURE dbo.usp_pryzma_dbhds_extract_push;
GO

CREATE PROCEDURE dbo.usp_pryzma_dbhds_extract_push
    @agency_code        VARCHAR(10)     = '23A',    -- Fairfax-Falls Church CSB agency reporting code (MSH-4); see customers table
    @api_key            VARCHAR(200),               -- Pryzma bearer token; passed from SQL Agent job step (never hard-coded)
    @pryzma_url         VARCHAR(500)    = 'https://pryzma-sre-demo-production.up.railway.app',  -- Pryzma SRE demo/sandbox on Railway; replace with production URL for go-live
    @batch_size         INT             = 100,      -- Records per HTTP POST; practical payload limit — no hard Pryzma API constraint documented
    @force_full_sync    BIT             = 0
AS
BEGIN
    SET NOCOUNT ON;

    -- ── Local variables ────────────────────────────────────────────────────
    DECLARE @RunStartTime       DATETIME        = GETDATE();
    DECLARE @LastSync           DATETIME;
    DECLARE @ExtractionRunId    VARCHAR(100);
    DECLARE @Endpoint           VARCHAR(600);
    DECLARE @TotalRecords       INT             = 0;
    DECLARE @TotalAccepted      INT             = 0;
    DECLARE @TotalRejected      INT             = 0;
    DECLARE @BatchOffset        INT             = 0;
    DECLARE @BatchNumber        INT             = 0;
    DECLARE @BatchJson          NVARCHAR(MAX);
    DECLARE @ResponseJson       NVARCHAR(MAX);
    DECLARE @ExtractionId       VARCHAR(100);
    DECLARE @RunStatus          VARCHAR(20)     = 'success';
    DECLARE @ErrorMessage       NVARCHAR(MAX)   = NULL;
    DECLARE @LastExtractionId   VARCHAR(100)    = NULL;

    -- OLE Automation handle and return code
    DECLARE @OleObject          INT;
    DECLARE @OleHResult         INT;
    DECLARE @AuthHeader         VARCHAR(300);
    DECLARE @HttpStatusCode     INT;

    -- ── Build endpoint and auth header ─────────────────────────────────────
    SET @Endpoint       = @pryzma_url + '/api/v1/extract';
    SET @AuthHeader     = 'Bearer ' + @api_key;
    -- Build a unique run ID from the timestamp; used by Pryzma to correlate batches
    SET @ExtractionRunId = 'SP-RUN-' + REPLACE(REPLACE(REPLACE(CONVERT(VARCHAR(19), @RunStartTime, 120), '-', ''), ' ', '-'), ':', '');

    BEGIN TRY

        -- ── 1. Determine sync window ────────────────────────────────────────
        IF @force_full_sync = 1
        BEGIN
            SET @LastSync = '2000-01-01 00:00:00';
            -- Sentinel date: pre-dates all valid encounter records in any Fairfax CSB deployment
            PRINT 'Force full sync requested — using cutoff date 2000-01-01.';
        END
        ELSE
        BEGIN
            SELECT @LastSync = SyncStatus.last_sync_at
            FROM   dbo.pryzma_sync_status AS SyncStatus
            WHERE  SyncStatus.agency_code = @agency_code;

            IF @LastSync IS NULL
            BEGIN
                -- NULL means the row exists but has never completed a successful push;
                -- treat identically to force_full_sync to load all historical records.
                SET @LastSync = '2000-01-01 00:00:00';
                -- Sentinel date: pre-dates all valid encounter records in any Fairfax CSB deployment
                PRINT 'No previous sync found — performing initial full load.';
            END
        END

        -- ── 2. Fetch records into temp table ───────────────────────────────
        -- Column names must exactly match the ExtractRecord interface in
        -- app/api/v1/extract/route.ts.  vw_pryzma_dbhds_extract provides them
        -- in the correct shape; no mapping is required here.
        -- NOTE: vw_pryzma_dbhds_extract must exist in this database.
        --       See docs/nextgen-sql-view-template.sql for the view definition.
        SELECT
            -- Row number used for offset-based batching; not sent to Pryzma
            ROW_NUMBER() OVER (ORDER BY (SELECT NULL))      AS RowNumber,

            -- Message identification
            ExtractView.determined_msg_type,
            ExtractView.consumer_id,
            ExtractView.visit_number,

            -- PID – demographics
            ExtractView.first_name,
            ExtractView.last_name,
            ExtractView.middle_name,
            ExtractView.date_of_birth,
            ExtractView.gender_code,
            ExtractView.race_code,
            ExtractView.hispanic_origin_code,
            ExtractView.military_status,
            ExtractView.ssn,
            ExtractView.street_address,
            ExtractView.city,
            ExtractView.state,
            ExtractView.zip_code,
            ExtractView.phone,
            ExtractView.email,

            -- PV1 – visit
            ExtractView.patient_class,
            ExtractView.referral_source_code,
            ExtractView.admission_date,
            ExtractView.discharge_date,
            ExtractView.discharge_status,

            -- ZAA – behavioral health (fields 1-28)
            ExtractView.zaa_type_of_residence,
            ExtractView.zaa_school_attendance,
            ExtractView.zaa_education_level,
            ExtractView.zaa_employment_status,
            ExtractView.zaa_prior_episodes,
            ExtractView.zaa_drug_type_primary,
            ExtractView.zaa_method_primary,
            ExtractView.zaa_frequency_primary,
            ExtractView.zaa_age_first_use_primary,
            ExtractView.zaa_drug_type_secondary,
            ExtractView.zaa_method_secondary,
            ExtractView.zaa_frequency_secondary,
            ExtractView.zaa_age_first_use_secondary,
            ExtractView.zaa_drug_type_tertiary,
            ExtractView.zaa_method_tertiary,
            ExtractView.zaa_frequency_tertiary,
            ExtractView.zaa_age_first_use_tertiary,
            ExtractView.zaa_arrests_prior_30,
            ExtractView.zaa_social_connectedness,
            ExtractView.zaa_smi_sed_status,
            ExtractView.zaa_system_transaction_type,
            ExtractView.zaa_client_transaction_type,
            ExtractView.zaa_discharge_client_tran_type,
            ExtractView.zaa_first_available_appt,
            ExtractView.zaa_female_dependent_children,
            ExtractView.zaa_independent_living,
            ExtractView.zaa_pregnant_status,
            ExtractView.zaa_gender_identity,

            -- ZAA – assessments (fields 29-52)
            ExtractView.zaa_assessment_columbia_date,
            ExtractView.zaa_assessment_columbia_value,
            ExtractView.zaa_assessment_bmi_date,
            ExtractView.zaa_assessment_bmi_value,
            ExtractView.zaa_assessment_bmi_followup_date,
            ExtractView.zaa_assessment_bmi_followup_value,
            ExtractView.zaa_assessment_phq9_date,
            ExtractView.zaa_assessment_phq9_value,
            ExtractView.zaa_assessment_same_day_access_date,
            ExtractView.zaa_assessment_same_day_access_value,
            ExtractView.zaa_assessment_first_appt_offered_date,
            ExtractView.zaa_assessment_first_appt_offered_value,
            ExtractView.zaa_assessment_primary_care_date,
            ExtractView.zaa_assessment_primary_care_value,
            ExtractView.zaa_assessment_antipsychotic_date,
            ExtractView.zaa_assessment_antipsychotic_value,
            ExtractView.zaa_assessment_metabolic_date,
            ExtractView.zaa_assessment_metabolic_value,
            ExtractView.zaa_assessment_dla20_date,
            ExtractView.zaa_assessment_dla20_value,
            ExtractView.zaa_assessment_referral_dest_date,
            ExtractView.zaa_assessment_referral_dest_value,
            ExtractView.zaa_assessment_tuberculosis_date,
            ExtractView.zaa_assessment_tuberculosis_value,

            -- Diagnosis – primary only; Pryzma accepts a diagnoses[] array per record
            ExtractView.primary_diagnosis_code,
            ExtractView.primary_diagnosis_description,
            ExtractView.primary_diagnosis_start_date,

            -- Insurance – primary only; Pryzma accepts an insurances[] array per record
            ExtractView.insurance_type,
            ExtractView.plan_name,
            ExtractView.medicaid_number,
            ExtractView.policy_number,

            -- Change tracking – used for the incremental sync WHERE clause
            ExtractView.source_modified_at

        INTO #records_to_push
        FROM dbo.vw_pryzma_dbhds_extract AS ExtractView
        WHERE ExtractView.source_modified_at > @LastSync;

        SET @TotalRecords = @@ROWCOUNT;

        -- ── 3. Nothing to push? ─────────────────────────────────────────────
        IF @TotalRecords = 0
        BEGIN
            INSERT INTO dbo.pryzma_sp_run_log
                (agency_code, run_type, records_sent, accepted, rejected, status)
            VALUES
                (@agency_code, 'push', 0, 0, 0, 'nothing_to_push');

            PRINT 'No records modified since last sync (' + CONVERT(VARCHAR(20), @LastSync, 120) + '). Nothing to push.';
            RETURN;
        END

        PRINT CAST(@TotalRecords AS VARCHAR) + ' record(s) to push in batches of ' + CAST(@batch_size AS VARCHAR) + '.';

        -- ── 4. Batch loop ───────────────────────────────────────────────────
        WHILE @BatchOffset < @TotalRecords
        BEGIN
            SET @BatchNumber = @BatchNumber + 1;

            -- ── 4a. Build JSON payload ──────────────────────────────────────
            -- Wrap the batch in the envelope Pryzma's extract endpoint expects:
            --   { "agency_code": "23A", "extraction_run_id": "...", "records": [...] }
            -- NULL fields are serialised as JSON null — Pryzma's validation engine
            -- evaluates them against DBHDS business rules (31 rules, 24 code tables).
            -- diagnoses and insurances are nested single-element arrays here;
            -- expand to subquery arrays when multi-diagnosis support is added via
            -- vw_pryzma_dbhds_diagnoses.

            DECLARE @RecordsJson NVARCHAR(MAX);

            SELECT @RecordsJson = (
                SELECT
                    BatchRecord.determined_msg_type,
                    BatchRecord.consumer_id,
                    BatchRecord.visit_number,
                    BatchRecord.first_name,
                    BatchRecord.last_name,
                    BatchRecord.middle_name,
                    BatchRecord.date_of_birth,
                    BatchRecord.gender_code,
                    BatchRecord.race_code,
                    BatchRecord.hispanic_origin_code,
                    BatchRecord.military_status,
                    BatchRecord.ssn,
                    BatchRecord.street_address,
                    BatchRecord.city,
                    BatchRecord.state,
                    BatchRecord.zip_code,
                    BatchRecord.phone,
                    BatchRecord.email,
                    BatchRecord.patient_class,
                    BatchRecord.referral_source_code,
                    BatchRecord.admission_date,
                    BatchRecord.discharge_date,
                    BatchRecord.discharge_status,
                    BatchRecord.zaa_type_of_residence,
                    BatchRecord.zaa_school_attendance,
                    BatchRecord.zaa_education_level,
                    BatchRecord.zaa_employment_status,
                    BatchRecord.zaa_prior_episodes,
                    BatchRecord.zaa_drug_type_primary,
                    BatchRecord.zaa_method_primary,
                    BatchRecord.zaa_frequency_primary,
                    BatchRecord.zaa_age_first_use_primary,
                    BatchRecord.zaa_drug_type_secondary,
                    BatchRecord.zaa_method_secondary,
                    BatchRecord.zaa_frequency_secondary,
                    BatchRecord.zaa_age_first_use_secondary,
                    BatchRecord.zaa_drug_type_tertiary,
                    BatchRecord.zaa_method_tertiary,
                    BatchRecord.zaa_frequency_tertiary,
                    BatchRecord.zaa_age_first_use_tertiary,
                    BatchRecord.zaa_arrests_prior_30,
                    BatchRecord.zaa_social_connectedness,
                    BatchRecord.zaa_smi_sed_status,
                    BatchRecord.zaa_system_transaction_type,
                    BatchRecord.zaa_client_transaction_type,
                    BatchRecord.zaa_discharge_client_tran_type,
                    BatchRecord.zaa_first_available_appt,
                    BatchRecord.zaa_female_dependent_children,
                    BatchRecord.zaa_independent_living,
                    BatchRecord.zaa_pregnant_status,
                    BatchRecord.zaa_gender_identity,
                    BatchRecord.zaa_assessment_columbia_date,
                    BatchRecord.zaa_assessment_columbia_value,
                    BatchRecord.zaa_assessment_bmi_date,
                    BatchRecord.zaa_assessment_bmi_value,
                    BatchRecord.zaa_assessment_bmi_followup_date,
                    BatchRecord.zaa_assessment_bmi_followup_value,
                    BatchRecord.zaa_assessment_phq9_date,
                    BatchRecord.zaa_assessment_phq9_value,
                    BatchRecord.zaa_assessment_same_day_access_date,
                    BatchRecord.zaa_assessment_same_day_access_value,
                    BatchRecord.zaa_assessment_first_appt_offered_date,
                    BatchRecord.zaa_assessment_first_appt_offered_value,
                    BatchRecord.zaa_assessment_primary_care_date,
                    BatchRecord.zaa_assessment_primary_care_value,
                    BatchRecord.zaa_assessment_antipsychotic_date,
                    BatchRecord.zaa_assessment_antipsychotic_value,
                    BatchRecord.zaa_assessment_metabolic_date,
                    BatchRecord.zaa_assessment_metabolic_value,
                    BatchRecord.zaa_assessment_dla20_date,
                    BatchRecord.zaa_assessment_dla20_value,
                    BatchRecord.zaa_assessment_referral_dest_date,
                    BatchRecord.zaa_assessment_referral_dest_value,
                    BatchRecord.zaa_assessment_tuberculosis_date,
                    BatchRecord.zaa_assessment_tuberculosis_value,
                    -- Diagnoses serialised as a single-element array (primary only)
                    (
                        SELECT
                            1                                           AS set_id,
                            BatchRecord.primary_diagnosis_code          AS code,
                            BatchRecord.primary_diagnosis_description   AS DiagnosisDescription,
                            BatchRecord.primary_diagnosis_start_date    AS start_date
                        WHERE BatchRecord.primary_diagnosis_code IS NOT NULL
                        FOR JSON PATH
                    ) AS diagnoses,
                    -- Insurances serialised as a single-element array (primary only)
                    (
                        SELECT
                            1                               AS set_id,
                            BatchRecord.insurance_type,
                            BatchRecord.plan_name,
                            BatchRecord.medicaid_number,
                            BatchRecord.policy_number
                        WHERE BatchRecord.medicaid_number IS NOT NULL
                           OR BatchRecord.policy_number   IS NOT NULL
                        FOR JSON PATH
                    ) AS insurances
                FROM #records_to_push AS BatchRecord
                WHERE BatchRecord.RowNumber >  @BatchOffset
                  AND BatchRecord.RowNumber <= @BatchOffset + @batch_size
                FOR JSON PATH
            );

            SET @BatchJson =
                '{"agency_code":"' + @agency_code + '",' +
                '"extraction_run_id":"' + @ExtractionRunId + '-B' + CAST(@BatchNumber AS VARCHAR) + '",' +
                '"records":' + ISNULL(@RecordsJson, '[]') + '}';

            -- ── 4b. HTTP POST via OLE Automation ────────────────────────────
            -- Creates a WinHttp COM object, sends the JSON payload synchronously,
            -- and reads the response.
            --
            -- SQL Server 2022 / Azure SQL alternative (cleaner, no OLE Automation):
            -- Uncomment the block below and remove the OLE Automation block
            -- after upgrading the SQL Server instance to 2022+.
            --
            -- EXEC sp_invoke_external_rest_endpoint
            --     @url     = @Endpoint,
            --     @method  = 'POST',
            --     @headers = N'{"Authorization":"' + @AuthHeader + '","Content-Type":"application/json"}',
            --     @payload = @BatchJson,
            --     @response = @ResponseJson OUTPUT;

            SET @ResponseJson = NULL;

            -- Create WinHttp COM object
            EXEC @OleHResult = sp_OACreate 'WinHttp.WinHttpRequest.5.1', @OleObject OUT;
            IF @OleHResult <> 0
            BEGIN
                SET @ErrorMessage = 'sp_OACreate failed (hr=' + CAST(@OleHResult AS VARCHAR) + '). Ensure OLE Automation Procedures is enabled (see Section 1).';
                RAISERROR(@ErrorMessage, 16, 1);
            END

            -- Open POST request
            EXEC @OleHResult = sp_OAMethod @OleObject, 'Open', NULL, 'POST', @Endpoint, FALSE;
            IF @OleHResult <> 0
            BEGIN
                EXEC sp_OADestroy @OleObject;
                SET @ErrorMessage = 'WinHttpRequest.Open failed (hr=' + CAST(@OleHResult AS VARCHAR) + ').';
                RAISERROR(@ErrorMessage, 16, 1);
            END

            -- Set request headers
            EXEC @OleHResult = sp_OAMethod @OleObject, 'SetRequestHeader', NULL, 'Authorization',  @AuthHeader;
            EXEC @OleHResult = sp_OAMethod @OleObject, 'SetRequestHeader', NULL, 'Content-Type',   'application/json';
            EXEC @OleHResult = sp_OAMethod @OleObject, 'SetRequestHeader', NULL, 'Accept',         'application/json';

            -- Send request body
            EXEC @OleHResult = sp_OAMethod @OleObject, 'Send', NULL, @BatchJson;
            IF @OleHResult <> 0
            BEGIN
                EXEC sp_OADestroy @OleObject;
                SET @ErrorMessage = 'WinHttpRequest.Send failed (hr=' + CAST(@OleHResult AS VARCHAR) + '). Check network connectivity to ' + @Endpoint + '.';
                RAISERROR(@ErrorMessage, 16, 1);
            END

            -- Read HTTP status code and response body
            EXEC sp_OAGetProperty @OleObject, 'Status',       @HttpStatusCode OUT;
            EXEC sp_OAGetProperty @OleObject, 'ResponseText', @ResponseJson   OUT;

            -- Release COM object immediately after reading response
            EXEC sp_OADestroy @OleObject;

            -- ── 4c. Check HTTP status ────────────────────────────────────────
            -- 200 OK = record processed (existing visit updated)
            -- 201 Created = record processed (new visit stored)
            -- Any other code = Pryzma returned an error; abort this batch
            IF @HttpStatusCode NOT IN (200, 201)
            BEGIN
                SET @RunStatus    = 'error';
                SET @ErrorMessage = 'Pryzma returned HTTP ' + CAST(@HttpStatusCode AS VARCHAR) +
                                    ' for batch ' + CAST(@BatchNumber AS VARCHAR) + '.' +
                                    ' Response: ' + LEFT(ISNULL(@ResponseJson, '(empty)'), 500);
                                    -- Truncate response to 500 chars to prevent oversized error log entries
                RAISERROR(@ErrorMessage, 16, 1);
            END

            -- ── 4d. Parse response and upsert per-record results ─────────────
            -- Extract the top-level extraction_id from the Pryzma response
            SELECT @ExtractionId = JSON_VALUE(@ResponseJson, '$.extraction_id');

            -- Carry the most recent extraction_id forward for updating pryzma_sync_status
            SET @LastExtractionId = @ExtractionId;

            -- Upsert per-record status using OPENJSON (SQL 2016+) to parse the
            -- response records[] array without a cursor
            MERGE dbo.pryzma_extraction_log AS ExtractionLogTarget
            USING (
                SELECT
                    @ExtractionId                                   AS extraction_id,
                    ResponseRecord.consumer_id                      AS consumer_id,
                    ResponseRecord.visit_number                     AS visit_number,
                    ResponseRecord.message_type                     AS message_type,
                    ResponseRecord.status                           AS overall_status,
                    ResponseRecord.preflight_errors_json            AS preflight_errors
                FROM OPENJSON(@ResponseJson, '$.records')
                WITH (
                    consumer_id             VARCHAR(50)     '$.consumer_id',
                    visit_number            VARCHAR(50)     '$.visit_number',
                    message_type            VARCHAR(4)      '$.message_type',
                    status                  VARCHAR(50)     '$.status',
                    preflight_errors_json   NVARCHAR(MAX)   '$.preflight_errors' AS JSON
                ) AS ResponseRecord
            ) AS PryzmaResponse
            ON  ExtractionLogTarget.consumer_id   = PryzmaResponse.consumer_id
            AND ExtractionLogTarget.visit_number  = PryzmaResponse.visit_number
            AND ExtractionLogTarget.extraction_id = PryzmaResponse.extraction_id
            WHEN MATCHED THEN
                UPDATE SET
                    ExtractionLogTarget.overall_status   = PryzmaResponse.overall_status,
                    ExtractionLogTarget.preflight_errors = PryzmaResponse.preflight_errors,
                    ExtractionLogTarget.last_updated_at  = GETDATE()
            WHEN NOT MATCHED THEN
                INSERT (extraction_id, consumer_id, visit_number, message_type, overall_status, preflight_errors, last_updated_at)
                VALUES (
                    PryzmaResponse.extraction_id,
                    PryzmaResponse.consumer_id,
                    PryzmaResponse.visit_number,
                    PryzmaResponse.message_type,
                    PryzmaResponse.overall_status,
                    PryzmaResponse.preflight_errors,
                    GETDATE()
                );

            -- Accumulate accepted/rejected totals across batches
            SELECT
                @TotalAccepted = @TotalAccepted + ISNULL(JSON_VALUE(@ResponseJson, '$.accepted'), 0),
                @TotalRejected = @TotalRejected + ISNULL(JSON_VALUE(@ResponseJson, '$.rejected'), 0);

            PRINT 'Batch ' + CAST(@BatchNumber AS VARCHAR) + ' complete.'
                + '  extraction_id=' + ISNULL(@ExtractionId, 'N/A')
                + '  accepted='      + CAST(ISNULL(JSON_VALUE(@ResponseJson, '$.accepted'), 0) AS VARCHAR)
                + '  rejected='      + CAST(ISNULL(JSON_VALUE(@ResponseJson, '$.rejected'), 0) AS VARCHAR);

            SET @BatchOffset = @BatchOffset + @batch_size;
        END -- batch loop

        -- ── 5. Update sync timestamp on full success ────────────────────────
        -- Advance last_sync_at to @RunStartTime (not GETDATE()) so that records
        -- modified during this run are included in the next incremental window.
        -- Only reached if all batches succeeded — partial failures leave the
        -- timestamp unchanged and the next run retries the same window.
        UPDATE dbo.pryzma_sync_status
        SET    last_sync_at       = @RunStartTime,
               last_extraction_id = @LastExtractionId,
               updated_at         = GETDATE()
        WHERE  agency_code = @agency_code;

        -- Downgrade status to 'partial' if Pryzma rejected some records
        -- (those records failed its preflight validation and need clinician fixes)
        IF @TotalAccepted < @TotalRecords
            SET @RunStatus = 'partial';

        -- ── 6. Log run summary ──────────────────────────────────────────────
        INSERT INTO dbo.pryzma_sp_run_log
            (agency_code, run_type, records_sent, accepted, rejected, status, extraction_id)
        VALUES
            (@agency_code, 'push', @TotalRecords, @TotalAccepted, @TotalRejected, @RunStatus, @LastExtractionId);

        PRINT 'Push complete.'
            + '  Total sent=' + CAST(@TotalRecords  AS VARCHAR)
            + '  accepted='   + CAST(@TotalAccepted AS VARCHAR)
            + '  rejected='   + CAST(@TotalRejected AS VARCHAR)
            + '  status='     + @RunStatus;

    END TRY
    BEGIN CATCH

        -- Ensure the COM object is released if an error occurred mid-request
        IF @OleObject IS NOT NULL
            EXEC sp_OADestroy @OleObject;

        SET @ErrorMessage =
            'ERROR ' + CAST(ERROR_NUMBER() AS VARCHAR) +
            ' in '   + ISNULL(ERROR_PROCEDURE(), 'usp_pryzma_dbhds_extract_push') +
            ' line ' + CAST(ERROR_LINE() AS VARCHAR) + ': ' +
            ERROR_MESSAGE();

        -- Log the failure; sync timestamp is NOT updated so the next run retries
        INSERT INTO dbo.pryzma_sp_run_log
            (agency_code, run_type, records_sent, accepted, rejected, status, error_message)
        VALUES
            (@agency_code, 'push', @TotalRecords, @TotalAccepted, @TotalRejected, 'error', @ErrorMessage);

        -- Re-raise so SQL Agent marks the job step FAILED and sends alert
        RAISERROR(@ErrorMessage, 16, 1);

    END CATCH

    DROP TABLE IF EXISTS #records_to_push;
END
GO


-- ==============================================================================
-- SECTION 4 – usp_pryzma_results_query
-- ==============================================================================
/*
================================================================================
Purpose:    Queries the Pryzma SRE for DBHDS state ACK/NAK results on records
            previously pushed and submitted to DBHDS.  Runs at 4:00 PM after
            the 3:00 PM HL7 submission window.

            For each extraction_id in pryzma_extraction_log where the record was
            accepted by Pryzma but has not yet received a state response
            (state_status IS NULL), calls GET /api/v1/extraction-results and
            writes the AA / AE / AR outcome back to pryzma_extraction_log.

Parameters: @agency_code  VARCHAR(10)  – Agency reporting code; see pryzma_sync_status.
                                          Default '23A' = Fairfax-Falls Church CSB.
            @api_key      VARCHAR(200) – Pryzma bearer token; passed from SQL Agent job step.
            @pryzma_url   VARCHAR(500) – Pryzma base URL (no trailing slash).

Tables:     dbo.pryzma_extraction_log  – read/write (state_status updated here)
            dbo.pryzma_sp_run_log      – write (run audit)

Author:     Xpio Health LLC
Created:    2026-02-23

Notes:      - DEPENDENCY: GET /api/v1/extraction-results is a planned Pryzma
              endpoint not yet built as of 2026-02-23.  This SP is scaffolded
              against the agreed API contract and will be inoperable until that
              endpoint exists.  See NextGen-SP-Integration-Plan.md §3 Phase 6.
            - Uses OLE Automation for HTTP GET; same prerequisites as Section 3.
            - SQL Server 2022 alternative included as a commented block.
================================================================================
*/
IF OBJECT_ID('dbo.usp_pryzma_results_query', 'P') IS NOT NULL
    DROP PROCEDURE dbo.usp_pryzma_results_query;
GO

CREATE PROCEDURE dbo.usp_pryzma_results_query
    @agency_code    VARCHAR(10)     = '23A',    -- Fairfax-Falls Church CSB agency reporting code; see customers table
    @api_key        VARCHAR(200),               -- Pryzma bearer token; passed from SQL Agent job step
    @pryzma_url     VARCHAR(500)    = 'https://pryzma-sre-demo-production.up.railway.app'  -- Pryzma SRE demo/sandbox on Railway; replace with production URL for go-live
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @Endpoint           VARCHAR(600);
    DECLARE @AuthHeader         VARCHAR(300)    = 'Bearer ' + @api_key;
    DECLARE @ExtractionId       VARCHAR(100);
    DECLARE @ResponseJson       NVARCHAR(MAX);
    DECLARE @OleObject          INT;
    DECLARE @OleHResult         INT;
    DECLARE @HttpStatusCode     INT;
    DECLARE @ErrorMessage       NVARCHAR(MAX);
    DECLARE @RecordsUpdated     INT             = 0;
    DECLARE @RunStatus          VARCHAR(20)     = 'success';

    BEGIN TRY

        -- ── Find extraction_ids awaiting state ACK ──────────────────────────
        -- Selects distinct extraction IDs where Pryzma accepted the records
        -- (passed preflight + submitted to DBHDS) but no state response yet.
        -- 'accepted' in overall_status means Pryzma accepted them at intake;
        -- state_status IS NULL means DBHDS has not yet returned AA/AE/AR.
        DECLARE ExtractionIdCursor CURSOR LOCAL FAST_FORWARD FOR
            SELECT DISTINCT ExtractionLog.extraction_id
            FROM   dbo.pryzma_extraction_log AS ExtractionLog
            WHERE  ExtractionLog.overall_status = 'accepted'
              AND  ExtractionLog.state_status   IS NULL;

        OPEN ExtractionIdCursor;
        FETCH NEXT FROM ExtractionIdCursor INTO @ExtractionId;

        WHILE @@FETCH_STATUS = 0
        BEGIN
            SET @Endpoint     = @pryzma_url + '/api/v1/extraction-results?extraction_id=' + @ExtractionId;
            SET @ResponseJson = NULL;

            -- ── HTTP GET via OLE Automation ─────────────────────────────────
            -- SQL Server 2022 / Azure SQL alternative:
            -- EXEC sp_invoke_external_rest_endpoint
            --     @url      = @Endpoint,
            --     @method   = 'GET',
            --     @headers  = N'{"Authorization":"' + @AuthHeader + '"}',
            --     @response = @ResponseJson OUTPUT;

            EXEC @OleHResult = sp_OACreate 'WinHttp.WinHttpRequest.5.1', @OleObject OUT;
            IF @OleHResult <> 0
            BEGIN
                SET @ErrorMessage = 'sp_OACreate failed (hr=' + CAST(@OleHResult AS VARCHAR) + ').';
                RAISERROR(@ErrorMessage, 16, 1);
            END

            EXEC sp_OAMethod    @OleObject, 'Open',             NULL, 'GET', @Endpoint, FALSE;
            EXEC sp_OAMethod    @OleObject, 'SetRequestHeader', NULL, 'Authorization', @AuthHeader;
            EXEC sp_OAMethod    @OleObject, 'SetRequestHeader', NULL, 'Accept',        'application/json';
            EXEC sp_OAMethod    @OleObject, 'Send';

            EXEC sp_OAGetProperty @OleObject, 'Status',       @HttpStatusCode OUT;
            EXEC sp_OAGetProperty @OleObject, 'ResponseText', @ResponseJson   OUT;
            EXEC sp_OADestroy     @OleObject;
            SET @OleObject = NULL;

            IF @HttpStatusCode = 200    -- 200 OK: Pryzma returned results for this extraction_id
            BEGIN
                -- Update state_status for each record in this extraction batch
                -- using OPENJSON to parse the response records[] array
                UPDATE ExtractionLogTarget
                SET    ExtractionLogTarget.state_status    = AckRecord.state_status,
                       ExtractionLogTarget.last_updated_at = GETDATE()
                FROM   dbo.pryzma_extraction_log AS ExtractionLogTarget
                INNER JOIN (
                    SELECT
                        AckRecord.consumer_id   AS consumer_id,
                        AckRecord.visit_number  AS visit_number,
                        AckRecord.state_status  AS state_status
                    FROM OPENJSON(@ResponseJson, '$.records')
                    WITH (
                        consumer_id     VARCHAR(50)  '$.consumer_id',
                        visit_number    VARCHAR(50)  '$.visit_number',
                        state_status    VARCHAR(10)  '$.state_status'
                    ) AS AckRecord
                    WHERE AckRecord.state_status IS NOT NULL
                ) AS AckResponse
                    ON  ExtractionLogTarget.consumer_id   = AckResponse.consumer_id
                    AND ExtractionLogTarget.visit_number  = AckResponse.visit_number
                    AND ExtractionLogTarget.extraction_id = @ExtractionId;

                SET @RecordsUpdated = @RecordsUpdated + @@ROWCOUNT;
            END
            ELSE
            BEGIN
                -- Non-200 for this extraction_id: log a warning but continue to the next.
                -- A missing endpoint (404) is expected until GET /api/v1/extraction-results
                -- is deployed in Pryzma; this prevents a single failure from aborting all IDs.
                PRINT 'WARNING: Pryzma returned HTTP ' + CAST(@HttpStatusCode AS VARCHAR) +
                      ' for extraction_id ' + @ExtractionId + '. Skipping.';
                SET @RunStatus = 'partial';
            END

            FETCH NEXT FROM ExtractionIdCursor INTO @ExtractionId;
        END

        CLOSE     ExtractionIdCursor;
        DEALLOCATE ExtractionIdCursor;

        INSERT INTO dbo.pryzma_sp_run_log
            (agency_code, run_type, records_sent, accepted, rejected, status)
        VALUES
            (@agency_code, 'results_query', @RecordsUpdated, NULL, NULL, @RunStatus);

        PRINT 'Results query complete. State statuses updated for ' + CAST(@RecordsUpdated AS VARCHAR) + ' record(s).';

    END TRY
    BEGIN CATCH

        IF @OleObject IS NOT NULL
            EXEC sp_OADestroy @OleObject;

        IF CURSOR_STATUS('local', 'ExtractionIdCursor') > -1
        BEGIN
            CLOSE     ExtractionIdCursor;
            DEALLOCATE ExtractionIdCursor;
        END

        SET @ErrorMessage =
            'ERROR ' + CAST(ERROR_NUMBER() AS VARCHAR) +
            ' in usp_pryzma_results_query line ' + CAST(ERROR_LINE() AS VARCHAR) + ': ' +
            ERROR_MESSAGE();

        INSERT INTO dbo.pryzma_sp_run_log
            (agency_code, run_type, status, error_message)
        VALUES
            (@agency_code, 'results_query', 'error', @ErrorMessage);

        RAISERROR(@ErrorMessage, 16, 1);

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

If the NextGen instance uses a named SQL Server instance (e.g., SERVER\INSTANCE),
change @server_name = N'(LOCAL)' to the appropriate value in each job block.

NOTE: These jobs run under the SQL Server Agent service account.  That account
needs EXECUTE permission on usp_pryzma_dbhds_extract_push and
usp_pryzma_results_query.
*/

USE msdb;
GO

-- ------------------------------------------------------------------------------
-- Job 1: Pryzma_Push_Morning  (8:00 AM daily)
-- ------------------------------------------------------------------------------
IF NOT EXISTS (SELECT 1 FROM msdb.dbo.sysjobs WHERE name = 'Pryzma_Push_Morning')
BEGIN
    EXEC msdb.dbo.sp_add_job
        @job_name              = N'Pryzma_Push_Morning',
        @description           = N'Extracts new/changed NextGen records since the last push and sends them to the Pryzma SRE (morning run).',
        @enabled               = 1,
        @notify_level_eventlog = 2;  -- 2 = log to Windows Event Log on failure (SQL Agent constant)

    EXEC msdb.dbo.sp_add_jobstep
        @job_name          = N'Pryzma_Push_Morning',
        @step_name         = N'Push records to Pryzma',
        @subsystem         = N'TSQL',
        @database_name     = N'NextGenDBName',   -- TODO: replace with actual NextGen database name
        @command           = N'EXEC dbo.usp_pryzma_dbhds_extract_push
    @agency_code    = ''23A'',
    @api_key        = ''REPLACE_WITH_PRYZMA_API_KEY'',
    @pryzma_url     = ''https://pryzma-sre-demo-production.up.railway.app'';',
        @on_success_action = 1,  -- 1 = quit with success (SQL Agent step action constant)
        @on_fail_action    = 2;  -- 2 = quit with failure (SQL Agent step action constant)

    EXEC msdb.dbo.sp_add_schedule
        @schedule_name     = N'Pryzma_Push_Morning_Schedule',
        @freq_type         = 4,         -- 4 = daily frequency (SQL Agent sp_add_schedule constant)
        @freq_interval     = 1,         -- 1 = every 1 day
        @active_start_time = 080000;    -- 08:00:00

    EXEC msdb.dbo.sp_attach_schedule
        @job_name      = N'Pryzma_Push_Morning',
        @schedule_name = N'Pryzma_Push_Morning_Schedule';

    EXEC msdb.dbo.sp_add_jobserver
        @job_name    = N'Pryzma_Push_Morning',
        @server_name = N'(LOCAL)';

    PRINT 'Created SQL Agent job: Pryzma_Push_Morning (8:00 AM daily).';
END
ELSE
    PRINT 'SQL Agent job Pryzma_Push_Morning already exists — skipping.';
GO

-- ------------------------------------------------------------------------------
-- Job 2: Pryzma_Push_Midday  (12:00 PM daily)
-- Picks up clinician corrections made since the 8:00 AM run
-- ------------------------------------------------------------------------------
IF NOT EXISTS (SELECT 1 FROM msdb.dbo.sysjobs WHERE name = 'Pryzma_Push_Midday')
BEGIN
    EXEC msdb.dbo.sp_add_job
        @job_name              = N'Pryzma_Push_Midday',
        @description           = N'Extracts new/changed NextGen records since the morning push and sends them to the Pryzma SRE (midday run, picks up clinician corrections).',
        @enabled               = 1,
        @notify_level_eventlog = 2;  -- 2 = log to Windows Event Log on failure (SQL Agent constant)

    EXEC msdb.dbo.sp_add_jobstep
        @job_name          = N'Pryzma_Push_Midday',
        @step_name         = N'Push records to Pryzma',
        @subsystem         = N'TSQL',
        @database_name     = N'NextGenDBName',   -- TODO: replace with actual NextGen database name
        @command           = N'EXEC dbo.usp_pryzma_dbhds_extract_push
    @agency_code    = ''23A'',
    @api_key        = ''REPLACE_WITH_PRYZMA_API_KEY'',
    @pryzma_url     = ''https://pryzma-sre-demo-production.up.railway.app'';',
        @on_success_action = 1,  -- 1 = quit with success (SQL Agent step action constant)
        @on_fail_action    = 2;  -- 2 = quit with failure (SQL Agent step action constant)

    EXEC msdb.dbo.sp_add_schedule
        @schedule_name     = N'Pryzma_Push_Midday_Schedule',
        @freq_type         = 4,         -- 4 = daily frequency (SQL Agent sp_add_schedule constant)
        @freq_interval     = 1,         -- 1 = every 1 day
        @active_start_time = 120000;    -- 12:00:00

    EXEC msdb.dbo.sp_attach_schedule
        @job_name      = N'Pryzma_Push_Midday',
        @schedule_name = N'Pryzma_Push_Midday_Schedule';

    EXEC msdb.dbo.sp_add_jobserver
        @job_name    = N'Pryzma_Push_Midday',
        @server_name = N'(LOCAL)';

    PRINT 'Created SQL Agent job: Pryzma_Push_Midday (12:00 PM daily).';
END
ELSE
    PRINT 'SQL Agent job Pryzma_Push_Midday already exists — skipping.';
GO

-- ------------------------------------------------------------------------------
-- Job 3: Pryzma_Results_Query  (4:00 PM daily)
-- Runs after the 3:00 PM DBHDS submission window; retrieves state ACK/NAK results
-- DEPENDENCY: Requires GET /api/v1/extraction-results to be deployed in Pryzma
-- ------------------------------------------------------------------------------
IF NOT EXISTS (SELECT 1 FROM msdb.dbo.sysjobs WHERE name = 'Pryzma_Results_Query')
BEGIN
    EXEC msdb.dbo.sp_add_job
        @job_name              = N'Pryzma_Results_Query',
        @description           = N'Queries Pryzma for DBHDS ACK/NAK state results and writes them back to the NextGen tracking table.',
        @enabled               = 1,
        @notify_level_eventlog = 2;  -- 2 = log to Windows Event Log on failure (SQL Agent constant)

    EXEC msdb.dbo.sp_add_jobstep
        @job_name          = N'Pryzma_Results_Query',
        @step_name         = N'Query results from Pryzma',
        @subsystem         = N'TSQL',
        @database_name     = N'NextGenDBName',   -- TODO: replace with actual NextGen database name
        @command           = N'EXEC dbo.usp_pryzma_results_query
    @agency_code    = ''23A'',
    @api_key        = ''REPLACE_WITH_PRYZMA_API_KEY'',
    @pryzma_url     = ''https://pryzma-sre-demo-production.up.railway.app'';',
        @on_success_action = 1,  -- 1 = quit with success (SQL Agent step action constant)
        @on_fail_action    = 2;  -- 2 = quit with failure (SQL Agent step action constant)

    EXEC msdb.dbo.sp_add_schedule
        @schedule_name     = N'Pryzma_Results_Query_Schedule',
        @freq_type         = 4,         -- 4 = daily frequency (SQL Agent sp_add_schedule constant)
        @freq_interval     = 1,         -- 1 = every 1 day
        @active_start_time = 160000;    -- 16:00:00

    EXEC msdb.dbo.sp_attach_schedule
        @job_name      = N'Pryzma_Results_Query',
        @schedule_name = N'Pryzma_Results_Query_Schedule';

    EXEC msdb.dbo.sp_add_jobserver
        @job_name    = N'Pryzma_Results_Query',
        @server_name = N'(LOCAL)';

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
  [ ] Replace 'NextGenDBName' in all three job steps with actual database name
  [ ] Replace 'REPLACE_WITH_PRYZMA_API_KEY' in all three job steps
  [ ] Confirm SQL Server can reach pryzma-sre-demo-production.up.railway.app:443
  [ ] Run manual test: EXEC dbo.usp_pryzma_dbhds_extract_push
          @agency_code='23A', @api_key='<key>',
          @pryzma_url='https://pryzma-sre-demo-production.up.railway.app',
          @force_full_sync=1
  [ ] Verify pryzma_extraction_log populated after test run
  [ ] Verify pryzma_sp_run_log shows 'success' or 'partial' (not 'error')
  [ ] Confirm DBHDS program exclusion filter in vw_pryzma_dbhds_extract with
      Fairfax CSB (affects ZAA.24 first-available-appointment subquery)

PENDING (not blocking push SP):
  [ ] GET /api/v1/extraction-results endpoint must be built in Pryzma before
      Pryzma_Results_Query job will function
*/
