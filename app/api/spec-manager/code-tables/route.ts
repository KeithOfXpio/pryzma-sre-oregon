// Spec Manager Code Tables API
import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';

// GET /api/spec-manager/code-tables
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const agencyId = searchParams.get('agency');
    const tableId = searchParams.get('table');
    const includeValues = searchParams.get('values') === 'true';

    if (tableId) {
      // Get specific table with its values
      const table = await queryOne(`
        SELECT act.*, sa.code as agency_code, sa.name as agency_name
        FROM agency_code_tables act
        JOIN state_agencies sa ON act.agency_id = sa.id
        WHERE act.id = $1
      `, [tableId]);

      if (!table) {
        return NextResponse.json(
          { success: false, error: 'Code table not found' },
          { status: 404 }
        );
      }

      const values = await query(`
        SELECT * FROM agency_code_values
        WHERE code_table_id = $1
        ORDER BY sort_order, code
      `, [tableId]);

      return NextResponse.json({
        success: true,
        data: { ...table, values },
      });
    }

    // Get all tables (optionally filtered by agency)
    let sql = `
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
    let paramIndex = 1;

    if (agencyId) {
      sql += ` AND act.agency_id = $${paramIndex++}`;
      params.push(agencyId);
    }

    sql += ' ORDER BY sa.state_code, act.table_name';

    const tables = await query<{ id: number }>(sql, params);

    // Optionally include values for each table
    if (includeValues) {
      const tablesWithValues = await Promise.all(
        tables.map(async (table) => {
          const values = await query(`
            SELECT * FROM agency_code_values
            WHERE code_table_id = $1
            ORDER BY sort_order, code
          `, [table.id]);
          return { ...table, values };
        })
      );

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
    const agency = await queryOne<{ name: string }>('SELECT * FROM state_agencies WHERE id = $1', [data.agency_id]);
    if (!agency) {
      return NextResponse.json(
        { success: false, error: 'Agency not found' },
        { status: 404 }
      );
    }

    // Create code table
    const result = await execute(`
      INSERT INTO agency_code_tables (
        agency_id, table_name, description, hl7_segment, hl7_field,
        hl7_table_id, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id
    `, [
      data.agency_id,
      data.table_name,
      data.description || null,
      data.hl7_segment || null,
      data.hl7_field || null,
      data.hl7_table_id || null,
      data.status || 'active'
    ]);

    const tableId = result.rows[0]?.id;

    // Add values if provided
    if (data.values && Array.isArray(data.values)) {
      for (let index = 0; index < data.values.length; index++) {
        const value = data.values[index];
        await execute(`
          INSERT INTO agency_code_values (
            code_table_id, code, display, description, sort_order, active
          ) VALUES ($1, $2, $3, $4, $5, $6)
        `, [
          tableId,
          value.code,
          value.display,
          value.description || null,
          value.sort_order ?? index,
          value.active !== false
        ]);
      }
    }

    // Log to implementation history
    await execute(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES ($1, $2, $3, $4)
    `, [
      data.agency_id,
      'code_table_created',
      `Created code table: ${data.table_name}`,
      data.created_by || 'system'
    ]);

    return NextResponse.json({
      success: true,
      data: { id: tableId },
      message: 'Code table created successfully',
    });
  } catch (error: unknown) {
    console.error('Error creating code table:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    if (errorMessage.includes('duplicate key') || errorMessage.includes('unique constraint')) {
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
    const existing = await queryOne<{ agency_id: number; table_name: string }>('SELECT * FROM agency_code_tables WHERE id = $1', [data.id]);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Code table not found' },
        { status: 404 }
      );
    }

    // Update table metadata
    if (data.table_name || data.description !== undefined || data.status) {
      await execute(`
        UPDATE agency_code_tables SET
          table_name = COALESCE($1, table_name),
          description = COALESCE($2, description),
          hl7_segment = COALESCE($3, hl7_segment),
          hl7_field = COALESCE($4, hl7_field),
          hl7_table_id = COALESCE($5, hl7_table_id),
          status = COALESCE($6, status),
          updated_at = NOW()
        WHERE id = $7
      `, [
        data.table_name,
        data.description,
        data.hl7_segment,
        data.hl7_field,
        data.hl7_table_id,
        data.status,
        data.id
      ]);
    }

    // Replace all values if provided
    if (data.values && Array.isArray(data.values)) {
      // Delete existing values
      await execute('DELETE FROM agency_code_values WHERE code_table_id = $1', [data.id]);

      // Insert new values
      for (let index = 0; index < data.values.length; index++) {
        const value = data.values[index];
        await execute(`
          INSERT INTO agency_code_values (
            code_table_id, code, display, description, sort_order, active
          ) VALUES ($1, $2, $3, $4, $5, $6)
        `, [
          data.id,
          value.code,
          value.display,
          value.description || null,
          value.sort_order ?? index,
          value.active !== false
        ]);
      }
    }

    // Log to implementation history
    await execute(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES ($1, $2, $3, $4)
    `, [
      existing.agency_id,
      'code_table_updated',
      `Updated code table: ${data.table_name || existing.table_name}`,
      data.updated_by || 'system'
    ]);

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
    const existing = await queryOne<{ agency_id: number; table_name: string }>('SELECT * FROM agency_code_tables WHERE id = $1', [tableId]);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Code table not found' },
        { status: 404 }
      );
    }

    // Delete values first (cascade)
    await execute('DELETE FROM agency_code_values WHERE code_table_id = $1', [tableId]);

    // Delete table
    await execute('DELETE FROM agency_code_tables WHERE id = $1', [tableId]);

    // Log to implementation history
    await execute(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES ($1, $2, $3, $4)
    `, [
      existing.agency_id,
      'code_table_deleted',
      `Deleted code table: ${existing.table_name}`,
      'system'
    ]);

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
