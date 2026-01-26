// Spec Manager Code Tables API
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';

// GET /api/spec-manager/code-tables
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const agencyId = searchParams.get('agency');
    const tableId = searchParams.get('table');
    const includeValues = searchParams.get('values') === 'true';

    if (tableId) {
      // Get specific table with its values
      const table = db.prepare(`
        SELECT act.*, sa.code as agency_code, sa.name as agency_name
        FROM agency_code_tables act
        JOIN state_agencies sa ON act.agency_id = sa.id
        WHERE act.id = ?
      `).get(tableId);

      if (!table) {
        return NextResponse.json(
          { success: false, error: 'Code table not found' },
          { status: 404 }
        );
      }

      const values = db.prepare(`
        SELECT * FROM agency_code_values
        WHERE code_table_id = ?
        ORDER BY sort_order, code
      `).all(tableId);

      return NextResponse.json({
        success: true,
        data: { ...table, values },
      });
    }

    // Get all tables (optionally filtered by agency)
    let query = `
      SELECT
        act.*,
        sa.code as agency_code,
        sa.name as agency_name,
        sa.state_code,
        (SELECT COUNT(*) FROM agency_code_values WHERE code_table_id = act.id) as value_count
      FROM agency_code_tables act
      JOIN state_agencies sa ON act.agency_id = sa.id
      WHERE 1=1
    `;

    const params: unknown[] = [];

    if (agencyId) {
      query += ' AND act.agency_id = ?';
      params.push(agencyId);
    }

    query += ' ORDER BY sa.state_code, act.table_name';

    const tables = db.prepare(query).all(...params);

    // Optionally include values for each table
    if (includeValues) {
      const tablesWithValues = (tables as { id: number }[]).map((table) => {
        const values = db.prepare(`
          SELECT * FROM agency_code_values
          WHERE code_table_id = ?
          ORDER BY sort_order, code
        `).all(table.id);
        return { ...table, values };
      });

      return NextResponse.json({
        success: true,
        data: tablesWithValues,
        total: tablesWithValues.length,
      });
    }

    return NextResponse.json({
      success: true,
      data: tables,
      total: tables.length,
    });
  } catch (error) {
    console.error('Error fetching code tables:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch code tables' },
      { status: 500 }
    );
  }
}

// POST /api/spec-manager/code-tables
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();

    // Validate required fields
    if (!data.agency_id || !data.table_name) {
      return NextResponse.json(
        { success: false, error: 'Agency ID and table name are required' },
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

    // Create code table
    const result = db.prepare(`
      INSERT INTO agency_code_tables (
        agency_id, table_name, description, hl7_segment, hl7_field,
        hl7_table_id, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.agency_id,
      data.table_name,
      data.description || null,
      data.hl7_segment || null,
      data.hl7_field || null,
      data.hl7_table_id || null,
      data.status || 'active'
    );

    const tableId = result.lastInsertRowid;

    // Add values if provided
    if (data.values && Array.isArray(data.values)) {
      const insertValue = db.prepare(`
        INSERT INTO agency_code_values (
          code_table_id, code, display, description, sort_order, active
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);

      data.values.forEach((value: { code: string; display: string; description?: string; sort_order?: number; active?: boolean }, index: number) => {
        insertValue.run(
          tableId,
          value.code,
          value.display,
          value.description || null,
          value.sort_order ?? index,
          value.active !== false ? 1 : 0
        );
      });
    }

    // Log to implementation history
    db.prepare(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES (?, ?, ?, ?)
    `).run(
      data.agency_id,
      'code_table_created',
      `Created code table: ${data.table_name}`,
      data.created_by || 'system'
    );

    return NextResponse.json({
      success: true,
      data: { id: tableId },
      message: 'Code table created successfully',
    });
  } catch (error: unknown) {
    console.error('Error creating code table:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    if (errorMessage.includes('UNIQUE constraint failed')) {
      return NextResponse.json(
        { success: false, error: 'A code table with this name already exists for this agency' },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { success: false, error: 'Failed to create code table' },
      { status: 500 }
    );
  }
}

// PUT /api/spec-manager/code-tables (update table or add values)
export async function PUT(request: NextRequest) {
  try {
    const data = await request.json();

    if (!data.id) {
      return NextResponse.json(
        { success: false, error: 'Table ID is required' },
        { status: 400 }
      );
    }

    // Check if table exists
    const existing = db.prepare('SELECT * FROM agency_code_tables WHERE id = ?').get(data.id) as { agency_id: number; table_name: string } | undefined;
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Code table not found' },
        { status: 404 }
      );
    }

    // Update table metadata
    if (data.table_name || data.description !== undefined || data.status) {
      db.prepare(`
        UPDATE agency_code_tables SET
          table_name = COALESCE(?, table_name),
          description = COALESCE(?, description),
          hl7_segment = COALESCE(?, hl7_segment),
          hl7_field = COALESCE(?, hl7_field),
          hl7_table_id = COALESCE(?, hl7_table_id),
          status = COALESCE(?, status),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(
        data.table_name,
        data.description,
        data.hl7_segment,
        data.hl7_field,
        data.hl7_table_id,
        data.status,
        data.id
      );
    }

    // Replace all values if provided
    if (data.values && Array.isArray(data.values)) {
      // Delete existing values
      db.prepare('DELETE FROM agency_code_values WHERE code_table_id = ?').run(data.id);

      // Insert new values
      const insertValue = db.prepare(`
        INSERT INTO agency_code_values (
          code_table_id, code, display, description, sort_order, active
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);

      data.values.forEach((value: { code: string; display: string; description?: string; sort_order?: number; active?: boolean }, index: number) => {
        insertValue.run(
          data.id,
          value.code,
          value.display,
          value.description || null,
          value.sort_order ?? index,
          value.active !== false ? 1 : 0
        );
      });
    }

    // Log to implementation history
    db.prepare(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES (?, ?, ?, ?)
    `).run(
      existing.agency_id,
      'code_table_updated',
      `Updated code table: ${data.table_name || existing.table_name}`,
      data.updated_by || 'system'
    );

    return NextResponse.json({
      success: true,
      message: 'Code table updated successfully',
    });
  } catch (error) {
    console.error('Error updating code table:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update code table' },
      { status: 500 }
    );
  }
}

// DELETE /api/spec-manager/code-tables
export async function DELETE(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const tableId = searchParams.get('id');

    if (!tableId) {
      return NextResponse.json(
        { success: false, error: 'Table ID is required' },
        { status: 400 }
      );
    }

    // Check if table exists
    const existing = db.prepare('SELECT * FROM agency_code_tables WHERE id = ?').get(tableId) as { agency_id: number; table_name: string } | undefined;
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Code table not found' },
        { status: 404 }
      );
    }

    // Delete values first (cascade)
    db.prepare('DELETE FROM agency_code_values WHERE code_table_id = ?').run(tableId);

    // Delete table
    db.prepare('DELETE FROM agency_code_tables WHERE id = ?').run(tableId);

    // Log to implementation history
    db.prepare(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES (?, ?, ?, ?)
    `).run(
      existing.agency_id,
      'code_table_deleted',
      `Deleted code table: ${existing.table_name}`,
      'system'
    );

    return NextResponse.json({
      success: true,
      message: 'Code table deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting code table:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete code table' },
      { status: 500 }
    );
  }
}
