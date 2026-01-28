/**
 * GET /api/ai/audit-log
 * View AI audit log entries for compliance and review
 */

import { NextRequest, NextResponse } from 'next/server';
import { aiAuditLogQueries } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const filter = searchParams.get('filter') || 'recent'; // 'recent', 'all', or request_type
    const type = searchParams.get('type'); // Optional: filter by request_type

    let entries;
    if (type) {
      entries = await aiAuditLogQueries.getByType(type);
    } else if (filter === 'all') {
      entries = await aiAuditLogQueries.getAll();
    } else {
      entries = await aiAuditLogQueries.getRecent();
    }

    // Get stats
    const stats = await aiAuditLogQueries.getStats();

    return NextResponse.json({
      success: true,
      entries,
      stats,
      count: entries.length,
    });
  } catch (err) {
    console.error('Error fetching AI audit log:', err);
    return NextResponse.json(
      { error: 'Failed to fetch audit log', details: String(err) },
      { status: 500 }
    );
  }
}
