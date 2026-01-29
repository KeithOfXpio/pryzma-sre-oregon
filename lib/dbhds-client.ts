/**
 * DBHDS Direct API Client
 *
 * Submits HL7 messages directly to DBHDS REST API without requiring Mirth Connect.
 * Per DBHDS Interface Design V1.8, supports both message-based and file-based submission.
 */

import { parseAckMessage, ParsedAck, AckError } from './ack-parser';

// =============================================================================
// Configuration
// =============================================================================

export interface DBHDSConfig {
  enabled: boolean;
  apiEndpoint: string;
  apiToken: string;
  submissionMode: 'message' | 'file';  // message = POST individual, file = PUT batch
  timeoutMs: number;
  retryAttempts: number;
  retryDelayMs: number;
}

const defaultConfig: DBHDSConfig = {
  enabled: process.env.DBHDS_DIRECT_ENABLED === 'true',
  apiEndpoint: process.env.DBHDS_API_ENDPOINT || '',
  apiToken: process.env.DBHDS_API_TOKEN || '',
  submissionMode: (process.env.DBHDS_SUBMISSION_MODE as 'message' | 'file') || 'message',
  timeoutMs: parseInt(process.env.DBHDS_TIMEOUT_MS || '30000', 10),
  retryAttempts: parseInt(process.env.DBHDS_RETRY_ATTEMPTS || '3', 10),
  retryDelayMs: parseInt(process.env.DBHDS_RETRY_DELAY_MS || '1000', 10),
};

let runtimeConfig: Partial<DBHDSConfig> = {};

export function getDBHDSConfig(): DBHDSConfig {
  return { ...defaultConfig, ...runtimeConfig };
}

export function setDBHDSConfig(updates: Partial<DBHDSConfig>): void {
  runtimeConfig = { ...runtimeConfig, ...updates };
}

export function isDBHDSDirectEnabled(): boolean {
  const config = getDBHDSConfig();
  return config.enabled && !!config.apiEndpoint && !!config.apiToken;
}

// =============================================================================
// Types
// =============================================================================

export interface SubmissionResult {
  success: boolean;
  messageControlId: string;
  ackCode: 'AA' | 'AE' | 'AR' | null;  // AA=Accepted, AE=Error, AR=Rejected
  ackMessage: string | null;
  rawAck: string | null;
  errors: Array<{
    segment: string;
    field: string;
    code: string;
    message: string;
    severity: 'fatal' | 'warning';
  }>;
  submittedAt: Date;
  responseTimeMs: number;
}

export interface BatchSubmissionResult {
  batchId: string;
  totalMessages: number;
  accepted: number;
  rejected: number;
  warnings: number;
  results: SubmissionResult[];
  submittedAt: Date;
  completedAt: Date;
}

// =============================================================================
// Direct API Client
// =============================================================================

/**
 * Submit a single HL7 message to DBHDS via REST API
 * Per V1.8: "CSBs send HL7-compliant transactions via an HTTP POST request"
 */
export async function submitMessage(hl7Message: string): Promise<SubmissionResult> {
  const config = getDBHDSConfig();
  const startTime = Date.now();

  // Extract message control ID from MSH segment
  const messageControlId = extractMessageControlId(hl7Message);

  if (!config.enabled) {
    return {
      success: false,
      messageControlId,
      ackCode: null,
      ackMessage: 'DBHDS direct submission is disabled',
      rawAck: null,
      errors: [],
      submittedAt: new Date(),
      responseTimeMs: 0,
    };
  }

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= config.retryAttempts; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs);

      const response = await fetch(config.apiEndpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${config.apiToken}`,
          'Content-Type': 'text/plain',
          'Accept': 'text/plain',
          'X-Message-Control-ID': messageControlId,
        },
        body: hl7Message,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const rawAck = await response.text();
      const responseTimeMs = Date.now() - startTime;

      // Parse the ACK response
      const ackResult = parseAckMessage(rawAck);

      return {
        success: ackResult.ackCode === 'AA' || ackResult.ackCode === 'CA',
        messageControlId,
        ackCode: ackResult.ackCode as 'AA' | 'AE' | 'AR',
        ackMessage: ackResult.textMessage,
        rawAck,
        errors: ackResult.errors.map((e: AckError) => ({
          segment: e.errorSegment || '',
          field: e.errorField || '',
          code: e.errorCode || '',
          message: e.errorMessage,
          severity: (e.severity === 'fatal' || e.severity === 'error') ? 'fatal' : 'warning',
        })),
        submittedAt: new Date(startTime),
        responseTimeMs,
      };

    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      // Don't retry on abort (timeout)
      if (lastError.name === 'AbortError') {
        break;
      }

      // Wait before retry
      if (attempt < config.retryAttempts) {
        await sleep(config.retryDelayMs * attempt);
      }
    }
  }

  // All retries failed
  return {
    success: false,
    messageControlId,
    ackCode: null,
    ackMessage: lastError?.message || 'Unknown error',
    rawAck: null,
    errors: [{
      segment: 'MSH',
      field: '0',
      code: 'NETWORK_ERROR',
      message: lastError?.message || 'Failed to connect to DBHDS API',
      severity: 'fatal',
    }],
    submittedAt: new Date(startTime),
    responseTimeMs: Date.now() - startTime,
  };
}

/**
 * Submit a batch of HL7 messages
 * Processes sequentially per V1.8: "messages will still be processed one at a time"
 */
export async function submitBatch(
  hl7Messages: string[],
  batchId: string,
  onProgress?: (completed: number, total: number) => void
): Promise<BatchSubmissionResult> {
  const startTime = new Date();
  const results: SubmissionResult[] = [];
  let accepted = 0;
  let rejected = 0;
  let warnings = 0;

  for (let i = 0; i < hl7Messages.length; i++) {
    const result = await submitMessage(hl7Messages[i]);
    results.push(result);

    if (result.ackCode === 'AA') {
      if (result.errors.some(e => e.severity === 'warning')) {
        warnings++;
      } else {
        accepted++;
      }
    } else {
      rejected++;
    }

    onProgress?.(i + 1, hl7Messages.length);
  }

  return {
    batchId,
    totalMessages: hl7Messages.length,
    accepted,
    rejected,
    warnings,
    results,
    submittedAt: startTime,
    completedAt: new Date(),
  };
}

/**
 * Submit batch as a file via HTTP PUT
 * Per V1.8: "CSBs send HL7-formatted text files via an HTTP PUT request"
 */
export async function submitBatchFile(
  batchContent: string,
  filename: string
): Promise<{ success: boolean; message: string }> {
  const config = getDBHDSConfig();

  if (!config.enabled) {
    return { success: false, message: 'DBHDS direct submission is disabled' };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs * 2); // Longer timeout for file

    const response = await fetch(config.apiEndpoint, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${config.apiToken}`,
        'Content-Type': 'text/plain',
        'X-Filename': filename,
      },
      body: batchContent,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      return {
        success: true,
        message: `File ${filename} submitted successfully. ACKs will be available in SFTP outbound.`
      };
    } else {
      return {
        success: false,
        message: `HTTP ${response.status}: ${await response.text()}`
      };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, message };
  }
}

/**
 * Test connectivity to DBHDS API
 */
export async function testConnection(): Promise<{
  connected: boolean;
  latencyMs: number;
  error?: string
}> {
  const config = getDBHDSConfig();
  const startTime = Date.now();

  if (!config.apiEndpoint) {
    return { connected: false, latencyMs: 0, error: 'API endpoint not configured' };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    // Send a minimal test - some APIs support OPTIONS or HEAD
    const response = await fetch(config.apiEndpoint, {
      method: 'HEAD',
      headers: {
        'Authorization': `Bearer ${config.apiToken}`,
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    const latencyMs = Date.now() - startTime;

    // Even 401/403 means we reached the server
    return {
      connected: response.status < 500,
      latencyMs,
      error: response.ok ? undefined : `HTTP ${response.status}`
    };
  } catch (err) {
    return {
      connected: false,
      latencyMs: Date.now() - startTime,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

// =============================================================================
// Helpers
// =============================================================================

function extractMessageControlId(hl7Message: string): string {
  // MSH|^~\&|...|...|...|...|...|...|...|CONTROL_ID|...
  // Message Control ID is MSH-10
  const lines = hl7Message.split(/\r?\n/);
  const mshLine = lines.find(l => l.startsWith('MSH|'));
  if (!mshLine) return 'UNKNOWN';

  const fields = mshLine.split('|');
  return fields[9] || 'UNKNOWN';  // MSH-10 (0-indexed as 9 due to MSH| prefix)
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// =============================================================================
// Submission Mode Helper
// =============================================================================

export type SubmissionMode = 'mirth' | 'direct' | 'file';

export function getSubmissionMode(): SubmissionMode {
  const dbhdsConfig = getDBHDSConfig();

  if (dbhdsConfig.enabled && dbhdsConfig.apiEndpoint) {
    return dbhdsConfig.submissionMode === 'file' ? 'file' : 'direct';
  }

  return 'mirth';
}

export function getSubmissionModeLabel(mode: SubmissionMode): string {
  switch (mode) {
    case 'direct': return 'DBHDS Direct API (Message)';
    case 'file': return 'DBHDS Direct API (File)';
    case 'mirth': return 'Mirth Connect';
  }
}

// =============================================================================
// Environment Mode Helper (Preflight vs Production)
// =============================================================================

export type EnvironmentMode = 'preflight' | 'production';

// Runtime override for environment mode (allows GUI switching without redeploy)
let runtimeEnvironmentMode: EnvironmentMode | null = null;

export function getEnvironmentMode(): EnvironmentMode {
  // Runtime override takes precedence (GUI switch)
  if (runtimeEnvironmentMode) {
    return runtimeEnvironmentMode;
  }
  // Fall back to environment variable
  const mode = process.env.PRYZMA_ENV_MODE?.toLowerCase();
  if (mode === 'production') {
    return 'production';
  }
  return 'preflight'; // Default to preflight mode for safety
}

export function setEnvironmentMode(mode: EnvironmentMode): void {
  runtimeEnvironmentMode = mode;
  console.log(`[Environment] Mode changed to: ${mode}`);
}

export function clearEnvironmentModeOverride(): void {
  runtimeEnvironmentMode = null;
}

export function isPreflightMode(): boolean {
  return getEnvironmentMode() === 'preflight';
}

export function isProductionMode(): boolean {
  return getEnvironmentMode() === 'production';
}

// Legacy aliases for backward compatibility
export function isDemoMode(): boolean {
  return isPreflightMode();
}

export function isTestMode(): boolean {
  return false; // No longer used
}

export function getEnvironmentModeLabel(): string {
  const mode = getEnvironmentMode();
  switch (mode) {
    case 'preflight': return 'Preflight Mode';
    case 'production': return 'Production Mode';
  }
}

export function getEnvironmentModeDescription(): string {
  const mode = getEnvironmentMode();
  switch (mode) {
    case 'preflight': return 'Validate only - no submission to DBHDS';
    case 'production': return 'Submit to DBHDS production';
  }
}

export function getEnvironmentModeColor(): string {
  const mode = getEnvironmentMode();
  switch (mode) {
    case 'preflight': return 'blue';
    case 'production': return 'green';
  }
}
