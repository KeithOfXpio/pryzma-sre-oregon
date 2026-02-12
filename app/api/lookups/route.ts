// Pryzma SRE - Code Table Lookups API
// GET /api/lookups?agency_id=1          — all tables for agency
// GET /api/lookups?agency_id=1&table=gender — single table
import { NextRequest, NextResponse } from 'next/server';
import { getCodeValues, getAllCodeTablesForAgency, invalidateCache, getCacheStats } from '@/lib/db-lookups';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const agencyIdStr = searchParams.get('agency_id');
    const tableName = searchParams.get('table');

    if (!agencyIdStr) {
      return NextResponse.json(
        { error: 'agency_id query parameter is required' },
        { status: 400 }
      );
    }

    const agencyId = parseInt(agencyIdStr, 10);
    if (isNaN(agencyId)) {
      return NextResponse.json(
        { error: 'agency_id must be a number' },
        { status: 400 }
      );
    }

    if (tableName) {
      // Single table lookup
      const values = await getCodeValues(agencyId, tableName);
      return NextResponse.json({
        agency_id: agencyId,
        table: tableName,
        values,
      });
    } else {
      // All tables for agency
      const tables = await getAllCodeTablesForAgency(agencyId);
      return NextResponse.json({
        agency_id: agencyId,
        tables,
        table_count: Object.keys(tables).length,
      });
    }
  } catch (error) {
    console.error('Error fetching lookups:', error);
    return NextResponse.json(
      { error: 'Failed to fetch lookup data' },
      { status: 500 }
    );
  }
}

// POST /api/lookups — invalidate cache (admin action)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, agency_id } = body;

    if (action === 'invalidate_cache') {
      invalidateCache(agency_id ? parseInt(agency_id, 10) : undefined);
      const stats = getCacheStats();
      return NextResponse.json({
        message: agency_id
          ? `Cache invalidated for agency ${agency_id}`
          : 'All caches invalidated',
        cache_stats: stats,
      });
    }

    return NextResponse.json(
      { error: 'Unknown action. Supported: invalidate_cache' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Error in lookups POST:', error);
    return NextResponse.json(
      { error: 'Failed to process request' },
      { status: 500 }
    );
  }
}
