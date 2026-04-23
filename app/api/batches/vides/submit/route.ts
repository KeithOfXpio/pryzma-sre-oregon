/**
 * VIDES Batch Submit API
 *
 * PIPELINE ROLE: SUBMISSION — takes released VIDES assessments from the three
 * assessment tables and transmits them to DBHDS WaMS as individual JSON files
 * via SFTP.
 *
 * "Released" means assessment status IN ('auto_released', 'manually_released').
 * This endpoint is the ONLY path that sets assessment status → 'submitted' and
 * populates the vides_*_assessments.batch_id column.
 *
 * Called by:
 *  - "Run New Batch" button on /batches in VIDES mode (manual trigger)
 *  - Scheduler (automated trigger at configured interval)
 *
 * NOT called by the Pending page — releasing an assessment in Pending only
 * changes its status to 'manually_released'. Transmission is always
 * triggered here, never by the release action itself.
 *
 * Returns { noReleasedRecords: true } when no eligible assessments exist —
 * the caller (Batches page) surfaces this as a warning modal.
 *
 * Transmission target: DBHDS WaMS via SFTP
 * Each assessment is serialized to WaMS JSON v1.1 and uploaded as an
 * individual file to the customer's configured SFTP inbound directory.
 *
 * SFTP is currently STUBBED — implementation pending WaMS SFTP credentials
 * and VidesBuilder JSON serialization (tracked in WaMS VIDES integration design).
 */
import { NextRequest, NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';
import { getEnvironmentMode, getEnvironmentModeLabel } from '@/lib/dbhds-client';

export const dynamic = 'force-dynamic';

interface ReleasedAssessment {
  id: number;
  patient_id: number;
  consumer_id: string;
  last_name: string;
  first_name: string;
  assessment_type: 'adult' | 'child' | 'infant';
}

interface AssessmentRow {
  id: number;
  patient_id: number;
  status: string;
  assessment_type: 'adult' | 'child' | 'infant';
}

interface PatientRow {
  consumer_id: string;
  last_name: string;
  first_name: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { customer_id } = body;

    if (!customer_id) {
      return NextResponse.json(
        { error: 'customer_id is required' },
        { status: 400 }
      );
    }

    // -------------------------------------------------------------------------
    // 1. Find released assessments across all three VIDES tables
    // -------------------------------------------------------------------------
    const [adultRows, childRows, infantRows] = await Promise.all([
      query<AssessmentRow>(
        `SELECT id, patient_id, status, 'adult' AS assessment_type
         FROM vides_adult_assessments
         WHERE customer_id = $1
           AND status IN ('auto_released', 'manually_released')`,
        [customer_id]
      ),
      query<AssessmentRow>(
        `SELECT id, patient_id, status, 'child' AS assessment_type
         FROM vides_child_assessments
         WHERE customer_id = $1
           AND status IN ('auto_released', 'manually_released')`,
        [customer_id]
      ),
      // Infant table may not exist yet — swallow error until migration 025
      query<AssessmentRow>(
        `SELECT id, patient_id, status, 'infant' AS assessment_type
         FROM vides_infant_assessments
         WHERE customer_id = $1
           AND status IN ('auto_released', 'manually_released')`,
        [customer_id]
      ).catch((): AssessmentRow[] => []),
    ]);

    // Enrich with patient identifiers
    const allReleased: ReleasedAssessment[] = [];

    for (const row of [...adultRows, ...childRows, ...infantRows]) {
      const patients = await query<PatientRow>(
        `SELECT consumer_id, last_name, first_name FROM patients WHERE id = $1`,
        [row.patient_id]
      );
      if (patients[0]) {
        allReleased.push({
          id: row.id,
          patient_id: row.patient_id,
          consumer_id: patients[0].consumer_id,
          last_name: patients[0].last_name,
          first_name: patients[0].first_name,
          assessment_type: row.assessment_type,
        });
      }
    }

    if (!allReleased.length) {
      return NextResponse.json({
        noReleasedRecords: true,
        message: 'No released VIDES assessments available. Assessments must be released from the Pending queue before a batch can be generated.',
      });
    }

    const adultCount = allReleased.filter(r => r.assessment_type === 'adult').length;
    const childCount = allReleased.filter(r => r.assessment_type === 'child').length;
    const infantCount = allReleased.filter(r => r.assessment_type === 'infant').length;

    // -------------------------------------------------------------------------
    // 2. Create the vides_batches record
    // -------------------------------------------------------------------------
    const envMode = getEnvironmentMode();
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
    const batchId: string = newBatchRows[0].batch_id;

    // -------------------------------------------------------------------------
    // 3. Transmit to DBHDS WaMS via SFTP
    //    Each assessment serialized to WaMS JSON v1.1 and uploaded individually.
    //    SFTP is stubbed pending WaMS credentials and VidesBuilder implementation.
    // -------------------------------------------------------------------------
    let submissionSuccess = true;

    if (envMode !== 'preflight') {
      // TODO: Build WaMS JSON via VidesBuilder and upload each file via SFTP
      // to the customer's SFTP inbound path (from customers.config_json.sftpInboundPath)
      submissionSuccess = true;
    }

    // -------------------------------------------------------------------------
    // 4. Update batch and assessment records
    // -------------------------------------------------------------------------
    const finalStatus = submissionSuccess ? 'completed' : 'failed';
    const sftpPath = `/outbound/vides/${batchId}/`;

    await execute(
      `UPDATE vides_batches
       SET status = $1, sftp_file_path = $2, completed_at = NOW(), response_status = 'pending_response'
       WHERE id = $3`,
      [finalStatus, sftpPath, batchDbId]
    );

    if (submissionSuccess) {
      const adultIds = allReleased.filter(r => r.assessment_type === 'adult').map(r => r.id);
      const childIds = allReleased.filter(r => r.assessment_type === 'child').map(r => r.id);
      const infantIds = allReleased.filter(r => r.assessment_type === 'infant').map(r => r.id);

      if (adultIds.length) {
        await execute(
          `UPDATE vides_adult_assessments
           SET status = 'submitted', batch_id = $1, submitted_at = NOW(), updated_at = NOW()
           WHERE id = ANY($2)`,
          [batchDbId, adultIds]
        );
      }
      if (childIds.length) {
        await execute(
          `UPDATE vides_child_assessments
           SET status = 'submitted', batch_id = $1, submitted_at = NOW(), updated_at = NOW()
           WHERE id = ANY($2)`,
          [batchDbId, childIds]
        );
      }
      if (infantIds.length) {
        await execute(
          `UPDATE vides_infant_assessments
           SET status = 'submitted', batch_id = $1, submitted_at = NOW(), updated_at = NOW()
           WHERE id = ANY($2)`,
          [batchDbId, infantIds]
        ).catch(() => { /* infant table may not exist yet */ });
      }
    }

    return NextResponse.json({
      success: submissionSuccess,
      batchId,
      batchDbId,
      totalAssessments: allReleased.length,
      adultCount,
      childCount,
      infantCount,
      environment: envLabel,
      sftpPath,
    });

  } catch (error) {
    console.error('VIDES batch submit error:', error);
    return NextResponse.json(
      { error: 'VIDES batch submission failed', details: String(error) },
      { status: 500 }
    );
  }
}
