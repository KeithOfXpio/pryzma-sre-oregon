// V2.1 Specification Changes Export API
// Generates XLSX file with ALL spec changes (breaking, major, and documentation)
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import ExcelJS from 'exceljs';

interface SpecChange {
  id: number;
  agency_name: string;
  change_type: string;
  severity: string;
  description: string;
  old_value: string | null;
  new_value: string | null;
  technical_impact: string | null;
  implementation_notes: string | null;
  affected_field: string | null;
  change_category: string | null;
  status: string;
  created_at: string;
  days_old: number;
}

// POST /api/spec-manager/nextgen-export
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { changeIds, exportAll } = data;

    let sql = `
      SELECT
        sc.id,
        sa.name as agency_name,
        sc.change_type,
        sc.severity,
        sc.description,
        sc.old_value,
        sc.new_value,
        sc.technical_impact,
        sc.implementation_notes,
        sc.affected_field,
        sc.change_category,
        sc.status,
        sc.created_at,
        EXTRACT(DAY FROM (NOW() - sc.created_at))::integer as days_old
      FROM spec_changes sc
      JOIN state_agencies sa ON sc.agency_id = sa.id
      WHERE sc.status NOT IN ('implemented', 'dismissed')
    `;

    const params: unknown[] = [];

    if (!exportAll && changeIds && changeIds.length > 0) {
      sql += ` AND sc.id = ANY($1)`;
      params.push(changeIds);
    }

    sql += ' ORDER BY sc.severity DESC, sc.created_at DESC';

    const changes = await query(sql, params) as SpecChange[];

    if (changes.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No V2.1 specification changes found to export' },
        { status: 404 }
      );
    }

    // Create workbook
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Pryzma SRE';
    workbook.created = new Date();

    // ========================================
    // Sheet 1: V2.1 Changes Summary
    // ========================================
    const summarySheet = workbook.addWorksheet('V2.1 Changes Summary', {
      properties: { tabColor: { argb: 'FF6B6B' } },
    });

    summarySheet.columns = [
      { header: 'Metric', key: 'metric', width: 45 },
      { header: 'Value', key: 'value', width: 25 },
    ];

    const headerRow = summarySheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'C00000' } };

    const breakingCount = changes.filter(c => c.severity === 'breaking').length;
    const majorCount = changes.filter(c => c.severity === 'major').length;
    const minorCount = changes.filter(c => c.severity === 'minor').length;
    const staleCount = changes.filter(c => c.days_old > 14).length;
    const uniqueFields = new Set(changes.filter(c => c.affected_field).map(c => c.affected_field));

    // Count by category
    const nextgenRequired = changes.filter(c => c.change_category === 'nextgen_required').length;
    const engineFixable = changes.filter(c => c.change_category === 'engine_fixable').length;
    const documentationOnly = changes.filter(c => c.change_category === 'documentation_only').length;

    summarySheet.addRows([
      { metric: 'DBHDS V2.1 Specification Changes Export', value: '' },
      { metric: 'Export Generated', value: new Date().toLocaleString() },
      { metric: '', value: '' },
      { metric: '=== TOTAL CHANGES ===', value: changes.length },
      { metric: '', value: '' },
      { metric: '--- BY CATEGORY ---', value: '' },
      { metric: 'NextGen EHR Required (Breaking Changes)', value: nextgenRequired },
      { metric: 'Engine Fixable (Major Changes)', value: engineFixable },
      { metric: 'Documentation Only (Minor Changes)', value: documentationOnly },
      { metric: '', value: '' },
      { metric: '--- BY SEVERITY ---', value: '' },
      { metric: 'BREAKING (Immediate Action Required)', value: breakingCount },
      { metric: 'MAJOR (High Priority)', value: majorCount },
      { metric: 'MINOR (Low Priority)', value: minorCount },
      { metric: '', value: '' },
      { metric: 'Stale Changes (> 14 days old)', value: staleCount },
      { metric: 'Unique Fields Affected', value: uniqueFields.size },
      { metric: '', value: '' },
      { metric: '--- ACTIONS BY CATEGORY ---', value: '' },
      { metric: 'nextgen_required: Update NextGen EHR forms/fields', value: '' },
      { metric: 'engine_fixable: Pryzma engine will handle automatically', value: '' },
      { metric: 'documentation_only: For reference/awareness', value: '' },
    ]);

    // Highlight breaking count if > 0
    if (breakingCount > 0) {
      const breakingRow = summarySheet.getRow(13); // Row for BREAKING in BY SEVERITY section
      breakingRow.getCell('value').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0000' } };
      breakingRow.getCell('value').font = { bold: true, color: { argb: 'FFFFFF' } };
    }
    // Also highlight NextGen Required count
    if (nextgenRequired > 0) {
      const nextgenRow = summarySheet.getRow(8); // Row for NextGen EHR Required
      nextgenRow.getCell('value').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA500' } };
      nextgenRow.getCell('value').font = { bold: true };
    }

    // ========================================
    // Sheet 2: Change Details
    // ========================================
    const detailsSheet = workbook.addWorksheet('Change Details', {
      properties: { tabColor: { argb: '4472C4' } },
      views: [{ state: 'frozen', xSplit: 0, ySplit: 1 }],
    });

    detailsSheet.columns = [
      { header: 'Category', key: 'change_category', width: 18 },
      { header: 'Priority', key: 'severity', width: 12 },
      { header: 'Days Old', key: 'days_old', width: 10 },
      { header: 'Change Type', key: 'change_type', width: 20 },
      { header: 'Affected Field', key: 'affected_field', width: 18 },
      { header: 'Description', key: 'description', width: 45 },
      { header: 'Old Value', key: 'old_value', width: 20 },
      { header: 'New Value', key: 'new_value', width: 20 },
      { header: 'Technical Impact', key: 'technical_impact', width: 40 },
      { header: 'Implementation Notes', key: 'implementation_notes', width: 40 },
      { header: 'Agency', key: 'agency_name', width: 20 },
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Detected', key: 'created_at', width: 14 },
      { header: 'Change ID', key: 'id', width: 10 },
    ];

    const detailsHeaderRow = detailsSheet.getRow(1);
    detailsHeaderRow.font = { bold: true, color: { argb: 'FFFFFF' } };
    detailsHeaderRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '4472C4' } };
    detailsHeaderRow.alignment = { vertical: 'middle', horizontal: 'center' };

    for (const change of changes) {
      // Format category for display
      const categoryDisplay = change.change_category === 'nextgen_required' ? 'NextGen Required'
        : change.change_category === 'engine_fixable' ? 'Engine Fixable'
        : change.change_category === 'documentation_only' ? 'Documentation'
        : change.change_category || '-';

      const row = detailsSheet.addRow({
        change_category: categoryDisplay,
        severity: change.severity.toUpperCase(),
        days_old: change.days_old,
        change_type: change.change_type,
        affected_field: change.affected_field || '-',
        description: change.description,
        old_value: change.old_value || '-',
        new_value: change.new_value || '-',
        technical_impact: change.technical_impact || '-',
        implementation_notes: change.implementation_notes || '-',
        agency_name: change.agency_name,
        status: change.status,
        created_at: new Date(change.created_at).toLocaleDateString(),
        id: change.id,
      });

      // Color code by category
      if (change.change_category === 'nextgen_required') {
        row.getCell('change_category').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0000' } };
        row.getCell('change_category').font = { bold: true, color: { argb: 'FFFFFF' } };
      } else if (change.change_category === 'engine_fixable') {
        row.getCell('change_category').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA500' } };
        row.getCell('change_category').font = { bold: true };
      } else if (change.change_category === 'documentation_only') {
        row.getCell('change_category').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '4472C4' } };
        row.getCell('change_category').font = { color: { argb: 'FFFFFF' } };
      }

      // Color code by severity
      if (change.severity === 'breaking') {
        row.getCell('severity').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0000' } };
        row.getCell('severity').font = { bold: true, color: { argb: 'FFFFFF' } };
      } else if (change.severity === 'major') {
        row.getCell('severity').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA500' } };
        row.getCell('severity').font = { bold: true };
      }

      // Color code days old
      if (change.days_old > 14) {
        row.getCell('days_old').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6B6B' } };
        row.getCell('days_old').font = { bold: true, color: { argb: 'FFFFFF' } };
      } else if (change.days_old > 7) {
        row.getCell('days_old').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA500' } };
      }
    }

    // ========================================
    // Sheet 3: Field-Level Requirements
    // ========================================
    const fieldsSheet = workbook.addWorksheet('Field Requirements', {
      properties: { tabColor: { argb: '70AD47' } },
    });

    fieldsSheet.columns = [
      { header: 'HL7 Field', key: 'field', width: 20 },
      { header: 'Field Name', key: 'name', width: 30 },
      { header: 'Action Required', key: 'action', width: 20 },
      { header: 'Change Count', key: 'count', width: 15 },
      { header: 'Priority', key: 'priority', width: 12 },
    ];

    const fieldsHeaderRow = fieldsSheet.getRow(1);
    fieldsHeaderRow.font = { bold: true, color: { argb: 'FFFFFF' } };
    fieldsHeaderRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '70AD47' } };

    // Group by affected field
    const fieldGroups = new Map<string, { changes: SpecChange[]; maxSeverity: string }>();
    for (const change of changes) {
      const field = change.affected_field || 'General';
      if (!fieldGroups.has(field)) {
        fieldGroups.set(field, { changes: [], maxSeverity: 'informational' });
      }
      const group = fieldGroups.get(field)!;
      group.changes.push(change);

      // Track max severity
      const severityOrder = ['informational', 'minor', 'major', 'breaking'];
      if (severityOrder.indexOf(change.severity) > severityOrder.indexOf(group.maxSeverity)) {
        group.maxSeverity = change.severity;
      }
    }

    for (const [field, group] of Array.from(fieldGroups.entries())) {
      const row = fieldsSheet.addRow({
        field: field,
        name: getFieldDisplayName(field),
        action: group.changes.some(c => c.change_type === 'field_added') ? 'ADD NEW FIELD' :
                group.changes.some(c => c.change_type === 'code_table_update') ? 'UPDATE VALUES' :
                'REVIEW & UPDATE',
        count: group.changes.length,
        priority: group.maxSeverity.toUpperCase(),
      });

      if (group.maxSeverity === 'breaking') {
        row.getCell('priority').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0000' } };
        row.getCell('priority').font = { bold: true, color: { argb: 'FFFFFF' } };
      }
    }

    // ========================================
    // Sheet 4: Instructions
    // ========================================
    const instructionsSheet = workbook.addWorksheet('Instructions', {
      properties: { tabColor: { argb: '9E9E9E' } },
    });

    instructionsSheet.columns = [
      { header: 'NextGen EHR Update Instructions', key: 'text', width: 100 },
    ];

    const instrHeaderRow = instructionsSheet.getRow(1);
    instrHeaderRow.font = { bold: true, size: 14 };

    const instructions = [
      '',
      'DBHDS V2.1 SPECIFICATION CHANGES - COMPLETE EXPORT',
      '',
      'This document contains ALL specification changes from DBHDS V2.1, organized by category.',
      '',
      'CHANGE CATEGORIES:',
      '- NEXTGEN REQUIRED (Red): Breaking changes that MUST be fixed in NextGen EHR',
      '- ENGINE FIXABLE (Orange): Major changes handled automatically by Pryzma engine',
      '- DOCUMENTATION (Blue): Minor/informational changes for reference only',
      '',
      'SEVERITY LEVELS:',
      '- BREAKING: Must be implemented immediately - records will fail validation',
      '- MAJOR: High priority - significant impact on reporting',
      '- MINOR: Should be addressed within the sprint',
      '',
      'HOW TO USE THIS DOCUMENT:',
      '1. Review the "V2.1 Changes Summary" sheet for an overview',
      '2. Focus on "NextGen Required" items first - these block submissions',
      '3. Review "Engine Fixable" items - Pryzma handles these automatically',
      '4. Note "Documentation" items for awareness',
      '',
      'ACTIONS BY CATEGORY:',
      '',
      'NextGen Required (YOU MUST FIX):',
      '- ZBB Segment: Add 16 new preadmission screening fields',
      '- DG1-6 Diagnosis Type: Add required field (A/F/W/D)',
      '- ZAA-24 Sexual Orientation: Add required field',
      '- PID-8 Gender: Add new codes (03A, 04A)',
      '- ZAA-6 Drug Type: Add new codes (20A, 21A)',
      '',
      'Engine Fixable (PRYZMA HANDLES):',
      '- PV1-2 Patient Class: Changed from FATAL to WARNING',
      '- PID-19 SSN: Changed from REQUIRED to OPTIONAL',
      '- ZAA-6 field length extension',
      '- PV1-36 code 99A deprecation (auto-maps to 97A)',
      '',
      'Documentation Only (FOR REFERENCE):',
      '- A05 Pre-Admit message documentation',
      '- EVN-2 timezone clarification',
      '- IN1-36 Medicaid ID format standardization',
      '- Implementation timeline notes',
      '',
      'AFTER IMPLEMENTATION:',
      '- Mark changes as "implemented" in Pryzma Spec Manager',
      '- Test data flow with a sample patient record',
      '- Notify Pryzma team for validation testing',
      '',
      'QUESTIONS?',
      '- Contact the Pryzma integration team',
      '- Reference the Change ID for specific inquiries',
    ];

    instructions.forEach(text => {
      instructionsSheet.addRow({ text });
    });

    // Generate buffer
    const buffer = await workbook.xlsx.writeBuffer();

    // Return as downloadable file
    const fileName = `DBHDS_V21_All_Changes_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`;

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    });

  } catch (error) {
    console.error('Error generating NextGen export:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate NextGen export' },
      { status: 500 }
    );
  }
}

// GET /api/spec-manager/nextgen-export - Get count of ALL V2.1 changes
export async function GET() {
  try {
    const result = await query(`
      SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE severity = 'breaking') as breaking,
        COUNT(*) FILTER (WHERE severity = 'major') as major,
        COUNT(*) FILTER (WHERE severity = 'minor') as minor,
        COUNT(*) FILTER (WHERE change_category = 'nextgen_required') as nextgen_required,
        COUNT(*) FILTER (WHERE change_category = 'engine_fixable') as engine_fixable,
        COUNT(*) FILTER (WHERE change_category = 'documentation_only') as documentation_only,
        COUNT(*) FILTER (WHERE EXTRACT(DAY FROM (NOW() - created_at)) > 14) as stale
      FROM spec_changes
      WHERE status NOT IN ('implemented', 'dismissed')
    `);

    return NextResponse.json({
      success: true,
      data: result[0] || {
        total: 0,
        breaking: 0,
        major: 0,
        minor: 0,
        nextgen_required: 0,
        engine_fixable: 0,
        documentation_only: 0,
        stale: 0
      },
    });
  } catch (error) {
    console.error('Error fetching V2.1 changes export stats:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch V2.1 changes export stats' },
      { status: 500 }
    );
  }
}

// Helper function to get display name for HL7 fields
function getFieldDisplayName(field: string): string {
  const fieldNames: Record<string, string> = {
    'ZBB.1': 'Screening Status',
    'ZBB.2': 'Screening Date',
    'ZBB.3': 'Screening Location',
    'ZBB.16': 'Screening Disposition',
    'PV1.2': 'Patient Class',
    'DG1.6': 'Diagnosis Type',
    'PID.8': 'Gender',
    'PID.10': 'Race',
    'PID.22': 'Hispanic Origin',
    'ZAA.1': 'Type of Residence',
    'ZAA.6': 'Primary Drug Type',
    'General': 'General/Multiple Fields',
  };
  return fieldNames[field] || field;
}
