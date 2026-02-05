// NextGen EHR Impact Export API
// Generates XLSX file with changes that require NextGen EHR modifications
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
      WHERE sc.change_category = 'nextgen_required'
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
        { success: false, error: 'No NextGen-required changes found to export' },
        { status: 404 }
      );
    }

    // Create workbook
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Pryzma SRE';
    workbook.created = new Date();

    // ========================================
    // Sheet 1: EHR Impact Summary
    // ========================================
    const summarySheet = workbook.addWorksheet('EHR Impact Summary', {
      properties: { tabColor: { argb: 'FF6B6B' } },
    });

    summarySheet.columns = [
      { header: 'Metric', key: 'metric', width: 35 },
      { header: 'Value', key: 'value', width: 25 },
    ];

    const headerRow = summarySheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'C00000' } };

    const breakingCount = changes.filter(c => c.severity === 'breaking').length;
    const majorCount = changes.filter(c => c.severity === 'major').length;
    const staleCount = changes.filter(c => c.days_old > 14).length;
    const uniqueFields = new Set(changes.filter(c => c.affected_field).map(c => c.affected_field));

    summarySheet.addRows([
      { metric: 'Export Generated', value: new Date().toLocaleString() },
      { metric: 'Recipient', value: 'NextGen EHR Team' },
      { metric: '', value: '' },
      { metric: 'Total Changes Requiring EHR Updates', value: changes.length },
      { metric: 'BREAKING Changes (Immediate Action)', value: breakingCount },
      { metric: 'MAJOR Changes (High Priority)', value: majorCount },
      { metric: 'Stale Changes (> 14 days old)', value: staleCount },
      { metric: 'Unique Fields Affected', value: uniqueFields.size },
      { metric: '', value: '' },
      { metric: '--- ACTION REQUIRED ---', value: '' },
      { metric: 'Review each change in the "Change Details" sheet', value: '' },
      { metric: 'Update EHR forms and fields as specified', value: '' },
      { metric: 'Notify Pryzma when changes are implemented', value: '' },
    ]);

    // Highlight breaking count if > 0
    if (breakingCount > 0) {
      const breakingRow = summarySheet.getRow(5);
      breakingRow.getCell('value').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0000' } };
      breakingRow.getCell('value').font = { bold: true, color: { argb: 'FFFFFF' } };
    }

    // ========================================
    // Sheet 2: Change Details
    // ========================================
    const detailsSheet = workbook.addWorksheet('Change Details', {
      properties: { tabColor: { argb: '4472C4' } },
      views: [{ state: 'frozen', xSplit: 0, ySplit: 1 }],
    });

    detailsSheet.columns = [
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
      const row = detailsSheet.addRow({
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
      'This document contains state reporting specification changes that require NextGen EHR updates.',
      '',
      'PRIORITY LEVELS:',
      '- BREAKING: Must be implemented immediately - records will fail validation',
      '- MAJOR: High priority - significant impact on reporting',
      '- MINOR: Should be addressed within the sprint',
      '- INFORMATIONAL: For awareness only',
      '',
      'HOW TO USE THIS DOCUMENT:',
      '1. Review the "EHR Impact Summary" sheet for an overview',
      '2. Go to "Change Details" for specific changes requiring EHR modifications',
      '3. Check "Field Requirements" for a field-level view of what needs updating',
      '4. Update NextGen forms, dropdowns, and validation rules as specified',
      '',
      'COMMON ACTIONS:',
      '- ADD NEW FIELD: Create a new field in the EHR form',
      '- UPDATE VALUES: Modify dropdown/lookup values to match new spec',
      '- CHANGE VALIDATION: Update field validation rules',
      '- REMOVE FIELD: Deprecate or hide a field that is no longer required',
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
    const fileName = `NextGen_EHR_Impact_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`;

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

// GET /api/spec-manager/nextgen-export - Get count of NextGen changes
export async function GET() {
  try {
    const result = await query(`
      SELECT
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE severity = 'breaking') as breaking,
        COUNT(*) FILTER (WHERE severity = 'major') as major,
        COUNT(*) FILTER (WHERE EXTRACT(DAY FROM (NOW() - created_at)) > 14) as stale
      FROM spec_changes
      WHERE change_category = 'nextgen_required'
        AND status NOT IN ('implemented', 'dismissed')
    `);

    return NextResponse.json({
      success: true,
      data: result[0] || { total: 0, breaking: 0, major: 0, stale: 0 },
    });
  } catch (error) {
    console.error('Error fetching NextGen export stats:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch NextGen export stats' },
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
