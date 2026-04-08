// Pryzma SRE - Pre-flight Validation API
//
// PIPELINE ROLE: ERROR FIX — validates records without submitting.
// Part of the two-phase batch workflow (11am preflight -> 3pm submission).
//
// Pre-Flight runs validation as a dry run, generates fix files for staff
// to correct errors in their EHR, and supports "Retry Failed" to re-check
// previously failed records. This is the ERROR FIX step — distinct from
// the Pending page (GATEKEEPER) which controls release timing.
//
// ADT: Validates against DBHDS rules, generates HL7-referenced fix files.
// VIDES: Validates against WaMS rules (matching IDs, assessment completeness,
//   age checks), generates assessment-specific fix files.
import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, execute, runTransaction, agencyQueries, customerQueries, holdQueueQueries } from '@/lib/db';
import { isProductionMode } from '@/lib/dbhds-client';
import {
  validateRecordForAgency,
  RecordToValidate,
} from '@/lib/validation-engine-db';
import { buildValidationRecord } from '@/lib/field-metadata';
import { generateFixFile, PreflightError } from '@/lib/fix-file-generator';
import { getAllCodeTablesForAgency } from '@/lib/db-lookups';
import type { PatientRecord } from '@/lib/submission/index';
import path from 'path';
const OUTPUT_DIR = path.join(process.cwd(), 'output', 'fix-files');

// Preflight batch type
interface PreflightBatch {
  id: number;
  preflight_id: string;
  status: string;
  total_records: number;
  valid_records: number;
  rejected_records: number;
  created_at: string;
  completed_at: string | null;
}

// Format date for validation
function safeFormatDate(dateVal: string | Date | null | undefined): string | undefined {
  if (!dateVal) return undefined;
  if (dateVal instanceof Date) {
    return dateVal.toISOString().slice(0, 10).replace(/-/g, '');
  }
  const date = new Date(String(dateVal));
  return date.toISOString().slice(0, 10).replace(/-/g, '');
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

// POST /api/pipeline/preflight - Run pre-flight validation
export async function POST(request: NextRequest) {
  try {
    const data = await request.json().catch(() => ({}));
    const { visitIds, customer_id, generateFile = true, sendNotifications = true } = data;

    // Resolve customer and agency — default to Fairfax CSB for backward compat
    let agencyId: number;
    let agencyCode: string;
    let resolvedCustomerId: number;
    let holdDurationDays: number;
    if (customer_id) {
      const customer = await customerQueries.getById(customer_id);
      if (!customer) {
        return NextResponse.json({ error: `Customer ${customer_id} not found` }, { status: 404 });
      }
      agencyId = customer.agency_id;
      agencyCode = customer.agency_code;
      resolvedCustomerId = customer.id;
      holdDurationDays = customer.config_json?.holdDurationDays ?? 3;
    } else {
      const defaultCustomer = await customerQueries.getByCode('fairfax_csb');
      if (defaultCustomer) {
        agencyId = defaultCustomer.agency_id;
        agencyCode = defaultCustomer.agency_code;
        resolvedCustomerId = defaultCustomer.id;
        holdDurationDays = defaultCustomer.config_json?.holdDurationDays ?? 3;
      } else {
        return NextResponse.json(
          { success: false, error: 'No active customer found. Provide customer_id in the request or ensure at least one customer is seeded.' },
          { status: 400 }
        );
      }
    }

    // Load DB-driven lookup tables for this agency (used by fix file generator)
    const lookups = await getAllCodeTablesForAgency(agencyId);

    // Generate preflight ID
    const now = new Date();
    const preflightId = `PF-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${now.getTime().toString().slice(-6)}`;

    console.log(`Starting pre-flight validation: ${preflightId}`);

    // Query for records to validate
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
        success: true,
        preflightId,
        message: 'No records to validate',
        totalRecords: 0,
        validRecords: 0,
        errorRecords: 0,
      });
    }

    // Validate each record — track per-record results for hold queue population
    const validRecords: PatientRecord[] = [];
    const preflightErrors: PreflightError[] = [];
    let fatalCount = 0;
    let warningCount = 0;

    // Per-record validation results for hold queue insertion
    interface RecordValidationResult {
      record: PatientRecord;
      passed: boolean;
      errors: Array<{ code: string; field: string; message: string; severity: string }>;
    }
    const recordResults: RecordValidationResult[] = [];

    for (const record of records) {
      const validationRecord = await toValidationRecord(record, agencyCode);
      const result = await validateRecordForAgency(validationRecord, agencyId);

      const recordErrors: RecordValidationResult['errors'] = [];

      if (result.valid) {
        validRecords.push(record);
      }

      // Collect errors
      for (const error of result.errors) {
        fatalCount++;
        recordErrors.push({ code: error.code, field: error.field, message: error.message, severity: 'FATAL' });
        preflightErrors.push({
          patient_id: record.patient_id,
          consumer_id: record.consumer_id,
          patient_name: `${record.last_name}, ${record.first_name}`,
          visit_id: record.visit_id,
          visit_number: record.visit_number,
          error_code: error.code,
          error_field: error.field,
          error_segment: error.segment,
          error_message: error.message,
          current_value: error.currentValue,
          valid_values: error.validValues || [],
          priority: 'FATAL',
          message_type: record.message_type,
          error_source: 'preflight',
        });
      }

      // Collect warnings
      for (const warning of result.warnings) {
        warningCount++;
        recordErrors.push({ code: warning.code, field: warning.field, message: warning.message, severity: 'WARNING' });
        preflightErrors.push({
          patient_id: record.patient_id,
          consumer_id: record.consumer_id,
          patient_name: `${record.last_name}, ${record.first_name}`,
          visit_id: record.visit_id,
          visit_number: record.visit_number,
          error_code: warning.code,
          error_field: warning.field,
          error_segment: warning.segment,
          error_message: warning.message,
          current_value: warning.currentValue,
          valid_values: warning.validValues || [],
          priority: 'WARNING',
          message_type: record.message_type,
          error_source: 'preflight',
        });
      }

      // Check for missing locked encounter document (A01 admissions require one).
      // A missing document indicates a non-valid clinical record even though
      // it isn't technically required by the HL7 spec.
      const documentRequired = record.message_type === 'A01';
      let recordPassed = result.valid;
      if (documentRequired) {
        const docError = {
          code: 'DOC-MISSING',
          field: 'encounter_document',
          message: 'Missing locked encounter document — clinical record incomplete',
          severity: 'FATAL',
        };
        recordErrors.push(docError);
        preflightErrors.push({
          patient_id: record.patient_id,
          consumer_id: record.consumer_id,
          patient_name: `${record.last_name}, ${record.first_name}`,
          visit_id: record.visit_id,
          visit_number: record.visit_number,
          error_code: 'DOC-MISSING',
          error_field: 'encounter_document',
          error_segment: 'PV1',
          error_message: 'Missing locked encounter document — clinical record incomplete',
          current_value: 'Not present',
          valid_values: ['Locked encounter document required for admission records'],
          priority: 'FATAL',
          message_type: record.message_type,
          error_source: 'preflight',
        });
        fatalCount++;
        // Remove from validRecords if it was added (passed validation but missing doc)
        if (result.valid) {
          const idx = validRecords.indexOf(record);
          if (idx !== -1) validRecords.splice(idx, 1);
        }
        recordPassed = false;
      }

      recordResults.push({
        record,
        passed: recordPassed,
        errors: recordErrors,
      });
    }

    // Generate fix file if there are errors
    let fixFileResult = null;
    if (generateFile && preflightErrors.length > 0) {
      fixFileResult = await generateFixFile(preflightId, preflightErrors, OUTPUT_DIR, lookups);
      console.log(`Fix file generated: ${fixFileResult.filePath}`);
    }

    // Calculate scheduled submission time (3pm today or tomorrow if past 3pm)
    const submissionTime = new Date(now);
    submissionTime.setHours(15, 0, 0, 0);
    if (now.getHours() >= 15) {
      submissionTime.setDate(submissionTime.getDate() + 1);
    }

    // Store preflight batch and errors in database
    let preflightBatchId: number | undefined;
    await runTransaction(async () => {
      // Insert preflight batch
      const preflightResult = await execute(
        `INSERT INTO preflight_batches (
          preflight_id, status, total_records, valid_records, error_records,
          fix_file_path, fix_file_generated_at, scheduled_submission_time
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [
          preflightId,
          preflightErrors.length > 0 ? 'errors_found' : 'all_clean',
          records.length,
          validRecords.length,
          records.length - validRecords.length,
          fixFileResult?.filePath || null,
          fixFileResult ? now.toISOString() : null,
          submissionTime.toISOString(),
        ]
      );
      preflightBatchId = preflightResult.rows[0]?.id;

      // Insert error status records
      for (const error of preflightErrors) {
        await execute(
          `INSERT INTO preflight_error_status (
            preflight_batch_id, patient_id, visit_id, error_code, error_field,
            error_segment, error_message, original_value, valid_values_json,
            status, priority
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            preflightBatchId,
            error.patient_id,
            error.visit_id,
            error.error_code,
            error.error_field,
            error.error_segment,
            error.error_message,
            error.current_value,
            JSON.stringify(error.valid_values),
            'pending',
            error.priority === 'FATAL' ? 1 : 2,
          ]
        );
      }

      // ── Populate submission hold queue ──
      // Every validated record enters the hold queue (clean or with errors).
      // The hold duration comes from the customer's config_json.holdDurationDays.
      const holdUntil = new Date(now.getTime() + holdDurationDays * 24 * 60 * 60 * 1000);

      for (const { record, passed, errors: recErrors } of recordResults) {
        const recordDate = record.admission_date
          ? new Date(String(record.admission_date)).toISOString().slice(0, 10)
          : now.toISOString().slice(0, 10);

        await holdQueueQueries.insert({
          patient_id: record.patient_id,
          visit_id: record.visit_id,
          customer_id: resolvedCustomerId,
          hold_until: holdUntil.toISOString(),
          record_date: recordDate,
          validation_passed: passed,
          validation_errors_json: recErrors.length > 0 ? recErrors : null,
          document_required: record.message_type === 'A01',
          message_type: record.message_type,
          preflight_batch_id: preflightBatchId,
        });
      }

      // Create notification records if notifications enabled
      if (sendNotifications && preflightErrors.length > 0) {
        // Email notification
        await execute(
          `INSERT INTO preflight_notifications (
            preflight_batch_id, notification_type, status
          ) VALUES ($1, $2, $3)`,
          [preflightBatchId, 'email', 'pending']
        );

        // SFTP notification
        await execute(
          `INSERT INTO preflight_notifications (
            preflight_batch_id, notification_type, file_path, status
          ) VALUES ($1, $2, $3, $4)`,
          [preflightBatchId, 'sftp', fixFileResult?.filePath || null, 'pending']
        );

        // NextGen API push
        await execute(
          `INSERT INTO preflight_notifications (
            preflight_batch_id, notification_type, status
          ) VALUES ($1, $2, $3)`,
          [preflightBatchId, 'api_push', 'pending']
        );
      }
    });

    // Production mode: auto-release clean records immediately (bypasses hold timer).
    // Fatal errors and document gate violations stay held for manual review.
    let autoReleasedCount = 0;
    if (isProductionMode() && preflightBatchId) {
      autoReleasedCount = await holdQueueQueries.autoReleaseClean(resolvedCustomerId, preflightBatchId);
      console.log(`Production mode: auto-released ${autoReleasedCount} of ${records.length} records (preflight ${preflightId})`);
    }

    return NextResponse.json({
      success: true,
      preflightId,
      totalRecords: records.length,
      validRecords: validRecords.length,
      errorRecords: records.length - validRecords.length,
      fatalErrors: fatalCount,
      warnings: warningCount,
      autoReleasedCount,
      scheduledSubmission: submissionTime.toISOString(),
      fixFile: fixFileResult
        ? {
            path: fixFileResult.filePath,
            fileName: fixFileResult.fileName,
            errorCount: fixFileResult.errorCount,
          }
        : null,
      notificationsQueued: sendNotifications && preflightErrors.length > 0,
      holdQueueEntries: recordResults.length,
      holdDurationDays,
    });
  } catch (error) {
    console.error('Error running pre-flight validation:', error);
    return NextResponse.json(
      { error: 'Failed to run pre-flight validation', details: String(error) },
      { status: 500 }
    );
  }
}

// GET /api/pipeline/preflight - Get preflight status
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const preflightId = searchParams.get('id');

    if (preflightId) {
      // Get specific preflight batch
      const batch = await queryOne<PreflightBatch>(
        `SELECT * FROM preflight_batches WHERE preflight_id = $1`,
        [preflightId]
      );

      if (!batch) {
        return NextResponse.json(
          { error: 'Preflight batch not found' },
          { status: 404 }
        );
      }

      // Get error status with days old and message type
      const errors = await query(
        `SELECT
          pes.*,
          p.consumer_id,
          p.first_name,
          p.last_name,
          v.visit_number,
          v.message_type,
          EXTRACT(DAY FROM (NOW() - pes.created_at))::integer as days_old
        FROM preflight_error_status pes
        LEFT JOIN patients p ON pes.patient_id = p.id
        LEFT JOIN patient_visits v ON pes.visit_id = v.id
        WHERE pes.preflight_batch_id = $1
        ORDER BY pes.priority, pes.created_at`,
        [batch.id]
      );

      // Get notification status
      const notifications = await query(
        `SELECT * FROM preflight_notifications WHERE preflight_batch_id = $1`,
        [batch.id]
      );

      // Calculate fix progress
      const fixedCount = errors.filter((e: { status: string }) => e.status === 'fixed').length;
      const pendingCount = errors.filter((e: { status: string }) => e.status === 'pending').length;
      const fatalPending = errors.filter(
        (e: { status: string; priority: number }) => e.status === 'pending' && e.priority === 1
      ).length;

      return NextResponse.json({
        batch,
        errors,
        notifications,
        progress: {
          total: errors.length,
          fixed: fixedCount,
          pending: pendingCount,
          fatalPending,
          percentFixed: errors.length > 0 ? Math.round((fixedCount / errors.length) * 100) : 100,
        },
      });
    }

    // Get today's preflight (or most recent), scoped to customer
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const customerId = searchParams.get('customer_id');
    const customerCondition = customerId ? 'AND customer_id = $2' : '';
    const customerParams = customerId ? [todayStart.toISOString(), parseInt(customerId, 10)] : [todayStart.toISOString()];

    const recentBatches = await query(
      `SELECT * FROM preflight_batches
       WHERE created_at >= $1 ${customerCondition}
       ORDER BY created_at DESC
       LIMIT 5`,
      customerParams
    );

    // Get summary stats for today
    const summary = await queryOne(`
      SELECT
        COUNT(*) as total_batches,
        SUM(total_records) as total_records,
        SUM(valid_records) as total_valid,
        SUM(error_records) as total_errors
      FROM preflight_batches
      WHERE created_at >= $1 ${customerCondition}
    `, customerParams);

    // Get overall pending error count, scoped to customer via preflight_batches
    const pendingErrors = customerId
      ? await queryOne<{ count: string }>(`
          SELECT COUNT(*) as count
          FROM preflight_error_status pes
          JOIN preflight_batches pb ON pes.preflight_batch_id = pb.id
          WHERE pes.status = 'pending'
            AND pb.customer_id = $1
        `, [parseInt(customerId, 10)])
      : await queryOne<{ count: string }>(`
          SELECT COUNT(*) as count
          FROM preflight_error_status
          WHERE status = 'pending'
        `);

    return NextResponse.json({
      recentBatches,
      summary: summary || { total_batches: 0, total_records: 0, total_valid: 0, total_errors: 0 },
      pendingErrorCount: parseInt(pendingErrors?.count || '0', 10),
    });
  } catch (error) {
    console.error('Error getting preflight status:', error);
    return NextResponse.json(
      { error: 'Failed to get preflight status', details: String(error) },
      { status: 500 }
    );
  }
}

// PATCH /api/pipeline/preflight - Mark errors as fixed
export async function PATCH(request: NextRequest) {
  try {
    const data = await request.json();
    const { errorIds, fixedValue, fixedBy } = data;

    if (!errorIds || !Array.isArray(errorIds) || errorIds.length === 0) {
      return NextResponse.json(
        { error: 'errorIds array is required' },
        { status: 400 }
      );
    }

    const placeholders = errorIds.map((_: number, i: number) => `$${i + 3}`).join(',');
    await execute(
      `UPDATE preflight_error_status
       SET status = 'fixed', fixed_value = $1, fixed_by = $2, fixed_at = NOW()
       WHERE id IN (${placeholders})`,
      [fixedValue, fixedBy || 'system', ...errorIds]
    );

    return NextResponse.json({
      success: true,
      fixedCount: errorIds.length,
    });
  } catch (error) {
    console.error('Error marking errors as fixed:', error);
    return NextResponse.json(
      { error: 'Failed to mark errors as fixed', details: String(error) },
      { status: 500 }
    );
  }
}
