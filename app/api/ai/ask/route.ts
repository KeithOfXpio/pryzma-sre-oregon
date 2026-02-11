/**
 * POST /api/ai/ask
 * Knowledge assistant - Answer questions about the system, state reporting, and DBHDS requirements
 */

import { NextRequest, NextResponse } from 'next/server';
import { getKnowledgeAssistant, setClientApiKey, clearClientApiKey, isAIEnabled } from '@/lib/ai';
import { aiAuditLogQueries } from '@/lib/db';

// Helper to log AI requests (fire and forget - don't await)
function logAIRequest(params: {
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
  aiAuditLogQueries.insert({
    ...params,
    user_session: null,
    related_patient_id: null,
    related_batch_id: null,
  }).catch(err => {
    console.error('Failed to log AI request:', err);
  });
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';

  try {
    const body = await request.json();

    // Check if AI is enabled
    if (!isAIEnabled()) {
      logAIRequest({
        request_type: 'knowledge_query',
        request_input: body.question || body.message || '',
        response_summary: null,
        action_taken: 'none',
        model_used: null,
        tokens_input: null,
        tokens_output: null,
        response_time_ms: Date.now() - startTime,
        ip_address: ip,
        success: false,
        error_message: 'AI features disabled',
      });
      return NextResponse.json({
        success: false,
        error: 'AI features are disabled. Enable with AI_ENABLED=true and provide ANTHROPIC_API_KEY.',
        aiEnabled: false,
      }, { status: 503 });
    }

    // Support client-specific API key
    if (body.apiKey) {
      setClientApiKey(body.apiKey);
    }

    try {
      const question = body.question || body.message;
      const conversationId = body.conversationId || body.conversation_id;

      if (!question) {
        return NextResponse.json(
          { error: 'question or message is required' },
          { status: 400 }
        );
      }

      const assistant = getKnowledgeAssistant();

      // Use chat for multi-turn conversations, ask for single questions
      if (conversationId) {
        const result = await assistant.chat(conversationId, question);

        // Log successful request - advisory only, no action taken
        logAIRequest({
          request_type: 'knowledge_query',
          request_input: question.substring(0, 500),
          response_summary: result.response.substring(0, 200) + '...',
          action_taken: 'none',  // Advisory only - no data changes
          model_used: 'claude-sonnet-4-20250514',
          tokens_input: result.tokensUsed || null,
          tokens_output: null,
          response_time_ms: Date.now() - startTime,
          ip_address: ip,
          success: true,
          error_message: null,
        });

        return NextResponse.json({
          success: true,
          response: result.response,
          conversationId,
          tokensUsed: result.tokensUsed,
        });
      } else {
        const result = await assistant.ask(question);

        // Log successful request - advisory only, no action taken
        logAIRequest({
          request_type: 'knowledge_query',
          request_input: question.substring(0, 500),
          response_summary: result.answer.substring(0, 200) + '...',
          action_taken: 'none',  // Advisory only - no data changes
          model_used: 'claude-sonnet-4-20250514',
          tokens_input: result.tokensUsed || null,
          tokens_output: null,
          response_time_ms: Date.now() - startTime,
          ip_address: ip,
          success: true,
          error_message: null,
        });

        return NextResponse.json({
          success: true,
          response: result.answer,
          tokensUsed: result.tokensUsed,
          relatedTopics: result.relatedTopics,
        });
      }
    } finally {
      // Clear client-specific API key after request
      if (body.apiKey) {
        clearClientApiKey();
      }
    }
  } catch (err) {
    console.error('Error in ask API:', err);

    // Log failed request
    logAIRequest({
      request_type: 'knowledge_query',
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
      { error: 'Failed to process question', details: String(err) },
      { status: 500 }
    );
  }
}

// GET method for suggested questions and help topics
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action') || 'suggestions';
  const topic = searchParams.get('topic') || undefined;

  try {
    const assistant = getKnowledgeAssistant();

    switch (action) {
      case 'suggestions':
        return NextResponse.json({
          success: true,
          suggestions: assistant.getSuggestedQuestions(topic),
        });

      case 'topics':
        return NextResponse.json({
          success: true,
          topics: assistant.getHelpTopics(),
        });

      case 'status':
        return NextResponse.json({
          success: true,
          aiEnabled: isAIEnabled(),
          message: isAIEnabled()
            ? 'Knowledge assistant is ready to answer questions.'
            : 'AI features are disabled.',
        });

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (err) {
    console.error('Error in ask GET API:', err);
    return NextResponse.json(
      { error: 'Failed to get suggestions' },
      { status: 500 }
    );
  }
}
