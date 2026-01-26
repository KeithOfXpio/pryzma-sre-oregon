// Spec Manager Changes API
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';

// GET /api/spec-manager/changes
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const agencyId = searchParams.get('agency');
    const status = searchParams.get('status');
    const severity = searchParams.get('severity');

    let query = `
      SELECT
        sc.*,
        sa.code as agency_code,
        sa.name as agency_name,
        sa.state_code,
        sd.title as document_title
      FROM spec_changes sc
      JOIN state_agencies sa ON sc.agency_id = sa.id
      LEFT JOIN spec_documents sd ON sc.document_id = sd.id
      WHERE 1=1
    `;

    const params: unknown[] = [];

    if (agencyId) {
      query += ' AND sc.agency_id = ?';
      params.push(agencyId);
    }

    if (status) {
      if (status === 'pending') {
        query += ' AND sc.status IN (?, ?)';
        params.push('detected', 'reviewed');
      } else {
        query += ' AND sc.status = ?';
        params.push(status);
      }
    }

    if (severity) {
      query += ' AND sc.severity = ?';
      params.push(severity);
    }

    query += ' ORDER BY sc.created_at DESC';

    const changes = db.prepare(query).all(...params);

    return NextResponse.json({
      success: true,
      data: changes,
      total: changes.length,
    });
  } catch (error) {
    console.error('Error fetching changes:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch changes' },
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
    const agency = db.prepare('SELECT * FROM state_agencies WHERE id = ?').get(data.agency_id) as { name: string } | undefined;
    if (!agency) {
      return NextResponse.json(
        { success: false, error: 'Agency not found' },
        { status: 404 }
      );
    }

    const result = db.prepare(`
      INSERT INTO spec_changes (
        agency_id, document_id, change_type, severity, description,
        old_value, new_value, technical_impact, implementation_notes,
        status, detected_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.agency_id,
      data.document_id || null,
      data.change_type,
      data.severity,
      data.description,
      data.old_value || null,
      data.new_value || null,
      data.technical_impact || null,
      data.implementation_notes || null,
      data.status || 'detected',
      data.detected_by || 'manual'
    );

    // Log to implementation history
    db.prepare(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES (?, ?, ?, ?)
    `).run(
      data.agency_id,
      'change_detected',
      `${data.severity.toUpperCase()} change detected: ${data.description.substring(0, 100)}`,
      data.created_by || 'system'
    );

    return NextResponse.json({
      success: true,
      data: { id: result.lastInsertRowid },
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
    const existing = db.prepare('SELECT * FROM spec_changes WHERE id = ?').get(data.id) as { agency_id: number; description: string; status: string } | undefined;
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Change not found' },
        { status: 404 }
      );
    }

    db.prepare(`
      UPDATE spec_changes SET
        status = COALESCE(?, status),
        implementation_notes = COALESCE(?, implementation_notes),
        reviewed_by = COALESCE(?, reviewed_by),
        reviewed_at = CASE WHEN ? IS NOT NULL THEN CURRENT_TIMESTAMP ELSE reviewed_at END,
        implemented_by = COALESCE(?, implemented_by),
        implemented_at = CASE WHEN ? = 'implemented' THEN CURRENT_TIMESTAMP ELSE implemented_at END,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      data.status,
      data.implementation_notes,
      data.reviewed_by,
      data.status === 'reviewed' ? 'yes' : null,
      data.implemented_by,
      data.status,
      data.id
    );

    // Log status changes
    if (data.status && data.status !== existing.status) {
      db.prepare(`
        INSERT INTO implementation_history (
          agency_id, action_type, description, performed_by
        ) VALUES (?, ?, ?, ?)
      `).run(
        existing.agency_id,
        `change_${data.status}`,
        `Change status updated to ${data.status}: ${existing.description.substring(0, 100)}`,
        data.updated_by || 'system'
      );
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
