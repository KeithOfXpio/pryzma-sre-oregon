-- Migration 025: DBHDS Validation Rules Gap Fill
--
-- Source: Gap analysis comparing existing validation_rules (31 rules) against:
--   - CCS3 Sunset Business Requirements V1.12.docx
--   - CSB Data Business Rules V2.2.xlsx
--
-- Changes:
--   1. Severity corrections  — CROSS-PREGNANT-GENDER WARNING→FATAL, FMT-SSN WARNING→FATAL
--   2. New format rules      — SSN identity patterns, phone patterns, email
--   3. New ZAA code tables   — secondary/tertiary drug, method of use (×3), frequency (×3),
--                              education level, school attendance
--   4. New ZAA format rules  — age at first use (×3, numeric range)
--   5. New ZBB code tables   — dependent children, independent living
--   6. New DG1 rule          — primary diagnosis required when DG1 present
--
-- NOTE: Code tables required by new rules that may not yet be seeded:
--   method_of_use, frequency_of_use, education_level, school_attendance, yes_no
--   These tables must exist in agency_code_tables + agency_code_values before the
--   code_table validator will fire. Rules are safe to insert now — validator skips
--   check if table is empty.
--
-- Idempotent: INSERT ... ON CONFLICT (agency_id, rule_code) DO UPDATE

DO $$
DECLARE
  v_agency_id INT;
BEGIN
  SELECT id INTO v_agency_id FROM state_agencies WHERE code = 'DBHDS';
  IF v_agency_id IS NULL THEN
    RAISE EXCEPTION 'DBHDS agency not found — run seed first';
  END IF;

  -- =========================================================================
  -- 1. SEVERITY CORRECTIONS (UPDATE existing rules)
  -- =========================================================================

  -- Spec (BR-ERR-009): pregnant/gender mismatch is a FATAL rejection, not a warning
  UPDATE validation_rules
  SET severity = 'FATAL', version = '1.1'
  WHERE agency_id = v_agency_id AND rule_code = 'CROSS-PREGNANT-GENDER';

  -- Spec (BR-PID-008): SSN format failure when SSN IS provided is FATAL
  UPDATE validation_rules
  SET severity = 'FATAL', version = '1.1'
  WHERE agency_id = v_agency_id AND rule_code = 'FMT-SSN';

  -- FMT-MEDICAID: only validate length when field is actually populated
  -- (spec says "can be blank if unknown") — add condition_json guard
  UPDATE validation_rules
  SET condition_json = '{"only_when_populated": true}', version = '1.1'
  WHERE agency_id = v_agency_id AND rule_code = 'FMT-MEDICAID';

  -- =========================================================================
  -- 2. NEW FORMAT / IDENTITY RULES
  -- =========================================================================

  -- SSN identity pattern (all-same-digit sequences that SSA prohibits)
  -- Fires only when SSN is populated (ssn_format already checks 9-digit shape)
  INSERT INTO validation_rules (
    agency_id, rule_code, rule_type, severity, field_name, segment, field_number,
    applies_to_message_types, description, error_message_template,
    custom_validator_key, condition_json, active, version, source_document
  ) VALUES (
    v_agency_id, 'FMT-SSN-PATTERN', 'format', 'FATAL', 'ssn', 'PID', '19',
    '{A01,A03}',
    'SSN cannot be an invalid identity pattern (all-zeros, all-ones, etc.)',
    'SSN (PID-19) value "{value}" is not a valid SSN — cannot be all-zeros, all-same-digit, or prohibited sequences (000-xx-xxxx, 666-xx-xxxx, 900-999-xxxx)',
    'ssn_identity_check',
    '{"only_when_populated": true}',
    TRUE, '1.0', 'CCS3 Sunset Business Requirements V1.12'
  )
  ON CONFLICT (agency_id, rule_code) DO UPDATE SET
    severity              = EXCLUDED.severity,
    description           = EXCLUDED.description,
    error_message_template= EXCLUDED.error_message_template,
    custom_validator_key  = EXCLUDED.custom_validator_key,
    condition_json        = EXCLUDED.condition_json,
    version               = EXCLUDED.version;

  -- Phone cannot be all-zeros, all-nines, or sequential (1234567890)
  INSERT INTO validation_rules (
    agency_id, rule_code, rule_type, severity, field_name, segment, field_number,
    applies_to_message_types, description, error_message_template,
    custom_validator_key, condition_json, active, version, source_document
  ) VALUES (
    v_agency_id, 'FMT-PHONE-PATTERN', 'format', 'WARNING', 'phone', 'PID', '13',
    '{A01,A03}',
    'Phone cannot be all-zeros, all-nines, or sequential digits',
    'Phone (PID-13) value "{value}" appears to be a placeholder — cannot be 0000000000, 9999999999, or 1234567890',
    'phone_pattern_check',
    '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  )
  ON CONFLICT (agency_id, rule_code) DO UPDATE SET
    description           = EXCLUDED.description,
    error_message_template= EXCLUDED.error_message_template,
    custom_validator_key  = EXCLUDED.custom_validator_key,
    condition_json        = EXCLUDED.condition_json,
    version               = EXCLUDED.version;

  -- Email format: must contain exactly one @ if provided
  INSERT INTO validation_rules (
    agency_id, rule_code, rule_type, severity, field_name, segment, field_number,
    applies_to_message_types, description, error_message_template,
    validation_regex, condition_json, active, version, source_document
  ) VALUES (
    v_agency_id, 'FMT-EMAIL', 'format', 'WARNING', 'email', 'PID', '13.4',
    '{A01,A03}',
    'Email must contain exactly one @ symbol separating local-part and domain',
    'Email address (PID-13.4) value "{value}" is invalid — must contain exactly one "@" with text on both sides',
    '^[^@\s]+@[^@\s]+\.[^@\s]+$',
    '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  )
  ON CONFLICT (agency_id, rule_code) DO UPDATE SET
    description           = EXCLUDED.description,
    error_message_template= EXCLUDED.error_message_template,
    validation_regex      = EXCLUDED.validation_regex,
    condition_json        = EXCLUDED.condition_json,
    version               = EXCLUDED.version;

  -- =========================================================================
  -- 3. ZAA SECONDARY / TERTIARY DRUG CODE TABLE RULES
  -- =========================================================================

  INSERT INTO validation_rules (
    agency_id, rule_code, rule_type, severity, field_name, segment, field_number,
    applies_to_message_types, description, error_message_template,
    code_table_name, condition_json, active, version, source_document
  ) VALUES
  (
    v_agency_id, 'CT-ZAA-07', 'code_table', 'WARNING', 'secondary_drug', 'ZAA', '7',
    '{A01,A03}',
    'Secondary drug type must be a valid DBHDS code',
    'Secondary drug type (ZAA-7) value "{value}" is not a valid DBHDS code',
    'drug_type', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  ),
  (
    v_agency_id, 'CT-ZAA-08', 'code_table', 'WARNING', 'tertiary_drug', 'ZAA', '8',
    '{A01,A03}',
    'Tertiary drug type must be a valid DBHDS code',
    'Tertiary drug type (ZAA-8) value "{value}" is not a valid DBHDS code',
    'drug_type', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  )
  ON CONFLICT (agency_id, rule_code) DO UPDATE SET
    description           = EXCLUDED.description,
    error_message_template= EXCLUDED.error_message_template,
    code_table_name       = EXCLUDED.code_table_name,
    condition_json        = EXCLUDED.condition_json,
    version               = EXCLUDED.version;

  -- =========================================================================
  -- 4. ZAA METHOD OF USE CODE TABLE RULES (ZAA.9–ZAA.11)
  --    Requires: agency_code_tables row with table_name = 'method_of_use'
  --    Values:   01A-Oral, 02A-Smoking, 03A-Inhalation, 04A-Injection,
  --              20A-Other, 96A-Not Applicable, 97A-Unknown, 98A-Not Collected
  -- =========================================================================

  INSERT INTO validation_rules (
    agency_id, rule_code, rule_type, severity, field_name, segment, field_number,
    applies_to_message_types, description, error_message_template,
    code_table_name, condition_json, active, version, source_document
  ) VALUES
  (
    v_agency_id, 'CT-ZAA-09', 'code_table', 'WARNING', 'primary_method', 'ZAA', '9',
    '{A01,A03}',
    'Primary method of use must be a valid DBHDS code',
    'Primary method of use (ZAA-9) value "{value}" is not a valid DBHDS code',
    'method_of_use', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  ),
  (
    v_agency_id, 'CT-ZAA-10', 'code_table', 'WARNING', 'secondary_method', 'ZAA', '10',
    '{A01,A03}',
    'Secondary method of use must be a valid DBHDS code',
    'Secondary method of use (ZAA-10) value "{value}" is not a valid DBHDS code',
    'method_of_use', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  ),
  (
    v_agency_id, 'CT-ZAA-11', 'code_table', 'WARNING', 'tertiary_method', 'ZAA', '11',
    '{A01,A03}',
    'Tertiary method of use must be a valid DBHDS code',
    'Tertiary method of use (ZAA-11) value "{value}" is not a valid DBHDS code',
    'method_of_use', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  )
  ON CONFLICT (agency_id, rule_code) DO UPDATE SET
    description           = EXCLUDED.description,
    error_message_template= EXCLUDED.error_message_template,
    code_table_name       = EXCLUDED.code_table_name,
    condition_json        = EXCLUDED.condition_json,
    version               = EXCLUDED.version;

  -- =========================================================================
  -- 5. ZAA FREQUENCY OF USE CODE TABLE RULES (ZAA.12–ZAA.14)
  --    Requires: agency_code_tables row with table_name = 'frequency_of_use'
  --    Values:   01A-No use past month, 02A-1-3 times/month, 03A-1-2 times/week,
  --              04A-3-6 times/week, 05A-Daily,
  --              96A-Not Applicable, 97A-Unknown, 98A-Not Collected
  -- =========================================================================

  INSERT INTO validation_rules (
    agency_id, rule_code, rule_type, severity, field_name, segment, field_number,
    applies_to_message_types, description, error_message_template,
    code_table_name, condition_json, active, version, source_document
  ) VALUES
  (
    v_agency_id, 'CT-ZAA-12', 'code_table', 'WARNING', 'primary_frequency', 'ZAA', '12',
    '{A01,A03}',
    'Primary frequency of use must be a valid DBHDS code',
    'Primary frequency of use (ZAA-12) value "{value}" is not a valid DBHDS code',
    'frequency_of_use', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  ),
  (
    v_agency_id, 'CT-ZAA-13', 'code_table', 'WARNING', 'secondary_frequency', 'ZAA', '13',
    '{A01,A03}',
    'Secondary frequency of use must be a valid DBHDS code',
    'Secondary frequency of use (ZAA-13) value "{value}" is not a valid DBHDS code',
    'frequency_of_use', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  ),
  (
    v_agency_id, 'CT-ZAA-14', 'code_table', 'WARNING', 'tertiary_frequency', 'ZAA', '14',
    '{A01,A03}',
    'Tertiary frequency of use must be a valid DBHDS code',
    'Tertiary frequency of use (ZAA-14) value "{value}" is not a valid DBHDS code',
    'frequency_of_use', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  )
  ON CONFLICT (agency_id, rule_code) DO UPDATE SET
    description           = EXCLUDED.description,
    error_message_template= EXCLUDED.error_message_template,
    code_table_name       = EXCLUDED.code_table_name,
    condition_json        = EXCLUDED.condition_json,
    version               = EXCLUDED.version;

  -- =========================================================================
  -- 6. ZAA EDUCATION LEVEL + SCHOOL ATTENDANCE CODE TABLE RULES
  --    education_level   requires table_name = 'education_level'
  --    school_attendance requires table_name = 'school_attendance'
  -- =========================================================================

  INSERT INTO validation_rules (
    agency_id, rule_code, rule_type, severity, field_name, segment, field_number,
    applies_to_message_types, description, error_message_template,
    code_table_name, condition_json, active, version, source_document
  ) VALUES
  (
    v_agency_id, 'CT-ZAA-02', 'code_table', 'WARNING', 'school_attendance', 'ZAA', '2',
    '{A01,A03}',
    'School attendance status must be a valid DBHDS code',
    'School attendance (ZAA-2) value "{value}" is not a valid DBHDS code',
    'school_attendance', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  ),
  (
    v_agency_id, 'CT-ZAA-03', 'code_table', 'WARNING', 'education_level', 'ZAA', '3',
    '{A01,A03}',
    'Education level must be a valid DBHDS code',
    'Education level (ZAA-3) value "{value}" is not a valid DBHDS code',
    'education_level', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  )
  ON CONFLICT (agency_id, rule_code) DO UPDATE SET
    description           = EXCLUDED.description,
    error_message_template= EXCLUDED.error_message_template,
    code_table_name       = EXCLUDED.code_table_name,
    condition_json        = EXCLUDED.condition_json,
    version               = EXCLUDED.version;

  -- =========================================================================
  -- 7. ZAA AGE AT FIRST USE — NUMERIC RANGE (ZAA.15–ZAA.17)
  --    Must be a non-negative integer ≤ 120 when provided.
  -- =========================================================================

  INSERT INTO validation_rules (
    agency_id, rule_code, rule_type, severity, field_name, segment, field_number,
    applies_to_message_types, description, error_message_template,
    validation_regex, condition_json, active, version, source_document
  ) VALUES
  (
    v_agency_id, 'FMT-ZAA-15', 'format', 'WARNING', 'age_first_use_primary', 'ZAA', '15',
    '{A01,A03}',
    'Age at first use (primary) must be a non-negative integer ≤ 120',
    'Age at first use — primary (ZAA-15) value "{value}" is not a valid age',
    '^\d{1,3}$', '{"only_when_populated": true, "max_value": 120}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  ),
  (
    v_agency_id, 'FMT-ZAA-16', 'format', 'WARNING', 'age_first_use_secondary', 'ZAA', '16',
    '{A01,A03}',
    'Age at first use (secondary) must be a non-negative integer ≤ 120',
    'Age at first use — secondary (ZAA-16) value "{value}" is not a valid age',
    '^\d{1,3}$', '{"only_when_populated": true, "max_value": 120}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  ),
  (
    v_agency_id, 'FMT-ZAA-17', 'format', 'WARNING', 'age_first_use_tertiary', 'ZAA', '17',
    '{A01,A03}',
    'Age at first use (tertiary) must be a non-negative integer ≤ 120',
    'Age at first use — tertiary (ZAA-17) value "{value}" is not a valid age',
    '^\d{1,3}$', '{"only_when_populated": true, "max_value": 120}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  )
  ON CONFLICT (agency_id, rule_code) DO UPDATE SET
    description           = EXCLUDED.description,
    error_message_template= EXCLUDED.error_message_template,
    validation_regex      = EXCLUDED.validation_regex,
    condition_json        = EXCLUDED.condition_json,
    version               = EXCLUDED.version;

  -- =========================================================================
  -- 8. ZBB DEPENDENT CHILDREN + INDEPENDENT LIVING (yes/no code tables)
  --    Requires: agency_code_tables row with table_name = 'yes_no'
  --    Values:   01A-Yes, 02A-No, 96A-Not Applicable, 97A-Unknown, 98A-Not Collected
  -- =========================================================================

  INSERT INTO validation_rules (
    agency_id, rule_code, rule_type, severity, field_name, segment, field_number,
    applies_to_message_types, description, error_message_template,
    code_table_name, condition_json, active, version, source_document
  ) VALUES
  (
    v_agency_id, 'CT-ZBB-08', 'code_table', 'WARNING', 'dependent_children', 'ZBB', '8',
    '{A01,A03}',
    'Female with dependent children must be a valid DBHDS code',
    'Female with dependent children (ZBB-8) value "{value}" is not a valid DBHDS code',
    'yes_no', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  ),
  (
    v_agency_id, 'CT-ZBB-09', 'code_table', 'WARNING', 'independent_living', 'ZBB', '9',
    '{A01,A03}',
    'Independent living status must be a valid DBHDS code',
    'Independent living status (ZBB-9) value "{value}" is not a valid DBHDS code',
    'yes_no', '{"only_when_populated": true}',
    TRUE, '1.0', 'CSB Data Business Rules V2.2'
  )
  ON CONFLICT (agency_id, rule_code) DO UPDATE SET
    description           = EXCLUDED.description,
    error_message_template= EXCLUDED.error_message_template,
    code_table_name       = EXCLUDED.code_table_name,
    condition_json        = EXCLUDED.condition_json,
    version               = EXCLUDED.version;

  -- =========================================================================
  -- 9. DG1 PRIMARY DIAGNOSIS — REQUIRED WHEN DG1 SEGMENT PRESENT
  -- =========================================================================

  INSERT INTO validation_rules (
    agency_id, rule_code, rule_type, severity, field_name, segment, field_number,
    applies_to_message_types, description, error_message_template,
    condition_json, active, version, source_document
  ) VALUES (
    v_agency_id, 'REQ-DG1-03', 'required_field', 'FATAL', 'primary_diagnosis', 'DG1', '3',
    '{A01,A03}',
    'Primary diagnosis code (ICD-10) is required when diagnosis segment is present',
    'Diagnosis code (DG1-3) is required — ICD-10-CM code must be provided when a diagnosis segment is included',
    '{"only_when_segment_present": "DG1"}',
    TRUE, '1.0', 'CCS3 Sunset Business Requirements V1.12'
  )
  ON CONFLICT (agency_id, rule_code) DO UPDATE SET
    description           = EXCLUDED.description,
    error_message_template= EXCLUDED.error_message_template,
    condition_json        = EXCLUDED.condition_json,
    version               = EXCLUDED.version;

END $$;

-- ============================================================================
-- Result: adds 18 new rules, corrects severity on 2 existing rules,
--         adds condition guard on 1 existing rule.
-- New total: 50 validation rules for DBHDS agency.
-- ============================================================================
