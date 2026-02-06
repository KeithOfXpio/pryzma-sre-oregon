/**
 * Batch Monitor Service
 * Monitors batch health, generates alerts, and provides AI insights
 */

import { getClaudeClient } from './claude-client';
import {
  BATCH_ANALYSIS_SYSTEM_PROMPT,
  BATCH_ANALYSIS_USER_PROMPT,
  DAILY_SUMMARY_PROMPT,
  fillPromptTemplate,
} from './prompts';

// =============================================================================
// Types
// =============================================================================

export interface BatchStats {
  batchId: number;
  batchIdentifier: string;
  createdAt: string;
  totalRecords: number;
  validRecords: number;
  rejectedRecords: number;
  successRate: number;
  status: string;
}

export interface ErrorBreakdown {
  errorCode: string;
  errorField: string;
  count: number;
  percentage: number;
}

export interface BatchHealthStatus {
  currentSuccessRate: number;
  trend: 'improving' | 'stable' | 'declining';
  trendChange: number;
  alertLevel: 'normal' | 'warning' | 'critical';
  healthScore: number;
}

export interface Alert {
  id?: number;
  type: 'rejection_spike' | 'recurring_error' | 'sla_breach' | 'trend_decline' | 'system_issue';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  recommendation: string;
  timestamp: Date;
  batchId?: number;
  acknowledged: boolean;
}

export interface BatchAnalysis {
  summary: string;
  healthScore: number;
  trend: 'improving' | 'stable' | 'declining';
  topIssues: {
    category: string;
    count: number;
    impact: 'high' | 'medium' | 'low';
    recommendation: string;
  }[];
  recommendations: string[];
  processImprovements: string[];
  alerts: Alert[];
  tokensUsed: number;
}

export interface MonitoringMetrics {
  todaySuccessRate: number;
  weekSuccessRate: number;
  monthSuccessRate: number;
  pendingFixes: number;
  avgFixTimeMinutes: number;
  totalBatchesToday: number;
  totalRecordsToday: number;
}

// =============================================================================
// Batch Monitor Service
// =============================================================================

export class BatchMonitorService {
  private claude: ReturnType<typeof getClaudeClient> | null = null;

  /**
   * Get client lazily to avoid errors at service creation time
   */
  private getClient() {
    if (!this.claude) {
      this.claude = getClaudeClient();
    }
    return this.claude;
  }

  // Thresholds for alerts
  private readonly CRITICAL_THRESHOLD = 0.80; // Below 80% = critical
  private readonly WARNING_THRESHOLD = 0.90; // Below 90% = warning
  private readonly SPIKE_THRESHOLD = 0.15; // 15% drop = spike alert

  /**
   * Analyze a batch and generate AI insights
   */
  async analyzeBatch(
    batch: BatchStats,
    errorBreakdown: ErrorBreakdown[],
    historicalData: { previousRate: number; weekAverage: number; monthAverage: number }
  ): Promise<BatchAnalysis> {
    const errorDetails = errorBreakdown
      .map((e) => `- ${e.errorCode} (${e.errorField}): ${e.count} occurrences (${e.percentage}%)`)
      .join('\n');

    const errorBreakdownStr = errorBreakdown
      .map((e) => `${e.errorCode}: ${e.count}`)
      .join(', ');

    const prompt = fillPromptTemplate(BATCH_ANALYSIS_USER_PROMPT, {
      batchId: batch.batchIdentifier,
      createdAt: batch.createdAt,
      totalRecords: batch.totalRecords,
      validRecords: batch.validRecords,
      passRate: Math.round(batch.successRate * 100),
      rejectedRecords: batch.rejectedRecords,
      errorBreakdown: errorBreakdownStr || 'No errors',
      errorDetails: errorDetails || 'No error details',
      previousRate: Math.round(historicalData.previousRate * 100),
      weekAverage: Math.round(historicalData.weekAverage * 100),
      monthAverage: Math.round(historicalData.monthAverage * 100),
    });

    try {
      const client = this.getClient();
      const response = await client.completeJson<Omit<BatchAnalysis, 'tokensUsed'>>(
        prompt,
        BATCH_ANALYSIS_SYSTEM_PROMPT
      );

      // Convert AI alerts to proper format
      const alerts: Alert[] = (response.data.alerts || []).map((a) => ({
        type: this.mapAlertType(a.type),
        severity: a.severity as 'info' | 'warning' | 'critical',
        title: a.type || 'Alert',
        message: a.message,
        recommendation: '',
        timestamp: new Date(),
        batchId: batch.batchId,
        acknowledged: false,
      }));

      return {
        ...response.data,
        alerts,
        tokensUsed: response.tokens.input + response.tokens.output,
      };
    } catch (err) {
      console.error('Error analyzing batch with AI:', err);
      return this.getFallbackAnalysis(batch, errorBreakdown, historicalData);
    }
  }

  /**
   * Get current batch health status
   */
  async getHealthStatus(
    recentBatches: BatchStats[],
    historicalAverage: number
  ): Promise<BatchHealthStatus> {
    if (recentBatches.length === 0) {
      return {
        currentSuccessRate: 1,
        trend: 'stable',
        trendChange: 0,
        alertLevel: 'normal',
        healthScore: 100,
      };
    }

    // Calculate current success rate (last batch)
    const currentBatch = recentBatches[0];
    const currentSuccessRate = currentBatch.successRate;

    // Calculate trend (compare recent to historical)
    const recentAvg =
      recentBatches.reduce((sum, b) => sum + b.successRate, 0) / recentBatches.length;
    const trendChange = recentAvg - historicalAverage;

    let trend: 'improving' | 'stable' | 'declining';
    if (trendChange > 0.02) {
      trend = 'improving';
    } else if (trendChange < -0.02) {
      trend = 'declining';
    } else {
      trend = 'stable';
    }

    // Determine alert level
    let alertLevel: 'normal' | 'warning' | 'critical';
    if (currentSuccessRate < this.CRITICAL_THRESHOLD) {
      alertLevel = 'critical';
    } else if (currentSuccessRate < this.WARNING_THRESHOLD) {
      alertLevel = 'warning';
    } else {
      alertLevel = 'normal';
    }

    // Calculate health score (0-100)
    const healthScore = Math.round(currentSuccessRate * 100);

    return {
      currentSuccessRate,
      trend,
      trendChange,
      alertLevel,
      healthScore,
    };
  }

  /**
   * Generate alerts based on current state
   */
  generateAlerts(
    currentBatch: BatchStats,
    previousBatch: BatchStats | null,
    errorBreakdown: ErrorBreakdown[],
    recurringErrors: { errorCode: string; count: number }[]
  ): Alert[] {
    const alerts: Alert[] = [];
    const now = new Date();

    // Check for rejection spike
    if (previousBatch) {
      const rateDrop = previousBatch.successRate - currentBatch.successRate;
      if (rateDrop >= this.SPIKE_THRESHOLD) {
        alerts.push({
          type: 'rejection_spike',
          severity: 'warning',
          title: 'Rejection Rate Spike Detected',
          message: `Success rate dropped ${Math.round(rateDrop * 100)}% from previous batch`,
          recommendation: 'Review recent errors to identify the cause of the spike',
          timestamp: now,
          batchId: currentBatch.batchId,
          acknowledged: false,
        });
      }
    }

    // Check for critical success rate
    if (currentBatch.successRate < this.CRITICAL_THRESHOLD) {
      alerts.push({
        type: 'rejection_spike',
        severity: 'critical',
        title: 'Critical Success Rate',
        message: `Batch success rate (${Math.round(currentBatch.successRate * 100)}%) is below critical threshold (${this.CRITICAL_THRESHOLD * 100}%)`,
        recommendation: 'Immediate attention required - review all failed records',
        timestamp: now,
        batchId: currentBatch.batchId,
        acknowledged: false,
      });
    }

    // Check for recurring errors
    for (const error of recurringErrors) {
      if (error.count >= 5) {
        alerts.push({
          type: 'recurring_error',
          severity: 'warning',
          title: 'Recurring Error Pattern',
          message: `Error ${error.errorCode} has occurred ${error.count} times in the last 24 hours`,
          recommendation: 'Review training materials for this field or check for systematic data issues',
          timestamp: now,
          batchId: currentBatch.batchId,
          acknowledged: false,
        });
      }
    }

    // Check for dominant error category
    if (errorBreakdown.length > 0 && errorBreakdown[0].percentage > 50) {
      alerts.push({
        type: 'recurring_error',
        severity: 'info',
        title: 'Dominant Error Category',
        message: `${errorBreakdown[0].errorCode} accounts for ${errorBreakdown[0].percentage}% of all errors`,
        recommendation: 'Focus remediation efforts on this error type for maximum impact',
        timestamp: now,
        batchId: currentBatch.batchId,
        acknowledged: false,
      });
    }

    return alerts;
  }

  /**
   * Generate daily summary using AI
   */
  async generateDailySummary(
    totalRecords: number,
    successRate: number,
    rejections: number,
    queueSize: number,
    topErrors: ErrorBreakdown[],
    lastWeekAvg: number,
    thisWeekAvg: number
  ): Promise<string> {
    const topErrorsStr = topErrors
      .slice(0, 5)
      .map((e) => `- ${e.errorCode}: ${e.count} occurrences`)
      .join('\n');

    const prompt = fillPromptTemplate(DAILY_SUMMARY_PROMPT, {
      totalRecords: totalRecords,
      successRate: Math.round(successRate * 100),
      rejections: rejections,
      queueSize: queueSize,
      topErrors: topErrorsStr || 'No errors today',
      lastWeekAvg: Math.round(lastWeekAvg * 100),
      thisWeekAvg: Math.round(thisWeekAvg * 100),
    });

    try {
      const client = this.getClient();
      const response = await client.complete(prompt);
      return response.content;
    } catch (err) {
      console.error('Error generating daily summary:', err);
      return this.getFallbackDailySummary(totalRecords, successRate, rejections);
    }
  }

  /**
   * Fallback analysis when AI is unavailable
   */
  private getFallbackAnalysis(
    batch: BatchStats,
    errorBreakdown: ErrorBreakdown[],
    historicalData: { previousRate: number; weekAverage: number; monthAverage: number }
  ): BatchAnalysis {
    const successRate = batch.successRate;
    const trend =
      successRate > historicalData.weekAverage + 0.02
        ? 'improving'
        : successRate < historicalData.weekAverage - 0.02
        ? 'declining'
        : 'stable';

    const topIssues = errorBreakdown.slice(0, 3).map((e) => ({
      category: e.errorCode,
      count: e.count,
      impact: e.percentage > 30 ? 'high' : e.percentage > 10 ? 'medium' : 'low' as 'high' | 'medium' | 'low',
      recommendation: `Review ${e.errorField} field entries for DBHDS compliance`,
    }));

    return {
      summary: `Batch ${batch.batchIdentifier} processed ${batch.totalRecords} records with ${Math.round(successRate * 100)}% success rate. ${batch.rejectedRecords} records require attention.`,
      healthScore: Math.round(successRate * 100),
      trend,
      topIssues,
      recommendations: [
        'Review rejected records in the rejection queue',
        'Verify data entry compliance with DBHDS codes',
      ],
      processImprovements: [],
      alerts: [],
      tokensUsed: 0,
    };
  }

  /**
   * Fallback daily summary
   */
  private getFallbackDailySummary(
    totalRecords: number,
    successRate: number,
    rejections: number
  ): string {
    const status = successRate >= 0.95 ? 'good' : successRate >= 0.85 ? 'moderate' : 'concerning';
    return `Today's operations show ${status} performance with ${Math.round(successRate * 100)}% success rate across ${totalRecords} records. ${rejections} records were rejected and require review in the rejection queue.`;
  }

  /**
   * Map AI alert type to our enum
   */
  private mapAlertType(
    type: string
  ): 'rejection_spike' | 'recurring_error' | 'sla_breach' | 'trend_decline' | 'system_issue' {
    const typeMap: Record<string, Alert['type']> = {
      rejection_spike: 'rejection_spike',
      spike: 'rejection_spike',
      recurring_error: 'recurring_error',
      recurring: 'recurring_error',
      sla_breach: 'sla_breach',
      sla: 'sla_breach',
      trend_decline: 'trend_decline',
      decline: 'trend_decline',
      system_issue: 'system_issue',
      system: 'system_issue',
    };
    return typeMap[type.toLowerCase()] || 'system_issue';
  }
}

// Export singleton instance
let monitorInstance: BatchMonitorService | null = null;

export function getBatchMonitor(): BatchMonitorService {
  if (!monitorInstance) {
    monitorInstance = new BatchMonitorService();
  }
  return monitorInstance;
}

// =============================================================================
// INSIGHT CACHING - Avoid excessive AI API calls
// =============================================================================

interface CachedInsight {
  insight: string;
  time: number;
}

const insightCache = new Map<string, CachedInsight>();
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes

export async function getCachedInsight(
  topErrors: { error_code: string; count: number }[],
  successRate: number
): Promise<string> {
  // Create cache key from top error and success rate bucket
  const topErrorCode = topErrors[0]?.error_code || 'none';
  const rateBucket = Math.floor(successRate / 5) * 5; // Round to nearest 5%
  const cacheKey = `${topErrorCode}-${rateBucket}`;

  // Check cache
  const cached = insightCache.get(cacheKey);
  if (cached && Date.now() - cached.time < CACHE_TTL) {
    return cached.insight;
  }

  // Generate new insight
  let insight = '';

  if (successRate >= 95 && topErrors.length === 0) {
    insight = 'Excellent performance! All submissions are processing smoothly with no pending errors.';
  } else if (successRate < 80) {
    insight = `Critical attention needed. Success rate of ${successRate.toFixed(1)}% is below acceptable threshold. Focus on fixing ${topErrors[0]?.error_code || 'top errors'} first - this appears in ${topErrors[0]?.count || 0} records.`;
  } else if (topErrors.length > 0) {
    const totalErrors = topErrors.reduce((sum, e) => sum + e.count, 0);
    insight = `${totalErrors} pending errors detected. The most common issue is ${topErrors[0]?.error_code} affecting ${topErrors[0]?.count} patients. Consider using the bulk fix feature or reviewing NextGen templates.`;
  } else {
    insight = `Current success rate is ${successRate.toFixed(1)}%. Monitor for any new patterns in rejection errors.`;
  }

  // Cache the insight
  insightCache.set(cacheKey, { insight, time: Date.now() });

  return insight;
}

export function clearInsightCache(): void {
  insightCache.clear();
}
