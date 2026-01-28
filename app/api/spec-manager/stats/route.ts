// Spec Manager Stats API
import { NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';

export async function GET() {
  try {
    // Get total and active agencies
    const agencyStats = await queryOne<{ total: number; active: number }>(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN active = TRUE THEN 1 ELSE 0 END) as active
      FROM state_agencies
    `);

    // Get pending and breaking changes
    const changeStats = await queryOne<{ pending: number; breaking: number }>(`
      SELECT
        COUNT(*) as pending,
        SUM(CASE WHEN severity = 'breaking' THEN 1 ELSE 0 END) as breaking
      FROM spec_changes
      WHERE status IN ('detected', 'reviewed')
    `);

    // Get documents uploaded this month
    const docStats = await queryOne<{ count: number }>(`
      SELECT COUNT(*) as count
      FROM spec_documents
      WHERE created_at >= date_trunc('month', CURRENT_DATE)
    `);

    // Get active URL monitors
    const monitorStats = await queryOne<{ count: number }>(`
      SELECT COUNT(*) as count
      FROM url_monitors
      WHERE enabled = TRUE
    `);

    // Get last check time
    const lastCheck = await queryOne<{ last_check: string | null }>(`
      SELECT MAX(last_check) as last_check
      FROM url_monitors
    `);

    // Get recent changes
    const recentChanges = await query(`
      SELECT
        sc.id,
        sc.change_type,
        sc.severity,
        sc.description,
        sc.status,
        sc.created_at,
        sa.code as agency_code,
        sa.name as agency_name
      FROM spec_changes sc
      JOIN state_agencies sa ON sc.agency_id = sa.id
      WHERE sc.status IN ('detected', 'reviewed')
      ORDER BY sc.created_at DESC
      LIMIT 10
    `);

    // Get agencies with stats
    const agencies = await query(`
      SELECT
        sa.*,
        (SELECT COUNT(*) FROM spec_documents WHERE agency_id = sa.id) as document_count,
        (SELECT COUNT(*) FROM spec_changes WHERE agency_id = sa.id AND status IN ('detected', 'reviewed')) as pending_changes
      FROM state_agencies sa
      ORDER BY sa.state_code, sa.name
    `);

    return NextResponse.json({
      success: true,
      stats: {
        totalAgencies: agencyStats?.total || 0,
        activeAgencies: agencyStats?.active || 0,
        pendingChanges: changeStats?.pending || 0,
        breakingChanges: changeStats?.breaking || 0,
        documentsThisMonth: docStats?.count || 0,
        monitorsActive: monitorStats?.count || 0,
        lastCheckTime: lastCheck?.last_check || null,
      },
      recentChanges,
      agencies,
    });
  } catch (error) {
    console.error('Error fetching spec manager stats:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch stats' },
      { status: 500 }
    );
  }
}
