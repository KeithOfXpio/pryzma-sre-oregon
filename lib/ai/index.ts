/**
 * AI Module Index
 * Exports all AI services for the Pryzma State Reporting Engine
 */

// Configuration
export {
  getAIConfig,
  setAIConfig,
  isAIEnabled,
  enableAI,
  disableAI,
  setClientApiKey,
  clearClientApiKey,
  getAIStatus,
  isValidApiKey,
  AIConfig,
} from './config';

// Claude Client
export {
  getClaudeClient,
  getClaudeClientWithKey,
  createClaudeClient,
  ClaudeClient,
  ClaudeResponse,
  ClaudeMessage,
  ClaudeClientOptions,
} from './claude-client';

// Prompts
export {
  PRYZMA_SYSTEM_DOCUMENTATION,
  ERROR_ANALYSIS_SYSTEM_PROMPT,
  BATCH_ANALYSIS_SYSTEM_PROMPT,
  KNOWLEDGE_ASSISTANT_SYSTEM_PROMPT,
  fillPromptTemplate,
  getSystemPrompt,
} from './prompts';

// Error Analyzer
export {
  getErrorAnalyzer,
  ErrorAnalyzerService,
  ValidationError,
  ErrorAnalysis,
  NextGenInstructions,
} from './error-analyzer';

// Batch Monitor
export {
  getBatchMonitor,
  BatchMonitorService,
  BatchStats,
  BatchHealthStatus,
  BatchAnalysis,
  Alert,
  ErrorBreakdown,
  MonitoringMetrics,
} from './batch-monitor';

// Knowledge Assistant
export {
  getKnowledgeAssistant,
  KnowledgeAssistantService,
  ChatMessage,
  AskResponse,
} from './knowledge-assistant';
