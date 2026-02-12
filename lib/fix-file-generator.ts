// Pryzma SRE - Fix File Generator
// Generates XLSX files with validation errors for clinician correction
// Part of the two-phase batch workflow (11am preflight -> 3pm submission)

import ExcelJS from 'exceljs';
import path from 'path';
import fs from 'fs';

// Lookup map type — matches the shape returned by getAllCodeTablesForAgency()
export type LookupMap = Record<string, Array<{ code: string; description: string }>>;

// Error record structure for fix file generation
export interface PreflightError {
  patient_id: number;
  consumer_id: string;
  patient_name: string;
  visit_id: number;
  visit_number: string;
  error_code: string;
  error_field: string;
  error_segment: string;
  error_message: string;
  current_value: string | null;
  valid_values: string[];
  priority: 'FATAL' | 'WARNING';
  message_type?: string;  // A01, A03, A05, A08
  error_date?: Date;   // When the error was first detected
  days_old?: number;   // How many days old this error is
  error_source?: 'preflight' | 'state_nak';  // Pre-flight validation or State NAK error
}

// Result of fix file generation
export interface FixFileResult {
  success: boolean;
  filePath?: string;
  fileName?: string;
  errorCount: number;
  fatalCount: number;
  warningCount: number;
  error?: string;
}

// Mapping from field names to lookup types for valid value dropdowns
const FIELD_TO_LOOKUP: Record<string, string> = {
  'PID-8': 'gender',
  'PID.8': 'gender',
  'gender_code': 'gender',
  'PID-10': 'race',
  'PID.10': 'race',
  'race_code': 'race',
  'PID-22': 'hispanic',
  'PID.22': 'hispanic',
  'hispanic_origin_code': 'hispanic',
  'PID-27': 'military_status',
  'PID.27': 'military_status',
  'military_status': 'military_status',
  'PV1-2': 'patient_class',
  'PV1.2': 'patient_class',
  'patient_class': 'patient_class',
  'PV1-18': 'referral_source',
  'PV1.18': 'referral_source',
  'referral_source_code': 'referral_source',
  'PV1-36': 'discharge_status',
  'PV1.36': 'discharge_status',
  'discharge_status': 'discharge_status',
  'ZAA-1': 'type_of_residence',
  'ZAA.1': 'type_of_residence',
  'type_of_residence': 'type_of_residence',
  'ZAA-2': 'school_attendance',
  'ZAA.2': 'school_attendance',
  'school_attendance': 'school_attendance',
  'ZAA-3': 'education',
  'ZAA.3': 'education',
  'education_level': 'education',
  'ZAA-4': 'employment',
  'ZAA.4': 'employment',
  'employment_status': 'employment',
  'ZAA-5': 'prior_episodes',
  'ZAA.5': 'prior_episodes',
  'prior_episodes': 'prior_episodes',
  'ZAA-6': 'drug_type',
  'ZAA.6': 'drug_type',
  'drug_type_primary': 'drug_type',
  'ZAA-7': 'method_of_use',
  'ZAA.7': 'method_of_use',
  'method_primary': 'method_of_use',
  'ZAA-8': 'frequency_of_use',
  'ZAA.8': 'frequency_of_use',
  'frequency_primary': 'frequency_of_use',
  'ZAA-9': 'age_first_use',
  'ZAA.9': 'age_first_use',
  'age_first_use_primary': 'age_first_use',
  'ZAA-10': 'drug_type',
  'ZAA.10': 'drug_type',
  'drug_type_secondary': 'drug_type',
  'ZAA-14': 'drug_type',
  'ZAA.14': 'drug_type',
  'drug_type_tertiary': 'drug_type',
  'ZAA-20': 'smi_sed',
  'ZAA.20': 'smi_sed',
  'smi_sed_status': 'smi_sed',
  'ZAA-21': 'transaction_type',
  'ZAA.21': 'transaction_type',
  'system_transaction_type': 'transaction_type',
  'ZAA-27': 'yes_no',
  'ZAA.27': 'yes_no',
  'pregnant_status': 'yes_no',
  'ZAA-28': 'gender_identity',
  'ZAA.28': 'gender_identity',
  'gender_identity': 'gender_identity',
};

/**
 * Get valid values for a field based on agency lookup tables.
 * @param field - HL7 field reference or DB column name (e.g. 'PID-8', 'gender_code')
 * @param lookups - DB-loaded lookup tables (from getAllCodeTablesForAgency)
 */
export function getValidValuesForField(field: string, lookups: LookupMap = {}): string[] {
  const lookupType = FIELD_TO_LOOKUP[field];
  if (!lookupType || !lookups[lookupType]) {
    return [];
  }

  return lookups[lookupType].map((opt) => `${opt.code} - ${opt.description}`);
}

/**
 * Format valid values as a string for display
 */
export function formatValidValues(values: string[]): string {
  if (values.length === 0) return '';
  if (values.length <= 5) return values.join(', ');
  return values.slice(0, 5).join(', ') + ` (+${values.length - 5} more)`;
}

/**
 * Generate XLSX fix file from validation errors.
 * @param preflightId - Batch/preflight identifier
 * @param errors - Validation errors to include
 * @param outputDir - Directory to write the XLSX file
 * @param lookups - DB-loaded lookup tables (from getAllCodeTablesForAgency). Used for valid-value dropdowns.
 */
export async function generateFixFile(
  preflightId: string,
  errors: PreflightError[],
  outputDir: string,
  lookups: LookupMap = {}
): Promise<FixFileResult> {
  try {
    // Ensure output directory exists
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Pryzma SRE';
    workbook.created = new Date();
    workbook.modified = new Date();

    // Create main errors worksheet
    const worksheet = workbook.addWorksheet('Validation Errors', {
      properties: { tabColor: { argb: 'FF0000' } },
      views: [{ state: 'frozen', xSplit: 0, ySplit: 1 }],
    });

    // Define columns with proper widths
    worksheet.columns = [
      { header: 'Priority', key: 'priority', width: 10 },
      { header: 'Days Old', key: 'days_old', width: 10 },
      { header: 'Source', key: 'error_source', width: 12 },
      { header: 'Msg Type', key: 'message_type', width: 10 },
      { header: 'Patient ID', key: 'consumer_id', width: 15 },
      { header: 'Patient Name', key: 'patient_name', width: 25 },
      { header: 'Visit #', key: 'visit_number', width: 12 },
      { header: 'Error Field', key: 'error_field', width: 15 },
      { header: 'Segment', key: 'error_segment', width: 10 },
      { header: 'Current Value', key: 'current_value', width: 20 },
      { header: 'Corrected Value', key: 'corrected_value', width: 20 },
      { header: 'Valid Values', key: 'valid_values', width: 40 },
      { header: 'Rule ID', key: 'error_code', width: 12 },
      { header: 'Error Message', key: 'error_message', width: 50 },
      { header: 'First Detected', key: 'error_date', width: 14 },
      { header: 'Internal Patient ID', key: 'patient_id', width: 12 },
      { header: 'Internal Visit ID', key: 'visit_id', width: 12 },
    ];

    // Style the header row
    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '4472C4' },
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.height = 25;

    // Sort errors: FATAL first, then by patient
    const sortedErrors = [...errors].sort((a, b) => {
      if (a.priority === 'FATAL' && b.priority !== 'FATAL') return -1;
      if (a.priority !== 'FATAL' && b.priority === 'FATAL') return 1;
      return a.consumer_id.localeCompare(b.consumer_id);
    });

    // Count stats
    let fatalCount = 0;
    let warningCount = 0;
    let preflightCount = 0;
    let stateNakCount = 0;
    const now = new Date();

    // Add data rows
    for (const error of sortedErrors) {
      if (error.priority === 'FATAL') fatalCount++;
      else warningCount++;

      // Count by source
      const errorSource = error.error_source || 'preflight';
      if (errorSource === 'preflight') preflightCount++;
      else if (errorSource === 'state_nak') stateNakCount++;

      const validValues = error.valid_values.length > 0
        ? error.valid_values
        : getValidValuesForField(error.error_field, lookups);

      // Calculate days old if not provided
      const daysOld = error.days_old ?? (error.error_date
        ? Math.floor((now.getTime() - error.error_date.getTime()) / (1000 * 60 * 60 * 24))
        : 0);

      // Format source for display
      const sourceDisplay = errorSource === 'state_nak' ? 'State NAK' : 'Pre-flight';

      const row = worksheet.addRow({
        priority: error.priority,
        days_old: daysOld,
        error_source: sourceDisplay,
        message_type: error.message_type || 'A01',
        consumer_id: error.consumer_id,
        patient_name: error.patient_name,
        visit_number: error.visit_number,
        error_field: error.error_field,
        error_segment: error.error_segment,
        current_value: error.current_value || '(empty)',
        corrected_value: '', // Empty for clinician to fill in
        valid_values: formatValidValues(validValues),
        error_code: error.error_code,
        error_message: error.error_message,
        error_date: error.error_date ? error.error_date.toLocaleDateString() : now.toLocaleDateString(),
        patient_id: error.patient_id,
        visit_id: error.visit_id,
      });

      // Style based on priority
      if (error.priority === 'FATAL') {
        row.getCell('priority').fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF6B6B' },
        };
        row.getCell('priority').font = { bold: true, color: { argb: 'FFFFFF' } };
      } else {
        row.getCell('priority').fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE066' },
        };
      }

      // Style days_old based on age (color coding)
      const daysCell = row.getCell('days_old');
      if (daysOld > 14) {
        // Stale - red
        daysCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6B6B' } };
        daysCell.font = { bold: true, color: { argb: 'FFFFFF' } };
      } else if (daysOld > 7) {
        // Old - orange
        daysCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA500' } };
        daysCell.font = { bold: true };
      } else if (daysOld > 3) {
        // Week old - yellow
        daysCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE066' } };
      } else if (daysOld >= 1) {
        // Recent - light blue
        daysCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'B3D9FF' } };
      } else {
        // New - green
        daysCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '90EE90' } };
      }

      // Style error_source based on source type
      const sourceCell = row.getCell('error_source');
      if (errorSource === 'state_nak') {
        // State NAK - light red/pink
        sourceCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCDD2' } };
        sourceCell.font = { bold: true };
      } else {
        // Pre-flight - light yellow
        sourceCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE066' } };
      }

      // Style message_type based on HL7 message type
      const msgTypeCell = row.getCell('message_type');
      const msgType = error.message_type || 'A01';
      if (msgType === 'A01') {
        // Admission - blue
        msgTypeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'B3D9FF' } };
        msgTypeCell.font = { bold: true };
      } else if (msgType === 'A03') {
        // Discharge - purple
        msgTypeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E1BEE7' } };
        msgTypeCell.font = { bold: true };
      } else if (msgType === 'A05') {
        // Pre-admit - teal
        msgTypeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'B2DFDB' } };
        msgTypeCell.font = { bold: true };
      } else if (msgType === 'A08') {
        // Update - indigo
        msgTypeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'C5CAE9' } };
        msgTypeCell.font = { bold: true };
      }

      // Highlight corrected value cell (where clinician enters fix)
      row.getCell('corrected_value').fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'E8F5E9' },
      };
      row.getCell('corrected_value').border = {
        top: { style: 'thin' },
        bottom: { style: 'thin' },
        left: { style: 'thin' },
        right: { style: 'thin' },
      };

      // Add data validation dropdown if we have valid values
      if (validValues.length > 0 && validValues.length <= 50) {
        row.getCell('corrected_value').dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [`"${validValues.map(v => v.split(' - ')[0]).join(',')}"`],
          showErrorMessage: true,
          errorTitle: 'Invalid Value',
          error: 'Please select from the list of valid values',
        };
      }
    }

    // Create summary worksheet
    const summarySheet = workbook.addWorksheet('Summary', {
      properties: { tabColor: { argb: '4472C4' } },
    });

    summarySheet.columns = [
      { header: 'Metric', key: 'metric', width: 30 },
      { header: 'Value', key: 'value', width: 20 },
    ];

    const summaryHeaderRow = summarySheet.getRow(1);
    summaryHeaderRow.font = { bold: true, color: { argb: 'FFFFFF' } };
    summaryHeaderRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '4472C4' },
    };

    const submissionTime = new Date(now);
    submissionTime.setHours(15, 0, 0, 0); // 3pm

    // Calculate age statistics
    const errorsWithAge = sortedErrors.map(e => {
      const age = e.days_old ?? (e.error_date
        ? Math.floor((now.getTime() - e.error_date.getTime()) / (1000 * 60 * 60 * 24))
        : 0);
      return { ...e, calculatedAge: age };
    });
    const oldestError = Math.max(...errorsWithAge.map(e => e.calculatedAge), 0);
    const staleCount = errorsWithAge.filter(e => e.calculatedAge > 14).length;
    const oldCount = errorsWithAge.filter(e => e.calculatedAge > 7 && e.calculatedAge <= 14).length;
    const avgAge = errorsWithAge.length > 0
      ? Math.round(errorsWithAge.reduce((sum, e) => sum + e.calculatedAge, 0) / errorsWithAge.length)
      : 0;

    summarySheet.addRows([
      { metric: 'Pre-flight ID', value: preflightId },
      { metric: 'Generated At', value: now.toLocaleString() },
      { metric: 'Scheduled Submission', value: submissionTime.toLocaleString() },
      { metric: '', value: '' },
      { metric: 'Total Errors', value: errors.length },
      { metric: 'FATAL Errors (must fix)', value: fatalCount },
      { metric: 'Warnings (optional)', value: warningCount },
      { metric: '', value: '' },
      { metric: '--- ERROR SOURCE ---', value: '' },
      { metric: 'Pre-flight Errors', value: preflightCount },
      { metric: 'State NAK Errors', value: stateNakCount },
      { metric: '', value: '' },
      { metric: 'Unique Patients Affected', value: new Set(errors.map(e => e.patient_id)).size },
      { metric: 'Unique Visits Affected', value: new Set(errors.map(e => e.visit_id)).size },
      { metric: '', value: '' },
      { metric: '--- AGE STATISTICS ---', value: '' },
      { metric: 'Oldest Error (days)', value: oldestError },
      { metric: 'Average Age (days)', value: avgAge },
      { metric: 'Stale Errors (> 14 days)', value: staleCount },
      { metric: 'Old Errors (7-14 days)', value: oldCount },
    ]);

    // Style fatal count row
    const fatalRow = summarySheet.getRow(6);
    if (fatalCount > 0) {
      fatalRow.getCell('value').fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF6B6B' },
      };
      fatalRow.getCell('value').font = { bold: true, color: { argb: 'FFFFFF' } };
    }

    // Style pre-flight count row (row 10)
    const preflightRow = summarySheet.getRow(10);
    preflightRow.getCell('value').fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE066' },
    };
    preflightRow.getCell('value').font = { bold: true };

    // Style state NAK count row (row 11)
    const stateNakRow = summarySheet.getRow(11);
    if (stateNakCount > 0) {
      stateNakRow.getCell('value').fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFCDD2' },
      };
      stateNakRow.getCell('value').font = { bold: true };
    }

    // Style stale errors row (row 19 - "Stale Errors (> 14 days)")
    const staleRow = summarySheet.getRow(19);
    if (staleCount > 0) {
      staleRow.getCell('value').fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF6B6B' },
      };
      staleRow.getCell('value').font = { bold: true, color: { argb: 'FFFFFF' } };
    }

    // Style oldest error row if old (row 17)
    const oldestRow = summarySheet.getRow(17);
    if (oldestError > 14) {
      oldestRow.getCell('value').fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF6B6B' },
      };
      oldestRow.getCell('value').font = { bold: true, color: { argb: 'FFFFFF' } };
    } else if (oldestError > 7) {
      oldestRow.getCell('value').fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFA500' },
      };
      oldestRow.getCell('value').font = { bold: true };
    }

    // Create instructions worksheet
    const instructionsSheet = workbook.addWorksheet('Instructions', {
      properties: { tabColor: { argb: '70AD47' } },
    });

    instructionsSheet.columns = [
      { header: 'Instructions for Fixing Validation Errors', key: 'text', width: 100 },
    ];

    const instrHeaderRow = instructionsSheet.getRow(1);
    instrHeaderRow.font = { bold: true, size: 14 };
    instrHeaderRow.height = 30;

    const instructions = [
      '',
      'This file contains validation errors that must be corrected IN NEXTGEN before DBHDS submission.',
      '',
      'HOW TO USE THIS FILE:',
      '1. Go to the "Validation Errors" tab to see all errors',
      '2. For each error, note the Patient ID, Field, and Current Value',
      '3. Look up the patient in NextGen EHR',
      '4. Correct the field in NextGen using the valid values shown',
      '5. The "Valid Values" column shows acceptable DBHDS codes for that field',
      '',
      'PRIORITY LEVELS:',
      '- FATAL (red): Record will NOT be submitted until fixed in NextGen',
      '- WARNING (yellow): Record can be submitted but may cause issues',
      '',
      'ERROR SOURCES:',
      '- Pre-flight (light yellow): Errors detected during internal validation before submission',
      '  * These errors were caught by Pryzma before the data reached the state',
      '  * Fixing these prevents submission failures',
      '',
      '- State NAK (light pink/red): Errors returned by DBHDS after submission',
      '  * These errors were rejected by the state system',
      '  * NAK = Negative Acknowledgement from DBHDS',
      '  * These require immediate attention as they represent failed submissions',
      '  * Higher priority as they indicate data that was already submitted and rejected',
      '',
      'IMPORTANT - ALL FIXES MUST BE MADE IN NEXTGEN:',
      '- Do NOT attempt to modify the HL7/ADT files directly',
      '- Corrections must be made in the source EHR system',
      '- The next scheduled ETL run will pick up your corrections',
      '- Pryzma will automatically re-validate the corrected data',
      '',
      'DEADLINE:',
      `- Corrections should be made before the next ETL run`,
      '- Records with unfixed FATAL errors will be held from submission',
      '- State NAK errors should be prioritized as they represent failed submissions',
      '',
      'ETL SCHEDULE:',
      '- Runs automatically at: 7:00 AM, 10:00 AM, 1:00 PM, 4:00 PM, 7:00 PM',
      '- Fixes made before the next run will be picked up automatically',
      '',
      'QUESTIONS?',
      '- Contact your supervisor or IT support',
    ];

    instructions.forEach((text) => {
      instructionsSheet.addRow({ text });
    });

    // Generate filename
    const timestamp = now.toISOString().slice(0, 10).replace(/-/g, '');
    const fileName = `DBHDS_FixFile_${preflightId}_${timestamp}.xlsx`;
    const filePath = path.join(outputDir, fileName);

    // Write file
    await workbook.xlsx.writeFile(filePath);

    return {
      success: true,
      filePath,
      fileName,
      errorCount: errors.length,
      fatalCount,
      warningCount,
    };
  } catch (error) {
    console.error('Error generating fix file:', error);
    return {
      success: false,
      errorCount: errors.length,
      fatalCount: 0,
      warningCount: 0,
      error: String(error),
    };
  }
}

/**
 * Parse corrected values from uploaded fix file
 */
export async function parseFixFile(
  filePath: string
): Promise<Array<{ patient_id: number; visit_id: number; error_code: string; corrected_value: string }>> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  const worksheet = workbook.getWorksheet('Validation Errors');
  if (!worksheet) {
    throw new Error('Invalid fix file: missing "Validation Errors" worksheet');
  }

  const fixes: Array<{ patient_id: number; visit_id: number; error_code: string; corrected_value: string }> = [];

  // Skip header row
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;

    const correctedValue = row.getCell('corrected_value').value;
    if (correctedValue && String(correctedValue).trim()) {
      fixes.push({
        patient_id: Number(row.getCell('patient_id').value),
        visit_id: Number(row.getCell('visit_id').value),
        error_code: String(row.getCell('error_code').value),
        corrected_value: String(correctedValue).trim(),
      });
    }
  });

  return fixes;
}
