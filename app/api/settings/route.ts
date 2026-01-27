/**
 * GET/POST /api/settings
 * Runtime settings management - allows GUI-based configuration changes
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  getEnvironmentMode,
  setEnvironmentMode,
  getEnvironmentModeLabel,
  getEnvironmentModeColor,
  EnvironmentMode,
} from '@/lib/dbhds-client';

/**
 * GET /api/settings - Get current runtime settings
 */
export async function GET() {
  try {
    const environmentMode = getEnvironmentMode();

    return NextResponse.json({
      success: true,
      settings: {
        environmentMode,
        environmentModeLabel: getEnvironmentModeLabel(),
        environmentModeColor: getEnvironmentModeColor(),
        availableModes: [
          { value: 'demo', label: 'Demo Mode', description: 'Simulated progress, no real DBHDS submission', icon: '🎭' },
          { value: 'test', label: 'Test Mode', description: 'Real submission to DBHDS test endpoint', icon: '🧪' },
          { value: 'production', label: 'Production', description: 'Real submission to DBHDS production', icon: '🚀' },
        ],
      },
    });
  } catch (err) {
    console.error('Error getting settings:', err);
    return NextResponse.json(
      { error: 'Failed to get settings', details: String(err) },
      { status: 500 }
    );
  }
}

/**
 * POST /api/settings - Update runtime settings
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { environmentMode } = body;

    // Validate environment mode
    if (environmentMode) {
      const validModes: EnvironmentMode[] = ['demo', 'test', 'production'];
      if (!validModes.includes(environmentMode)) {
        return NextResponse.json(
          { error: `Invalid environment mode: ${environmentMode}. Valid: ${validModes.join(', ')}` },
          { status: 400 }
        );
      }

      // Production mode requires confirmation
      if (environmentMode === 'production' && !body.confirmProduction) {
        return NextResponse.json(
          {
            error: 'Production mode requires confirmation',
            requiresConfirmation: true,
            message: 'Setting production mode will submit real data to DBHDS. Pass confirmProduction: true to confirm.'
          },
          { status: 400 }
        );
      }

      setEnvironmentMode(environmentMode);
      console.log(`[Settings] Environment mode changed to: ${environmentMode}`);
    }

    return NextResponse.json({
      success: true,
      settings: {
        environmentMode: getEnvironmentMode(),
        environmentModeLabel: getEnvironmentModeLabel(),
        environmentModeColor: getEnvironmentModeColor(),
      },
      message: `Environment mode set to ${getEnvironmentModeLabel()}`,
    });
  } catch (err) {
    console.error('Error updating settings:', err);
    return NextResponse.json(
      { error: 'Failed to update settings', details: String(err) },
      { status: 500 }
    );
  }
}
