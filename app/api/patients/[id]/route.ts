/**
 * GET /api/patients/[id]
 * Get patient details with visits and rejections
 */

import { NextRequest, NextResponse } from 'next/server';
import { patientQueries, visitQueries, rejectionQueueQueries } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const patientId = parseInt(id, 10);

    if (Number.isNaN(patientId)) {
      return NextResponse.json(
        { error: 'Invalid patient ID' },
        { status: 400 }
      );
    }

    // Get patient
    const patient = await patientQueries.getById(patientId);

    if (!patient) {
      return NextResponse.json(
        { error: 'Patient not found' },
        { status: 404 }
      );
    }

    // Get visits
    const visits = await visitQueries.getByPatientId(patientId);

    // Get rejections for this patient
    let rejections: unknown[] = [];
    try {
      rejections = await rejectionQueueQueries.getByPatientId(patientId) as unknown[];
    } catch {
      // Rejections table may not have data yet
      console.log('No rejections found for patient:', patientId);
    }

    return NextResponse.json({
      success: true,
      patient,
      visits,
      rejections,
    });
  } catch (error) {
    console.error('Error fetching patient:', error);
    return NextResponse.json(
      { error: 'Failed to fetch patient data', details: String(error) },
      { status: 500 }
    );
  }
}
