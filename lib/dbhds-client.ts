/**
 * DBHDS Direct API Client
 *
 * Submits HL7 messages directly to DBHDS REST API.
 * Per DBHDS Connectivity Doc V3 (2025-10-08):
 * - Auth via /auth endpoint (idToken exchange) — see lib/dbhds-auth.ts
 * - Submit via POST to /adt-hl7-file-upload/adt-hl7-submit
 * - 45-second timeout per chunk, sequential chunk submission by default
 * - User-Agent: dbhds-ehr-useragent required on all requests
 */

import { parseAckMessage, type AckError } from './ack-parser';
import {
  getDBHDSToken,
  refreshDBHDSToken,
  getDBHDSAuthConfigFromEnv,
  isTokenValid,
  getTokenAge,
  clearTokenCache,
} from './dbhds-auth';

// Re-export auth utilities for consumers that need them
export { clearTokenCache, isTokenValid, getTokenAge } from './dbhds-auth';

// =============================================================================
// Configuration
// =============================================================================

export interface DBHDSConfig {
  enabled: boolean;
  submitEndpoint: string;
  submissionMode: 'message' | 'file';
  timeoutMs: number;
  retryAttempts: number;
  retryDelayMs: number;
  chunkSize: number;
  maxConcurrentChunks: number;
  userAgent: string;
}

const defaultConfig: DBHDSConfig = {
  enabled: process.env.DBHDS_DIRECT_ENABLED === 'true',
  submitEndpoint: process.env.DBHDS_API_ENDPOINT || '',
  submissionMode: (process.env.DBHDS_SUBMISSION_MODE as 'message' | 'file') || 'message',
  timeoutMs: parseInt(process.env.DBHDS_TIMEOUT_MS || '45000', 10),
  retryAttempts: parseInt(process.env.DBHDS_RETRY_ATTEMPTS || '3', 10),
  retryDelayMs: parseInt(process.env.DBHDS_RETRY_DELAY_MS || '1000', 10),
  chunkSize: parseInt(process.env.DBHDS_CHUNK_SIZE || '15', 10),
  maxConcurrentChunks: parseInt(process.env.DBHDS_MAX_CONCURRENT_CHUNKS || '1', 10),
  userAgent: process.env.DBHDS_USER_AGENT || 'dbhds-ehr-useragent',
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
  const authConfig = getDBHDSAuthConfigFromEnv();
  return config.enabled && !!config.submitEndpoint && !!authConfig.clientId;
}

// =============================================================================
// Types
// =============================================================================

export interface SubmissionResult {
  success: boolean;
  messageControlId: string;
  ackCode: 'AA' | 'AE' | 'AR' | null;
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
 * Submit a single HL7 message to DBHDS via REST API.
 * Gets auth token automatically, retries on non-timeout errors,
 * retries once on 401 with fresh token.
 */
export async function submitMessage(hl7Message: string): Promise<SubmissionResult> {
  const config = getDBHDSConfig();
  const authConfig = getDBHDSAuthConfigFromEnv();
  const startTime = Date.now();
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
  let retriedAuth = false;

  for (let attempt = 1; attempt <= config.retryAttempts; attempt++) {
    try {
      const token = await getDBHDSToken(authConfig);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs);

      const response = await fetch(config.submitEndpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'text/plain',
          'User-Agent': config.userAgent,
        },
        body: hl7Message,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // On 401, clear token cache and retry once with fresh token
      if (response.status === 401 && !retriedAuth) {
        retriedAuth = true;
        clearTokenCache();
        continue;
      }

      const rawAck = await response.text();
      const responseTimeMs = Date.now() - startTime;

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
          severity: (e.severity === 'fatal' || e.severity === 'error') ? 'fatal' as const : 'warning' as const,
        })),
        submittedAt: new Date(startTime),
        responseTimeMs,
      };

    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      // Timeout (AbortError) must NOT trigger retry — DBHDS processes the message
      // even when HTTP times out. ACKs available via SFTP.
      if (lastError.name === 'AbortError') {
        return {
          success: false,
          messageControlId,
          ackCode: null,
          ackMessage: 'Request timed out — message may have been processed. Check SFTP for ACK.',
          rawAck: null,
          errors: [{
            segment: 'MSH',
            field: '0',
            code: 'TIMEOUT',
            message: `Request timed out after ${config.timeoutMs}ms. Message was likely received by DBHDS. ACK will be available via SFTP.`,
            severity: 'warning',
          }],
          submittedAt: new Date(startTime),
          responseTimeMs: Date.now() - startTime,
        };
      }

      if (attempt < config.retryAttempts) {
        await sleep(config.retryDelayMs * attempt);
      }
    }
  }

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
 * Submit a batch of HL7 messages sequentially.
 * Kept for backward compatibility. Prefer submitBatchChunked() for new code.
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
 * Submit a batch of HL7 messages in optimally-sized chunks.
 * Chunks are submitted sequentially by default to preserve message ordering
 * (important for same-patient A01→A08 sequences).
 *
 * Per DBHDS spec: 45-second timeout per chunk, 15 messages default chunk size.
 * Concurrency only safe when chunks contain entirely disjoint patient populations.
 */
export async function submitBatchChunked(
  hl7Messages: string[],
  batchId: string,
  onProgress?: (completed: number, total: number) => void
): Promise<BatchSubmissionResult & { chunksSubmitted: number; chunksTimedOut: number; pendingSftpAcks: number }> {
  const config = getDBHDSConfig();
  const startTime = new Date();
  const results: SubmissionResult[] = [];
  let accepted = 0;
  let rejected = 0;
  let warnings = 0;
  let chunksSubmitted = 0;
  let chunksTimedOut = 0;

  // Split into chunks
  const chunks: string[][] = [];
  for (let i = 0; i < hl7Messages.length; i += config.chunkSize) {
    chunks.push(hl7Messages.slice(i, i + config.chunkSize));
  }

  // Submit chunks sequentially (preserves message ordering)
  for (const chunk of chunks) {
    chunksSubmitted++;
    let chunkTimedOut = false;

    for (const msg of chunk) {
      const result = await submitMessage(msg);
      results.push(result);

      if (result.ackCode === 'AA') {
        if (result.errors.some(e => e.severity === 'warning')) {
          warnings++;
        } else {
          accepted++;
        }
      } else if (result.errors.some(e => e.code === 'TIMEOUT')) {
        chunkTimedOut = true;
        warnings++; // Don't count as rejected — message was likely processed
      } else {
        rejected++;
      }
    }

    if (chunkTimedOut) chunksTimedOut++;
    onProgress?.(results.length, hl7Messages.length);
  }

  const pendingSftpAcks = results.filter(r => r.errors.some(e => e.code === 'TIMEOUT')).length;

  return {
    batchId,
    totalMessages: hl7Messages.length,
    accepted,
    rejected,
    warnings,
    results,
    submittedAt: startTime,
    completedAt: new Date(),
    chunksSubmitted,
    chunksTimedOut,
    pendingSftpAcks,
  };
}

/**
 * Submit batch as a file via HTTP PUT.
 * Per DBHDS V2.1: "CSBs send HL7-formatted text files via an HTTP PUT request"
 */
export async function submitBatchFile(
  batchContent: string,
  filename: string
): Promise<{ success: boolean; message: string }> {
  const config = getDBHDSConfig();
  const authConfig = getDBHDSAuthConfigFromEnv();

  if (!config.enabled) {
    return { success: false, message: 'DBHDS direct submission is disabled' };
  }

  try {
    const token = await getDBHDSToken(authConfig);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs * 2);

    const response = await fetch(config.submitEndpoint, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'text/plain',
        'User-Agent': config.userAgent,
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
 * Test connectivity to DBHDS API by attempting auth token exchange.
 * Uses cached token if valid (avoids burning auth requests).
 */
export async function testConnection(forceFresh = false): Promise<{
  connected: boolean;
  latencyMs: number;
  tokenCached: boolean;
  tokenAgeDays?: number;
  tokenRotationWarning?: boolean;
  error?: string;
}> {
  const authConfig = getDBHDSAuthConfigFromEnv();
  const config = getDBHDSConfig();
  const startTime = Date.now();

  if (!config.submitEndpoint) {
    return { connected: false, latencyMs: 0, tokenCached: false, error: 'Submit endpoint not configured (DBHDS_API_ENDPOINT)' };
  }

  if (!authConfig.clientId) {
    return { connected: false, latencyMs: 0, tokenCached: false, error: 'Auth credentials not configured (DBHDS_CLIENT_ID)' };
  }

  // If valid cached token and not forcing fresh, report cached status
  if (!forceFresh && isTokenValid()) {
    const age = getTokenAge();
    return {
      connected: true,
      latencyMs: 0,
      tokenCached: true,
      tokenAgeDays: age?.ageDays,
      tokenRotationWarning: age?.warning,
    };
  }

  try {
    await refreshDBHDSToken(authConfig);
    const latencyMs = Date.now() - startTime;
    const age = getTokenAge();

    return {
      connected: true,
      latencyMs,
      tokenCached: false,
      tokenAgeDays: age?.ageDays,
      tokenRotationWarning: age?.warning,
    };
  } catch (err) {
    return {
      connected: false,
      latencyMs: Date.now() - startTime,
      tokenCached: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// =============================================================================
// Helpers
// =============================================================================

function extractMessageControlId(hl7Message: string): string {
  const lines = hl7Message.split(/\r?\n/);
  const mshLine = lines.find(l => l.startsWith('MSH|'));
  if (!mshLine) return 'UNKNOWN';
  const fields = mshLine.split('|');
  return fields[9] || 'UNKNOWN';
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

  if (dbhdsConfig.enabled && dbhdsConfig.submitEndpoint) {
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

let runtimeEnvironmentMode: EnvironmentMode | null = null;

export function getEnvironmentMode(): EnvironmentMode {
  if (runtimeEnvironmentMode) {
    return runtimeEnvironmentMode;
  }
  const mode = process.env.PRYZMA_ENV_MODE?.toLowerCase();
  if (mode === 'production') {
    return 'production';
  }
  return 'preflight';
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

export function isDemoMode(): boolean {
  return isPreflightMode();
}

export function isTestMode(): boolean {
  return false;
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
