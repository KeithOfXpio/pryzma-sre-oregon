// Pryzma SRE - Fix File Download Endpoint
// Downloads the XLSX fix file for a preflight batch
import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import * as fs from 'fs';
import * as path from 'path';

// GET /api/pipeline/fix-file?id=PF-XXXXXXXX-XXXXXX
// Download the XLSX fix file for a preflight batch
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const preflightId = searchParams.get('id');

    if (!preflightId) {
      return NextResponse.json(
        { error: 'Preflight ID is required (use ?id=PF-...)' },
        { status: 400 }
      );
    }

    // Look up the preflight batch and fix file path
    const batch = await queryOne<{
      id: number;
      preflight_id: string;
      fix_file_path: string | null;
      status: string;
    }>(
      `SELECT id, preflight_id, fix_file_path, status FROM preflight_batches WHERE preflight_id = $1`,
      [preflightId]
    );

    if (!batch) {
      return NextResponse.json(
        { error: 'Preflight batch not found' },
        { status: 404 }
      );
    }

    if (!batch.fix_file_path) {
      return NextResponse.json(
        { error: 'No fix file available for this batch (no errors found or file not generated)' },
        { status: 404 }
      );
    }

    // Check if file exists
    if (!fs.existsSync(batch.fix_file_path)) {
      return NextResponse.json(
        { error: 'Fix file not found on server', path: batch.fix_file_path },
        { status: 404 }
      );
    }

    // Read the file
    const fileBuffer = fs.readFileSync(batch.fix_file_path);
    const fileName = path.basename(batch.fix_file_path);

    // Return the file as a download
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': fileBuffer.length.toString(),
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error) {
    console.error('Error downloading fix file:', error);
    return NextResponse.json(
      { error: 'Failed to download fix file', details: String(error) },
      { status: 500 }
    );
  }
}
