// Pryzma SRE - Field Lineage API
// Answers "where in NextGen does this data come from?" for Fairfax staff
//
// GET /api/field-lineage?ehr_system=NextGen
//   → all field mappings for that EHR system (where each DBHDS field comes from in NextGen)
//
// GET /api/field-lineage?ehr_system=NextGen&segment=ZAA
//   → only fields in a specific HL7 segment
//
// GET /api/field-lineage?ehr_system=NextGen&search=drug
//   → search by field name/description
//
// GET /api/field-lineage?agency_id=1&format=hl7_v28
//   → agency output field mappings (what goes to DBHDS and in what position)

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const ehrSystem = searchParams.get('ehr_system');
    const segment = searchParams.get('segment');
    const search = searchParams.get('search');
    const agencyIdStr = searchParams.get('agency_id');
    const targetFormat = searchParams.get('format');

    // Mode 1: EHR field lineage ("where in NextGen does this field come from?")
    if (ehrSystem) {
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
          efm.source_table AS ehr_source_location,
          efm.source_column AS ehr_source_field,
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

    // Mode 2: Agency output lineage ("what position does this field go in the HL7/CSV?")
    if (agencyIdStr && targetFormat) {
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

    // Mode 3: Full end-to-end lineage (EHR → Pryzma → Agency)
    // Joins all three tables to show the complete data journey
    if (agencyIdStr && ehrSystem) {
      const agencyId = parseInt(agencyIdStr, 10);
      if (isNaN(agencyId)) {
        return NextResponse.json({ error: 'agency_id must be a number' }, { status: 400 });
      }

      let sql = `
        SELECT
          efm.source_table AS ehr_source_location,
          efm.source_column AS ehr_source_field,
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
          AND afm.active = TRUE
        WHERE fc.active = TRUE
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
      error: 'Required parameters: ehr_system (for EHR lineage), or agency_id + format (for agency output), or ehr_system + agency_id (for end-to-end)',
      examples: [
        'GET /api/field-lineage?ehr_system=NextGen',
        'GET /api/field-lineage?ehr_system=NextGen&segment=ZAA',
        'GET /api/field-lineage?ehr_system=NextGen&search=drug',
        'GET /api/field-lineage?agency_id=1&format=hl7_v28',
        'GET /api/field-lineage?ehr_system=NextGen&agency_id=1',
        'GET /api/field-lineage?ehr_system=NextGen&agency_id=1&search=pregnant',
      ],
    }, { status: 400 });

  } catch (error) {
    console.error('Error fetching field lineage:', error);
    return NextResponse.json(
      { error: 'Failed to fetch field lineage data' },
      { status: 500 }
    );
  }
}
