// Spec Manager Changes API
import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';

// GET /api/spec-manager/changes
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const agencyId = searchParams.get('agency');
    const status = searchParams.get('status');
    const severity = searchParams.get('severity');

    let sql = `
      SELECT
        sc.*,
        sa.code as agency_code,
        sa.name as agency_name,
        sa.state_code,
        sd.title as document_title,
        EXTRACT(DAY FROM (NOW() - sc.created_at))::integer as days_old
      FROM spec_changes sc
      JOIN state_agencies sa ON sc.agency_id = sa.id
      LEFT JOIN spec_documents sd ON sc.new_document_id = sd.id
      WHERE 1=1
    `;

    const params: unknown[] = [];
    let paramIndex = 1;

    if (agencyId) {
      sql += ` AND sc.agency_id = $${paramIndex++}`;
      params.push(agencyId);
    }

    if (status) {
      if (status === 'pending') {
        sql += ` AND sc.status IN ($${paramIndex++}, $${paramIndex++})`;
        params.push('detected', 'reviewed');
      } else {
        sql += ` AND sc.status = $${paramIndex++}`;
        params.push(status);
      }
    }

    if (severity) {
      sql += ` AND sc.severity = $${paramIndex++}`;
      params.push(severity);
    }

    sql += ' ORDER BY sc.created_at DESC';

    const changes = await query(sql, params);

    return NextResponse.json({
      success: true,
      data: changes,
      total: changes.length,
    });
  } catch (error) {
    console.error('Error fetching changes:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch changes', details: String(error) },
      { status: 500 }
    );
  }
}

// POST /api/spec-manager/changes
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();

    // Validate required fields
    if (!data.agency_id || !data.change_type || !data.severity || !data.description) {
      return NextResponse.json(
        { success: false, error: 'Agency ID, change type, severity, and description are required' },
        { status: 400 }
      );
    }

    // Check if agency exists
    const agency = await queryOne<{ name: string }>('SELECT * FROM state_agencies WHERE id = $1', [data.agency_id]);
    if (!agency) {
      return NextResponse.json(
        { success: false, error: 'Agency not found' },
        { status: 404 }
      );
    }

    const result = await execute(`
      INSERT INTO spec_changes (
        agency_id, new_document_id, change_type, severity, description,
        old_value, new_value, technical_impact, implementation_notes,
        change_category, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id
    `, [
      data.agency_id,
      data.document_id || null,
      data.change_type,
      data.severity,
      data.description,
      data.old_value || null,
      data.new_value || null,
      data.technical_impact || null,
      data.implementation_notes || null,
      data.change_category || null,
      data.status || 'detected'
    ]);

    const newId = result.rows[0]?.id;

    // Log to implementation history
    await execute(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES ($1, $2, $3, $4)
    `, [
      data.agency_id,
      'change_detected',
      `${data.severity.toUpperCase()} change detected: ${data.description.substring(0, 100)}`,
      data.created_by || 'system'
    ]);

    return NextResponse.json({
      success: true,
      data: { id: newId },
      message: 'Change recorded successfully',
    });
  } catch (error) {
    console.error('Error creating change:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create change' },
      { status: 500 }
    );
  }
}

// PUT /api/spec-manager/changes (update status, add notes)
export async function PUT(request: NextRequest) {
  try {
    const data = await request.json();

    if (!data.id) {
      return NextResponse.json(
        { success: false, error: 'Change ID is required' },
        { status: 400 }
      );
    }

    // Check if change exists
    const existing = await queryOne<{ agency_id: number; description: string; status: string }>('SELECT * FROM spec_changes WHERE id = $1', [data.id]);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Change not found' },
        { status: 404 }
      );
    }

    await execute(`
      UPDATE spec_changes SET
        status = COALESCE($1, status),
        implementation_notes = COALESCE($2, implementation_notes),
        reviewed_by = COALESCE($3, reviewed_by),
        reviewed_at = CASE WHEN $4 IS NOT NULL THEN NOW() ELSE reviewed_at END,
        implemented_by = COALESCE($5, implemented_by),
        implemented_at = CASE WHEN $6 = 'implemented' THEN NOW() ELSE implemented_at END,
        updated_at = NOW()
      WHERE id = $7
    `, [
      data.status,
      data.implementation_notes,
      data.reviewed_by,
      data.status === 'reviewed' ? 'yes' : null,
      data.implemented_by,
      data.status,
      data.id
    ]);

    // Log status changes
    if (data.status && data.status !== existing.status) {
      await execute(`
        INSERT INTO implementation_history (
          agency_id, action_type, description, performed_by
        ) VALUES ($1, $2, $3, $4)
      `, [
        existing.agency_id,
        `change_${data.status}`,
        `Change status updated to ${data.status}: ${existing.description.substring(0, 100)}`,
        data.updated_by || 'system'
      ]);
    }

    return NextResponse.json({
      success: true,
      message: 'Change updated successfully',
    });
  } catch (error) {
    console.error('Error updating change:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update change' },
      { status: 500 }
    );
  }
}
