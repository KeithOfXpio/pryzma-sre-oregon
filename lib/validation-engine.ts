// ROADS Validation Engine
// DB-driven validation for Oregon ROADS EDI v2
//
// Key difference from VA DBHDS: Oregon uses TRANSACTION-LEVEL validation
// (which segments are required for a treatment type) in addition to
// field-level validation within each segment.

import { validationRuleQueries, codeTableQueries } from './db';
import { TreatmentType, TREATMENT_SEGMENTS, SegmentType, ValidationError } from './types';

// ============================================
// Transaction-Level Validation
// ============================================

/**
 * Validates that all required segments are present for a given treatment type.
 */
export function validateTransactionSegments(
  treatmentType: TreatmentType,
  providedSegments: SegmentType[]
): ValidationError[] {
  const errors: ValidationError[] = [];
  const required = TREATMENT_SEGMENTS[treatmentType];

  if (!required) {
    errors.push({
      segment: 'CPD',
      field_number: 0,
      field_name: 'treatment_type',
      severity: 'error',
      rule_code: 'TX-TYPE',
      message: `Unknown treatment type: ${treatmentType}`,
    });
    return errors;
  }

  for (const seg of required) {
    if (!providedSegments.includes(seg)) {
      errors.push({
        segment: seg,
        field_number: 0,
        field_name: 'segment',
        severity: 'error',
        rule_code: `TX-SEG-${seg}`,
        message: `Missing required segment ${seg} for treatment type "${treatmentType}"`,
      });
    }
  }

  return errors;
}

// ============================================
// Field-Level Validation
// ============================================

/**
 * Validates a record (key-value map of field_name → value) against DB rules.
 */
export async function validateRecord(
  segment: SegmentType,
  record: Record<string, string | undefined>,
  treatmentType?: TreatmentType
): Promise<ValidationError[]> {
  const errors: ValidationError[] = [];

  // Load rules for this segment from DB
  const rules = await validationRuleQueries.getBySegment(segment);

  for (const rule of rules) {
    // Skip rules that don't apply to this treatment type
    if (rule.applies_to_treatment_types && treatmentType) {
      const applies = rule.applies_to_treatment_types as string[];
      if (applies.length > 0 && !applies.includes(treatmentType)) {
        continue;
      }
    }

    if (!rule.active) continue;

    const rawValue = record[rule.field_name];
    // Normalize: arrays → pipe-delimited string for validation
    const value = Array.isArray(rawValue) ? rawValue.join('|') : (rawValue != null ? String(rawValue) : '');

    // Required field check
    if (rule.rule_type === 'required') {
      if (!value || value.trim() === '') {
        errors.push({
          segment,
          field_number: rule.field_number,
          field_name: rule.field_name,
          severity: rule.severity,
          rule_code: `${segment}-${rule.field_number}-REQ`,
          message: rule.error_message_template || `${rule.field_name} is required`,
          value,
        });
      }
      continue;
    }

    // Skip further validation if field is empty (and not required)
    if (!value || String(value).trim() === '') continue;

    // Format/regex validation
    if (rule.rule_type === 'format' && rule.validation_regex) {
      const regex = new RegExp(rule.validation_regex);
      if (!regex.test(value)) {
        errors.push({
          segment,
          field_number: rule.field_number,
          field_name: rule.field_name,
          severity: rule.severity,
          rule_code: `${segment}-${rule.field_number}-FMT`,
          message: rule.error_message_template || `${rule.field_name} format is invalid`,
          value,
        });
      }
    }

    // Length validation
    if (rule.rule_type === 'length') {
      if (rule.min_length && value.length < rule.min_length) {
        errors.push({
          segment,
          field_number: rule.field_number,
          field_name: rule.field_name,
          severity: rule.severity,
          rule_code: `${segment}-${rule.field_number}-LEN`,
          message: `${rule.field_name} must be at least ${rule.min_length} characters`,
          value,
        });
      }
      if (rule.max_length && value.length > rule.max_length) {
        errors.push({
          segment,
          field_number: rule.field_number,
          field_name: rule.field_name,
          severity: rule.severity,
          rule_code: `${segment}-${rule.field_number}-LEN`,
          message: `${rule.field_name} must be at most ${rule.max_length} characters`,
          value,
        });
      }
    }

    // Code table validation
    if (rule.rule_type === 'code_table' && rule.code_table_name) {
      const validCodes = await codeTableQueries.getTable(rule.code_table_name);
      const codeSet = new Set(validCodes.map((c: { code: string }) => c.code));

      // Handle multi-value fields (pipe-delimited)
      const values = value.includes('|') ? value.split('|') : [value];
      for (const v of values) {
        const trimmed = v.trim();
        if (trimmed && !codeSet.has(trimmed)) {
          errors.push({
            segment,
            field_number: rule.field_number,
            field_name: rule.field_name,
            severity: rule.severity,
            rule_code: `${segment}-${rule.field_number}-CODE`,
            message: `${rule.field_name} value "${trimmed}" is not a valid ${rule.code_table_name} code`,
            value: trimmed,
          });
        }
      }
    }

    // Date validation
    if (rule.rule_type === 'date') {
      if (!/^\d{8}$/.test(value)) {
        errors.push({
          segment,
          field_number: rule.field_number,
          field_name: rule.field_name,
          severity: rule.severity,
          rule_code: `${segment}-${rule.field_number}-DATE`,
          message: `${rule.field_name} must be in CCYYMMDD format`,
          value,
        });
      } else {
        const year = parseInt(value.substring(0, 4));
        const month = parseInt(value.substring(4, 6));
        const day = parseInt(value.substring(6, 8));
        const date = new Date(year, month - 1, day);
        if (
          date.getFullYear() !== year ||
          date.getMonth() !== month - 1 ||
          date.getDate() !== day
        ) {
          errors.push({
            segment,
            field_number: rule.field_number,
            field_name: rule.field_name,
            severity: rule.severity,
            rule_code: `${segment}-${rule.field_number}-DATE`,
            message: `${rule.field_name} is not a valid date`,
            value,
          });
        }
      }
    }

    // Conditional validation (JSON-based rules)
    if (rule.rule_type === 'conditional' && rule.condition_json) {
      const condition = rule.condition_json as {
        when_field: string;
        when_value: string | string[];
        then_required?: boolean;
        then_empty?: boolean;
      };

      const conditionValue = record[condition.when_field];
      const matches = Array.isArray(condition.when_value)
        ? condition.when_value.includes(conditionValue || '')
        : conditionValue === condition.when_value;

      if (matches) {
        if (condition.then_required && (!value || value.trim() === '')) {
          errors.push({
            segment,
            field_number: rule.field_number,
            field_name: rule.field_name,
            severity: rule.severity,
            rule_code: `${segment}-${rule.field_number}-COND`,
            message: rule.error_message_template || `${rule.field_name} is required when ${condition.when_field} is ${conditionValue}`,
            value,
          });
        }
        if (condition.then_empty && value && value.trim() !== '') {
          errors.push({
            segment,
            field_number: rule.field_number,
            field_name: rule.field_name,
            severity: rule.severity,
            rule_code: `${segment}-${rule.field_number}-COND`,
            message: rule.error_message_template || `${rule.field_name} must be empty when ${condition.when_field} is ${conditionValue}`,
            value,
          });
        }
      }
    }
  }

  return errors;
}
