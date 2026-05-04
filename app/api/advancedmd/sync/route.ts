// POST /api/advancedmd/sync
// Two modes:
//   1. X-Cron-Secret header → scheduled sync (all AMD providers)
//   2. X-API-Key header → manual sync (single provider, with authorization check)
// Body: { provider_id?: number, patient_id?: string }

import { NextRequest, NextResponse } from 'next/server';
import { validateApiKey } from '@/lib/ehr-auth';
import { syncProvider, syncAllProviders } from '@/lib/ehr/advancedmd/sync';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { provider_id, patient_id } = body;

    // Check for scheduled sync (cron secret)
    const cronSecret = request.headers.get('X-Cron-Secret');
    if (cronSecret) {
      if (cronSecret !== process.env.CRON_SECRET) {
        return NextResponse.json({ error: 'Invalid cron secret' }, { status: 401 });
      }
      // Run sync for all AMD providers
      const results = await syncAllProviders();
      return NextResponse.json({ results });
    }

    // Manual sync: require API key auth
    const auth = await validateApiKey(request, body.api_key);
    if (!auth.valid) {
      return NextResponse.json({ error: auth.error }, { status: 401 });
    }

    // Authorization: authenticated provider must match requested provider
    if (!provider_id) {
      return NextResponse.json({ error: 'provider_id is required' }, { status: 400 });
    }
    if (auth.providerId !== provider_id) {
      return NextResponse.json({ error: 'Not authorized to sync this provider' }, { status: 403 });
    }

    const result = await syncProvider(provider_id, patient_id);
    return NextResponse.json({ result });

  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('AMD sync error:', message);
    return NextResponse.json({ error: 'Sync failed', detail: message }, { status: 500 });
  }
}
