/**
 * POST /api/ai/analyze-logs
 * AI-powered log analysis - analyzes pipeline errors and provides insights
 */

import { NextRequest, NextResponse } from 'next/server';
import { getRecentErrors, getErrorSummary, getPipelineStats, LogEntry } from '@/lib/pipeline-logger';
import { getErrorAnalyzer } from '@/lib/ai/error-analyzer';
import { isAIEnabled } from '@/lib/ai/config';

interface LogAnalysis {
  summary: string;
  errorPatterns: Array<{
    pattern: string;
    count: number;
    severity: 'high' | 'medium' | 'low';
    recommendation: string;
  }>;
  rootCauses: string[];
  recommendations: string[];
  healthScore: number;
}

/**
 * POST /api/ai/analyze-logs - Analyze recent pipeline logs with AI
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { runId, includeAI = true } = body;

    // Get log data
    const recentErrors = await getRecentErrors();
    const errorSummary = await getErrorSummary();
    const stats = await getPipelineStats();

    // Basic analysis (always available)
    const basicAnalysis = {
      totalErrors: recentErrors.length,
      errorsByPhase: groupErrorsByPhase(recentErrors),
      errorSummary,
      stats,
      recentErrors: recentErrors.slice(0, 20), // Last 20 errors
    };

    // If AI is not enabled or not requested, return basic analysis
    if (!includeAI || !isAIEnabled()) {
      return NextResponse.json({
        success: true,
        analysis: basicAnalysis,
        aiAnalysis: null,
        aiEnabled: isAIEnabled(),
        message: isAIEnabled() ? 'AI analysis not requested' : 'AI is not enabled',
      });
    }

    // Perform AI analysis
    let aiAnalysis: LogAnalysis | null = null;
    try {
      aiAnalysis = await analyzeLogsWithAI(recentErrors, errorSummary, stats);
    } catch (aiError) {
      console.error('AI analysis failed:', aiError);
      // Continue without AI analysis
    }

    return NextResponse.json({
      success: true,
      analysis: basicAnalysis,
      aiAnalysis,
      aiEnabled: true,
      runId,
    });
  } catch (err) {
    console.error('Error analyzing logs:', err);
    return NextResponse.json(
      { error: 'Failed to analyze logs', details: String(err) },
      { status: 500 }
    );
  }
}

/**
 * Group errors by phase
 */
function groupErrorsByPhase(errors: LogEntry[]): Record<string, number> {
  const byPhase: Record<string, number> = {};
  for (const error of errors) {
    const phase = error.phase || 'unknown';
    byPhase[phase] = (byPhase[phase] || 0) + 1;
  }
  return byPhase;
}

/**
 * Analyze logs with AI
 */
async function analyzeLogsWithAI(
  errors: LogEntry[],
  errorSummary: Array<{ error_code: string; phase: string; count: number; last_occurrence: string }>,
  stats: { total_runs: number; error_count: number; completed_runs: number; avg_duration_ms: number } | null
): Promise<LogAnalysis> {
  const analyzer = getErrorAnalyzer();

  // Build context for AI
  const errorContext = errors.slice(0, 10).map(e => ({
    phase: e.phase,
    message: e.message,
    errorCode: e.error_code,
    details: e.details,
  }));

  // Create a prompt for the AI
  const prompt = `
## PIPELINE LOG ANALYSIS REQUEST

### Recent Errors (last 24 hours)
${JSON.stringify(errorContext, null, 2)}

### Error Summary (last 7 days)
${JSON.stringify(errorSummary, null, 2)}

### Pipeline Statistics
- Total runs: ${stats?.total_runs ?? 0}
- Errors: ${stats?.error_count ?? 0}
- Completed: ${stats?.completed_runs ?? 0}
- Avg duration: ${stats?.avg_duration_ms ?? 0}ms

### Request
Analyze these pipeline logs and provide:
1. A brief summary of the pipeline health
2. Key error patterns identified
3. Root causes for the errors
4. Specific recommendations to fix issues
5. A health score (0-100)

Focus on actionable insights that will help operators fix issues.
`;

  try {
    // Use the error analyzer's underlying Claude client
    const response = await analyzer.analyzeError({
      ruleId: 'LOG_ANALYSIS',
      segment: 'LOGS',
      field: 'Pipeline',
      currentValue: `${errors.length} errors`,
      errorMessage: prompt,
      severity: 'WARNING',
      patientName: 'N/A',
      consumerId: 'N/A',
      messageType: 'LOG',
    });

    // Parse the AI response into structured format
    return {
      summary: response.rootCause || 'Pipeline analysis complete',
      errorPatterns: errorSummary.slice(0, 5).map(e => ({
        pattern: `${e.error_code || 'Unknown'} in ${e.phase || 'unknown'} phase`,
        count: e.count,
        severity: e.count > 10 ? 'high' : e.count > 3 ? 'medium' : 'low',
        recommendation: response.dbhdsRuleReference || 'Review error details',
      })),
      rootCauses: response.commonMistakes || [],
      recommendations: response.nextgenInstructions?.steps || [],
      healthScore: calculateHealthScore(stats ?? { total_runs: 0, error_count: 0, completed_runs: 0 }, errors.length),
    };
  } catch (error) {
    // Return basic analysis if AI fails
    return {
      summary: `${errors.length} errors detected in the last 24 hours`,
      errorPatterns: errorSummary.slice(0, 5).map(e => ({
        pattern: `${e.error_code || 'Unknown'} in ${e.phase || 'unknown'} phase`,
        count: e.count,
        severity: e.count > 10 ? 'high' : e.count > 3 ? 'medium' : 'low',
        recommendation: 'Review error logs for details',
      })),
      rootCauses: ['Unable to determine - AI analysis unavailable'],
      recommendations: ['Review error logs manually', 'Check database connectivity', 'Verify data integrity'],
      healthScore: calculateHealthScore(stats ?? { total_runs: 0, error_count: 0, completed_runs: 0 }, errors.length),
    };
  }
}

/**
 * Calculate health score based on stats
 */
function calculateHealthScore(
  stats: { total_runs: number; error_count: number; completed_runs: number },
  recentErrorCount: number
): number {
  if (!stats || stats.total_runs === 0) return 100;

  const completionRate = stats.completed_runs / stats.total_runs;
  const errorRate = stats.error_count / stats.total_runs;
  const recentErrorPenalty = Math.min(recentErrorCount * 2, 30);

  const score = Math.round((completionRate * 100) - (errorRate * 50) - recentErrorPenalty);
  return Math.max(0, Math.min(100, score));
}
