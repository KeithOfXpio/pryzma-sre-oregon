// Spec Manager - Apply Changes API
// Applies approved engine_fixable changes to the validation engine
// Only applies changes after explicit admin approval

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne, execute } from '@/lib/db';
import { applyApprovedChanges, ApplyChangesResult } from '@/lib/ai/rule-change-detector';
import { DetectedChange } from '@/lib/ai/document-analyzer';

interface SpecChange {
  id: number;
  agency_id: number;
  document_id: number;
  change_type: string;
  severity: string;
  description: string;
  old_value: string | null;
  new_value: string | null;
  technical_impact: string;
  implementation_notes: string | null;
  status: string;
  detected_by: string;
  change_category: string;
  affected_field: string;
  current_rule_json: string | null;
  proposed_rule_json: string | null;
}

interface ApplyRequest {
  changeIds: number[];
  dryRun?: boolean;
  approvedBy?: string;
}

// POST /api/spec-manager/apply - Apply approved changes
export async function POST(request: NextRequest) {
  try {
    const data: ApplyRequest = await request.json();
    const { changeIds, dryRun = false, approvedBy = 'admin' } = data;

    if (!changeIds || !Array.isArray(changeIds) || changeIds.length === 0) {
      return NextResponse.json(
        { success: false, error: 'changeIds array is required' },
        { status: 400 }
      );
    }

    // Fetch the approved changes from the database
    const changes = await query<SpecChange>(
      `SELECT * FROM spec_changes WHERE id = ANY($1) AND status IN ('detected', 'approved')`,
      [changeIds]
    );

    if (changes.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No valid changes found for the provided IDs' },
        { status: 404 }
      );
    }

    // Filter to only engine_fixable changes
    const engineFixableChanges = changes.filter(c => c.change_category === 'engine_fixable');
    const nextgenRequiredChanges = changes.filter(c => c.change_category === 'nextgen_required');
    const documentationOnlyChanges = changes.filter(c => c.change_category === 'documentation_only');

    if (engineFixableChanges.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No engine_fixable changes to apply',
        summary: {
          requested: changeIds.length,
          found: changes.length,
          engineFixable: 0,
          nextgenRequired: nextgenRequiredChanges.length,
          documentationOnly: documentationOnlyChanges.length,
        },
        nextgenRequired: nextgenRequiredChanges.map(c => ({
          id: c.id,
          field: c.affected_field,
          description: c.description,
          message: 'Requires NextGen EHR update - flagged for manual handling',
        })),
      });
    }

    // Type for parsed rule JSON
    interface ParsedRule {
      segment?: string;
      segmentField?: string;
      confidence?: number;
      affectedLookup?: string;
      ruleNumber?: number;
    }

    // Convert database changes to DetectedChange format
    const detectedChanges: DetectedChange[] = engineFixableChanges.map(c => {
      let currentRule: ParsedRule = {};
      let proposedRule: ParsedRule = {};
      try {
        currentRule = c.current_rule_json ? JSON.parse(c.current_rule_json) as ParsedRule : {};
      } catch {
        console.error('Invalid current_rule_json for change:', c.id);
      }
      try {
        proposedRule = c.proposed_rule_json ? JSON.parse(c.proposed_rule_json) as ParsedRule : {};
      } catch {
        console.error('Invalid proposed_rule_json for change:', c.id);
      }

      return {
        changeType: c.change_type as DetectedChange['changeType'],
        category: c.change_category as DetectedChange['category'],
        field: c.affected_field,
        segment: currentRule.segment || '',
        segmentField: currentRule.segmentField || '',
        oldValue: c.old_value,
        newValue: c.new_value,
        description: c.description,
        technicalImpact: c.technical_impact,
        confidence: proposedRule.confidence || 0.8,
        affectedLookup: currentRule.affectedLookup,
        ruleNumber: currentRule.ruleNumber,
      };
    });

    // If dry run, just return what would happen
    if (dryRun) {
      return NextResponse.json({
        success: true,
        dryRun: true,
        message: 'Dry run - no changes applied',
        wouldApply: detectedChanges.map(c => ({
          field: c.field,
          changeType: c.changeType,
          oldValue: c.oldValue,
          newValue: c.newValue,
          description: c.description,
        })),
        summary: {
          engineFixable: engineFixableChanges.length,
          nextgenRequired: nextgenRequiredChanges.length,
          documentationOnly: documentationOnlyChanges.length,
        },
      });
    }

    // Apply the changes
    const result: ApplyChangesResult = await applyApprovedChanges(detectedChanges);

    // Update database status for each change
    for (const applied of result.applied) {
      const dbChange = engineFixableChanges.find(c =>
        c.affected_field === applied.field &&
        c.change_type === applied.changeId.split('-')[1]
      );
      if (dbChange) {
        await execute(
          `UPDATE spec_changes
           SET status = 'implemented',
               implementation_notes = $1,
               implemented_at = NOW(),
               implemented_by = $2
           WHERE id = $3`,
          [applied.details, approvedBy, dbChange.id]
        );
      }
    }

    for (const failed of result.failed) {
      const dbChange = engineFixableChanges.find(c =>
        c.affected_field === failed.field
      );
      if (dbChange) {
        await execute(
          `UPDATE spec_changes
           SET status = 'failed',
               implementation_notes = $1
           WHERE id = $2`,
          [`Failed: ${failed.error || failed.details}`, dbChange.id]
        );
      }
    }

    // Mark nextgen_required changes as flagged
    for (const change of nextgenRequiredChanges) {
      await execute(
        `UPDATE spec_changes
         SET status = 'nextgen_flagged',
             implementation_notes = 'Requires NextGen EHR update'
         WHERE id = $1`,
        [change.id]
      );
    }

    // Mark documentation_only as acknowledged
    for (const change of documentationOnlyChanges) {
      await execute(
        `UPDATE spec_changes
         SET status = 'acknowledged',
             implementation_notes = 'Documentation only - no engine changes needed'
         WHERE id = $1`,
        [change.id]
      );
    }

    // Log the implementation
    const agencyId = changes[0]?.agency_id;
    if (agencyId) {
      await execute(`
        INSERT INTO implementation_history (
          agency_id, action_type, description, performed_by, changes_applied
        ) VALUES ($1, $2, $3, $4, $5)
      `, [
        agencyId,
        'changes_applied',
        `Applied ${result.applied.length} rule changes: ${result.summary}`,
        approvedBy,
        JSON.stringify({
          applied: result.applied.map(a => ({ field: a.field, action: a.action })),
          skipped: result.skipped.length,
          failed: result.failed.length,
        }),
      ]);
    }

    return NextResponse.json({
      success: result.success,
      summary: result.summary,
      counts: {
        applied: result.applied.length,
        skipped: result.skipped.length,
        failed: result.failed.length,
        nextgenFlagged: nextgenRequiredChanges.length,
        documentationAcknowledged: documentationOnlyChanges.length,
      },
      applied: result.applied.map(a => ({
        field: a.field,
        action: a.action,
        details: a.details,
      })),
      skipped: result.skipped.map(s => ({
        field: s.field,
        reason: s.details,
      })),
      failed: result.failed.map(f => ({
        field: f.field,
        error: f.error || f.details,
      })),
      nextgenRequired: nextgenRequiredChanges.map(c => ({
        id: c.id,
        field: c.affected_field,
        description: c.description,
        status: 'flagged for NextGen update',
      })),
    });
  } catch (error) {
    console.error('Error applying changes:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to apply changes', details: String(error) },
      { status: 500 }
    );
  }
}

// GET /api/spec-manager/apply - Get implementation history
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const agencyId = searchParams.get('agencyId');
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    let sql = `
      SELECT
        ih.*,
        sa.name as agency_name
      FROM implementation_history ih
      LEFT JOIN state_agencies sa ON ih.agency_id = sa.id
      WHERE ih.action_type IN ('changes_applied', 'document_analyzed')
    `;

    const params: unknown[] = [];
    let paramIndex = 1;

    if (agencyId) {
      sql += ` AND ih.agency_id = $${paramIndex++}`;
      params.push(agencyId);
    }

    sql += ` ORDER BY ih.created_at DESC LIMIT $${paramIndex}`;
    params.push(limit);

    const history = await query(sql, params);

    // Get summary stats
    const stats = await queryOne(`
      SELECT
        COUNT(*) as total_implementations,
        SUM(CASE WHEN action_type = 'changes_applied' THEN 1 ELSE 0 END) as changes_applied,
        SUM(CASE WHEN action_type = 'document_analyzed' THEN 1 ELSE 0 END) as documents_analyzed,
        MAX(created_at) as last_implementation
      FROM implementation_history
      WHERE action_type IN ('changes_applied', 'document_analyzed')
      ${agencyId ? 'AND agency_id = $1' : ''}
    `, agencyId ? [agencyId] : []);

    // Get pending changes by category
    const pending = await queryOne(`
      SELECT
        COUNT(*) as total_pending,
        SUM(CASE WHEN change_category = 'engine_fixable' THEN 1 ELSE 0 END) as engine_fixable,
        SUM(CASE WHEN change_category = 'nextgen_required' THEN 1 ELSE 0 END) as nextgen_required,
        SUM(CASE WHEN change_category = 'documentation_only' THEN 1 ELSE 0 END) as documentation_only
      FROM spec_changes
      WHERE status = 'detected'
      ${agencyId ? 'AND agency_id = $1' : ''}
    `, agencyId ? [agencyId] : []);

    return NextResponse.json({
      success: true,
      history,
      stats,
      pending,
      count: history.length,
    });
  } catch (error) {
    console.error('Error fetching implementation history:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch implementation history', details: String(error) },
      { status: 500 }
    );
  }
}
