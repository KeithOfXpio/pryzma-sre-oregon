// POST /api/pipeline/nms - Generate ROADS SERVICE (NMS) file
//
// Same shape as /api/pipeline (STATUS) but for Non-Medicaid Service records.
// Cert mode is auto-derived from provider.certification_status; the operator
// can't bypass STATUS-cert-before-NMS-cert ordering.

import { NextRequest, NextResponse } from 'next/server';
import { query, providerQueries, batchQueries } from '@/lib/db';
import { ServiceFileBuilder } from '@/lib/agencies/oha/roads-builder';
import { buildNMSSegment } from '@/lib/agencies/oha/segment-builders';
import { uploadFile } from '@/lib/agencies/oha/sftp-client';
import { ROADSTransaction } from '@/lib/submission';
import { decideFileMode } from '@/lib/agencies/oha/cert-phases';
import { NonMedicaidService } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { facility_id, is_certification, submit_sftp } = body;

    if (!facility_id) {
      return NextResponse.json({ error: 'facility_id is required' }, { status: 400 });
    }

    // 1. Resolve provider
    const provider = await providerQueries.getByFacilityId(facility_id);
    if (!provider) {
      return NextResponse.json({ error: `No provider for facility_id: ${facility_id}` }, { status: 404 });
    }

    // 2. Cert phase decision — also enforces STATUS-before-NMS at the file level
    const decision = decideFileMode(provider.certification_status || 'pending', 'SERVICE');
    if ('error' in decision) {
      return NextResponse.json({ error: decision.error, message: decision.reason }, { status: 422 });
    }
    const computedIsCertification = decision.isCertification || (is_certification === true);

    // 3. Pull all NMS records that haven't been included in any batch yet.
    //    Unlike STATUS (where we filter by client_profile.submission_status),
    //    NMS records are individual service events keyed by service_transaction_id.
    //    Once submitted, they don't get resubmitted (spec p.15: IDs never reused).
    const nmsResult = await query(
      `SELECT nms.*
         FROM non_medicaid_services nms
         LEFT JOIN nms_batch_items nbi ON nbi.nms_id = nms.id
        WHERE nms.provider_id = $1 AND nbi.id IS NULL
        ORDER BY nms.service_date, nms.id`,
      [provider.id]
    ).catch(async () => {
      // Fallback if nms_batch_items doesn't exist yet (first run after migration)
      return query(
        `SELECT nms.* FROM non_medicaid_services nms WHERE nms.provider_id = $1 ORDER BY nms.service_date, nms.id`,
        [provider.id]
      );
    });
    const nmsRows = nmsResult.rows as NonMedicaidService[];

    if (nmsRows.length === 0) {
      return NextResponse.json({
        status: 'no_records',
        message: 'No NMS records pending submission',
      });
    }

    // 4. Build the SERVICE file. NMS is one transaction per row (vs STATUS
    //    where one transaction has multiple segments per client).
    const transactions: ROADSTransaction[] = nmsRows.map(nms => ({
      segments: [buildNMSSegment(nms)],
    }));

    const builder = new ServiceFileBuilder();
    const result = builder.buildFile(transactions, {
      facilityId: provider.facility_id,
      roadsId: provider.roads_id,
      contactName: provider.contact_name,
      contactPhone: provider.contact_phone,
      isCertification: computedIsCertification,
    });

    // 5. Record the batch
    const batch = await batchQueries.insert({
      batch_number: result.batchNumber,
      file_type: 'SERVICE',
      provider_id: provider.id,
      facility_id: provider.facility_id,
      roads_id: provider.roads_id,
      submission_date: new Date().toISOString().replace(/[-:T]/g, '').substring(0, 8),
      contact_name: provider.contact_name,
      contact_phone: provider.contact_phone,
      total_records: result.totalRecords,
      total_transactions: result.totalTransactions,
      status: 'pending',
      is_certification: computedIsCertification,
      file_name: result.fileName,
    });

    // 6. Track which NMS records are in this batch so we don't resubmit them.
    //    Uses an insert-on-the-fly join table; created lazily.
    await query(`
      CREATE TABLE IF NOT EXISTS nms_batch_items (
        id SERIAL PRIMARY KEY,
        batch_id INTEGER REFERENCES batches(id) ON DELETE CASCADE,
        nms_id INTEGER REFERENCES non_medicaid_services(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (batch_id, nms_id)
      )
    `);
    for (const nms of nmsRows) {
      await query(
        `INSERT INTO nms_batch_items (batch_id, nms_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [batch.id, nms.id]
      );
    }

    await batchQueries.updateStatus(batch.id, 'submitted');

    let sftpResult = null;
    if (submit_sftp) {
      sftpResult = await uploadFile(result.fileName, result.content);
    }

    return NextResponse.json({
      status: 'success',
      batch_id: batch.id,
      file_name: result.fileName,
      file_content: result.content,
      total_records: result.totalRecords,
      total_transactions: result.totalTransactions,
      is_certification: computedIsCertification,
      cert_pass: decision.certPass,
      cert_reason: decision.reason,
      sftp: sftpResult,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('NMS pipeline error:', message);
    return NextResponse.json({ error: 'Internal server error', detail: message }, { status: 500 });
  }
}
