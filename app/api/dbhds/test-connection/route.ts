// DBHDS Test Connection API
// Tests auth token exchange without submitting any data
import { NextRequest, NextResponse } from 'next/server';
import { testConnection } from '@/lib/dbhds-client';

export async function GET(request: NextRequest) {
  try {
    const forceFresh = request.nextUrl.searchParams.get('forceFresh') === 'true';
    const result = await testConnection(forceFresh);

    return NextResponse.json({
      ...result,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { connected: false, error: String(error), timestamp: new Date().toISOString() },
      { status: 500 }
    );
  }
}
