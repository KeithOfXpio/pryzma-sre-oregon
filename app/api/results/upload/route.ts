// POST /api/results/upload - Upload and process results.xml from OHA ROADS
//
// Accepts results.xml content, parses it, updates client_profiles submission
// statuses, and populates the rejection_queue for failed transactions.

import { NextRequest, NextResponse } from 'next/server';
import { query, batchQueries, rejectionQueries } from '@/lib/db';
import { parseResultsXml, TransactionResult } from '@/lib/agencies/oha/results-parser';
import { nextPhaseAfterCertAcceptance, FileType } from '@/lib/agencies/oha/cert-phases';

export async function POST(request: NextRequest) {
  try {
    let xmlContent: string;

    // Accept either raw XML or JSON with xml_content field
    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('xml') || contentType.includes('text/plain')) {
      xmlContent = await request.text();
    } else {
      const body = await request.json();
      xmlContent = body.xml_content;
      if (!xmlContent) {
        return NextResponse.json(
          { error: 'xml_content is required in JSON body, or send raw XML with content-type: text/xml' },
          { status: 400 }
        );
      }
    }

    // 1. Parse the results XML
    const result = parseResultsXml(xmlContent);

    if (!result.batchNumber) {
      return NextResponse.json(
        { error: 'Could not parse batch number from results XML' },
        { status: 400 }
      );
    }

    // 2. Find the matching batch
    const batchResult = await query(
      'SELECT * FROM batches WHERE batch_number = $1 ORDER BY created_at DESC LIMIT 1',
      [result.batchNumber]
    );
    const batch = batchResult.rows[0];
    if (!batch) {
      return NextResponse.json(
        { error: `No batch found with batch_number: ${result.batchNumber}` },
        { status: 404 }
      );
    }

    // 3. Collect client_ids of rejected transactions. Match the upstream loop:
    //    we compare against client_profiles.client_id (the EHR client_id),
    //    NOT against the full transaction_id. Earlier code mixed these up,
    //    which caused acceptedCount to inflate (every client looked "accepted"
    //    in the set lookup, then the rejected branch overwrote status — fine
    //    for status, but the counts ended up summing to more than total tx).
    const rejectedClientIds = new Set(result.transactions.map(t => t.clientId));

    // 4. Get all client_profiles that were in this batch
    const batchClients = await query(
      'SELECT id, client_id, facility_id, last_submitted_hash FROM client_profiles WHERE last_batch_id = $1',
      [batch.id]
    );

    let acceptedCount = 0;
    let rejectedCount = 0;
    const errors: string[] = [];

    // Only STATUS-file acceptances unlock NMS eligibility per spec p.17.
    const isStatusBatch = batch.file_type === 'STATUS';

    // 5. Process accepted clients (those NOT in the error list)
    for (const client of batchClients.rows) {
      if (!rejectedClientIds.has(client.client_id)) {
        await query(
          `UPDATE client_profiles
           SET submission_status = 'accepted',
               last_submission_result = 'AA',
               nms_eligible_at = CASE
                 WHEN $2 AND nms_eligible_at IS NULL THEN NOW()
                 ELSE nms_eligible_at
               END,
               updated_at = NOW()
           WHERE id = $1`,
          [client.id, isStatusBatch]
        );
        acceptedCount++;
      }
    }

    // 6. Process rejected transactions
    for (const tx of result.transactions) {
      // Find the client_profile by client_id and facility_id
      const clientResult = await query(
        'SELECT id FROM client_profiles WHERE client_id = $1 AND facility_id = $2',
        [tx.clientId, tx.facilityId || result.facilityId]
      );
      const clientProfile = clientResult.rows[0];

      if (clientProfile) {
        // Update client status to rejected
        await query(
          `UPDATE client_profiles
           SET submission_status = 'rejected',
               last_submission_result = 'AE',
               updated_at = NOW()
           WHERE id = $1`,
          [clientProfile.id]
        );
      }

      // Insert each error into rejection_queue. error_code is VARCHAR(20) — keep
      // the value short and stable; the segment + field_name + message columns
      // carry the human-readable detail.
      if (tx.errors.length > 0) {
        for (const err of tx.errors) {
          await query(
            `INSERT INTO rejection_queue (
              batch_id, client_profile_id, transaction_id, segment,
              field_name, error_code, error_message, severity
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              batch.id,
              clientProfile?.id || null,
              tx.transactionId || tx.clientId,
              err.segment || null,
              err.fieldName || null,
              'FIELD_ERROR',
              err.errorMessage,
              'error',
            ]
          );
        }
      } else {
        // Transaction rejected but no specific field errors
        await query(
          `INSERT INTO rejection_queue (
            batch_id, client_profile_id, transaction_id,
            error_code, error_message, severity
          ) VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            batch.id,
            clientProfile?.id || null,
            tx.transactionId || tx.clientId,
            'GENERAL',
            'Transaction rejected by OHA (no specific field error)',
            'error',
          ]
        );
      }

      rejectedCount++;
    }

    // 7. Update batch status
    const batchStatus = rejectedCount === 0
      ? 'accepted'
      : acceptedCount === 0
        ? 'rejected'
        : 'partial';

    await batchQueries.updateStatus(batch.id, batchStatus, acceptedCount, rejectedCount);

    // 8. Store results XML path reference
    await query(
      'UPDATE batches SET results_xml_path = $1 WHERE id = $2',
      [`results_${result.batchNumber}_${result.processedDate}.xml`, batch.id]
    );

    // 9. Cert auto-advance. If this batch was a CERT file AND every transaction
    // was accepted (no rejections), bump the provider's certification_status to
    // the next phase. We only advance on FULL acceptance — a partial acceptance
    // means OHA found problems and the provider should resubmit the same cert
    // pass before moving forward.
    let certPhaseAdvanced: { from: string; to: string } | null = null;
    if (batch.is_certification && rejectedCount === 0 && acceptedCount > 0) {
      const provResult = await query(
        'SELECT certification_status FROM providers WHERE id = $1',
        [batch.provider_id]
      );
      const currentPhase = provResult.rows[0]?.certification_status || 'pending';
      const next = nextPhaseAfterCertAcceptance(currentPhase, batch.file_type as FileType);
      if (next && next !== currentPhase) {
        await query(
          'UPDATE providers SET certification_status = $1, updated_at = NOW() WHERE id = $2',
          [next, batch.provider_id]
        );
        certPhaseAdvanced = { from: currentPhase, to: next };
      }
    }

    return NextResponse.json({
      status: 'processed',
      batch_id: batch.id,
      batch_number: result.batchNumber,
      process_status: result.processStatus,
      accepted: acceptedCount,
      rejected: rejectedCount,
      total_errors: result.transactions.reduce((sum, t) => sum + t.errors.length, 0),
      errors: errors.length > 0 ? errors : undefined,
      cert_phase_advanced: certPhaseAdvanced,
    });

  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack?.split('\n').slice(0, 5).join('\n') : '';
    console.error('Results upload error:', message, stack);
    return NextResponse.json(
      { error: 'Internal server error', detail: message, stack_preview: stack },
      { status: 500 }
    );
  }
}
