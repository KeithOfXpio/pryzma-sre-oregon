// GET /api/admin/amd/test-connection?provider_id=N
// POST /api/admin/amd/test-connection { provider_id: N }
//
// Verifies AMD credentials by attempting a login. No patient data fetched,
// no records written. If the provider is in test mode, returns testMode:true
// without trying to connect to AMD.

import { NextRequest, NextResponse } from 'next/server';
import { testConnection } from '@/lib/ehr/advancedmd/credentials';

export const dynamic = 'force-dynamic';

async function handle(providerId: number) {
  if (!providerId) {
    return NextResponse.json({ ok: false, message: 'provider_id is required' }, { status: 400 });
  }
  const result = await testConnection(providerId);
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}

export async function GET(request: NextRequest) {
  const providerId = Number(new URL(request.url).searchParams.get('provider_id'));
  return handle(providerId);
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  return handle(Number(body.provider_id));
}
