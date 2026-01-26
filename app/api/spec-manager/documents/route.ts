// Spec Manager Documents API
import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';

// GET /api/spec-manager/documents
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const agencyId = searchParams.get('agency');
    const status = searchParams.get('status');
    const docType = searchParams.get('type');

    let query = `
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

    if (agencyId) {
      query += ' AND sd.agency_id = ?';
      params.push(agencyId);
    }

    if (status) {
      query += ' AND sd.status = ?';
      params.push(status);
    }

    if (docType) {
      query += ' AND sd.document_type = ?';
      params.push(docType);
    }

    query += ' ORDER BY sd.created_at DESC';

    const documents = db.prepare(query).all(...params);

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
    const agency = db.prepare('SELECT * FROM state_agencies WHERE id = ?').get(data.agency_id) as { name: string } | undefined;
    if (!agency) {
      return NextResponse.json(
        { success: false, error: 'Agency not found' },
        { status: 404 }
      );
    }

    const result = db.prepare(`
      INSERT INTO spec_documents (
        agency_id, document_type, title, version, effective_date,
        file_path, file_hash, source_url, status, notes, extracted_text
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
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
    );

    // Log to implementation history
    db.prepare(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES (?, ?, ?, ?)
    `).run(
      data.agency_id,
      'document_uploaded',
      `Uploaded document: ${data.title}`,
      data.uploaded_by || 'system'
    );

    return NextResponse.json({
      success: true,
      data: { id: result.lastInsertRowid },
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
