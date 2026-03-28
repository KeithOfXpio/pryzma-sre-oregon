/**
 * POST /api/test/run-volume
 *
 * Full volume test pipeline. Supports staged execution:
 *   ?stage=extract   — SP extraction only (staging -> extract API)
 *   ?stage=pipeline  — Pipeline + simulated DBHDS responses
 *   ?stage=feedback  — Write feedback to inbound staging
 *   (no stage)       — Run all stages sequentially
 */

import { NextRequest, NextResponse } from 'next/server';
import { execute, query, queryOne } from '@/lib/db';

// Base URL for self-calls
function getBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL;
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  return 'https://pryzma-sre-demo-production.up.railway.app';
}

// ── Stage 1: Extract ──
// Read pending VOL- records from staging_outbound, POST to /api/v1/extract in batches of 50
async function runExtractStage(): Promise<{
  total: number;
  accepted: number;
  rejected: number;
  errors: Array<{ consumer_id: string; error: string }>;
  duration_ms: number;
}> {
  const start = Date.now();
  const pending = await query<Record<string, unknown>>(
    `SELECT * FROM nextgen_staging_outbound WHERE status = 'pending' AND consumer_id LIKE 'VOL-%' ORDER BY id ASC`,
  );

  if (pending.length === 0) {
    return { total: 0, accepted: 0, rejected: 0, errors: [], duration_ms: Date.now() - start };
  }

  // Mark all as processing
  const ids = pending.map(r => r.id as number);
  await execute(
    `UPDATE nextgen_staging_outbound SET status = 'processing', updated_at = NOW() WHERE id = ANY($1::int[])`,
    [ids],
  );

  const BATCH_SIZE = 50;
  let totalAccepted = 0;
  let totalRejected = 0;
  const allErrors: Array<{ consumer_id: string; error: string }> = [];
  const baseUrl = getBaseUrl();

  for (let batch = 0; batch < pending.length; batch += BATCH_SIZE) {
    const slice = pending.slice(batch, batch + BATCH_SIZE);

    // Transform rows to extract format
    const records = slice.map(row => {
      const rec: Record<string, unknown> = {
        determined_msg_type: row.message_type || 'A01',
        consumer_id: row.consumer_id,
        visit_number: row.visit_number,
        first_name: row.first_name,
        last_name: row.last_name,
        middle_name: row.middle_name || undefined,
        date_of_birth: row.date_of_birth || undefined,
        gender_code: row.gender_code || undefined,
        race_code: row.race_code || undefined,
        hispanic_origin_code: row.hispanic_origin_code || undefined,
        military_status: row.military_status || undefined,
        ssn: row.ssn || undefined,
        street_address: row.street_address || undefined,
        city: row.city || undefined,
        state: row.state || 'VA',
        zip_code: row.zip_code || undefined,
        county_fips: row.county_fips || undefined,
        phone: row.phone || undefined,
        email: row.email || undefined,
        patient_class: row.patient_class || undefined,
        referral_source_code: row.referral_source_code || undefined,
        admission_date: row.admission_date || undefined,
        discharge_date: row.discharge_date || undefined,
        discharge_status: row.discharge_status || undefined,
        zaa_type_of_residence: row.type_of_residence || undefined,
        zaa_education_level: row.education_level || undefined,
        zaa_employment_status: row.employment_status || undefined,
        zaa_prior_episodes: row.prior_episodes || undefined,
        zaa_drug_type_primary: row.drug_type_primary || undefined,
        zaa_method_primary: row.method_primary || undefined,
        zaa_frequency_primary: row.frequency_primary || undefined,
        zaa_age_first_use_primary: row.age_first_use_primary || undefined,
        zaa_drug_type_secondary: row.drug_type_secondary || undefined,
        zaa_method_secondary: row.method_secondary || undefined,
        zaa_frequency_secondary: row.frequency_secondary || undefined,
        zaa_age_first_use_secondary: row.age_first_use_secondary || undefined,
        zaa_drug_type_tertiary: row.drug_type_tertiary || undefined,
        zaa_method_tertiary: row.method_tertiary || undefined,
        zaa_frequency_tertiary: row.frequency_tertiary || undefined,
        zaa_age_first_use_tertiary: row.age_first_use_tertiary || undefined,
        zaa_arrests_prior_30: row.arrests_prior_30_days || undefined,
        zaa_social_connectedness: row.social_connectedness || undefined,
        zaa_smi_sed_status: row.smi_sed_status || undefined,
        zaa_system_transaction_type: row.system_transaction_type || 'A',
        zaa_client_transaction_type: row.client_transaction_type || undefined,
        zaa_discharge_client_tran_type: row.discharge_client_transaction_type || undefined,
        zaa_pregnant_status: row.pregnant_status || undefined,
        zaa_gender_identity: row.gender_identity || undefined,
      };

      if (row.diagnosis_code) {
        rec.diagnoses = [{
          set_id: 1,
          code: row.diagnosis_code,
          start_date: row.diagnosis_start_date || undefined,
          type: row.diagnosis_type || 'A',
        }];
      }

      // Strip undefined
      const clean: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rec)) {
        if (v !== undefined) clean[k] = v;
      }
      return clean;
    });

    try {
      const res = await fetch(`${baseUrl}/api/v1/extract`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': 'pryzma-fairfax-demo-key-2025',
        },
        body: JSON.stringify({ agency_code: '101A', records }),
      });

      const data = await res.json();

      if (res.ok && data.results) {
        for (let i = 0; i < slice.length; i++) {
          const row = slice[i];
          const result = data.results[i];

          if (result?.status === 'accepted') {
            await execute(
              `UPDATE nextgen_staging_outbound SET status = 'sent', sent_at = NOW(), updated_at = NOW() WHERE id = $1`,
              [row.id],
            );
            totalAccepted++;
          } else {
            const errorMsg = result?.preflight_errors?.map(
              (e: { code: string; message: string }) => `${e.code}: ${e.message}`
            ).join('; ') || result?.error || 'Validation failed';
            await execute(
              `UPDATE nextgen_staging_outbound SET status = 'error', error_message = $1, updated_at = NOW() WHERE id = $2`,
              [errorMsg, row.id],
            );
            totalRejected++;
            allErrors.push({ consumer_id: row.consumer_id as string, error: errorMsg });
          }
        }
      } else {
        // Entire batch failed
        for (const row of slice) {
          await execute(
            `UPDATE nextgen_staging_outbound SET status = 'error', error_message = $1, updated_at = NOW() WHERE id = $2`,
            [data.error || 'Batch request failed', row.id],
          );
          totalRejected++;
          allErrors.push({ consumer_id: row.consumer_id as string, error: data.error || 'Batch failed' });
        }
      }
    } catch (err) {
      // Network error for this batch
      for (const row of slice) {
        await execute(
          `UPDATE nextgen_staging_outbound SET status = 'error', error_message = $1, updated_at = NOW() WHERE id = $2`,
          [`Network error: ${err instanceof Error ? err.message : String(err)}`, row.id],
        );
        totalRejected++;
        allErrors.push({ consumer_id: row.consumer_id as string, error: 'Network error' });
      }
    }
  }

  return {
    total: pending.length,
    accepted: totalAccepted,
    rejected: totalRejected,
    errors: allErrors.slice(0, 50), // cap error detail at 50
    duration_ms: Date.now() - start,
  };
}

// ── Stage 2: Pipeline + Simulated DBHDS ──
// Run the pipeline (HL7 generation) then simulate DBHDS ACK/NAK
async function runPipelineStage(): Promise<{
  batch_id: number | null;
  total_records: number;
  accepted: number;
  rejected_ae: number;
  rejected_ar: number;
  duration_ms: number;
}> {
  const start = Date.now();
  const baseUrl = getBaseUrl();

  // Run the real pipeline
  let batchId: number | null = null;
  let totalRecords = 0;

  try {
    const res = await fetch(`${baseUrl}/api/pipeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const data = await res.json();
    batchId = data.batch_id || null;
    totalRecords = data.total_records || 0;
  } catch {
    // Pipeline may not produce a batch if no records pending
  }

  // Now simulate DBHDS responses for hl7_messages associated with VOL- patients
  // Records from staging with errors should get AE/AR, valid ones get AA
  const errorOutbound = await query<{ consumer_id: string; error_message: string }>(
    `SELECT consumer_id, error_message FROM nextgen_staging_outbound WHERE consumer_id LIKE 'VOL-%' AND status = 'error'`,
  );
  const errorConsumerIds = new Set(errorOutbound.map(r => r.consumer_id));

  // Get all hl7_messages for VOL- patients
  const hl7Messages = await query<{ id: number; patient_id: number; status: string }>(
    `SELECT hm.id, hm.patient_id, hm.status
     FROM hl7_messages hm
     JOIN patients p ON hm.patient_id = p.id
     WHERE p.consumer_id LIKE 'VOL-%'
     AND hm.status IN ('generated', 'submitted', 'pending')`,
  );

  let accepted = 0;
  let rejectedAe = 0;
  let rejectedAr = 0;

  for (const msg of hl7Messages) {
    // Look up consumer_id
    const patient = await queryOne<{ consumer_id: string }>(
      `SELECT consumer_id FROM patients WHERE id = $1`,
      [msg.patient_id],
    );

    if (patient && errorConsumerIds.has(patient.consumer_id)) {
      // Simulate rejection — 75% AE, 25% AR
      const ackCode = Math.random() < 0.75 ? 'AE' : 'AR';
      await execute(
        `UPDATE hl7_messages SET status = 'rejected', updated_at = NOW() WHERE id = $1`,
        [msg.id],
      );
      if (ackCode === 'AE') rejectedAe++;
      else rejectedAr++;
    } else {
      // Simulate acceptance
      await execute(
        `UPDATE hl7_messages SET status = 'accepted', updated_at = NOW() WHERE id = $1`,
        [msg.id],
      );
      accepted++;
    }
  }

  return {
    batch_id: batchId,
    total_records: totalRecords,
    accepted,
    rejected_ae: rejectedAe,
    rejected_ar: rejectedAr,
    duration_ms: Date.now() - start,
  };
}

// ── Stage 3: Feedback ──
// Write rejection feedback to nextgen_staging_inbound
async function runFeedbackStage(): Promise<{
  feedback_written: number;
  accepted_written: number;
  rejected_written: number;
  by_clinician: Record<string, { total: number; accepted: number; rejected: number }>;
  duration_ms: number;
}> {
  const start = Date.now();

  // Clear existing VOL- inbound feedback
  await execute(`DELETE FROM nextgen_staging_inbound WHERE consumer_id LIKE 'VOL-%'`);

  // Get all VOL- outbound records with their status and clinician
  const outbound = await query<{
    consumer_id: string;
    visit_number: string;
    message_type: string;
    status: string;
    error_message: string | null;
    clinician_id: string | null;
  }>(
    `SELECT consumer_id, visit_number, message_type, status, error_message, clinician_id
     FROM nextgen_staging_outbound
     WHERE consumer_id LIKE 'VOL-%'
     ORDER BY id`,
  );

  const byClinician: Record<string, { total: number; accepted: number; rejected: number }> = {};
  let acceptedWritten = 0;
  let rejectedWritten = 0;

  // Batch insert feedback
  const BATCH_SIZE = 100;
  for (let batch = 0; batch < outbound.length; batch += BATCH_SIZE) {
    const slice = outbound.slice(batch, batch + BATCH_SIZE);
    const values: unknown[] = [];
    const rows: string[] = [];

    for (let i = 0; i < slice.length; i++) {
      const rec = slice[i];
      const clinician = rec.clinician_id || 'UNKNOWN';
      if (!byClinician[clinician]) {
        byClinician[clinician] = { total: 0, accepted: 0, rejected: 0 };
      }
      byClinician[clinician].total++;

      const isRejected = rec.status === 'error';
      const submissionStatus = isRejected ? 'rejected' : 'accepted';

      if (isRejected) {
        byClinician[clinician].rejected++;
        rejectedWritten++;

        // Parse error_message for field/code details
        let errorField = 'unknown';
        let errorCode = 'VAL-ERR';
        const errorMsg = rec.error_message || 'Validation error';
        let severity = 'FATAL';

        // Try to extract field from common patterns
        if (errorMsg.includes('race')) errorField = 'race_code';
        else if (errorMsg.includes('education')) errorField = 'education_level';
        else if (errorMsg.includes('consumer')) errorField = 'consumer_id';
        else if (errorMsg.includes('drug') || errorMsg.includes('substance')) errorField = 'drug_type_primary';
        else if (errorMsg.includes('residence')) errorField = 'type_of_residence';
        else if (errorMsg.includes('employment')) errorField = 'employment_status';

        // Extract code if present (pattern: CODE-123: message)
        const codeMatch = errorMsg.match(/^([A-Z]+-[A-Z0-9-]+):/);
        if (codeMatch) errorCode = codeMatch[1];

        if (errorMsg.toLowerCase().includes('warning')) severity = 'WARNING';

        const offset = i * 9;
        values.push(
          rec.consumer_id, rec.visit_number, rec.message_type,
          submissionStatus, errorField, errorCode, errorMsg, severity, clinician,
        );
        rows.push(`($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8}, $${offset + 9})`);
      } else {
        byClinician[clinician].accepted++;
        acceptedWritten++;

        const offset = i * 9;
        values.push(
          rec.consumer_id, rec.visit_number, rec.message_type,
          submissionStatus, null, null, null, null, clinician,
        );
        rows.push(`($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8}, $${offset + 9})`);
      }
    }

    if (rows.length > 0) {
      await execute(
        `INSERT INTO nextgen_staging_inbound (consumer_id, visit_number, message_type, submission_status, error_field, error_code, error_message, severity, clinician_id) VALUES ${rows.join(', ')}`,
        values,
      );
    }
  }

  return {
    feedback_written: acceptedWritten + rejectedWritten,
    accepted_written: acceptedWritten,
    rejected_written: rejectedWritten,
    by_clinician: byClinician,
    duration_ms: Date.now() - start,
  };
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const stage = request.nextUrl.searchParams.get('stage');

  try {
    if (stage === 'extract') {
      const result = await runExtractStage();
      return NextResponse.json({ stage: 'extract', ...result });
    }

    if (stage === 'pipeline') {
      const result = await runPipelineStage();
      return NextResponse.json({ stage: 'pipeline', ...result });
    }

    if (stage === 'feedback') {
      const result = await runFeedbackStage();
      return NextResponse.json({ stage: 'feedback', ...result });
    }

    // Run all stages
    const extractResult = await runExtractStage();
    const pipelineResult = await runPipelineStage();
    const feedbackResult = await runFeedbackStage();

    const totalDuration = Date.now() - startTime;

    return NextResponse.json({
      total_processed: extractResult.total,
      accepted: extractResult.accepted,
      rejected_ae: pipelineResult.rejected_ae,
      rejected_ar: pipelineResult.rejected_ar,
      rejected_extract: extractResult.rejected,
      feedback_written: feedbackResult.feedback_written,
      by_clinician: feedbackResult.by_clinician,
      stages: {
        extract: {
          total: extractResult.total,
          accepted: extractResult.accepted,
          rejected: extractResult.rejected,
          duration_ms: extractResult.duration_ms,
        },
        pipeline: {
          batch_id: pipelineResult.batch_id,
          total_records: pipelineResult.total_records,
          accepted: pipelineResult.accepted,
          rejected_ae: pipelineResult.rejected_ae,
          rejected_ar: pipelineResult.rejected_ar,
          duration_ms: pipelineResult.duration_ms,
        },
        feedback: {
          written: feedbackResult.feedback_written,
          accepted: feedbackResult.accepted_written,
          rejected: feedbackResult.rejected_written,
          duration_ms: feedbackResult.duration_ms,
        },
      },
      duration_ms: totalDuration,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `Volume test failed: ${error instanceof Error ? error.message : String(error)}` },
      { status: 500 },
    );
  }
}
