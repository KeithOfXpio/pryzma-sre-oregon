// Seed sample ZBB Preadmission Screening data for demo patients
import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';

export async function POST() {
  try {
    console.log('Seeding V2.1 ZBB Preadmission Screening data...');

    // Get all zaa_segments records
    const zaaRecords = await query('SELECT id, visit_id FROM zaa_segments ORDER BY id');

    if (zaaRecords.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No ZAA records found. Run the main seed first.' },
        { status: 404 }
      );
    }

    // Sample ZBB data variations for realistic demo
    const sampleZBBData = [
      {
        zbb_screening_status: 'C',
        zbb_screening_date: '2026-01-20',
        zbb_screening_location: 'FAIRFAX-CSB-01',
        zbb_screener_name: 'Smith^John^A^^^LCSW',
        zbb_screener_credentials: 'LCSW',
        zbb_presenting_problem: 'Anxiety and depression symptoms',
        zbb_mental_health_history: 'Prior outpatient treatment 2024',
        zbb_substance_use_history: 'Alcohol use disorder, in remission',
        zbb_medical_conditions: 'Hypertension, well controlled',
        zbb_current_medications: 'Lisinopril 10mg, Lexapro 10mg',
        zbb_risk_assessment: 'Low',
        zbb_risk_factors: 'Stress at work, limited social support',
        zbb_protective_factors: 'Employed, engaged in treatment',
        zbb_recommended_level: 'Outpatient',
        zbb_recommended_services: 'Individual therapy, medication management',
        zbb_disposition: 'A'
      },
      {
        zbb_screening_status: 'C',
        zbb_screening_date: '2026-01-22',
        zbb_screening_location: 'FAIRFAX-CSB-02',
        zbb_screener_name: 'Jones^Mary^B^^^LPC',
        zbb_screener_credentials: 'LPC',
        zbb_presenting_problem: 'Substance use - opioids',
        zbb_mental_health_history: 'No prior MH treatment',
        zbb_substance_use_history: 'Active opioid use disorder',
        zbb_medical_conditions: 'None reported',
        zbb_current_medications: 'None',
        zbb_risk_assessment: 'Moderate',
        zbb_risk_factors: 'Active substance use, recent job loss',
        zbb_protective_factors: 'Family support, motivated for treatment',
        zbb_recommended_level: 'Intensive Outpatient',
        zbb_recommended_services: 'MAT evaluation, IOP groups, case management',
        zbb_disposition: 'A'
      },
      {
        zbb_screening_status: 'P',
        zbb_screening_date: '2026-01-24',
        zbb_screening_location: 'FAIRFAX-CSB-01',
        zbb_screener_name: 'Williams^Sarah^C^^^LCSW',
        zbb_screener_credentials: 'LCSW',
        zbb_presenting_problem: 'Depression with SI',
        zbb_mental_health_history: 'Multiple hospitalizations',
        zbb_substance_use_history: 'Cannabis use',
        zbb_medical_conditions: 'Diabetes Type 2',
        zbb_current_medications: 'Metformin 500mg BID',
        zbb_risk_assessment: 'High',
        zbb_risk_factors: 'SI ideation, prior attempts, limited support',
        zbb_protective_factors: 'Future oriented, willing to contract safety',
        zbb_recommended_level: 'Crisis Stabilization',
        zbb_recommended_services: 'CSU evaluation, psychiatric consult',
        zbb_disposition: 'R'
      },
      {
        zbb_screening_status: 'C',
        zbb_screening_date: '2026-01-23',
        zbb_screening_location: 'FAIRFAX-CSB-03',
        zbb_screener_name: 'Brown^David^E^^^LMFT',
        zbb_screener_credentials: 'LMFT',
        zbb_presenting_problem: 'Family conflict, marital issues',
        zbb_mental_health_history: 'Couples therapy 2023',
        zbb_substance_use_history: 'Social drinking only',
        zbb_medical_conditions: 'None',
        zbb_current_medications: 'None',
        zbb_risk_assessment: 'Low',
        zbb_risk_factors: 'Marital stress',
        zbb_protective_factors: 'Employed, children, motivated',
        zbb_recommended_level: 'Outpatient',
        zbb_recommended_services: 'Family therapy, individual therapy',
        zbb_disposition: 'A'
      },
      {
        zbb_screening_status: 'C',
        zbb_screening_date: '2026-01-21',
        zbb_screening_location: 'FAIRFAX-CSB-02',
        zbb_screener_name: 'Garcia^Maria^F^^^LCSW',
        zbb_screener_credentials: 'LCSW',
        zbb_presenting_problem: 'Bipolar disorder stabilization',
        zbb_mental_health_history: 'Diagnosed bipolar I, multiple episodes',
        zbb_substance_use_history: 'None',
        zbb_medical_conditions: 'Hypothyroidism',
        zbb_current_medications: 'Lithium 600mg, Synthroid 50mcg',
        zbb_risk_assessment: 'Moderate',
        zbb_risk_factors: 'Medication non-compliance history',
        zbb_protective_factors: 'Insight into illness, supportive family',
        zbb_recommended_level: 'Partial Hospitalization',
        zbb_recommended_services: 'PHP program, med management, peer support',
        zbb_disposition: 'A'
      }
    ];

    let updatedCount = 0;
    for (let i = 0; i < zaaRecords.length; i++) {
      const record = zaaRecords[i];
      const sampleData = sampleZBBData[i % sampleZBBData.length];

      await execute(`
        UPDATE zaa_segments SET
          zbb_screening_status = $1,
          zbb_screening_date = $2,
          zbb_screening_location = $3,
          zbb_screener_name = $4,
          zbb_screener_credentials = $5,
          zbb_presenting_problem = $6,
          zbb_mental_health_history = $7,
          zbb_substance_use_history = $8,
          zbb_medical_conditions = $9,
          zbb_current_medications = $10,
          zbb_risk_assessment = $11,
          zbb_risk_factors = $12,
          zbb_protective_factors = $13,
          zbb_recommended_level = $14,
          zbb_recommended_services = $15,
          zbb_disposition = $16
        WHERE id = $17
      `, [
        sampleData.zbb_screening_status,
        sampleData.zbb_screening_date,
        sampleData.zbb_screening_location,
        sampleData.zbb_screener_name,
        sampleData.zbb_screener_credentials,
        sampleData.zbb_presenting_problem,
        sampleData.zbb_mental_health_history,
        sampleData.zbb_substance_use_history,
        sampleData.zbb_medical_conditions,
        sampleData.zbb_current_medications,
        sampleData.zbb_risk_assessment,
        sampleData.zbb_risk_factors,
        sampleData.zbb_protective_factors,
        sampleData.zbb_recommended_level,
        sampleData.zbb_recommended_services,
        sampleData.zbb_disposition,
        record.id
      ]);
      updatedCount++;
    }

    return NextResponse.json({
      success: true,
      message: 'V2.1 ZBB Preadmission Screening data seeded successfully',
      data: {
        recordsUpdated: updatedCount,
      },
    });

  } catch (error) {
    console.error('Error seeding ZBB data:', error);
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}

// GET endpoint to check ZBB data status
export async function GET() {
  try {
    const result = await query(`
      SELECT COUNT(*) as total,
             COUNT(zbb_screening_status) as with_zbb_data
      FROM zaa_segments
    `);

    return NextResponse.json({
      success: true,
      data: {
        totalRecords: parseInt(result[0]?.total || '0', 10),
        recordsWithZBBData: parseInt(result[0]?.with_zbb_data || '0', 10),
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}
