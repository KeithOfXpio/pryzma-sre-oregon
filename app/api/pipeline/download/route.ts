// GET /api/pipeline/download?batch_id=X
// Downloads a generated ROADS file as a downloadable text file
// POST /api/pipeline/download — generate and download in one step

import { NextRequest, NextResponse } from 'next/server';
import { clientProfileQueries, bhdQueries, addQueries, mcdQueries, mobQueries, insQueries, batchQueries, providerQueries, query } from '@/lib/db';
import { StatusFileBuilder, ServiceFileBuilder } from '@/lib/agencies/oha/roads-builder';
import {
  buildCPDSegment,
  buildBHDSegment,
  buildADDSegment,
  buildMCDSegment,
  buildMOBSegment,
  buildINSSegment,
  buildNMSSegment,
} from '@/lib/agencies/oha/segment-builders';
import { ClientProfile, BehavioralHealthData, NonMedicaidService } from '@/lib/types';
import { ROADSTransaction } from '@/lib/submission';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { facility_id, file_type, is_certification } = body;

    if (!facility_id) {
      return NextResponse.json({ error: 'facility_id is required' }, { status: 400 });
    }

    const provider = await providerQueries.getByFacilityId(facility_id);
    if (!provider) {
      return NextResponse.json({ error: `No provider for facility_id: ${facility_id}` }, { status: 404 });
    }

    const buildConfig = {
      facilityId: provider.facility_id,
      roadsId: provider.roads_id,
      contactName: provider.contact_name,
      contactPhone: provider.contact_phone,
      isCertification: is_certification || false,
    };

    let fileContent: string;
    let fileName: string;
    let totalTransactions: number;
    let totalRecords: number;

    if (file_type === 'SERVICE') {
      // Build SERVICE (NMS) file
      const nmsRows = await query(
        'SELECT * FROM non_medicaid_services WHERE facility_id = $1 ORDER BY id',
        [provider.facility_id]
      );

      if (nmsRows.rows.length === 0) {
        return NextResponse.json({ error: 'No NMS records found for this provider' }, { status: 404 });
      }

      const transactions: ROADSTransaction[] = nmsRows.rows.map((nms: any) => ({
        segments: [buildNMSSegment(nms as NonMedicaidService)],
      }));

      const builder = new ServiceFileBuilder();
      const result = builder.buildFile(transactions, buildConfig);
      fileContent = result.content;
      fileName = result.fileName;
      totalTransactions = result.totalTransactions;
      totalRecords = result.totalRecords;
    } else {
      // Build STATUS file (default)
      const clients = await clientProfileQueries.getAll(provider.id) as ClientProfile[];
      if (clients.length === 0) {
        return NextResponse.json({ error: 'No client records found' }, { status: 404 });
      }

      const transactions: ROADSTransaction[] = [];
      for (const client of clients) {
        const segments: string[] = [];
        segments.push(buildCPDSegment(client));

        if (['behavioral_health', 'sud', 'co_occurring'].includes(client.treatment_type)) {
          const bhd = await bhdQueries.getByClientProfileId(client.id!);
          if (bhd) segments.push(buildBHDSegment(bhd as any));
        }
        if (['sud', 'co_occurring'].includes(client.treatment_type)) {
          const add = await addQueries.getByClientProfileId(client.id!);
          if (add) segments.push(buildADDSegment(add as any));
        }
        if (['mh_crisis', 'mobile_crisis'].includes(client.treatment_type)) {
          const mcd = await mcdQueries.getByClientProfileId(client.id!);
          if (mcd) segments.push(buildMCDSegment(mcd as any));
        }
        if (client.treatment_type === 'mobile_crisis') {
          const mob = await mobQueries.getByClientProfileId(client.id!);
          if (mob) segments.push(buildMOBSegment(mob as any));
        }
        if (client.treatment_type === 'involuntary') {
          const ins = await insQueries.getByClientProfileId(client.id!);
          if (ins) segments.push(buildINSSegment(ins as any));
        }

        transactions.push({ segments });
      }

      const builder = new StatusFileBuilder();
      const result = builder.buildFile(transactions, buildConfig);
      fileContent = result.content;
      fileName = result.fileName;
      totalTransactions = result.totalTransactions;
      totalRecords = result.totalRecords;
    }

    // Return as downloadable file
    return new NextResponse(fileContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'X-File-Name': fileName,
        'X-Total-Transactions': String(totalTransactions),
        'X-Total-Records': String(totalRecords),
      },
    });

  } catch (error) {
    console.error('Download error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
