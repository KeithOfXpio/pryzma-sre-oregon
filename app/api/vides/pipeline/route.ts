/**
 * VIDES Assessment Pipeline API
 *
 * PIPELINE ROLE: EXTRACT + VALIDATE + BUILD JSON + SUBMIT.
 *
 * Separate pipeline endpoint for VIDES assessments — completely independent
 * from the ADT transparent pipeline (/api/pipeline/transparent). VIDES has
 * different source tables, different validation rules, different output
 * format (JSON not HL7), and different transport (SFTP not Direct API/Mirth).
 *
 * Queries patients table for consumers with DOBs, builds q_* answer records,
 * validates against WaMS rules, builds JSON via VidesBuilder, and — when NOT
 * in preflight mode — uploads files to the DBHDS WaMS UAT SFTP server.
 *
 * Tables: patients (source), vides_adult/child/infant_assessments (future ingest)
 */
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  getEnvironmentMode,
  getEnvironmentModeLabel,
} from '@/lib/environment';
import { VidesBuilder } from '@/lib/agencies/dbhds/vides-builder';
import {
  uploadVidesFiles,
  type WaMSFilePayload,
} from '@/lib/agencies/dbhds/wams-client';
import type {
  VidesAssessmentRecord,
  VidesPatientContext,
  VidesCustomerConfig,
  VidesAssessmentType,
} from '@/lib/agencies/dbhds/vides-types';
import { getAssessmentType } from '@/lib/agencies/dbhds/vides/assessment-type';
import { validateVidesRecord, isVidesRecordValid, type VidesValidationCheck } from '@/lib/agencies/dbhds/vides/validation';
import { generateQuestions } from '@/lib/agencies/dbhds/vides/questions';
import { SECTION_MAP, getSectionForKey } from '@/lib/agencies/dbhds/vides/section-map';

// =============================================================================
// Types for VIDES pipeline response
// =============================================================================

// VidesValidationCheck is imported from @/lib/vides/validation

interface VidesFieldMapping {
  db_column: string;
  db_value: unknown;
  json_key: string;
  json_value: unknown;
  section: string;
  section_name: string;
}

interface VidesExtractedRecord {
  assessment_id: number;
  patient_id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  assessment_type: VidesAssessmentType;
  record_id: string;
  action_type: string;
  medicaid: string | null;
  ssn: string | null;
  wams_person_id: string | null;
  status: string;
  question_count: number;
  created_at: string;
}

interface VidesProcessedRecord {
  record: VidesExtractedRecord;
  assessment: VidesAssessmentRecord;
  patient: VidesPatientContext;
  validationChecks: VidesValidationCheck[];
  isValid: boolean;
  fieldMappings: VidesFieldMapping[];
  jsonOutput: string | null;
  fileName: string | null;
}

// =============================================================================
// POST handler
// =============================================================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { environmentMode: requestedMode } = body;

    const envMode = requestedMode || getEnvironmentMode();
    const isPreflight = envMode === 'preflight';

    // ── Resolve customer ──────────────────────────────────────────────────────
    let customerId = 1;
    let csbCode = '023';
    let customerName = 'Fairfax-Falls Church CSB';

    try {
      const customers = await query<{
        id: number;
        name: string;
        wams_csb_code: string | null;
      }>('SELECT id, name, wams_csb_code FROM customers WHERE active = true LIMIT 1');

      if (customers.length > 0) {
        customerId = customers[0].id;
        customerName = customers[0].name;
        if (customers[0].wams_csb_code) {
          csbCode = customers[0].wams_csb_code;
        }
      }
    } catch {
      // Use defaults if DB query fails (wams_csb_code column may not exist yet)
    }

    const config: VidesCustomerConfig = {
      csbCode,
      customerName,
      ehrSystem: 'NextGen',
    };

    // ── EXTRACT: Query pending records from VIDES assessment tables ───────────
    // Drives from vides_adult_assessments and vides_child_assessments (status =
    // 'pending'), joined to patients for demographics and identifiers.
    // consumer_id is the DBHDS WaMS PersonID for these test clients.
    // q_* answer values are generated synthetically from patient DOB until
    // Mirth populates the opt_* columns with real NextGen assessment data.
    type AssessmentRow = {
      assessment_id: number;
      patient_id: number;
      consumer_id: string;
      first_name: string;
      last_name: string;
      middle_name: string | null;
      date_of_birth: string;
      ssn: string | null;
    };

    let adultRows: AssessmentRow[] = [];
    let childRows:  AssessmentRow[] = [];
    let infantRows: AssessmentRow[] = [];

    try {
      [adultRows, childRows, infantRows] = await Promise.all([
        query<AssessmentRow>(
          `SELECT adult_assessment.id AS assessment_id,
                  patient_record.id  AS patient_id,
                  patient_record.consumer_id,
                  patient_record.first_name,
                  patient_record.last_name,
                  patient_record.middle_name,
                  patient_record.date_of_birth,
                  patient_record.ssn
           FROM vides_adult_assessments AS adult_assessment
           JOIN patients                AS patient_record ON patient_record.id = adult_assessment.patient_id
           WHERE adult_assessment.status = 'unprocessed'
           ORDER BY adult_assessment.id`
        ),
        query<AssessmentRow>(
          `SELECT child_assessment.id AS assessment_id,
                  patient_record.id  AS patient_id,
                  patient_record.consumer_id,
                  patient_record.first_name,
                  patient_record.last_name,
                  patient_record.middle_name,
                  patient_record.date_of_birth,
                  patient_record.ssn
           FROM vides_child_assessments AS child_assessment
           JOIN patients                AS patient_record ON patient_record.id = child_assessment.patient_id
           WHERE child_assessment.status = 'unprocessed'
           ORDER BY child_assessment.id`
        ),
        query<AssessmentRow>(
          `SELECT infant_assessment.id AS assessment_id,
                  patient_record.id   AS patient_id,
                  patient_record.consumer_id,
                  patient_record.first_name,
                  patient_record.last_name,
                  patient_record.middle_name,
                  patient_record.date_of_birth,
                  patient_record.ssn
           FROM vides_infant_assessments AS infant_assessment
           JOIN patients                 AS patient_record ON patient_record.id = infant_assessment.patient_id
           WHERE infant_assessment.status = 'unprocessed'
           ORDER BY infant_assessment.id`
        ),
      ]);
    } catch (dbErr) {
      console.error('[VIDES] Assessment table query failed:', dbErr);
    }

    // ── BUILD VidesAssessmentRecord pairs from DB rows ────────────────────────
    const now = new Date().toISOString();

    function buildPairs(
      rows: AssessmentRow[],
      assessmentType: VidesAssessmentType,
      idxOffset: number,
    ): Array<{ assessment: VidesAssessmentRecord; patient: VidesPatientContext }> {
      return rows.map((row, i) => {
        const questions = generateQuestions(assessmentType);
        const patient: VidesPatientContext = {
          patient_id: row.patient_id,
          consumer_id: row.consumer_id,
          first_name: row.first_name,
          last_name: row.last_name,
          middle_name: row.middle_name,
          date_of_birth: row.date_of_birth,
          ssn: row.ssn,
          wams_person_id: row.consumer_id, // consumer_id IS the WaMS PersonID for DBHDS clients
        };
        const assessment: VidesAssessmentRecord = {
          id: row.assessment_id,
          patient_id: row.patient_id,
          customer_id: customerId,
          assessment_type: assessmentType,
          version: '1.1',
          action_type: 'N',
          record_id: `${row.consumer_id}-VIDES-${String(idxOffset + i + 1).padStart(3, '0')}`,
          csb_code: csbCode,
          medicaid: null,
          ssn: row.ssn,
          wams_person_id: row.consumer_id,
          status: 'unprocessed',
          batch_id: null,
          submitted_at: null,
          response_code: null,
          response_message: null,
          response_at: null,
          created_at: now,
          updated_at: now,
          ...questions,
        };
        return { assessment, patient };
      });
    }

    const sourcePairs = [
      ...buildPairs(adultRows,  'adult',  0),
      ...buildPairs(childRows,  'child',  adultRows.length),
      ...buildPairs(infantRows, 'infant', adultRows.length + childRows.length),
    ];

    // ── VALIDATE + BUILD ─────────────────────────────────────────────────────
    const builder = new VidesBuilder();
    const processedRecords: VidesProcessedRecord[] = [];
    const filesToUpload: WaMSFilePayload[] = [];
    let validCount = 0;
    let rejectedCount = 0;
    let adultCount = 0;
    let childCount = 0;
    let infantCount = 0;

    const extractedRecords: VidesExtractedRecord[] = [];

    for (const { assessment, patient } of sourcePairs) {
      // Track type counts
      switch (assessment.assessment_type) {
        case 'adult':  adultCount++;  break;
        case 'child':  childCount++;  break;
        case 'infant': infantCount++; break;
      }

      // VALIDATE
      const validationChecks = validateVidesRecord(assessment, patient);
      const isValid = isVidesRecordValid(validationChecks);

      // BUILD JSON + FIELD MAPPINGS (only if valid)
      let jsonOutput: string | null = null;
      let fileName: string | null = null;
      const fieldMappings: VidesFieldMapping[] = [];

      if (isValid) {
        const buildResult = builder.buildRecord(assessment, patient, config);
        jsonOutput = buildResult.content;
        fileName = buildResult.fileName;
        validCount++;

        // Queue for SFTP upload
        filesToUpload.push({ fileName: buildResult.fileName, content: buildResult.content });

        // Build field mappings for the FIELD MAPPING tab
        const jsonParsed = JSON.parse(jsonOutput);
        for (const [jsonKey, jsonValue] of Object.entries(jsonParsed)) {
          const metadataKeys = ['Version', 'ActionType', 'RecordID', 'CSBCode', 'Medicaid', 'SSN', 'PersonID'];
          const { section, sectionName } = getSectionForKey(jsonKey);

          if (metadataKeys.includes(jsonKey)) {
            fieldMappings.push({
              db_column: jsonKey.toLowerCase(),
              db_value: jsonValue,
              json_key: jsonKey,
              json_value: jsonValue,
              section: 'Metadata',
              section_name: 'VIDES Metadata',
            });
          } else {
            fieldMappings.push({
              db_column: `q_${jsonKey}`,
              db_value: assessment[`q_${jsonKey}`],
              json_key: jsonKey,
              json_value: jsonValue,
              section,
              section_name: sectionName,
            });
          }
        }
      } else {
        rejectedCount++;
      }

      const extractedRecord: VidesExtractedRecord = {
        assessment_id: assessment.id,
        patient_id: patient.patient_id,
        consumer_id: patient.consumer_id,
        first_name: patient.first_name,
        last_name: patient.last_name,
        date_of_birth: patient.date_of_birth,
        assessment_type: assessment.assessment_type,
        record_id: assessment.record_id,
        action_type: assessment.action_type,
        medicaid: assessment.medicaid,
        ssn: assessment.ssn,
        wams_person_id: assessment.wams_person_id,
        status: assessment.status,
        question_count: Object.keys(assessment).filter(k => k.startsWith('q_')).length,
        created_at: assessment.created_at,
      };

      extractedRecords.push(extractedRecord);

      processedRecords.push({
        record: extractedRecord,
        assessment,
        patient,
        validationChecks,
        isValid,
        fieldMappings,
        jsonOutput,
        fileName,
      });
    }

    // ── SFTP UPLOAD (production mode only) ────────────────────────────────────
    let uploadResult: {
      attempted: boolean;
      uploaded: number;
      failed: number;
      files: Array<{ fileName: string; remotePath?: string; bytes?: number; error?: string }>;
      error?: string;
    } = { attempted: false, uploaded: 0, failed: 0, files: [] };

    if (!isPreflight && filesToUpload.length > 0) {
      console.log(`[VIDES] Uploading ${filesToUpload.length} file(s) to WaMS SFTP...`);
      try {
        const result = await uploadVidesFiles(customerId, filesToUpload);
        uploadResult = {
          attempted: true,
          uploaded: result.uploaded.length,
          failed: result.failed.length,
          files: [
            ...result.uploaded.map(u => ({
              fileName: u.fileName,
              remotePath: u.remotePath,
              bytes: u.bytes,
            })),
            ...result.failed.map(f => ({
              fileName: f.fileName,
              error: f.error,
            })),
          ],
          error: result.error,
        };
        console.log(`[VIDES] Upload complete — ${result.uploaded.length} uploaded, ${result.failed.length} failed`);
      } catch (uploadErr) {
        const errMsg = String(uploadErr);
        uploadResult = {
          attempted: true,
          uploaded: 0,
          failed: filesToUpload.length,
          files: filesToUpload.map(f => ({ fileName: f.fileName, error: errMsg })),
          error: errMsg,
        };
        console.error('[VIDES] SFTP upload threw:', uploadErr);
      }
    } else if (isPreflight) {
      console.log(`[VIDES] Preflight mode — ${filesToUpload.length} file(s) built but not uploaded`);
    }

    // ── Generate batch ID ─────────────────────────────────────────────────────
    const batchId = `VIDES-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(Math.floor(Math.random() * 999) + 1).padStart(3, '0')}`;

    return NextResponse.json({
      success: true,
      batchId,
      extractedRecords,
      processedRecords,
      totalRecords: extractedRecords.length,
      validRecords: validCount,
      rejectedRecords: rejectedCount,
      adultCount,
      childCount,
      infantCount,
      environmentMode: envMode,
      environmentModeLabel: getEnvironmentModeLabel(),
      isPreflight,
      upload: uploadResult,
      config: {
        csbCode,
        customerName,
        format: 'VIDES JSON v1.1',
        transport: 'SFTP',
      },
    });
  } catch (error) {
    console.error('VIDES pipeline error:', error);
    return NextResponse.json(
      { error: 'VIDES pipeline failed', details: String(error) },
      { status: 500 }
    );
  }
}
