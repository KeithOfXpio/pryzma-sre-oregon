// Spec Manager - Document Analysis API
// Triggers AI analysis of uploaded documents to detect rule changes

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';
import { analyzeDocument, compareDocuments } from '@/lib/ai/document-analyzer';
import { validateChange, previewChange } from '@/lib/ai/rule-change-detector';
import fs from 'fs';

interface SpecDocument {
  id: number;
  agency_id: number;
  document_type: string;
  title: string;
  version: string | null;
  file_path: string;
  status: string;
}

// POST /api/spec-manager/analyze - Analyze a document for changes
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { documentId, compareWithId } = data;

    if (!documentId) {
      return NextResponse.json(
        { success: false, error: 'documentId is required' },
        { status: 400 }
      );
    }

    // Get the document to analyze
    const document = await queryOne<SpecDocument>(
      'SELECT * FROM spec_documents WHERE id = $1',
      [documentId]
    );

    if (!document) {
      return NextResponse.json(
        { success: false, error: 'Document not found' },
        { status: 404 }
      );
    }

    // Read document content
    if (!fs.existsSync(document.file_path)) {
      return NextResponse.json(
        { success: false, error: 'Document file not found on disk' },
        { status: 404 }
      );
    }

    const documentContent = fs.readFileSync(document.file_path, 'utf-8');

    let analysisResult;

    if (compareWithId) {
      // Compare with another document
      const oldDocument = await queryOne<SpecDocument>(
        'SELECT * FROM spec_documents WHERE id = $1',
        [compareWithId]
      );

      if (!oldDocument) {
        return NextResponse.json(
          { success: false, error: 'Comparison document not found' },
          { status: 404 }
        );
      }

      if (!fs.existsSync(oldDocument.file_path)) {
        return NextResponse.json(
          { success: false, error: 'Comparison document file not found' },
          { status: 404 }
        );
      }

      const oldContent = fs.readFileSync(oldDocument.file_path, 'utf-8');

      analysisResult = await compareDocuments(
        oldContent,
        documentContent,
        oldDocument.version || 'old',
        document.version || 'new'
      );
    } else {
      // Analyze against current rules
      analysisResult = await analyzeDocument(documentContent, document.title, document.agency_id);
    }

    if (!analysisResult.success) {
      return NextResponse.json(
        { success: false, error: analysisResult.error || 'Analysis failed' },
        { status: 500 }
      );
    }

    // Store detected changes in the database
    const savedChanges = [];
    for (const change of analysisResult.changes) {
      const validation = validateChange(change);
      const preview = previewChange(change);

      const result = await execute(`
        INSERT INTO spec_changes (
          agency_id, document_id, change_type, severity, description,
          old_value, new_value, technical_impact, implementation_notes,
          status, detected_by, change_category, affected_field,
          current_rule_json, proposed_rule_json
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        RETURNING id
      `, [
        document.agency_id,
        document.id,
        change.changeType,
        change.category === 'nextgen_required' ? 'high' : change.category === 'engine_fixable' ? 'medium' : 'low',
        change.description,
        change.oldValue,
        change.newValue,
        change.technicalImpact,
        preview,
        'detected',
        'ai_analyzer',
        change.category,
        change.field,
        JSON.stringify({
          segment: change.segment,
          segmentField: change.segmentField,
          affectedLookup: change.affectedLookup,
          ruleNumber: change.ruleNumber,
        }),
        JSON.stringify({
          changeType: change.changeType,
          newValue: change.newValue,
          confidence: change.confidence,
          canAutoApply: validation.valid,
          validationReason: validation.reason,
        }),
      ]);

      savedChanges.push({
        id: result.rows[0]?.id,
        ...change,
        canAutoApply: validation.valid,
        validationReason: validation.reason,
        preview,
      });
    }

    // Update document status
    await execute(
      `UPDATE spec_documents SET status = 'analyzed', analyzed_at = NOW() WHERE id = $1`,
      [document.id]
    );

    // Log analysis
    await execute(`
      INSERT INTO implementation_history (
        agency_id, action_type, description, performed_by
      ) VALUES ($1, $2, $3, $4)
    `, [
      document.agency_id,
      'document_analyzed',
      `AI analyzed "${document.title}": ${analysisResult.totalChanges} changes detected (${analysisResult.engineFixableCount} auto-fixable, ${analysisResult.nextgenRequiredCount} NextGen-required)`,
      'ai_analyzer',
    ]);

    return NextResponse.json({
      success: true,
      documentId: document.id,
      documentTitle: document.title,
      analysis: {
        summary: analysisResult.summary,
        confidence: analysisResult.confidence,
        tokensUsed: analysisResult.tokensUsed,
      },
      counts: {
        total: analysisResult.totalChanges,
        engineFixable: analysisResult.engineFixableCount,
        nextgenRequired: analysisResult.nextgenRequiredCount,
        documentationOnly: analysisResult.documentationOnlyCount,
      },
      changes: savedChanges,
    });
  } catch (error) {
    console.error('Error analyzing document:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to analyze document', details: String(error) },
      { status: 500 }
    );
  }
}

// GET /api/spec-manager/analyze - Get analysis results for a document
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const documentId = searchParams.get('documentId');
    const agencyId = searchParams.get('agencyId');
    const category = searchParams.get('category');
    const status = searchParams.get('status');

    let sql = `
      SELECT
        sc.*,
        sd.title as document_title,
        sd.version as document_version,
        sa.name as agency_name
      FROM spec_changes sc
      LEFT JOIN spec_documents sd ON sc.document_id = sd.id
      LEFT JOIN state_agencies sa ON sc.agency_id = sa.id
      WHERE sc.detected_by = 'ai_analyzer'
    `;

    const params: unknown[] = [];
    let paramIndex = 1;

    if (documentId) {
      sql += ` AND sc.document_id = $${paramIndex++}`;
      params.push(documentId);
    }

    if (agencyId) {
      sql += ` AND sc.agency_id = $${paramIndex++}`;
      params.push(agencyId);
    }

    if (category) {
      sql += ` AND sc.change_category = $${paramIndex++}`;
      params.push(category);
    }

    if (status) {
      sql += ` AND sc.status = $${paramIndex++}`;
      params.push(status);
    }

    sql += ' ORDER BY sc.created_at DESC';

    const changes = await query(sql, params);

    // Get summary stats
    const stats = await queryOne(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN change_category = 'engine_fixable' THEN 1 ELSE 0 END) as engine_fixable,
        SUM(CASE WHEN change_category = 'nextgen_required' THEN 1 ELSE 0 END) as nextgen_required,
        SUM(CASE WHEN change_category = 'documentation_only' THEN 1 ELSE 0 END) as documentation_only,
        SUM(CASE WHEN status = 'detected' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'implemented' THEN 1 ELSE 0 END) as applied
      FROM spec_changes
      WHERE detected_by = 'ai_analyzer'
      ${documentId ? 'AND document_id = $1' : ''}
    `, documentId ? [documentId] : []);

    return NextResponse.json({
      success: true,
      changes,
      stats,
      count: changes.length,
    });
  } catch (error) {
    console.error('Error fetching analysis results:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch analysis results', details: String(error) },
      { status: 500 }
    );
  }
}
