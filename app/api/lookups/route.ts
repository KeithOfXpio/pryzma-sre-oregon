// GET /api/lookups - Code table lookups
// ?table=gender_identity  - single table
// (no table param)        - all tables

import { NextRequest, NextResponse } from 'next/server';
import { codeTableQueries } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tableName = searchParams.get('table');

    if (tableName) {
      const values = await codeTableQueries.getTable(tableName);
      return NextResponse.json({ table: tableName, values });
    }

    const allTables = await codeTableQueries.getAllTables();
    return NextResponse.json({ tables: allTables });
  } catch (error) {
    console.error('Lookups error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
