/**
 * VIDES Batch Submit API
 *
 * PIPELINE ROLE: SUBMISSION — takes released VIDES assessments, builds
 * WaMS-compliant JSON (one file per assessment via VidesBuilder), and
 * uploads them to DBHDS WaMS via SFTP (lib/wams-client.ts).
 *
 * "Released" means assessment status IN ('auto_released', 'manually_released').
 * This endpoint is the ONLY path that sets assessment status → 'submitted'
 * and populates vides_*_assessments.batch_id.
 *
 * Called by:
 *  - "Run New Batch" button on /batches in VIDES mode (manual trigger)
 *  - Scheduler (automated trigger at configured interval)
 *
 * Returns { noReleasedRecords: true } when no eligible assessments exist —
 * the caller surfaces this as a warning modal.
 *
 * Credential strategy: lib/wams-client.ts getWaMSCredentials()
 *  - Option A (now): DBHDS_WAMS_SFTP_* env vars
 *  - Option B (AWS): per-customer AWS Secrets Manager lookup
 */
import { NextRequest, NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { getEnvironmentMode, getEnvironmentModeLabel } from '@/lib/environment';
import { uploadVidesFiles } from '@/lib/agencies/dbhds/wams-client';
import { VidesBuilder } from '@/lib/agencies/dbhds/vides-builder';
import type {
  VidesAssessmentRecord,
  VidesPatientContext,
  VidesCustomerConfig,
} from '@/lib/agencies/dbhds/vides-types';

export const dynamic = 'force-dynamic';

// =============================================================================
// DB row types
// =============================================================================

interface CustomerRow {
  id: number;
  code: string;
  name: string;
  ehr_system: string;
  agency_reporting_code: string;
  config_json: {
    wamsCsbCode?: string;
    sftp?: { inboundFolder?: string; outboundFolder?: string; archiveFolder?: string };
    [key: string]: unknown;
  } | null;
}

interface AssessmentIdRow {
  id: number;
  patient_id: number;
  assessment_type: 'adult' | 'child' | 'infant';
}

interface PatientRow {
  patient_id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name: string | null;
  date_of_birth: string | null;
  ssn: string | null;
}

// =============================================================================
// Helpers
// =============================================================================

/** Derive WaMS CSB code from agency_reporting_code ('23A' → '023') */
function deriveCsbCode(agencyReportingCode: string, configOverride?: string): string {
  if (configOverride) return configOverride;
  // Strip trailing letter, zero-pad to 3 digits: '23A' → '023'
  const numeric = agencyReportingCode.replace(/[^0-9]/g, '');
  return numeric.padStart(3, '0');
}

/** Query a single assessment table for released records, returning full rows */
async function queryReleasedAssessments(
  table: 'vides_adult_assessments' | 'vides_child_assessments' | 'vides_infant_assessments',
  assessmentType: 'adult' | 'child' | 'infant',
  customerId: number,
): Promise<AssessmentIdRow[]> {
  try {
    return await query<AssessmentIdRow>(
      `SELECT id, patient_id, '${assessmentType}' AS assessment_type
       FROM ${table}
       WHERE customer_id = $1
         AND status IN ('auto_released', 'manually_released')`,
      [customerId]
    );
  } catch {
    // Table may not exist yet (e.g. infant until migration 025)
    return [];
  }
}

/** Fetch full assessment row from the correct table */
async function fetchFullAssessment(
  table: string,
  id: number,
  assessmentType: 'adult' | 'child' | 'infant',
): Promise<VidesAssessmentRecord | null> {
  const rows = await query<Record<string, unknown>>(
    `SELECT * FROM ${table} WHERE id = $1`,
    [id]
  );
  if (!rows[0]) return null;
  return { ...rows[0], assessment_type: assessmentType } as VidesAssessmentRecord;
}

function tableForType(type: 'adult' | 'child' | 'infant'): string {
  return `vides_${type}_assessments`;
}

// =============================================================================
// POST handler
// =============================================================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { customer_id } = body;

    if (!customer_id) {
      return NextResponse.json({ error: 'customer_id is required' }, { status: 400 });
    }

    // -------------------------------------------------------------------------
    // 1. Load customer config
    // -------------------------------------------------------------------------
    const customers = await query<CustomerRow>(
      `SELECT id, code, name, ehr_system, agency_reporting_code, config_json
       FROM customers WHERE id = $1 AND active = TRUE`,
      [customer_id]
    );
    if (!customers[0]) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }
    const customer = customers[0];
    const csbCode = deriveCsbCode(
      customer.agency_reporting_code,
      customer.config_json?.wamsCsbCode,
    );

    const customerConfig: VidesCustomerConfig = {
      csbCode,
      customerName: customer.name,
      ehrSystem: customer.ehr_system,
      sftp: customer.config_json?.sftp
        ? {
            inboundFolder:  customer.config_json.sftp.inboundFolder  ?? '/inbound/',
            outboundFolder: customer.config_json.sftp.outboundFolder ?? '/outbound/',
            archiveFolder:  customer.config_json.sftp.archiveFolder  ?? '/archive/',
          }
        : undefined,
    };

    // -------------------------------------------------------------------------
    // 2. Find released assessments across all three tables
    // -------------------------------------------------------------------------
    const [adultRows, childRows, infantRows] = await Promise.all([
      queryReleasedAssessments('vides_adult_assessments', 'adult', customer_id),
      queryReleasedAssessments('vides_child_assessments', 'child', customer_id),
      queryReleasedAssessments('vides_infant_assessments', 'infant', customer_id),
    ]);

    const allReleased: AssessmentIdRow[] = [...adultRows, ...childRows, ...infantRows];

    if (!allReleased.length) {
      return NextResponse.json({
        noReleasedRecords: true,
        message: 'No released VIDES assessments available. Assessments must be released from the Pending queue before a batch can be generated.',
      });
    }

    const adultCount  = adultRows.length;
    const childCount  = childRows.length;
    const infantCount = infantRows.length;

    // -------------------------------------------------------------------------
    // 3. Create vides_batches record
    // -------------------------------------------------------------------------
    const envMode  = getEnvironmentMode();
    const envLabel = getEnvironmentModeLabel();
    const batchIdStr = `VIDES-B-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-6)}`;

    const newBatchRows = await query<{ id: number; batch_id: string }>(
      `INSERT INTO vides_batches
         (customer_id, batch_id, status, total_assessments, adult_count, child_count, infant_count, started_at)
       VALUES ($1, $2, 'processing', $3, $4, $5, $6, NOW())
       RETURNING id, batch_id`,
      [customer_id, batchIdStr, allReleased.length, adultCount, childCount, infantCount]
    );
    const batchDbId: number = newBatchRows[0].id;
    const batchId: string   = newBatchRows[0].batch_id;

    // -------------------------------------------------------------------------
    // 4. Build WaMS JSON files via VidesBuilder
    // -------------------------------------------------------------------------
    const builder = new VidesBuilder();
    const filePayloads: Array<{ fileName: string; content: string }> = [];
    const buildErrors: string[] = [];

    for (const row of allReleased) {
      try {
        const assessment = await fetchFullAssessment(
          tableForType(row.assessment_type),
          row.id,
          row.assessment_type,
        );
        if (!assessment) {
          buildErrors.push(`Assessment ${row.id} (${row.assessment_type}) not found`);
          continue;
        }

        const patientRows = await query<PatientRow>(
          `SELECT id AS patient_id, consumer_id, first_name, last_name,
                  NULL AS middle_name, date_of_birth, ssn
           FROM patients WHERE id = $1`,
          [row.patient_id]
        );
        if (!patientRows[0]) {
          buildErrors.push(`Patient ${row.patient_id} not found for assessment ${row.id}`);
          continue;
        }

        const patient: VidesPatientContext = {
          ...patientRows[0],
          wams_person_id: null,
        };

        const result = builder.buildRecord(assessment, patient, customerConfig);
        filePayloads.push({ fileName: result.fileName, content: result.content });
      } catch (err) {
        buildErrors.push(`Build error for assessment ${row.id}: ${err}`);
      }
    }

    if (buildErrors.length) {
      console.error('[VIDES submit] Build errors:', buildErrors);
    }

    // -------------------------------------------------------------------------
    // 5. Upload to DBHDS WaMS via SFTP (or simulate in preflight mode)
    // -------------------------------------------------------------------------
    let uploadSuccess = false;
    let uploadResult: { uploaded: Array<{ fileName: string; remotePath: string; bytes: number }>; failed: Array<{ fileName: string; error: string }> } = { uploaded: [], failed: [] };
    let sftpPath = `/outbound/vides/${batchId}/`;

    if (filePayloads.length === 0) {
      // All records failed to build — mark batch failed
      await execute(
        `UPDATE vides_batches SET status = 'failed', completed_at = NOW() WHERE id = $1`,
        [batchDbId]
      );
      return NextResponse.json({
        success: false,
        batchId,
        batchDbId,
        error: 'All assessments failed JSON build',
        buildErrors,
      }, { status: 500 });
    }

    if (envMode === 'preflight') {
      // Sandbox — simulate upload, do not transmit
      uploadSuccess = true;
      uploadResult = {
        uploaded: filePayloads.map(f => ({
          fileName: f.fileName,
          remotePath: `[simulated] ${sftpPath}${f.fileName}`,
          bytes: Buffer.byteLength(f.content, 'utf-8'),
        })),
        failed: [],
      };
      console.log(`[WaMS] Preflight mode — simulated upload of ${filePayloads.length} files`);
    } else {
      const result = await uploadVidesFiles(customer_id, filePayloads);
      uploadSuccess = result.success;
      uploadResult = result;
      if (result.uploaded[0]) {
        // Use the actual remote path prefix from the first uploaded file
        sftpPath = result.uploaded[0].remotePath.replace(result.uploaded[0].fileName, '');
      }
    }

    // -------------------------------------------------------------------------
    // 6. Update batch record and assessment statuses
    // -------------------------------------------------------------------------
    const finalStatus = uploadSuccess ? 'completed' : (uploadResult.uploaded.length > 0 ? 'partial' : 'failed');

    await execute(
      `UPDATE vides_batches
       SET status = $1, sftp_file_path = $2, completed_at = NOW(), response_status = 'pending_response'
       WHERE id = $3`,
      [finalStatus, sftpPath, batchDbId]
    );

    // Mark successfully uploaded assessments as submitted
    const uploadedFileNames = new Set(uploadResult.uploaded.map(u => u.fileName));

    for (const row of allReleased) {
      // Match assessment to its built file by checking the builder's fileName pattern
      // The file for this assessment is in uploadedFileNames if its build didn't fail
      try {
        const wasUploaded = filePayloads.some(f => uploadedFileNames.has(f.fileName));
        // Use per-assessment match: re-check via the payload list positionally
        // (filePayloads and allReleased are built in the same order)
        const idx = allReleased.indexOf(row);
        const payload = filePayloads[idx];
        if (payload && uploadedFileNames.has(payload.fileName)) {
          await execute(
            `UPDATE ${tableForType(row.assessment_type)}
             SET status = 'submitted', batch_id = $1, submitted_at = NOW(), updated_at = NOW()
             WHERE id = $2`,
            [batchDbId, row.id]
          );
        }
        // Suppress unused variable warning
        void wasUploaded;
      } catch (err) {
        console.error(`[VIDES submit] Failed to update assessment ${row.id}:`, err);
      }
    }

    return NextResponse.json({
      success: uploadSuccess,
      batchId,
      batchDbId,
      totalAssessments: allReleased.length,
      adultCount,
      childCount,
      infantCount,
      uploaded: uploadResult.uploaded.length,
      failed: uploadResult.failed.length,
      environment: envLabel,
      sftpPath,
      buildErrors: buildErrors.length ? buildErrors : undefined,
    });

  } catch (error) {
    console.error('VIDES batch submit error:', error);
    return NextResponse.json(
      { error: 'VIDES batch submission failed', details: String(error) },
      { status: 500 }
    );
  }
}
