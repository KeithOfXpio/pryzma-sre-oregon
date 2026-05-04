// GET  /api/validation - List all validation rules
// POST /api/validation - Inline validation of a single record

import { NextRequest, NextResponse } from 'next/server';
import { validationRuleQueries } from '@/lib/db';
import { validateRecord, validateTransactionSegments } from '@/lib/validation-engine';
import { SegmentType, TreatmentType } from '@/lib/types';

export async function GET() {
  try {
    const rules = await validationRuleQueries.getAll();
    return NextResponse.json({
      total: rules.length,
      rules,
    });
  } catch (error) {
    console.error('Validation rules error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { segment, record, treatment_type } = body;

    if (!segment || !record) {
      return NextResponse.json(
        { error: 'segment and record are required' },
        { status: 400 }
      );
    }

    // Transaction-level validation if treatment_type provided
    let txErrors: unknown[] = [];
    if (treatment_type) {
      const providedSegments = body.provided_segments as SegmentType[] || [segment];
      txErrors = validateTransactionSegments(
        treatment_type as TreatmentType,
        providedSegments
      );
    }

    // Field-level validation
    const fieldErrors = await validateRecord(
      segment as SegmentType,
      record,
      treatment_type as TreatmentType | undefined
    );

    const allErrors = [...txErrors, ...fieldErrors];

    return NextResponse.json({
      valid: allErrors.filter((e: any) => e.severity === 'error').length === 0,
      errors: allErrors.filter((e: any) => e.severity === 'error'),
      warnings: allErrors.filter((e: any) => e.severity === 'warning'),
      total_issues: allErrors.length,
    });
  } catch (error) {
    console.error('Inline validation error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
