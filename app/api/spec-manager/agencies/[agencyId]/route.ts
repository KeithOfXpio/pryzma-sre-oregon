// Spec Manager Single Agency API
import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';

interface RouteParams {
  params: Promise<{ agencyId: string }>;
}

// GET /api/spec-manager/agencies/[agencyId]
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { agencyId } = await params;

    const agency = await queryOne(`
      SELECT
        sa.*,
        (SELECT COUNT(*) FROM spec_documents WHERE agency_id = sa.id) as document_count,
        (SELECT COUNT(*) FROM spec_changes WHERE agency_id = sa.id AND status IN ('detected', 'reviewed')) as pending_changes,
        (SELECT COUNT(*) FROM agency_code_tables WHERE agency_id = sa.id) as code_table_count,
        (SELECT COUNT(*) FROM url_monitors WHERE agency_id = sa.id AND enabled = TRUE) as active_monitors
      FROM state_agencies sa
      WHERE sa.id = $1
    `, [agencyId]);

    if (!agency) {
      return NextResponse.json(
        { success: false, error: 'Agency not found' },
        { status: 404 }
      );
    }

    // Get contacts
    const contacts = await query(`
      SELECT * FROM state_agency_contacts
      WHERE agency_id = $1
      ORDER BY contact_type, name
    `, [agencyId]);

    // Get recent documents
    const documents = await query(`
      SELECT * FROM spec_documents
      WHERE agency_id = $1
      ORDER BY created_at DESC
      LIMIT 10
    `, [agencyId]);

    // Get code tables
    const codeTables = await query(`
      SELECT * FROM agency_code_tables
      WHERE agency_id = $1
      ORDER BY table_name
    `, [agencyId]);

    // Get pending changes
    const changes = await query(`
      SELECT * FROM spec_changes
      WHERE agency_id = $1 AND status IN ('detected', 'reviewed')
      ORDER BY created_at DESC
    `, [agencyId]);

    // Get URL monitors
    const monitors = await query(`
      SELECT * FROM url_monitors
      WHERE agency_id = $1
      ORDER BY created_at DESC
    `, [agencyId]);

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
    const existing = await queryOne<{ name: string }>('SELECT * FROM state_agencies WHERE id = $1', [agencyId]);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Agency not found' },
        { status: 404 }
      );
    }

    await execute(`
      UPDATE state_agencies SET
        code = COALESCE($1, code),
        name = COALESCE($2, name),
        full_name = COALESCE($3, full_name),
        state_code = COALESCE($4, state_code),
        agency_type = COALESCE($5, agency_type),
        website_url = $6,
        spec_url = $7,
        sftp_endpoint = $8,
        sftp_port = COALESCE($9, sftp_port),
        hl7_version = COALESCE($10, hl7_version),
        message_types = COALESCE($11, message_types),
        timezone = COALESCE($12, timezone),
        check_frequency_hours = COALESCE($13, check_frequency_hours),
        active = COALESCE($14, active),
        updated_at = NOW()
      WHERE id = $15
    `, [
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
      data.active !== undefined ? data.active : null,
      agencyId
    ]);

    // Log to implementation history
    await execute(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES ($1, $2, $3, $4)
    `, [
      agencyId,
      'agency_updated',
      `Updated agency: ${data.name || existing.name}`,
      data.updated_by || 'system'
    ]);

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
    const existing = await queryOne<{ name: string }>('SELECT * FROM state_agencies WHERE id = $1', [agencyId]);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Agency not found' },
        { status: 404 }
      );
    }

    // Soft delete - just mark as inactive
    await execute(`
      UPDATE state_agencies SET active = FALSE, updated_at = NOW() WHERE id = $1
    `, [agencyId]);

    // Log to implementation history
    await execute(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES ($1, $2, $3, $4)
    `, [
      agencyId,
      'agency_deactivated',
      `Deactivated agency: ${existing.name}`,
      'system'
    ]);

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
