/**
 * GET /api/ai/monitor
 * Get current AI monitoring status, health metrics, and alerts
 */

import { NextRequest, NextResponse } from 'next/server';
import { getBatchMonitor, getAIStatus, isAIEnabled } from '@/lib/ai';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const includeAlerts = searchParams.get('alerts') !== 'false';
    const includeMetrics = searchParams.get('metrics') !== 'false';

    // Get AI configuration status
    const aiStatus = getAIStatus();

    // If AI is not enabled, return limited response
    if (!isAIEnabled()) {
      return NextResponse.json({
        success: true,
        aiEnabled: false,
        message: 'AI features are disabled. Enable with AI_ENABLED=true and provide ANTHROPIC_API_KEY.',
        status: aiStatus,
      });
    }

    const monitor = getBatchMonitor();

    // Build response based on requested components
    const response: Record<string, unknown> = {
      success: true,
      aiEnabled: true,
      status: aiStatus,
    };

    if (includeMetrics) {
      // Get health metrics (would normally come from database)
      // For now, return placeholder metrics
      response.metrics = {
        todayBatches: 0,
        todaySuccessRate: null,
        weekSuccessRate: null,
        pendingFixes: 0,
        avgFixTimeMinutes: null,
        cacheHitRate: null,
        totalTokensToday: 0,
      };
    }

    if (includeAlerts) {
      // Get active alerts (would normally come from database)
      // For now, return empty array
      response.alerts = [];
      response.alertSummary = {
        critical: 0,
        warning: 0,
        info: 0,
        total: 0,
      };
    }

    // Include recent insights placeholder
    response.recentInsights = [];

    return NextResponse.json(response);
  } catch (err) {
    console.error('Error in monitor API:', err);
    return NextResponse.json(
      { error: 'Failed to get monitoring status', details: String(err) },
      { status: 500 }
    );
  }
}

// POST method to acknowledge alerts or update monitoring settings
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = body.action;

    switch (action) {
      case 'acknowledge_alert': {
        const alertId = body.alertId;
        const acknowledgedBy = body.acknowledgedBy || 'system';

        if (!alertId) {
          return NextResponse.json(
            { error: 'alertId is required' },
            { status: 400 }
          );
        }

        // TODO: Update alert in database
        return NextResponse.json({
          success: true,
          message: `Alert ${alertId} acknowledged by ${acknowledgedBy}`,
          alertId,
        });
      }

      case 'acknowledge_all': {
        const acknowledgedBy = body.acknowledgedBy || 'system';

        // TODO: Update all alerts in database
        return NextResponse.json({
          success: true,
          message: `All alerts acknowledged by ${acknowledgedBy}`,
        });
      }

      case 'refresh_metrics': {
        // Force refresh of monitoring metrics
        // TODO: Trigger metrics recalculation
        return NextResponse.json({
          success: true,
          message: 'Metrics refresh triggered',
        });
      }

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (err) {
    console.error('Error in monitor POST API:', err);
    return NextResponse.json(
      { error: 'Failed to process request', details: String(err) },
      { status: 500 }
    );
  }
}
