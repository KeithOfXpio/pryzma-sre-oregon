/**
 * GET /api/etl/patients
 * Lists patients with their visit information for the NextGen simulation
 */

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET() {
  try {
    // Get patients with their most recent visit
    const patients = await query(`
      SELECT
        p.id,
        p.consumer_id,
        p.first_name,
        p.last_name,
        p.middle_name,
        p.date_of_birth,
        p.gender_code,
        p.street_address,
        p.city,
        p.state,
        p.zip_code,
        p.phone,
        p.updated_at,
        v.id as visit_id,
        v.visit_number,
        v.admission_date,
        v.discharge_date,
        v.message_type,
        v.last_submitted_at,
        v.last_submitted_type
      FROM patients p
      LEFT JOIN patient_visits v ON v.patient_id = p.id
      ORDER BY p.updated_at DESC NULLS LAST, p.id DESC
    `);

    // Transform to include visit as nested object
    const transformedPatients = patients.map((row) => ({
      id: row.id,
      consumer_id: row.consumer_id,
      first_name: row.first_name,
      last_name: row.last_name,
      middle_name: row.middle_name,
      date_of_birth: row.date_of_birth,
      gender_code: row.gender_code,
      street_address: row.street_address,
      city: row.city,
      state: row.state,
      zip_code: row.zip_code,
      phone: row.phone,
      updated_at: row.updated_at,
      visit: row.visit_id ? {
        id: row.visit_id,
        visit_number: row.visit_number,
        admission_date: row.admission_date,
        discharge_date: row.discharge_date,
        message_type: row.message_type,
        last_submitted_at: row.last_submitted_at,
        last_submitted_type: row.last_submitted_type,
      } : null,
    }));

    return NextResponse.json({ patients: transformedPatients });
  } catch (error) {
    console.error('Failed to load patients:', error);
    return NextResponse.json(
      { error: 'Failed to load patients' },
      { status: 500 }
    );
  }
}
