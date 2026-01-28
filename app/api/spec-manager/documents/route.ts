// Spec Manager Documents API
import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';

// GET /api/spec-manager/documents
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const agencyId = searchParams.get('agency');
    const status = searchParams.get('status');
    const docType = searchParams.get('type');

    let sql = `
      SELECT
        sd.*,
        sa.code as agency_code,
        sa.name as agency_name,
        sa.state_code
      FROM spec_documents sd
      JOIN state_agencies sa ON sd.agency_id = sa.id
      WHERE 1=1
    `;

    const params: unknown[] = [];
    let paramIndex = 1;

    if (agencyId) {
      sql += ` AND sd.agency_id = $${paramIndex++}`;
      params.push(agencyId);
    }

    if (status) {
      sql += ` AND sd.status = $${paramIndex++}`;
      params.push(status);
    }

    if (docType) {
      sql += ` AND sd.document_type = $${paramIndex++}`;
      params.push(docType);
    }

    sql += ' ORDER BY sd.created_at DESC';

    const documents = await query(sql, params);

    return NextResponse.json({
      success: true,
      data: documents,
      total: documents.length,
    });
  } catch (error) {
    console.error('Error fetching documents:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch documents' },
      { status: 500 }
    );
  }
}

// POST /api/spec-manager/documents
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();

    // Validate required fields
    if (!data.agency_id || !data.title || !data.document_type) {
      return NextResponse.json(
        { success: false, error: 'Agency ID, title, and document type are required' },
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
      INSERT INTO spec_documents (
        agency_id, document_type, title, version, effective_date,
        file_path, file_hash, source_url, status, notes, extracted_text
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id
    `, [
      data.agency_id,
      data.document_type,
      data.title,
      data.version || null,
      data.effective_date || null,
      data.file_path || null,
      data.file_hash || null,
      data.source_url || null,
      data.status || 'pending',
      data.notes || null,
      data.extracted_text || null
    ]);

    const newId = result.rows[0]?.id;

    // Log to implementation history
    await execute(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES ($1, $2, $3, $4)
    `, [
      data.agency_id,
      'document_uploaded',
      `Uploaded document: ${data.title}`,
      data.uploaded_by || 'system'
    ]);

    return NextResponse.json({
      success: true,
      data: { id: newId },
      message: 'Document created successfully',
    });
  } catch (error) {
    console.error('Error creating document:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create document' },
      { status: 500 }
    );
  }
}
