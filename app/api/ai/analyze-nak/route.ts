/**
 * POST /api/ai/analyze-nak
 * AI-powered analysis of state NAK (rejection) responses from DBHDS
 * Uses NAK-specific prompts to help clinicians understand and fix state rejections
 */

import { NextRequest, NextResponse } from 'next/server';
import { getClaudeClient } from '@/lib/ai';
import {
  NAK_ERROR_ANALYSIS_SYSTEM_PROMPT,
  NAK_ERROR_ANALYSIS_USER_PROMPT,
  fillPromptTemplate,
} from '@/lib/ai/prompts';
import {
  parseNakResponse,
  enrichErrorsWithHints,
  ACK_CODES,
  ParsedNakResponse,
  DBHDS_ERROR_CODES,
} from '@/lib/nak-parser';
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

/**
 * Format ERR segments for the AI prompt
 */
function formatErrSegmentsForPrompt(parsed: ParsedNakResponse): string {
  if (parsed.errors.length === 0) {
    return 'No errors - message was accepted';
  }

  const enrichedErrors = enrichErrorsWithHints(parsed.errors);

  return enrichedErrors
    .map((err, idx) => {
      const errorInfo = DBHDS_ERROR_CODES[err.error_code];
      return `
Error ${idx + 1}:
  - Error Code: ${err.error_code}
  - DBHDS Description: ${errorInfo?.description || 'Unknown error code'}
  - Severity: ${err.severity}
  - Segment: ${err.segment}
  - Field: ${err.field}
  - Detailed Message: ${err.detailed_message}
  - Fix Hint: ${err.fix_hint}
  - Raw Location: ${err.raw_location}
      `.trim();
    })
    .join('\n\n');
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';

  try {
    const body = await request.json();

    // Support both raw HL7 and pre-parsed NAK
    let parsed: ParsedNakResponse;
    let patientName = '';
    let consumerId = '';
    let visitNumber = '';

    if (body.raw_hl7) {
      // Parse the raw HL7 NAK response
      parsed = parseNakResponse(body.raw_hl7);
      patientName = body.patientName || body.patient_name || 'Unknown';
      consumerId = body.consumerId || body.consumer_id || 'Unknown';
      visitNumber = body.visitNumber || body.visit_number || 'Unknown';
    } else if (body.parsed) {
      // Use pre-parsed NAK data
      parsed = body.parsed as ParsedNakResponse;
      patientName = body.patientName || body.patient_name || 'Unknown';
      consumerId = body.consumerId || body.consumer_id || 'Unknown';
      visitNumber = body.visitNumber || body.visit_number || 'Unknown';
    } else {
      return NextResponse.json(
        { error: 'Must provide either raw_hl7 or parsed NAK data' },
        { status: 400 }
      );
    }

    // Get ACK code description
    const ackCodeDescription = ACK_CODES[parsed.ack_code] || 'Unknown ACK code';

    // Format ERR segments for the prompt
    const errSegments = formatErrSegmentsForPrompt(parsed);

    // Fill in the user prompt template
    const userPrompt = fillPromptTemplate(NAK_ERROR_ANALYSIS_USER_PROMPT, {
      messageControlId: parsed.message_control_id,
      ackCode: parsed.ack_code,
      ackCodeDescription,
      ackMessage: parsed.ack_message || 'No message',
      messageType: parsed.message_type || 'Unknown',
      timestamp: parsed.timestamp || 'Unknown',
      errorCount: parsed.errors.length.toString(),
      patientName,
      consumerId,
      visitNumber,
      errSegments,
    });

    // Call Claude AI for analysis
    const client = getClaudeClient();
    const response = await client.sendMessage({
      system: NAK_ERROR_ANALYSIS_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: userPrompt,
        },
      ],
      max_tokens: 4096,
    });

    // Parse the AI response (expecting JSON)
    let analysis;
    try {
      // Try to extract JSON from markdown code blocks if present
      const content = response.content[0].text;
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
      const jsonText = jsonMatch ? jsonMatch[1] : content;
      analysis = JSON.parse(jsonText);
    } catch (parseError) {
      console.error('Failed to parse AI response as JSON:', parseError);
      analysis = {
        summary: response.content[0].text,
        error: 'Failed to parse structured response',
      };
    }

    // Log successful request
    await logAIRequest({
      request_type: 'nak_analysis',
      request_input: `NAK ${parsed.ack_code} - Control ID: ${parsed.message_control_id} - ${parsed.errors.length} errors`,
      response_summary: analysis.summary?.substring(0, 200) || 'NAK analysis completed',
      action_taken: 'none', // Advisory only - no data changes
      model_used: 'claude-sonnet-4-20250514',
      tokens_input: response.usage?.input_tokens || null,
      tokens_output: response.usage?.output_tokens || null,
      response_time_ms: Date.now() - startTime,
      ip_address: ip,
      success: true,
      error_message: null,
    });

    return NextResponse.json({
      success: true,
      analysis,
      nakResponse: {
        messageControlId: parsed.message_control_id,
        ackCode: parsed.ack_code,
        ackCodeDescription,
        errorCount: parsed.errors.length,
      },
      tokensUsed: {
        input: response.usage?.input_tokens || 0,
        output: response.usage?.output_tokens || 0,
      },
    });
  } catch (err) {
    console.error('Error in analyze-nak API:', err);

    // Log failed request
    await logAIRequest({
      request_type: 'nak_analysis',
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
      { error: 'Failed to analyze NAK response', details: String(err) },
      { status: 500 }
    );
  }
}

/**
 * GET /api/ai/analyze-nak?messageControlId=12345
 * Retrieve and analyze a NAK response by message control ID
 */
export async function GET(request: NextRequest) {
  const startTime = Date.now();
  const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
  const searchParams = request.nextUrl.searchParams;
  const messageControlId = searchParams.get('messageControlId');

  if (!messageControlId) {
    return NextResponse.json(
      { error: 'messageControlId parameter is required' },
      { status: 400 }
    );
  }

  try {
    // Import query functions
    const { queryOne } = await import('@/lib/db');

    // Look up the NAK response from the database
    const nakResponse = await queryOne<{
      raw_ack: string;
      message_id: number;
      ack_code: string;
    }>(
      `SELECT ar.raw_ack, ar.message_id, ar.ack_code,
              p.first_name, p.last_name, p.consumer_id,
              pv.visit_number
       FROM hl7_ack_responses ar
       LEFT JOIN hl7_messages m ON ar.message_id = m.id
       LEFT JOIN patients p ON m.patient_id = p.id
       LEFT JOIN patient_visits pv ON m.visit_id = pv.id
       WHERE m.message_control_id = $1
       ORDER BY ar.received_at DESC
       LIMIT 1`,
      [messageControlId]
    );

    if (!nakResponse) {
      return NextResponse.json(
        { error: 'NAK response not found for this message control ID' },
        { status: 404 }
      );
    }

    // Parse and analyze
    const parsed = parseNakResponse(nakResponse.raw_ack);
    const patientName = `${nakResponse.first_name || ''} ${nakResponse.last_name || ''}`.trim() || 'Unknown';

    // Delegate to POST handler
    return POST(
      new NextRequest(request.url, {
        method: 'POST',
        headers: request.headers,
        body: JSON.stringify({
          raw_hl7: nakResponse.raw_ack,
          patientName,
          consumerId: nakResponse.consumer_id || 'Unknown',
          visitNumber: nakResponse.visit_number || 'Unknown',
        }),
      })
    );
  } catch (err) {
    console.error('Error retrieving NAK for analysis:', err);

    // Log failed request
    await logAIRequest({
      request_type: 'nak_analysis',
      request_input: `messageControlId: ${messageControlId}`,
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
      { error: 'Failed to retrieve NAK response', details: String(err) },
      { status: 500 }
    );
  }
}
