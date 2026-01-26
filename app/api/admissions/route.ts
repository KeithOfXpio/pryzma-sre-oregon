// Pryzma SRE POC Demo - Admissions API
import { NextRequest, NextResponse } from 'next/server';
import db, {
  patientQueries,
  visitQueries,
  zaaQueries,
  diagnosisQueries,
  insuranceQueries,
  runTransaction,
} from '@/lib/db';

// Form data interfaces
interface DiagnosisFormData {
  diagnosis_code: string;
  diagnosis_description?: string;
  diagnosis_start_date?: string;
  diagnosis_end_date?: string;
  diagnosis_type?: string;
}

interface InsuranceFormData {
  plan_id?: string;
  company_id?: string;
  insurance_type?: string;
  medicaid_number?: string;
}

// GET /api/admissions - List all admissions or get single patient details
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const patientId = searchParams.get('id');

    // If id is provided, return single patient with all details
    if (patientId) {
      const patient = db.prepare(`SELECT * FROM patients WHERE id = ?`).get(patientId);
      if (!patient) {
        return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
      }

      // Get latest visit for this patient
      const visit = db.prepare(`
        SELECT * FROM patient_visits
        WHERE patient_id = ?
        ORDER BY created_at DESC
        LIMIT 1
      `).get(patientId);

      // Get ZAA segment
      const zaa = visit ? db.prepare(`
        SELECT * FROM zaa_segments
        WHERE patient_id = ? AND visit_id = ?
      `).get(patientId, (visit as { id: number }).id) : null;

      // Get diagnoses
      const diagnoses = visit ? db.prepare(`
        SELECT * FROM diagnoses
        WHERE patient_id = ? AND visit_id = ?
        ORDER BY set_id
      `).all(patientId, (visit as { id: number }).id) : [];

      // Get insurances
      const insurances = db.prepare(`
        SELECT * FROM insurances
        WHERE patient_id = ?
        ORDER BY set_id
      `).all(patientId);

      return NextResponse.json({
        patient,
        visit,
        zaa,
        diagnoses,
        insurances,
      });
    }

    // Otherwise, return list of patients
    const limit = parseInt(searchParams.get('limit') || '100');
    const offset = parseInt(searchParams.get('offset') || '0');

    // Get patients with their latest visit message type
    const patients = db.prepare(`
      SELECT
        p.id,
        p.consumer_id,
        p.first_name,
        p.last_name,
        p.date_of_birth,
        COALESCE(
          (SELECT v.message_type FROM patient_visits v
           WHERE v.patient_id = p.id
           ORDER BY v.created_at DESC LIMIT 1),
          'A01'
        ) as message_type
      FROM patients p
      ORDER BY p.last_name, p.first_name
      LIMIT ? OFFSET ?
    `).all(limit, offset);

    // Also get admissions with full visit data
    const admissions = db.prepare(`
      SELECT
        v.id as visit_id,
        v.visit_number,
        v.patient_class,
        v.referral_source_code,
        v.admission_date,
        v.discharge_date,
        v.discharge_status,
        v.message_type,
        v.created_at as visit_created_at,
        p.id as patient_id,
        p.consumer_id,
        p.first_name,
        p.last_name,
        p.middle_name,
        p.date_of_birth,
        p.gender_code,
        p.race_code,
        p.hispanic_origin_code
      FROM patient_visits v
      JOIN patients p ON v.patient_id = p.id
      ORDER BY v.created_at DESC
      LIMIT ? OFFSET ?
    `).all(limit, offset);

    const total = db.prepare(`SELECT COUNT(*) as count FROM patients`).get() as { count: number };

    return NextResponse.json({
      patients,
      admissions,
      total: total.count,
      limit,
      offset,
    });
  } catch (error) {
    console.error('Error fetching admissions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch admissions' },
      { status: 500 }
    );
  }
}

// POST /api/admissions - Create new admission
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();

    const result = runTransaction(() => {
      // 1. Insert or update patient
      let patientId: number;
      const existingPatient = patientQueries.getByConsumerId.get(data.consumer_id) as { id: number } | undefined;

      if (existingPatient) {
        patientQueries.update.run({
          id: existingPatient.id,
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
        patientId = existingPatient.id;
      } else {
        const insertResult = patientQueries.insert.run({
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
        patientId = Number(insertResult.lastInsertRowid);
      }

      // 2. Insert visit
      const visitResult = visitQueries.insert.run({
        patient_id: patientId,
        visit_number: data.visit_number,
        patient_class: data.patient_class || 'O',
        referral_source_code: data.referral_source_code || null,
        admission_date: data.admission_date,
        discharge_date: data.discharge_date || null,
        discharge_status: data.discharge_status || null,
        message_type: data.message_type || 'A01',
      });
      const visitId = Number(visitResult.lastInsertRowid);

      // 3. Insert ZAA segment
      zaaQueries.insert.run({
        patient_id: patientId,
        visit_id: visitId,
        type_of_residence: data.type_of_residence || null,
        school_attendance: data.school_attendance || null,
        education_level: data.education_level || null,
        employment_status: data.employment_status || null,
        prior_episodes: data.prior_episodes || null,
        drug_type_primary: data.drug_type_primary || null,
        method_primary: data.method_primary || null,
        frequency_primary: data.frequency_primary || null,
        age_first_use_primary: data.age_first_use_primary || null,
        drug_type_secondary: data.drug_type_secondary || null,
        method_secondary: data.method_secondary || null,
        frequency_secondary: data.frequency_secondary || null,
        age_first_use_secondary: data.age_first_use_secondary || null,
        drug_type_tertiary: data.drug_type_tertiary || null,
        method_tertiary: data.method_tertiary || null,
        frequency_tertiary: data.frequency_tertiary || null,
        age_first_use_tertiary: data.age_first_use_tertiary || null,
        pregnant_status: data.pregnant_status || null,
        gender_identity: data.gender_identity || null,
        smi_sed_status: data.smi_sed_status || null,
        independent_living_status: data.independent_living_status || null,
        first_available_appointment: data.first_available_appointment || null,
        system_transaction_type: data.system_transaction_type || 'A',
      });

      // 4. Insert diagnoses
      if (data.diagnoses && Array.isArray(data.diagnoses)) {
        data.diagnoses.forEach((dx: DiagnosisFormData, index: number) => {
          if (dx.diagnosis_code) {
            diagnosisQueries.insert.run({
              patient_id: patientId,
              visit_id: visitId,
              set_id: index + 1,
              diagnosis_code: dx.diagnosis_code,
              diagnosis_description: dx.diagnosis_description || null,
              diagnosis_start_date: dx.diagnosis_start_date || null,
              diagnosis_end_date: dx.diagnosis_end_date || null,
              diagnosis_type: dx.diagnosis_type || 'A',
            });
          }
        });
      }

      // 5. Insert insurances
      if (data.insurances && Array.isArray(data.insurances)) {
        // First delete existing insurances for this patient
        insuranceQueries.deleteByPatientId.run(patientId);

        data.insurances.forEach((ins: InsuranceFormData, index: number) => {
          if (ins.plan_id || ins.company_id) {
            insuranceQueries.insert.run({
              patient_id: patientId,
              set_id: index + 1,
              plan_id: ins.plan_id || '',
              company_id: ins.company_id || '',
              insurance_type: ins.insurance_type || null,
              medicaid_number: ins.medicaid_number || null,
            });
          }
        });
      }

      return { patientId, visitId };
    });

    return NextResponse.json({
      success: true,
      message: 'Admission created successfully',
      patientId: result.patientId,
      visitId: result.visitId,
    });
  } catch (error) {
    console.error('Error creating admission:', error);
    return NextResponse.json(
      { error: 'Failed to create admission', details: String(error) },
      { status: 500 }
    );
  }
}
