/**
 * POST /api/ai/analyze-error
 * Analyze a validation error and get AI-generated fix instructions
 */

import { NextRequest, NextResponse } from 'next/server';
import { getErrorAnalyzer, ValidationError } from '@/lib/ai';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Support either errorId (fetch from DB) or direct error object
    let error: ValidationError;

    if (body.error) {
      // Direct error object provided
      error = {
        id: body.error.id,
        ruleId: body.error.ruleId || body.error.rule_id || 'UNKNOWN',
        segment: body.error.segment || 'PID',
        field: body.error.field || 'unknown',
        currentValue: body.error.currentValue || body.error.value || '',
        errorMessage: body.error.errorMessage || body.error.message || 'Validation error',
        severity: body.error.severity || 'FATAL',
        patientName: body.error.patientName || body.error.patient_name,
        consumerId: body.error.consumerId || body.error.consumer_id,
        messageType: body.error.messageType || body.error.message_type,
      };
    } else if (body.ruleId || body.rule_id) {
      // Error details provided directly in body
      error = {
        ruleId: body.ruleId || body.rule_id,
        segment: body.segment || 'PID',
        field: body.field || 'unknown',
        currentValue: body.currentValue || body.value || '',
        errorMessage: body.errorMessage || body.message || 'Validation error',
        severity: body.severity || 'FATAL',
        patientName: body.patientName,
        consumerId: body.consumerId,
        messageType: body.messageType,
      };
    } else {
      return NextResponse.json(
        { error: 'Must provide either an error object or error details' },
        { status: 400 }
      );
    }

    const analyzer = getErrorAnalyzer();
    const analysis = await analyzer.analyzeError(error);

    return NextResponse.json({
      success: true,
      analysis,
      cached: analysis.cached,
      tokensUsed: analysis.tokensUsed || 0,
    });
  } catch (err) {
    console.error('Error in analyze-error API:', err);
    return NextResponse.json(
      { error: 'Failed to analyze error', details: String(err) },
      { status: 500 }
    );
  }
}

// GET method for quick fix suggestions
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const errorCode = searchParams.get('errorCode') || searchParams.get('ruleId');
  const fieldValue = searchParams.get('value') || '';

  if (!errorCode) {
    return NextResponse.json(
      { error: 'errorCode or ruleId parameter is required' },
      { status: 400 }
    );
  }

  try {
    const analyzer = getErrorAnalyzer();
    const quickFix = await analyzer.getQuickFix(errorCode, fieldValue);

    return NextResponse.json({
      success: true,
      errorCode,
      quickFix,
    });
  } catch (err) {
    console.error('Error getting quick fix:', err);
    return NextResponse.json(
      { error: 'Failed to get quick fix' },
      { status: 500 }
    );
  }
}
