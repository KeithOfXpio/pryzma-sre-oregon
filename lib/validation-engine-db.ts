// DB-Driven Validation Engine
// Async replacement for validation-engine.ts
// Loads rules and code tables from PostgreSQL, cached via db-lookups.ts
// Compatible output: same ValidationResult/ValidationError types

import { validationRuleQueries } from './db';
import { getAllCodeTablesForAgency, getAllValidCodeSets } from './db-lookups';

// Re-export types for callers (identical to validation-engine.ts)
export type ValidationSeverity = 'FATAL' | 'WARNING' | 'INFO';

export interface ValidationError {
  field: string;
  segment: string;
  code: string;
  message: string;
  severity: ValidationSeverity;
  currentValue: string | null;
  validValues?: string[];
  suggestedFix?: string;
  ruleNumber?: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
  fatalCount: number;
  warningCount: number;
}

// Generic record type — same index signature as old RecordToValidate
export interface RecordToValidate {
  message_type: string;
  [key: string]: string | undefined;
}

// DB rule shape (matches validation_rules table)
interface DbRule {
  id: number;
  agency_id: number;
  rule_code: string;
  rule_number: number | null;
  rule_type: string;
  severity: 'FATAL' | 'WARNING' | 'INFO';
  field_name: string;
  segment: string | null;
  field_number: string | null;
  applies_to_message_types: string[] | null;
  description: string;
  error_message_template: string;
  required: boolean | null;
  code_table_name: string | null;
  validation_regex: string | null;
  min_length: number | null;
  max_length: number | null;
  condition_json: any;
  custom_validator_key: string | null;
  depends_on_rule: string | null;
  error_group: string | null;
  execution_order: number | null;
  root_cause_message: string | null;
}

// In-memory rule cache (keyed by agencyId)
const ruleCache = new Map<number, { rules: DbRule[]; expires: number }>();
const RULE_CACHE_TTL_MS = 5 * 60 * 1000;

// ============================================
// Main Entry Point
// ============================================

/**
 * Validate a record against DB-driven rules for a specific agency.
 * Async — loads rules and code tables from DB (cached).
 */
export async function validateRecordForAgency(
  record: RecordToValidate,
  agencyId: number
): Promise<ValidationResult> {
  const errors: ValidationError[] = [];
  const warnings: ValidationError[] = [];
  const messageType = record.message_type || 'A01';

  // Load rules + code tables in parallel (both cached)
  const [rules, codeSets] = await Promise.all([
    loadRules(agencyId),
    getAllValidCodeSets(agencyId),
  ]);

  // Also load full code tables for suggested-fix lookups
  const codeTables = await getAllCodeTablesForAgency(agencyId);

  // Sort rules by execution_order for dependency-aware execution
  const sortedRules = [...rules].sort(
    (a, b) => (a.execution_order ?? 100) - (b.execution_order ?? 100)
  );
  const failedRules = new Set<string>();

  // Execute each rule with dependency checking
  for (const rule of sortedRules) {
    // Skip if dependency rule already failed
    if (rule.depends_on_rule && failedRules.has(rule.depends_on_rule)) continue;

    // Skip if rule doesn't apply to this message type
    if (rule.applies_to_message_types && rule.applies_to_message_types.length > 0) {
      if (!rule.applies_to_message_types.includes(messageType)) continue;
    }

    const errorsBefore = errors.length;
    const warningsBefore = warnings.length;

    switch (rule.rule_type) {
      case 'required_field':
        executeRequiredFieldRule(rule, record, messageType, errors);
        break;
      case 'code_table':
        executeCodeTableRule(rule, record, codeSets, codeTables, errors);
        break;
      case 'format':
        executeFormatRule(rule, record, errors, warnings);
        break;
      case 'date':
        executeDateRule(rule, record, errors);
        break;
      case 'cross_field':
        executeCrossFieldRule(rule, record, errors, warnings);
        break;
      case 'custom':
        executeCustomRule(rule, record, errors, warnings);
        break;
      // quality_threshold is batch-level only — handled in validateBatchForAgency, skip here
      case 'quality_threshold':
        break;
    }

    // Track if this rule produced new errors or warnings
    if (errors.length > errorsBefore || warnings.length > warningsBefore) {
      failedRules.add(rule.rule_code);
    }
  }

  // Deduplicate grouped errors into summary entries
  const deduplicatedErrors = deduplicateByGroup(errors, sortedRules);
  const deduplicatedWarnings = deduplicateByGroup(warnings, sortedRules);

  const fatalCount = deduplicatedErrors.filter(e => e.severity === 'FATAL').length;
  const warningCount = deduplicatedWarnings.length;

  return {
    valid: fatalCount === 0,
    errors: deduplicatedErrors,
    warnings: deduplicatedWarnings,
    fatalCount,
    warningCount,
  };
}

/**
 * Batch validation — validate multiple records against an agency's rules.
 */
export async function validateBatchForAgency(
  records: RecordToValidate[],
  agencyId: number
): Promise<{
  results: { index: number; record: RecordToValidate; result: ValidationResult }[];
  summary: {
    total: number;
    valid: number;
    invalid: number;
    warnings: number;
    errorsByField: Record<string, number>;
    errorsByCode: Record<string, number>;
    qualityWarnings: Array<{ field: string; ruleCode: string; message: string; severity: 'WARNING' }>;
  };
}> {
  // Pre-warm caches once for the batch
  await Promise.all([loadRules(agencyId), getAllValidCodeSets(agencyId)]);

  const results = await Promise.all(
    records.map(async (record, index) => ({
      index,
      record,
      result: await validateRecordForAgency(record, agencyId),
    }))
  );

  const errorsByField: Record<string, number> = {};
  const errorsByCode: Record<string, number> = {};

  for (const r of results) {
    for (const err of r.result.errors) {
      errorsByField[err.field] = (errorsByField[err.field] || 0) + 1;
      errorsByCode[err.code] = (errorsByCode[err.code] || 0) + 1;
    }
  }

  // Batch-level quality threshold checks
  const rules = await loadRules(agencyId);
  const qualityRules = rules.filter(r => r.rule_type === 'quality_threshold');
  const qualityWarnings: Array<{ field: string; ruleCode: string; message: string; severity: 'WARNING' }> = [];

  for (const rule of qualityRules) {
    const condition = rule.condition_json as any;
    if (!condition?.threshold_percent || !condition?.flagged_codes) continue;

    const flaggedCodes: string[] = condition.flagged_codes;
    const threshold: number = condition.threshold_percent;

    let flaggedCount = 0;
    let totalWithValue = 0;

    for (const r of results) {
      const value = r.record[rule.field_name];
      if (value && String(value).trim() !== '') {
        totalWithValue++;
        if (flaggedCodes.includes(String(value))) {
          flaggedCount++;
        }
      }
    }

    if (totalWithValue > 0) {
      const percent = (flaggedCount / totalWithValue) * 100;
      if (percent > threshold) {
        qualityWarnings.push({
          field: rule.field_name,
          ruleCode: rule.rule_code,
          message: `${rule.field_name}: ${percent.toFixed(1)}% of records (${flaggedCount}/${totalWithValue}) use unknown/uncollected codes, exceeding ${threshold}% threshold`,
          severity: 'WARNING',
        });
      }
    }
  }

  return {
    results,
    summary: {
      total: records.length,
      valid: results.filter(r => r.result.valid).length,
      invalid: results.filter(r => !r.result.valid).length,
      warnings: results.filter(r => r.result.warningCount > 0).length,
      errorsByField,
      errorsByCode,
      qualityWarnings,
    },
  };
}

// ============================================
// Rule Loading
// ============================================

async function loadRules(agencyId: number): Promise<DbRule[]> {
  const cached = ruleCache.get(agencyId);
  if (cached && cached.expires > Date.now()) {
    return cached.rules;
  }

  const rules = await validationRuleQueries.getActiveByAgency(agencyId) as DbRule[];

  ruleCache.set(agencyId, {
    rules,
    expires: Date.now() + RULE_CACHE_TTL_MS,
  });

  return rules;
}

/** Invalidate rule cache (call after admin edits rules) */
export function invalidateRuleCache(agencyId?: number): void {
  if (agencyId !== undefined) {
    ruleCache.delete(agencyId);
  } else {
    ruleCache.clear();
  }
}

// ============================================
// Error Group Deduplication
// ============================================

/**
 * Collapse errors that share an error_group into a single summary error.
 * The summary uses root_cause_message from the first rule in the group that fired.
 */
function deduplicateByGroup(
  errors: ValidationError[],
  rules: DbRule[]
): ValidationError[] {
  const ruleMap = new Map<string, DbRule>();
  for (const r of rules) ruleMap.set(r.rule_code, r);

  const grouped = new Map<string, ValidationError[]>();
  const ungrouped: ValidationError[] = [];

  for (const err of errors) {
    const rule = ruleMap.get(err.code);
    if (rule?.error_group) {
      const existing = grouped.get(rule.error_group) || [];
      existing.push(err);
      grouped.set(rule.error_group, existing);
    } else {
      ungrouped.push(err);
    }
  }

  const summaries: ValidationError[] = [];
  for (const [groupName, groupErrors] of Array.from(grouped.entries())) {
    if (groupErrors.length === 0) continue;
    const firstRule = rules.find(r => r.error_group === groupName && r.root_cause_message);
    const summaryMessage = firstRule?.root_cause_message
      || `${groupErrors.length} related errors in ${groupName}: ${groupErrors[0].message}`;

    summaries.push({
      ...groupErrors[0],
      message: summaryMessage,
      severity: groupErrors.some(e => e.severity === 'FATAL') ? 'FATAL' : groupErrors[0].severity,
    });
  }

  return [...ungrouped, ...summaries];
}

// ============================================
// Rule Executors
// ============================================

function executeRequiredFieldRule(
  rule: DbRule,
  record: RecordToValidate,
  messageType: string,
  errors: ValidationError[]
): void {
  const value = record[rule.field_name];
  if (!value || value.trim() === '') {
    const msg = rule.error_message_template.replace('{message_type}', messageType);
    errors.push({
      field: rule.field_name,
      segment: rule.segment || '',
      code: rule.rule_code,
      message: msg,
      severity: rule.severity,
      currentValue: value || null,
      suggestedFix: `Enter a valid ${rule.field_name.replace(/_/g, ' ')}`,
      ruleNumber: rule.rule_number ?? undefined,
    });
  }
}

function executeCodeTableRule(
  rule: DbRule,
  record: RecordToValidate,
  codeSets: Record<string, Set<string>>,
  codeTables: Record<string, { code: string; description: string }[]>,
  errors: ValidationError[]
): void {
  const value = record[rule.field_name];
  if (!value || value.trim() === '') return;

  const tableName = rule.code_table_name;
  if (!tableName) return;

  const validCodes = codeSets[tableName];
  if (!validCodes) return; // Table not found — skip

  if (!validCodes.has(value)) {
    const tableValues = codeTables[tableName] || [];
    const validCodesArr = Array.from(validCodes);
    const suggested = getSuggestedCode(value, tableValues);
    const msg = rule.error_message_template.replace('{value}', value);

    errors.push({
      field: rule.field_name,
      segment: rule.segment || '',
      code: rule.rule_code,
      message: msg,
      severity: rule.severity,
      currentValue: value,
      validValues: validCodesArr,
      suggestedFix: suggested
        ? `Did you mean "${suggested.code}" (${suggested.description})?`
        : `Must be one of: ${validCodesArr.slice(0, 5).join(', ')}${validCodesArr.length > 5 ? '...' : ''}`,
      ruleNumber: rule.rule_number ?? undefined,
    });
  }
}

function executeFormatRule(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const value = record[rule.field_name];
  if (!value || value.trim() === '') return;

  const trimmed = value.trim();
  const target = rule.severity === 'FATAL' ? errors : warnings;

  // Regex check
  if (rule.validation_regex) {
    const regex = new RegExp(rule.validation_regex);
    if (!regex.test(trimmed)) {
      target.push({
        field: rule.field_name,
        segment: rule.segment || '',
        code: rule.rule_code,
        message: rule.error_message_template,
        severity: rule.severity,
        currentValue: value,
        ruleNumber: rule.rule_number ?? undefined,
      });
      return; // Don't double-report
    }
  }

  // Length checks
  if (rule.min_length !== null && trimmed.length < rule.min_length) {
    target.push({
      field: rule.field_name,
      segment: rule.segment || '',
      code: rule.rule_code,
      message: rule.error_message_template,
      severity: rule.severity,
      currentValue: value,
      ruleNumber: rule.rule_number ?? undefined,
    });
    return;
  }

  if (rule.max_length !== null && trimmed.length > rule.max_length) {
    target.push({
      field: rule.field_name,
      segment: rule.segment || '',
      code: rule.rule_code,
      message: rule.error_message_template,
      severity: rule.severity,
      currentValue: value,
      ruleNumber: rule.rule_number ?? undefined,
    });
  }
}

function executeDateRule(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[]
): void {
  const value = record[rule.field_name];
  if (!value || value.trim() === '') return;

  const condition = rule.condition_json;
  if (!condition) return;

  const check = condition.check;

  if (check === 'valid_date') {
    const parsed = parseDate(value, condition.format);
    if (!parsed) {
      errors.push({
        field: rule.field_name,
        segment: rule.segment || '',
        code: rule.rule_code,
        message: rule.error_message_template,
        severity: rule.severity,
        currentValue: value,
        suggestedFix: `Enter date as ${condition.format || 'YYYYMMDD'}`,
        ruleNumber: rule.rule_number ?? undefined,
      });
    }
  }

  if (check === 'not_future') {
    const parsed = parseDate(value);
    if (parsed) {
      let compareDate: Date;
      if (condition.compare_to === 'recorded_date' && record.recorded_date) {
        compareDate = parseDate(record.recorded_date) || new Date();
      } else {
        compareDate = new Date();
      }
      compareDate.setHours(23, 59, 59, 999);

      if (parsed > compareDate) {
        errors.push({
          field: rule.field_name,
          segment: rule.segment || '',
          code: rule.rule_code,
          message: rule.error_message_template,
          severity: rule.severity,
          currentValue: value,
          ruleNumber: rule.rule_number ?? undefined,
        });
      }
    }
  }

  if (check === 'gte_field') {
    const parsed = parseDate(value);
    const compareValue = record[condition.compare_to];
    const compareParsed = compareValue ? parseDate(compareValue) : null;

    if (parsed && compareParsed && parsed < compareParsed) {
      errors.push({
        field: rule.field_name,
        segment: rule.segment || '',
        code: rule.rule_code,
        message: rule.error_message_template,
        severity: rule.severity,
        currentValue: value,
        ruleNumber: rule.rule_number ?? undefined,
      });
    }
  }
}

function executeCrossFieldRule(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const condition = rule.condition_json;
  if (!condition) return;

  const target = rule.severity === 'FATAL' ? errors : warnings;

  // Pattern: when field X has condition, then field Y must have condition
  if (condition.when && condition.then) {
    const when = condition.when;
    const then = condition.then;

    if (!evaluateCondition(when, record)) return;

    // "then" check
    if (then.must_be === 'not_empty') {
      const thenValue = record[then.field];
      if (!thenValue || thenValue.trim() === '') {
        target.push({
          field: rule.field_name,
          segment: rule.segment || '',
          code: rule.rule_code,
          message: rule.error_message_template,
          severity: rule.severity,
          currentValue: record[rule.field_name] || null,
          ruleNumber: rule.rule_number ?? undefined,
        });
      }
    }

    if (then.must_equal) {
      const thenValue = record[then.field];
      if (thenValue !== then.must_equal) {
        target.push({
          field: rule.field_name,
          segment: rule.segment || '',
          code: rule.rule_code,
          message: rule.error_message_template,
          severity: rule.severity,
          currentValue: record[rule.field_name] || null,
          ruleNumber: rule.rule_number ?? undefined,
        });
      }
    }

    // Age checks in "then" block
    if (then.check === 'age_lt' || then.check === 'age_gte') {
      const dobField = then.dob_field || 'dob';
      const dobValue = record[dobField];
      if (dobValue) {
        const dob = parseDate(dobValue);
        if (dob) {
          const age = calculateAge(dob);
          if (then.check === 'age_lt' && age >= then.age) {
            target.push({
              field: rule.field_name,
              segment: rule.segment || '',
              code: rule.rule_code,
              message: rule.error_message_template.replace('{value}', record[rule.field_name] || ''),
              severity: rule.severity,
              currentValue: record[rule.field_name] || null,
              ruleNumber: rule.rule_number ?? undefined,
            });
          }
          if (then.check === 'age_gte' && age < then.age) {
            target.push({
              field: rule.field_name,
              segment: rule.segment || '',
              code: rule.rule_code,
              message: rule.error_message_template.replace('{value}', record[rule.field_name] || ''),
              severity: rule.severity,
              currentValue: record[rule.field_name] || null,
              ruleNumber: rule.rule_number ?? undefined,
            });
          }
        }
      }
    }
  }

  // Pattern: multiple sub-rules (used for SMI/SED age checks)
  if (condition.rules && Array.isArray(condition.rules)) {
    for (const subRule of condition.rules) {
      if (evaluateCondition(subRule.when, record)) {
        const then = subRule.then;
        if (then.check === 'age_lt' || then.check === 'age_gte') {
          const dobField = then.dob_field || 'dob';
          const dobValue = record[dobField];
          if (dobValue) {
            const dob = parseDate(dobValue);
            if (dob) {
              const age = calculateAge(dob);
              if (then.check === 'age_lt' && age >= then.age) {
                target.push({
                  field: rule.field_name,
                  segment: rule.segment || '',
                  code: rule.rule_code,
                  message: rule.error_message_template,
                  severity: rule.severity,
                  currentValue: record[rule.field_name] || null,
                  ruleNumber: rule.rule_number ?? undefined,
                });
              }
              if (then.check === 'age_gte' && age < then.age) {
                target.push({
                  field: rule.field_name,
                  segment: rule.segment || '',
                  code: rule.rule_code,
                  message: rule.error_message_template,
                  severity: rule.severity,
                  currentValue: record[rule.field_name] || null,
                  ruleNumber: rule.rule_number ?? undefined,
                });
              }
            }
          }
        }
      }
    }
  }
}

function evaluateCondition(when: any, record: RecordToValidate): boolean {
  const fieldValue = record[when.field];

  if (when.is === 'not_empty') {
    return !!fieldValue && fieldValue.trim() !== '';
  }
  if (when.equals) {
    return fieldValue === when.equals;
  }
  if (when.in && Array.isArray(when.in)) {
    return !!fieldValue && when.in.includes(fieldValue);
  }
  if (when.not_in && Array.isArray(when.not_in)) {
    return !!fieldValue && !when.not_in.includes(fieldValue);
  }

  return false;
}

// ============================================
// Custom Validator Registry
// ============================================

type CustomValidatorFn = (
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
) => void;

const CUSTOM_VALIDATORS: Record<string, CustomValidatorFn> = {
  ssn_complex: validateSSNComplex,
  phone_pattern: validatePhonePattern,
  pregnant_gender: validatePregnantGender,
  smi_sed_age: validateSmiSedAge,
  drug_cascade_primary: validateDrugCascadePrimary,
  drug_cascade_secondary: validateDrugCascadeSecondary,
  drug_cascade_tertiary: validateDrugCascadeTertiary,
  arrests_range: validateArrestsRange,
  first_appt_after_assessment: validateFirstApptAfterAssessment,
  assessment_dates: validateAssessmentDates,
  assessment_actions: validateAssessmentActions,
  // V2.2 validators
  whodas_domain_score: validateWhodasDomainScore,
  housing_stability_range: validateHousingStabilityRange,
  crisis_timestamp_format: validateCrisisTimestampFormat,
  insurance_date_dob: validateInsuranceDateDob,
};

function executeCustomRule(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const key = rule.custom_validator_key;
  if (!key) return;

  const validator = CUSTOM_VALIDATORS[key];
  if (validator) {
    validator(rule, record, errors, warnings);
  } else {
    console.warn(`Unknown custom validator key: ${key} for rule ${rule.rule_code}`);
  }
}

// ============================================
// Custom Validators (complex logic that can't be expressed as data)
// ============================================

function validateSSNComplex(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[]
): void {
  if (!record.ssn || record.ssn.trim() === '') return;

  const cleanSSN = record.ssn.replace(/[-\s]/g, '');

  if (!/^\d{9}$/.test(cleanSSN)) {
    errors.push(makeError(rule, record.ssn, 'SSN must contain exactly 9 digits'));
    return;
  }

  const prefix = cleanSSN.substring(0, 3);
  if (prefix === '000' || prefix === '666' || parseInt(prefix) >= 900) {
    errors.push(makeError(rule, record.ssn, "SSN cannot start with '000', '666', or '900'-'999'"));
  }

  const middle = cleanSSN.substring(3, 5);
  const last = cleanSSN.substring(5, 9);
  if (middle === '00' || last === '0000') {
    errors.push(makeError(rule, record.ssn, "SSN cannot have '00' in 4th-5th positions or '0000' in last 4 positions"));
  }

  if (['000000000', '999999999', '123456789'].includes(cleanSSN)) {
    errors.push(makeError(rule, record.ssn, 'SSN is a known invalid pattern'));
  }
}

function validatePhonePattern(
  rule: DbRule,
  record: RecordToValidate,
  _errors: ValidationError[],
  warnings: ValidationError[]
): void {
  if (!record.phone || record.phone.trim() === '') return;

  const cleanPhone = record.phone.replace(/[\s\-\(\)]/g, '');

  if (/^0+$/.test(cleanPhone) || /^9+$/.test(cleanPhone) || cleanPhone === '1234567890') {
    warnings.push(makeError(rule, record.phone, "Phone number cannot be all 0's, 9's, or 1234567890"));
  }

  if (!/^\d{10}$/.test(cleanPhone)) {
    warnings.push(makeError(rule, record.phone, 'Phone number should be a valid 10 digit number'));
  }
}

function validatePregnantGender(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[]
): void {
  if (!record.pregnant) return;

  if (record.pregnant === '01A' && record.gender !== '02A') {
    errors.push(makeError(rule, record.pregnant, "Gender code must = '02A' if Pregnant Status = '01A'"));
  }

  if (record.gender === '01A' && record.pregnant !== '96A') {
    errors.push(makeError(rule, record.pregnant, 'If gender code is male then the valid value is 96A Not Applicable'));
  }
}

function validateSmiSedAge(
  rule: DbRule,
  record: RecordToValidate,
  _errors: ValidationError[],
  warnings: ValidationError[]
): void {
  if (!record.smi_sed || !record.dob) return;

  const dob = parseDate(record.dob);
  if (!dob) return;

  const age = calculateAge(dob);

  if ((record.smi_sed === '02A' || record.smi_sed === '03A') && age >= 18) {
    warnings.push(makeError(rule, record.smi_sed, 'If SMISEDAtRisk code is 02A or 03A, consumer must be less than 18 years old'));
  }

  if (record.smi_sed === '01A' && age < 18) {
    warnings.push(makeError(rule, record.smi_sed, 'If SMISEDAtRisk code is 01A, consumer must be 18 years old or older'));
  }

  if (record.smi_sed === '03A' && age >= 8) {
    warnings.push(makeError(rule, record.smi_sed, 'If SMISEDAtRisk code is 03A, the consumer must be less than 8 years old'));
  }
}

function validateDrugCascadePrimary(
  rule: DbRule,
  record: RecordToValidate,
  _errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const noDrugCodes = ['01A', '97A', '98A'];
  const naCodes = ['96A', '97A', '98A'];

  if (!record.primary_drug || !noDrugCodes.includes(record.primary_drug)) return;

  if (record.primary_drug_method && !naCodes.includes(record.primary_drug_method)) {
    warnings.push(makeError(rule, record.primary_drug_method, 'Primary Drug Method must be N/A, Unknown, or Not Collected when Primary Drug is None/Unknown/Not Collected'));
  }
  if (record.primary_drug_frequency && !naCodes.includes(record.primary_drug_frequency)) {
    warnings.push(makeError(rule, record.primary_drug_frequency, 'Primary Drug Frequency must be N/A, Unknown, or Not Collected when Primary Drug is None/Unknown/Not Collected'));
  }
  if (record.primary_drug_age_first_use && !naCodes.includes(record.primary_drug_age_first_use)) {
    warnings.push(makeError(rule, record.primary_drug_age_first_use, 'Primary Drug Age at First Use must be N/A, Unknown, or Not Collected when Primary Drug is None/Unknown/Not Collected'));
  }
  if (record.secondary_drug && !noDrugCodes.includes(record.secondary_drug)) {
    warnings.push(makeError(rule, record.secondary_drug, 'Secondary Drug must be None/Unknown/Not Collected when Primary Drug is None/Unknown/Not Collected'));
  }
}

function validateDrugCascadeSecondary(
  rule: DbRule,
  record: RecordToValidate,
  _errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const noDrugCodes = ['01A', '97A', '98A'];
  const naCodes = ['96A', '97A', '98A'];

  if (!record.secondary_drug || !noDrugCodes.includes(record.secondary_drug)) return;

  if (record.secondary_drug_method && !naCodes.includes(record.secondary_drug_method)) {
    warnings.push(makeError(rule, record.secondary_drug_method, 'Secondary Drug Method cascade violation'));
  }
  if (record.secondary_drug_frequency && !naCodes.includes(record.secondary_drug_frequency)) {
    warnings.push(makeError(rule, record.secondary_drug_frequency, 'Secondary Drug Frequency cascade violation'));
  }
  if (record.secondary_drug_age_first_use && !naCodes.includes(record.secondary_drug_age_first_use)) {
    warnings.push(makeError(rule, record.secondary_drug_age_first_use, 'Secondary Drug Age at First Use cascade violation'));
  }
  if (record.tertiary_drug && !noDrugCodes.includes(record.tertiary_drug)) {
    warnings.push(makeError(rule, record.tertiary_drug, 'Tertiary Drug must be None/Unknown/Not Collected when Secondary Drug is None/Unknown/Not Collected'));
  }
}

function validateDrugCascadeTertiary(
  rule: DbRule,
  record: RecordToValidate,
  _errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const noDrugCodes = ['01A', '97A', '98A'];
  const naCodes = ['96A', '97A', '98A'];

  if (!record.tertiary_drug || !noDrugCodes.includes(record.tertiary_drug)) return;

  if (record.tertiary_drug_method && !naCodes.includes(record.tertiary_drug_method)) {
    warnings.push(makeError(rule, record.tertiary_drug_method, 'Tertiary Drug Method cascade violation'));
  }
  if (record.tertiary_drug_frequency && !naCodes.includes(record.tertiary_drug_frequency)) {
    warnings.push(makeError(rule, record.tertiary_drug_frequency, 'Tertiary Drug Frequency cascade violation'));
  }
  if (record.tertiary_drug_age_first_use && !naCodes.includes(record.tertiary_drug_age_first_use)) {
    warnings.push(makeError(rule, record.tertiary_drug_age_first_use, 'Tertiary Drug Age at First Use cascade violation'));
  }
}

function validateArrestsRange(
  rule: DbRule,
  record: RecordToValidate,
  _errors: ValidationError[],
  warnings: ValidationError[]
): void {
  if (!record.arrests_prior_30_days || record.arrests_prior_30_days.trim() === '') return;

  const arrests = record.arrests_prior_30_days.trim();
  const validSpecialCodes = ['97A', '98A'];
  const numericArrest = parseInt(arrests, 10);

  if (!validSpecialCodes.includes(arrests) && (isNaN(numericArrest) || numericArrest < 0 || numericArrest > 31)) {
    warnings.push(makeError(rule, arrests, 'Number of Arrests value must be between 00 and 31 inclusive or 97A, 98A'));
  }
}

function validateFirstApptAfterAssessment(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[]
): void {
  if (!record.first_available_appointment || !record.assessment_date) return;

  const firstAppt = parseDate(record.first_available_appointment);
  const assessmentDate = parseDate(record.assessment_date);

  if (firstAppt && assessmentDate && firstAppt < assessmentDate) {
    errors.push(makeError(rule, record.first_available_appointment, 'First Available Appointment Date must be >= Assessment Date'));
  }
}

function validateAssessmentDates(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[]
): void {
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  for (let i = 1; i <= 12; i++) {
    const dateValue = record[`assessment_date_${i}`];
    if (!dateValue || dateValue.trim() === '') continue;

    const parsed = parseDate(dateValue);
    if (!parsed) {
      errors.push({
        field: `assessment_date_${i}`,
        segment: rule.segment || 'ZAA',
        code: `${rule.rule_code}-${i}`,
        message: `Assessment Date ${i} must be a valid date`,
        severity: 'FATAL',
        currentValue: dateValue,
        ruleNumber: rule.rule_number ?? undefined,
      });
    } else if (parsed > today) {
      errors.push({
        field: `assessment_date_${i}`,
        segment: rule.segment || 'ZAA',
        code: `${rule.rule_code}-${i}`,
        message: `Assessment Date ${i} cannot be a future date`,
        severity: 'FATAL',
        currentValue: dateValue,
        ruleNumber: rule.rule_number ?? undefined,
      });
    }
  }
}

function validateAssessmentActions(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[],
  warnings: ValidationError[]
): void {
  const validActions = ['A', 'C', 'D'];

  for (let i = 1; i <= 12; i++) {
    const actionValue = record[`assessment_action_${i}`];
    const assessmentValue = record[`assessment_value_${i}`];

    if (!actionValue || actionValue.trim() === '') continue;

    if (!validActions.includes(actionValue)) {
      errors.push({
        field: `assessment_action_${i}`,
        segment: rule.segment || 'ZAA',
        code: `${rule.rule_code}-${i}`,
        message: `Assessment Action ${i} must be A (Add), C (Change), or D (Delete)`,
        severity: 'FATAL',
        currentValue: actionValue,
        validValues: validActions,
        ruleNumber: rule.rule_number ?? undefined,
      });
    } else {
      if ((actionValue === 'A' || actionValue === 'C') && (!assessmentValue || assessmentValue.trim() === '')) {
        warnings.push({
          field: `assessment_value_${i}`,
          segment: rule.segment || 'ZAA',
          code: `${rule.rule_code}-${i}`,
          message: `Assessment Value ${i} is required when Assessment Action is Add or Change`,
          severity: 'WARNING',
          currentValue: assessmentValue || null,
          ruleNumber: rule.rule_number ?? undefined,
        });
      }
      if (actionValue === 'D' && assessmentValue && assessmentValue.trim() !== '') {
        warnings.push({
          field: `assessment_value_${i}`,
          segment: rule.segment || 'ZAA',
          code: `${rule.rule_code}-${i}`,
          message: `Assessment Value ${i} should be empty when Assessment Action is Delete`,
          severity: 'WARNING',
          currentValue: assessmentValue,
          ruleNumber: rule.rule_number ?? undefined,
        });
      }
    }
  }
}

// ============================================
// Helpers
// ============================================

function makeError(rule: DbRule, currentValue: string | null | undefined, detailMsg?: string): ValidationError {
  const msg = detailMsg
    ? rule.error_message_template.replace('{detail}', detailMsg)
    : rule.error_message_template;

  return {
    field: rule.field_name,
    segment: rule.segment || '',
    code: rule.rule_code,
    message: msg,
    severity: rule.severity,
    currentValue: currentValue || null,
    ruleNumber: rule.rule_number ?? undefined,
  };
}

function parseDate(dateStr: string, format?: string): Date | null {
  if (!dateStr) return null;

  // Handle MM/DD/YYYY format
  if (format === 'MM/DD/YYYY' || /^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
    const parts = dateStr.split('/');
    if (parts.length === 3) {
      const month = parseInt(parts[0], 10) - 1;
      const day = parseInt(parts[1], 10);
      const year = parseInt(parts[2], 10);
      const date = new Date(year, month, day);
      if (date.getFullYear() === year && date.getMonth() === month && date.getDate() === day) {
        return date;
      }
    }
  }

  // Handle YYYYMMDD format (DBHDS)
  if (/^\d{8}$/.test(dateStr)) {
    const year = parseInt(dateStr.substring(0, 4), 10);
    const month = parseInt(dateStr.substring(4, 6), 10) - 1;
    const day = parseInt(dateStr.substring(6, 8), 10);
    const date = new Date(year, month, day);
    if (date.getFullYear() === year && date.getMonth() === month && date.getDate() === day) {
      return date;
    }
  }

  // Try ISO format
  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) {
    return parsed;
  }

  return null;
}

function calculateAge(dob: Date): number {
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age;
}

function getSuggestedCode(
  value: string,
  options: { code: string; description: string }[]
): { code: string; description: string } | null {
  const lowerValue = value.toLowerCase().trim();

  for (const opt of options) {
    if (opt.description.toLowerCase() === lowerValue) return opt;
  }

  for (const opt of options) {
    if (opt.description.toLowerCase().includes(lowerValue) ||
        lowerValue.includes(opt.description.toLowerCase())) {
      return opt;
    }
  }

  return null;
}

// ============================================
// V2.2 Custom Validators
// ============================================

/** WHODAS domain scores: numeric 0-100 or '99A' (not collected) */
function validateWhodasDomainScore(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[]
): void {
  const value = record[rule.field_name];
  if (!value || value.trim() === '') return;
  if (value === '99A') return;
  const num = parseInt(value, 10);
  if (isNaN(num) || num < 0 || num > 100 || String(num) !== value.trim()) {
    errors.push(makeError(rule, value, `WHODAS domain score must be 0-100 (numeric) or 99A. Got: ${value}`));
  }
}

/** Housing stability: numeric 00-95 or 96A/97A/98A/99A */
function validateHousingStabilityRange(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[]
): void {
  const value = record[rule.field_name];
  if (!value || value.trim() === '') return;
  if (['96A', '97A', '98A', '99A'].includes(value)) return;
  const num = parseInt(value, 10);
  if (isNaN(num) || num < 0 || num > 95) {
    errors.push(makeError(rule, value, `Housing stability must be 00-95 (numeric) or 96A-99A. Got: ${value}`));
  }
}

/** Crisis referral timestamp: YYYYMMDDhhmmss format */
function validateCrisisTimestampFormat(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[]
): void {
  const value = record[rule.field_name];
  if (!value || value.trim() === '') return;
  if (!/^\d{14}$/.test(value)) {
    errors.push(makeError(rule, value, `Crisis referral timestamp must be YYYYMMDDhhmmss (14 digits). Got: ${value}`));
  }
}

/** Insurance plan effective date must be >= patient DOB */
function validateInsuranceDateDob(
  rule: DbRule,
  record: RecordToValidate,
  errors: ValidationError[]
): void {
  const effectiveDate = record[rule.field_name];
  const dob = record.dob;
  if (!effectiveDate || !dob) return;
  const effClean = effectiveDate.replace(/-/g, '');
  const dobClean = dob.replace(/-/g, '');
  if (effClean < dobClean) {
    errors.push(makeError(rule, effectiveDate, `Insurance effective date (${effectiveDate}) cannot be before date of birth (${dob})`));
  }
}
