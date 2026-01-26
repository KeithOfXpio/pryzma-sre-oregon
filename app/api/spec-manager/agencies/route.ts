// Spec Manager Agencies API
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';

// GET /api/spec-manager/agencies
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const stateCode = searchParams.get('state');
    const active = searchParams.get('active');

    let query = `
      SELECT
        sa.*,
        (SELECT COUNT(*) FROM spec_documents WHERE agency_id = sa.id) as document_count,
        (SELECT COUNT(*) FROM spec_changes WHERE agency_id = sa.id AND status IN ('detected', 'reviewed')) as pending_changes,
        (SELECT COUNT(*) FROM agency_code_tables WHERE agency_id = sa.id) as code_table_count,
        (SELECT COUNT(*) FROM url_monitors WHERE agency_id = sa.id AND enabled = 1) as active_monitors
      FROM state_agencies sa
      WHERE 1=1
    `;

    const params: unknown[] = [];

    if (stateCode) {
      query += ' AND sa.state_code = ?';
      params.push(stateCode);
    }

    if (active !== null) {
      query += ' AND sa.active = ?';
      params.push(active === 'true' ? 1 : 0);
    }

    query += ' ORDER BY sa.state_code, sa.name';

    const agencies = db.prepare(query).all(...params);

    return NextResponse.json({
      success: true,
      data: agencies,
      total: agencies.length,
    });
  } catch (error) {
    console.error('Error fetching agencies:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch agencies' },
      { status: 500 }
    );
  }
}

// POST /api/spec-manager/agencies
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();

    // Validate required fields
    if (!data.code || !data.name || !data.state_code) {
      return NextResponse.json(
        { success: false, error: 'Code, name, and state_code are required' },
        { status: 400 }
      );
    }

    const result = db.prepare(`
      INSERT INTO state_agencies (
        code, name, full_name, state_code, agency_type,
        website_url, spec_url, sftp_endpoint, sftp_port,
        hl7_version, message_types, timezone, check_frequency_hours
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.code,
      data.name,
      data.full_name || null,
      data.state_code,
      data.agency_type || 'state',
      data.website_url || null,
      data.spec_url || null,
      data.sftp_endpoint || null,
      data.sftp_port || 22,
      data.hl7_version || '2.8',
      JSON.stringify(data.message_types || ['A01', 'A03']),
      data.timezone || 'America/New_York',
      data.check_frequency_hours || 168
    );

    // Log to implementation history
    db.prepare(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES (?, ?, ?, ?)
    `).run(
      result.lastInsertRowid,
      'agency_created',
      `Created agency: ${data.name} (${data.code})`,
      data.created_by || 'system'
    );

    return NextResponse.json({
      success: true,
      data: { id: result.lastInsertRowid },
      message: 'Agency created successfully',
    });
  } catch (error: unknown) {
    console.error('Error creating agency:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    if (errorMessage.includes('UNIQUE constraint failed')) {
      return NextResponse.json(
        { success: false, error: 'An agency with this code already exists' },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { success: false, error: 'Failed to create agency' },
      { status: 500 }
    );
  }
}
