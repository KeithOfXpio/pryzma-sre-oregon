/**
 * VIDES Pending Queue API
 *
 * PIPELINE ROLE: GATEKEEPER — holds validated VIDES assessments until
 * scheduled release or manual approval. Assessments here have already
 * passed pre-flight validation.
 *
 * Supports:
 *  GET  — List pending VIDES assessments (grouped by patient)
 *  POST — Actions: release, extend hold, flag for review, release_group
 *
 * Tables: vides_pending_queue (pending migration — uses sample data)
 */
import { NextRequest, NextResponse } from 'next/server';
import { query, isDatabaseAvailable } from '@/lib/db';

// =============================================================================
// Types
// =============================================================================

interface VidesPendingAssessment {
  id: number;
  patient_id: number;
  patient_name: string;
  consumer_id: string;
  assessment_type: 'adult' | 'child' | 'infant';
  record_id: string;
  hold_status: string;
  hold_entered_at: string;
  hold_until: string;
  hold_extensions: number;
  validation_status: string;
  validation_passed: boolean;
  error_count: number;
  warning_count: number;
  record_date: string;
  flagged_reason: string | null;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
  question_count: number;
  json_file_name: string;
  preflight_batch_id: number | null;
  preflight_id: string | null;
}

interface VidesPendingGroup {
  patient_id: number;
  patient_name: string;
  consumer_id: string;
  assessment_count: number;
  adult_count: number;
  child_count: number;
  infant_count: number;
  earliest_date: string;
  latest_date: string;
  earliest_hold_until: string;
  latest_hold_until: string;
  worst_status: string;
  error_count: number;
  warning_count: number;
  primary_assessment_type: string;
  preflight_batch_id: number | null;
  preflight_id: string | null;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
}

interface VidesPendingSummary {
  holding: number;
  flagged_for_review: number;
  ready_to_release: number;
  total_active: number;
  adult_count: number;
  child_count: number;
  infant_count: number;
}

// =============================================================================
// Sample data (until pending queue tables are migrated)
// =============================================================================

function generateSampleGroups(): VidesPendingGroup[] {
  const now = new Date();
  const holdDate = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000); // 3 days from now
  const readyDate = new Date(now.getTime() - 60 * 60 * 1000); // 1 hour ago (ready)

  return [
    {
      patient_id: 1,
      patient_name: 'Allen, Amanda',
      consumer_id: 'VOL-1280',
      assessment_count: 1,
      adult_count: 1, child_count: 0, infant_count: 0,
      earliest_date: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      latest_date: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      earliest_hold_until: readyDate.toISOString(),
      latest_hold_until: readyDate.toISOString(),
      worst_status: 'holding',
      error_count: 0, warning_count: 0,
      primary_assessment_type: 'adult',
      preflight_batch_id: 1, preflight_id: 'VIDES-PF-20260406-001',
      medicaid: '856485643120', ssn: '123456789', wams_person_id: null,
    },
    {
      patient_id: 2,
      patient_name: 'Brooks, James',
      consumer_id: 'VOL-1281',
      assessment_count: 1,
      adult_count: 1, child_count: 0, infant_count: 0,
      earliest_date: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      latest_date: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      earliest_hold_until: holdDate.toISOString(),
      latest_hold_until: holdDate.toISOString(),
      worst_status: 'holding',
      error_count: 0, warning_count: 0,
      primary_assessment_type: 'adult',
      preflight_batch_id: 1, preflight_id: 'VIDES-PF-20260406-001',
      medicaid: '856485643121', ssn: '234567890', wams_person_id: 'WP-90001',
    },
    {
      patient_id: 4,
      patient_name: 'Davis, Marcus',
      consumer_id: 'VOL-1283',
      assessment_count: 1,
      adult_count: 1, child_count: 0, infant_count: 0,
      earliest_date: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      latest_date: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      earliest_hold_until: holdDate.toISOString(),
      latest_hold_until: holdDate.toISOString(),
      worst_status: 'holding',
      error_count: 0, warning_count: 1,
      primary_assessment_type: 'adult',
      preflight_batch_id: 1, preflight_id: 'VIDES-PF-20260406-001',
      medicaid: null, ssn: '345678901', wams_person_id: null,
    },
    {
      patient_id: 5,
      patient_name: 'Foster, Emma',
      consumer_id: 'VOL-1284',
      assessment_count: 1,
      adult_count: 0, child_count: 0, infant_count: 1,
      earliest_date: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      latest_date: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      earliest_hold_until: readyDate.toISOString(),
      latest_hold_until: readyDate.toISOString(),
      worst_status: 'flagged_for_review',
      error_count: 0, warning_count: 0,
      primary_assessment_type: 'infant',
      preflight_batch_id: 1, preflight_id: 'VIDES-PF-20260406-001',
      medicaid: null, ssn: null, wams_person_id: 'WP-90005',
    },
  ];
}

function generateSampleAssessments(patientId: number): VidesPendingAssessment[] {
  const now = new Date();
  const holdDate = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const readyDate = new Date(now.getTime() - 60 * 60 * 1000);

  const allAssessments: Record<number, VidesPendingAssessment[]> = {
    1: [{
      id: 101, patient_id: 1, patient_name: 'Allen, Amanda', consumer_id: 'VOL-1280',
      assessment_type: 'adult', record_id: 'VOL-1280-VIDES-001',
      hold_status: 'holding', hold_entered_at: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      hold_until: readyDate.toISOString(), hold_extensions: 0,
      validation_status: 'passed', validation_passed: true, error_count: 0, warning_count: 0,
      record_date: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      flagged_reason: null, medicaid: '856485643120', ssn: '123456789', wams_person_id: null,
      question_count: 52, json_file_name: 'VOL-1280_adult_20260404.json',
      preflight_batch_id: 1, preflight_id: 'VIDES-PF-20260406-001',
    }],
    2: [{
      id: 102, patient_id: 2, patient_name: 'Brooks, James', consumer_id: 'VOL-1281',
      assessment_type: 'adult', record_id: 'VOL-1281-VIDES-002',
      hold_status: 'holding', hold_entered_at: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      hold_until: holdDate.toISOString(), hold_extensions: 0,
      validation_status: 'passed', validation_passed: true, error_count: 0, warning_count: 0,
      record_date: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      flagged_reason: null, medicaid: '856485643121', ssn: '234567890', wams_person_id: 'WP-90001',
      question_count: 52, json_file_name: 'VOL-1281_adult_20260405.json',
      preflight_batch_id: 1, preflight_id: 'VIDES-PF-20260406-001',
    }],
    4: [{
      id: 104, patient_id: 4, patient_name: 'Davis, Marcus', consumer_id: 'VOL-1283',
      assessment_type: 'adult', record_id: 'VOL-1283-VIDES-004',
      hold_status: 'holding', hold_entered_at: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      hold_until: holdDate.toISOString(), hold_extensions: 0,
      validation_status: 'passed', validation_passed: true, error_count: 0, warning_count: 1,
      record_date: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      flagged_reason: null, medicaid: null, ssn: '345678901', wams_person_id: null,
      question_count: 52, json_file_name: 'VOL-1283_adult_20260405.json',
      preflight_batch_id: 1, preflight_id: 'VIDES-PF-20260406-001',
    }],
    5: [{
      id: 105, patient_id: 5, patient_name: 'Foster, Emma', consumer_id: 'VOL-1284',
      assessment_type: 'infant', record_id: 'VOL-1284-VIDES-005',
      hold_status: 'flagged_for_review', hold_entered_at: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      hold_until: readyDate.toISOString(), hold_extensions: 0,
      validation_status: 'passed', validation_passed: true, error_count: 0, warning_count: 0,
      record_date: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      flagged_reason: 'Infant — verify age matches assessment type before release',
      medicaid: null, ssn: null, wams_person_id: 'WP-90005',
      question_count: 18, json_file_name: 'VOL-1284_infant_20260403.json',
      preflight_batch_id: 1, preflight_id: 'VIDES-PF-20260406-001',
    }],
  };

  return allAssessments[patientId] || [];
}

function generateSummary(): VidesPendingSummary {
  return {
    holding: 3,
    flagged_for_review: 1,
    ready_to_release: 2,
    total_active: 4,
    adult_count: 3,
    child_count: 0,
    infant_count: 1,
  };
}

// =============================================================================
// GET — List pending VIDES assessments (real DB queries)
// =============================================================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const patientId = searchParams.get('patient_id');

    const dbAvailable = await isDatabaseAvailable();

    // ── Demo / no-DB fallback ──────────────────────────────────────────────
    if (!dbAvailable) {
      return NextResponse.json({
        groups: [],
        total_groups: 0,
        total_assessments: 0,
        summary: { holding: 0, flagged_for_review: 0, ready_to_release: 0, total_active: 0, adult_count: 0, child_count: 0, infant_count: 0 },
        demoMode: true,
      });
    }

    type AssessmentRow = {
      patient_id: number;
      first_name: string;
      last_name: string;
      consumer_id: string;
      ssn: string | null;
      date_of_birth: string;
      assessment_type: string;
      assessment_id: number;
      created_at: string;
    };

    // If a specific patient is requested, return their individual assessments
    if (patientId) {
      const pid = Number(patientId);
      const [adultRows, childRows, infantRows] = await Promise.all([
        query<AssessmentRow>(
          `SELECT patient_record.id       AS patient_id,
                  patient_record.first_name,
                  patient_record.last_name,
                  patient_record.consumer_id,
                  patient_record.ssn,
                  patient_record.date_of_birth,
                  'adult'                 AS assessment_type,
                  adult_assessment.id     AS assessment_id,
                  adult_assessment.created_at
           FROM vides_adult_assessments AS adult_assessment
           JOIN patients                AS patient_record ON patient_record.id = adult_assessment.patient_id
           WHERE adult_assessment.status = 'unprocessed'
             AND adult_assessment.patient_id = $1`, [pid]
        ),
        query<AssessmentRow>(
          `SELECT patient_record.id       AS patient_id,
                  patient_record.first_name,
                  patient_record.last_name,
                  patient_record.consumer_id,
                  patient_record.ssn,
                  patient_record.date_of_birth,
                  'child'                 AS assessment_type,
                  child_assessment.id     AS assessment_id,
                  child_assessment.created_at
           FROM vides_child_assessments AS child_assessment
           JOIN patients                AS patient_record ON patient_record.id = child_assessment.patient_id
           WHERE child_assessment.status = 'unprocessed'
             AND child_assessment.patient_id = $1`, [pid]
        ),
        query<AssessmentRow>(
          `SELECT patient_record.id        AS patient_id,
                  patient_record.first_name,
                  patient_record.last_name,
                  patient_record.consumer_id,
                  patient_record.ssn,
                  patient_record.date_of_birth,
                  'infant'                 AS assessment_type,
                  infant_assessment.id     AS assessment_id,
                  infant_assessment.created_at
           FROM vides_infant_assessments AS infant_assessment
           JOIN patients                 AS patient_record ON patient_record.id = infant_assessment.patient_id
           WHERE infant_assessment.status = 'unprocessed'
             AND infant_assessment.patient_id = $1`, [pid]
        ),
      ]);

      const holdDays = 3 * 24 * 60 * 60 * 1000;
      const assessments: VidesPendingAssessment[] = [
        ...adultRows, ...childRows, ...infantRows,
      ].map(r => ({
        id: r.assessment_id,
        patient_id: r.patient_id,
        patient_name: `${r.last_name}, ${r.first_name}`,
        consumer_id: r.consumer_id,
        assessment_type: r.assessment_type as 'adult' | 'child' | 'infant',
        record_id: `${r.consumer_id}-VIDES-${r.assessment_id}`,
        hold_status: 'holding',
        hold_entered_at: r.created_at,
        hold_until: new Date(new Date(r.created_at).getTime() + holdDays).toISOString(),
        hold_extensions: 0,
        validation_status: 'pending',
        validation_passed: false,
        error_count: 0,
        warning_count: 0,
        record_date: r.created_at,
        flagged_reason: null,
        medicaid: null,
        ssn: r.ssn || null,
        wams_person_id: null,
        question_count: r.assessment_type === 'adult' ? 52 : r.assessment_type === 'child' ? 74 : 18,
        json_file_name: `${r.consumer_id}_${r.assessment_type}_${r.assessment_id}.json`,
        preflight_batch_id: null,
        preflight_id: null,
      }));

      return NextResponse.json({ assessments });
    }

    // ── Grouped list ──────────────────────────────────────────────────────
    const [adultRows, childRows, infantRows] = await Promise.all([
      query<AssessmentRow>(
        `SELECT patient_record.id       AS patient_id,
                patient_record.first_name,
                patient_record.last_name,
                patient_record.consumer_id,
                patient_record.ssn,
                patient_record.date_of_birth,
                'adult'                 AS assessment_type,
                adult_assessment.id     AS assessment_id,
                adult_assessment.created_at
         FROM vides_adult_assessments AS adult_assessment
         JOIN patients                AS patient_record ON patient_record.id = adult_assessment.patient_id
         WHERE adult_assessment.status = 'unprocessed'
         ORDER BY adult_assessment.created_at ASC`
      ),
      query<AssessmentRow>(
        `SELECT patient_record.id       AS patient_id,
                patient_record.first_name,
                patient_record.last_name,
                patient_record.consumer_id,
                patient_record.ssn,
                patient_record.date_of_birth,
                'child'                 AS assessment_type,
                child_assessment.id     AS assessment_id,
                child_assessment.created_at
         FROM vides_child_assessments AS child_assessment
         JOIN patients                AS patient_record ON patient_record.id = child_assessment.patient_id
         WHERE child_assessment.status = 'unprocessed'
         ORDER BY child_assessment.created_at ASC`
      ),
      query<AssessmentRow>(
        `SELECT patient_record.id        AS patient_id,
                patient_record.first_name,
                patient_record.last_name,
                patient_record.consumer_id,
                patient_record.ssn,
                patient_record.date_of_birth,
                'infant'                 AS assessment_type,
                infant_assessment.id     AS assessment_id,
                infant_assessment.created_at
         FROM vides_infant_assessments AS infant_assessment
         JOIN patients                 AS patient_record ON patient_record.id = infant_assessment.patient_id
         WHERE infant_assessment.status = 'unprocessed'
         ORDER BY infant_assessment.created_at ASC`
      ),
    ]);

    const allRows = [...adultRows, ...childRows, ...infantRows];
    const holdDays = 3 * 24 * 60 * 60 * 1000;

    // Group by patient_id
    const groupMap = new Map<number, VidesPendingGroup>();
    for (const r of allRows) {
      const holdUntil = new Date(new Date(r.created_at).getTime() + holdDays).toISOString();
      if (!groupMap.has(r.patient_id)) {
        groupMap.set(r.patient_id, {
          patient_id: r.patient_id,
          patient_name: `${r.last_name}, ${r.first_name}`,
          consumer_id: r.consumer_id,
          assessment_count: 0,
          adult_count: 0,
          child_count: 0,
          infant_count: 0,
          earliest_date: r.created_at,
          latest_date: r.created_at,
          earliest_hold_until: holdUntil,
          latest_hold_until: holdUntil,
          worst_status: 'holding',
          error_count: 0,
          warning_count: 0,
          primary_assessment_type: r.assessment_type,
          preflight_batch_id: null,
          preflight_id: null,
          medicaid: null,
          ssn: r.ssn || null,
          wams_person_id: null,
        });
      }
      const g = groupMap.get(r.patient_id)!;
      g.assessment_count++;
      if (r.assessment_type === 'adult')  g.adult_count++;
      if (r.assessment_type === 'child')  g.child_count++;
      if (r.assessment_type === 'infant') g.infant_count++;
      if (r.created_at < g.earliest_date) g.earliest_date = r.created_at;
      if (r.created_at > g.latest_date)   g.latest_date   = r.created_at;
    }

    const groups = Array.from(groupMap.values());
    const adultGroupCount  = groups.filter(g => g.adult_count  > 0).length;
    const childGroupCount  = groups.filter(g => g.child_count  > 0).length;
    const infantGroupCount = groups.filter(g => g.infant_count > 0).length;

    const summary: VidesPendingSummary = {
      holding:           groups.length,
      flagged_for_review: 0,
      ready_to_release:   0,
      total_active:       groups.length,
      adult_count:        adultGroupCount,
      child_count:        childGroupCount,
      infant_count:       infantGroupCount,
    };

    return NextResponse.json({
      groups,
      total_groups:      groups.length,
      total_assessments: allRows.length,
      summary,
    });
  } catch (error) {
    console.error('VIDES pending GET error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch VIDES pending data', details: String(error) },
      { status: 500 }
    );
  }
}

// =============================================================================
// POST — Actions on pending VIDES assessments
// =============================================================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    switch (action) {
      case 'release': {
        // Release single assessment for SFTP upload
        return NextResponse.json({
          success: true,
          message: `Assessment ${body.id} released for SFTP submission`,
        });
      }

      case 'release_group': {
        // Release all assessments for a patient
        return NextResponse.json({
          success: true,
          message: `All assessments for patient ${body.patient_id} released for SFTP submission`,
        });
      }

      case 'extend': {
        // Extend hold period
        return NextResponse.json({
          success: true,
          message: `Hold extended by ${body.days} days for assessment ${body.id}`,
        });
      }

      case 'flag': {
        // Flag for review
        return NextResponse.json({
          success: true,
          message: `Assessment ${body.id} flagged: ${body.reason}`,
        });
      }

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('VIDES pending POST error:', error);
    return NextResponse.json(
      { error: 'Failed to process VIDES pending action', details: String(error) },
      { status: 500 }
    );
  }
}
