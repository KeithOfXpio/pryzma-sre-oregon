import { NextResponse } from 'next/server';
import { monitorQueries } from '@/lib/db';

interface Alert {
  type: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  timestamp: string;
}

interface TopError {
  error_code: string;
  error_description: string;
  error_field: string;
  count: number;
}

function generateAlerts(
  successRate: number,
  pending: { error_source: string; count: number }[],
  topErrors: TopError[],
  oldestNak: Date | null
): Alert[] {
  const alerts: Alert[] = [];
  const now = new Date().toISOString();

  const totalPending = pending.reduce((sum, p) => sum + p.count, 0);
  const nakPending = pending.find(p => p.error_source === 'state_nak')?.count || 0;
  const preflightPending = pending.find(p => p.error_source === 'pre_flight')?.count || 0;

  // Critical: Success rate below 80%
  if (successRate < 80) {
    alerts.push({
      type: 'rejection_spike',
      severity: 'critical',
      title: 'Critical: High Rejection Rate',
      message: `Today's success rate is ${successRate.toFixed(1)}% - below 80% threshold. Immediate attention required.`,
      timestamp: now,
    });
  }

  // Warning: Success rate below 90%
  if (successRate >= 80 && successRate < 90) {
    alerts.push({
      type: 'rate_warning',
      severity: 'warning',
      title: 'Warning: Elevated Rejection Rate',
      message: `Today's success rate is ${successRate.toFixed(1)}% - below 90% target.`,
      timestamp: now,
    });
  }

  // Warning: Recurring errors (same error 3+ times)
  topErrors.filter(e => e.count >= 3).forEach(err => {
    alerts.push({
      type: 'recurring_error',
      severity: 'warning',
      title: `Recurring: ${err.error_code}`,
      message: `${err.count} patients have the same ${err.error_field} error. Consider bulk fix or NextGen template update.`,
      timestamp: now,
    });
  });

  // Warning: State NAK pending > 48 hours
  if (oldestNak) {
    const hoursOld = (Date.now() - new Date(oldestNak).getTime()) / (1000 * 60 * 60);
    if (hoursOld > 48) {
      alerts.push({
        type: 'stale_nak',
        severity: 'warning',
        title: 'State NAK Aging',
        message: `Oldest state NAK rejection is ${Math.round(hoursOld)} hours old. Review promptly to meet SLA.`,
        timestamp: now,
      });
    }
  }

  // Warning: High pending count
  if (totalPending > 10) {
    alerts.push({
      type: 'pending_backlog',
      severity: 'warning',
      title: 'Pending Backlog',
      message: `${totalPending} rejections pending (${preflightPending} pre-flight, ${nakPending} state NAK).`,
      timestamp: now,
    });
  }

  // Info: Healthy status
  if (successRate >= 95 && totalPending === 0) {
    alerts.push({
      type: 'healthy',
      severity: 'info',
      title: 'All Systems Healthy',
      message: 'Success rate above 95% with no pending rejections. Great job!',
      timestamp: now,
    });
  }

  return alerts;
}

function generateSuggestedQuestions(topErrors: TopError[], pendingCount: number): string[] {
  const questions: string[] = [];

  // Add context-aware questions based on current errors
  if (topErrors.some(e => e.error_code?.includes('101') || e.error_code?.includes('102'))) {
    questions.push('How do I fix Consumer ID errors?');
  }
  if (topErrors.some(e => e.error_code?.includes('203') || e.error_code?.includes('205'))) {
    questions.push('How do I fix discharge date errors?');
  }
  if (topErrors.some(e => e.error_code?.includes('304') || e.error_field?.includes('ZAA'))) {
    questions.push('What are the valid drug type codes?');
  }
  if (topErrors.some(e => e.error_code?.includes('403'))) {
    questions.push('What is Diagnosis Type and why is it required?');
  }
  if (topErrors.some(e => e.error_code?.includes('602'))) {
    questions.push('What changed in DBHDS V2.1?');
  }
  if (pendingCount > 5) {
    questions.push('How do I bulk fix multiple rejection errors?');
  }

  // Always include some standard questions
  questions.push('What does a NAK rejection mean?');
  questions.push('How do I download a fix file?');

  return questions.slice(0, 4); // Return max 4 questions
}

export async function GET() {
  try {
    // Run all queries in parallel for performance
    const [todayResult, weekResult, pendingResult, topErrorsResult, trendResult, oldestNakResult] = await Promise.all([
      monitorQueries.getTodayMetrics(),
      monitorQueries.getWeekMetrics(),
      monitorQueries.getPendingBySource(),
      monitorQueries.getTopErrors(5),
      monitorQueries.getTrend(),
      monitorQueries.getOldestPendingNak(),
    ]);

    const today = todayResult[0] || { valid: 0, total: 0, batch_count: 0 };
    const week = weekResult[0] || { valid: 0, total: 0 };
    const pending = pendingResult || [];
    const topErrors = topErrorsResult || [];
    const trend = trendResult || [];
    const oldestNak = oldestNakResult[0]?.oldest || null;

    // Calculate success rates
    const todayRate = today.total > 0 ? (today.valid / today.total) * 100 : 100;
    const weekRate = week.total > 0 ? (week.valid / week.total) * 100 : 100;

    // Calculate trend
    const currentPeriod = trend.find((t: { period: string; avg_rate: number }) => t.period === 'current');
    const previousPeriod = trend.find((t: { period: string; avg_rate: number }) => t.period === 'previous');
    const trendDirection = currentPeriod && previousPeriod
      ? (currentPeriod.avg_rate - previousPeriod.avg_rate) * 100
      : 0;

    // Calculate pending counts
    const totalPending = pending.reduce((sum: number, p: { count: number }) => sum + p.count, 0);
    const nakPending = pending.find((p: { error_source: string }) => p.error_source === 'state_nak')?.count || 0;
    const preflightPending = pending.find((p: { error_source: string }) => p.error_source === 'pre_flight')?.count || 0;

    // Generate alerts and suggestions
    const alerts = generateAlerts(todayRate, pending, topErrors, oldestNak);
    const suggestedQuestions = generateSuggestedQuestions(topErrors, totalPending);

    return NextResponse.json({
      success: true,
      metrics: {
        todaySuccessRate: Math.round(todayRate * 10) / 10,
        weekSuccessRate: Math.round(weekRate * 10) / 10,
        trendDirection: Math.round(trendDirection * 10) / 10,
        batchesToday: today.batch_count,
        totalPending,
        nakPending,
        preflightPending,
      },
      alerts,
      topErrors: topErrors.map((e: TopError) => ({
        errorCode: e.error_code,
        description: e.error_description,
        field: e.error_field,
        count: e.count,
      })),
      suggestedQuestions,
      lastUpdated: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Monitor API error:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to fetch monitor data',
      metrics: {
        todaySuccessRate: 0,
        weekSuccessRate: 0,
        trendDirection: 0,
        batchesToday: 0,
        totalPending: 0,
        nakPending: 0,
        preflightPending: 0,
      },
      alerts: [{
        type: 'system_error',
        severity: 'critical',
        title: 'Monitor Error',
        message: 'Unable to fetch real-time metrics. Check database connection.',
        timestamp: new Date().toISOString(),
      }],
      topErrors: [],
      suggestedQuestions: ['How do I fix database connection errors?'],
      lastUpdated: new Date().toISOString(),
    }, { status: 500 });
  }
}
