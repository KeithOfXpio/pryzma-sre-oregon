/**
 * VIDES Notify Users API
 *
 * PIPELINE ROLE: NOTIFICATION — pushes NextGen tasks to clinicians for
 * patients with queued VIDES assessments that have missing identifiers
 * (Medicaid ID, SSN, WaMS Person ID).
 *
 * This is the VIDES equivalent of the ADT notify-users flow. It uses the
 * same NextGen Tasking API (/users/{userId}/tasks) to create data correction
 * tasks. See CLAUDE.md §2 NextGen EHR Integration for endpoint details.
 *
 * POST — Create NextGen tasks for all patients with identifier gaps
 */
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body       = await request.json().catch(() => ({}));
    const customerId = Number(body?.customer_id) || 1;

    // TODO: wire up to NextGen Task API (same as ADT notify flow)
    // 1. Query vides_queue JOIN patients WHERE released_at IS NULL
    //    AND (medicaid IS NULL AND ssn IS NULL AND wams_person_id IS NULL)
    // 2. For each patient, call POST /users/{ng_user_id}/tasks with
    //    Subject: "VIDES Assessment: Missing WaMS Identifier for {patient_name}"
    //    Description: list which identifiers are missing
    //    ItemType: "State Reporting"
    // 3. Record in nextgen_tasks table
    // 4. Return count of notifications sent

    return NextResponse.json({
      success: true,
      notified: 0,
      message: 'Notify Users is not yet connected to the NextGen task API.',
    });
  } catch (error) {
    console.error('VIDES notify POST error:', error);
    return NextResponse.json(
      { error: 'Failed to send notifications', details: String(error) },
      { status: 500 }
    );
  }
}
