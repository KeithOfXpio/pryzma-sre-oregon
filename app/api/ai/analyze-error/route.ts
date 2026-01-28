/**
 * POST /api/ai/analyze-error
 * Analyze a validation error and get AI-generated fix instructions
 */

import { NextRequest, NextResponse } from 'next/server';
import { getErrorAnalyzer, ValidationError, isAIEnabled } from '@/lib/ai';
import { aiAuditLogQueries } from '@/lib/db';

// Helper to log AI requests for compliance audit
async function logAIRequest(params: {
  request_type: string;
  request_input: string;
  response_summary: string | null;
  action_taken: string;
  model_used: string | null;
  tokens_input: number | null;
  tokens_output: number | null;
  response_time_ms: number | null;
  ip_address: string | null;
  success: boolean;
  error_message: string | null;
}) {
  try {
    await aiAuditLogQueries.insert({
      ...params,
      user_session: null,
      related_patient_id: null,
      related_batch_id: null,
    });
  } catch (err) {
    console.error('Failed to log AI request:', err);
  }
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';

  try {
    const body = await request.json();

    // Support either errorId (fetch from DB) or direct error object
    let error: ValidationError;
    let inputSummary = '';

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
      inputSummary = `Error: ${error.ruleId} - ${error.field}: ${error.errorMessage}`;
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
      inputSummary = `Error: ${error.ruleId} - ${error.field}: ${error.errorMessage}`;
    } else if (body.errorCode || body.description) {
      // Support AI monitor format (errorCode, description, affectedPatients)
      error = {
        ruleId: body.errorCode || 'UNKNOWN',
        segment: 'PID',
        field: body.errorCode?.split('-')[0] || 'unknown',
        currentValue: '',
        errorMessage: body.description || 'Validation error',
        severity: 'FATAL',
        patientName: body.affectedPatients?.[0] || undefined,
      };
      inputSummary = `Error: ${error.ruleId} - ${body.description} (${body.affectedPatients?.length || 0} patients)`;
    } else {
      return NextResponse.json(
        { error: 'Must provide either an error object or error details' },
        { status: 400 }
      );
    }

    const analyzer = getErrorAnalyzer();
    const analysis = await analyzer.analyzeError(error);

    // Log successful request - advisory only, no data changes
    await logAIRequest({
      request_type: 'error_analysis',
      request_input: inputSummary.substring(0, 500),
      response_summary: `${analysis.rootCause} - Fix in ${analysis.nextgenInstructions?.screen || 'NextGen'}`.substring(0, 200),
      action_taken: 'none',  // Advisory only - no data changes
      model_used: 'claude-sonnet-4-20250514',
      tokens_input: analysis.tokensUsed || null,
      tokens_output: null,
      response_time_ms: Date.now() - startTime,
      ip_address: ip,
      success: true,
      error_message: null,
    });

    return NextResponse.json({
      success: true,
      analysis,
      cached: analysis.cached,
      tokensUsed: analysis.tokensUsed || 0,
    });
  } catch (err) {
    console.error('Error in analyze-error API:', err);

    // Log failed request
    await logAIRequest({
      request_type: 'error_analysis',
      request_input: 'error',
      response_summary: null,
      action_taken: 'none',
      model_used: null,
      tokens_input: null,
      tokens_output: null,
      response_time_ms: Date.now() - startTime,
      ip_address: ip,
      success: false,
      error_message: String(err),
    });

    return NextResponse.json(
      { error: 'Failed to analyze error', details: String(err) },
      { status: 500 }
    );
  }
}

// GET method for quick fix suggestions
export async function GET(request: NextRequest) {
  const startTime = Date.now();
  const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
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

    // Log successful request
    await logAIRequest({
      request_type: 'quick_fix',
      request_input: `Quick fix for ${errorCode}${fieldValue ? ` (value: ${fieldValue})` : ''}`,
      response_summary: quickFix?.substring(0, 200) + '...' || 'Quick fix generated',
      action_taken: 'none',
      model_used: 'claude-sonnet-4-20250514',
      tokens_input: null,
      tokens_output: null,
      response_time_ms: Date.now() - startTime,
      ip_address: ip,
      success: true,
      error_message: null,
    });

    return NextResponse.json({
      success: true,
      errorCode,
      quickFix,
    });
  } catch (err) {
    console.error('Error getting quick fix:', err);

    // Log failed request
    await logAIRequest({
      request_type: 'quick_fix',
      request_input: `Quick fix for ${errorCode}`,
      response_summary: null,
      action_taken: 'none',
      model_used: null,
      tokens_input: null,
      tokens_output: null,
      response_time_ms: Date.now() - startTime,
      ip_address: ip,
      success: false,
      error_message: String(err),
    });

    return NextResponse.json(
      { error: 'Failed to get quick fix' },
      { status: 500 }
    );
  }
}
