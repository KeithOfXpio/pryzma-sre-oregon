/**
 * POST /api/ai/ask
 * Knowledge assistant - Answer questions about the system, state reporting, and DBHDS requirements
 */

import { NextRequest, NextResponse } from 'next/server';
import { getKnowledgeAssistant, setClientApiKey, clearClientApiKey, isAIEnabled } from '@/lib/ai';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Check if AI is enabled
    if (!isAIEnabled()) {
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
        return NextResponse.json({
          success: true,
          response: result.response,
          conversationId,
          tokensUsed: result.tokensUsed,
        });
      } else {
        const result = await assistant.ask(question);
        return NextResponse.json({
          success: true,
          response: result.answer,
          topic: result.topic,
          confidence: result.confidence,
          tokensUsed: result.tokensUsed,
          relatedQuestions: result.relatedQuestions,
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
