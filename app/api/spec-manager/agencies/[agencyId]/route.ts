// Spec Manager Single Agency API
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';

interface RouteParams {
  params: Promise<{ agencyId: string }>;
}

// GET /api/spec-manager/agencies/[agencyId]
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { agencyId } = await params;

    const agency = db.prepare(`
      SELECT
        sa.*,
        (SELECT COUNT(*) FROM spec_documents WHERE agency_id = sa.id) as document_count,
        (SELECT COUNT(*) FROM spec_changes WHERE agency_id = sa.id AND status IN ('detected', 'reviewed')) as pending_changes,
        (SELECT COUNT(*) FROM agency_code_tables WHERE agency_id = sa.id) as code_table_count,
        (SELECT COUNT(*) FROM url_monitors WHERE agency_id = sa.id AND enabled = 1) as active_monitors
      FROM state_agencies sa
      WHERE sa.id = ?
    `).get(agencyId);

    if (!agency) {
      return NextResponse.json(
        { success: false, error: 'Agency not found' },
        { status: 404 }
      );
    }

    // Get contacts
    const contacts = db.prepare(`
      SELECT * FROM state_agency_contacts
      WHERE agency_id = ?
      ORDER BY contact_type, name
    `).all(agencyId);

    // Get recent documents
    const documents = db.prepare(`
      SELECT * FROM spec_documents
      WHERE agency_id = ?
      ORDER BY created_at DESC
      LIMIT 10
    `).all(agencyId);

    // Get code tables
    const codeTables = db.prepare(`
      SELECT * FROM agency_code_tables
      WHERE agency_id = ?
      ORDER BY table_name
    `).all(agencyId);

    // Get pending changes
    const changes = db.prepare(`
      SELECT * FROM spec_changes
      WHERE agency_id = ? AND status IN ('detected', 'reviewed')
      ORDER BY created_at DESC
    `).all(agencyId);

    // Get URL monitors
    const monitors = db.prepare(`
      SELECT * FROM url_monitors
      WHERE agency_id = ?
      ORDER BY created_at DESC
    `).all(agencyId);

    return NextResponse.json({
      success: true,
      data: {
        ...agency,
        contacts,
        documents,
        codeTables,
        changes,
        monitors,
      },
    });
  } catch (error) {
    console.error('Error fetching agency:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch agency' },
      { status: 500 }
    );
  }
}

// PUT /api/spec-manager/agencies/[agencyId]
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const { agencyId } = await params;
    const data = await request.json();

    // Check if agency exists
    const existing = db.prepare('SELECT * FROM state_agencies WHERE id = ?').get(agencyId) as { name: string } | undefined;
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Agency not found' },
        { status: 404 }
      );
    }

    db.prepare(`
      UPDATE state_agencies SET
        code = COALESCE(?, code),
        name = COALESCE(?, name),
        full_name = COALESCE(?, full_name),
        state_code = COALESCE(?, state_code),
        agency_type = COALESCE(?, agency_type),
        website_url = ?,
        spec_url = ?,
        sftp_endpoint = ?,
        sftp_port = COALESCE(?, sftp_port),
        hl7_version = COALESCE(?, hl7_version),
        message_types = COALESCE(?, message_types),
        timezone = COALESCE(?, timezone),
        check_frequency_hours = COALESCE(?, check_frequency_hours),
        active = COALESCE(?, active),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      data.code,
      data.name,
      data.full_name,
      data.state_code,
      data.agency_type,
      data.website_url,
      data.spec_url,
      data.sftp_endpoint,
      data.sftp_port,
      data.hl7_version,
      data.message_types ? JSON.stringify(data.message_types) : null,
      data.timezone,
      data.check_frequency_hours,
      data.active !== undefined ? (data.active ? 1 : 0) : null,
      agencyId
    );

    // Log to implementation history
    db.prepare(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES (?, ?, ?, ?)
    `).run(
      agencyId,
      'agency_updated',
      `Updated agency: ${data.name || existing.name}`,
      data.updated_by || 'system'
    );

    return NextResponse.json({
      success: true,
      message: 'Agency updated successfully',
    });
  } catch (error) {
    console.error('Error updating agency:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update agency' },
      { status: 500 }
    );
  }
}

// DELETE /api/spec-manager/agencies/[agencyId]
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { agencyId } = await params;

    // Check if agency exists
    const existing = db.prepare('SELECT * FROM state_agencies WHERE id = ?').get(agencyId) as { name: string } | undefined;
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Agency not found' },
        { status: 404 }
      );
    }

    // Soft delete - just mark as inactive
    db.prepare(`
      UPDATE state_agencies SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(agencyId);

    // Log to implementation history
    db.prepare(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES (?, ?, ?, ?)
    `).run(
      agencyId,
      'agency_deactivated',
      `Deactivated agency: ${existing.name}`,
      'system'
    );

    return NextResponse.json({
      success: true,
      message: 'Agency deactivated successfully',
    });
  } catch (error) {
    console.error('Error deleting agency:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete agency' },
      { status: 500 }
    );
  }
}
