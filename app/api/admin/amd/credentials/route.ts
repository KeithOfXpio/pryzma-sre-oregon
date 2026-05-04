// POST /api/admin/amd/credentials — set live AMD credentials for a provider
// GET  /api/admin/amd/credentials?provider_id=N — get credential status (no secrets leaked)
//
// Thin shell per PORTING.md. All logic in lib/vendors/advancedmd/credentials.ts.

import { NextRequest, NextResponse } from 'next/server';
import { setCredentials, getCredentialStatus } from '@/lib/ehr/advancedmd/credentials';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const result = await setCredentials({
      providerId: Number(body.provider_id),
      officeKey: String(body.office_key || ''),
      username: String(body.username || ''),
      password: String(body.password || ''),
      appname: body.appname,
      firstSyncWindowDays: typeof body.first_sync_window_days === 'number' ? body.first_sync_window_days : undefined,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, message: msg }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const providerId = Number(new URL(request.url).searchParams.get('provider_id'));
    if (!providerId) return NextResponse.json({ error: 'provider_id query param is required' }, { status: 400 });
    const status = await getCredentialStatus(providerId);
    if (!status) return NextResponse.json({ error: 'Provider not found or not an AdvancedMD provider' }, { status: 404 });
    return NextResponse.json(status);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
