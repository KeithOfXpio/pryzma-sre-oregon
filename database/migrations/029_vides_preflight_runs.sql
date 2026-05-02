/* Migration 029 — VIDES preflight run history table — 2026-05-01 */

CREATE TABLE IF NOT EXISTS vides_preflight_runs (
    vides_preflight_run_id   SERIAL          PRIMARY KEY,
    preflight_id             VARCHAR(50)     NOT NULL,
    customer_id              INTEGER         NOT NULL,
    status                   VARCHAR(30)     NOT NULL,   /* 'all_clean' | 'errors_found' */
    total_assessments        INTEGER         NOT NULL    DEFAULT 0,
    valid_assessments        INTEGER         NOT NULL    DEFAULT 0,
    error_assessments        INTEGER         NOT NULL    DEFAULT 0,
    adult_count              INTEGER         NOT NULL    DEFAULT 0,
    child_count              INTEGER         NOT NULL    DEFAULT 0,
    infant_count             INTEGER         NOT NULL    DEFAULT 0,
    created_at               TIMESTAMPTZ     NOT NULL    DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vides_preflight_runs_customer_created
    ON vides_preflight_runs (customer_id, created_at DESC);
