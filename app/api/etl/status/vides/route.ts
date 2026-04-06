/**
 * GET /api/etl/status/vides
 * Returns VIDES assessment ETL status — pending assessments and last scan info.
 *
 * Separate from ADT ETL status (/api/etl/status) because VIDES assessments
 * come from different source tables and have different type breakdowns
 * (adult/child/infant vs A01/A03/A08).
 *
 * Uses sample data until VIDES assessment tables are migrated.
 */

import { NextResponse } from 'next/server';

export async function GET() {
  // Sample data — will be replaced with real queries once
  // vides_adult_assessments, vides_child_assessments, vides_infant_assessments
  // tables are migrated.
  const now = new Date();

  return NextResponse.json({
    lastScan: now.toISOString(),
    assessmentsDetected: 14,
    adultCount: 8,
    childCount: 4,
    infantCount: 2,
    pendingAssessments: 14,
    syncDurationMs: 312,
    sampleData: true,
  });
}
