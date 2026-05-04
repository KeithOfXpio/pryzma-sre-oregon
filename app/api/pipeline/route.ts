// POST /api/pipeline - Generate ROADS STATUS file and optionally submit via SFTP
// GET  /api/pipeline - Get enhanced pipeline status with submission breakdown
//
// Supports submission_status-aware filtering:
//   mode: "full"        — ALL pending + fixed records (first submission or full refresh)
//   mode: "corrections" — ONLY records where submission_status = 'fixed'
//   default             — pending + fixed (skip accepted and unfixed rejected)

import { NextRequest, NextResponse } from 'next/server';
import { query, clientProfileQueries, bhdQueries, addQueries, mcdQueries, mobQueries, insQueries, batchQueries, providerQueries } from '@/lib/db';
import { StatusFileBuilder } from '@/lib/agencies/oha/roads-builder';
import {
  buildCPDSegment,
  buildBHDSegment,
  buildADDSegment,
  buildMCDSegment,
  buildMOBSegment,
  buildINSSegment,
} from '@/lib/agencies/oha/segment-builders';
import { uploadFile } from '@/lib/agencies/oha/sftp-client';
import { ClientProfile, BehavioralHealthData } from '@/lib/types';
import { ROADSTransaction } from '@/lib/submission';
import { computeClientHash } from '@/lib/data-hash';
import { decideFileMode } from '@/lib/agencies/oha/cert-phases';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { facility_id, is_certification, submit_sftp, mode } = body;

    if (!facility_id) {
      return NextResponse.json({ error: 'facility_id is required' }, { status: 400 });
    }

    // 1. Resolve provider
    const provider = await providerQueries.getByFacilityId(facility_id);
    if (!provider) {
      return NextResponse.json(
        { error: `No provider found for facility_id: ${facility_id}` },
        { status: 404 }
      );
    }

    // 1a. Decide cert vs production mode from provider's actual phase. The
    // operator-supplied is_certification flag is treated as an opt-out (set to
    // false to force production even when the state machine says cert) but
    // never as an opt-in past the spec's requirements — you can't skip cert.
    // STATUS files only at this route today; NMS lives in /api/pipeline/nms.
    const fileType = 'STATUS' as const;
    const decision = decideFileMode(provider.certification_status || 'pending', fileType);
    if ('error' in decision) {
      return NextResponse.json({ error: decision.error, message: decision.reason }, { status: 422 });
    }
    // If state machine says CERT, force CERT regardless of operator flag.
    // If state machine says production, allow operator to OVERRIDE to cert
    // (e.g. to re-run a cert for OHA on request) but not the other way.
    const computedIsCertification = decision.isCertification || (is_certification === true);

    // 2. Load client profiles based on mode
    let statusFilter: string[];
    if (mode === 'corrections') {
      statusFilter = ['fixed'];
    } else if (mode === 'full') {
      statusFilter = ['pending', 'fixed'];
    } else {
      // Default: include pending (never submitted) and fixed (corrected after rejection)
      statusFilter = ['pending', 'fixed'];
    }

    const clientsResult = await query(
      `SELECT * FROM client_profiles
       WHERE provider_id = $1
         AND submission_status = ANY($2::text[])
       ORDER BY updated_at DESC`,
      [provider.id, statusFilter]
    );
    const clients = clientsResult.rows as ClientProfile[];

    if (clients.length === 0) {
      return NextResponse.json({
        status: 'no_records',
        message: mode === 'corrections'
          ? 'No corrected records ready for resubmission'
          : 'No records pending submission',
        mode: mode || 'default',
      });
    }

    // 3. Build transactions
    const transactions: ROADSTransaction[] = [];
    const clientIds: number[] = [];
    const clientHashes: Map<number, string> = new Map();

    for (const client of clients) {
      const segments: string[] = [];
      const clientId = (client as any).id;

      // CPD is always first — auto-generate transaction_id if missing
      if (!client.transaction_id) {
        (client as any).transaction_id = `TX-${client.facility_id}-${client.client_id}-${Date.now()}`;
      }
      segments.push(buildCPDSegment(client));

      // BHD if applicable
      let bhd = null;
      if (['behavioral_health', 'sud', 'co_occurring'].includes(client.treatment_type)) {
        bhd = await bhdQueries.getByClientProfileId(clientId);
        if (bhd) {
          segments.push(buildBHDSegment(bhd as any));
        }
      }

      // ADD if SUD or co-occurring
      let add = null;
      if (['sud', 'co_occurring'].includes(client.treatment_type)) {
        add = await addQueries.getByClientProfileId(clientId);
        if (add) {
          segments.push(buildADDSegment(add as any));
        }
      }

      // MCD if crisis
      if (['mh_crisis', 'mobile_crisis'].includes(client.treatment_type)) {
        const mcd = await mcdQueries.getByClientProfileId(clientId);
        if (mcd) {
          segments.push(buildMCDSegment(mcd as any));
        }
      }

      // MOB if mobile crisis
      if (client.treatment_type === 'mobile_crisis') {
        const mob = await mobQueries.getByClientProfileId(clientId);
        if (mob) {
          segments.push(buildMOBSegment(mob as any));
        }
      }

      // INS if involuntary
      if (client.treatment_type === 'involuntary') {
        const ins = await insQueries.getByClientProfileId(clientId);
        if (ins) {
          segments.push(buildINSSegment(ins as any));
        }
      }

      transactions.push({ segments });
      clientIds.push(clientId);

      // Compute hash at time of submission
      const hash = computeClientHash(client as any, bhd, add);
      clientHashes.set(clientId, hash);
    }

    // 4. Build the STATUS file
    const builder = new StatusFileBuilder();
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
      file_type: 'STATUS',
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

    // 6. Update all included client_profiles to 'submitted'
    for (const clientId of clientIds) {
      const hash = clientHashes.get(clientId) || '';
      await query(
        `UPDATE client_profiles
         SET submission_status = 'submitted',
             last_submitted_at = NOW(),
             last_batch_id = $1,
             last_submitted_hash = $2,
             data_hash = $2,
             updated_at = NOW()
         WHERE id = $3`,
        [batch.id, hash, clientId]
      );
    }

    // 7. Mark old rejections as fixed for resubmitted records
    if (mode === 'corrections' || statusFilter.includes('fixed')) {
      const fixedClientIds = clients
        .filter(c => (c as any).submission_status === 'fixed')
        .map(c => (c as any).id);

      if (fixedClientIds.length > 0) {
        await query(
          `UPDATE rejection_queue
           SET fixed = true, fixed_at = NOW()
           WHERE client_profile_id = ANY($1::int[]) AND fixed = false`,
          [fixedClientIds]
        );
      }
    }

    // 8. Mark batch as submitted (SFTP or ROADS sim will process it)
    await batchQueries.updateStatus(batch.id, 'submitted');

    // 9. Optionally submit via SFTP (production path)
    let sftpResult = null;
    if (submit_sftp) {
      sftpResult = await uploadFile(result.fileName, result.content);
    }

    return NextResponse.json({
      status: 'success',
      batch_id: batch.id,
      file_name: result.fileName,
      mode: mode || 'default',
      total_transactions: result.totalTransactions,
      total_records: result.totalRecords,
      included_pending: clients.filter(c => (c as any).submission_status === 'pending').length,
      included_fixed: clients.filter(c => (c as any).submission_status === 'fixed').length,
      sftp: sftpResult,
      file_content: result.content,
      file_content_preview: result.content.substring(0, 500),
    });

  } catch (error) {
    console.error('Pipeline error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET() {
  try {
    // Enhanced status with submission breakdown
    const statusCounts = await query(`
      SELECT submission_status, COUNT(*) as count
      FROM client_profiles
      GROUP BY submission_status
    `);

    const byStatus: Record<string, number> = {
      pending: 0,
      submitted: 0,
      accepted: 0,
      rejected: 0,
      fixed: 0,
    };

    let totalClients = 0;
    for (const row of statusCounts.rows) {
      const status = row.submission_status || 'pending';
      byStatus[status] = parseInt(row.count);
      totalClients += parseInt(row.count);
    }

    const nextBatchWouldContain = (byStatus.pending || 0) + (byStatus.fixed || 0);

    // Recent batches
    const batches = await batchQueries.getAll(10);

    // Rejection summary
    const rejectionSummary = await query(`
      SELECT
        COUNT(*) FILTER (WHERE fixed = false) as open_rejections,
        COUNT(*) FILTER (WHERE fixed = true) as resolved_rejections,
        COUNT(DISTINCT client_profile_id) FILTER (WHERE fixed = false) as clients_with_rejections
      FROM rejection_queue
    `);

    return NextResponse.json({
      total_clients: totalClients,
      by_status: byStatus,
      next_batch_would_contain: nextBatchWouldContain,
      rejections: rejectionSummary.rows[0] || { open_rejections: 0, resolved_rejections: 0, clients_with_rejections: 0 },
      last_batch: batches[0] || null,
      recent_batches: batches,
    });

  } catch (error) {
    console.error('Pipeline status error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
