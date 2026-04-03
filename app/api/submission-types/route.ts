// Submission Types API
// Returns active submission types for a given customer

import { NextRequest, NextResponse } from 'next/server';
import { submissionTypeQueries } from '@/lib/db';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const customerIdParam = searchParams.get('customer_id');

  if (!customerIdParam) {
    return NextResponse.json(
      { error: 'customer_id parameter is required' },
      { status: 400 }
    );
  }

  const customerId = parseInt(customerIdParam, 10);
  if (isNaN(customerId)) {
    return NextResponse.json(
      { error: 'customer_id must be a number' },
      { status: 400 }
    );
  }

  try {
    const types = await submissionTypeQueries.getByCustomerId(customerId);
    return NextResponse.json({ submissionTypes: types });
  } catch (error) {
    console.error('Failed to fetch submission types:', error);
    return NextResponse.json(
      { error: 'Failed to fetch submission types', details: String(error) },
      { status: 500 }
    );
  }
}
