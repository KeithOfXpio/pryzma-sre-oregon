// Pryzma SRE - Notification Dispatch API
// Orchestrates email, SFTP, and NextGen API notifications for preflight errors

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';
import { sendPreflightEmail, PreflightEmailData } from '@/lib/email-notifier';
import { uploadFixFile, isSftpConfigured } from '@/lib/agencies/dbhds/sftp-client';
import {
  pushErrorsToNextGen,
  buildNextGenPayload,
  isNextGenConfigured,
} from '@/lib/ehr/nextgen/client';

interface PreflightBatch {
  id: number;
  preflight_id: string;
  status: string;
  total_records: number;
  valid_records: number;
  error_records: number;
  fix_file_path: string | null;
  scheduled_submission_time: string;
}

interface PreflightError {
  patient_id: number;
  visit_id: number;
  error_code: string;
  error_field: string;
  error_segment: string;
  error_message: string;
  original_value: string | null;
  valid_values_json: string;
  priority: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  visit_number: string;
}

// POST /api/pipeline/notify - Send preflight notifications
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { preflightId } = data;

    if (!preflightId) {
      return NextResponse.json(
        { error: 'preflightId is required' },
        { status: 400 }
      );
    }

    // Get preflight batch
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

    // Get errors with patient info
    const errors = await query<PreflightError>(`
      SELECT
        pes.patient_id,
        pes.visit_id,
        pes.error_code,
        pes.error_field,
        pes.error_segment,
        pes.error_message,
        pes.original_value,
        pes.valid_values_json,
        pes.priority,
        p.consumer_id,
        p.first_name,
        p.last_name,
        v.visit_number
      FROM preflight_error_status pes
      LEFT JOIN patients p ON pes.patient_id = p.id
      LEFT JOIN patient_visits v ON pes.visit_id = v.id
      WHERE pes.preflight_batch_id = $1
      ORDER BY pes.priority, pes.created_at
    `, [batch.id]);

    const fatalCount = errors.filter(e => e.priority === 1).length;
    const warningCount = errors.filter(e => e.priority > 1).length;

    // Prepare results object
    const results = {
      preflightId,
      email: { status: 'skipped', details: '' } as { status: string; details?: string; messageId?: string; recipients?: string[] },
      sftp: { status: 'skipped', details: '' } as { status: string; details?: string; remotePath?: string },
      api: { status: 'skipped', details: '' } as { status: string; details?: string; requestId?: string; acknowledged?: number },
    };

    // 1. Send Email Notification
    try {
      const emailData: PreflightEmailData = {
        preflightId,
        totalRecords: batch.total_records,
        validRecords: batch.valid_records,
        errorRecords: batch.error_records,
        fatalErrors: fatalCount,
        warnings: warningCount,
        fixFilePath: batch.fix_file_path,
        scheduledSubmission: batch.scheduled_submission_time,
      };

      const emailResult = await sendPreflightEmail(emailData);

      if (emailResult.success) {
        results.email = {
          status: 'sent',
          messageId: emailResult.messageId,
          recipients: emailResult.recipients,
        };

        // Update notification record
        await execute(
          `UPDATE preflight_notifications
           SET status = 'sent', sent_at = NOW()
           WHERE preflight_batch_id = $1 AND notification_type = 'email'`,
          [batch.id]
        );
      } else {
        results.email = {
          status: 'failed',
          details: emailResult.error,
        };

        // Update notification record with error
        await execute(
          `UPDATE preflight_notifications
           SET status = 'failed', error_message = $1
           WHERE preflight_batch_id = $2 AND notification_type = 'email'`,
          [emailResult.error, batch.id]
        );
      }
    } catch (error) {
      results.email = {
        status: 'error',
        details: String(error),
      };
    }

    // 2. SFTP Upload
    if (isSftpConfigured() && batch.fix_file_path) {
      try {
        const sftpResult = await uploadFixFile(batch.fix_file_path);

        if (sftpResult.success) {
          results.sftp = {
            status: 'uploaded',
            remotePath: sftpResult.remotePath,
          };

          await execute(
            `UPDATE preflight_notifications
             SET status = 'sent', sent_at = NOW(), file_path = $1
             WHERE preflight_batch_id = $2 AND notification_type = 'sftp'`,
            [sftpResult.remotePath, batch.id]
          );
        } else {
          results.sftp = {
            status: 'failed',
            details: sftpResult.error,
          };

          await execute(
            `UPDATE preflight_notifications
             SET status = 'failed', error_message = $1
             WHERE preflight_batch_id = $2 AND notification_type = 'sftp'`,
            [sftpResult.error, batch.id]
          );
        }
      } catch (error) {
        results.sftp = {
          status: 'error',
          details: String(error),
        };
      }
    } else if (!isSftpConfigured()) {
      results.sftp = {
        status: 'skipped',
        details: 'SFTP not configured',
      };
    } else {
      results.sftp = {
        status: 'skipped',
        details: 'No fix file to upload',
      };
    }

    // 3. NextGen API Push
    if (isNextGenConfigured() && errors.length > 0) {
      try {
        // Transform errors for NextGen
        const transformedErrors = errors.map(e => ({
          consumer_id: e.consumer_id,
          patient_name: `${e.last_name}, ${e.first_name}`,
          visit_id: e.visit_id,
          visit_number: e.visit_number,
          error_code: e.error_code,
          error_field: e.error_field,
          error_segment: e.error_segment,
          error_message: e.error_message,
          current_value: e.original_value,
          valid_values: e.valid_values_json ? (() => {
            try {
              return JSON.parse(e.valid_values_json);
            } catch {
              console.error('Invalid valid_values_json for error:', e.error_code);
              return [];
            }
          })() : [],
          priority: e.priority === 1 ? 'FATAL' as const : 'WARNING' as const,
        }));

        const payload = buildNextGenPayload(
          preflightId,
          batch.scheduled_submission_time,
          transformedErrors
        );

        const apiResult = await pushErrorsToNextGen(payload);

        if (apiResult.success) {
          results.api = {
            status: 'pushed',
            requestId: apiResult.requestId,
            acknowledged: apiResult.acknowledged,
          };

          await execute(
            `UPDATE preflight_notifications
             SET status = 'sent', sent_at = NOW(), payload_json = $1
             WHERE preflight_batch_id = $2 AND notification_type = 'api_push'`,
            [JSON.stringify({ requestId: apiResult.requestId }), batch.id]
          );
        } else {
          results.api = {
            status: 'failed',
            details: apiResult.error,
          };

          await execute(
            `UPDATE preflight_notifications
             SET status = 'failed', error_message = $1
             WHERE preflight_batch_id = $2 AND notification_type = 'api_push'`,
            [apiResult.error, batch.id]
          );
        }
      } catch (error) {
        results.api = {
          status: 'error',
          details: String(error),
        };
      }
    } else if (!isNextGenConfigured()) {
      results.api = {
        status: 'skipped',
        details: 'NextGen API not configured',
      };
    } else {
      results.api = {
        status: 'skipped',
        details: 'No errors to push',
      };
    }

    // Update preflight batch notifications_sent flag
    const allSent = results.email.status === 'sent' ||
                    results.sftp.status === 'uploaded' ||
                    results.api.status === 'pushed';

    if (allSent) {
      await execute(
        `UPDATE preflight_batches SET notifications_sent = TRUE WHERE id = $1`,
        [batch.id]
      );
    }

    return NextResponse.json({
      success: true,
      ...results,
    });
  } catch (error) {
    console.error('Error sending notifications:', error);
    return NextResponse.json(
      { error: 'Failed to send notifications', details: String(error) },
      { status: 500 }
    );
  }
}

// GET /api/pipeline/notify - Get notification status
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const preflightId = searchParams.get('id');

    if (!preflightId) {
      // Get recent notification summary
      const summary = await query(`
        SELECT
          pn.notification_type,
          pn.status,
          COUNT(*) as count
        FROM preflight_notifications pn
        JOIN preflight_batches pb ON pn.preflight_batch_id = pb.id
        WHERE pb.created_at >= NOW() - INTERVAL '24 hours'
        GROUP BY pn.notification_type, pn.status
        ORDER BY pn.notification_type
      `);

      return NextResponse.json({ summary });
    }

    // Get notifications for specific preflight batch
    const batch = await queryOne(
      `SELECT id FROM preflight_batches WHERE preflight_id = $1`,
      [preflightId]
    );

    if (!batch) {
      return NextResponse.json(
        { error: 'Preflight batch not found' },
        { status: 404 }
      );
    }

    const notifications = await query(
      `SELECT * FROM preflight_notifications WHERE preflight_batch_id = $1`,
      [(batch as { id: number }).id]
    );

    return NextResponse.json({
      preflightId,
      notifications,
    });
  } catch (error) {
    console.error('Error getting notification status:', error);
    return NextResponse.json(
      { error: 'Failed to get notification status', details: String(error) },
      { status: 500 }
    );
  }
}

// POST /api/pipeline/notify/retry - Retry failed notifications
export async function PATCH(request: NextRequest) {
  try {
    const data = await request.json();
    const { notificationId, notificationType, preflightId } = data;

    if (!preflightId) {
      return NextResponse.json(
        { error: 'preflightId is required' },
        { status: 400 }
      );
    }

    // Get the batch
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

    // Build query to get failed notifications to retry
    let notificationQuery = `
      SELECT * FROM preflight_notifications
      WHERE preflight_batch_id = $1 AND status = 'failed'
    `;
    const params: (number | string)[] = [batch.id];

    if (notificationId) {
      notificationQuery += ` AND id = $2`;
      params.push(notificationId);
    } else if (notificationType) {
      notificationQuery += ` AND notification_type = $2`;
      params.push(notificationType);
    }

    const failedNotifications = await query(notificationQuery, params);

    if (failedNotifications.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No failed notifications to retry',
        retried: 0,
      });
    }

    // Increment retry count
    for (const notification of failedNotifications) {
      await execute(
        `UPDATE preflight_notifications
         SET retry_count = retry_count + 1, status = 'pending'
         WHERE id = $1`,
        [(notification as { id: number }).id]
      );
    }

    // Trigger the notify endpoint again
    const selfUrl = request.url.replace('/retry', '');
    const retryResponse = await fetch(selfUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preflightId }),
    });

    const retryResult = await retryResponse.json();

    return NextResponse.json({
      success: true,
      retried: failedNotifications.length,
      result: retryResult,
    });
  } catch (error) {
    console.error('Error retrying notifications:', error);
    return NextResponse.json(
      { error: 'Failed to retry notifications', details: String(error) },
      { status: 500 }
    );
  }
}
