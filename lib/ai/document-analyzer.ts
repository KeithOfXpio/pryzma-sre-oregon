/**
 * AI Document Analyzer
 * Analyzes uploaded DBHDS specification documents to detect rule changes
 * Classifies changes as engine-fixable vs NextGen-required
 */

import { getClaudeClient } from './claude-client';
import { getAllCodeTablesForAgency } from '../db-lookups';

// =============================================================================
// Types
// =============================================================================

export type ChangeType =
  | 'new_code'        // New code added to a lookup table
  | 'removed_code'    // Code removed from a lookup table
  | 'modified_code'   // Code description changed
  | 'modified_rule'   // Validation rule logic changed
  | 'new_field'       // New field required (needs NextGen)
  | 'removed_field'   // Field no longer required
  | 'format_change'   // Format/length requirement changed
  | 'documentation'   // Clarification, no rule impact
  | 'other';

export type ChangeCategory =
  | 'engine_fixable'      // Can be auto-applied to validation engine
  | 'nextgen_required'    // Requires NextGen EHR changes
  | 'documentation_only'; // No action needed

export interface DetectedChange {
  changeType: ChangeType;
  category: ChangeCategory;
  field: string;              // e.g., 'gender', 'drug_type_primary'
  segment: string;            // e.g., 'PID', 'ZAA'
  segmentField: string;       // e.g., 'PID-8', 'ZAA-6'
  oldValue: string | null;
  newValue: string | null;
  description: string;
  technicalImpact: string;
  confidence: number;         // 0-1, how confident AI is about this change
  affectedLookup?: string;    // Which lookup table is affected
  ruleNumber?: number;        // DBHDS rule number if applicable
}

export interface DocumentAnalysisResult {
  success: boolean;
  documentTitle: string;
  documentVersion: string | null;
  changes: DetectedChange[];
  summary: string;
  totalChanges: number;
  engineFixableCount: number;
  nextgenRequiredCount: number;
  documentationOnlyCount: number;
  confidence: number;         // Overall confidence in analysis
  tokensUsed: number;
  error?: string;
}

export interface CurrentRuleSet {
  lookupTables: Record<string, { segment: string; fieldNum: string; codes: Array<{ code: string; description: string }> }>;
  requiredFields: Record<string, string[]>; // message_type -> required fields
  validationRules: Array<{ ruleNum: number; field: string; description: string }>;
}

// =============================================================================
// Extract current rules from codebase
// =============================================================================

// Static segment/field metadata for each code table (DB stores codes, not HL7 positions)
const CODE_TABLE_META: Record<string, { segment: string; fieldNum: string }> = {
  gender:            { segment: 'PID', fieldNum: '8' },
  race:              { segment: 'PID', fieldNum: '10' },
  hispanic_origin:   { segment: 'PID', fieldNum: '22' },
  military_status:   { segment: 'PID', fieldNum: '27' },
  patient_class:     { segment: 'PV1', fieldNum: '2' },
  referral_source:   { segment: 'PV1', fieldNum: '18' },
  discharge_status:  { segment: 'PV1', fieldNum: '36' },
  type_of_residence: { segment: 'ZAA', fieldNum: '1' },
  school_attendance: { segment: 'ZAA', fieldNum: '2' },
  education:         { segment: 'ZAA', fieldNum: '3' },
  employment:        { segment: 'ZAA', fieldNum: '4' },
  prior_episodes:    { segment: 'ZAA', fieldNum: '5' },
  drug_type:         { segment: 'ZAA', fieldNum: '6' },
  method_of_use:     { segment: 'ZAA', fieldNum: '7' },
  frequency_of_use:  { segment: 'ZAA', fieldNum: '8' },
  age_first_use:     { segment: 'ZAA', fieldNum: '9' },
  smi_sed:           { segment: 'ZAA', fieldNum: '20' },
  gender_identity:   { segment: 'ZAA', fieldNum: '28' },
  insurance_type:    { segment: 'IN1', fieldNum: '15' },
};

/**
 * Extract current validation rules from the database for a given agency
 */
export async function extractCurrentRules(agencyId: number): Promise<CurrentRuleSet> {
  // Load all code tables for this agency from DB (cached)
  const dbTables = await getAllCodeTablesForAgency(agencyId);

  const lookupTables: CurrentRuleSet['lookupTables'] = {};
  for (const [tableName, meta] of Object.entries(CODE_TABLE_META)) {
    const codes = dbTables[tableName] || [];
    lookupTables[tableName] = {
      segment: meta.segment,
      fieldNum: meta.fieldNum,
      codes: codes.map(o => ({ code: o.code, description: o.description })),
    };
  }

  // Required fields by message type
  const requiredFields: CurrentRuleSet['requiredFields'] = {
    A01: ['consumer_id', 'first_name', 'last_name', 'dob', 'gender', 'admission_date'],
    A03: ['consumer_id', 'first_name', 'last_name', 'dob', 'discharge_date', 'discharge_status'],
    A08: ['consumer_id', 'first_name', 'last_name', 'dob'],
  };

  // Key validation rules
  const validationRules = [
    { ruleNum: 13, field: 'gender', description: 'Gender must be valid agency code' },
    { ruleNum: 14, field: 'gender_identity', description: 'Gender Identity must be valid code if provided' },
    { ruleNum: 15, field: 'race', description: 'Race must be valid agency code' },
    { ruleNum: 16, field: 'hispanic_origin', description: 'Hispanic Origin must be valid code' },
    { ruleNum: 18, field: 'pregnant', description: 'Pregnant status only valid for females' },
    { ruleNum: 19, field: 'military_status', description: 'Military status must be valid code' },
    { ruleNum: 20, field: 'type_of_residence', description: 'Type of Residence required' },
    { ruleNum: 27, field: 'drug_type_primary', description: 'Primary drug type required for substance abuse admissions' },
    { ruleNum: 41, field: 'smi_sed', description: 'SMI/SED status has age-based requirements' },
    { ruleNum: 48, field: 'discharge_status', description: 'Discharge status required for discharge messages' },
  ];

  return { lookupTables, requiredFields, validationRules };
}

// =============================================================================
// Document Analysis
// =============================================================================

const DOCUMENT_ANALYZER_PROMPT = `You are an expert at analyzing Virginia DBHDS (Department of Behavioral Health and Developmental Services) specification documents.

Your task is to compare a NEW document against the CURRENT validation rules and identify ALL changes.

## DBHDS REPORTING REQUIREMENTS REFERENCE

### Message Types:
- **A01** - Admit/Visit Notification (New admission or start of service episode)
- **A03** - Discharge/End Visit (End of service episode, requires discharge status)
- **A05** - Pre-Admit (V2.1 NEW: Preadmission screening, triggers ZBB segment)
- **A08** - Update Patient Information (Demographics or clinical update)

### HL7 Segments Required:
- **MSH** - Message Header (Sender, receiver, message type, timestamps)
- **EVN** - Event Type (Event date/time, event type code)
- **PID** - Patient Identification (Demographics: name, DOB, gender, race, SSN, address)
- **PV1** - Patient Visit (Visit info: patient class, admission date, discharge status)
- **ZAA** - DBHDS Behavioral Health Custom (52 fields: substance use, employment, residence, SMI/SED)
- **ZBB** - V2.1 NEW: Preadmission Screening (16 fields: screening status, risk assessment, disposition)
- **DG1** - Diagnosis (ICD-10 codes, diagnosis type - V2.1 requires DG1-6)
- **IN1** - Insurance (Coverage type, Medicaid ID, payer info)

### Validation (70+ Business Rules):
- Required field validation per message type
- Code table lookups (20+ tables)
- Cross-field logic checks (e.g., pregnant only for females)
- Date range validation (admission before discharge)
- Format validation (SSN pattern, Medicaid ID format)
- Age-based rules (SMI for adults, SED for children)

### V2.1 Specification Changes (ACTIVE):
- ZBB Segment added (16 new preadmission screening fields) - BREAKING
- DG1-6 Diagnosis Type now required (A=Admitting, F=Final, W=Working, D=Discharge) - BREAKING
- ZAA-24 Sexual Orientation now required for A01/A03 - BREAKING
- New Gender codes 03A (Non-binary), 04A (Other) - BREAKING
- New Drug Type codes 20A (Kratom), 21A (Synthetic Cannabinoids) - BREAKING
- PV1-2 Patient Class validation changed to WARNING - MAJOR
- PID-19 SSN changed to optional with warning - MAJOR
- Drug Type field length extended 3→5 - MAJOR
- Discharge Status 99A deprecated, use 97A - MAJOR

For each change you find, classify it into one of these categories:

1. **engine_fixable** - Changes that only affect our validation engine:
   - New codes added to a lookup table (e.g., new gender code, new drug type)
   - Codes removed from a lookup table
   - Code descriptions changed
   - Validation threshold changes
   - Field format requirements changed (length, pattern)
   - Validation severity changes (FATAL→WARNING)

2. **nextgen_required** - Changes that require EHR system updates:
   - New data fields that don't exist in the current schema
   - New segments requiring source data mapping (like ZBB)
   - New screens or forms needed for data collection
   - Changes to how data is captured at the source
   - New required fields that clinicians must enter

3. **documentation_only** - Changes with no rule impact:
   - Clarifications of existing rules
   - Formatting or wording changes
   - Examples added
   - No actual rule modification

IMPORTANT: Be thorough. Check EVERY code table, segment, and rule mentioned in the document against the current rules.
Flag any differences from V2.1 as potential updates or regressions.

Respond with JSON in this exact format:
{
  "documentTitle": "string - title of the document",
  "documentVersion": "string or null - version if found",
  "summary": "string - 1-2 sentence summary of what changed",
  "confidence": 0.0-1.0,
  "changes": [
    {
      "changeType": "new_code|removed_code|modified_code|modified_rule|new_field|removed_field|format_change|documentation|other",
      "category": "engine_fixable|nextgen_required|documentation_only",
      "field": "string - field name (e.g., 'gender', 'drug_type_primary')",
      "segment": "string - HL7 segment (e.g., 'PID', 'ZAA')",
      "segmentField": "string - segment and field (e.g., 'PID-8')",
      "oldValue": "string or null - previous value/rule",
      "newValue": "string or null - new value/rule",
      "description": "string - human-readable description of the change",
      "technicalImpact": "string - what needs to be done technically",
      "confidence": 0.0-1.0,
      "affectedLookup": "string or null - lookup table name if applicable",
      "ruleNumber": "number or null - DBHDS rule number if applicable"
    }
  ]
}`;

/**
 * Analyze a document for rule changes
 */
export async function analyzeDocument(
  documentContent: string,
  documentTitle: string,
  agencyId: number
): Promise<DocumentAnalysisResult> {
  try {
    const claude = getClaudeClient();
    const currentRules = await extractCurrentRules(agencyId);

    // Build the analysis prompt
    const prompt = `
## CURRENT VALIDATION RULES (what we have implemented)

### Lookup Tables (Code Tables):
${Object.entries(currentRules.lookupTables)
  .map(([name, table]) => `
**${name}** (${table.segment}-${table.fieldNum}):
${table.codes.map(c => `  - ${c.code}: ${c.description}`).join('\n')}
`).join('\n')}

### Required Fields by Message Type:
${Object.entries(currentRules.requiredFields)
  .map(([type, fields]) => `- ${type}: ${fields.join(', ')}`)
  .join('\n')}

### Key Validation Rules:
${currentRules.validationRules
  .map(r => `- Rule ${r.ruleNum} (${r.field}): ${r.description}`)
  .join('\n')}

---

## NEW DOCUMENT TO ANALYZE

Title: ${documentTitle}

Content:
${documentContent}

---

Please analyze this document and identify ALL changes compared to our current rules. Be thorough and check every code table and rule.
`;

    const response = await claude.completeJson<{
      documentTitle: string;
      documentVersion: string | null;
      summary: string;
      confidence: number;
      changes: DetectedChange[];
    }>(prompt, DOCUMENT_ANALYZER_PROMPT);

    const { data, tokens } = response;

    // Count by category
    const engineFixableCount = data.changes.filter(c => c.category === 'engine_fixable').length;
    const nextgenRequiredCount = data.changes.filter(c => c.category === 'nextgen_required').length;
    const documentationOnlyCount = data.changes.filter(c => c.category === 'documentation_only').length;

    return {
      success: true,
      documentTitle: data.documentTitle || documentTitle,
      documentVersion: data.documentVersion,
      changes: data.changes,
      summary: data.summary,
      totalChanges: data.changes.length,
      engineFixableCount,
      nextgenRequiredCount,
      documentationOnlyCount,
      confidence: data.confidence,
      tokensUsed: tokens.input + tokens.output,
    };
  } catch (error) {
    console.error('Error analyzing document:', error);
    return {
      success: false,
      documentTitle,
      documentVersion: null,
      changes: [],
      summary: '',
      totalChanges: 0,
      engineFixableCount: 0,
      nextgenRequiredCount: 0,
      documentationOnlyCount: 0,
      confidence: 0,
      tokensUsed: 0,
      error: String(error),
    };
  }
}

/**
 * Compare two documents and identify differences
 */
export async function compareDocuments(
  oldDocContent: string,
  newDocContent: string,
  oldVersion: string,
  newVersion: string
): Promise<DocumentAnalysisResult> {
  try {
    const claude = getClaudeClient();

    const prompt = `
Compare these two versions of a DBHDS specification document and identify ALL changes.

## OLD VERSION (${oldVersion}):
${oldDocContent}

## NEW VERSION (${newVersion}):
${newDocContent}

---

Identify every change between these versions. For each change, classify it as:
- engine_fixable: Code table changes, validation rule changes
- nextgen_required: New fields needed, new data collection requirements
- documentation_only: Clarifications, formatting, no rule impact
`;

    const response = await claude.completeJson<{
      documentTitle: string;
      documentVersion: string | null;
      summary: string;
      confidence: number;
      changes: DetectedChange[];
    }>(prompt, DOCUMENT_ANALYZER_PROMPT);

    const { data, tokens } = response;

    const engineFixableCount = data.changes.filter(c => c.category === 'engine_fixable').length;
    const nextgenRequiredCount = data.changes.filter(c => c.category === 'nextgen_required').length;
    const documentationOnlyCount = data.changes.filter(c => c.category === 'documentation_only').length;

    return {
      success: true,
      documentTitle: data.documentTitle || `${oldVersion} → ${newVersion}`,
      documentVersion: newVersion,
      changes: data.changes,
      summary: data.summary,
      totalChanges: data.changes.length,
      engineFixableCount,
      nextgenRequiredCount,
      documentationOnlyCount,
      confidence: data.confidence,
      tokensUsed: tokens.input + tokens.output,
    };
  } catch (error) {
    console.error('Error comparing documents:', error);
    return {
      success: false,
      documentTitle: `${oldVersion} → ${newVersion}`,
      documentVersion: newVersion,
      changes: [],
      summary: '',
      totalChanges: 0,
      engineFixableCount: 0,
      nextgenRequiredCount: 0,
      documentationOnlyCount: 0,
      confidence: 0,
      tokensUsed: 0,
      error: String(error),
    };
  }
}

/**
 * Analyze a specific section of a document (e.g., just code tables)
 */
export async function analyzeCodeTableChanges(
  documentContent: string,
  targetTable: string,
  agencyId: number
): Promise<DetectedChange[]> {
  try {
    const claude = getClaudeClient();
    const currentRules = await extractCurrentRules(agencyId);
    const currentTable = currentRules.lookupTables[targetTable];

    if (!currentTable) {
      throw new Error(`Unknown lookup table: ${targetTable}`);
    }

    const prompt = `
Analyze this document and compare the "${targetTable}" code table against our current implementation.

## CURRENT ${targetTable.toUpperCase()} CODES (${currentTable.segment}-${currentTable.fieldNum}):
${currentTable.codes.map(c => `- ${c.code}: ${c.description}`).join('\n')}

## DOCUMENT CONTENT:
${documentContent}

---

Find any differences in the ${targetTable} codes. Report:
1. New codes in the document not in our current list
2. Codes in our list but removed/deprecated in the document
3. Codes with changed descriptions

Respond with JSON array of changes only.
`;

    const response = await claude.completeJson<DetectedChange[]>(
      prompt,
      'You analyze code tables. Respond with JSON array of DetectedChange objects.'
    );

    return response.data;
  } catch (error) {
    console.error('Error analyzing code table:', error);
    return [];
  }
}
