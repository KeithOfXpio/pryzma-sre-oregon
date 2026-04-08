/**
 * VIDES Pre-flight Validation API
 *
 * PIPELINE ROLE: ERROR FIX — dry-run validation of VIDES assessments.
 *
 * Validates assessment records against WaMS rules without staging or
 * uploading. Surfaces matching identifier gaps, assessment type vs age
 * mismatches, section completeness issues, and value range errors.
 *
 * Supports:
 *  GET  — Fetch latest preflight batch results or a specific batch by id
 *  POST — Run a new VIDES preflight validation batch
 *  PATCH — Mark individual errors as fixed
 *
 * Tables: vides_adult_assessments, vides_child_assessments, vides_infant_assessments
 * (pending migration — uses sample data until committed to master)
 */
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import type { VidesAssessmentType } from '@/lib/submission/vides-types';

// =============================================================================
// Types
// =============================================================================

interface VidesPreflightError {
  id: number;
  assessment_id: number;
  patient_id: number;
  error_code: string;
  error_field: string;
  error_section: string;
  error_message: string;
  original_value: string | null;
  severity: 'FATAL' | 'WARNING';
  status: string;          // pending, fixed
  fixed_value: string | null;
  fixed_at: string | null;
  fixed_by: string | null;
  // Joined patient fields
  consumer_id: string;
  first_name: string;
  last_name: string;
  assessment_type: VidesAssessmentType;
  record_id: string;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
  days_old: number;
}

interface VidesPreflightBatch {
  id: number;
  preflight_id: string;
  status: string;
  total_assessments: number;
  valid_assessments: number;
  error_assessments: number;
  adult_count: number;
  child_count: number;
  infant_count: number;
  fix_file_path: string | null;
  created_at: string;
  completed_at: string | null;
}

// =============================================================================
// Sample validation (until assessment tables are migrated)
// =============================================================================

function generateSamplePreflightErrors(): VidesPreflightError[] {
  const now = new Date().toISOString();
  return [
    {
      id: 1, assessment_id: 1, patient_id: 1,
      error_code: 'VIDES_RANGE_1A', error_field: '1a', error_section: 'Section 1: Health Status',
      error_message: 'Value 6 out of range 1-5 for question 1a',
      original_value: '6', severity: 'FATAL', status: 'pending',
      fixed_value: null, fixed_at: null, fixed_by: null,
      consumer_id: 'VOL-1280', first_name: 'Amanda', last_name: 'Allen',
      assessment_type: 'adult', record_id: 'VOL-1280-VIDES-001',
      medicaid: '856485643120', ssn: '123456789', wams_person_id: null,
      days_old: 0,
    },
    {
      id: 2, assessment_id: 3, patient_id: 3,
      error_code: 'VIDES_001', error_field: 'Medicaid/SSN/PersonID', error_section: 'Metadata',
      error_message: 'No matching identifier found — need Medicaid, SSN, or WaMS PersonID',
      original_value: null, severity: 'FATAL', status: 'pending',
      fixed_value: null, fixed_at: null, fixed_by: null,
      consumer_id: 'VOL-1282', first_name: 'Sarah', last_name: 'Chen',
      assessment_type: 'child', record_id: 'VOL-1282-VIDES-003',
      medicaid: null, ssn: null, wams_person_id: null,
      days_old: 2,
    },
    {
      id: 3, assessment_id: 3, patient_id: 3,
      error_code: 'VIDES_S0_0E', error_field: '0e', error_section: 'Section 0: Intake Information',
      error_message: 'Intake field 0e is missing',
      original_value: null, severity: 'FATAL', status: 'pending',
      fixed_value: null, fixed_at: null, fixed_by: null,
      consumer_id: 'VOL-1282', first_name: 'Sarah', last_name: 'Chen',
      assessment_type: 'child', record_id: 'VOL-1282-VIDES-003',
      medicaid: null, ssn: null, wams_person_id: null,
      days_old: 2,
    },
    {
      id: 4, assessment_id: 4, patient_id: 4,
      error_code: 'VIDES_002', error_field: 'Medicaid/SSN/PersonID', error_section: 'Metadata',
      error_message: 'Only one matching identifier present — recommend adding additional identifiers',
      original_value: 'SSN only', severity: 'WARNING', status: 'pending',
      fixed_value: null, fixed_at: null, fixed_by: null,
      consumer_id: 'VOL-1283', first_name: 'Marcus', last_name: 'Davis',
      assessment_type: 'adult', record_id: 'VOL-1283-VIDES-004',
      medicaid: null, ssn: '345678901', wams_person_id: null,
      days_old: 1,
    },
    {
      id: 5, assessment_id: 5, patient_id: 5,
      error_code: 'VIDES_RANGE_2A', error_field: '2a', error_section: 'Section 2: Communication',
      error_message: 'Value 0 out of range 1-2 for infant milestone question 2a',
      original_value: '0', severity: 'FATAL', status: 'fixed',
      fixed_value: '1', fixed_at: now, fixed_by: 'dashboard',
      consumer_id: 'VOL-1284', first_name: 'Emma', last_name: 'Foster',
      assessment_type: 'infant', record_id: 'VOL-1284-VIDES-005',
      medicaid: null, ssn: null, wams_person_id: null,
      days_old: 3,
    },
  ];
}

function generateSampleBatch(): VidesPreflightBatch {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  return {
    id: 1,
    preflight_id: `VIDES-PF-${dateStr}-001`,
    status: 'errors_found',
    total_assessments: 5,
    valid_assessments: 2,
    error_assessments: 3,
    adult_count: 2,
    child_count: 1,
    infant_count: 1,
    fix_file_path: null,
    created_at: now.toISOString(),
    completed_at: now.toISOString(),
  };
}

function generateSampleRecentBatches(): VidesPreflightBatch[] {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  return [
    {
      id: 1,
      preflight_id: `VIDES-PF-${dateStr}-001`,
      status: 'errors_found',
      total_assessments: 5,
      valid_assessments: 2,
      error_assessments: 3,
      adult_count: 2, child_count: 1, infant_count: 1,
      fix_file_path: null,
      created_at: new Date(now.getTime() - 3600000).toISOString(), // 1 hour ago
      completed_at: new Date(now.getTime() - 3600000).toISOString(),
    },
    {
      id: 2,
      preflight_id: `VIDES-PF-${dateStr}-002`,
      status: 'all_clean',
      total_assessments: 3,
      valid_assessments: 3,
      error_assessments: 0,
      adult_count: 2, child_count: 1, infant_count: 0,
      fix_file_path: null,
      created_at: new Date(now.getTime() - 7200000).toISOString(), // 2 hours ago
      completed_at: new Date(now.getTime() - 7200000).toISOString(),
    },
  ];
}

// =============================================================================
// GET — Fetch preflight results
// =============================================================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const batchId = searchParams.get('id');

    // When tables exist, query real data. For now, sample data.
    const errors = generateSamplePreflightErrors();
    const batch = batchId ? generateSampleBatch() : null;
    const recentBatches = generateSampleRecentBatches();

    const pendingErrors = errors.filter(e => e.status === 'pending');
    const fixedErrors = errors.filter(e => e.status === 'fixed');
    const fatalPending = pendingErrors.filter(e => e.severity === 'FATAL');

    return NextResponse.json({
      batch,
      errors,
      progress: {
        total: errors.length,
        fixed: fixedErrors.length,
        pending: pendingErrors.length,
        fatalPending: fatalPending.length,
        percentFixed: errors.length > 0
          ? Math.round((fixedErrors.length / errors.length) * 100)
          : 100,
      },
      recentBatches,
      summary: {
        total_batches: recentBatches.length,
        total_assessments: recentBatches.reduce((s, b) => s + b.total_assessments, 0),
        total_valid: recentBatches.reduce((s, b) => s + b.valid_assessments, 0),
        total_errors: recentBatches.reduce((s, b) => s + b.error_assessments, 0),
      },
      pendingErrorCount: pendingErrors.length,
    });
  } catch (error) {
    console.error('VIDES preflight GET error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch VIDES preflight data', details: String(error) },
      { status: 500 }
    );
  }
}

// =============================================================================
// POST — Run new VIDES preflight batch
// =============================================================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { generateFile = false } = body;

    // When tables exist, this will:
    // 1. Query vides_*_assessments tables for pending records
    // 2. Run WaMS validation rules against each
    // 3. Store errors in a vides_preflight_errors table
    // 4. Optionally generate a fix file (CSV with assessment-specific columns)
    // For now, return sample data.

    const batch = generateSampleBatch();
    const errors = generateSamplePreflightErrors();

    return NextResponse.json({
      success: true,
      preflightId: batch.preflight_id,
      batch,
      totalAssessments: batch.total_assessments,
      validAssessments: batch.valid_assessments,
      errorAssessments: batch.error_assessments,
      adultCount: batch.adult_count,
      childCount: batch.child_count,
      infantCount: batch.infant_count,
      errors: errors.filter(e => e.status === 'pending'),
    });
  } catch (error) {
    console.error('VIDES preflight POST error:', error);
    return NextResponse.json(
      { error: 'Failed to run VIDES preflight', details: String(error) },
      { status: 500 }
    );
  }
}

// =============================================================================
// PATCH — Mark errors as fixed
// =============================================================================

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { errorIds, fixedValue, fixedBy } = body;

    // When tables exist, this will UPDATE vides_preflight_errors
    // SET status = 'fixed', fixed_value = $1, fixed_by = $2, fixed_at = NOW()
    // WHERE id = ANY($3)

    return NextResponse.json({
      success: true,
      fixedCount: errorIds?.length || 0,
      message: `Marked ${errorIds?.length || 0} error(s) as fixed`,
    });
  } catch (error) {
    console.error('VIDES preflight PATCH error:', error);
    return NextResponse.json(
      { error: 'Failed to mark errors as fixed', details: String(error) },
      { status: 500 }
    );
  }
}
