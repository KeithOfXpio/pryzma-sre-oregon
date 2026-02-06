// Run database migrations via API
// POST /api/admin/run-migration
import { NextRequest, NextResponse } from 'next/server';
import { execute } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const { migration } = await request.json();

    // Only allow specific migrations
    const allowedMigrations = ['003_v21_spec_columns', '004_zbb_columns'];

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

    if (migration === '004_zbb_columns') {
      // Add V2.1 ZBB Preadmission Screening columns
      const zbbColumns = [
        'zbb_screening_status', 'zbb_screening_date', 'zbb_screening_location',
        'zbb_screener_name', 'zbb_screener_credentials', 'zbb_presenting_problem',
        'zbb_mental_health_history', 'zbb_substance_use_history', 'zbb_medical_conditions',
        'zbb_current_medications', 'zbb_risk_assessment', 'zbb_risk_factors',
        'zbb_protective_factors', 'zbb_recommended_level', 'zbb_recommended_services',
        'zbb_disposition'
      ];
      for (const col of zbbColumns) {
        const dataType = col === 'zbb_screening_date' ? 'DATE' : 'TEXT';
        await execute(`ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS ${col} ${dataType}`);
      }
      await execute(`CREATE INDEX IF NOT EXISTS idx_zaa_zbb_screening_status ON zaa_segments(zbb_screening_status)`);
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
      { name: '003_v21_spec_columns', description: 'Add V2.1 spec change columns (technical_impact, implementation_notes, change_category)' },
      { name: '004_zbb_columns', description: 'Add V2.1 ZBB Preadmission Screening columns (16 new fields)' }
    ]
  });
}
