// Pryzma SRE - Field Lineage API
//
// Supports two top-level submission types, each with its own query modes:
//
// ─── ADT HL7 ──────────────────────────────────────────────────────────────
// GET /api/field-lineage?ehr_system=NextGen
//   → EHR source lineage for all ADT fields
//
// GET /api/field-lineage?ehr_system=NextGen&segment=ZAA
//   → ADT fields in a specific HL7 segment
//
// GET /api/field-lineage?agency_id=1&format=hl7_v28
//   → ADT agency output (what HL7 position each field occupies)
//
// GET /api/field-lineage?ehr_system=NextGen&agency_id=1
//   → ADT end-to-end (NextGen → Pryzma → DBHDS HL7)
//
// ─── VIDES Assessment ─────────────────────────────────────────────────────
// GET /api/field-lineage?submission_type=vides&vides_type=adult
//   → VIDES Adult end-to-end (NextGen form → vides_adult_assessments → WaMS JSON)
//
// GET /api/field-lineage?submission_type=vides&vides_type=child
//   → VIDES Child end-to-end
//
// All modes support &search=<term> for text filtering.
// ADT modes additionally support &segment=<seg> for HL7 segment filtering.

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const ehrSystem     = searchParams.get('ehr_system');
    const segment       = searchParams.get('segment');
    const search        = searchParams.get('search');
    const agencyIdStr   = searchParams.get('agency_id');
    const targetFormat  = searchParams.get('format');
    const submissionType = searchParams.get('submission_type'); // 'vides' | null (null = ADT)
    const videsType     = searchParams.get('vides_type');       // 'adult' | 'child'

    // ── VIDES end-to-end lineage ────────────────────────────────────────────
    // GET ?submission_type=vides&vides_type=adult|child
    // Returns NextGen form → Pryzma column → WaMS JSON q_* key for every field.
    // target_segment contains the section label (e.g. "S1: Health Supports")
    // and is used as the grouping key in the UI.
    if (submissionType === 'vides') {
      const pryzmaTables: Record<string, string> = {
        adult: 'vides_adult_assessments',
        child: 'vides_child_assessments',
      };

      const pryzmaTable = pryzmaTables[videsType || 'adult'];
      if (!pryzmaTable) {
        return NextResponse.json(
          { error: 'vides_type must be "adult" or "child"' },
          { status: 400 }
        );
      }

      let sql = `
        SELECT
          efm.source_table       AS ehr_source_location,
          efm.source_column      AS ehr_source_field,
          efm.source_field_name  AS ehr_api_field,
          efm.transform_type,
          fc.display_name,
          fc.pryzma_table,
          fc.pryzma_column,
          fc.validation_key,
          fc.code_table_name,
          fc.description,
          afm.target_segment,
          afm.target_field,
          afm.target_position,
          afm.required_by_agency,
          afm.notes              AS mapping_notes
        FROM field_catalog fc
        LEFT JOIN ehr_field_mappings efm
          ON efm.field_catalog_id = fc.id
          AND efm.ehr_system = 'NextGen'
          AND efm.active = TRUE
        LEFT JOIN agency_field_mappings afm
          ON afm.field_catalog_id = fc.id
          AND afm.agency_id = 1
          AND afm.target_format = 'vides_json'
          AND afm.active = TRUE
        WHERE fc.pryzma_table = $1
          AND fc.active = TRUE
      `;
      const params: any[] = [pryzmaTable];

      if (search) {
        sql += ` AND (
          fc.display_name ILIKE $${params.length + 1}
          OR fc.pryzma_column ILIKE $${params.length + 1}
          OR afm.target_field ILIKE $${params.length + 1}
          OR fc.description ILIKE $${params.length + 1}
        )`;
        params.push(`%${search}%`);
      }

      sql += ` ORDER BY afm.target_segment, afm.target_position NULLS LAST, fc.pryzma_column`;

      const rows = await query(sql, params);
      const rowArray = rows as any[];

      return NextResponse.json({
        submission_type: 'vides',
        vides_type: videsType || 'adult',
        pryzma_table: pryzmaTable,
        search: search || null,
        field_count: rowArray.length,
        lineage: rowArray,
      });
    }

    // ── ADT Mode 1: EHR source lineage ─────────────────────────────────────
    // GET ?ehr_system=NextGen[&segment=ZAA][&search=term]
    if (ehrSystem && !agencyIdStr) {
      let sql = `
        SELECT
          fc.pryzma_table,
          fc.pryzma_column,
          fc.display_name,
          fc.data_type,
          fc.hl7_segment,
          fc.code_table_name,
          fc.validation_key,
          efm.source_field_name AS ehr_api_field,
          efm.source_table      AS ehr_source_location,
          efm.source_column     AS ehr_source_field,
          efm.transform_type
        FROM ehr_field_mappings efm
        JOIN field_catalog fc ON efm.field_catalog_id = fc.id
        WHERE efm.ehr_system = $1
          AND efm.active = TRUE
          AND fc.active = TRUE
      `;
      const params: any[] = [ehrSystem];

      if (segment) {
        sql += ` AND fc.hl7_segment = $${params.length + 1}`;
        params.push(segment);
      }
      if (search) {
        sql += ` AND (
          fc.display_name ILIKE $${params.length + 1}
          OR fc.pryzma_column ILIKE $${params.length + 1}
          OR efm.source_column ILIKE $${params.length + 1}
          OR efm.source_table ILIKE $${params.length + 1}
        )`;
        params.push(`%${search}%`);
      }
      sql += ` ORDER BY fc.hl7_segment, fc.pryzma_column`;

      const rows = await query(sql, params);
      return NextResponse.json({
        ehr_system: ehrSystem,
        segment: segment || 'all',
        search: search || null,
        field_count: (rows as any[]).length,
        fields: rows,
      });
    }

    // ── ADT Mode 2: Agency output lineage ──────────────────────────────────
    // GET ?agency_id=1&format=hl7_v28[&segment=ZAA][&search=term]
    if (agencyIdStr && targetFormat && !ehrSystem) {
      const agencyId = parseInt(agencyIdStr, 10);
      if (isNaN(agencyId)) {
        return NextResponse.json({ error: 'agency_id must be a number' }, { status: 400 });
      }

      let sql = `
        SELECT
          afm.target_segment,
          afm.target_field,
          afm.target_position,
          afm.required_by_agency,
          afm.notes,
          fc.pryzma_table,
          fc.pryzma_column,
          fc.display_name,
          fc.data_type,
          fc.code_table_name,
          fc.validation_key
        FROM agency_field_mappings afm
        JOIN field_catalog fc ON afm.field_catalog_id = fc.id
        WHERE afm.agency_id = $1
          AND afm.target_format = $2
          AND afm.active = TRUE
          AND fc.active = TRUE
      `;
      const params: any[] = [agencyId, targetFormat];

      if (segment) {
        sql += ` AND afm.target_segment = $${params.length + 1}`;
        params.push(segment);
      }
      if (search) {
        sql += ` AND (
          fc.display_name ILIKE $${params.length + 1}
          OR fc.pryzma_column ILIKE $${params.length + 1}
          OR afm.target_field ILIKE $${params.length + 1}
        )`;
        params.push(`%${search}%`);
      }
      sql += ` ORDER BY afm.target_segment, afm.target_position`;

      const rows = await query(sql, params);
      return NextResponse.json({
        agency_id: agencyId,
        target_format: targetFormat,
        segment: segment || 'all',
        search: search || null,
        field_count: (rows as any[]).length,
        fields: rows,
      });
    }

    // ── ADT Mode 3: Full end-to-end lineage ────────────────────────────────
    // GET ?ehr_system=NextGen&agency_id=1[&search=term]
    if (agencyIdStr && ehrSystem) {
      const agencyId = parseInt(agencyIdStr, 10);
      if (isNaN(agencyId)) {
        return NextResponse.json({ error: 'agency_id must be a number' }, { status: 400 });
      }

      // Only ADT fields (exclude VIDES assessment tables)
      let sql = `
        SELECT
          efm.source_table      AS ehr_source_location,
          efm.source_column     AS ehr_source_field,
          efm.source_field_name AS ehr_api_field,
          efm.transform_type,
          fc.display_name,
          fc.pryzma_table,
          fc.pryzma_column,
          fc.validation_key,
          fc.code_table_name,
          afm.target_segment,
          afm.target_field,
          afm.target_position,
          afm.required_by_agency
        FROM field_catalog fc
        LEFT JOIN ehr_field_mappings efm
          ON efm.field_catalog_id = fc.id
          AND efm.ehr_system = $1
          AND efm.active = TRUE
        LEFT JOIN agency_field_mappings afm
          ON afm.field_catalog_id = fc.id
          AND afm.agency_id = $2
          AND afm.target_format = 'hl7_v28'
          AND afm.active = TRUE
        WHERE fc.active = TRUE
          AND fc.pryzma_table NOT IN ('vides_adult_assessments', 'vides_child_assessments', 'vides_infant_assessments')
          AND (efm.id IS NOT NULL OR afm.id IS NOT NULL)
      `;
      const params: any[] = [ehrSystem, agencyId];

      if (search) {
        sql += ` AND (
          fc.display_name ILIKE $${params.length + 1}
          OR fc.pryzma_column ILIKE $${params.length + 1}
          OR efm.source_column ILIKE $${params.length + 1}
        )`;
        params.push(`%${search}%`);
      }

      sql += ` ORDER BY COALESCE(afm.target_segment, fc.hl7_segment), COALESCE(afm.target_position, 0)`;

      const rows = await query(sql, params);
      return NextResponse.json({
        ehr_system: ehrSystem,
        agency_id: agencyId,
        search: search || null,
        field_count: (rows as any[]).length,
        lineage: rows,
      });
    }

    return NextResponse.json({
      error: 'Required parameters missing',
      modes: {
        vides_adult:   'GET ?submission_type=vides&vides_type=adult',
        vides_child:   'GET ?submission_type=vides&vides_type=child',
        adt_ehr:       'GET ?ehr_system=NextGen',
        adt_output:    'GET ?agency_id=1&format=hl7_v28',
        adt_end_to_end:'GET ?ehr_system=NextGen&agency_id=1',
      },
    }, { status: 400 });

  } catch (error) {
    console.error('Error fetching field lineage:', error);
    return NextResponse.json(
      { error: 'Failed to fetch field lineage data', details: String(error) },
      { status: 500 }
    );
  }
}
