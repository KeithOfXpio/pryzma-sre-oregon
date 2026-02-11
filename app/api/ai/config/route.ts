/**
 * GET/POST /api/ai/config
 * Manage AI configuration settings
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  getAIConfig,
  getAIStatus,
  setAIConfig,
  enableAI,
  disableAI,
  isAIEnabled,
  isValidApiKey,
  setClientApiKey,
  clearClientApiKey,
} from '@/lib/ai';

// GET - Retrieve current AI configuration status
export async function GET() {
  try {
    const status = getAIStatus();
    const config = getAIConfig();

    return NextResponse.json({
      success: true,
      status: {
        enabled: status.enabled,
        hasApiKey: status.hasApiKey,
        model: status.model,
        cacheTtlHours: status.cacheTtl,
      },
      config: {
        defaultModel: config.defaultModel,
        cacheTtlHours: config.cacheTtlHours,
        alertThreshold: config.alertThreshold,
        maxTokensPerRequest: config.maxTokensPerRequest,
        // Never expose the actual API key
        hasApiKey: config.apiKey !== null,
      },
      aiEnabled: isAIEnabled(),
    });
  } catch (err) {
    console.error('Error getting AI config:', err);
    return NextResponse.json(
      { error: 'Failed to get AI configuration', details: String(err) },
      { status: 500 }
    );
  }
}

// POST - Update AI configuration
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = body.action;

    switch (action) {
      case 'enable':
        enableAI();
        return NextResponse.json({
          success: true,
          message: 'AI features enabled',
          aiEnabled: isAIEnabled(),
        });

      case 'disable':
        disableAI();
        return NextResponse.json({
          success: true,
          message: 'AI features disabled',
          aiEnabled: false,
        });

      case 'set_api_key': {
        const apiKey = body.apiKey;
        if (!apiKey) {
          return NextResponse.json(
            { error: 'apiKey is required' },
            { status: 400 }
          );
        }

        // Validate API key format
        if (!isValidApiKey(apiKey)) {
          return NextResponse.json(
            { error: 'Invalid API key format. Anthropic API keys start with "sk-ant-"' },
            { status: 400 }
          );
        }

        setClientApiKey(apiKey);
        return NextResponse.json({
          success: true,
          message: 'API key configured',
          aiEnabled: isAIEnabled(),
        });
      }

      case 'clear_api_key':
        clearClientApiKey();
        return NextResponse.json({
          success: true,
          message: 'Client API key cleared (using default)',
          aiEnabled: isAIEnabled(),
        });

      case 'update_config': {
        const updates: Record<string, unknown> = {};

        if (body.model) {
          updates.defaultModel = body.model;
        }
        if (body.cacheTtlHours !== undefined) {
          updates.cacheTtlHours = parseInt(body.cacheTtlHours, 10);
        }
        if (body.alertThreshold !== undefined) {
          const threshold = parseFloat(body.alertThreshold);
          if (!Number.isNaN(threshold)) {
            updates.alertThreshold = threshold;
          }
        }
        if (body.maxTokensPerRequest !== undefined) {
          updates.maxTokensPerRequest = parseInt(body.maxTokensPerRequest, 10);
        }

        if (Object.keys(updates).length === 0) {
          return NextResponse.json(
            { error: 'No valid configuration updates provided' },
            { status: 400 }
          );
        }

        setAIConfig(updates);
        return NextResponse.json({
          success: true,
          message: 'Configuration updated',
          updates,
        });
      }

      case 'validate_key': {
        const apiKey = body.apiKey;
        if (!apiKey) {
          return NextResponse.json(
            { error: 'apiKey is required' },
            { status: 400 }
          );
        }

        const isValid = isValidApiKey(apiKey);
        return NextResponse.json({
          success: true,
          valid: isValid,
          message: isValid
            ? 'API key format is valid'
            : 'Invalid API key format. Anthropic API keys start with "sk-ant-"',
        });
      }

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}. Valid actions: enable, disable, set_api_key, clear_api_key, update_config, validate_key` },
          { status: 400 }
        );
    }
  } catch (err) {
    console.error('Error updating AI config:', err);
    return NextResponse.json(
      { error: 'Failed to update AI configuration', details: String(err) },
      { status: 500 }
    );
  }
}
