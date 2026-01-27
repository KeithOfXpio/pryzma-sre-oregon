// Pryzma SRE POC Demo - Batches API
import { NextRequest, NextResponse } from 'next/server';
import { batchQueries, validationErrorQueries } from '@/lib/db';

// Force dynamic rendering since we use searchParams
export const dynamic = 'force-dynamic';

// GET /api/batches - List all batches
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const batchId = searchParams.get('batch_id');

    if (batchId) {
      // Get specific batch with errors
      const batch = batchQueries.getByBatchId.get(batchId);
      if (!batch) {
        return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
      }

      const errors = validationErrorQueries.getByBatchId.all((batch as { id: number }).id);
      return NextResponse.json({ batch, errors });
    }

    // Get all batches
    const batches = batchQueries.getAll.all();
    return NextResponse.json({ batches });
  } catch (error) {
    console.error('Error fetching batches:', error);
    return NextResponse.json(
      { error: 'Failed to fetch batches' },
      { status: 500 }
    );
  }
}
