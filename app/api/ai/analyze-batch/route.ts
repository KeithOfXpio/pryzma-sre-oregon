/**
 * POST /api/ai/analyze-batch
 * Analyze a batch submission and get AI-generated insights
 */

import { NextRequest, NextResponse } from 'next/server';
import { getBatchMonitor, BatchStats, setClientApiKey, clearClientApiKey } from '@/lib/ai';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Support client-specific API key
    if (body.apiKey) {
      setClientApiKey(body.apiKey);
    }

    try {
      // Validate request
      if (!body.batchId && !body.batchStats) {
        return NextResponse.json(
          { error: 'Must provide either batchId or batchStats' },
          { status: 400 }
        );
      }

      let stats: BatchStats;

      if (body.batchStats) {
        // Direct batch stats provided
        stats = {
          batchId: body.batchStats.batchId || body.batchStats.batch_id || 0,
          batchIdentifier: body.batchStats.batchIdentifier || body.batchStats.batch_identifier || 'BATCH',
          createdAt: body.batchStats.createdAt || body.batchStats.created_at || new Date().toISOString(),
          totalRecords: body.batchStats.totalRecords || body.batchStats.total_records || 0,
          validRecords: body.batchStats.validRecords || body.batchStats.valid_records || 0,
          rejectedRecords: body.batchStats.rejectedRecords || body.batchStats.rejected_records || 0,
          successRate: body.batchStats.successRate || body.batchStats.success_rate || 0,
          status: body.batchStats.status || 'completed',
        };
      } else {
        // TODO: Fetch batch stats from database by batchId
        // For now, return error if only batchId provided without stats
        return NextResponse.json(
          { error: 'Direct database lookup not yet implemented. Please provide batchStats.' },
          { status: 400 }
        );
      }

      // Parse error breakdown if provided
      const errorBreakdown = body.errorBreakdown || body.error_breakdown || [];

      // Get previous stats for trend analysis
      const previousStats = body.previousStats || body.previous_stats;

      const monitor = getBatchMonitor();
      const analysis = await monitor.analyzeBatch(stats, errorBreakdown, previousStats);

      return NextResponse.json({
        success: true,
        analysis: {
          ...analysis,
          batchId: stats.batchId,
          batchIdentifier: stats.batchIdentifier,
        },
        tokensUsed: analysis.tokensUsed || 0,
      });
    } finally {
      // Clear client-specific API key after request
      if (body.apiKey) {
        clearClientApiKey();
      }
    }
  } catch (err) {
    console.error('Error in analyze-batch API:', err);
    return NextResponse.json(
      { error: 'Failed to analyze batch', details: String(err) },
      { status: 500 }
    );
  }
}

// GET method for quick batch summary
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const batchId = searchParams.get('batchId');
  const totalRecords = parseInt(searchParams.get('total') || '0', 10);
  const rejectedRecords = parseInt(searchParams.get('rejected') || '0', 10);

  if (!totalRecords) {
    return NextResponse.json(
      { error: 'total parameter is required' },
      { status: 400 }
    );
  }

  try {
    const successRate = totalRecords > 0
      ? ((totalRecords - rejectedRecords) / totalRecords) * 100
      : 0;

    const monitor = getBatchMonitor();

    // Generate quick health assessment without full AI analysis
    const healthScore = Math.round(successRate);
    const alerts = monitor.generateAlerts({
      batchId: batchId ? parseInt(batchId, 10) : 0,
      batchIdentifier: batchId || 'BATCH',
      createdAt: new Date().toISOString(),
      totalRecords,
      validRecords: totalRecords - rejectedRecords,
      rejectedRecords,
      successRate,
      status: 'completed',
    }, null, [], []);

    return NextResponse.json({
      success: true,
      summary: {
        totalRecords,
        validRecords: totalRecords - rejectedRecords,
        rejectedRecords,
        successRate: successRate.toFixed(1),
        healthScore,
        alertCount: alerts.length,
        alertSeverities: {
          critical: alerts.filter(a => a.severity === 'critical').length,
          warning: alerts.filter(a => a.severity === 'warning').length,
          info: alerts.filter(a => a.severity === 'info').length,
        },
      },
    });
  } catch (err) {
    console.error('Error getting batch summary:', err);
    return NextResponse.json(
      { error: 'Failed to get batch summary' },
      { status: 500 }
    );
  }
}
