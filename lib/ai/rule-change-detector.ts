/**
 * Rule Change Detector
 * Handles the application of detected rule changes to the validation engine
 * Only applies engine_fixable changes after admin approval
 */

import fs from 'fs';
import path from 'path';
import { DetectedChange } from './document-analyzer';

// =============================================================================
// Types
// =============================================================================

export interface ApplyChangeResult {
  success: boolean;
  changeId: string;
  field: string;
  action: 'added_code' | 'removed_code' | 'updated_code' | 'updated_rule' | 'skipped' | 'failed';
  details: string;
  error?: string;
}

export interface ApplyChangesResult {
  success: boolean;
  applied: ApplyChangeResult[];
  skipped: ApplyChangeResult[];
  failed: ApplyChangeResult[];
  summary: string;
}

export interface CodeTableUpdate {
  lookupName: string;
  action: 'add' | 'remove' | 'update';
  code: string;
  description?: string;
}

// =============================================================================
// Lookup Table Mapping
// =============================================================================

const FIELD_TO_LOOKUP_VAR: Record<string, string> = {
  gender: 'genderOptions',
  race: 'raceOptions',
  hispanic_origin: 'hispanicOptions',
  military_status: 'militaryStatusOptions',
  patient_class: 'patientClassOptions',
  referral_source: 'referralSourceOptions',
  discharge_status: 'dischargeStatusOptions',
  type_of_residence: 'typeOfResidenceOptions',
  school_attendance: 'schoolAttendanceOptions',
  education: 'educationOptions',
  employment: 'employmentOptions',
  prior_episodes: 'priorEpisodesOptions',
  drug_type: 'drugTypeOptions',
  drug_type_primary: 'drugTypeOptions',
  drug_type_secondary: 'drugTypeOptions',
  drug_type_tertiary: 'drugTypeOptions',
  method_of_use: 'methodOfUseOptions',
  frequency_of_use: 'frequencyOfUseOptions',
  age_first_use: 'ageFirstUseOptions',
  smi_sed: 'smiSedOptions',
  gender_identity: 'genderIdentityOptions',
  insurance_type: 'insuranceTypeOptions',
  social_connectedness: 'socialConnectednessOptions',
  client_transaction_type: 'clientTransactionTypeOptions',
  discharge_client_transaction_type: 'dischargeClientTransactionTypeOptions',
  transaction_type: 'transactionTypeOptions',
  service_modality: 'serviceModalityOptions',
};

// =============================================================================
// Change Application
// =============================================================================

/**
 * Apply approved changes to the validation engine
 * Only processes engine_fixable changes
 */
export async function applyApprovedChanges(
  changes: DetectedChange[]
): Promise<ApplyChangesResult> {
  const applied: ApplyChangeResult[] = [];
  const skipped: ApplyChangeResult[] = [];
  const failed: ApplyChangeResult[] = [];

  for (const change of changes) {
    const changeId = `${change.field}-${change.changeType}`;

    // Only apply engine_fixable changes
    if (change.category !== 'engine_fixable') {
      skipped.push({
        success: true,
        changeId,
        field: change.field,
        action: 'skipped',
        details: `Change category is ${change.category}, not engine_fixable`,
      });
      continue;
    }

    try {
      const result = await applySingleChange(change);
      if (result.success) {
        applied.push(result);
      } else {
        failed.push(result);
      }
    } catch (error) {
      failed.push({
        success: false,
        changeId,
        field: change.field,
        action: 'failed',
        details: `Exception during apply`,
        error: String(error),
      });
    }
  }

  const totalApplied = applied.length;
  const totalFailed = failed.length;
  const totalSkipped = skipped.length;

  return {
    success: totalFailed === 0,
    applied,
    skipped,
    failed,
    summary: `Applied ${totalApplied}, skipped ${totalSkipped}, failed ${totalFailed}`,
  };
}

/**
 * Apply a single change to the appropriate file
 */
async function applySingleChange(change: DetectedChange): Promise<ApplyChangeResult> {
  const changeId = `${change.field}-${change.changeType}`;

  switch (change.changeType) {
    case 'new_code':
      return applyNewCode(change);

    case 'removed_code':
      return applyRemovedCode(change);

    case 'modified_code':
      return applyModifiedCode(change);

    case 'modified_rule':
    case 'format_change':
      // These require manual review even if engine_fixable
      return {
        success: true,
        changeId,
        field: change.field,
        action: 'skipped',
        details: `${change.changeType} changes require manual code review`,
      };

    default:
      return {
        success: true,
        changeId,
        field: change.field,
        action: 'skipped',
        details: `Change type ${change.changeType} not auto-applicable`,
      };
  }
}

/**
 * Add a new code to a lookup table
 */
async function applyNewCode(change: DetectedChange): Promise<ApplyChangeResult> {
  const changeId = `${change.field}-new_code`;
  const lookupVarName = FIELD_TO_LOOKUP_VAR[change.field] || FIELD_TO_LOOKUP_VAR[change.affectedLookup || ''];

  if (!lookupVarName) {
    return {
      success: false,
      changeId,
      field: change.field,
      action: 'failed',
      details: `Unknown field/lookup: ${change.field}`,
    };
  }

  if (!change.newValue) {
    return {
      success: false,
      changeId,
      field: change.field,
      action: 'failed',
      details: `No new value provided for new_code change`,
    };
  }

  // Parse the new code (format: "CODE - Description" or just "CODE")
  const parts = change.newValue.split(' - ');
  const code = parts[0].trim();
  const description = parts[1]?.trim() || change.description;

  try {
    await addCodeToLookup(lookupVarName, code, description);
    return {
      success: true,
      changeId,
      field: change.field,
      action: 'added_code',
      details: `Added code ${code} to ${lookupVarName}`,
    };
  } catch (error) {
    return {
      success: false,
      changeId,
      field: change.field,
      action: 'failed',
      details: `Failed to add code`,
      error: String(error),
    };
  }
}

/**
 * Remove a code from a lookup table
 */
async function applyRemovedCode(change: DetectedChange): Promise<ApplyChangeResult> {
  const changeId = `${change.field}-removed_code`;
  const lookupVarName = FIELD_TO_LOOKUP_VAR[change.field] || FIELD_TO_LOOKUP_VAR[change.affectedLookup || ''];

  if (!lookupVarName) {
    return {
      success: false,
      changeId,
      field: change.field,
      action: 'failed',
      details: `Unknown field/lookup: ${change.field}`,
    };
  }

  if (!change.oldValue) {
    return {
      success: false,
      changeId,
      field: change.field,
      action: 'failed',
      details: `No old value provided for removed_code change`,
    };
  }

  const code = change.oldValue.split(' - ')[0].trim();

  try {
    await removeCodeFromLookup(lookupVarName, code);
    return {
      success: true,
      changeId,
      field: change.field,
      action: 'removed_code',
      details: `Removed code ${code} from ${lookupVarName}`,
    };
  } catch (error) {
    return {
      success: false,
      changeId,
      field: change.field,
      action: 'failed',
      details: `Failed to remove code`,
      error: String(error),
    };
  }
}

/**
 * Update a code description in a lookup table
 */
async function applyModifiedCode(change: DetectedChange): Promise<ApplyChangeResult> {
  const changeId = `${change.field}-modified_code`;
  const lookupVarName = FIELD_TO_LOOKUP_VAR[change.field] || FIELD_TO_LOOKUP_VAR[change.affectedLookup || ''];

  if (!lookupVarName) {
    return {
      success: false,
      changeId,
      field: change.field,
      action: 'failed',
      details: `Unknown field/lookup: ${change.field}`,
    };
  }

  if (!change.newValue) {
    return {
      success: false,
      changeId,
      field: change.field,
      action: 'failed',
      details: `No new value provided for modified_code change`,
    };
  }

  const parts = change.newValue.split(' - ');
  const code = parts[0].trim();
  const newDescription = parts[1]?.trim() || change.description;

  try {
    await updateCodeInLookup(lookupVarName, code, newDescription);
    return {
      success: true,
      changeId,
      field: change.field,
      action: 'updated_code',
      details: `Updated code ${code} description in ${lookupVarName}`,
    };
  } catch (error) {
    return {
      success: false,
      changeId,
      field: change.field,
      action: 'failed',
      details: `Failed to update code`,
      error: String(error),
    };
  }
}

// =============================================================================
// File Manipulation (LEGACY — writes to source files, disabled in production)
// In production containers the filesystem is read-only. Rule changes should go
// through the database (validation_rules + agency_code_values tables) instead.
// =============================================================================

const LOOKUPS_FILE = process.env.NODE_ENV === 'production'
  ? '' // Disabled in production — container filesystem is read-only
  : path.join(process.cwd(), 'lib', 'lookups.ts');

/**
 * Add a new code to a lookup array in lookups.ts
 */
async function addCodeToLookup(
  lookupVarName: string,
  code: string,
  description: string
): Promise<void> {
  if (!LOOKUPS_FILE) {
    console.warn(`[rule-change-detector] Skipping file write in production — would add ${code} to ${lookupVarName}. Use DB migration instead.`);
    return;
  }
  const content = fs.readFileSync(LOOKUPS_FILE, 'utf-8');

  // Find the lookup array
  const regex = new RegExp(
    `(export const ${lookupVarName}: LookupOption\\[\\] = \\[)([\\s\\S]*?)(\\];)`,
    'm'
  );

  const match = content.match(regex);
  if (!match) {
    throw new Error(`Could not find ${lookupVarName} in lookups.ts`);
  }

  // Check if code already exists
  if (match[2].includes(`code: '${code}'`)) {
    throw new Error(`Code ${code} already exists in ${lookupVarName}`);
  }

  // Find the last entry and add after it
  const arrayContent = match[2];
  const lastEntryMatch = arrayContent.lastIndexOf('}');
  if (lastEntryMatch === -1) {
    throw new Error(`Could not parse ${lookupVarName} array structure`);
  }

  // Insert new entry before the closing bracket
  const newEntry = `\n  { code: '${code}', description: '${description}' },`;
  const newArrayContent =
    arrayContent.substring(0, lastEntryMatch + 1) +
    ',' +
    newEntry +
    arrayContent.substring(lastEntryMatch + 1);

  const newContent = content.replace(regex, `$1${newArrayContent}$3`);

  // Write back
  fs.writeFileSync(LOOKUPS_FILE, newContent, 'utf-8');
}

/**
 * Remove a code from a lookup array in lookups.ts
 */
async function removeCodeFromLookup(
  lookupVarName: string,
  code: string
): Promise<void> {
  if (!LOOKUPS_FILE) {
    console.warn(`[rule-change-detector] Skipping file write in production — would remove ${code} from ${lookupVarName}`);
    return;
  }
  const content = fs.readFileSync(LOOKUPS_FILE, 'utf-8');

  // Find and remove the code entry
  const entryRegex = new RegExp(
    `\\s*\\{\\s*code:\\s*'${code}'[^}]*\\},?`,
    'g'
  );

  if (!entryRegex.test(content)) {
    throw new Error(`Code ${code} not found in ${lookupVarName}`);
  }

  const newContent = content.replace(entryRegex, '');

  // Clean up any double commas or trailing commas before ]
  const cleanedContent = newContent
    .replace(/,\s*,/g, ',')
    .replace(/,\s*\]/g, '\n]');

  fs.writeFileSync(LOOKUPS_FILE, cleanedContent, 'utf-8');
}

/**
 * Update a code's description in lookups.ts
 */
async function updateCodeInLookup(
  lookupVarName: string,
  code: string,
  newDescription: string
): Promise<void> {
  if (!LOOKUPS_FILE) {
    console.warn(`[rule-change-detector] Skipping file write in production — would update ${code} in ${lookupVarName}`);
    return;
  }
  const content = fs.readFileSync(LOOKUPS_FILE, 'utf-8');

  // Find and update the code entry
  const entryRegex = new RegExp(
    `(\\{\\s*code:\\s*'${code}',\\s*description:\\s*')([^']*)(')`,
    'g'
  );

  if (!entryRegex.test(content)) {
    throw new Error(`Code ${code} not found`);
  }

  const newContent = content.replace(entryRegex, `$1${newDescription}$3`);

  fs.writeFileSync(LOOKUPS_FILE, newContent, 'utf-8');
}

// =============================================================================
// Validation
// =============================================================================

/**
 * Validate that a change can be safely applied
 */
export function validateChange(change: DetectedChange): {
  valid: boolean;
  reason?: string;
} {
  // Only engine_fixable changes can be auto-applied
  if (change.category !== 'engine_fixable') {
    return {
      valid: false,
      reason: `Change category ${change.category} cannot be auto-applied`,
    };
  }

  // Must have a known field mapping
  const lookupVarName = FIELD_TO_LOOKUP_VAR[change.field] || FIELD_TO_LOOKUP_VAR[change.affectedLookup || ''];
  if (!lookupVarName && ['new_code', 'removed_code', 'modified_code'].includes(change.changeType)) {
    return {
      valid: false,
      reason: `Unknown field: ${change.field}`,
    };
  }

  // For new_code, must have newValue
  if (change.changeType === 'new_code' && !change.newValue) {
    return {
      valid: false,
      reason: 'new_code change missing newValue',
    };
  }

  // For removed_code, must have oldValue
  if (change.changeType === 'removed_code' && !change.oldValue) {
    return {
      valid: false,
      reason: 'removed_code change missing oldValue',
    };
  }

  // Confidence threshold
  if (change.confidence < 0.7) {
    return {
      valid: false,
      reason: `Confidence ${change.confidence} below threshold 0.7`,
    };
  }

  return { valid: true };
}

/**
 * Generate a preview of what applying a change would do
 */
export function previewChange(change: DetectedChange): string {
  const lookupVarName = FIELD_TO_LOOKUP_VAR[change.field] || FIELD_TO_LOOKUP_VAR[change.affectedLookup || ''] || 'unknown';

  switch (change.changeType) {
    case 'new_code':
      return `Add "${change.newValue}" to ${lookupVarName}`;
    case 'removed_code':
      return `Remove "${change.oldValue}" from ${lookupVarName}`;
    case 'modified_code':
      return `Update "${change.oldValue}" → "${change.newValue}" in ${lookupVarName}`;
    case 'modified_rule':
      return `Manual: Update validation rule for ${change.field}`;
    case 'new_field':
      return `NextGen: Add new field ${change.field} to data collection`;
    default:
      return `${change.changeType}: ${change.description}`;
  }
}
