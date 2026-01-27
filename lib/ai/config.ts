/**
 * AI Configuration
 * Manages AI feature settings, API keys, and enables/disables AI functionality
 */

export interface AIConfig {
  enabled: boolean;
  apiKey: string | null;
  defaultModel: string;
  cacheTtlHours: number;
  alertThreshold: number;
  maxTokensPerRequest: number;
}

// Default configuration
const defaultConfig: AIConfig = {
  enabled: process.env.AI_ENABLED !== 'false', // Enabled by default unless explicitly disabled
  apiKey: process.env.ANTHROPIC_API_KEY || null,
  defaultModel: process.env.AI_MODEL || 'claude-sonnet-4-20250514',
  cacheTtlHours: parseInt(process.env.AI_CACHE_TTL_HOURS || '24', 10),
  alertThreshold: parseFloat(process.env.AI_ALERT_THRESHOLD || '0.85'),
  maxTokensPerRequest: parseInt(process.env.AI_MAX_TOKENS || '4096', 10),
};

// Runtime configuration (can be updated per-request or per-client)
let runtimeConfig: Partial<AIConfig> = {};

/**
 * Get current AI configuration
 */
export function getAIConfig(): AIConfig {
  return {
    ...defaultConfig,
    ...runtimeConfig,
    // Runtime API key takes precedence
    apiKey: runtimeConfig.apiKey || defaultConfig.apiKey,
  };
}

/**
 * Check if AI features are enabled
 */
export function isAIEnabled(): boolean {
  const config = getAIConfig();
  return config.enabled && config.apiKey !== null;
}

/**
 * Update runtime configuration
 */
export function setAIConfig(updates: Partial<AIConfig>): void {
  runtimeConfig = {
    ...runtimeConfig,
    ...updates,
  };
}

/**
 * Set a client-specific API key for this request
 */
export function setClientApiKey(apiKey: string): void {
  runtimeConfig.apiKey = apiKey;
}

/**
 * Clear client-specific API key (revert to default)
 */
export function clearClientApiKey(): void {
  delete runtimeConfig.apiKey;
}

/**
 * Enable AI features
 */
export function enableAI(): void {
  runtimeConfig.enabled = true;
}

/**
 * Disable AI features
 */
export function disableAI(): void {
  runtimeConfig.enabled = false;
}

/**
 * Get configuration status for display
 */
export function getAIStatus(): {
  enabled: boolean;
  hasApiKey: boolean;
  model: string;
  cacheTtl: number;
} {
  const config = getAIConfig();
  return {
    enabled: config.enabled,
    hasApiKey: config.apiKey !== null,
    model: config.defaultModel,
    cacheTtl: config.cacheTtlHours,
  };
}

/**
 * Validate API key format (basic check)
 */
export function isValidApiKey(apiKey: string): boolean {
  // Anthropic API keys start with 'sk-ant-'
  return apiKey.startsWith('sk-ant-') && apiKey.length > 20;
}
