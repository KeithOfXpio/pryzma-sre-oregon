// Run database migrations via API
// POST /api/admin/run-migration
import { NextRequest, NextResponse } from 'next/server';
import { execute } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const { migration } = await request.json();

    // Only allow specific migrations
    const allowedMigrations = ['003_v21_spec_columns'];

    if (!migration || !allowedMigrations.includes(migration)) {
      return NextResponse.json(
        { success: false, error: `Invalid migration. Allowed: ${allowedMigrations.join(', ')}` },
        { status: 400 }
      );
    }

    console.log(`Running migration: ${migration}`);

    if (migration === '003_v21_spec_columns') {
      // Add V2.1 spec change columns
      await execute(`
        ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS technical_impact TEXT
      `);
      await execute(`
        ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS implementation_notes TEXT
      `);
      await execute(`
        ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS change_category TEXT
      `);
      await execute(`
        CREATE INDEX IF NOT EXISTS idx_spec_changes_category ON spec_changes(change_category)
      `);
    }

    return NextResponse.json({
      success: true,
      message: `Migration ${migration} applied successfully`,
    });
  } catch (error) {
    console.error('Migration error:', error);
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}

// GET - List available migrations
export async function GET() {
  return NextResponse.json({
    success: true,
    available_migrations: [
      { name: '003_v21_spec_columns', description: 'Add V2.1 spec change columns (technical_impact, implementation_notes, change_category)' }
    ]
  });
}
