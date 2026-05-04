// GET /api/stats - Dashboard statistics

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET() {
  try {
    const [clients, batches, rejections, providers] = await Promise.all([
      query('SELECT COUNT(*) as count FROM client_profiles'),
      query('SELECT COUNT(*) as count, file_type, status FROM batches GROUP BY file_type, status'),
      query('SELECT COUNT(*) as count FROM rejection_queue WHERE fixed = false'),
      query('SELECT COUNT(*) as count FROM providers WHERE active = true'),
    ]);

    return NextResponse.json({
      total_clients: parseInt(clients.rows[0]?.count || '0'),
      batches: batches.rows,
      active_rejections: parseInt(rejections.rows[0]?.count || '0'),
      active_providers: parseInt(providers.rows[0]?.count || '0'),
    });
  } catch (error) {
    console.error('Stats error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
