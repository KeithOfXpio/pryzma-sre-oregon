/**
 * POST /api/admin/seed-vides
 *
 * Resets VIDES assessment tables to a clean state containing exactly the
 * four DBHDS UAT test clients. Safe to call repeatedly — truncates first,
 * then inserts.
 *
 * ADT HL7 tables (patients, patient_visits, zaa_segments, batches, etc.)
 * are NOT touched. The four test patients must already exist in the
 * patients table (seeded via POST /api/admin/seed).
 *
 * Test clients (from DBHDS UAT test set):
 *   PersonA  consumer_id=2289804AF219121  DOB=1998-12-28  → Adult assessment
 *   PersonB  consumer_id=2340405AF211210  DOB=2014-03-14  → Child assessment
 *   PersonC  consumer_id=2950813AF210220  DOB=2005-09-25  → Adult assessment
 *   PersonD  consumer_id=1410261AF991200  DOB=2012-04-01  → Child assessment
 */

import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';

export async function POST() {
  try {
    // ── Resolve Fairfax customer ──────────────────────────────────────────────
    const customers = await query<{ id: number }>(
      `SELECT id FROM customers WHERE code = 'fairfax_csb' LIMIT 1`
    );
    const customerId = customers[0]?.id ?? 1;

    // ── Look up test patients by consumer_id (stable across re-seeds) ─────────
    const testConsumerIds = [
      '2289804AF219121', // PersonA — adult
      '2340405AF211210', // PersonB — child
      '2950813AF210220', // PersonC — adult
      '1410261AF991200', // PersonD — child
    ];

    const patients = await query<{
      id: number;
      consumer_id: string;
      date_of_birth: string;
    }>(
      `SELECT id, consumer_id, date_of_birth
       FROM patients
       WHERE consumer_id = ANY($1::text[])`,
      [testConsumerIds]
    );

    if (patients.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'No DBHDS test patients found. Run POST /api/admin/seed first to insert them.',
        },
        { status: 400 }
      );
    }

    // Classify each by age
    function getAssessmentType(dob: string): 'adult' | 'child' | 'infant' {
      const age = Math.floor(
        (Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000)
      );
      if (age < 3)  return 'infant';
      if (age < 18) return 'child';
      return 'adult';
    }

    const adults  = patients.filter(p => getAssessmentType(p.date_of_birth) === 'adult');
    const children = patients.filter(p => getAssessmentType(p.date_of_birth) === 'child');
    const infants  = patients.filter(p => getAssessmentType(p.date_of_birth) === 'infant');

    // ── Clear VIDES assessment tables (ADT tables untouched) ──────────────────
    await execute('TRUNCATE vides_adult_assessments  RESTART IDENTITY CASCADE');
    await execute('TRUNCATE vides_child_assessments  RESTART IDENTITY CASCADE');
    await execute('TRUNCATE vides_infant_assessments RESTART IDENTITY CASCADE');

    // ── Insert one stub record per patient into the correct table ─────────────
    // Stub = patient_id + customer_id + ingest_change_type='new'.
    // All assessment columns (opt_*) remain NULL — they will be populated when
    // Mirth ingests the record from NextGen. The pipeline generates valid q_*
    // values synthetically from the linked patient's DOB until real data arrives.
    // status = 'unprocessed' is the canonical ETL initial state (ingested, not yet
    // touched by pipeline). See docs/memory/design_etl_queue_and_status.md.
    const adultInserts  = adults.map(p =>
      execute(
        `INSERT INTO vides_adult_assessments (patient_id, customer_id, ingest_change_type, status)
         VALUES ($1, $2, 'new', 'unprocessed')`,
        [p.id, customerId]
      )
    );

    const childInserts = children.map(p =>
      execute(
        `INSERT INTO vides_child_assessments (patient_id, customer_id, ingest_change_type, status)
         VALUES ($1, $2, 'new', 'unprocessed')`,
        [p.id, customerId]
      )
    );

    const infantInserts = infants.map(p =>
      execute(
        `INSERT INTO vides_infant_assessments (patient_id, customer_id, ingest_change_type, status)
         VALUES ($1, $2, 'new', 'unprocessed')`,
        [p.id, customerId]
      )
    );

    await Promise.all([...adultInserts, ...childInserts, ...infantInserts]);

    // ── Summary ───────────────────────────────────────────────────────────────
    const summary = {
      adults:  adults.map(p => ({ patient_id: p.id, consumer_id: p.consumer_id })),
      children: children.map(p => ({ patient_id: p.id, consumer_id: p.consumer_id })),
      infants:  infants.map(p => ({ patient_id: p.id, consumer_id: p.consumer_id })),
    };

    const missing = testConsumerIds.filter(
      cid => !patients.find(p => p.consumer_id === cid)
    );

    return NextResponse.json({
      success: true,
      message: `VIDES tables reset. ${adults.length} adult, ${children.length} child, ${infants.length} infant assessment record(s) seeded.`,
      seeded: summary,
      missingPatients: missing.length > 0
        ? { warning: 'Some test patients were not found — run /api/admin/seed first', consumer_ids: missing }
        : null,
    });

  } catch (error) {
    console.error('[seed-vides] error:', error);
    return NextResponse.json(
      { success: false, error: 'VIDES seed failed', details: String(error) },
      { status: 500 }
    );
  }
}
