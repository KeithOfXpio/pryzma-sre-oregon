// DBHDS ADT HL7 Test Connection API
// GET /api/dbhds/adt/test-connection
//
// Tests auth token exchange without submitting any data.
//
// Parameters:
//   customerId  (optional) — reserved for per-customer credential lookup when
//               a second DBHDS-reporting CSB is onboarded. Currently all
//               customers share the DBHDS_* environment variables. Pattern
//               mirrors wams-client.ts getWaMSCredentials(_customerId).
//   forceFresh  (optional) — bypass cached token and force a new auth exchange.

import { NextRequest, NextResponse } from 'next/server';
import { testConnection } from '@/lib/agencies/dbhds/dbhds-client';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    // customerId accepted for API consistency; per-customer credential
    // resolution not yet implemented (single DBHDS tenant today).
    const _customerId = parseInt(searchParams.get('customerId') || '1', 10);
    const forceFresh  = searchParams.get('forceFresh') === 'true';

    const result = await testConnection(forceFresh);

    return NextResponse.json({
      ...result,
      customerId: _customerId,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { connected: false, error: String(error), timestamp: new Date().toISOString() },
      { status: 500 }
    );
  }
}
