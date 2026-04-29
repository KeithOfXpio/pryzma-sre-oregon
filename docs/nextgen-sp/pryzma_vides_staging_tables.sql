-- ============================================================================
-- NextGen SQL Server — Pryzma VIDES Staging Tables
-- ============================================================================
--
-- Version  Date        Author          Change
-- -------  ----------  --------------  ----------------------------------------
-- 1.0      2026-04-28  Keith Clark   Initial — staging infrastructure for the
--                                      NextGen → Mirth → Pryzma SRE VIDES
--                                      ingest pipeline.
--
-- Owner:   Keith Clark, Xpio Health on behalf of NextGen DBA
-- Target:  NextGen SQL Server (Fairfax-Falls Church CSB instance)
--
-- These two tables are the handoff point between the pryzma_stage_vides stored
-- procedure and the Mirth channel. The SP writes here; Mirth reads and forwards
-- to Pryzma. Neither table is read by the NextGen EHR application — they are
-- Pryzma integration infrastructure only.
--
-- Mirth channel configuration is documented at the bottom of this file.
-- ============================================================================


-- ============================================================================
-- pryzma_vides_sync_log
--
-- The SP's state tracker. One row per enc_id per vides_type, recording the
-- create_timestamp and modify_timestamp values at the time of last staging.
-- The SP compares current NextGen values against this log to determine whether
-- a record is new (not yet in the log) or anomalously modified (in the log but
-- modify_timestamp has advanced — should never occur on locked records).
-- ============================================================================

CREATE TABLE [dbo].[pryzma_vides_sync_log] (
    enc_id                  UNIQUEIDENTIFIER    NOT NULL,
    vides_type              VARCHAR(10)         NOT NULL,
    last_staged_create_ts   DATETIME            NULL,
    last_staged_modify_ts   DATETIME            NULL,
    staged_at               DATETIME            NOT NULL,
    mirth_sent_at           DATETIME            NULL,

    CONSTRAINT PK_pryzma_vides_sync_log PRIMARY KEY (enc_id, vides_type)
);

-- vides_type domain: 'adult' | 'child' (infant added when NextGen source table available)
-- last_staged_modify_ts NULL indicates the record had never been modified in NextGen
--   at the time it was first staged — a normal condition for a freshly e-signed assessment.
-- mirth_sent_at is informational. Update it from the Mirth channel post-processor
--   after confirmed HTTP 200 from Pryzma if you want delivery confirmation here.


-- ============================================================================
-- pryzma_vides_staging
--
-- Mirth's read queue. The SP inserts one row per new or anomalous assessment.
-- Mirth polls for pending rows, POSTs the payload JSON to Pryzma as-is, then
-- marks the row sent or error. The payload is a complete, self-contained JSON
-- object — Mirth does no transformation, just forwarding.
-- ============================================================================

CREATE TABLE [dbo].[pryzma_vides_staging] (
    id              INT IDENTITY(1,1)   NOT NULL    CONSTRAINT PK_pryzma_vides_staging PRIMARY KEY,
    enc_id          UNIQUEIDENTIFIER    NOT NULL,
    vides_type      VARCHAR(10)         NOT NULL,
    change_type     VARCHAR(10)         NOT NULL,
    payload         NVARCHAR(MAX)       NOT NULL,
    status          VARCHAR(20)         NOT NULL    CONSTRAINT DF_pryzma_vides_staging_status DEFAULT 'pending',
    error_message   NVARCHAR(500)       NULL,
    created_at      DATETIME            NOT NULL    CONSTRAINT DF_pryzma_vides_staging_created DEFAULT GETDATE(),
    sent_at         DATETIME            NULL
);

-- change_type domain: 'new' | 'violation'
-- status domain: 'pending' | 'sent' | 'error'
-- payload structure: flat JSON with vides_type, change_type, patient demographics,
--   encounter lock evidence, assessment identifiers, and all assessment data columns.
--   See SP_pryzma_stage_vides.sql for the full column list.

-- Filtered index keeps Mirth's polling query fast — it only ever reads pending rows
CREATE INDEX IX_pryzma_vides_staging_pending
    ON [dbo].[pryzma_vides_staging] (vides_type, created_at)
    WHERE status = 'pending';

CREATE INDEX IX_pryzma_vides_staging_enc_id
    ON [dbo].[pryzma_vides_staging] (enc_id);


-- ============================================================================
-- Mirth Channel Configuration
--
-- Source — Database Reader
--   Query (poll every 60 seconds):
--     SELECT TOP 100
--         pryzma_vides_staging.id,
--         pryzma_vides_staging.enc_id,
--         pryzma_vides_staging.vides_type,
--         pryzma_vides_staging.change_type,
--         pryzma_vides_staging.payload
--     FROM dbo.pryzma_vides_staging
--     WHERE pryzma_vides_staging.status = 'pending'
--     ORDER BY pryzma_vides_staging.created_at ASC
--
-- Destination — HTTP Sender
--   URL:           https://<pryzma-host>/api/v1/vides/ingest
--   Method:        POST
--   Content-Type:  application/json
--   Body:          ${message.rawData}   (payload column forwarded verbatim)
--   Auth header:   X-API-Key: <Fairfax CSB API key from SRE ehr_api_keys table>
--
-- Post-processor on HTTP 200 response:
--   UPDATE dbo.pryzma_vides_staging
--   SET pryzma_vides_staging.status  = 'sent',
--       pryzma_vides_staging.sent_at = GETDATE()
--   WHERE pryzma_vides_staging.id = ${id}
--
--   UPDATE dbo.pryzma_vides_sync_log
--   SET pryzma_vides_sync_log.mirth_sent_at = GETDATE()
--   WHERE pryzma_vides_sync_log.enc_id     = CAST('${enc_id}' AS UNIQUEIDENTIFIER)
--     AND pryzma_vides_sync_log.vides_type = '${vides_type}'
--
-- Post-processor on HTTP error:
--   UPDATE dbo.pryzma_vides_staging
--   SET pryzma_vides_staging.status        = 'error',
--       pryzma_vides_staging.error_message = '${error}'
--   WHERE pryzma_vides_staging.id = ${id}
-- ============================================================================
