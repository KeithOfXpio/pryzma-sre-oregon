// Patients API - List and create patients
import { NextRequest, NextResponse } from 'next/server';
import { patientQueries } from '@/lib/db';

// GET /api/patients - List all patients
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const consumerId = searchParams.get('consumer_id');
    const search = searchParams.get('search');

    let patients;

    if (consumerId) {
      // Look up specific patient by consumer ID
      const patient = await patientQueries.getByConsumerId(consumerId);
      patients = patient ? [patient] : [];
    } else {
      // Get all patients
      patients = await patientQueries.getAll();
    }

    // Filter by search term if provided
    if (search && patients.length > 0) {
      const searchLower = search.toLowerCase();
      patients = patients.filter((p: {
        first_name?: string;
        last_name?: string;
        consumer_id?: string;
      }) =>
        (p.first_name && p.first_name.toLowerCase().includes(searchLower)) ||
        (p.last_name && p.last_name.toLowerCase().includes(searchLower)) ||
        (p.consumer_id && p.consumer_id.toLowerCase().includes(searchLower))
      );
    }

    return NextResponse.json({
      success: true,
      data: patients,
      total: patients.length,
    });
  } catch (error) {
    console.error('Error fetching patients:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch patients' },
      { status: 500 }
    );
  }
}

// POST /api/patients - Create a new patient
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();

    // Validate required fields
    if (!data.consumer_id || !data.first_name || !data.last_name) {
      return NextResponse.json(
        { success: false, error: 'consumer_id, first_name, and last_name are required' },
        { status: 400 }
      );
    }

    // Check if patient already exists
    const existing = await patientQueries.getByConsumerId(data.consumer_id);
    if (existing) {
      return NextResponse.json(
        { success: false, error: 'Patient with this consumer_id already exists' },
        { status: 409 }
      );
    }

    const result = await patientQueries.insert({
      consumer_id: data.consumer_id,
      first_name: data.first_name,
      last_name: data.last_name,
      middle_name: data.middle_name || null,
      date_of_birth: data.date_of_birth || null,
      gender_code: data.gender_code || null,
      race_code: data.race_code || null,
      hispanic_origin_code: data.hispanic_origin_code || null,
      military_status: data.military_status || null,
      ssn: data.ssn || null,
      street_address: data.street_address || null,
      city: data.city || null,
      state: data.state || null,
      zip_code: data.zip_code || null,
      county_fips: data.county_fips || null,
      phone: data.phone || null,
      email: data.email || null,
    });

    return NextResponse.json({
      success: true,
      data: { id: result?.id },
      message: 'Patient created successfully',
    });
  } catch (error) {
    console.error('Error creating patient:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create patient' },
      { status: 500 }
    );
  }
}
