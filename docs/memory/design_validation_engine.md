---
name: Validation Engine Design
description: DB-driven validation — rule types, execution order, dependency checking, deduplication, custom validators — reference when adding validation rules or modifying the engine
type: reference
---

## Overview

**File:** `lib/validation-engine-db.ts` (~38KB)

The validation engine is entirely database-driven. Rules live in the `validation_rules` table, scoped by `agency_id`. No hardcoded validation logic in route handlers.

## Entry Points

```typescript
// Single record
async function validateRecordForAgency(
  record: RecordToValidate,
  agencyId: number
): Promise<ValidationResult>

// Batch (all records for an agency)
async function validateBatchForAgency(
  records: RecordToValidate[],
  agencyId: number
): Promise<BatchValidationResult>
```

**ValidationResult:**
```typescript
{
  valid: boolean,           // true only if fatalCount === 0
  errors: ValidationError[],    // FATAL + other severity
  warnings: ValidationError[],  // WARNING severity only
  fatalCount: number,
  warningCount: number,
}
```

## Rule Types

| Type | What It Checks |
|------|---------------|
| `required_field` | Field presence (not null, not empty string) |
| `code_table` | Value is a valid member of an agency code table |
| `format` | Regex match, min/max length constraints |
| `date` | Date parsing, future date checks, cross-field date comparisons |
| `cross_field` | Conditional logic (e.g., admission_date ≤ discharge_date) |
| `custom` | Plugin architecture — delegates to named custom validator functions |
| `quality_threshold` | Batch-level aggregates (e.g., % of records with "97A" Unknown codes) |

## Execution Model

### 1. Load Rules + Code Tables (Parallel, Cached)
```typescript
const [rules, codeSets] = await Promise.all([
  loadRules(agencyId),           // 5-min TTL cache
  getAllValidCodeSets(agencyId),  // 5-min TTL cache
]);
```

### 2. Sort by Execution Order
```typescript
const sortedRules = [...rules].sort((a, b) =>
  (a.execution_order ?? 100) - (b.execution_order ?? 100)
);
```
Rules with lower `execution_order` run first. Default is 100 if not set.

### 3. Dependency Checking
```typescript
const failedRules = new Set<string>();

for (const rule of sortedRules) {
  // Skip if a rule this depends on already failed
  if (rule.depends_on_rule && failedRules.has(rule.depends_on_rule)) continue;

  // Skip if rule doesn't apply to this message type (A01/A03/A05/A08)
  if (rule.applies_to_message_types?.length > 0 &&
      !rule.applies_to_message_types.includes(messageType)) continue;

  // Execute rule...
  if (errorsIncreased) failedRules.add(rule.rule_code);
}
```

**Why dependency checking matters:** If a `required_field` rule for `dob` fails, downstream rules that depend on `dob` being present (like date format checks) are skipped — avoids cascading false errors.

### 4. Error Deduplication
Errors with the same `error_group` field are collapsed into a single summary entry using `root_cause_message`. Prevents noisy output when one root cause triggers multiple related rules.

## RecordToValidate Field Keys

**Critical:** The validation engine does `record[rule.field_name]`. The `field_name` in the DB rule must match the **SHORT validation_key** from `field_catalog`, NOT the canonical DB column name.

| DB Column (canonical) | validation_key (SHORT) | Used in rules as `field_name` |
|----------------------|----------------------|-------------------------------|
| `date_of_birth` | `dob` | `dob` |
| `gender_code` | `gender` | `gender` |
| `race_code` | `race` | `race` |
| `hispanic_origin_code` | `hispanic_origin` | `hispanic_origin` |
| `zip_code` | `zip` | `zip` |
| `referral_source_code` | `referral_source` | `referral_source` |
| `employment_status` | `employment` | `employment` |
| `drug_type_primary` | `primary_drug` | `primary_drug` |
| `smi_sed_status` | `smi_sed` | `smi_sed` |
| `pregnant_status` | `pregnant` | `pregnant` |

### How Records Are Built
- **From extract API payload:** `buildValidationRecordFromExtract()` in `lib/field-metadata.ts`
- **From DB rows (pipeline/preflight):** `buildValidationRecord()` in `lib/field-metadata.ts`
- Both use `field_catalog.validation_key` to produce the SHORT keys

## Custom Validators

12 custom validators referenced by `custom_validator_key` in rules. These handle logic too complex for declarative rules (e.g., cross-field date ranges, conditional requirements based on message type).

## Cache Invalidation

```typescript
invalidateRuleCache(agencyId?)  // Clear specific agency or all
```

Called when admin updates rules. Also available: `getCacheStats()` for monitoring hit/miss rates.

## Adding a New Validated Field

Data-only change — no code deploy needed:
1. INSERT row in `field_catalog` with `validation_key` set
2. INSERT row in `validation_rules` with `field_name` matching the `validation_key`
3. Optionally add `ehr_field_mappings` and `agency_field_mappings` rows
4. Call `invalidateRuleCache()` to pick up new rules
