/**
 * Knowledge Assistant Service
 * Answers questions about the Pryzma SRE system, DBHDS requirements, and state reporting
 */

import { getClaudeClient, ClaudeMessage } from './claude-client';
import { KNOWLEDGE_ASSISTANT_SYSTEM_PROMPT } from './prompts';

// =============================================================================
// Types
// =============================================================================

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface AskResponse {
  answer: string;
  tokensUsed: number;
  relatedTopics?: string[];
}

export interface ConversationContext {
  messages: ChatMessage[];
  startedAt: Date;
}

// =============================================================================
// Topic Classification
// =============================================================================

const TOPIC_KEYWORDS: Record<string, string[]> = {
  'HL7 Messaging': ['hl7', 'message', 'segment', 'msh', 'pid', 'pv1', 'zaa', 'dg1', 'in1', 'adt', 'a01', 'a03', 'a05', 'a08'],
  'Validation Rules': ['validation', 'rule', 'error', 'fatal', 'warning', 'required', 'invalid'],
  'Code Tables': ['code', 'gender', 'race', 'drug', 'discharge', 'insurance', 'dbhds'],
  'System Architecture': ['architecture', 'database', 'api', 'endpoint', 'batch', 'pipeline'],
  'NextGen Integration': ['nextgen', 'ehr', 'fix', 'correct', 'update', 'screen', 'field'],
  'Submission Process': ['submit', 'batch', 'schedule', 'mirth', 'transmission', 'ack', 'nak'],
  'Rejection Handling': ['rejection', 'queue', 'remediation', 'retry', 'failed'],
};

function classifyTopics(question: string): string[] {
  const lowerQuestion = question.toLowerCase();
  const topics: string[] = [];

  for (const [topic, keywords] of Object.entries(TOPIC_KEYWORDS)) {
    if (keywords.some((kw) => lowerQuestion.includes(kw))) {
      topics.push(topic);
    }
  }

  return topics.length > 0 ? topics : ['General'];
}

// =============================================================================
// Common Questions - Quick Responses
// =============================================================================

const QUICK_ANSWERS: Record<string, string> = {
  'what is pryzma': `Pryzma State Reporting Engine (SRE) is a web application for Virginia Community Services Boards (CSBs) to submit behavioral health data to DBHDS. It validates patient data against 70+ business rules, generates HL7 v2.8 ADT messages, and manages the submission workflow.`,

  'what is dbhds': `DBHDS stands for the Virginia Department of Behavioral Health and Developmental Services. It is the state agency that receives behavioral health reporting data from CSBs through HL7 ADT messages.`,

  'what message types': `Pryzma supports four HL7 ADT message types:
• A01 (Admission) - New patient admission to service
• A03 (Discharge) - Patient discharge from service
• A05 (Pre-Admit) - Pending admission registration
• A08 (Update) - Patient information update`,

  'batch schedule': `Default batch submission schedule:
• 7:00 AM
• 10:00 AM
• 1:00 PM
• 4:00 PM
• 7:00 PM

Batches process all pending records and submit them to DBHDS via Mirth Connect.`,

  'zaa segment': `The ZAA segment is a custom behavioral health segment with 52 fields including:
• ZAA.1-5: Social/Environmental (residence, school, education, employment, prior episodes)
• ZAA.6-17: Substance use (primary, secondary, tertiary drug info)
• ZAA.18-28: Clinical indicators (arrests, SMI/SED, pregnancy, gender identity)
• ZAA.29-52: Assessments (Columbia, BMI, PHQ-9, DLA-20, etc.)`,

  'valid gender codes': `Valid DBHDS gender codes:
• 01A = Male
• 02A = Female
• 97A = Other
• 98A = Unknown

Do NOT use M, F, Male, Female - these will cause validation errors.`,
};

function getQuickAnswer(question: string): string | null {
  const lowerQuestion = question.toLowerCase();

  for (const [key, answer] of Object.entries(QUICK_ANSWERS)) {
    if (lowerQuestion.includes(key)) {
      return answer;
    }
  }

  return null;
}

// =============================================================================
// Knowledge Assistant Service
// =============================================================================

export class KnowledgeAssistantService {
  private claude: ReturnType<typeof getClaudeClient> | null = null;
  private conversations = new Map<string, ConversationContext>();

  /**
   * Get Claude client lazily (avoids error at service creation time)
   */
  private getClient() {
    if (!this.claude) {
      this.claude = getClaudeClient();
    }
    return this.claude;
  }

  /**
   * Answer a single question about the system
   */
  async ask(question: string): Promise<AskResponse> {
    // Check for quick answer first
    const quickAnswer = getQuickAnswer(question);
    if (quickAnswer) {
      return {
        answer: quickAnswer,
        tokensUsed: 0,
        relatedTopics: classifyTopics(question),
      };
    }

    // Use AI for complex questions
    try {
      const client = this.getClient();
      const response = await client.complete(question, KNOWLEDGE_ASSISTANT_SYSTEM_PROMPT);

      return {
        answer: response.content,
        tokensUsed: response.inputTokens + response.outputTokens,
        relatedTopics: classifyTopics(question),
      };
    } catch (err) {
      console.error('Error getting AI response:', err);
      const errorMessage = err instanceof Error ? err.message : String(err);

      // Provide helpful error messages
      if (errorMessage.includes('API key')) {
        return {
          answer: 'Delphi AI requires an Anthropic API key. Please configure ANTHROPIC_API_KEY in environment variables or use the Settings panel on the AI Monitor dashboard to enter your API key.',
          tokensUsed: 0,
          relatedTopics: [],
        };
      }
      if (errorMessage.includes('disabled')) {
        return {
          answer: 'Delphi AI features are currently disabled. Enable them using the toggle on the AI Monitor dashboard or set AI_ENABLED=true in environment variables.',
          tokensUsed: 0,
          relatedTopics: [],
        };
      }

      return {
        answer: `I encountered an error processing your question: ${errorMessage}. Please try again or contact support if the issue persists.`,
        tokensUsed: 0,
        relatedTopics: [],
      };
    }
  }

  /**
   * Continue a conversation with context
   */
  async chat(
    conversationId: string,
    message: string
  ): Promise<{ response: string; tokensUsed: number }> {
    // Get or create conversation
    let context = this.conversations.get(conversationId);
    if (!context) {
      context = { messages: [], startedAt: new Date() };
      this.conversations.set(conversationId, context);
    }

    // Add user message
    context.messages.push({
      role: 'user',
      content: message,
      timestamp: new Date(),
    });

    // Prepare messages for API
    const claudeMessages: ClaudeMessage[] = context.messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      const client = this.getClient();
      const response = await client.chat(claudeMessages, KNOWLEDGE_ASSISTANT_SYSTEM_PROMPT);

      // Add assistant response to context
      context.messages.push({
        role: 'assistant',
        content: response.content,
        timestamp: new Date(),
      });

      return {
        response: response.content,
        tokensUsed: response.inputTokens + response.outputTokens,
      };
    } catch (err) {
      console.error('Error in chat:', err);
      const errorMessage = err instanceof Error ? err.message : String(err);

      // Provide helpful error messages
      if (errorMessage.includes('API key')) {
        return {
          response: 'Delphi AI requires an Anthropic API key. Please configure ANTHROPIC_API_KEY in environment variables or use the Settings panel to enter your API key.',
          tokensUsed: 0,
        };
      }
      if (errorMessage.includes('disabled')) {
        return {
          response: 'Delphi AI features are currently disabled. Enable them using the toggle on the AI Monitor dashboard.',
          tokensUsed: 0,
        };
      }

      return {
        response: `I encountered an error: ${errorMessage}. Please try again.`,
        tokensUsed: 0,
      };
    }
  }

  /**
   * Get conversation history
   */
  getConversation(conversationId: string): ChatMessage[] | null {
    return this.conversations.get(conversationId)?.messages || null;
  }

  /**
   * Clear a conversation
   */
  clearConversation(conversationId: string): void {
    this.conversations.delete(conversationId);
  }

  /**
   * Get suggested questions for a topic
   */
  getSuggestedQuestions(topic?: string): string[] {
    const general = [
      'What is Pryzma SRE and how does it work?',
      'What message types does the system support?',
      'How do I fix a validation error?',
      'What are the batch submission times?',
      'How do I interpret ACK/NAK responses?',
    ];

    const topicQuestions: Record<string, string[]> = {
      'HL7 Messaging': [
        'What segments are in an HL7 ADT message?',
        'What is the ZAA segment used for?',
        'How many fields are in the PID segment?',
        'What is the MSH segment?',
      ],
      'Validation Rules': [
        'What are FATAL vs WARNING errors?',
        'What fields are required for A01 messages?',
        'What fields are required for A03 (discharge)?',
        'How do I see all validation rules?',
      ],
      'Code Tables': [
        'What are the valid gender codes?',
        'What are the valid drug type codes?',
        'What are the discharge status codes?',
        'What race codes does DBHDS accept?',
      ],
      'NextGen Integration': [
        'Where do I fix gender code errors in NextGen?',
        'How do I update patient demographics?',
        'Where are substance use fields in NextGen?',
        'How do I add a diagnosis in NextGen?',
      ],
    };

    if (topic && topicQuestions[topic]) {
      return topicQuestions[topic];
    }

    return general;
  }

  /**
   * Get help topics
   */
  getHelpTopics(): { topic: string; description: string }[] {
    return [
      { topic: 'HL7 Messaging', description: 'Message types, segments, and structure' },
      { topic: 'Validation Rules', description: 'DBHDS business rules and requirements' },
      { topic: 'Code Tables', description: 'Valid codes for gender, race, drugs, etc.' },
      { topic: 'System Architecture', description: 'How Pryzma SRE is built and works' },
      { topic: 'NextGen Integration', description: 'Where to fix data in NextGen EHR' },
      { topic: 'Submission Process', description: 'Batching, scheduling, and transmission' },
      { topic: 'Rejection Handling', description: 'Managing failed records' },
    ];
  }
}

// Export singleton instance
let assistantInstance: KnowledgeAssistantService | null = null;

export function getKnowledgeAssistant(): KnowledgeAssistantService {
  if (!assistantInstance) {
    assistantInstance = new KnowledgeAssistantService();
  }
  return assistantInstance;
}
