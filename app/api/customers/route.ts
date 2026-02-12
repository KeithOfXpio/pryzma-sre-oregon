// Pryzma SRE - Customers API
// GET /api/customers          — list all active customers (admin) or assigned customer (user)
// GET /api/customers/:id      — single customer detail (handled by [id]/route.ts if needed)
import { NextRequest, NextResponse } from 'next/server';
import { customerQueries } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code');

    if (code) {
      // Lookup by customer code
      const customer = await customerQueries.getByCode(code);
      if (!customer) {
        return NextResponse.json(
          { error: `Customer with code '${code}' not found` },
          { status: 404 }
        );
      }
      return NextResponse.json(customer);
    }

    // List all active customers
    // In Phase 5, this will be filtered by user role (admin sees all, user sees assigned)
    const customers = await customerQueries.getAll();
    return NextResponse.json({
      customers,
      count: customers.length,
    });
  } catch (error) {
    console.error('Error fetching customers:', error);
    return NextResponse.json(
      { error: 'Failed to fetch customers' },
      { status: 500 }
    );
  }
}
