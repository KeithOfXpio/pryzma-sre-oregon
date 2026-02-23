// Seed sample ZBB Preadmission Screening data for demo patients
// Uses correct V2.1 spec field names and lookup codes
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

    // Sample ZBB data using correct V2.1 field names and lookup codes
    // lkpReferral (ZBB.3), lkpAgency (ZBB.4/5), lkpYESNO (ZBB.6/7/10/11/15),
    // lkpECO (ZBB.8): 01A/02A/03A, lkpDisposition (ZBB.9): 01A/02A (~ multiselect),
    // lkpSymptoms (ZBB.14): 01A/02A (~ multiselect), ZBB.16: A/C/D
    const sampleZBBData = [
      {
        zbb_screening_date: '2026-01-20',
        zbb_screening_location: 'Fairfax CSB Main Office',
        zbb_referral_source: '01A',             // lkpReferral
        zbb_evaluating_csb: '23A',              // lkpAgency (Fairfax)
        zbb_csb_of_residence: '23A',            // lkpAgency
        zbb_csb_contacted: '01A',               // lkpYESNO Yes
        zbb_reach_contacted: '02A',             // lkpYESNO No
        zbb_eco: '01A',                         // lkpECO - No ECO
        zbb_disposition: '01A',                  // lkpDisposition - Release
        zbb_currently_in_treatment: '01A',       // Yes
        zbb_history_of_treatment: '01A',         // Yes
        zbb_prescreener_diagnosis: 'F32.1',      // ICD-10
        zbb_prescreener_diagnosis_type: 'P',     // Provisional
        zbb_symptoms: '01A~02A',                 // lkpSymptoms multiselect
        zbb_capacity: '01A',                     // Yes
        zbb_preadmission_transaction_type: 'A',  // Add
      },
      {
        zbb_screening_date: '2026-01-22',
        zbb_screening_location: 'Fairfax CSB South County',
        zbb_referral_source: '02A',
        zbb_evaluating_csb: '23A',
        zbb_csb_of_residence: '23A',
        zbb_csb_contacted: '01A',
        zbb_reach_contacted: '01A',
        zbb_eco: '02A',                         // Magistrate Issued
        zbb_disposition: '02A',                  // Referral
        zbb_currently_in_treatment: '02A',       // No
        zbb_history_of_treatment: '02A',         // No
        zbb_prescreener_diagnosis: 'F11.20',     // ICD-10 Opioid use disorder
        zbb_prescreener_diagnosis_type: 'P',
        zbb_symptoms: '01A',
        zbb_capacity: '01A',
        zbb_preadmission_transaction_type: 'A',
      },
      {
        zbb_screening_date: '2026-01-24',
        zbb_screening_location: 'Fairfax CSB Emergency Services',
        zbb_referral_source: '03A',
        zbb_evaluating_csb: '23A',
        zbb_csb_of_residence: '23A',
        zbb_csb_contacted: '01A',
        zbb_reach_contacted: '01A',
        zbb_eco: '03A',                         // Law Enforcement Initiated
        zbb_disposition: '01A~02A',              // multiselect: Release + Referral
        zbb_currently_in_treatment: '01A',
        zbb_history_of_treatment: '01A',
        zbb_prescreener_diagnosis: 'F31.9',      // Bipolar
        zbb_prescreener_diagnosis_type: 'H',     // Historical
        zbb_symptoms: '02A',
        zbb_capacity: '02A',                     // No
        zbb_preadmission_transaction_type: 'A',
      },
      {
        zbb_screening_date: '2026-01-23',
        zbb_screening_location: 'Fairfax CSB Merrifield Center',
        zbb_referral_source: '01A',
        zbb_evaluating_csb: '23A',
        zbb_csb_of_residence: '23A',
        zbb_csb_contacted: '02A',
        zbb_reach_contacted: '02A',
        zbb_eco: '01A',
        zbb_disposition: '01A',
        zbb_currently_in_treatment: '02A',
        zbb_history_of_treatment: '01A',
        zbb_prescreener_diagnosis: 'F41.1',      // GAD
        zbb_prescreener_diagnosis_type: 'P',
        zbb_symptoms: '01A',
        zbb_capacity: '01A',
        zbb_preadmission_transaction_type: 'A',
      },
      {
        zbb_screening_date: '2026-01-21',
        zbb_screening_location: 'Fairfax CSB Main Office',
        zbb_referral_source: '02A',
        zbb_evaluating_csb: '23A',
        zbb_csb_of_residence: '23A',
        zbb_csb_contacted: '01A',
        zbb_reach_contacted: '02A',
        zbb_eco: '01A',
        zbb_disposition: '02A',
        zbb_currently_in_treatment: '01A',
        zbb_history_of_treatment: '01A',
        zbb_prescreener_diagnosis: 'F31.10',
        zbb_prescreener_diagnosis_type: 'H',
        zbb_symptoms: '01A~02A',
        zbb_capacity: '01A',
        zbb_preadmission_transaction_type: 'A',
      }
    ];

    let updatedCount = 0;
    for (let i = 0; i < zaaRecords.length; i++) {
      const record = zaaRecords[i];
      const sampleData = sampleZBBData[i % sampleZBBData.length];

      await execute(`
        UPDATE zaa_segments SET
          zbb_screening_date = $1,
          zbb_screening_location = $2,
          zbb_referral_source = $3,
          zbb_evaluating_csb = $4,
          zbb_csb_of_residence = $5,
          zbb_csb_contacted = $6,
          zbb_reach_contacted = $7,
          zbb_eco = $8,
          zbb_disposition = $9,
          zbb_currently_in_treatment = $10,
          zbb_history_of_treatment = $11,
          zbb_prescreener_diagnosis = $12,
          zbb_prescreener_diagnosis_type = $13,
          zbb_symptoms = $14,
          zbb_capacity = $15,
          zbb_preadmission_transaction_type = $16
        WHERE id = $17
      `, [
        sampleData.zbb_screening_date,
        sampleData.zbb_screening_location,
        sampleData.zbb_referral_source,
        sampleData.zbb_evaluating_csb,
        sampleData.zbb_csb_of_residence,
        sampleData.zbb_csb_contacted,
        sampleData.zbb_reach_contacted,
        sampleData.zbb_eco,
        sampleData.zbb_disposition,
        sampleData.zbb_currently_in_treatment,
        sampleData.zbb_history_of_treatment,
        sampleData.zbb_prescreener_diagnosis,
        sampleData.zbb_prescreener_diagnosis_type,
        sampleData.zbb_symptoms,
        sampleData.zbb_capacity,
        sampleData.zbb_preadmission_transaction_type,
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
             COUNT(zbb_screening_date) as with_zbb_data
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
