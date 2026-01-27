/**
 * Claude Client - Anthropic API Wrapper
 * Supports configuration, client-specific API keys, and enable/disable functionality
 */

import Anthropic from '@anthropic-ai/sdk';
import { getAIConfig, isAIEnabled } from './config';

export interface ClaudeResponse {
  content: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface ClaudeMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ClaudeClientOptions {
  apiKey?: string;
  model?: string;
  maxTokens?: number;
}

class ClaudeClient {
  private static instances = new Map<string, ClaudeClient>();
  private client: Anthropic;
  private defaultModel: string;
  private maxTokens: number;
  private apiKey: string;

  private constructor(options?: ClaudeClientOptions) {
    const config = getAIConfig();
    this.apiKey = options?.apiKey || config.apiKey || '';
    this.defaultModel = options?.model || config.defaultModel;
    this.maxTokens = options?.maxTokens || config.maxTokensPerRequest;

    if (!this.apiKey) {
      throw new Error('API key is required. Set ANTHROPIC_API_KEY or provide apiKey option.');
    }

    this.client = new Anthropic({ apiKey: this.apiKey });
  }

  /**
   * Get a client instance (singleton per API key)
   */
  public static getInstance(options?: ClaudeClientOptions): ClaudeClient {
    const config = getAIConfig();
    const apiKey = options?.apiKey || config.apiKey || 'default';

    if (!ClaudeClient.instances.has(apiKey)) {
      ClaudeClient.instances.set(apiKey, new ClaudeClient(options));
    }

    return ClaudeClient.instances.get(apiKey)!;
  }

  /**
   * Create a new client with specific options (not singleton)
   */
  public static create(options: ClaudeClientOptions): ClaudeClient {
    return new ClaudeClient(options);
  }

  /**
   * Clear all cached instances (useful for testing or key rotation)
   */
  public static clearInstances(): void {
    ClaudeClient.instances.clear();
  }

  /**
   * Check if AI is enabled and available
   */
  private checkEnabled(): void {
    if (!isAIEnabled()) {
      throw new Error('AI features are disabled. Enable them via AI_ENABLED=true or setAIConfig()');
    }
  }

  /**
   * Basic completion with optional system prompt
   */
  async complete(
    prompt: string,
    systemPrompt?: string,
    model?: string
  ): Promise<ClaudeResponse> {
    this.checkEnabled();

    const response = await this.client.messages.create({
      model: model || this.defaultModel,
      max_tokens: this.maxTokens,
      system: systemPrompt || undefined,
      messages: [{ role: 'user', content: prompt }],
    });

    const textContent = response.content.find((c) => c.type === 'text');

    return {
      content: textContent?.type === 'text' ? textContent.text : '',
      model: response.model,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };
  }

  /**
   * Completion with JSON response parsing
   */
  async completeJson<T>(
    prompt: string,
    systemPrompt?: string,
    model?: string
  ): Promise<{ data: T; tokens: { input: number; output: number } }> {
    const jsonSystemPrompt = `${systemPrompt || ''}

IMPORTANT: You MUST respond with valid JSON only. No markdown, no code blocks, no explanation text.
Your entire response should be parseable as JSON.`;

    const response = await this.complete(prompt, jsonSystemPrompt, model);

    // Try to extract JSON from the response
    let jsonContent = response.content.trim();

    // Remove markdown code blocks if present
    if (jsonContent.startsWith('```json')) {
      jsonContent = jsonContent.replace(/^```json\s*/, '').replace(/\s*```$/, '');
    } else if (jsonContent.startsWith('```')) {
      jsonContent = jsonContent.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }

    try {
      const data = JSON.parse(jsonContent) as T;
      return {
        data,
        tokens: {
          input: response.inputTokens,
          output: response.outputTokens,
        },
      };
    } catch (error) {
      throw new Error(`Failed to parse JSON response: ${error}. Content: ${jsonContent.substring(0, 200)}`);
    }
  }

  /**
   * Multi-turn conversation
   */
  async chat(
    messages: ClaudeMessage[],
    systemPrompt?: string,
    model?: string
  ): Promise<ClaudeResponse> {
    this.checkEnabled();

    const response = await this.client.messages.create({
      model: model || this.defaultModel,
      max_tokens: this.maxTokens,
      system: systemPrompt || undefined,
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
    });

    const textContent = response.content.find((c) => c.type === 'text');

    return {
      content: textContent?.type === 'text' ? textContent.text : '',
      model: response.model,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };
  }

  /**
   * Streaming completion for real-time responses
   */
  async *stream(
    prompt: string,
    systemPrompt?: string,
    model?: string
  ): AsyncGenerator<string, void, unknown> {
    this.checkEnabled();

    const stream = this.client.messages.stream({
      model: model || this.defaultModel,
      max_tokens: this.maxTokens,
      system: systemPrompt || undefined,
      messages: [{ role: 'user', content: prompt }],
    });

    for await (const event of stream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        yield event.delta.text;
      }
    }
  }

  /**
   * Get client info
   */
  getInfo(): { model: string; maxTokens: number; hasApiKey: boolean } {
    return {
      model: this.defaultModel,
      maxTokens: this.maxTokens,
      hasApiKey: Boolean(this.apiKey),
    };
  }
}

/**
 * Get the default Claude client instance
 */
export function getClaudeClient(): ClaudeClient {
  return ClaudeClient.getInstance();
}

/**
 * Get a Claude client with a specific API key
 */
export function getClaudeClientWithKey(apiKey: string): ClaudeClient {
  return ClaudeClient.getInstance({ apiKey });
}

/**
 * Create a new Claude client with custom options
 */
export function createClaudeClient(options: ClaudeClientOptions): ClaudeClient {
  return ClaudeClient.create(options);
}

// Export for type checking
export { ClaudeClient };
