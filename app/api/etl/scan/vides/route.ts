/**
 * POST /api/etl/scan/vides
 *
 * VIDES-specific assessment scan — completely separate from the ADT ETL scan
 * (/api/etl/scan) which queries change_log for A01/A03/A08 HL7 message types.
 *
 * This endpoint queries the patients table for VIDES-eligible records (those
 * with a date_of_birth) and classifies each by age into the three WaMS
 * assessment types: adult (≥18), child (3–17), infant (<3).
 *
 * As the Mirth ingest pipeline matures, this will also scan
 * vides_adult_assessments, vides_child_assessments, and
 * vides_infant_assessments for records with status = 'pending'.
 */

import { NextResponse } from 'next/server';
import { query, isDatabaseAvailable } from '@/lib/db';

function getAssessmentType(dob: string): 'adult' | 'child' | 'infant' {
  const age = Math.floor(
    (Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000)
  );
  if (age < 3)  return 'infant';
  if (age < 18) return 'child';
  return 'adult';
}

export async function POST() {
  const startTime = Date.now();

  const dbAvailable = await isDatabaseAvailable();

  if (!dbAvailable) {
    // Demo mode — return small plausible set
    return NextResponse.json({
      success: true,
      recordsDetected: 4,
      adultCount: 2,
      childCount: 2,
      infantCount: 0,
      durationMs: Date.now() - startTime,
      message: 'Demo mode: 4 VIDES assessments pending (2 Adult, 2 Child, 0 Infant)',
      demoMode: true,
      scanDetails: {
        tablesScanned: 1,
        tables: [
          { table: 'patients', query: 'SELECT WHERE date_of_birth IS NOT NULL', records: 4, changes: 4, duration: 120 },
        ],
        changedRecords: [
          { id: 1, type: 'adult', reason: 'ETL_SCAN: Demo PersonA — pending VIDES submission' },
          { id: 2, type: 'child', reason: 'ETL_SCAN: Demo PersonB — pending VIDES submission' },
          { id: 3, type: 'adult', reason: 'ETL_SCAN: Demo PersonC — pending VIDES submission' },
          { id: 4, type: 'child', reason: 'ETL_SCAN: Demo PersonD — pending VIDES submission' },
        ],
      },
    });
  }

  try {
    // Query VIDES-eligible patients (have DOB, required for assessment type routing)
    const patients = await query<{
      id: number;
      consumer_id: string;
      first_name: string;
      last_name: string;
      date_of_birth: string;
    }>(
      `SELECT id, consumer_id, first_name, last_name, date_of_birth
       FROM patients
       WHERE date_of_birth IS NOT NULL
       ORDER BY id DESC
       LIMIT 100`
    );

    let adultCount  = 0;
    let childCount  = 0;
    let infantCount = 0;

    const changedRecords: Array<{ id: number; type: string; reason: string }> = [];

    for (const p of patients) {
      const type = getAssessmentType(p.date_of_birth);
      switch (type) {
        case 'adult':  adultCount++;  break;
        case 'child':  childCount++;  break;
        case 'infant': infantCount++; break;
      }
      changedRecords.push({
        id: p.id,
        type,
        reason: `ETL_SCAN: ${p.first_name} ${p.last_name} (${p.consumer_id})`,
      });
    }

    const total = patients.length;
    const durationMs = Date.now() - startTime;

    const typeParts: string[] = [];
    if (adultCount  > 0) typeParts.push(`${adultCount} Adult`);
    if (childCount  > 0) typeParts.push(`${childCount} Child`);
    if (infantCount > 0) typeParts.push(`${infantCount} Infant`);
    const typeLabel = typeParts.join(', ') || 'none';

    return NextResponse.json({
      success: true,
      recordsDetected: total,
      adultCount,
      childCount,
      infantCount,
      durationMs,
      message: total > 0
        ? `Total pending: ${total} records (${typeLabel})`
        : 'No VIDES-eligible patients found',
      demoMode: false,
      scanDetails: {
        tablesScanned: 1,
        tables: [
          {
            table: 'patients',
            query: 'SELECT WHERE date_of_birth IS NOT NULL',
            records: total,
            changes: total,
            duration: durationMs,
          },
        ],
        changedRecords,
      },
    });
  } catch (error) {
    console.error('[VIDES scan] error:', error);
    return NextResponse.json(
      { success: false, error: 'VIDES scan failed', details: String(error) },
      { status: 500 }
    );
  }
}
