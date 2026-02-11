/**
 * AI Safety & Governance Service
 * ===============================
 * Implements guardrails and compliance controls for Delphi AI in state reporting.
 *
 * Adapted from Pryzma PA's "Legal Moat" architecture for behavioral health context.
 *
 * KEY PRINCIPLE: AI provides advisory guidance only. All data fixes must be made
 * in NextGen EHR - Delphi AI NEVER modifies patient data directly.
 */

import { getAIConfig } from './config';

// =============================================================================
// Types
// =============================================================================

export interface AISafetyConfig {
  // Advisory-only mode (LOCKED - AI cannot modify data)
  advisoryOnlyMode: boolean;

  // Require explanation for all recommendations
  requireExplanation: boolean;

  // Maximum tokens per single request
  maxTokensPerRequest: number;

  // Rate limiting
  maxRequestsPerMinute: number;
  maxRequestsPerHour: number;

  // Content filtering
  filterPHI: boolean;
  filterPII: boolean;

  // Audit requirements
  auditAllRequests: boolean;
  auditRetentionDays: number;

  // Model restrictions
  allowedModels: string[];

  // Error code categories requiring human review
  highRiskErrorCodes: string[];
}

export interface AIAuditRecord {
  id: string;
  timestamp: Date;
  requestType: 'error_analysis' | 'batch_analysis' | 'knowledge_query' | 'other';
  userId?: string;
  inputHash: string;
  inputPreview: string;
  outputPreview: string;
  tokensUsed: number;
  modelUsed: string;
  cached: boolean;
  latencyMs: number;
  safetyFlags: string[];
}

export interface AIUsageMetrics {
  period: 'hour' | 'day' | 'week' | 'month';
  totalRequests: number;
  cachedRequests: number;
  totalTokens: number;
  avgLatencyMs: number;
  errorRate: number;
  topRequestTypes: { type: string; count: number }[];
  costEstimate: number;
}

export interface SafetyCheckResult {
  allowed: boolean;
  warnings: string[];
  blockedReasons: string[];
  riskLevel: 'low' | 'medium' | 'high';
}

// =============================================================================
// Default Configuration
// =============================================================================

const DEFAULT_SAFETY_CONFIG: AISafetyConfig = {
  // LOCKED: AI is advisory-only, cannot modify data
  advisoryOnlyMode: true,

  // Always explain recommendations
  requireExplanation: true,

  // Token limits
  maxTokensPerRequest: 4096,

  // Rate limits (generous for internal use)
  maxRequestsPerMinute: 30,
  maxRequestsPerHour: 500,

  // Content filtering
  filterPHI: true,
  filterPII: true,

  // Audit requirements
  auditAllRequests: true,
  auditRetentionDays: 90,

  // Allowed models (Opus 4.5 and Sonnet 4)
  allowedModels: [
    'claude-opus-4-5-20251101',
    'claude-sonnet-4-20250514',
    'claude-3-5-sonnet-20241022',
  ],

  // Error codes that should flag for extra review
  highRiskErrorCodes: [
    'SSN',      // Social Security Number errors
    'MEDICAID', // Medicaid number errors
    'DOB',      // Date of birth errors (affects age calculations)
    'GENDER',   // Gender code errors (clinical implications)
    'SMI',      // Serious Mental Illness indicators
    'SED',      // Serious Emotional Disturbance indicators
  ],
};

// =============================================================================
// Safety Service
// =============================================================================

class AISafetyService {
  private config: AISafetyConfig;
  private requestCounts: Map<string, { count: number; resetAt: Date }> = new Map();
  private auditLog: AIAuditRecord[] = [];

  constructor(config?: Partial<AISafetyConfig>) {
    this.config = {
      ...DEFAULT_SAFETY_CONFIG,
      ...config,
    };

    // ENFORCE LOCKED SETTINGS
    this.config.advisoryOnlyMode = true;
    this.config.requireExplanation = true;
    this.config.auditAllRequests = true;

    console.log('[AISafety] Service initialized with guardrails');
    console.log(`[AISafety] Advisory-only mode: ${this.config.advisoryOnlyMode} (LOCKED)`);
    console.log(`[AISafety] Require explanation: ${this.config.requireExplanation} (LOCKED)`);
  }

  /**
   * Get current safety configuration
   */
  getConfig(): AISafetyConfig {
    return { ...this.config };
  }

  /**
   * Check if a request is allowed based on safety rules
   */
  checkRequestSafety(
    requestType: string,
    content: string,
    userId?: string
  ): SafetyCheckResult {
    const warnings: string[] = [];
    const blockedReasons: string[] = [];
    let riskLevel: 'low' | 'medium' | 'high' = 'low';

    // Check rate limits
    const rateKey = userId || 'anonymous';
    const rateStatus = this.checkRateLimit(rateKey);
    if (!rateStatus.allowed) {
      blockedReasons.push(rateStatus.reason || 'Rate limit exceeded');
    }

    // Check for PHI/PII patterns
    if (this.config.filterPHI || this.config.filterPII) {
      const sensitivePatterns = this.detectSensitiveData(content);
      if (sensitivePatterns.length > 0) {
        warnings.push(`Detected sensitive data patterns: ${sensitivePatterns.join(', ')}`);
        riskLevel = 'medium';
      }
    }

    // Check content length
    const estimatedTokens = Math.ceil(content.length / 4);
    if (estimatedTokens > this.config.maxTokensPerRequest) {
      blockedReasons.push(
        `Content too long: ~${estimatedTokens} tokens exceeds ${this.config.maxTokensPerRequest} limit`
      );
    }

    // Check for high-risk error codes
    const highRiskMatches = this.config.highRiskErrorCodes.filter((code) =>
      content.toUpperCase().includes(code)
    );
    if (highRiskMatches.length > 0) {
      warnings.push(`High-risk error categories detected: ${highRiskMatches.join(', ')}`);
      riskLevel = 'high';
    }

    return {
      allowed: blockedReasons.length === 0,
      warnings,
      blockedReasons,
      riskLevel,
    };
  }

  /**
   * Check rate limits
   */
  private checkRateLimit(key: string): { allowed: boolean; reason?: string } {
    const now = new Date();
    const minuteKey = `${key}:minute`;
    const hourKey = `${key}:hour`;

    // Check minute limit
    const minuteData = this.requestCounts.get(minuteKey);
    if (minuteData) {
      if (now < minuteData.resetAt) {
        if (minuteData.count >= this.config.maxRequestsPerMinute) {
          return {
            allowed: false,
            reason: `Rate limit: ${this.config.maxRequestsPerMinute} requests/minute exceeded`,
          };
        }
        minuteData.count++;
      } else {
        this.requestCounts.set(minuteKey, {
          count: 1,
          resetAt: new Date(now.getTime() + 60000),
        });
      }
    } else {
      this.requestCounts.set(minuteKey, {
        count: 1,
        resetAt: new Date(now.getTime() + 60000),
      });
    }

    // Check hour limit
    const hourData = this.requestCounts.get(hourKey);
    if (hourData) {
      if (now < hourData.resetAt) {
        if (hourData.count >= this.config.maxRequestsPerHour) {
          return {
            allowed: false,
            reason: `Rate limit: ${this.config.maxRequestsPerHour} requests/hour exceeded`,
          };
        }
        hourData.count++;
      } else {
        this.requestCounts.set(hourKey, {
          count: 1,
          resetAt: new Date(now.getTime() + 3600000),
        });
      }
    } else {
      this.requestCounts.set(hourKey, {
        count: 1,
        resetAt: new Date(now.getTime() + 3600000),
      });
    }

    return { allowed: true };
  }

  /**
   * Detect sensitive data patterns (PHI/PII)
   */
  private detectSensitiveData(content: string): string[] {
    const patterns: string[] = [];

    // SSN pattern (XXX-XX-XXXX)
    if (/\b\d{3}-\d{2}-\d{4}\b/.test(content)) {
      patterns.push('SSN');
    }

    // Phone number patterns
    if (/\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/.test(content)) {
      patterns.push('Phone');
    }

    // Email pattern
    if (/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/.test(content)) {
      patterns.push('Email');
    }

    // Medicaid number pattern (varies by state, but often 9-12 digits)
    if (/\b[A-Z]{0,2}\d{9,12}\b/.test(content)) {
      patterns.push('MedicaidNumber');
    }

    return patterns;
  }

  /**
   * Log an AI request for audit
   */
  logAuditRecord(record: Omit<AIAuditRecord, 'id'>): AIAuditRecord {
    const fullRecord: AIAuditRecord = {
      ...record,
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
    };

    this.auditLog.push(fullRecord);

    // Keep only last N records in memory (would go to DB in production)
    if (this.auditLog.length > 1000) {
      this.auditLog = this.auditLog.slice(-1000);
    }

    return fullRecord;
  }

  /**
   * Get recent audit records
   */
  getAuditRecords(limit: number = 100): AIAuditRecord[] {
    return this.auditLog.slice(-limit);
  }

  /**
   * Get usage metrics
   */
  getUsageMetrics(period: 'hour' | 'day' | 'week' | 'month'): AIUsageMetrics {
    const now = new Date();
    let cutoff: Date;

    switch (period) {
      case 'hour':
        cutoff = new Date(now.getTime() - 3600000);
        break;
      case 'day':
        cutoff = new Date(now.getTime() - 86400000);
        break;
      case 'week':
        cutoff = new Date(now.getTime() - 604800000);
        break;
      case 'month':
        cutoff = new Date(now.getTime() - 2592000000);
        break;
    }

    const records = this.auditLog.filter((r) => r.timestamp >= cutoff);
    const totalTokens = records.reduce((sum, r) => sum + r.tokensUsed, 0);
    const avgLatency =
      records.length > 0
        ? records.reduce((sum, r) => sum + r.latencyMs, 0) / records.length
        : 0;
    const cachedCount = records.filter((r) => r.cached).length;

    // Count request types
    const typeCounts = new Map<string, number>();
    records.forEach((r) => {
      typeCounts.set(r.requestType, (typeCounts.get(r.requestType) || 0) + 1);
    });

    const topRequestTypes = Array.from(typeCounts.entries())
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Rough cost estimate (Opus 4.5 pricing)
    const inputCost = (totalTokens * 0.6) * 15 / 1000000;  // $15 per 1M input tokens
    const outputCost = (totalTokens * 0.4) * 75 / 1000000; // $75 per 1M output tokens
    const costEstimate = inputCost + outputCost;

    return {
      period,
      totalRequests: records.length,
      cachedRequests: cachedCount,
      totalTokens,
      avgLatencyMs: Math.round(avgLatency),
      errorRate: 0, // Would calculate from error flags
      topRequestTypes,
      costEstimate: Math.round(costEstimate * 100) / 100,
    };
  }

  /**
   * Get compliance status summary
   */
  getComplianceStatus(): {
    status: 'compliant' | 'warning' | 'non_compliant';
    controls: Record<string, boolean>;
    lastChecked: string;
  } {
    const controls = {
      advisory_only_mode: this.config.advisoryOnlyMode,
      require_explanation: this.config.requireExplanation,
      audit_enabled: this.config.auditAllRequests,
      phi_filtering: this.config.filterPHI,
      pii_filtering: this.config.filterPII,
      rate_limiting: true,
    };

    const allActive = Object.values(controls).every((v) => v);

    return {
      status: allActive ? 'compliant' : 'warning',
      controls,
      lastChecked: new Date().toISOString(),
    };
  }
}

// =============================================================================
// Singleton
// =============================================================================

let safetyServiceInstance: AISafetyService | null = null;

export function getAISafetyService(): AISafetyService {
  if (!safetyServiceInstance) {
    safetyServiceInstance = new AISafetyService();
  }
  return safetyServiceInstance;
}

export function resetAISafetyService(): void {
  safetyServiceInstance = null;
}
