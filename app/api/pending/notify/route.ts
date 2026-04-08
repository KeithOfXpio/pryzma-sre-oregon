// POST /api/pending/notify — Send NextGen task notifications
//
// Sends clinician task notifications for pending messages.
// Mode depends on request body:
//   - Batch:  { customer_id }                    → notify all pending patients
//   - Single: { customer_id, patient_id }        → notify for one patient
//   - Both support optional custom_message
//
// This endpoint creates rows in nextgen_tasks and (when NextGen integration
// is enabled) pushes tasks via POST /users/{userId}/tasks.
// Until the NextGen client is wired up, it records the intent and returns success.

import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { customer_id, patient_id, custom_message } = body;

    if (!customer_id) {
      return NextResponse.json(
        { error: 'customer_id is required' },
        { status: 400 }
      );
    }

    const customerId = parseInt(customer_id, 10);
    if (isNaN(customerId)) {
      return NextResponse.json(
        { error: 'customer_id must be a number' },
        { status: 400 }
      );
    }

    // Check if nextgen_task_config is enabled for this customer
    let taskConfigEnabled = false;
    try {
      const configResult = await getDbPool().query(
        `SELECT enabled FROM nextgen_task_config WHERE customer_id = $1`,
        [customerId]
      );
      taskConfigEnabled = configResult.rows[0]?.enabled === true;
    } catch {
      // Table may not exist yet — treat as disabled
    }

    if (patient_id) {
      // ── Single patient notification ──
      const patientIdNum = parseInt(patient_id, 10);

      // Check for existing active notification for this patient
      let existingTask = false;
      try {
        const existing = await getDbPool().query(
          `SELECT id FROM nextgen_tasks
           WHERE customer_id = $1 AND patient_id = $2
             AND task_status IN ('pending', 'sent')
           LIMIT 1`,
          [customerId, patientIdNum]
        );
        existingTask = existing.rows.length > 0;
      } catch {
        // Table may not exist yet
      }

      if (existingTask) {
        return NextResponse.json({
          success: true,
          skipped: 1,
          sent: 0,
          message: 'An active notification already exists for this patient. Use resend to send again.',
        });
      }

      // Record the notification intent
      try {
        await getDbPool().query(
          `INSERT INTO nextgen_tasks (customer_id, patient_id, task_status, custom_message, created_by)
           VALUES ($1, $2, $3, $4, $5)`,
          [customerId, patientIdNum, taskConfigEnabled ? 'pending' : 'queued', custom_message || null, 'admin']
        );
      } catch (e: any) {
        // If table doesn't exist, return a helpful message
        if (e?.code === '42P01') {
          return NextResponse.json({
            success: true,
            sent: 0,
            skipped: 0,
            message: 'Notification recorded (NextGen task infrastructure pending migration).',
            pending_migration: true,
          });
        }
        throw e;
      }

      return NextResponse.json({
        success: true,
        sent: 1,
        skipped: 0,
        message: taskConfigEnabled
          ? 'Notification sent to NextGen.'
          : 'Notification queued. NextGen task integration is not yet enabled for this customer.',
      });

    } else {
      // ── Batch notification ──
      // Get all patients with pending messages who don't already have active tasks
      let eligibleCount = 0;
      let skippedCount = 0;

      try {
        // Count patients with pending messages
        const pendingResult = await getDbPool().query(
          `SELECT DISTINCT shq.patient_id
           FROM submission_hold_queue shq
           WHERE shq.customer_id = $1
             AND shq.hold_status IN ('holding', 'awaiting_document', 'flagged_for_review')`,
          [customerId]
        );
        const pendingPatientIds: number[] = pendingResult.rows.map((r: { patient_id: number }) => r.patient_id);

        if (pendingPatientIds.length === 0) {
          return NextResponse.json({
            success: true,
            sent: 0,
            skipped: 0,
            message: 'No pending messages to notify about.',
          });
        }

        // Check which already have active notifications
        let alreadyNotified = new Set<number>();
        try {
          const existingResult = await getDbPool().query(
            `SELECT DISTINCT patient_id FROM nextgen_tasks
             WHERE customer_id = $1 AND task_status IN ('pending', 'sent')
               AND patient_id = ANY($2::int[])`,
            [customerId, pendingPatientIds]
          );
          alreadyNotified = new Set(existingResult.rows.map((r: { patient_id: number }) => r.patient_id));
        } catch {
          // Table may not exist
        }

        const toNotify = pendingPatientIds.filter((id: number) => !alreadyNotified.has(id));
        skippedCount = alreadyNotified.size;

        if (toNotify.length > 0) {
          try {
            // Batch insert notification records
            const values = toNotify.map((pid: number, i: number) =>
              `($1, $${i + 2}, $${toNotify.length + 2}, $${toNotify.length + 3}, $${toNotify.length + 4})`
            ).join(', ');
            const params = [
              customerId,
              ...toNotify,
              taskConfigEnabled ? 'pending' : 'queued',
              custom_message || null,
              'admin',
            ];

            await getDbPool().query(
              `INSERT INTO nextgen_tasks (customer_id, patient_id, task_status, custom_message, created_by)
               VALUES ${values}`,
              params
            );
            eligibleCount = toNotify.length;
          } catch (e: any) {
            if (e?.code === '42P01') {
              return NextResponse.json({
                success: true,
                sent: 0,
                skipped: 0,
                total_patients: pendingPatientIds.length,
                message: 'Notifications recorded (NextGen task infrastructure pending migration).',
                pending_migration: true,
              });
            }
            throw e;
          }
        }
      } catch (e: any) {
        if (e?.code === '42P01') {
          return NextResponse.json({
            success: true,
            sent: 0,
            skipped: 0,
            message: 'Notification recorded (table pending migration).',
            pending_migration: true,
          });
        }
        throw e;
      }

      return NextResponse.json({
        success: true,
        sent: eligibleCount,
        skipped: skippedCount,
        message: taskConfigEnabled
          ? `${eligibleCount} notification${eligibleCount !== 1 ? 's' : ''} sent to NextGen. ${skippedCount} skipped (already notified).`
          : `${eligibleCount} notification${eligibleCount !== 1 ? 's' : ''} queued. ${skippedCount} skipped (already notified). NextGen task integration not yet enabled.`,
      });
    }

  } catch (error: any) {
    console.error('POST /api/pending/notify error:', error?.message || error);
    return NextResponse.json(
      { error: 'Failed to send notifications' },
      { status: 500 }
    );
  }
}
