/**
 * GET /api/ai/safety
 * AI Safety & Governance API - View safety configuration and compliance status
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAISafetyService } from '@/lib/ai/safety';

/**
 * GET /api/ai/safety - Get safety config and compliance status
 * GET /api/ai/safety?action=metrics&period=day - Get usage metrics
 * GET /api/ai/safety?action=audit&limit=100 - Get recent audit records
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const action = searchParams.get('action') || 'config';

    const safetyService = getAISafetyService();

    switch (action) {
      case 'config': {
        const config = safetyService.getConfig();
        const compliance = safetyService.getComplianceStatus();

        return NextResponse.json({
          success: true,
          config: {
            advisoryOnlyMode: config.advisoryOnlyMode,
            requireExplanation: config.requireExplanation,
            maxTokensPerRequest: config.maxTokensPerRequest,
            maxRequestsPerMinute: config.maxRequestsPerMinute,
            maxRequestsPerHour: config.maxRequestsPerHour,
            filterPHI: config.filterPHI,
            filterPII: config.filterPII,
            auditAllRequests: config.auditAllRequests,
            auditRetentionDays: config.auditRetentionDays,
            allowedModels: config.allowedModels,
            highRiskErrorCodes: config.highRiskErrorCodes,
          },
          compliance,
          lockedSettings: [
            'advisoryOnlyMode',
            'requireExplanation',
            'auditAllRequests',
          ],
        });
      }

      case 'metrics': {
        const period = (searchParams.get('period') || 'day') as
          | 'hour'
          | 'day'
          | 'week'
          | 'month';
        const metrics = safetyService.getUsageMetrics(period);

        return NextResponse.json({
          success: true,
          metrics,
        });
      }

      case 'audit': {
        const limit = parseInt(searchParams.get('limit') || '100', 10);
        const records = safetyService.getAuditRecords(limit);

        return NextResponse.json({
          success: true,
          auditRecords: records,
          totalRecords: records.length,
        });
      }

      case 'compliance': {
        const compliance = safetyService.getComplianceStatus();

        return NextResponse.json({
          success: true,
          compliance,
          legalNotes: [
            'AI is advisory-only - cannot modify patient data',
            'All data fixes must be made in NextGen EHR',
            'All AI requests are logged for audit purposes',
            'PHI/PII patterns are detected and flagged',
          ],
        });
      }

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (err) {
    console.error('Error in safety GET:', err);
    return NextResponse.json(
      { error: 'Failed to get safety info', details: String(err) },
      { status: 500 }
    );
  }
}

/**
 * POST /api/ai/safety - Check request safety
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { requestType, content, userId } = body;

    if (!requestType || !content) {
      return NextResponse.json(
        { error: 'requestType and content are required' },
        { status: 400 }
      );
    }

    const safetyService = getAISafetyService();
    const result = safetyService.checkRequestSafety(requestType, content, userId);

    return NextResponse.json({
      success: true,
      safetyCheck: result,
    });
  } catch (err) {
    console.error('Error in safety POST:', err);
    return NextResponse.json(
      { error: 'Failed to check safety', details: String(err) },
      { status: 500 }
    );
  }
}
