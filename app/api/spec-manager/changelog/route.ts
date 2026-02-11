// Change Log API - Version history and implementation timeline
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

interface VersionHistory {
  id: number;
  title: string;
  version: string | null;
  effective_date: string | null;
  expiration_date: string | null;
  status: string;
  created_at: string;
  is_current: boolean;
  change_count: number;
}

interface ImplementationEvent {
  id: number;
  action_type: string;
  description: string;
  performed_by: string | null;
  created_at: string;
  agency_code: string | null;
  change_severity: string | null;
  can_rollback: boolean;
  rolled_back: boolean;
}

// GET /api/spec-manager/changelog
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const agencyId = searchParams.get('agency');
    const view = searchParams.get('view') || 'all'; // 'versions', 'timeline', 'all'

    const results: {
      versions?: VersionHistory[];
      timeline?: ImplementationEvent[];
      summary?: {
        totalVersions: number;
        activeVersion: string | null;
        productionDate: string | null;
        totalEvents: number;
        lastActivity: string | null;
      };
    } = {};

    // Get version history from spec_documents
    if (view === 'versions' || view === 'all') {
      let versionSql = `
        SELECT
          sd.id,
          sd.title,
          sd.version,
          sd.effective_date,
          sd.expiration_date,
          sd.status,
          sd.created_at,
          CASE WHEN sd.status = 'active' AND sd.expiration_date IS NULL THEN true ELSE false END as is_current,
          COALESCE((
            SELECT COUNT(*) FROM spec_changes sc WHERE sc.new_document_id = sd.id
          ), 0)::integer as change_count
        FROM spec_documents sd
        WHERE 1=1
      `;
      const params: unknown[] = [];
      let paramIndex = 1;

      if (agencyId) {
        versionSql += ` AND sd.agency_id = $${paramIndex++}`;
        params.push(agencyId);
      }

      versionSql += ` ORDER BY sd.version DESC NULLS LAST, sd.created_at DESC`;

      results.versions = await query(versionSql, params);
    }

    // Get implementation timeline
    if (view === 'timeline' || view === 'all') {
      let timelineSql = `
        SELECT
          ih.id,
          ih.action_type,
          ih.description,
          ih.performed_by,
          ih.created_at,
          sa.code as agency_code,
          sc.severity as change_severity,
          ih.can_rollback,
          COALESCE(ih.rolled_back, false) as rolled_back
        FROM implementation_history ih
        LEFT JOIN state_agencies sa ON ih.agency_id = sa.id
        LEFT JOIN spec_changes sc ON ih.change_id = sc.id
        WHERE 1=1
      `;
      const params: unknown[] = [];
      let paramIndex = 1;

      if (agencyId) {
        timelineSql += ` AND ih.agency_id = $${paramIndex++}`;
        params.push(agencyId);
      }

      timelineSql += ` ORDER BY ih.created_at DESC LIMIT 100`;

      results.timeline = await query(timelineSql, params);
    }

    // Get summary stats
    const activeDoc = await query(`
      SELECT version, effective_date
      FROM spec_documents
      WHERE status = 'active' AND expiration_date IS NULL
      ORDER BY effective_date DESC NULLS LAST
      LIMIT 1
    `);

    const lastEvent = await query(`
      SELECT created_at FROM implementation_history ORDER BY created_at DESC LIMIT 1
    `);

    const versionCount = await query(`SELECT COUNT(DISTINCT version) as count FROM spec_documents WHERE version IS NOT NULL`);
    const eventCount = await query(`SELECT COUNT(*) as count FROM implementation_history`);

    results.summary = {
      totalVersions: parseInt(versionCount[0]?.count || '0', 10),
      activeVersion: activeDoc[0]?.version || null,
      productionDate: activeDoc[0]?.effective_date || null,
      totalEvents: parseInt(eventCount[0]?.count || '0', 10),
      lastActivity: lastEvent[0]?.created_at || null,
    };

    return NextResponse.json({
      success: true,
      data: results,
    });
  } catch (error) {
    console.error('Error fetching changelog:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch changelog', details: String(error) },
      { status: 500 }
    );
  }
}
