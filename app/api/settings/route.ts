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
  getEnvironmentModeDescription,
  type EnvironmentMode,
} from '@/lib/environment';

// In-memory schedule storage (in production, would be in database)
interface ScheduleConfig {
  preflightEnabled: boolean;
  preflightTime: string; // HH:MM format
  productionEnabled: boolean;
  productionTime: string; // HH:MM format
  lastPreflightRun: string | null;
  lastProductionRun: string | null;
  nextPreflightRun: string | null;
  nextProductionRun: string | null;
}

let scheduleConfig: ScheduleConfig = {
  preflightEnabled: true,
  preflightTime: '11:00',
  productionEnabled: true,
  productionTime: '15:00',
  lastPreflightRun: null,
  lastProductionRun: null,
  nextPreflightRun: null,
  nextProductionRun: null,
};

// Calculate next run time
function calculateNextRun(timeStr: string): string {
  const [hours, minutes] = timeStr.split(':').map(Number);
  const now = new Date();
  const next = new Date();
  next.setHours(hours, minutes, 0, 0);

  // If time has passed today, schedule for tomorrow
  if (next <= now) {
    next.setDate(next.getDate() + 1);
  }

  return next.toISOString();
}

// Update next run times
function updateNextRuns() {
  if (scheduleConfig.preflightEnabled) {
    scheduleConfig.nextPreflightRun = calculateNextRun(scheduleConfig.preflightTime);
  } else {
    scheduleConfig.nextPreflightRun = null;
  }

  if (scheduleConfig.productionEnabled) {
    scheduleConfig.nextProductionRun = calculateNextRun(scheduleConfig.productionTime);
  } else {
    scheduleConfig.nextProductionRun = null;
  }
}

// Initialize next runs
updateNextRuns();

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
        environmentModeDescription: getEnvironmentModeDescription(),
        environmentModeColor: getEnvironmentModeColor(),
        availableModes: [
          { value: 'preflight', label: 'Preflight Mode', description: 'Validate only - no submission to DBHDS', icon: '🔍' },
          { value: 'production', label: 'Production Mode', description: 'Submit to DBHDS production', icon: '🚀' },
        ],
      },
      schedule: scheduleConfig,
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
    const { environmentMode, schedule } = body;

    // Update environment mode
    if (environmentMode) {
      const validModes: EnvironmentMode[] = ['preflight', 'production'];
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

    // Update schedule
    if (schedule) {
      if (typeof schedule.preflightEnabled === 'boolean') {
        scheduleConfig.preflightEnabled = schedule.preflightEnabled;
      }
      if (schedule.preflightTime && /^\d{2}:\d{2}$/.test(schedule.preflightTime)) {
        scheduleConfig.preflightTime = schedule.preflightTime;
      }
      if (typeof schedule.productionEnabled === 'boolean') {
        scheduleConfig.productionEnabled = schedule.productionEnabled;
      }
      if (schedule.productionTime && /^\d{2}:\d{2}$/.test(schedule.productionTime)) {
        scheduleConfig.productionTime = schedule.productionTime;
      }

      updateNextRuns();
      console.log(`[Settings] Schedule updated:`, scheduleConfig);
    }

    return NextResponse.json({
      success: true,
      settings: {
        environmentMode: getEnvironmentMode(),
        environmentModeLabel: getEnvironmentModeLabel(),
        environmentModeDescription: getEnvironmentModeDescription(),
        environmentModeColor: getEnvironmentModeColor(),
      },
      schedule: scheduleConfig,
      message: environmentMode
        ? `Environment mode set to ${getEnvironmentModeLabel()}`
        : 'Settings updated successfully',
    });
  } catch (err) {
    console.error('Error updating settings:', err);
    return NextResponse.json(
      { error: 'Failed to update settings', details: String(err) },
      { status: 500 }
    );
  }
}
