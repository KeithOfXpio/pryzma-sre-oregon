/**
 * AI Module Index
 * Exports all AI services for the Pryzma State Reporting Engine
 */

// Configuration - functions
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
} from './config';

// Configuration - types
export type { AIConfig } from './config';

// Claude Client - functions
export {
  getClaudeClient,
  getClaudeClientWithKey,
  createClaudeClient,
} from './claude-client';

// Claude Client - types
export type {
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
  NAK_ERROR_ANALYSIS_SYSTEM_PROMPT,
  NAK_ERROR_ANALYSIS_USER_PROMPT,
  NAK_BATCH_ANALYSIS_PROMPT,
  fillPromptTemplate,
  getSystemPrompt,
} from './prompts';

// Error Analyzer - functions
export {
  getErrorAnalyzer,
  ErrorAnalyzerService,
} from './error-analyzer';

// Error Analyzer - types
export type {
  ValidationError,
  ErrorAnalysis,
  NextGenInstructions,
} from './error-analyzer';

// Batch Monitor - functions
export {
  getBatchMonitor,
  BatchMonitorService,
} from './batch-monitor';

// Batch Monitor - types
export type {
  BatchStats,
  BatchHealthStatus,
  BatchAnalysis,
  Alert,
  ErrorBreakdown,
  MonitoringMetrics,
} from './batch-monitor';

// Knowledge Assistant - functions
export {
  getKnowledgeAssistant,
  KnowledgeAssistantService,
} from './knowledge-assistant';

// Knowledge Assistant - types
export type {
  ChatMessage,
  AskResponse,
} from './knowledge-assistant';

// Safety & Governance - functions
export {
  getAISafetyService,
  resetAISafetyService,
} from './safety';

// Safety & Governance - types
export type {
  AISafetyConfig,
  AIAuditRecord,
  AIUsageMetrics,
  SafetyCheckResult,
} from './safety';
