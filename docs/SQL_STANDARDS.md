# SQL Coding Standards — Xpio Health / Pryzma SRE

These standards apply to **all SQL artifacts** in this repository: views, stored
procedures, migration scripts, and ad-hoc query templates.  Claude Code must
follow these rules whenever writing or modifying SQL.

---

## 1. Aliasing

Use **meaningful, descriptive alias names** for every table and column alias.
Always include the `AS` keyword explicitly — never rely on positional aliasing.

**Do not use:**
- Single-letter aliases (`p`, `e`, `d`)
- Cryptic abbreviations (`pat`, `enc`, `dx`)
- Aliases without the `AS` keyword

### Examples

```sql
-- ✗ Non-compliant
SELECT p.first_name fn, e.admit_date ad
FROM   patient p
JOIN   encounter e ON p.patient_id = e.patient_id;

-- ✓ Compliant
SELECT
    Patient.first_name        AS FirstName,
    Encounter.admit_date      AS AdmissionDate
FROM   patient    AS Patient
JOIN   encounter  AS Encounter
    ON Patient.patient_id = Encounter.patient_id;
```

---

## 2. Table.Column Notation

All column references must be **fully qualified** using the table alias throughout
the query — including in `SELECT`, `WHERE`, `JOIN ON`, `GROUP BY`, `ORDER BY`,
and `HAVING` clauses.  Unqualified column names are not permitted except in
single-table queries with no joins.

### Examples

```sql
-- ✗ Non-compliant (ambiguous column references)
SELECT first_name, admit_date, diagnosis_code
FROM   patient
JOIN   encounter  ON patient_id = patient_id
JOIN   diagnosis  ON encounter_id = encounter_id;

-- ✓ Compliant
SELECT
    Patient.first_name        AS FirstName,
    Encounter.admit_date      AS AdmissionDate,
    Diagnosis.diagnosis_code  AS DiagnosisCode
FROM   patient    AS Patient
JOIN   encounter  AS Encounter
    ON Patient.patient_id  = Encounter.patient_id
JOIN   diagnosis  AS Diagnosis
    ON Encounter.encounter_id = Diagnosis.encounter_id;
```

---

## 3. Documentation

### 3a. Header Block

Every SQL artifact (view, stored procedure, script) must begin with a header
block covering:

| Field       | Content                                                        |
|-------------|----------------------------------------------------------------|
| Purpose     | What this object does and why it exists                        |
| Parameters  | Each parameter: name, type, valid values, default              |
| Tables      | Primary tables read/written; note if any do not yet exist      |
| Author      | Xpio Health LLC                                                |
| Created     | YYYY-MM-DD                                                     |
| Notes       | Known limitations, TODOs, dependencies on external systems     |

```sql
/*
================================================================================
Purpose:    Brief description of what this object does and why.

Parameters: @param_name  DATATYPE  – Description, valid values, default if any

Tables:     table_one    – read (primary source)
            table_two    – write (tracking/audit)
            (NOTE: custom_table does not yet exist — see TODO below)

Author:     Xpio Health LLC
Created:    YYYY-MM-DD

Notes:      - Any known limitations or edge cases
            - TODOs with owner and expected resolution
================================================================================
*/
```

### 3b. Inline Comments

Add inline comments wherever **business logic** requires explanation.  Apply
judgment — do not comment self-evident SQL, but do comment:

- Non-obvious `WHERE` filter conditions
- `CASE` expressions that encode domain rules
- Subquery logic that serves a specific business purpose
- Any place where the "why" is not obvious from the "what"

```sql
-- ✗ Unnecessary comment (self-evident)
WHERE Patient.inactive_flag = 0  -- filter inactive patients

-- ✓ Useful comment (explains domain rule)
WHERE Patient.inactive_flag = 0
  -- Exclude deceased, merged, and test records per NextGen admin convention;
  -- chart_id LIKE 'TEST%' is an additional exclusion for QA patients loaded
  -- by the NextGen implementation team.
  AND Patient.chart_id NOT LIKE 'TEST%'
```

---

## 4. Formatting

### 4a. SQL Keyword Capitalization

All SQL reserved words must be **UPPERCASE**.

```sql
-- ✗  select first_name from patient where inactive_flag = 0
-- ✓  SELECT first_name FROM patient WHERE inactive_flag = 0
```

### 4b. Indentation

Use **4-space indentation**.  Align continuation lines to the first token after
the clause keyword.

```sql
SELECT
    Patient.first_name        AS FirstName,
    Patient.date_of_birth     AS DateOfBirth
FROM   patient AS Patient
WHERE  Patient.inactive_flag = 0
  AND  Patient.state_code     = 'VA';
```

### 4c. Alias Syntax

Use standard `AS AliasName` syntax only.  Do not use:
- Square bracket aliases: `[First Name]`
- Single-quoted aliases: `'FirstName'`
- Bare aliases without `AS`: `Patient.first_name FirstName`

```sql
-- ✗  SELECT Patient.first_name [First Name]
-- ✗  SELECT Patient.first_name 'FirstName'
-- ✗  SELECT Patient.first_name FirstName
-- ✓  SELECT Patient.first_name AS FirstName
```

---

## 5. Magic Numbers and Hardcoded Values

Any **hardcoded literal** — numeric constant, string code, date, or threshold —
must carry an inline comment explaining **why** it is hardcoded rather than
derived.  The comment must identify the source of the value (spec reference,
business rule, agreed configuration, etc.).

```sql
-- ✗ Non-compliant (silent magic number)
WHERE  BatchSize = 100

-- ✓ Compliant (source explained)
WHERE  BatchSize = 100  -- Maximum records per HTTP POST per Pryzma API contract

-- ✗ Non-compliant (silent code value)
SET @fallback_date = '2000-01-01'

-- ✓ Compliant
SET @fallback_date = '2000-01-01'
    -- Sentinel date used when no prior sync exists (first full load).
    -- Pre-dates all valid encounter records in any Fairfax CSB deployment.

-- ✗ Non-compliant (silent DBHDS code)
WHEN 'M' THEN '01A'

-- ✓ Compliant
WHEN 'M' THEN '01A'  -- DBHDS gender code: 01A = Male (lkpGender, spec v1.8 Table 3)
```

---

## Applicability

These standards apply to:
- SQL Server T-SQL (stored procedures, views, Agent job scripts)
- PostgreSQL (migration files, schema definitions)
- Ad-hoc query templates checked into the repository

Minor deviations are acceptable in seed/bootstrap scripts where brevity aids
readability, but all production-facing artifacts must comply fully.
