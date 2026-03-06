/*
================================================================================
Purpose:    NextGen â†’ Pryzma SRE Push: Stored Procedures and Supporting Objects

            Extracts new/changed behavioral health encounter records from the
            NextGen EHR database and pushes them to the Pryzma State Reporting
            Engine (SRE) via its REST API.  Per-record accept/reject results are
            written back to NextGen-side tracking tables so that:
              - The next SP run skips already-accepted records
              - Clinicians can see exactly which records failed and why
              - A separate results-query run retrieves state ACK/NAK outcomes

            This file contains:
              Section 1  â€“  Prerequisites and configuration
              Section 2  â€“  Supporting table DDL
              Section 2a â€“  fn_extract_dbhds_code  (code crosswalk utility function)
              Section 3  â€“  usp_pryzma_dbhds_extract_push  (main push SP)
              Section 4  â€“  usp_pryzma_results_query       (state ACK query SP)
              Section 5  â€“  SQL Agent job definitions

            Run order on first deploy:
              1. Review Section 1 (prerequisites)
              2. Execute Section 2 (create tables)
              3. Execute Section 3 (create/replace push SP)
              4. Execute Section 4 (create/replace results query SP)
              5. Execute Section 5 (create SQL Agent jobs)
              6. Seed pryzma_sync_status with initial row (see Section 2 notes)

Parameters: N/A â€” file-level script.  See individual SP headers for parameters.

Tables:     dbo.pryzma_sync_status      â€“ write (created in Section 2)
            dbo.pryzma_extraction_log   â€“ write (created in Section 2)
            dbo.pryzma_sp_run_log       â€“ write (created in Section 2)
            dbo.vw_pryzma_dbhds_extract â€“ read  (must exist; see nextgen-sql-view-template.sql)

Schedule:
              8:00 AM  â€“  Pryzma_Push_Morning   (usp_pryzma_dbhds_extract_push)
             12:00 PM  â€“  Pryzma_Push_Midday    (usp_pryzma_dbhds_extract_push)
              4:00 PM  â€“  Pryzma_Results_Query  (usp_pryzma_results_query)

            The 3:00 PM HL7 submission window to DBHDS is triggered by Pryzma
            internally.  The 4:00 PM run queries for ACK/NAK results from that
            submission.

Author:     Xpio Health LLC
Created:    2026-02-23

Notes:      - Targets SQL Server 2016â€“2019; uses OLE Automation for HTTP calls.
              A commented SQL Server 2022 alternative is included in each SP.
            - The results query SP (Section 4) calls GET
              /api/v1/submission-status (deployed 2026-02-24).  It uses a
              delta timestamp (last_results_query_at) rather than extraction_id
              so a single HTTP GET retrieves all changed records per run.
================================================================================
*/

-- ==============================================================================
-- SECTION 1 â€“ PREREQUISITES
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
-- SECTION 2 â€“ SUPPORTING TABLE DDL
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- pryzma_sync_status
-- One row per agency_code.  Tracks the last successful push timestamp so each
-- run only fetches records modified since the previous run.
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.pryzma_sync_status', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.pryzma_sync_status (
        agency_code              VARCHAR(10)     NOT NULL,
        last_sync_at             DATETIME        NULL,   -- NULL = never synced; triggers full historical load
        last_extraction_id       VARCHAR(100)    NULL,   -- last extraction_id returned by Pryzma push endpoint
        last_results_query_at    DATETIME        NULL,   -- NULL = results query never run; triggers full status retrieval
        updated_at               DATETIME        NOT NULL DEFAULT GETDATE(),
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
BEGIN
    -- Upgrade path: add last_results_query_at to installations created before
    -- Section 4 (usp_pryzma_results_query) was deployed.
    IF NOT EXISTS (
        SELECT 1 FROM sys.columns
        WHERE  object_id = OBJECT_ID('dbo.pryzma_sync_status')
          AND  name      = 'last_results_query_at'
    )
    BEGIN
        ALTER TABLE dbo.pryzma_sync_status ADD last_results_query_at DATETIME NULL;
        PRINT 'Added last_results_query_at column to existing dbo.pryzma_sync_status.';
    END
    ELSE
        PRINT 'dbo.pryzma_sync_status already exists â€” skipping create.';
END
GO

-- ------------------------------------------------------------------------------
-- pryzma_extraction_log
-- Per-record results returned by Pryzma after each push.  Accumulates across
-- runs; the push SP upserts (MERGE) on (consumer_id, visit_number, extraction_id).
-- state_status is NULL until the results-query SP fills it in from DBHDS ACK.
-- ng_create_timestamp / ng_modify_timestamp are populated by the results-query SP
-- from the values Pryzma stored during the push; used for per-record change
-- detection on subsequent push runs once the NextGen source view exposes them.
-- ------------------------------------------------------------------------------
IF OBJECT_ID('dbo.pryzma_extraction_log', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.pryzma_extraction_log (
        id                    INT             NOT NULL IDENTITY(1,1),
        extraction_id         VARCHAR(100)    NOT NULL,   -- e.g. 23A-20260224-080012-B1 ({agency_code}-{YYYYMMDD}-{HHmmss}-B{N})
        consumer_id           VARCHAR(50)     NOT NULL,
        visit_number          VARCHAR(50)     NOT NULL,
        message_type          VARCHAR(4)      NULL,       -- A01 | A03 | A08
        overall_status        VARCHAR(50)     NULL,       -- 'accepted' | 'rejected'
        preflight_errors      NVARCHAR(MAX)   NULL,       -- JSON blob of Pryzma preflight error details
        state_status          VARCHAR(10)     NULL,       -- AA | AE | AR (populated from DBHDS ACK)
        ng_create_timestamp   DATETIME2       NULL,       -- verbatim NextGen record create timestamp; immutable after first push
        ng_modify_timestamp   DATETIME2       NULL,       -- verbatim NextGen record modify timestamp; refreshed on each push
        last_updated_at       DATETIME        NOT NULL DEFAULT GETDATE(),
        CONSTRAINT PK_pryzma_extraction_log PRIMARY KEY (id),
        CONSTRAINT UQ_pryzma_extraction_log UNIQUE (consumer_id, visit_number, extraction_id)
    );
    PRINT 'Created dbo.pryzma_extraction_log.';
END
ELSE
BEGIN
    -- Upgrade: add ng timestamp columns if deploying against an existing table
    IF NOT EXISTS (SELECT 1 FROM sys.columns
                   WHERE object_id = OBJECT_ID('dbo.pryzma_extraction_log')
                     AND name = 'ng_create_timestamp')
    BEGIN
        ALTER TABLE dbo.pryzma_extraction_log
            ADD ng_create_timestamp  DATETIME2  NULL,
                ng_modify_timestamp  DATETIME2  NULL;
        PRINT 'Added ng_create_timestamp and ng_modify_timestamp to dbo.pryzma_extraction_log.';
    END
    ELSE
        PRINT 'dbo.pryzma_extraction_log already has ng_create_timestamp â€” skipping upgrade.';
END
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
    PRINT 'dbo.pryzma_sp_run_log already exists â€” skipping create.';
GO



-- ==============================================================================
-- SECTION 2a - fn_extract_dbhds_code  (DBHDS code crosswalk utility function)
-- ==============================================================================
/*
NextGen list fields are configured to return a combined Description - Code value,
e.g. Assisted Living Facility - 11A rather than a bare DBHDS code.  This function
extracts the trailing code from any such value so that Pryzma receives the exact
code it validates against (e.g. 11A not Assisted Living Facility - 11A).

Behaviour:
  Assisted Living Facility - 11A          ->  11A     (normal case)
  DD HCBS - Medicaid funded - WAV         ->  WAV     (last-occurrence split handles
                                                         descriptions containing - )
  11A                                     ->  11A     (bare code: pass through)
  17                                      ->  17      (numeric age: pass through)
  NULL                                    ->  NULL

Configuration requirement for NextGen admins:
  Each DBHDS-coded list field in NextGen must be configured to append  - code 
  (space-dash-space followed by the DBHDS code) to the display value.  Example:
    Display text:  Assisted Living Facility - 11A
  All fields marked lkpXxx in the SELECT comments below require this
  configuration.  Fields returning bare codes, dates, or numeric values do NOT.
*/
IF OBJECT_ID('dbo.fn_extract_dbhds_code', 'FN') IS NOT NULL
    DROP FUNCTION dbo.fn_extract_dbhds_code;
GO

CREATE FUNCTION dbo.fn_extract_dbhds_code (
    @combined_value  VARCHAR(500)
)
RETURNS VARCHAR(20)
AS
BEGIN
    -- Extracts the DBHDS code appended to the end of a combined Description - Code
    -- string.  Uses LAST-occurrence of ' - ' (space-dash-space) as the split point
    -- so descriptions that themselves contain ' - ' are handled correctly.
    DECLARE @reversed  VARCHAR(500);
    DECLARE @sep_pos   INT;

    IF @combined_value IS NULL
        RETURN NULL;

    SET @reversed = REVERSE(RTRIM(@combined_value));
    SET @sep_pos  = CHARINDEX(' - ', @reversed);

    IF @sep_pos > 0
        -- Trim the code from the end of the reversed string, then un-reverse it.
        RETURN RTRIM(LTRIM(REVERSE(LEFT(@reversed, @sep_pos - 1))));

    -- No ' - ' separator: value is already a bare code or numeric.  Return as-is.
    RETURN RTRIM(LTRIM(@combined_value));
END;
GO
-- ==============================================================================
-- SECTION 3 â€“ usp_pryzma_dbhds_extract_push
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

Parameters: @agency_code     VARCHAR(10)  â€“ Agency reporting code used in HL7 MSH-4.
                                            Default '23A' = Fairfax-Falls Church CSB.
                                            Must match a row in pryzma_sync_status.
            @api_key         VARCHAR(200) â€“ Pryzma bearer token. Passed from SQL
                                            Agent job step; never hard-coded here.
            @pryzma_url      VARCHAR(500) â€“ Pryzma base URL (no trailing slash).
                                            Default targets the Railway demo environment.
            @batch_size      INT          â€“ Records per HTTP POST. Default 100.
            @force_full_sync BIT          â€“ 0 = incremental (default).
                                            1 = ignore last_sync_at; full historical load.

Tables:     dbo.vw_pryzma_dbhds_extract  â€“ read  (NextGen view; field names must match
                                                   ExtractRecord interface in
                                                   app/api/v1/extract/route.ts)
            dbo.pryzma_sync_status        â€“ read/write (sync window tracking)
            dbo.pryzma_extraction_log     â€“ write (per-record Pryzma response)
            dbo.pryzma_sp_run_log         â€“ write (run audit)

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
    @batch_size         INT             = 100,      -- Records per HTTP POST; practical payload limit â€” no hard Pryzma API constraint documented
    @force_full_sync    BIT             = 0
AS
BEGIN
    SET NOCOUNT ON;

    -- â”€â”€ Local variables â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
    DECLARE @HttpStatusCode     INT;

    -- â”€â”€ Build endpoint â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    SET @Endpoint       = @pryzma_url + '/api/v1/extract';
    -- Build a unique run ID: {agency_code}-{YYYYMMDD}-{HHmmss}  e.g. 23A-20260224-080012
    -- Pryzma stores this as extraction_id on each visit record, enabling the results-query
    -- SP to scope its GET to exactly this batch via ?extraction_id= when needed.
    SET @ExtractionRunId = @agency_code + '-' + REPLACE(REPLACE(REPLACE(CONVERT(VARCHAR(19), @RunStartTime, 120), '-', ''), ' ', '-'), ':', '');

    BEGIN TRY

        -- â”€â”€ 1. Determine sync window â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        IF @force_full_sync = 1
        BEGIN
            SET @LastSync = '2000-01-01 00:00:00';
            -- Sentinel date: pre-dates all valid encounter records in any Fairfax CSB deployment
            PRINT 'Force full sync requested â€” using cutoff date 2000-01-01.';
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
                PRINT 'No previous sync found â€” performing initial full load.';
            END
        END

        -- â”€â”€ 2. Fetch records into temp table â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        -- Column names must exactly match the ExtractRecord interface in
        -- app/api/v1/extract/route.ts.  vw_pryzma_dbhds_extract provides them
        -- in the correct shape; no mapping is required here.
        -- NOTE: vw_pryzma_dbhds_extract must exist in this database.
        --       See docs/nextgen-sql-view-template.sql for the view definition.
        --
        -- CROSSWALK: All DBHDS-coded list fields (marked lkpXxx in the comments) are
        -- passed through dbo.fn_extract_dbhds_code() which strips the leading description
        -- and returns just the DBHDS code.  Fields that carry dates, free text, numeric
        -- counts, or system codes (A/C/D) are NOT wrapped.
        SELECT
            -- Row number used for offset-based batching; not sent to Pryzma
            ROW_NUMBER() OVER (ORDER BY (SELECT NULL))      AS RowNumber,

            -- Message identification
            ExtractView.determined_msg_type,
            ExtractView.consumer_id,
            ExtractView.visit_number,

            -- PID â€“ demographics
            ExtractView.first_name,
            ExtractView.last_name,
            ExtractView.middle_name,
            ExtractView.date_of_birth,
            dbo.fn_extract_dbhds_code(ExtractView.gender_code) AS gender_code,            -- lkpGender (PID-8)
                                                --   01A=Male | 02A=Female | 97A=Unknown | 98A=Not collected
            dbo.fn_extract_dbhds_code(ExtractView.race_code) AS race_code,              -- lkpRace (PID-10)
                                                --   01A=Alaska Native | 02A=American Indian | 03A=Asian | 04A=Black/African American
                                                --   05A=Native Hawaiian/Pacific Islander | 06A=White | 07A=Two or more races
                                                --   10A=Asian Indian | 11A=Chinese | 12A=Filipino | 13A=Japanese | 14A=Korean | 15A=Vietnamese
                                                --   97A=Unknown | 98A=Not collected
            dbo.fn_extract_dbhds_code(ExtractView.hispanic_origin_code) AS hispanic_origin_code,   -- lkpHispanic (PID-22)
                                                --   01A=Mexican | 02A=Puerto Rican | 03A=Cuban | 04A=Other Hispanic
                                                --   05A=Not of Hispanic Origin | 96A=Not applicable | 97A=Unknown | 98A=Not collected
            dbo.fn_extract_dbhds_code(ExtractView.military_status) AS military_status,        -- lkpMilitaryStatus (PID-27)
                                                --   01A=Armed Forces/NG Retired | 01B=Armed Forces/NG Discharged
                                                --   02A=Active Duty | 02B=Reserve | 02C=National Guard | 02D=Dependent Family Member
                                                --   96A=Not Applicable | 97A=Unknown | 98A=Not collected
            ExtractView.ssn,
            ExtractView.street_address,
            ExtractView.city,
            ExtractView.state,
            ExtractView.zip_code,               -- county_fips (PID-11.9) also required if county is sent:
                                                --   lkpFIPS: 3-digit VA county codes (001-199) + city codes (510-840)
                                                --   059=Fairfax County | 610=Falls Church City | 997=Out of State | 998=Homeless
                                                --   Full list: docs/DBHDS_LOOKUP_TABLES_CCS3_V1.10.md
            ExtractView.phone,
            ExtractView.email,

            -- PV1 â€“ visit
            ExtractView.patient_class,          -- PV1-2: E=Emergency | O=Outpatient | I=Inpatient | P=Pre-Admit | N=Not applicable
            dbo.fn_extract_dbhds_code(ExtractView.referral_source_code) AS referral_source_code,   -- lkpReferral (PV1-16)
                                                --   01A=Individual/Self | 02A=Alcohol/Drug abuse provider | 03A=Other health care provider
                                                --   04A=School | 05A=Employer/EAP | 06A=Other community | 07A=Court/Criminal justice
                                                --   08A=TANF/SRS | 09A=IEC Transfer | 10A=Transfer from another CSB
                                                --   97A=Unknown | 98A=Not collected
            ExtractView.admission_date,
            ExtractView.discharge_date,
            dbo.fn_extract_dbhds_code(ExtractView.discharge_status) AS discharge_status,       -- lkpDischargeStatus (PV1-36) â€” required for A03 only
                                                --   01A=Treatment Completed
                                                --   02A=AMA (against medical advice)
                                                --   03A=Non-compliance
                                                --   03B=Administratively discontinued, CSB lost contact
                                                --   04A=Transferred to another program/facility
                                                --   05A=Incarcerated | 06A=Death
                                                --   96A=Not applicable | 97A=Unknown | 98A=Not collected | 99A=Admission entered in error

            -- ZAA â€“ behavioral health (fields 1-28)
            dbo.fn_extract_dbhds_code(ExtractView.zaa_type_of_residence) AS zaa_type_of_residence,  -- lkpTypeOfResidence (ZAA-1)
                                                --   01A=Shelter/homeless shelter | 01B=Homeless | 03A=Private Residence/Household
                                                --   02A=Boarding Home | 02B=Foster Home | 02C=Licensed Home for Adults
                                                --   02D=Community Residential | 02E=Residential Treatment | 02F=Nursing Home
                                                --   02G=Inpatient Care | 02H=Local Jail | 02I=State Correctional | 02J=Other Institutional
                                                --   42A=Crisis Resolution/Stabilization | 42B=Crisis/Respite Bed | 42C=Emergency Shelter
                                                --   72A=Lives with Relatives | 97A=Unknown | 97B=Other residential | 98A=Not Collected
            dbo.fn_extract_dbhds_code(ExtractView.zaa_school_attendance) AS zaa_school_attendance,  -- lkpSchoolAttendance (ZAA-2): 01A=Yes | 02A=No | 96A=Not Applicable | 97A=Unknown | 98A=Not collected
            dbo.fn_extract_dbhds_code(ExtractView.zaa_education_level) AS zaa_education_level,    -- lkpEducation (ZAA-3)
                                                --   00A=Never Attended | 00B=Pre-school/Head Start | 00C=Kindergarten
                                                --   01A-12A=Grades 1-12 | 12C=Special Ed | 12D=Vocational Only
                                                --   13A=College Yr1 | 14A=Yr2 | 15A=Yr3 | 16A=Yr4
                                                --   17A=Post-grad (no degree) | 18A=Master's | 19A=Doctorate
                                                --   97A=Unknown | 98A=Not Collected
            dbo.fn_extract_dbhds_code(ExtractView.zaa_employment_status) AS zaa_employment_status,  -- lkpEmployment (ZAA-4)
                                                --   01A=Full Time (35+h) | 02A=Part Time (<35h)
                                                --   03A=Unemployed: seeking | 04A=Unemployed: not seeking
                                                --   05A=Homemaker | 06A=Student | 07A=Retired | 08A=Disabled | 09A=Inmate
                                                --   96A=Not Applicable | 97A=Unknown | 98A=Not Collected
            dbo.fn_extract_dbhds_code(ExtractView.zaa_prior_episodes) AS zaa_prior_episodes,     -- lkpPriorEpisodes (ZAA-5)
                                                --   00A=0 | 01A=1 | 02A=2 | 03A=3 | 04A=4 | 05A=5+
                                                --   96A=Not Applicable | 97A=Unknown | 98A=Not Collected

            -- Drug type / method / frequency / age of first use (primary, secondary, tertiary)
            -- â”€â”€ lkpTypeOfDrug (ZAA-6/10/14) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
            --   01A=None | 02A=Alcohol | 03A=Cocaine/Crack | 04A=Marijuana | 05A=Heroin
            --   06A=Non-Rx Methadone | 07A=Other opiates | 08A=PCP | 09A=Hallucinogens
            --   10A=Meth/Speed | 11A=Other amphetamines | 12A=Other stimulants
            --   13A=Benzodiazepines | 14A=Other tranquilizers | 15A=Barbiturates
            --   16A=Other sedatives | 17A=Inhalants | 18A=OTC medications | 19A=Other
            --   96A=Not applicable | 97A=Unknown | 99A=None reported
            -- â”€â”€ lkpMethodOfUse (ZAA-7/11/15) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
            --   01A=Oral | 02A=Smoking | 03A=Inhalation | 04A=Injection (IV or IM) | 20A=Other
            --   96A=Not Applicable | 97A=Unknown | 98A=Not Collected
            -- â”€â”€ lkpFrequencyOfUse (ZAA-8/12/16) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
            --   01A=No use past month | 02A=1-3x/month | 03A=1-2x/week | 04A=3-6x/week | 05A=Daily
            --   96A=Not Applicable | 97A=Unknown | 98A=Not Collected
            -- â”€â”€ Age at First Use (ZAA-9/13/17) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
            --   Numeric value 00-98 (actual age in years) â€” NOT a lookup code
            --   Special codes only: 96A=Not Applicable | 97A=Unknown (asked) | 98A=Not Collected (not asked)
            dbo.fn_extract_dbhds_code(ExtractView.zaa_drug_type_primary) AS zaa_drug_type_primary,
            dbo.fn_extract_dbhds_code(ExtractView.zaa_method_primary) AS zaa_method_primary,
            dbo.fn_extract_dbhds_code(ExtractView.zaa_frequency_primary) AS zaa_frequency_primary,
            dbo.fn_extract_dbhds_code(ExtractView.zaa_age_first_use_primary) AS zaa_age_first_use_primary,
            dbo.fn_extract_dbhds_code(ExtractView.zaa_drug_type_secondary) AS zaa_drug_type_secondary,
            dbo.fn_extract_dbhds_code(ExtractView.zaa_method_secondary) AS zaa_method_secondary,
            dbo.fn_extract_dbhds_code(ExtractView.zaa_frequency_secondary) AS zaa_frequency_secondary,
            dbo.fn_extract_dbhds_code(ExtractView.zaa_age_first_use_secondary) AS zaa_age_first_use_secondary,
            dbo.fn_extract_dbhds_code(ExtractView.zaa_drug_type_tertiary) AS zaa_drug_type_tertiary,
            dbo.fn_extract_dbhds_code(ExtractView.zaa_method_tertiary) AS zaa_method_tertiary,
            dbo.fn_extract_dbhds_code(ExtractView.zaa_frequency_tertiary) AS zaa_frequency_tertiary,
            dbo.fn_extract_dbhds_code(ExtractView.zaa_age_first_use_tertiary) AS zaa_age_first_use_tertiary,

            ExtractView.zaa_arrests_prior_30,   -- numeric count (no lkp table)
            dbo.fn_extract_dbhds_code(ExtractView.zaa_social_connectedness) AS zaa_social_connectedness, -- lkpSocialConnectedness (ZAA-19)
                                                --   01A=No participation past month | 01B=Not Applicable
                                                --   02A=1-3x/month | 03A=1-2x/week | 04A=3-6x/week | 05A=Daily
                                                --   97A=Unknown | 98A=Not Collected
            dbo.fn_extract_dbhds_code(ExtractView.zaa_smi_sed_status) AS zaa_smi_sed_status,     -- lkpSMISED (ZAA-20)
                                                --   01A=Serious Mental Illness (SMI) | 02A=Serious Emotional Disturbance (SED)
                                                --   03A=At Risk of SED | 04A=None
                                                --   96A=Not Applicable | 97A=Unknown | 98A=Not Collected
            ExtractView.zaa_system_transaction_type, -- ZAA-21: A=Add (new record) | C=Change (update) | D=Delete (void)
            dbo.fn_extract_dbhds_code(ExtractView.zaa_client_transaction_type) AS zaa_client_transaction_type, -- lkpClientTranType (ZAA-22)
                                                --   MOT=Mandatory Outpatient Treatment | DAP=Discharge Assistance Program
                                                --   MHI=MH Child/Adolescent Initiative | JDC=MH in Juvenile Detention
                                                --   ACT=Assertive Community Treatment (PACT) | ATH=PATH (Homelessness)
                                                --   WAV=DD HCBS Medicaid Waiver | ECM=DD Enhanced Case Management
                                                --   MAT=Medication Assisted Treatment | RSS=Recovery Support Services
                                                --   LNK=Project LINK | PSH=Permanent Supportive Housing | SVA=Step-VA
                                                --   96A=Not Applicable
            dbo.fn_extract_dbhds_code(ExtractView.zaa_discharge_client_tran_type) AS zaa_discharge_client_tran_type, -- lkpDischargeClientTranType (ZAA-23) â€” A03 only
                                                --   (all lkpClientTranType codes above) PLUS:
                                                --   D=Discharge (SA Client) | E=Discharge (MH Client) | U=Data Update (MH)
                                                --   L=Discharge (ID/DD Client) | S=Discharge (Crisis Client)
            ExtractView.zaa_first_available_appt, -- date (no lkp table)
            ExtractView.zaa_female_dependent_children, -- numeric count (no lkp table)
            dbo.fn_extract_dbhds_code(ExtractView.zaa_independent_living) AS zaa_independent_living, -- lkpYESNO (ZAA-25): 01A=Yes | 02A=No | 96A=N/A | 97A=Unknown | 98A=Not Collected
            dbo.fn_extract_dbhds_code(ExtractView.zaa_pregnant_status) AS zaa_pregnant_status,    -- lkpYESNO (ZAA-26): 01A=Yes | 02A=No | 96A=N/A | 97A=Unknown | 98A=Not Collected
                                                --   NOTE: only meaningful when gender_code = 02A (Female)
            dbo.fn_extract_dbhds_code(ExtractView.zaa_gender_identity) AS zaa_gender_identity,    -- lkpGenderIdentity (ZAA-28)
                                                --   01A=Female | 02A=Male
                                                --   03A=Female-to-Male (FTM)/Transgender Male/Trans Man
                                                --   04A=Male-to-Female (MTF)/Transgender Female/Trans Woman
                                                --   06A=Additional Gender Category/Other | 07A=Decline to answer
                                                --   08A=Gender non-conforming
                                                --   97A=Unknown (asked) | 98A=Not collected (not asked)

            -- ZAA â€“ assessments (fields 29-52)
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
            dbo.fn_extract_dbhds_code(ExtractView.zaa_assessment_referral_dest_value) AS zaa_assessment_referral_dest_value, -- lkpReferralDestination (ZAA-49/50)
                                                --   01A=School System/Educational Authority | 02A=Part C Provider
                                                --   03A=Psychiatric Residential Treatment (PRTF) | 04A=Family Assessment/CSA Office
                                                --   05A=Other BH Provider incl. Health Dept | 06A=School System (adult)
                                                --   07A=Private MH/SUD Outpatient | 08A=State Operated Hospital
                                                --   09A=DD Services Care Provider | 10A=ICF/IID | 11A=Private Hospital
                                                --   12A=Other Virginia CSB/BHA | 13A=DARS | 14A=Dept of Social Services
                                                --   15A=Probation/Parole/Court | 16A=External Specialty Provider
                                                --   17A=Residential SUD Facility | 18A=Nursing Facility
                                                --   19A=Federal VHA | 20A=VA Dept of Veteran Services | 21A=Military Treatment Facility
                                                --   22A=Public Health Dept | 23A=Primary Care Physician
            ExtractView.zaa_assessment_tuberculosis_date,
            ExtractView.zaa_assessment_tuberculosis_value,

            -- ZBB â€“ DBHDS pre-admission behavioral health screening (fields 1-16)
            -- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
            -- PLACEHOLDER: NextGen application build not yet complete as of 2026-02-24.
            -- The ZBB segment covers Temporary Detention Order (TDO) and Emergency
            -- Custody Order (ECO) pre-screening data submitted to DBHDS separately
            -- from the standard ZAA admission/discharge record.
            --
            -- Once the NextGen build is delivered, a NextGen DBA must:
            --   1. Identify the NextGen table(s) and column(s) that store each field.
            --   2. Add the correct join(s) to vw_pryzma_dbhds_extract.
            --   3. Replace each NULL placeholder with the resolved column expression.
            --
            -- Fields marked (R) are Required by the DBHDS V2.1 spec; the Pryzma
            -- preflight validator will FATAL-reject ZBB records that are missing them.
            -- Fields marked (O) are Optional and may remain NULL if not collected.
            -- â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
            NULL    AS zbb_screening_date,              -- ZBB.1  (R) DATE          â€“ Date the pre-admission screening was conducted
            NULL    AS zbb_screening_location,          -- ZBB.2  (R) lkpReferral   â€“ Location where screening occurred (CSB, ER, jail, etc.)
            NULL    AS zbb_referral_source,             -- ZBB.3  (R) lkpReferral   â€“ Source that referred the individual for pre-admission screening
            NULL    AS zbb_evaluating_csb,              -- ZBB.4  (R) lkpAgency     â€“ CSB that conducted the pre-admission evaluation
            NULL    AS zbb_csb_of_residence,            -- ZBB.5  (O) lkpAgency     â€“ CSB in the patient's geographic jurisdiction of residence
            NULL    AS zbb_csb_contacted,               -- ZBB.6  (O) lkpYESNO     â€“ Was the CSB of residence contacted during the screening?
            NULL    AS zbb_reach_contacted,             -- ZBB.7  (R) lkpYESNO     â€“ Was the REACH 24/7 crisis team contacted?
            NULL    AS zbb_eco,                         -- ZBB.8  (R) lkpECO       â€“ Emergency Custody Order (ECO) status at time of screening
            NULL    AS zbb_disposition,                 -- ZBB.9  (R) lkpDisposition â€“ Disposition outcome; pipe-delimited when multi-select (e.g. '01A|03A')
            NULL    AS zbb_currently_in_treatment,      -- ZBB.10 (O) lkpYESNO     â€“ Is the patient currently engaged in a behavioral health treatment program?
            NULL    AS zbb_history_of_treatment,        -- ZBB.11 (O) lkpYESNO     â€“ Does the patient have prior behavioral health treatment history?
            NULL    AS zbb_prescreener_diagnosis,       -- ZBB.12 (O) ICD-10 text   â€“ Preliminary diagnosis formed by the screener at time of evaluation
            NULL    AS zbb_prescreener_diagnosis_type,  -- ZBB.13 (O) P/H           â€“ P=Provisional / H=Historical (qualifier for ZBB.12)
            NULL    AS zbb_symptoms,                    -- ZBB.14 (O) lkpSymptoms   â€“ Presenting symptoms; pipe-delimited when multi-select
            NULL    AS zbb_capacity,                    -- ZBB.15 (O) lkpYESNO     â€“ Does the patient have decision-making capacity at time of screening?
            NULL    AS zbb_preadmission_transaction_type,-- ZBB.16 (R) A/C/D        â€“ A=Add (new record) / C=Change (update) / D=Delete

            -- Diagnosis â€“ primary only; Pryzma accepts a diagnoses[] array per record
            ExtractView.primary_diagnosis_code,
            ExtractView.primary_diagnosis_description,
            ExtractView.primary_diagnosis_start_date,

            -- Insurance â€“ primary only; Pryzma accepts an insurances[] array per record
            dbo.fn_extract_dbhds_code(ExtractView.insurance_type) AS insurance_type,         -- lkpInsuranceType (IN1-15)
                                                --   01A=Private Insurance | 02A=Blue Cross/Blue Shield | 03A=Medicare
                                                --   04A=Medicaid | 04B=FAMIS | 04C=Medicaid Managed Care | 04E=Has Medicaid Number
                                                --   06A=HMO | 20A=Tricare | 20B=Medicaid + Supplemental
                                                --   20C=Veterans Administration | 20D=Private Pay | 20E=Uninsured | 20F=Other
                                                --   21A=None | 97A=Unknown | 98A=Not Collected | 99A=Entered in error
            ExtractView.plan_name,
            ExtractView.medicaid_number,
            ExtractView.policy_number,

            -- Change tracking â€“ used for the incremental sync WHERE clause
            ExtractView.source_modified_at

        INTO #records_to_push
        FROM dbo.vw_pryzma_dbhds_extract AS ExtractView
        WHERE ExtractView.source_modified_at > @LastSync;

        SET @TotalRecords = @@ROWCOUNT;

        -- â”€â”€ 3. Nothing to push? â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

        -- â”€â”€ 4. Batch loop â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        WHILE @BatchOffset < @TotalRecords
        BEGIN
            SET @BatchNumber = @BatchNumber + 1;

            -- â”€â”€ 4a. Build JSON payload â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
            -- Wrap the batch in the envelope Pryzma's extract endpoint expects:
            --   { "agency_code": "23A", "extraction_id": "...", "records": [...] }
            -- NULL fields are serialised as JSON null â€” Pryzma's validation engine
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

                    -- ZBB â€“ DBHDS pre-admission behavioral health screening (fields 1-16)
                    -- PLACEHOLDER: replace NULLs with view column references once NextGen
                    -- application build is delivered (see SELECT INTO block above for full
                    -- field-by-field documentation of each ZBB column).
                    BatchRecord.zbb_screening_date,
                    BatchRecord.zbb_screening_location,
                    BatchRecord.zbb_referral_source,
                    BatchRecord.zbb_evaluating_csb,
                    BatchRecord.zbb_csb_of_residence,
                    BatchRecord.zbb_csb_contacted,
                    BatchRecord.zbb_reach_contacted,
                    BatchRecord.zbb_eco,
                    BatchRecord.zbb_disposition,
                    BatchRecord.zbb_currently_in_treatment,
                    BatchRecord.zbb_history_of_treatment,
                    BatchRecord.zbb_prescreener_diagnosis,
                    BatchRecord.zbb_prescreener_diagnosis_type,
                    BatchRecord.zbb_symptoms,
                    BatchRecord.zbb_capacity,
                    BatchRecord.zbb_preadmission_transaction_type,

                    -- â”€â”€ DBHDS Primary Diagnosis Rule (ref: DBHDS-EDW spec Â§DG1) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
                    -- DBHDS defines the PRIMARY diagnosis as the FIRST diagnosis in the array
                    -- (set_id = 1). Secondary and tertiary diagnoses are NOT disregarded â€” they
                    -- appear in subsequent DG1 segments (set_id = 2, 3 â€¦) in the generated HL7
                    -- message â€” but ONLY set_id = 1 is considered the "primary" diagnosis by
                    -- DBHDS. No special flag designates primacy; position (set_id order) alone
                    -- determines which diagnosis is primary.
                    --
                    -- Current implementation: single-element array using only the primary
                    -- diagnosis exposed by vw_pryzma_dbhds_extract.  When multi-diagnosis
                    -- support is added via vw_pryzma_dbhds_diagnoses, expand this subquery to a
                    -- multi-row array and ensure the primary diagnosis ALWAYS occupies set_id = 1
                    -- before any secondary (set_id = 2) or tertiary (set_id = 3) rows.
                    (
                        SELECT
                            1                                           AS set_id,   -- primary = FIRST (set_id 1)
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
                '"extraction_id":"' + @ExtractionRunId + '-B' + CAST(@BatchNumber AS VARCHAR) + '",' +
                '"records":' + ISNULL(@RecordsJson, '[]') + '}';

            -- â”€â”€ 4b. HTTP POST via OLE Automation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
            -- NOTE: Pryzma /api/v1/extract authenticates via X-API-Key header (not Authorization Bearer).
            -- The Authorization header is ignored by the Pryzma auth middleware; sending it will
            -- result in a 401 "X-API-Key header is required" response regardless of the key value.
            EXEC @OleHResult = sp_OAMethod @OleObject, 'SetRequestHeader', NULL, 'X-API-Key',     @api_key;
            EXEC @OleHResult = sp_OAMethod @OleObject, 'SetRequestHeader', NULL, 'Content-Type',  'application/json';
            EXEC @OleHResult = sp_OAMethod @OleObject, 'SetRequestHeader', NULL, 'Accept',        'application/json';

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

            -- â”€â”€ 4c. Check HTTP status â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

            -- â”€â”€ 4d. Parse response and upsert per-record results â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

        -- â”€â”€ 5. Update sync timestamp on full success â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        -- Advance last_sync_at to @RunStartTime (not GETDATE()) so that records
        -- modified during this run are included in the next incremental window.
        -- Only reached if all batches succeeded â€” partial failures leave the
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

        -- â”€â”€ 6. Log run summary â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
-- SECTION 4 â€“ usp_pryzma_results_query
-- ==============================================================================
/*
================================================================================
Purpose:    Queries the Pryzma SRE for per-record submission status and writes
            the results back to pryzma_extraction_log.  Runs at 4:00 PM after
            the 3:00 PM HL7 submission window to DBHDS.

            Calls GET /api/v1/submission-status with a delta timestamp filter
            (?since=last_results_query_at) so each run fetches only records
            whose status changed since the previous run.  A single HTTP GET
            replaces the extraction_id cursor loop used in the original design.

            On success, advances last_results_query_at so the next run fetches
            only new changes.  On failure the timestamp is NOT advanced and the
            next run retries the same window automatically.

Parameters: @agency_code  VARCHAR(10)  â€“ Agency reporting code; see pryzma_sync_status.
                                          Default '23A' = Fairfax-Falls Church CSB.
            @api_key      VARCHAR(200) â€“ Pryzma bearer token; passed from SQL Agent job step.
            @pryzma_url   VARCHAR(500) â€“ Pryzma base URL (no trailing slash).

Tables:     dbo.pryzma_extraction_log  â€“ read/write (state_status, preflight_errors updated)
            dbo.pryzma_sync_status     â€“ read/write (last_results_query_at advanced on success)
            dbo.pryzma_sp_run_log      â€“ write (run audit)

API:        GET /api/v1/submission-status?since=<ISO timestamp>
            Auth:    x-api-key request header (same key as /api/v1/extract)
            Returns: { "record_count": N, "records": [
                          { "consumer_id", "visit_number", "message_type",
                            "status",               -- 'accepted' | 'rejected' | 'pending' | 'never_sent'
                            "error_summary",        -- human-readable; NULL when accepted
                            "open_error_count",
                            "updated_since",
                            "message_control_id",
                            "ng_create_timestamp",  -- verbatim NextGen create timestamp stored during push; NULL until first push with timestamps
                            "ng_modify_timestamp",  -- verbatim NextGen modify timestamp stored during push; NULL if record never edited in NextGen
                            "extraction_id"         -- run ID of the push batch that last stored this record
                          } ] }
            Optional param: ?extraction_id=<run-id>  -- scope to a single push batch (O(batch) vs O(all))

            status values and their meaning in pryzma_extraction_log.state_status:
              accepted   â€“ passed Pryzma preflight AND the HL7 was submitted to DBHDS
              rejected   â€“ failed Pryzma preflight OR was NAK'd by DBHDS
              pending    â€“ submitted to DBHDS, state ACK not yet received
              never_sent â€“ record in Pryzma DB but not yet included in a submission batch

Author:     Xpio Health LLC
Created:    2026-02-23
Updated:    2026-02-24 â€“ Rewired to call GET /api/v1/submission-status (deployed);
                          replaced extraction_id cursor loop with single delta-timestamp GET.

Notes:      - Uses OLE Automation (WinHttp.WinHttpRequest.5.1) for the HTTP GET.
              Requires 'Ole Automation Procedures' enabled (see Section 1).
              The api_key is passed as the x-api-key request header rather than
              a URL query parameter to keep it out of server access logs.
            - SQL Server 2022 / Azure SQL alternative using
              sp_invoke_external_rest_endpoint is included as a commented block.
================================================================================
*/
IF OBJECT_ID('dbo.usp_pryzma_results_query', 'P') IS NOT NULL
    DROP PROCEDURE dbo.usp_pryzma_results_query;
GO

CREATE PROCEDURE dbo.usp_pryzma_results_query
    @agency_code    VARCHAR(10)     = '23A',    -- Fairfax-Falls Church CSB agency reporting code; see customers table
    @api_key        VARCHAR(200),               -- Pryzma bearer token; passed from SQL Agent job step (never hard-coded)
    @pryzma_url     VARCHAR(500)    = 'https://pryzma-sre-demo-production.up.railway.app'  -- Pryzma SRE demo/sandbox on Railway; replace with production URL for go-live
AS
BEGIN
    SET NOCOUNT ON;

    -- â”€â”€ Local variables â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    DECLARE @RunStartTime       DATETIME        = GETDATE();
    DECLARE @LastQuery          DATETIME;
    DECLARE @SinceParam         VARCHAR(30);
    DECLARE @Endpoint           VARCHAR(700);
    DECLARE @ResponseJson       NVARCHAR(MAX);
    DECLARE @OleObject          INT;
    DECLARE @OleHResult         INT;
    DECLARE @HttpStatusCode     INT;
    DECLARE @ErrorMessage       NVARCHAR(MAX);
    DECLARE @RecordsUpdated     INT             = 0;
    DECLARE @AcceptedCount      INT             = 0;
    DECLARE @RejectedCount      INT             = 0;
    DECLARE @PendingCount       INT             = 0;
    DECLARE @RunStatus          VARCHAR(20)     = 'success';

    BEGIN TRY

        -- â”€â”€ 1. Determine delta window â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        -- Retrieve the timestamp from the last successful results query run.
        -- NULL means this is the first run; retrieve all records (full load).
        SELECT @LastQuery = SyncStatus.last_results_query_at
        FROM   dbo.pryzma_sync_status AS SyncStatus
        WHERE  SyncStatus.agency_code = @agency_code;

        IF @LastQuery IS NULL
        BEGIN
            SET @LastQuery = '2000-01-01 00:00:00';
            -- Sentinel date: pre-dates all valid records in any Fairfax CSB deployment.
            -- Pryzma will return all records on this first run.
            PRINT 'No previous results query found â€” retrieving all records (full load).';
        END

        -- Format as ISO 8601 for the ?since= query parameter.
        -- CONVERT style 126 produces 'YYYY-MM-DDTHH:MI:SS'.  Colons are valid
        -- in URL query string values (RFC 3986) and are NOT percent-encoded here.
        SET @SinceParam = CONVERT(VARCHAR(30), @LastQuery, 126);

        -- Build endpoint URL.  The api_key is NOT included here; it is passed as
        -- the x-api-key request header to keep it out of server access logs.
        SET @Endpoint = @pryzma_url + '/api/v1/submission-status?since=' + @SinceParam;

        PRINT 'Querying Pryzma submission status since ' + @SinceParam + ' ...';

        -- â”€â”€ 2. HTTP GET via OLE Automation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        -- Creates a WinHttp COM object, sends the GET request synchronously,
        -- and reads the full JSON response body.
        --
        -- SQL Server 2022 / Azure SQL alternative (cleaner, no OLE Automation):
        -- Uncomment the block below and remove the OLE Automation block
        -- after upgrading the SQL Server instance to 2022+.
        --
        -- EXEC sp_invoke_external_rest_endpoint
        --     @url      = @Endpoint,
        --     @method   = 'GET',
        --     @headers  = N'{"x-api-key":"' + @api_key + '","Accept":"application/json"}',
        --     @response = @ResponseJson OUTPUT;

        EXEC @OleHResult = sp_OACreate 'WinHttp.WinHttpRequest.5.1', @OleObject OUT;
        IF @OleHResult <> 0
        BEGIN
            SET @ErrorMessage = 'sp_OACreate failed (hr=' + CAST(@OleHResult AS VARCHAR) + '). Ensure OLE Automation Procedures is enabled (see Section 1).';
            RAISERROR(@ErrorMessage, 16, 1);
        END

        EXEC @OleHResult = sp_OAMethod @OleObject, 'Open', NULL, 'GET', @Endpoint, FALSE;
        IF @OleHResult <> 0
        BEGIN
            EXEC sp_OADestroy @OleObject;
            SET @ErrorMessage = 'WinHttpRequest.Open failed (hr=' + CAST(@OleHResult AS VARCHAR) + ').';
            RAISERROR(@ErrorMessage, 16, 1);
        END

        -- Pass api_key as a request header; keeps the key out of server access logs
        EXEC sp_OAMethod @OleObject, 'SetRequestHeader', NULL, 'x-api-key', @api_key;
        EXEC sp_OAMethod @OleObject, 'SetRequestHeader', NULL, 'Accept',    'application/json';

        EXEC @OleHResult = sp_OAMethod @OleObject, 'Send';
        IF @OleHResult <> 0
        BEGIN
            EXEC sp_OADestroy @OleObject;
            SET @ErrorMessage = 'WinHttpRequest.Send failed (hr=' + CAST(@OleHResult AS VARCHAR) + '). Check network connectivity to ' + @Endpoint + '.';
            RAISERROR(@ErrorMessage, 16, 1);
        END

        EXEC sp_OAGetProperty @OleObject, 'Status',       @HttpStatusCode OUT;
        EXEC sp_OAGetProperty @OleObject, 'ResponseText', @ResponseJson   OUT;

        -- Release COM object immediately after reading response
        EXEC sp_OADestroy @OleObject;
        SET @OleObject = NULL;

        -- â”€â”€ 3. Check HTTP status â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        -- 200 OK is the only success status for a GET.
        -- 401 = invalid or expired api_key (rotate key and redeploy job step).
        -- 500 = Pryzma internal error; do not advance timestamp so the next run retries.
        IF @HttpStatusCode <> 200
        BEGIN
            SET @RunStatus    = 'error';
            SET @ErrorMessage = 'Pryzma /api/v1/submission-status returned HTTP ' +
                                CAST(@HttpStatusCode AS VARCHAR) + '.' +
                                ' Response: ' + LEFT(ISNULL(@ResponseJson, '(empty)'), 500);
                                -- Truncate to 500 chars to prevent oversized error log entries
            RAISERROR(@ErrorMessage, 16, 1);
        END

        -- â”€â”€ 4. Parse response and update pryzma_extraction_log â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        -- The endpoint returns JSON in this shape:
        --   {
        --     "agency_code":    "23A",
        --     "record_count":   N,
        --     "as_of":          "2026-02-24T16:00:00.000Z",
        --     "since":          "2026-02-24T12:00:00",
        --     "extraction_id":  null,   -- echoed back if ?extraction_id= param was used
        --     "records": [
        --       { "consumer_id", "visit_number", "message_type",
        --         "status",               -- 'accepted' | 'rejected' | 'pending' | 'never_sent'
        --         "error_summary",        -- pipe-delimited field.error pairs; NULL if accepted
        --         "open_error_count",     -- count of unresolved rejection_queue entries
        --         "updated_since",        -- ISO timestamp of last status change
        --         "message_control_id",   -- HL7 MSH-10 control ID; NULL if not yet batched
        --         "ng_create_timestamp",  -- verbatim NextGen create timestamp (ISO 8601); NULL until push includes it
        --         "ng_modify_timestamp",  -- verbatim NextGen modify timestamp (ISO 8601); NULL if never edited
        --         "extraction_id"         -- push run ID that last stored this record (e.g. 23A-20260224-080012-B1)
        --       }, ...
        --     ]
        --   }
        --
        -- We UPDATE the most-recent pryzma_extraction_log row for each
        -- consumer_id + visit_number returned.  WHEN NOT MATCHED rows are skipped:
        -- records should already exist from the push SP; if they do not, they will
        -- be inserted on the next push run.
        --
        -- Note: state_status stores the Pryzma status string here ('accepted',
        -- 'rejected', etc.) rather than raw DBHDS ACK codes (AA / AE / AR).
        -- If downstream tooling requires the raw ACK code, extend this logic to
        -- parse error_summary for the ACK segment detail.

        ;WITH LatestLog AS (
            -- Resolve the most-recent log row per consumer/visit so we UPDATE
            -- exactly one row even if multiple extraction runs exist for the same record.
            SELECT
                el.id,
                el.consumer_id,
                el.visit_number,
                ROW_NUMBER() OVER (
                    PARTITION BY el.consumer_id, el.visit_number
                    ORDER BY     el.last_updated_at DESC
                ) AS rn
            FROM dbo.pryzma_extraction_log AS el
        )
        UPDATE ExtractionLogTarget
        SET    ExtractionLogTarget.message_type          = PryzmaResponse.message_type,
               ExtractionLogTarget.state_status          = PryzmaResponse.pryzma_status,
               ExtractionLogTarget.preflight_errors      = PryzmaResponse.error_summary,
               -- ng_create_timestamp is immutable: only set it if not already populated.
               -- Once Pryzma has stored a non-NULL value from the push payload, it never changes.
               ExtractionLogTarget.ng_create_timestamp   = COALESCE(
                                                               ExtractionLogTarget.ng_create_timestamp,
                                                               TRY_CONVERT(DATETIME2, PryzmaResponse.ng_create_timestamp, 127)
                                                           ),
               -- ng_modify_timestamp is refreshed on every results query: reflects the
               -- most recent modify_timestamp that was stored in Pryzma during the last push.
               ExtractionLogTarget.ng_modify_timestamp   = TRY_CONVERT(DATETIME2, PryzmaResponse.ng_modify_timestamp, 127),
               ExtractionLogTarget.last_updated_at       = GETDATE()
        FROM   dbo.pryzma_extraction_log AS ExtractionLogTarget
        INNER JOIN LatestLog AS ll
            ON  ll.id = ExtractionLogTarget.id
            AND ll.rn = 1
        INNER JOIN (
            SELECT
                StatusRecord.consumer_id,
                StatusRecord.visit_number,
                StatusRecord.message_type,
                StatusRecord.status                 AS pryzma_status,
                StatusRecord.error_summary,
                StatusRecord.ng_create_timestamp,
                StatusRecord.ng_modify_timestamp
            FROM OPENJSON(@ResponseJson, '$.records')
            WITH (
                consumer_id             VARCHAR(50)     '$.consumer_id',
                visit_number            VARCHAR(50)     '$.visit_number',
                message_type            VARCHAR(4)      '$.message_type',
                status                  VARCHAR(20)     '$.status',
                error_summary           NVARCHAR(MAX)   '$.error_summary',
                ng_create_timestamp     VARCHAR(50)     '$.ng_create_timestamp',
                ng_modify_timestamp     VARCHAR(50)     '$.ng_modify_timestamp'
            ) AS StatusRecord
        ) AS PryzmaResponse
            ON  ExtractionLogTarget.consumer_id  = PryzmaResponse.consumer_id
            AND ExtractionLogTarget.visit_number = PryzmaResponse.visit_number;

        SET @RecordsUpdated = @@ROWCOUNT;

        -- â”€â”€ 5. Count by status for the run log â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        -- Parsed here rather than from OPENJSON a second time to avoid a re-parse.
        SELECT
            @AcceptedCount = SUM(CASE WHEN status = 'accepted'   THEN 1 ELSE 0 END),
            @RejectedCount = SUM(CASE WHEN status = 'rejected'   THEN 1 ELSE 0 END),
            @PendingCount  = SUM(CASE WHEN status IN ('pending', 'never_sent') THEN 1 ELSE 0 END)
        FROM OPENJSON(@ResponseJson, '$.records')
        WITH (status VARCHAR(20) '$.status');

        -- Partial if any records are still pending submission or not yet batched
        IF @PendingCount > 0
            SET @RunStatus = 'partial';

        -- â”€â”€ 6. Advance delta timestamp on success â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        -- Set last_results_query_at to @RunStartTime (not GETDATE()) so records
        -- modified during this run are included in the next incremental window.
        -- Only reached when all steps succeed; errors leave the timestamp
        -- unchanged so the next run automatically retries the same window.
        UPDATE dbo.pryzma_sync_status
        SET    last_results_query_at = @RunStartTime,
               updated_at            = GETDATE()
        WHERE  agency_code = @agency_code;

        -- â”€â”€ 7. Log run summary â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        INSERT INTO dbo.pryzma_sp_run_log
            (agency_code, run_type, records_sent, accepted, rejected, status)
        VALUES
            (@agency_code, 'results_query', @RecordsUpdated, @AcceptedCount, @RejectedCount, @RunStatus);

        PRINT 'Results query complete.'
            + '  Records updated='  + CAST(@RecordsUpdated AS VARCHAR)
            + '  accepted='         + CAST(@AcceptedCount  AS VARCHAR)
            + '  rejected='         + CAST(@RejectedCount  AS VARCHAR)
            + '  pending/unsent='   + CAST(@PendingCount   AS VARCHAR)
            + '  status='           + @RunStatus;

    END TRY
    BEGIN CATCH

        -- Ensure the COM object is released if an error occurred mid-request
        IF @OleObject IS NOT NULL
            EXEC sp_OADestroy @OleObject;

        SET @ErrorMessage =
            'ERROR ' + CAST(ERROR_NUMBER() AS VARCHAR) +
            ' in '   + ISNULL(ERROR_PROCEDURE(), 'usp_pryzma_results_query') +
            ' line ' + CAST(ERROR_LINE() AS VARCHAR) + ': ' +
            ERROR_MESSAGE();

        -- Log the failure; last_results_query_at is NOT updated so the next run retries
        INSERT INTO dbo.pryzma_sp_run_log
            (agency_code, run_type, status, error_message)
        VALUES
            (@agency_code, 'results_query', 'error', @ErrorMessage);

        -- Re-raise so SQL Agent marks the job step FAILED and sends alert
        RAISERROR(@ErrorMessage, 16, 1);

    END CATCH
END
GO


-- ==============================================================================
-- SECTION 5 â€“ SQL AGENT JOB DEFINITIONS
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
    PRINT 'SQL Agent job Pryzma_Push_Morning already exists â€” skipping.';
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
    PRINT 'SQL Agent job Pryzma_Push_Midday already exists â€” skipping.';
GO

-- ------------------------------------------------------------------------------
-- Job 3: Pryzma_Results_Query  (4:00 PM daily)
-- Runs after the 3:00 PM DBHDS submission window; retrieves per-record submission
-- status from GET /api/v1/submission-status (deployed 2026-02-24) and writes
-- state ACK/NAK outcomes back to the NextGen tracking table.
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
    PRINT 'SQL Agent job Pryzma_Results_Query already exists â€” skipping.';
GO

USE master;
GO

-- ==============================================================================
-- END OF SCRIPT
-- ==============================================================================
/*
DEPLOYMENT CHECKLIST:
  [ ] OLE Automation Procedures enabled (Section 1)
  [ ] Tables created / upgraded (Section 2)
        â€“ pryzma_sync_status.last_results_query_at column present
        â€“ pryzma_extraction_log.ng_create_timestamp and ng_modify_timestamp present
            (auto-added by ELSE upgrade block if deploying against existing table)
  [ ] pryzma_sync_status seeded with correct initial last_sync_at for agency_code '23A'
  [ ] usp_pryzma_dbhds_extract_push created (Section 3)
  [ ] usp_pryzma_results_query created (Section 4)
  [ ] SQL Agent jobs created (Section 5)
  [ ] Replace 'NextGenDBName' in all three job steps with actual NextGen database name
  [ ] Replace 'REPLACE_WITH_PRYZMA_API_KEY' in all three job steps
  [ ] Confirm SQL Server can reach pryzma-sre-demo-production.up.railway.app:443
  [ ] Run manual push test:
        EXEC dbo.usp_pryzma_dbhds_extract_push
            @agency_code='23A', @api_key='<key>',
            @pryzma_url='https://pryzma-sre-demo-production.up.railway.app',
            @force_full_sync=1
  [ ] Verify pryzma_extraction_log populated after push test
        â€“ extraction_id format should be '23A-YYYYMMDD-HHmmss-B1' (not 'SP-RUN-...')
  [ ] Verify pryzma_sp_run_log shows 'success' or 'partial' (not 'error') after push
  [ ] Run manual results query test:
        EXEC dbo.usp_pryzma_results_query
            @agency_code='23A', @api_key='<key>',
            @pryzma_url='https://pryzma-sre-demo-production.up.railway.app'
  [ ] Verify pryzma_extraction_log.state_status populated after results query test
  [ ] Verify pryzma_sync_status.last_results_query_at advanced after results query
  [ ] Verify pryzma_extraction_log.ng_create_timestamp / ng_modify_timestamp after
      results query (will be NULL until vw_pryzma_dbhds_extract exposes source
      timestamps â€” that is expected and non-blocking)
  [ ] Confirm DBHDS program exclusion filter in vw_pryzma_dbhds_extract with
      Fairfax CSB (affects ZAA.24 first-available-appointment subquery)

PENDING (not blocking push or results query SP):
  [ ] ZBB placeholder columns in vw_pryzma_dbhds_extract must be replaced with
      actual NextGen table.column references once the NextGen application build
      is delivered (Section 3 â€” ZBB fields 1-16 currently emit NULL)
  [ ] vw_pryzma_dbhds_extract must expose create_timestamp and modify_timestamp
      from the underlying NextGen source tables so the push SP can send them to
      Pryzma and per-record change detection can be wired in (3-case WHERE logic
      in Section 3 step 2, currently using coarse last_sync_at watermark)
*/
