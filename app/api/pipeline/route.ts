// Pryzma SRE - Pipeline API
// Multi-agency submission pipeline using format-specific builders
import { NextRequest, NextResponse } from 'next/server';
import {
  query,
  queryOne,
  batchQueries,
  validationErrorQueries,
  changeLogQueries,
  hl7MessageQueries,
  rejectionQueueQueries,
  runTransaction,
  agencyQueries,
  customerQueries,
} from '@/lib/db';
import {
  validateRecordForAgency,
  RecordToValidate,
} from '@/lib/validation-engine-db';
import { buildValidationRecord } from '@/lib/field-metadata';
import {
  isDBHDSDirectEnabled,
  submitBatchChunked,
  getDBHDSConfig,
  getSubmissionMode,
  getSubmissionModeLabel,
  getEnvironmentMode,
  getEnvironmentModeLabel,
  isDemoMode,
} from '@/lib/dbhds-client';
import { validatePreIngestion } from '@/lib/dbhds-pre-ingestion';
import { getSubmissionBuilder } from '@/lib/submission/builder-factory';
import type {
  PatientRecord,
  DiagnosisRecord,
  InsuranceRecord,
  SubmissionCustomerConfig,
} from '@/lib/submission/index';
import { formatHL7Date, HL7Builder } from '@/lib/submission/hl7-builder';
import fs from 'fs';
import path from 'path';

const MIRTH_OUTPUT_DIR = path.join(process.cwd(), 'output');

// Ensure output directory exists
if (!fs.existsSync(MIRTH_OUTPUT_DIR)) {
  fs.mkdirSync(MIRTH_OUTPUT_DIR, { recursive: true });
}

interface ValidationResult {
  isValid: boolean;
  errors: Array<{
    rule_id: string;
    field: string;
    segment: string;
    severity: 'FATAL' | 'WARNING';
    message: string;
    value: string | null;
  }>;
}

/**
 * Convert PatientRecord to RecordToValidate for the validation engine.
 * Uses metadata-driven mapping from field_catalog.validation_key via buildValidationRecord().
 * Falls back to static mapping if metadata tables aren't populated yet.
 */
async function toValidationRecord(record: PatientRecord, agencyCode: string): Promise<RecordToValidate> {
  // Try metadata-driven mapping (reads field_catalog.validation_key)
  const metadataRecord = await buildValidationRecord(record as unknown as Record<string, any>, agencyCode, record.message_type);

  // If metadata returned more than just message_type + agency_code, use it
  if (Object.keys(metadataRecord).length > 2) {
    return metadataRecord;
  }

  // Fallback to static mapping (field_catalog.validation_key not populated yet)
  return {
    message_type: record.message_type,
    agency_code: agencyCode,
    consumer_id: record.consumer_id,
    first_name: record.first_name,
    last_name: record.last_name,
    dob: safeFormatDate(record.date_of_birth),
    ssn: record.ssn || undefined,
    gender: record.gender_code || undefined,
    race: record.race_code || undefined,
    hispanic_origin: record.hispanic_origin_code || undefined,
    military_status: record.military_status || undefined,
    address_line1: record.street_address || undefined,
    city: record.city || undefined,
    state: record.state || undefined,
    zip: record.zip_code || undefined,
    phone: record.phone || undefined,
    email: record.email || undefined,
    patient_class: record.patient_class || undefined,
    referral_source: record.referral_source_code || undefined,
    admission_date: safeFormatDate(record.admission_date),
    discharge_date: safeFormatDate(record.discharge_date),
    discharge_status: record.discharge_status || undefined,
    type_of_residence: record.type_of_residence || undefined,
    school_attendance: record.school_attendance || undefined,
    education: record.education_level || undefined,
    employment: record.employment_status || undefined,
    prior_episodes: record.prior_episodes || undefined,
    primary_drug: record.drug_type_primary || undefined,
    primary_drug_method: record.method_primary || undefined,
    primary_drug_frequency: record.frequency_primary || undefined,
    primary_drug_age_first_use: record.age_first_use_primary || undefined,
    secondary_drug: record.drug_type_secondary || undefined,
    secondary_drug_method: record.method_secondary || undefined,
    secondary_drug_frequency: record.frequency_secondary || undefined,
    secondary_drug_age_first_use: record.age_first_use_secondary || undefined,
    tertiary_drug: record.drug_type_tertiary || undefined,
    tertiary_drug_method: record.method_tertiary || undefined,
    tertiary_drug_frequency: record.frequency_tertiary || undefined,
    tertiary_drug_age_first_use: record.age_first_use_tertiary || undefined,
    arrests_prior_30_days: record.arrests_prior_30_days || undefined,
    social_connectedness: record.social_connectedness || undefined,
    smi_sed: record.smi_sed_status || undefined,
    system_transaction_type: record.system_transaction_type || undefined,
    client_transaction_type: record.client_transaction_type || undefined,
    discharge_client_transaction_type: record.discharge_client_transaction_type || undefined,
    pregnant: record.pregnant_status || undefined,
    gender_identity: record.gender_identity || undefined,
    assessment_date_1: safeFormatDate(record.assessment_columbia_date),
    assessment_value_1: record.assessment_columbia_value || undefined,
    assessment_date_2: safeFormatDate(record.assessment_bmi_date),
    assessment_value_2: record.assessment_bmi_value || undefined,
    assessment_date_3: safeFormatDate(record.assessment_bmi_followup_date),
    assessment_value_3: record.assessment_bmi_followup_value || undefined,
    assessment_date_4: safeFormatDate(record.assessment_phq9_date),
    assessment_value_4: record.assessment_phq9_value || undefined,
    assessment_date_5: safeFormatDate(record.assessment_same_day_access_date),
    assessment_value_5: record.assessment_same_day_access_value || undefined,
    assessment_date_6: safeFormatDate(record.assessment_first_appt_offered_date),
    assessment_value_6: record.assessment_first_appt_offered_value || undefined,
    assessment_date_7: safeFormatDate(record.assessment_primary_care_date),
    assessment_value_7: record.assessment_primary_care_value || undefined,
    assessment_date_8: safeFormatDate(record.assessment_antipsychotic_date),
    assessment_value_8: record.assessment_antipsychotic_value || undefined,
    assessment_date_9: safeFormatDate(record.assessment_metabolic_date),
    assessment_value_9: record.assessment_metabolic_value || undefined,
    assessment_date_10: safeFormatDate(record.assessment_dla20_date),
    assessment_value_10: record.assessment_dla20_value || undefined,
    assessment_date_11: safeFormatDate(record.assessment_referral_dest_date),
    assessment_value_11: record.assessment_referral_dest_value || undefined,
    assessment_date_12: safeFormatDate(record.assessment_tuberculosis_date),
    assessment_value_12: record.assessment_tuberculosis_value || undefined,
  };
}

/**
 * Validate a patient record against DB-driven business rules for the given agency.
 * Uses the async DB-driven validation engine from lib/validation-engine-db.ts
 */
async function validateRecordPipeline(record: PatientRecord, agencyId: number, agencyCode: string): Promise<ValidationResult> {
  const validationRecord = await toValidationRecord(record, agencyCode);
  const result = await validateRecordForAgency(validationRecord, agencyId);

  // Convert validation engine result to pipeline format
  const errors: ValidationResult['errors'] = [
    ...result.errors.map(e => ({
      rule_id: e.code,
      field: e.field,
      segment: e.segment,
      severity: e.severity as 'FATAL' | 'WARNING',
      message: e.message,
      value: e.currentValue,
    })),
    ...result.warnings.map(e => ({
      rule_id: e.code,
      field: e.field,
      segment: e.segment,
      severity: 'WARNING' as const,
      message: e.message,
      value: e.currentValue,
    })),
  ];

  return {
    isValid: result.valid,
    errors,
  };
}

/**
 * Categorize pre-validation errors for the rejection queue
 */
function categorizePrevalidationError(ruleId: string): string {
  // Rule ID format is "SEGMENT FIELDNUM" e.g., "PID 0501", "ZAA 0801"
  const ruleIdLower = ruleId.toLowerCase();

  if (ruleIdLower.includes('01')) {
    // Usually means required field or invalid code
    if (ruleIdLower.includes('pid') || ruleIdLower.includes('pv1')) {
      return 'missing_field';
    }
    return 'invalid_code';
  }

  if (ruleIdLower.includes('02') || ruleIdLower.includes('03') || ruleIdLower.includes('04')) {
    // Format errors, date errors, validation errors
    return 'format_error';
  }

  if (ruleIdLower.includes('date') || ruleIdLower.includes('44') || ruleIdLower.includes('45')) {
    return 'date_error';
  }

  return 'fatal';
}

// Safe date formatter for validation records - returns string or undefined
function safeFormatDate(dateVal: string | Date | null | undefined): string | undefined {
  if (!dateVal) return undefined;
  return formatHL7Date(dateVal) || undefined;
}

// POST /api/pipeline - Execute pipeline
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { visitIds, customer_id } = data;

    // Resolve customer and agency — default to Fairfax CSB for backward compat
    let agencyId: number;
    let agencyCode: string;
    let submissionFormat: string;
    let customerConfig: SubmissionCustomerConfig;

    if (customer_id) {
      const customer = await customerQueries.getById(customer_id);
      if (!customer) {
        return NextResponse.json({ error: `Customer ${customer_id} not found` }, { status: 404 });
      }
      agencyId = customer.agency_id;
      agencyCode = customer.agency_reporting_code || customer.agency_code;
      submissionFormat = customer.submission_format || 'hl7_v28';
      customerConfig = {
        agencyCode,
        agencyName: customer.agency_name,
        customerName: customer.name,
        ehrSystem: customer.ehr_system || 'EHR',
        submissionFormat,
        agencyId,
        receivingApp: (customer.config_json as any)?.receivingApp,
        batchReceivingApp: (customer.config_json as any)?.batchReceivingApp,
      };
    } else {
      // Default: look up first customer (backward compat for existing callers)
      const defaultCustomer = await customerQueries.getByCode('fairfax_csb');
      if (defaultCustomer) {
        agencyId = defaultCustomer.agency_id;
        agencyCode = defaultCustomer.agency_reporting_code || defaultCustomer.agency_code;
        submissionFormat = defaultCustomer.submission_format || 'hl7_v28';
        customerConfig = {
          agencyCode,
          agencyName: defaultCustomer.agency_name,
          customerName: defaultCustomer.name,
          ehrSystem: defaultCustomer.ehr_system || 'NextGen',
          submissionFormat,
          agencyId,
          receivingApp: (defaultCustomer.config_json as any)?.receivingApp,
          batchReceivingApp: (defaultCustomer.config_json as any)?.batchReceivingApp,
        };
      } else {
        return NextResponse.json(
          { success: false, error: 'No active customer found. Provide customer_id in the request or ensure at least one customer is seeded.' },
          { status: 400 }
        );
      }
    }

    // Load valid CSB IDs for pre-ingestion validation (Rule 9)
    const allCustomers = await query<{ agency_reporting_code: string }>(
      'SELECT agency_reporting_code FROM customers WHERE active = true AND agency_reporting_code IS NOT NULL'
    );
    const validCSBIds = allCustomers.map(c => c.agency_reporting_code);

    // Get the appropriate builder for this customer's submission format
    const builder = getSubmissionBuilder(submissionFormat);

    // Generate batch ID
    const now = new Date();
    const batchId = `BATCH-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${now.getTime().toString().slice(-6)}`;

    // Get records to process
    let recordsQuery = `
      SELECT
        p.id as patient_id,
        v.id as visit_id,
        p.consumer_id,
        p.first_name,
        p.last_name,
        p.middle_name,
        p.date_of_birth,
        p.gender_code,
        p.race_code,
        p.hispanic_origin_code,
        p.military_status,
        p.ssn,
        p.street_address,
        p.city,
        p.state,
        p.zip_code,
        p.county_fips,
        p.phone,
        p.email,
        v.visit_number,
        v.patient_class,
        v.referral_source_code,
        v.admission_date,
        v.discharge_date,
        v.discharge_status,
        v.message_type,
        z.type_of_residence,
        z.school_attendance,
        z.education_level,
        z.employment_status,
        z.prior_episodes,
        z.drug_type_primary,
        z.method_primary,
        z.frequency_primary,
        z.age_first_use_primary,
        z.drug_type_secondary,
        z.method_secondary,
        z.frequency_secondary,
        z.age_first_use_secondary,
        z.drug_type_tertiary,
        z.method_tertiary,
        z.frequency_tertiary,
        z.age_first_use_tertiary,
        z.pregnant_status,
        z.gender_identity,
        z.smi_sed_status,
        z.independent_living_status,
        z.first_available_appointment,
        z.system_transaction_type,
        z.client_transaction_type,
        z.discharge_client_transaction_type,
        z.arrests_prior_30_days,
        z.social_connectedness,
        z.female_with_dependent_children,
        z.assessment_columbia_date,
        z.assessment_columbia_value,
        z.assessment_bmi_date,
        z.assessment_bmi_value,
        z.assessment_bmi_followup_date,
        z.assessment_bmi_followup_value,
        z.assessment_phq9_date,
        z.assessment_phq9_value,
        z.assessment_same_day_access_date,
        z.assessment_same_day_access_value,
        z.assessment_first_appt_offered_date,
        z.assessment_first_appt_offered_value,
        z.assessment_primary_care_date,
        z.assessment_primary_care_value,
        z.assessment_antipsychotic_date,
        z.assessment_antipsychotic_value,
        z.assessment_metabolic_date,
        z.assessment_metabolic_value,
        z.assessment_dla20_date,
        z.assessment_dla20_value,
        z.assessment_referral_dest_date,
        z.assessment_referral_dest_value,
        z.assessment_tuberculosis_date,
        z.assessment_tuberculosis_value
      FROM patient_visits v
      JOIN patients p ON v.patient_id = p.id
      LEFT JOIN zaa_segments z ON v.id = z.visit_id
    `;

    if (visitIds && visitIds.length > 0) {
      const placeholders = visitIds.map((_: number, i: number) => `$${i + 1}`).join(',');
      recordsQuery += ` WHERE v.id IN (${placeholders})`;
    }

    const records = await query<PatientRecord>(recordsQuery, visitIds || []);

    if (records.length === 0) {
      return NextResponse.json({
        success: false,
        message: 'No records to process',
      });
    }

    // Process records — content/trackingId come from the format-specific builder
    const validMessages: { content: string; trackingId: string; record: PatientRecord }[] = [];
    const allErrors: Array<{
      patient_id: number;
      visit_id: number;
      errors: ValidationResult['errors'];
    }> = [];
    let validCount = 0;
    let rejectedCount = 0;

    for (const record of records) {
      // Validate record against DB-driven rules for this agency
      const validation = await validateRecordPipeline(record, agencyId, agencyCode);

      if (validation.isValid) {
        // Get diagnoses for this visit
        const diagnoses = await query<DiagnosisRecord>(
          'SELECT * FROM diagnoses WHERE visit_id = $1 ORDER BY set_id',
          [record.visit_id]
        );

        // Get insurances for this patient
        const insurances = await query<InsuranceRecord>(
          'SELECT * FROM insurances WHERE patient_id = $1 ORDER BY set_id',
          [record.patient_id]
        );

        // Build submission content using format-specific builder
        const buildResult = builder.buildRecord(record, diagnoses, insurances, customerConfig);
        validMessages.push({
          content: buildResult.content,
          trackingId: buildResult.trackingId,
          record,
        });
        validCount++;

        // Wire dead column: update visit with last submitted timestamp (Keith Issue 2)
        await query(
          'UPDATE patient_visits SET last_submitted_at = NOW(), last_submitted_type = $1 WHERE id = $2',
          [record.message_type, record.visit_id]
        );

      } else {
        rejectedCount++;
      }

      // Collect all errors (including warnings for valid records)
      if (validation.errors.length > 0) {
        allErrors.push({
          patient_id: record.patient_id,
          visit_id: record.visit_id,
          errors: validation.errors,
        });
      }
    }

    // Pre-ingestion validation: check all built HL7 messages against DBHDS structural rules
    // DBHDS rejects the ENTIRE batch if any message fails — catch problems before submitting
    let preIngestionResult: import('@/lib/dbhds-pre-ingestion').PreIngestionResult | null = null;

    if (validMessages.length > 0) {
      preIngestionResult = validatePreIngestion(
        validMessages.map(m => m.content),
        validCSBIds
      );

      if (!preIngestionResult.valid) {
        console.error(`Pre-ingestion validation failed: ${preIngestionResult.errors.length} errors in ${preIngestionResult.totalMessages} messages`);

        return NextResponse.json({
          success: false,
          batchId,
          totalRecords: records.length,
          validRecords: validCount,
          rejectedRecords: rejectedCount,
          preIngestionErrors: preIngestionResult.errors,
          preIngestionWarnings: preIngestionResult.warnings,
          message: `Batch blocked by pre-ingestion validation: ${preIngestionResult.errors.length} structural error(s) detected. DBHDS would reject the entire batch. Fix these before submitting.`,
          errors: allErrors.flatMap(e => e.errors),
        });
      }
    }

    // Determine submission mode and submit messages
    const submissionMode = getSubmissionMode();
    let hl7FilePath: string | null = null;
    let directSubmissionResults: Map<string, { success: boolean; ackCode: string | null; errors: Array<{ code: string; message: string; severity: string }> }> | null = null;

    if (validMessages.length > 0) {
      if (isDBHDSDirectEnabled() && submissionFormat === 'hl7_v28') {
        // Direct DBHDS API submission with chunking
        const dbhdsConfig = getDBHDSConfig();
        console.log(`Submitting ${validMessages.length} messages via ${getSubmissionModeLabel(submissionMode)} (chunk size: ${dbhdsConfig.chunkSize})`);

        const batchResult = await submitBatchChunked(
          validMessages.map(m => m.content),
          batchId,
          (completed, total) => {
            console.log(`Submitted ${completed}/${total} messages to ${customerConfig.agencyName}`);
          }
        );

        // Map results by tracking ID for later processing
        directSubmissionResults = new Map();
        batchResult.results.forEach((result, index) => {
          const msg = validMessages[index];
          directSubmissionResults!.set(msg.trackingId, {
            success: result.success,
            ackCode: result.ackCode,
            errors: result.errors.map(e => ({
              code: e.code,
              message: e.message,
              severity: e.severity,
            })),
          });
        });

        console.log(`${customerConfig.agencyName} submission: ${batchResult.accepted} accepted, ${batchResult.rejected} rejected, ${batchResult.warnings} warnings, ${batchResult.chunksTimedOut} chunks timed out, ${batchResult.pendingSftpAcks} pending SFTP ACKs`);
      } else {
        // File-based submission (Mirth pickup) with FHS/BHS/BTS/FTS wrapping per DBHDS v2.1 spec
        const hl7Builder = builder as HL7Builder;
        const batchFile = hl7Builder.buildBatchFile(
          validMessages.map(m => ({ content: m.content, trackingId: m.trackingId })),
          customerConfig,
        );
        hl7FilePath = path.join(MIRTH_OUTPUT_DIR, batchFile.fileName);
        fs.writeFileSync(hl7FilePath, batchFile.fileContent);
        console.log(`Wrote ${validMessages.length} records to ${hl7FilePath} (FHS/BHS wrapped) for pickup`);
      }
    }

    // Save batch record and track individual messages
    await runTransaction(async () => {
      // Insert batch
      const batchResult = await batchQueries.insert({
        batch_id: batchId,
        status: rejectedCount > 0 && validCount === 0 ? 'failed' : 'completed',
        total_records: records.length,
        valid_records: validCount,
        rejected_records: rejectedCount,
        hl7_file_path: hl7FilePath,
        started_at: now.toISOString(),
      });
      const batchDbId = batchResult?.id;

      // Update batch with completed timestamp
      await batchQueries.update({
        id: batchDbId,
        status: rejectedCount > 0 && validCount === 0 ? 'failed' : 'completed',
        total_records: records.length,
        valid_records: validCount,
        rejected_records: rejectedCount,
        hl7_file_path: hl7FilePath,
        completed_at: new Date().toISOString(),
      });

      // Track individual messages - include ACK status if using direct submission
      for (const msg of validMessages) {
        const directResult = directSubmissionResults?.get(msg.trackingId);
        const messageStatus = directResult
          ? (directResult.success ? 'accepted' : 'rejected')
          : 'pending'; // Pending if using Mirth/file-based (waiting for response)

        const hl7MsgResult = await hl7MessageQueries.insert({
          batch_id: batchDbId,
          patient_id: msg.record.patient_id,
          visit_id: msg.record.visit_id,
          message_control_id: msg.trackingId,
          message_type: msg.record.message_type,
          hl7_content: msg.content,
          status: messageStatus,
          validation_status: 'passed',
          validation_errors_json: directResult?.errors?.length
            ? JSON.stringify(directResult.errors)
            : null,
        });

        // If direct submission failed, create rejection queue entry
        if (directResult && !directResult.success && directResult.errors.length > 0) {
          const msgDbId = hl7MsgResult?.id;
          for (const err of directResult.errors) {
            await rejectionQueueQueries.insert({
              message_id: msgDbId,
              batch_id: batchDbId,
              patient_id: msg.record.patient_id,
              visit_id: msg.record.visit_id,
              error_source: 'dbhds_ack',
              error_category: 'dbhds_rejection',
              error_code: err.code,
              error_field: null,
              error_segment: null,
              error_description: err.message,
              current_value: null,
              valid_values_json: null,
              suggested_fix: null,
              fix_type: null,
              status: 'pending',
              priority: err.severity === 'fatal' ? 1 : 2,
            });
          }
        }
      }

      // Insert validation errors and create rejection queue entries for failed records
      for (const recordErrors of allErrors) {
        for (const error of recordErrors.errors) {
          // Store in validation_errors table
          await validationErrorQueries.insert({
            batch_id: batchDbId,
            patient_id: recordErrors.patient_id,
            visit_id: recordErrors.visit_id,
            rule_id: error.rule_id,
            field: error.field,
            segment: error.segment,
            severity: error.severity,
            message: error.message,
            value: error.value,
          });

          // Create rejection queue entry for fatal errors (pre-validation failures)
          if (error.severity === 'FATAL') {
            await rejectionQueueQueries.insert({
              message_id: null, // No message created for failed records
              batch_id: batchDbId,
              patient_id: recordErrors.patient_id,
              visit_id: recordErrors.visit_id,
              error_source: 'prevalidation',
              error_category: categorizePrevalidationError(error.rule_id),
              error_code: error.rule_id,
              error_field: error.field,
              error_segment: error.segment,
              error_description: error.message,
              current_value: error.value,
              valid_values_json: null,
              suggested_fix: null,
              fix_type: null,
              status: 'pending',
              priority: 2, // High priority for pre-validation failures
            });
          }
        }
      }

      // Mark change log entries as processed
      await changeLogQueries.markAllProcessed();

      return { batchDbId };
    });

    // Count direct submission results
    let directAccepted = 0;
    let directRejected = 0;
    if (directSubmissionResults) {
      directSubmissionResults.forEach(r => {
        if (r.success) directAccepted++;
        else directRejected++;
      });
    }

    return NextResponse.json({
      success: true,
      batchId,
      totalRecords: records.length,
      validRecords: validCount,
      rejectedRecords: rejectedCount,
      submissionFormat,
      agencyName: customerConfig.agencyName,
      submissionMode: getSubmissionModeLabel(submissionMode),
      preIngestionWarnings: preIngestionResult?.warnings || [],
      submissionDetails: isDBHDSDirectEnabled() && submissionFormat === 'hl7_v28'
        ? { method: 'direct', accepted: directAccepted, rejected: directRejected }
        : { method: 'file', filePath: hl7FilePath },
      errors: allErrors.flatMap(e => e.errors),
    });
  } catch (error) {
    console.error('Error executing pipeline:', error);
    return NextResponse.json(
      { error: 'Failed to execute pipeline', details: String(error) },
      { status: 500 }
    );
  }
}

// GET /api/pipeline - Get pipeline status
export async function GET() {
  try {
    // Get pending changes count
    const pendingChanges = await queryOne<{ count: string }>(
      'SELECT COUNT(*) as count FROM change_log WHERE processed = FALSE'
    );

    // Get last batch
    const lastBatch = await queryOne(
      'SELECT * FROM batches ORDER BY created_at DESC LIMIT 1'
    );

    // Get current submission mode
    const submissionMode = getSubmissionMode();
    const envMode = getEnvironmentMode();

    return NextResponse.json({
      pendingRecords: parseInt(pendingChanges?.count || '0', 10),
      lastBatch,
      submissionMode: getSubmissionModeLabel(submissionMode),
      submissionConfig: {
        mode: submissionMode,
        directEnabled: isDBHDSDirectEnabled(),
      },
      environmentMode: envMode,
      environmentModeLabel: getEnvironmentModeLabel(),
      isDemoMode: isDemoMode(),
    });
  } catch (error) {
    console.error('Error getting pipeline status:', error);
    return NextResponse.json(
      { error: 'Failed to get pipeline status' },
      { status: 500 }
    );
  }
}
