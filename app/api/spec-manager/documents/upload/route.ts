// Spec Manager Document Upload API
import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { queryOne, execute } from '@/lib/db';

const UPLOAD_DIR = path.join(process.cwd(), 'uploads', 'spec-documents');

// POST /api/spec-manager/documents/upload
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const agencyId = formData.get('agency_id') as string;
    const documentType = formData.get('document_type') as string;
    const title = formData.get('title') as string;
    const version = formData.get('version') as string | null;
    const effectiveDate = formData.get('effective_date') as string | null;
    const notes = formData.get('notes') as string | null;

    // Validate required fields
    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No file provided' },
        { status: 400 }
      );
    }

    if (!agencyId || !documentType || !title) {
      return NextResponse.json(
        { success: false, error: 'Agency ID, document type, and title are required' },
        { status: 400 }
      );
    }

    // Check if agency exists
    const agency = await queryOne<{ code: string; name: string }>('SELECT * FROM state_agencies WHERE id = $1', [agencyId]);
    if (!agency) {
      return NextResponse.json(
        { success: false, error: 'Agency not found' },
        { status: 404 }
      );
    }

    // Validate file type
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'application/rtf',
    ];

    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { success: false, error: 'Invalid file type. Allowed: PDF, Word, TXT, RTF' },
        { status: 400 }
      );
    }

    // Create upload directory if it doesn't exist
    const agencyDir = path.join(UPLOAD_DIR, agency.code.toLowerCase().replace(/[^a-z0-9]/g, '-'));
    if (!existsSync(agencyDir)) {
      await mkdir(agencyDir, { recursive: true });
    }

    // Read file content
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Generate file hash
    const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

    // Check for duplicate
    const existingDoc = await queryOne(`
      SELECT * FROM spec_documents WHERE file_hash = $1 AND agency_id = $2
    `, [fileHash, agencyId]);

    if (existingDoc) {
      return NextResponse.json(
        { success: false, error: 'This exact document has already been uploaded' },
        { status: 409 }
      );
    }

    // Generate unique filename
    const timestamp = Date.now();
    const ext = path.extname(file.name);
    const safeTitle = title.toLowerCase().replace(/[^a-z0-9]/g, '-').substring(0, 50);
    const filename = `${safeTitle}-${timestamp}${ext}`;
    const filePath = path.join(agencyDir, filename);

    // Save file
    await writeFile(filePath, buffer);

    // Save to database
    const result = await execute(`
      INSERT INTO spec_documents (
        agency_id, document_type, title, version, effective_date,
        file_path, file_hash, status, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id
    `, [
      agencyId,
      documentType,
      title,
      version || null,
      effectiveDate || null,
      filePath,
      fileHash,
      'pending',
      notes || null
    ]);

    const newId = result.rows[0]?.id;

    // Log to implementation history
    await execute(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES ($1, $2, $3, $4)
    `, [
      agencyId,
      'document_uploaded',
      `Uploaded ${documentType}: ${title}`,
      'system'
    ]);

    return NextResponse.json({
      success: true,
      data: {
        id: newId,
        file_path: filePath,
        file_hash: fileHash,
      },
      message: 'Document uploaded successfully',
    });
  } catch (error) {
    console.error('Error uploading document:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to upload document' },
      { status: 500 }
    );
  }
}
