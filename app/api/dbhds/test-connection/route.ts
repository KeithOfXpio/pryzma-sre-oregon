// DBHDS Test Connection API
// Tests auth token exchange without submitting any data
import { NextRequest, NextResponse } from 'next/server';
import { testConnection } from '@/lib/dbhds-client';

export async function GET(request: NextRequest) {
  try {
    const forceFresh = request.nextUrl.searchParams.get('forceFresh') === 'true';
    const debug = request.nextUrl.searchParams.get('debug') === 'true';
    const result = await testConnection(forceFresh);

    const response: Record<string, unknown> = {
      ...result,
      timestamp: new Date().toISOString(),
    };

    // Debug mode: show which env vars are set (not their values)
    if (debug) {
      response.envCheck = {
        DBHDS_DIRECT_ENABLED: !!process.env.DBHDS_DIRECT_ENABLED,
        DBHDS_AUTH_ENDPOINT: !!process.env.DBHDS_AUTH_ENDPOINT,
        DBHDS_API_ENDPOINT: !!process.env.DBHDS_API_ENDPOINT,
        DBHDS_CLIENT_ID: !!process.env.DBHDS_CLIENT_ID,
        DBHDS_CLIENT_SECRET: !!process.env.DBHDS_CLIENT_SECRET,
        DBHDS_USERNAME: !!process.env.DBHDS_USERNAME,
        DBHDS_USER: !!process.env.DBHDS_USER,
        DBHDS_REFRESH_TOKEN: !!process.env.DBHDS_REFRESH_TOKEN,
        DBHDS_CLIENT_ID_length: (process.env.DBHDS_CLIENT_ID || '').length,
        DBHDS_USERNAME_length: (process.env.DBHDS_USERNAME || '').length,
        DBHDS_USERNAME_type: typeof process.env.DBHDS_USERNAME,
        DBHDS_REFRESH_TOKEN_length_raw: (process.env.DBHDS_REFRESH_TOKEN || '').length,
        DBHDS_REFRESH_TOKEN_length_clean: (process.env.DBHDS_REFRESH_TOKEN || '').replace(/[\r\n\s]/g, '').length,
        DBHDS_REFRESH_TOKEN_start: (process.env.DBHDS_REFRESH_TOKEN || '').replace(/[\r\n]/g, '').trim().slice(0, 10),
        DBHDS_REFRESH_TOKEN_end: (process.env.DBHDS_REFRESH_TOKEN || '').replace(/[\r\n]/g, '').trim().slice(-10),
        DBHDS_REFRESH_TOKEN_ends_with_backslash: (process.env.DBHDS_REFRESH_TOKEN || '').replace(/[\r\n]/g, '').trim().endsWith('\\'),
        DBHDS_REFRESH_TOKEN_length_newstrip: (process.env.DBHDS_REFRESH_TOKEN || '').replace(/[\r\n]/g, '').trim().length,
      };
    }

    return NextResponse.json(response);
  } catch (error) {
    return NextResponse.json(
      { connected: false, error: String(error), timestamp: new Date().toISOString() },
      { status: 500 }
    );
  }
}
