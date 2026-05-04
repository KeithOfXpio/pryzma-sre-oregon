// Pryzma SRE - Batch Submit API
//
// Creates a submission batch from released hold queue records.
// This is the ADT batch creation path — VIDES uses /api/batches/vides/submit.
//
// Two paths feed this endpoint:
//   1. Manual: Staff releases records in Pending UI → "Run New Batch" on Batches page
//   2. Automated: Production Pre-Flight auto-releases clean records → scheduled/triggered batch
//
// Gate rule: Records with unresolved FATAL errors are excluded by the SQL query.
// No re-validation is performed — records were validated at Pre-Flight time.

import { NextRequest, NextResponse } from 'next/server';
import {
  query,
  batchQueries,
  hl7MessageQueries,
  rejectionQueueQueries,
  holdQueueQueries,
  runTransaction,
  customerQueries,
} from '@/lib/db';
import {
  isDBHDSDirectEnabled,
  submitBatchChunked,
  getDBHDSConfig,
  getSubmissionMode,
  getSubmissionModeLabel,
} from '@/lib/agencies/dbhds/dbhds-client';
import { validatePreIngestion } from '@/lib/agencies/dbhds/dbhds-pre-ingestion';
import { getSubmissionBuilder } from '@/lib/submission/builder-factory';
import type {
  PatientRecord,
  DiagnosisRecord,
  InsuranceRecord,
  SubmissionCustomerConfig,
} from '@/lib/submission/index';

// GET /api/batches/submit — Pre-submission count for confirmation modal
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get('customer_id');

    if (!customerId) {
      return NextResponse.json({ error: 'customer_id is required' }, { status: 400 });
    }

    const cid = parseInt(customerId, 10);
    const customer = await customerQueries.getById(cid);
    if (!customer) {
      return NextResponse.json({ error: `Customer ${cid} not found` }, { status: 404 });
    }

    const counts = await holdQueueQueries.getReleasedCount(cid);

    return NextResponse.json({
      releasedCount: parseInt(counts?.total || '0', 10),
      manuallyReleased: parseInt(counts?.manually_released || '0', 10),
      autoReleased: parseInt(counts?.auto_released || '0', 10),
      customerName: customer.name,
    });
  } catch (error) {
    console.error('GET /api/batches/submit error:', error);
    return NextResponse.json(
      { error: 'Failed to get released count', details: String(error) },
      { status: 500 }
    );
  }
}

// POST /api/batches/submit — Create batch from released hold queue records
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { customer_id } = data;

    if (!customer_id) {
      return NextResponse.json({ error: 'customer_id is required' }, { status: 400 });
    }

    // Resolve customer and agency
    const customer = await customerQueries.getById(customer_id);
    if (!customer) {
      return NextResponse.json({ error: `Customer ${customer_id} not found` }, { status: 404 });
    }

    const agencyId = customer.agency_id;
    const agencyCode = customer.agency_reporting_code || customer.agency_code;
    const submissionFormat = customer.submission_format || 'hl7_v28';
    const customerConfig: SubmissionCustomerConfig = {
      agencyCode,
      agencyName: customer.agency_name,
      customerName: customer.name,
      ehrSystem: customer.ehr_system || 'EHR',
      submissionFormat,
      agencyId,
      receivingApp: (customer.config_json as any)?.receivingApp,
      batchReceivingApp: (customer.config_json as any)?.batchReceivingApp,
    };

    // Get released records from hold queue (fatal error gate enforced in SQL)
    const records = await holdQueueQueries.getReleasedForSubmission(customer_id);

    if (records.length === 0) {
      return NextResponse.json({
        success: false,
        message: 'No released records available for submission. Release records from the Pending page first.',
      });
    }

    // Get the builder for this format
    const builder = getSubmissionBuilder(submissionFormat);

    // Generate batch ID
    const now = new Date();
    const batchId = `BATCH-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${now.getTime().toString().slice(-6)}`;

    // Load valid CSB IDs for pre-ingestion validation
    const allCustomers = await query<{ agency_reporting_code: string }>(
      'SELECT agency_reporting_code FROM customers WHERE active = true AND agency_reporting_code IS NOT NULL'
    );
    const validCSBIds = allCustomers.map(c => c.agency_reporting_code);

    // Build HL7 messages for each released record (no re-validation)
    const validMessages: { content: string; trackingId: string; record: PatientRecord; holdQueueId: number }[] = [];

    for (const record of records) {
      const diagnoses = await query<DiagnosisRecord>(
        'SELECT * FROM diagnoses WHERE visit_id = $1 ORDER BY set_id',
        [record.visit_id]
      );
      const insurances = await query<InsuranceRecord>(
        'SELECT * FROM insurances WHERE patient_id = $1 ORDER BY set_id',
        [record.patient_id]
      );

      const buildResult = builder.buildRecord(record as PatientRecord, diagnoses, insurances, customerConfig);
      validMessages.push({
        content: buildResult.content,
        trackingId: buildResult.trackingId,
        record: record as PatientRecord,
        holdQueueId: record.hold_queue_id,
      });
    }

    // Pre-ingestion validation — DBHDS rejects the entire batch on structural errors
    if (validMessages.length > 0) {
      const preIngestionResult = validatePreIngestion(
        validMessages.map(m => m.content),
        validCSBIds
      );

      if (!preIngestionResult.valid) {
        console.error(`Batch submit pre-ingestion failed: ${preIngestionResult.errors.length} errors`);
        return NextResponse.json({
          success: false,
          batchId,
          totalRecords: records.length,
          preIngestionErrors: preIngestionResult.errors,
          preIngestionWarnings: preIngestionResult.warnings,
          message: `Batch blocked by pre-ingestion validation: ${preIngestionResult.errors.length} structural error(s). Fix these before submitting.`,
        });
      }
    }

    // Submit via DBHDS direct API if enabled
    const submissionMode = getSubmissionMode();
    let directSubmissionResults: Map<string, { success: boolean; ackCode: string | null; errors: Array<{ code: string; message: string; severity: string }> }> | null = null;

    if (isDBHDSDirectEnabled() && submissionFormat === 'hl7_v28') {
      const dbhdsConfig = getDBHDSConfig();
      console.log(`Batch submit: ${validMessages.length} messages via ${getSubmissionModeLabel(submissionMode)} (chunk size: ${dbhdsConfig.chunkSize})`);

      const batchResult = await submitBatchChunked(
        validMessages.map(m => m.content),
        batchId,
        (completed, total) => {
          console.log(`Batch submit: ${completed}/${total} messages to ${customerConfig.agencyName}`);
        }
      );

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

      console.log(`Batch submit: ${batchResult.accepted} accepted, ${batchResult.rejected} rejected`);
    } else {
      console.log(`Batch submit: Built ${validMessages.length} HL7 messages but direct API not enabled`);
    }

    // Save batch + messages + mark hold queue as submitted (all in one transaction)
    let directAccepted = 0;
    let directRejected = 0;

    await runTransaction(async () => {
      const batchResult = await batchQueries.insert({
        batch_id: batchId,
        status: 'completed',
        total_records: validMessages.length,
        valid_records: validMessages.length,
        rejected_records: 0,
        hl7_file_path: null,
        started_at: now.toISOString(),
      });
      const batchDbId = batchResult?.id;

      await batchQueries.update({
        id: batchDbId,
        status: 'completed',
        total_records: validMessages.length,
        valid_records: validMessages.length,
        rejected_records: 0,
        hl7_file_path: null,
        completed_at: new Date().toISOString(),
      });

      // Track individual messages
      const holdQueueIds: number[] = [];
      for (const msg of validMessages) {
        const directResult = directSubmissionResults?.get(msg.trackingId);
        const messageStatus = directResult
          ? (directResult.success ? 'accepted' : 'rejected')
          : 'pending';

        if (directResult?.success) directAccepted++;
        else if (directResult && !directResult.success) directRejected++;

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

        // Create rejection queue entries for DBHDS-rejected messages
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

        // Update visit with last submitted timestamp
        await query(
          'UPDATE patient_visits SET last_submitted_at = NOW(), last_submitted_type = $1 WHERE id = $2',
          [msg.record.message_type, msg.record.visit_id]
        );

        holdQueueIds.push(msg.holdQueueId);
      }

      // Mark all source hold queue records as submitted
      await holdQueueQueries.markSubmitted(holdQueueIds, batchDbId);
    });

    return NextResponse.json({
      success: true,
      batchId,
      totalRecords: validMessages.length,
      validRecords: validMessages.length,
      submissionFormat,
      agencyName: customerConfig.agencyName,
      submissionMode: getSubmissionModeLabel(submissionMode),
      submissionDetails: isDBHDSDirectEnabled() && submissionFormat === 'hl7_v28'
        ? { method: 'direct', accepted: directAccepted, rejected: directRejected }
        : { method: 'queued', message: 'HL7 messages built and queued for submission' },
    });
  } catch (error) {
    console.error('POST /api/batches/submit error:', error);
    return NextResponse.json(
      { error: 'Failed to create batch', details: String(error) },
      { status: 500 }
    );
  }
}
