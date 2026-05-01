// Pryzma SRE - Batches API
import { NextRequest, NextResponse } from 'next/server';
import { batchQueries, validationErrorQueries } from '@/lib/db';

// Force dynamic rendering since we use searchParams
export const dynamic = 'force-dynamic';

// GET /api/batches - List batches (paginated) or get single batch by batch_id
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const batchId = searchParams.get('batch_id');

    if (batchId) {
      // Get specific batch with errors
      const batch = await batchQueries.getByBatchId(batchId);
      if (!batch) {
        return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
      }

      const errors = await validationErrorQueries.getByBatchId((batch as { id: number }).id);
      return NextResponse.json({ batch, errors });
    }

    // Get paginated batches
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const offset = parseInt(searchParams.get('offset') || '0', 10);

    const result = await batchQueries.getAll({ limit, offset });
    return NextResponse.json(result);
  } catch (error) {
    console.error('Error fetching batches:', error);
    return NextResponse.json(
      { error: 'Failed to fetch batches' },
      { status: 500 }
    );
  }
}
