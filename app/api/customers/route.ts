// GET /api/customers - List all providers (OR equivalent of VA customers)

import { NextResponse } from 'next/server';
import { providerQueries } from '@/lib/db';

export async function GET() {
  try {
    const providers = await providerQueries.getAll();
    return NextResponse.json({ providers });
  } catch (error) {
    console.error('Providers error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
