'use client';

import { useState } from 'react';
import {
  Code,
  ChevronDown,
  ChevronRight,
  FileText,
  AlertTriangle,
  CheckCircle,
  Clock,
  Play,
  Users,
  List,
  Bot,
  ArrowRightLeft,
  Wifi,
  RefreshCw,
  Map,
  ClipboardList,
  Database,
} from 'lucide-react';

interface Endpoint {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  description: string;
  requestBody?: {
    description: string;
    example: string;
  };
  response: {
    description: string;
    example: string;
  };
  notes?: string[];
}

interface ApiSection {
  name: string;
  description: string;
  icon: React.ElementType;
  iconColor: string;
  basePath: string;
  endpoints: Endpoint[];
}

const apiSections: ApiSection[] = [
  {
    name: 'EHR Integration',
    description: 'External EHR system data push, submission status, and health check (API key required)',
    icon: ArrowRightLeft,
    iconColor: 'text-cyan-600',
    basePath: '/api/v1',
    endpoints: [
      {
        method: 'GET',
        path: '/api/v1/health',
        description: 'Health check for EHR integrations — verify SRE is up before pushing records',
        response: {
          description: 'System health status (no API key required)',
          example: `{
  "status": "healthy",
  "version": "2.1",
  "timestamp": "2026-03-26T12:00:00Z",
  "database": "up",
  "pipeline": "queued (3 pending)",
  "last_submission": "2026-03-26T10:30:00Z",
  "accepted_api_versions": ["v1"],
  "db_latency_ms": 12
}`,
        },
        notes: [
          'No API key required — designed for monitoring and pre-push connectivity checks',
          'Returns 503 with status "unhealthy" if database is down',
          'Pipeline status shows: idle, scheduled, or queued (N pending)',
          'Call this before each SP run to confirm SRE availability',
        ],
      },
      {
        method: 'POST',
        path: '/api/v1/extract',
        description: 'Push patient records from EHR into Pryzma. Validates, stores, and returns preflight results.',
        requestBody: {
          description: 'Batch of patient records with API key and agency code',
          example: `{
  "api_key": "your-ehr-api-key",
  "agency_code": "23A",
  "extraction_id": "EXT-23A-20260326-080012",
  "records": [
    {
      "determined_msg_type": "A01",
      "consumer_id": "CSB-12345",
      "visit_number": "V001",
      "create_timestamp": "2026-03-25T08:00:00",
      "modify_timestamp": "2026-03-26T07:30:00",
      "first_name": "John",
      "last_name": "Smith",
      "date_of_birth": "19850315",
      "gender_code": "01A",
      "race_code": "05A",
      "hispanic_origin_code": "05A",
      "ssn": "123456789",
      "street_address": "123 Main St",
      "city": "Fairfax",
      "state": "VA",
      "zip_code": "22030",
      "patient_class": "O",
      "referral_source_code": "01A",
      "admission_date": "20260326",
      "zaa_employment_status": "01A",
      "zaa_drug_type_primary": "04A",
      "zaa_smi_sed_status": "01A",
      "diagnoses": [
        { "set_id": 1, "code": "F32.1", "type": "A" }
      ],
      "insurances": [
        { "set_id": 1, "plan_id": "MEDICAID", "company_id": "DMAS", "insurance_type": "01A" }
      ]
    }
  ]
}`,
        },
        response: {
          description: 'Per-record preflight results with acceptance/rejection status',
          example: `{
  "success": true,
  "extraction_id": "EXT-23A-20260326080012",
  "total_received": 1,
  "accepted": 1,
  "rejected": 0,
  "records": [
    {
      "consumer_id": "CSB-12345",
      "visit_number": "V001",
      "status": "accepted",
      "preflight_errors": []
    }
  ]
}`,
        },
        notes: [
          'Authenticates via api_key in body or X-API-Key header against ehr_api_keys table',
          'agency_code must match the API key\'s registered agency (e.g., "23A" for Fairfax)',
          'Each record is validated against all active DB-driven business rules for that agency',
          'FATAL errors cause rejection — record is NOT stored. WARNINGs are stored but flagged',
          'Accepted records are upserted into patients, patient_visits, zaa_segments, diagnoses, insurances',
          'A change_log entry is created for accepted records so the pipeline picks them up',
          'Dates accepted as YYYYMMDD or YYYY-MM-DD',
          'extraction_id supports scoped status queries later via /api/v1/submission-status',
          'Called by NextGen SP: usp_pryzma_dbhds_extract_push',
        ],
      },
      {
        method: 'GET',
        path: '/api/v1/submission-status',
        description: 'Delta query for submission status — what was sent, accepted, or rejected by the state.',
        requestBody: {
          description: 'Query parameters (passed as URL params, not body)',
          example: `// All updates since last check:
GET /api/v1/submission-status?api_key=xxx&since=2026-03-25T16:00:00Z

// Scoped to a specific push run:
GET /api/v1/submission-status?api_key=xxx&extraction_id=EXT-23A-20260326-080012

// Only rejected records:
GET /api/v1/submission-status?api_key=xxx&status=rejected

// CSV format for easy SQL consumption:
GET /api/v1/submission-status?api_key=xxx&since=2026-03-25T00:00:00Z&format=csv`,
        },
        response: {
          description: 'Submission status per record with state ACK/NAK results',
          example: `{
  "agency_code": "23A",
  "record_count": 3,
  "as_of": "2026-03-26T16:00:00Z",
  "since": "2026-03-25T16:00:00Z",
  "extraction_id": null,
  "records": [
    {
      "consumer_id": "CSB-12345",
      "visit_number": "V001",
      "message_type": "A01",
      "admission_date": "2026-03-26",
      "discharge_date": null,
      "status": "accepted",
      "last_sent_at": "2026-03-26T15:00:00Z",
      "ack_received_at": "2026-03-26T15:02:00Z",
      "error_summary": null,
      "open_error_count": 0,
      "updated_since": "2026-03-26T15:02:00Z",
      "message_control_id": "20260326150000001234",
      "ng_create_timestamp": "2026-03-25T08:00:00",
      "ng_modify_timestamp": "2026-03-26T07:30:00",
      "extraction_id": "EXT-23A-20260326-080012"
    }
  ]
}`,
        },
        notes: [
          'Auth: api_key query param or X-API-Key header',
          'since param enables delta sync — only records updated after that timestamp',
          'status filter: accepted, rejected, pending, never_sent',
          'extraction_id scopes to records from a specific push run (O(batch) not O(all))',
          'format=csv returns CSV with headers for easy SQL Server OPENJSON/bulk processing',
          'ng_create_timestamp and ng_modify_timestamp echo back NextGen values for change detection',
          'Results capped at 5000 rows per request',
          'Called by NextGen SP: usp_pryzma_results_query',
        ],
      },
      {
        method: 'GET',
        path: '/api/v1/status/:consumerId/:visitNumber',
        description: 'Full submission history for a specific patient enrollment',
        response: {
          description: 'Complete submission timeline with all ACK/NAK details',
          example: `{
  "success": true,
  "consumer_id": "CSB-12345",
  "visit_number": "V001",
  "current_status": "accepted",
  "latest_message_type": "A01",
  "history": [
    {
      "message_type": "A01",
      "message_control_id": "20260326150000001234",
      "ack_code": "AA",
      "ack_text": null,
      "error_codes": null,
      "error_segment": null,
      "error_field": null,
      "submitted_at": "2026-03-26T15:00:00Z",
      "ack_received_at": "2026-03-26T15:02:00Z",
      "created_at": "2026-03-26T15:00:00Z"
    }
  ],
  "count": 1
}`,
        },
        notes: [
          'Auth: X-API-Key header required',
          'Returns full chronological history of all submissions for this enrollment',
          'current_status derived from latest submission: accepted, rejected, pending, no_submissions',
          'ACK codes: AA (accepted), AE (error, retryable), AR (rejected, fatal)',
          'Useful for investigating individual record issues in NextGen',
        ],
      },
      {
        method: 'GET',
        path: '/api/v1/status',
        description: 'Bulk submission status polling with delta support (legacy — prefer /submission-status)',
        response: {
          description: 'Submission statuses from hl7_messages + ack_responses',
          example: `{
  "success": true,
  "statuses": [
    {
      "consumer_id": "CSB-12345",
      "visit_number": "V001",
      "message_type": "A01",
      "message_control_id": "20260326150000001234",
      "ack_code": "AA",
      "ack_text": null,
      "error_codes": null,
      "submitted_at": "2026-03-26T15:00:00Z",
      "ack_received_at": "2026-03-26T15:02:00Z"
    }
  ],
  "count": 1
}`,
        },
        notes: [
          'Auth: X-API-Key header required',
          'Supports ?since=<ISO timestamp> and ?limit=N (default 200, max 1000)',
          'Prefer /api/v1/submission-status for new integrations — has extraction_id support and CSV format',
        ],
      },
    ],
  },
  {
    name: 'Connectivity Checks',
    description: 'Test live connections to DBHDS ADT API and WaMS SFTP — no data submitted',
    icon: Wifi,
    iconColor: 'text-sky-600',
    basePath: '/api/dbhds · /api/wams',
    endpoints: [
      {
        method: 'GET',
        path: '/api/dbhds/adt/test-connection',
        description: 'Test DBHDS ADT API auth — exchanges credentials for a bearer token without submitting any records',
        response: {
          description: 'Auth token exchange result',
          example: `{
  "connected": true,
  "tokenExchangeMs": 312,
  "expiresAt": "2026-04-30T14:00:00Z",
  "endpoint": "https://biapit.dbhds.virginia.gov/auth",
  "customerId": 1,
  "timestamp": "2026-04-30T13:00:00.000Z"
}`,
        },
        notes: [
          'No data is submitted — only the OAuth token exchange is exercised',
          'forceFresh=true bypasses the cached token and forces a fresh exchange',
          'customerId param reserved for future multi-customer credential lookups',
          'Returns connected: false with an error message if credentials are wrong or endpoint is unreachable',
          'DBHDS credentials rotate every 90 days — use this after each rotation to confirm the new secrets work',
          'Useful during onboarding: run this before attempting any ADT submission to rule out auth issues',
        ],
      },
      {
        method: 'GET',
        path: '/api/wams/test-connection',
        description: 'Test WaMS SFTP connectivity — connects to DBHDS WaMS server and lists the root directory',
        response: {
          description: 'SFTP connection result with server directory layout',
          example: `{
  "success": true,
  "stage": "connection",
  "message": "Connected to uat.wamsvirginia.org:22 as pryzma_user",
  "config": {
    "host": "uat.wamsvirginia.org",
    "port": 22,
    "username": "pryzma_user",
    "inboundPath": "/VIDES/Inbound"
  },
  "serverLayout": {
    "rootFolders": ["VIDES"],
    "subfolders": {
      "/VIDES": ["Inbound", "Outbound", "Archive"]
    },
    "note": "Confirm that inboundPath matches one of the folders listed above."
  }
}`,
        },
        notes: [
          'No files are read or written — connection and directory listing only',
          'If stage: "credentials" — DBHDS_WAMS_SFTP_HOST / _USERNAME / _PASSWORD env vars are missing or invalid',
          'If stage: "connection" with success: false — SFTP server unreachable (check IP allowlist with DBHDS)',
          'serverLayout.rootFolders shows actual folder names on the server — verify these match inboundPath exactly (watch for en-dashes vs hyphens in folder names)',
          'Run this to confirm Railway outbound IP has been allowlisted by DBHDS before first VIDES submission',
          'customerId=1 defaults to Fairfax CSB credentials',
        ],
      },
    ],
  },
  {
    name: 'ETL & Scan',
    description: 'Detect pending ADT changes and VIDES assessments ready for submission',
    icon: RefreshCw,
    iconColor: 'text-emerald-600',
    basePath: '/api/etl',
    endpoints: [
      {
        method: 'GET',
        path: '/api/etl/patients',
        description: 'List patients with their latest visit, ZAA, and submission status — the ETL working set',
        response: {
          description: 'Patient records with visit context and pending status',
          example: `{
  "patients": [
    {
      "id": 1,
      "consumer_id": "CSB-12345",
      "first_name": "John",
      "last_name": "Smith",
      "date_of_birth": "1985-03-15",
      "message_type": "A01",
      "admission_date": "2026-04-01",
      "discharge_date": null,
      "last_submitted_type": null,
      "last_submitted_at": null
    }
  ],
  "count": 1
}`,
        },
        notes: [
          'Returns all patients with at least one visit record',
          'message_type reflects the pending change type (A01/A03/A08)',
          'last_submitted_type is null if the record has never been submitted to DBHDS',
        ],
      },
      {
        method: 'POST',
        path: '/api/etl/scan',
        description: 'ADT scan — detects patients updated since last sync and creates change_log entries for A01/A03/A08 processing',
        response: {
          description: 'Scan results with counts by message type',
          example: `{
  "success": true,
  "recordsDetected": 7,
  "a01Count": 2,
  "a03Count": 1,
  "a08Count": 4,
  "newlyDetected": 3,
  "durationMs": 218,
  "message": "Detected 3 new change(s). Total pending: 7 records (2 A01, 1 A03, 4 A08)",
  "demoMode": false,
  "scanDetails": {
    "tablesScanned": 2,
    "tables": [
      { "table": "change_log", "query": "SELECT pending changes", "records": 7, "changes": 7, "duration": 109 },
      { "table": "patients",   "query": "SELECT updated since last sync", "records": 3, "changes": 3, "duration": 109 }
    ],
    "changedRecords": [
      { "id": 1, "type": "A01", "reason": "ETL_SCAN: John Smith (CSB-12345)" }
    ]
  }
}`,
        },
        notes: [
          'Scans patients table for records updated since the last etl_sync_status entry',
          'New changes are written to change_log with processed = FALSE',
          'recordsDetected reflects ALL pending change_log entries (new + previously detected)',
          'newlyDetected counts only records added by this scan run',
          'Run this before the ADT pipeline to ensure all recent changes are queued',
          'In demo mode (no database), returns simulated NextGen table scan results',
        ],
      },
      {
        method: 'POST',
        path: '/api/etl/scan/vides',
        description: 'VIDES scan — queries vides_adult/child/infant_assessments for records with status = pending',
        response: {
          description: 'VIDES pending assessment counts by age group',
          example: `{
  "success": true,
  "recordsDetected": 5,
  "adultCount": 3,
  "childCount": 2,
  "infantCount": 0,
  "durationMs": 145,
  "message": "Total pending: 5 records (3 Adult, 2 Child)",
  "demoMode": false,
  "scanDetails": {
    "tablesScanned": 3,
    "tables": [
      { "table": "vides_adult_assessments",  "query": "SELECT WHERE status = 'pending'", "records": 3, "changes": 3, "duration": 145 },
      { "table": "vides_child_assessments",  "query": "SELECT WHERE status = 'pending'", "records": 2, "changes": 2, "duration": 145 },
      { "table": "vides_infant_assessments", "query": "SELECT WHERE status = 'pending'", "records": 0, "changes": 0, "duration": 145 }
    ],
    "changedRecords": [
      { "id": 1, "type": "adult", "reason": "ETL_SCAN: Jane Doe (CSB-99001)" }
    ]
  }
}`,
        },
        notes: [
          'Separate from the ADT scan — VIDES assessments have their own tables and lifecycle',
          'Scans vides_adult_assessments, vides_child_assessments, and vides_infant_assessments',
          'Age classification: infant < 3 years, child 3–17, adult ≥ 18',
          'Only records with status = \'pending\' are returned — submitted/failed records are excluded',
          'Run this before the VIDES pipeline to confirm pending assessments are queued',
          'In demo mode (no database), returns 4 simulated pending records (2 Adult, 2 Child)',
        ],
      },
    ],
  },
  {
    name: 'VIDES Pipeline',
    description: 'VIDES assessment submission to DBHDS WaMS via SFTP JSON upload',
    icon: ClipboardList,
    iconColor: 'text-violet-600',
    basePath: '/api/pipeline/vides',
    endpoints: [
      {
        method: 'POST',
        path: '/api/pipeline/preflight/vides',
        description: 'Pre-flight validation for VIDES assessments — validates all pending records without uploading to WaMS',
        response: {
          description: 'Preflight results with validation errors per assessment type',
          example: `{
  "success": true,
  "preflightId": "VIDES-PF-20260430-110000",
  "totalRecords": 5,
  "validRecords": 4,
  "errorRecords": 1,
  "adultCount": 3,
  "childCount": 2,
  "errors": [
    {
      "patient_id": 2,
      "consumer_id": "CSB-99002",
      "patient_name": "Bob Jones",
      "assessment_type": "child",
      "error_field": "txt_assessment_date",
      "error_message": "Assessment date is required",
      "priority": "FATAL"
    }
  ]
}`,
        },
        notes: [
          'Validates pending VIDES assessments without uploading any files to WaMS SFTP',
          'Use before the 3pm VIDES submission run to catch errors early',
          'FATAL errors block that record from submission; WARNINGs are flagged but allowed',
        ],
      },
      {
        method: 'POST',
        path: '/api/pipeline/vides',
        description: 'Execute VIDES submission pipeline — builds WaMS JSON, uploads to DBHDS SFTP, marks assessments submitted',
        requestBody: {
          description: 'Optional filter parameters',
          example: `{
  "customerId": 1,
  "videsType": "adult"
}
// Omit videsType to process all pending types (adult + child + infant)`,
        },
        response: {
          description: 'Submission results with per-file upload status',
          example: `{
  "success": true,
  "batchId": "VIDES-BATCH-20260430-150000",
  "totalRecords": 5,
  "submitted": 5,
  "failed": 0,
  "files": [
    {
      "fileName": "VIDES_Adult_20260430_150000.json",
      "recordCount": 3,
      "uploadStatus": "success",
      "remotePath": "/VIDES/Inbound/VIDES_Adult_20260430_150000.json"
    },
    {
      "fileName": "VIDES_Child_20260430_150000.json",
      "recordCount": 2,
      "uploadStatus": "success",
      "remotePath": "/VIDES/Inbound/VIDES_Child_20260430_150000.json"
    }
  ]
}`,
        },
        notes: [
          'Builds one JSON file per assessment type (adult, child, infant) using the WaMS q_* key schema',
          'Uploads files to DBHDS WaMS SFTP server — requires DBHDS_WAMS_SFTP_* env vars to be set',
          'Run /api/wams/test-connection first to confirm SFTP connectivity before first production run',
          'Assessment records are marked submitted after successful upload',
          'PRYZMA_ENV_MODE=preflight suppresses upload and returns the JSON payload for review instead',
          'videsType filter processes only one age group — omit to process all pending',
        ],
      },
    ],
  },
  {
    name: 'Field Lineage',
    description: 'Data journey explorer — trace any field from EHR source through Pryzma storage to state agency output',
    icon: Map,
    iconColor: 'text-amber-600',
    basePath: '/api/field-lineage',
    endpoints: [
      {
        method: 'GET',
        path: '/api/field-lineage?ehr_system=NextGen',
        description: 'EHR source lineage — where each field comes from in the NextGen API or database',
        response: {
          description: 'Fields with EHR source location and transform type',
          example: `{
  "ehr_system": "NextGen",
  "segment": "all",
  "search": null,
  "field_count": 42,
  "fields": [
    {
      "pryzma_table": "patients",
      "pryzma_column": "date_of_birth",
      "display_name": "Date of Birth",
      "data_type": "date",
      "hl7_segment": "PID",
      "ehr_api_field": "dateOfBirth",
      "ehr_source_location": "Person > Demographics",
      "ehr_source_field": "dateOfBirth",
      "transform_type": "date_format"
    }
  ]
}`,
        },
        notes: [
          'Add &segment=ZAA to filter to a single HL7 segment',
          'Add &search=drug to filter by field name, column name, or source location',
          'Returns only fields that have an active NextGen mapping in ehr_field_mappings',
        ],
      },
      {
        method: 'GET',
        path: '/api/field-lineage?agency_id=1&format=hl7_v28',
        description: 'Agency output lineage — which HL7 position each Pryzma field occupies in the DBHDS submission',
        response: {
          description: 'Fields with target segment, field name, and position',
          example: `{
  "agency_id": 1,
  "target_format": "hl7_v28",
  "segment": "all",
  "field_count": 38,
  "fields": [
    {
      "target_segment": "ZAA",
      "target_field": "ZAA.7",
      "target_position": 7,
      "required_by_agency": true,
      "pryzma_table": "zaa_segments",
      "pryzma_column": "gender_code",
      "display_name": "Gender"
    }
  ]
}`,
        },
        notes: [
          'format must be hl7_v28 for DBHDS ADT submissions or vides_json for VIDES',
          'Add &segment=ZAA to filter to a specific HL7 segment',
          'required_by_agency flags fields DBHDS will reject if absent',
        ],
      },
      {
        method: 'GET',
        path: '/api/field-lineage?ehr_system=NextGen&agency_id=1',
        description: 'End-to-end ADT lineage — full journey from NextGen source to DBHDS HL7 position for every field',
        response: {
          description: 'Combined EHR + Pryzma + agency mapping per field',
          example: `{
  "ehr_system": "NextGen",
  "agency_id": 1,
  "field_count": 45,
  "lineage": [
    {
      "ehr_source_location": "Person > Demographics",
      "ehr_source_field": "dateOfBirth",
      "ehr_api_field": "dateOfBirth",
      "transform_type": "date_format",
      "display_name": "Date of Birth",
      "pryzma_table": "patients",
      "pryzma_column": "date_of_birth",
      "target_segment": "PID",
      "target_field": "PID.7",
      "target_position": 7,
      "required_by_agency": true
    }
  ]
}`,
        },
        notes: [
          'Excludes VIDES assessment tables — ADT fields only',
          'Fields with no EHR mapping show null for ehr_source_* columns',
          'Fields with no agency mapping show null for target_* columns',
          'Add &search=term to filter across all column names and field names',
        ],
      },
      {
        method: 'GET',
        path: '/api/field-lineage?submission_type=vides&vides_type=adult',
        description: 'VIDES Adult end-to-end lineage — NextGen form field → vides_adult_assessments column → WaMS JSON q_* key',
        response: {
          description: 'VIDES field mapping with WaMS JSON keys and section grouping',
          example: `{
  "submission_type": "vides",
  "vides_type": "adult",
  "pryzma_table": "vides_adult_assessments",
  "field_count": 64,
  "lineage": [
    {
      "ehr_source_location": "NextGen VIDES Adult Form",
      "ehr_source_field": "opt_hs_med_admin",
      "ehr_api_field": "opt_hs_med_admin",
      "transform_type": "direct",
      "display_name": "Medication Administration",
      "pryzma_table": "vides_adult_assessments",
      "pryzma_column": "opt_hs_med_admin",
      "target_segment": "S1: Health Supports",
      "target_field": "q_1a",
      "target_position": 1,
      "required_by_agency": true
    }
  ]
}`,
        },
        notes: [
          'vides_type: adult | child (infant not yet available — pending NextGen template)',
          'target_segment contains the WaMS section label (e.g. "S1: Health Supports") used as a grouping key in the Field Lineage UI',
          'target_field is the WaMS JSON q_* key (e.g. q_1a)',
          'Add &search=term to filter by field name, column name, or WaMS key',
          'Child fields use ordinal column names (opt_cat1_hs_question1_rating) that map to the same q_* keys as adult',
        ],
      },
    ],
  },
  {
    name: 'Customers & Lookups',
    description: 'Customer configuration and agency-scoped code table values',
    icon: Database,
    iconColor: 'text-slate-600',
    basePath: '/api/customers · /api/lookups',
    endpoints: [
      {
        method: 'GET',
        path: '/api/customers',
        description: 'List all configured customers with their agency and submission format',
        response: {
          description: 'Array of customer records',
          example: `{
  "customers": [
    {
      "id": 1,
      "code": "fairfax_csb",
      "name": "Fairfax-Falls Church CSB",
      "short_name": "Fairfax CSB",
      "agency_id": 1,
      "state_code": "VA",
      "ehr_system": "NextGen",
      "submission_format": "hl7_v28",
      "agency_reporting_code": "23A",
      "active": true
    }
  ]
}`,
        },
        notes: [
          'Admin users see all customers; non-admin users see only their assigned customer',
          'agency_reporting_code is the code sent in HL7 MSH-4 and used to match API keys',
          'submission_format determines which builder is used: hl7_v28 (ADT HL7) or vides_json (VIDES)',
        ],
      },
      {
        method: 'GET',
        path: '/api/lookups?agency_id=1&table=gender',
        description: 'Get valid code values for a single agency code table (e.g. gender, race, drug_type_primary)',
        response: {
          description: 'Code values for the requested table',
          example: `{
  "table": "gender",
  "agency_id": 1,
  "values": [
    { "code": "01A", "description": "Male",          "display_text": "Male",          "sort_order": 1,  "active": true },
    { "code": "02A", "description": "Female",        "display_text": "Female",        "sort_order": 2,  "active": true },
    { "code": "97A", "description": "Other",         "display_text": "Other",         "sort_order": 97, "active": true },
    { "code": "98A", "description": "Not Collected", "display_text": "Not Collected", "sort_order": 98, "active": true }
  ]
}`,
        },
        notes: [
          'Omit &table= to get all code tables for the agency in a single response',
          'Values are agency-scoped — different agencies may have different valid codes for the same field',
          'Used by the admission form dropdowns and validation rule enforcement',
          'Common table names: gender, race, hispanic_origin, referral_source, employment_status, drug_type_primary, smi_sed_status, pregnant_status, insurance_type, type_of_residence',
        ],
      },
    ],
  },
  {
    name: 'Pipeline',
    description: 'HL7 message generation and batch processing',
    icon: Play,
    iconColor: 'text-blue-600',
    basePath: '/api/pipeline',
    endpoints: [
      {
        method: 'GET',
        path: '/api/pipeline',
        description: 'Get current pipeline status including pending changes count and last batch info',
        response: {
          description: 'Pipeline status object',
          example: `{
  "pendingRecords": 5,
  "lastBatch": {
    "id": 42,
    "batch_id": "BATCH-20260126-123456",
    "status": "completed",
    "total_records": 10,
    "valid_records": 8,
    "rejected_records": 2,
    "created_at": "2026-01-26T10:30:00Z"
  }
}`,
        },
      },
      {
        method: 'POST',
        path: '/api/pipeline',
        description: 'Execute the pipeline to validate records, generate HL7 messages, and create batch',
        requestBody: {
          description: 'Optional array of visit IDs to process (processes all if omitted)',
          example: `{
  "visitIds": [1, 2, 3]
}`,
        },
        response: {
          description: 'Pipeline execution results',
          example: `{
  "success": true,
  "batchId": "BATCH-20260126-123456",
  "totalRecords": 10,
  "validRecords": 8,
  "rejectedRecords": 2,
  "hl7FilePath": "/output/DBHDS_ADT_20260126.hl7",
  "errors": [
    {
      "rule_id": "PID 0801",
      "field": "gender_code",
      "segment": "PID",
      "severity": "FATAL",
      "message": "Invalid gender code",
      "value": "X"
    }
  ]
}`,
        },
        notes: [
          'Records are validated against 70+ DBHDS business rules',
          'Valid records generate HL7 v2.8 ADT messages',
          'Failed records are added to the rejection queue',
          'HL7 files are written to the output directory for Mirth',
        ],
      },
      {
        method: 'POST',
        path: '/api/pipeline/preflight',
        description: 'Run pre-flight validation without submitting. Generates XLSX fix file for staff to correct errors in NextGen.',
        response: {
          description: 'Pre-flight validation results',
          example: `{
  "success": true,
  "preflightId": "PF-20260126-110000",
  "totalRecords": 15,
  "validRecords": 12,
  "errorRecords": 3,
  "errors": [
    {
      "patient_id": 1,
      "consumer_id": "CSB-12345",
      "patient_name": "John Smith",
      "error_code": "PID-0801",
      "error_field": "gender_code",
      "error_message": "Invalid gender code",
      "current_value": "X",
      "priority": "FATAL"
    }
  ],
  "fixFileGenerated": true,
  "fixFilePath": "/output/DBHDS_FixFile_PF-20260126-110000_20260126.xlsx"
}`,
        },
        notes: [
          'Validates all pending records without generating HL7 or submitting',
          'Generates XLSX fix file with all errors for staff to review',
          'Staff must fix errors in NextGen EHR - fixes cannot be made directly in Pryzma',
          'Part of 11am preflight → 3pm submission workflow',
        ],
      },
      {
        method: 'GET',
        path: '/api/pipeline/fix-file',
        description: 'Download the XLSX fix file for a preflight batch. Contains errors with valid values for NextGen correction.',
        response: {
          description: 'XLSX file download (Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet)',
          example: `// Returns XLSX file with three worksheets:
// 1. "Validation Errors" - All errors with patient IDs, fields, current values, valid values
// 2. "Summary" - Stats: total errors, FATAL count, WARNING count, affected patients
// 3. "Instructions" - How to fix errors in NextGen EHR

// Query parameters:
?id=PF-20260126-110000  // Required: preflight batch ID`,
        },
        notes: [
          'Fix file contains PHI - should be downloaded on secure workstation only',
          '"Valid Values" column shows dropdown of acceptable DBHDS codes',
          'Staff looks up patients in NextGen and corrects the indicated fields',
          'Next ETL run will automatically pick up corrections',
        ],
      },
    ],
  },
  {
    name: 'Admissions',
    description: 'Patient and visit management',
    icon: Users,
    iconColor: 'text-green-600',
    basePath: '/api/admissions',
    endpoints: [
      {
        method: 'GET',
        path: '/api/admissions',
        description: 'List all patients or get a specific patient by ID',
        response: {
          description: 'Patient list or single patient with visit, ZAA, diagnoses, and insurance data',
          example: `{
  "patients": [
    {
      "id": 1,
      "consumer_id": "CSB-12345",
      "first_name": "John",
      "last_name": "Smith",
      "date_of_birth": "1985-03-15",
      "message_type": "A01"
    }
  ]
}

// Or with ?id=1:
{
  "patient": { ... },
  "visit": { ... },
  "zaa": { ... },
  "diagnoses": [ ... ],
  "insurances": [ ... ]
}`,
        },
      },
      {
        method: 'POST',
        path: '/api/admissions',
        description: 'Create or update a patient admission record',
        requestBody: {
          description: 'Full admission data including patient, visit, ZAA, diagnoses, and insurance',
          example: `{
  "consumer_id": "CSB-12345",
  "first_name": "John",
  "last_name": "Smith",
  "date_of_birth": "1985-03-15",
  "gender_code": "01A",
  "race_code": "05A",
  "visit_number": "V001",
  "admission_date": "2026-01-26",
  "message_type": "A01",
  "type_of_residence": "01A",
  "drug_type_primary": "04A",
  "diagnoses": [
    {
      "diagnosis_code": "F32.1",
      "diagnosis_type": "A"
    }
  ],
  "insurances": [
    {
      "plan_id": "MEDICAID",
      "insurance_type": "01A"
    }
  ],
  "processImmediately": false
}`,
        },
        response: {
          description: 'Created patient and visit IDs',
          example: `{
  "success": true,
  "patientId": 1,
  "visitId": 1
}`,
        },
        notes: [
          'If consumer_id exists, updates the existing patient',
          'Automatically creates change log entries for processing',
          'Set processImmediately: true to trigger pipeline after save',
        ],
      },
    ],
  },
  {
    name: 'Batches',
    description: 'Batch submission tracking and history',
    icon: List,
    iconColor: 'text-purple-600',
    basePath: '/api/batches',
    endpoints: [
      {
        method: 'GET',
        path: '/api/batches',
        description: 'List all batches with status and counts',
        response: {
          description: 'Array of batch records',
          example: `{
  "batches": [
    {
      "id": 42,
      "batch_id": "BATCH-20260126-123456",
      "status": "completed",
      "total_records": 10,
      "valid_records": 8,
      "rejected_records": 2,
      "hl7_file_path": "/output/DBHDS_ADT_20260126.hl7",
      "started_at": "2026-01-26T10:30:00Z",
      "completed_at": "2026-01-26T10:30:05Z",
      "created_at": "2026-01-26T10:30:00Z"
    }
  ]
}`,
        },
      },
      {
        method: 'GET',
        path: '/api/batches/[id]',
        description: 'Get detailed batch information including messages and errors',
        response: {
          description: 'Batch with related HL7 messages and validation errors',
          example: `{
  "batch": { ... },
  "messages": [
    {
      "id": 1,
      "message_control_id": "20260126103000001234",
      "message_type": "A01",
      "status": "accepted",
      "patient_name": "John Smith"
    }
  ],
  "errors": [
    {
      "rule_id": "PID 0801",
      "field": "gender_code",
      "message": "Invalid gender code"
    }
  ]
}`,
        },
      },
    ],
  },
  {
    name: 'Rejections',
    description: 'Rejection queue management and remediation',
    icon: AlertTriangle,
    iconColor: 'text-orange-600',
    basePath: '/api/rejections',
    endpoints: [
      {
        method: 'GET',
        path: '/api/rejections',
        description: 'List rejections with optional filters',
        response: {
          description: 'Rejection queue items with patient context',
          example: `{
  "rejections": [
    {
      "id": 1,
      "patient_name": "John Smith",
      "consumer_id": "CSB-12345",
      "error_source": "prevalidation",
      "error_category": "invalid_code",
      "error_code": "PID 0801",
      "error_field": "gender_code",
      "error_description": "Invalid gender code 'X'",
      "suggested_fix": "Use 01A (Male) or 02A (Female)",
      "status": "pending",
      "created_at": "2026-01-26T10:30:00Z"
    }
  ],
  "stats": {
    "total": 47,
    "byCategory": {
      "invalid_code": 12,
      "missing_field": 8,
      "format_error": 27
    }
  }
}`,
        },
      },
      {
        method: 'PUT',
        path: '/api/rejections/[id]',
        description: 'Update rejection status or apply fix',
        requestBody: {
          description: 'Status update or field fix',
          example: `{
  "status": "fixed",
  "fixedBy": "admin",
  "fieldValue": "01A"
}`,
        },
        response: {
          description: 'Updated rejection record',
          example: `{
  "success": true,
  "rejection": {
    "id": 1,
    "status": "fixed",
    "fixed_by": "admin",
    "fixed_at": "2026-01-26T11:00:00Z"
  }
}`,
        },
      },
      {
        method: 'POST',
        path: '/api/rejections/retry',
        description: 'Retry fixed rejections by re-validating and resubmitting',
        requestBody: {
          description: 'Array of rejection IDs to retry',
          example: `{
  "rejectionIds": [1, 2, 3]
}`,
        },
        response: {
          description: 'Retry results',
          example: `{
  "success": true,
  "retried": 3,
  "passed": 2,
  "failed": 1
}`,
        },
      },
    ],
  },
  {
    name: 'Validation',
    description: 'Pre-validation and rule management',
    icon: CheckCircle,
    iconColor: 'text-teal-600',
    basePath: '/api/validation',
    endpoints: [
      {
        method: 'POST',
        path: '/api/validation',
        description: 'Pre-validate records without generating HL7',
        requestBody: {
          description: 'Records to validate',
          example: `{
  "visitIds": [1, 2, 3]
}`,
        },
        response: {
          description: 'Validation results with errors and warnings',
          example: `{
  "totalRecords": 3,
  "validRecords": 2,
  "invalidRecords": 1,
  "results": [
    {
      "visitId": 1,
      "valid": true,
      "errors": [],
      "warnings": []
    },
    {
      "visitId": 2,
      "valid": false,
      "errors": [
        {
          "code": "PID 0801",
          "field": "gender_code",
          "message": "Invalid gender code"
        }
      ],
      "warnings": []
    }
  ]
}`,
        },
        notes: [
          'Validates against all 70+ DBHDS business rules',
          'Returns FATAL errors (block submission) and WARNINGs (allow with flag)',
          'Use before pipeline execution to preview validation results',
        ],
      },
      {
        method: 'GET',
        path: '/api/validation/rules',
        description: 'Get list of all validation rules with descriptions',
        response: {
          description: 'Validation rules by category',
          example: `{
  "rules": {
    "required": [
      {
        "id": "PID 0201",
        "field": "consumer_id",
        "description": "Consumer ID is required",
        "severity": "FATAL"
      }
    ],
    "format": [
      {
        "id": "PID 1901",
        "field": "ssn",
        "description": "SSN must be 9 digits",
        "severity": "FATAL"
      }
    ],
    "code_table": [
      {
        "id": "PID 0801",
        "field": "gender_code",
        "description": "Gender must be valid DBHDS code",
        "severity": "FATAL"
      }
    ]
  }
}`,
        },
      },
    ],
  },
  {
    name: 'ACK Processing',
    description: 'HL7 ACK/NAK response handling',
    icon: FileText,
    iconColor: 'text-red-600',
    basePath: '/api/ack',
    endpoints: [
      {
        method: 'POST',
        path: '/api/ack/process',
        description: 'Process incoming ACK/NAK files from DBHDS',
        requestBody: {
          description: 'ACK file content or path',
          example: `{
  "ackContent": "MSH|^~\\\\&|DBHDS|...|ACK^A01|..."
}

// Or:
{
  "filePath": "/input/ACK_20260126.hl7"
}`,
        },
        response: {
          description: 'Processing results with matched messages',
          example: `{
  "success": true,
  "processed": 10,
  "accepted": 8,
  "rejected": 2,
  "rejections": [
    {
      "messageControlId": "20260126103000001234",
      "errorCode": "207",
      "errorMessage": "Invalid value in PID-8"
    }
  ]
}`,
        },
        notes: [
          'Parses HL7 ACK/NAK message format',
          'Matches responses to sent messages via Message Control ID',
          'Creates rejection queue entries for rejected records',
          'Updates hl7_messages status (accepted/rejected)',
        ],
      },
    ],
  },
  {
    name: 'Scheduler',
    description: 'Batch scheduling and automation',
    icon: Clock,
    iconColor: 'text-indigo-600',
    basePath: '/api/scheduler',
    endpoints: [
      {
        method: 'GET',
        path: '/api/scheduler',
        description: 'Get scheduler status and next run times',
        response: {
          description: 'Scheduler configuration and status',
          example: `{
  "enabled": true,
  "schedule": [
    { "time": "07:00", "status": "completed", "lastRun": "2026-01-26T07:00:00Z" },
    { "time": "10:00", "status": "pending" },
    { "time": "13:00", "status": "pending" },
    { "time": "16:00", "status": "pending" },
    { "time": "19:00", "status": "pending" }
  ],
  "nextRun": "2026-01-26T10:00:00Z"
}`,
        },
      },
      {
        method: 'POST',
        path: '/api/scheduler/trigger',
        description: 'Manually trigger a scheduled batch run',
        response: {
          description: 'Triggered batch result',
          example: `{
  "success": true,
  "batchId": "BATCH-20260126-100000",
  "recordsProcessed": 15
}`,
        },
      },
    ],
  },
  {
    name: 'AI Features',
    description: 'AI-powered error analysis, monitoring, and knowledge assistant',
    icon: Bot,
    iconColor: 'text-purple-600',
    basePath: '/api/ai',
    endpoints: [
      {
        method: 'POST',
        path: '/api/ai/analyze-error',
        description: 'Analyze a validation error and get AI-generated fix instructions',
        requestBody: {
          description: 'Error details to analyze',
          example: `{
  "error": {
    "ruleId": "PID 0801",
    "segment": "PID",
    "field": "gender_code",
    "currentValue": "M",
    "errorMessage": "Invalid gender code",
    "severity": "FATAL",
    "patientName": "John Smith",
    "consumerId": "CSB-12345"
  },
  "apiKey": "sk-ant-..." // Optional client-specific API key
}`,
        },
        response: {
          description: 'AI analysis with NextGen fix instructions',
          example: `{
  "success": true,
  "analysis": {
    "errorHash": "abc123...",
    "rootCause": "Gender value 'M' is not a valid DBHDS code",
    "dbhdsRuleReference": "PID 0801 - Gender must use DBHDS approved codes",
    "validValues": ["01A (Male)", "02A (Female)", "97A (Other)", "98A (Unknown)"],
    "severity": "high",
    "nextgenInstructions": {
      "screen": "Patient Demographics",
      "field": "Gender",
      "currentValue": "M",
      "requiredValue": "01A",
      "steps": [
        "Open Patient Demographics screen",
        "Search for patient: John Smith (CSB-12345)",
        "Click Edit on Demographics tab",
        "Change Gender from 'M' to '01A'",
        "Click Save"
      ]
    },
    "commonMistakes": [
      "Using M/F instead of DBHDS codes",
      "Leaving field empty"
    ],
    "estimatedFixMinutes": 2
  },
  "cached": false,
  "tokensUsed": 1250
}`,
        },
        notes: [
          'Uses Delphi AI to analyze errors and generate fix instructions',
          'Results are cached to reduce API costs (24hr default)',
          'Supports client-specific API keys for multi-tenant usage',
        ],
      },
      {
        method: 'GET',
        path: '/api/ai/analyze-error',
        description: 'Quick fix lookup by error code',
        response: {
          description: 'Quick fix suggestion',
          example: `{
  "success": true,
  "errorCode": "PID 0801",
  "quickFix": {
    "description": "Use DBHDS gender codes",
    "validValues": ["01A", "02A", "97A", "98A"]
  }
}`,
        },
      },
      {
        method: 'POST',
        path: '/api/ai/analyze-batch',
        description: 'Get AI analysis of a batch submission',
        requestBody: {
          description: 'Batch statistics and error breakdown',
          example: `{
  "batchStats": {
    "batchId": 42,
    "batchIdentifier": "BATCH-20260126-123456",
    "totalRecords": 100,
    "validRecords": 92,
    "rejectedRecords": 8,
    "successRate": 92.0
  },
  "errorBreakdown": [
    { "errorCode": "PID 0801", "count": 5 },
    { "errorCode": "DATE-003", "count": 3 }
  ]
}`,
        },
        response: {
          description: 'AI batch analysis with insights and recommendations',
          example: `{
  "success": true,
  "analysis": {
    "summary": "Today's batch had 8 rejections...",
    "healthScore": 92,
    "healthStatus": "good",
    "alerts": [],
    "recommendations": [
      "Review gender code training with staff",
      "Add discharge date reminder to workflow"
    ],
    "trend": "improving",
    "trendChange": 2.4
  },
  "tokensUsed": 2100
}`,
        },
      },
      {
        method: 'GET',
        path: '/api/ai/monitor',
        description: 'Get AI monitoring status and active alerts',
        response: {
          description: 'Monitoring status with metrics and alerts',
          example: `{
  "success": true,
  "aiEnabled": true,
  "status": {
    "enabled": true,
    "hasApiKey": true,
    "model": "claude-sonnet-4-20250514",
    "cacheTtl": 24
  },
  "metrics": {
    "todayBatches": 5,
    "todaySuccessRate": 94.2,
    "weekSuccessRate": 91.8,
    "pendingFixes": 8
  },
  "alerts": [],
  "alertSummary": {
    "critical": 0,
    "warning": 0,
    "info": 0
  }
}`,
        },
      },
      {
        method: 'POST',
        path: '/api/ai/ask',
        description: 'Ask the knowledge assistant about the system',
        requestBody: {
          description: 'Question about state reporting, DBHDS rules, or system usage',
          example: `{
  "question": "What is the ZAA segment used for?",
  "conversationId": "optional-for-multi-turn"
}`,
        },
        response: {
          description: 'AI-generated answer with related questions',
          example: `{
  "success": true,
  "response": "The ZAA segment is a custom HL7 segment...",
  "topic": "hl7_segments",
  "confidence": "high",
  "tokensUsed": 850,
  "relatedQuestions": [
    "What fields are in the ZAA segment?",
    "How do I map NextGen fields to ZAA?"
  ]
}`,
        },
        notes: [
          'Answers questions about DBHDS requirements, HL7 messaging, and system usage',
          'Supports multi-turn conversations with conversationId',
          'AI must be enabled to use this endpoint',
        ],
      },
      {
        method: 'GET',
        path: '/api/ai/config',
        description: 'Get current AI configuration status',
        response: {
          description: 'AI configuration and status',
          example: `{
  "success": true,
  "status": {
    "enabled": true,
    "hasApiKey": true,
    "model": "claude-sonnet-4-20250514",
    "cacheTtlHours": 24
  },
  "aiEnabled": true
}`,
        },
      },
      {
        method: 'POST',
        path: '/api/ai/config',
        description: 'Update AI configuration (enable/disable, set API key)',
        requestBody: {
          description: 'Configuration action',
          example: `{
  "action": "enable" // or "disable", "set_api_key", "clear_api_key"
}

// For set_api_key:
{
  "action": "set_api_key",
  "apiKey": "sk-ant-..."
}`,
        },
        response: {
          description: 'Updated configuration status',
          example: `{
  "success": true,
  "message": "AI features enabled",
  "aiEnabled": true
}`,
        },
      },
    ],
  },
];

const methodColors: Record<string, string> = {
  GET: 'bg-green-100 text-green-800',
  POST: 'bg-blue-100 text-blue-800',
  PUT: 'bg-yellow-100 text-yellow-800',
  DELETE: 'bg-red-100 text-red-800',
};

function EndpointCard({ endpoint }: { endpoint: Endpoint }) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <div
        className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-3">
          <span className={`px-2 py-1 rounded text-xs font-bold ${methodColors[endpoint.method]}`}>
            {endpoint.method}
          </span>
          <code className="text-sm font-mono text-gray-900">{endpoint.path}</code>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-700">{endpoint.description}</span>
          {isExpanded ? (
            <ChevronDown className="w-5 h-5 text-gray-600" />
          ) : (
            <ChevronRight className="w-5 h-5 text-gray-600" />
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="border-t border-gray-200 p-4 bg-gray-50 space-y-4">
          {endpoint.requestBody && (
            <div>
              <h4 className="text-sm font-semibold text-gray-700 mb-2">Request Body</h4>
              <p className="text-sm text-gray-600 mb-2">{endpoint.requestBody.description}</p>
              <pre className="bg-gray-900 text-gray-100 p-3 rounded-lg text-xs overflow-x-auto">
                {endpoint.requestBody.example}
              </pre>
            </div>
          )}

          <div>
            <h4 className="text-sm font-semibold text-gray-700 mb-2">Response</h4>
            <p className="text-sm text-gray-600 mb-2">{endpoint.response.description}</p>
            <pre className="bg-gray-900 text-gray-100 p-3 rounded-lg text-xs overflow-x-auto">
              {endpoint.response.example}
            </pre>
          </div>

          {endpoint.notes && endpoint.notes.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-gray-700 mb-2">Notes</h4>
              <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
                {endpoint.notes.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ApiSectionCard({ section }: { section: ApiSection }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const Icon = section.icon;

  return (
    <div className="bg-white rounded-xl shadow-lg overflow-hidden">
      <div
        className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-3">
          <Icon className={`w-6 h-6 ${section.iconColor}`} />
          <div>
            <div className="font-bold text-gray-900">{section.name}</div>
            <div className="text-sm text-gray-700">{section.description}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <code className="text-xs font-mono text-gray-600 bg-gray-100 px-2 py-1 rounded">
            {section.basePath}
          </code>
          <span className="text-sm text-gray-600">{section.endpoints.length} endpoints</span>
          {isExpanded ? (
            <ChevronDown className="w-5 h-5 text-gray-600" />
          ) : (
            <ChevronRight className="w-5 h-5 text-gray-600" />
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="border-t border-gray-200 p-4 space-y-3">
          {section.endpoints.map((endpoint, i) => (
            <EndpointCard key={i} endpoint={endpoint} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ApiDocsPage() {
  const [expandAll, setExpandAll] = useState(false);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <Code className="w-8 h-8 text-blue-600" />
            API Reference
          </h1>
          <p className="mt-2 text-gray-600">
            REST API documentation for Pryzma State Reporting Engine
          </p>
        </div>
        <button
          onClick={() => setExpandAll(!expandAll)}
          className="px-3 py-1.5 text-sm font-medium text-blue-600 hover:bg-blue-50 rounded"
        >
          {expandAll ? 'Collapse All' : 'Expand All'}
        </button>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-white rounded-lg shadow-md p-4 text-center">
          <div className="text-2xl font-bold text-blue-600">{apiSections.length}</div>
          <div className="text-sm text-gray-700">API Sections</div>
        </div>
        <div className="bg-white rounded-lg shadow-md p-4 text-center">
          <div className="text-2xl font-bold text-green-600">
            {apiSections.reduce((sum, s) => sum + s.endpoints.length, 0)}
          </div>
          <div className="text-sm text-gray-700">Endpoints</div>
        </div>
        <div className="bg-white rounded-lg shadow-md p-4 text-center">
          <div className="text-2xl font-bold text-purple-600">JSON</div>
          <div className="text-sm text-gray-700">Content Type</div>
        </div>
        <div className="bg-white rounded-lg shadow-md p-4 text-center">
          <div className="text-2xl font-bold text-orange-600">v2.8</div>
          <div className="text-sm text-gray-700">HL7 Version</div>
        </div>
      </div>

      {/* Base URL */}
      <div className="bg-blue-50 rounded-xl p-6 mb-8">
        <h3 className="font-bold text-blue-900 mb-2">Base URL</h3>
        <code className="text-sm text-blue-800 bg-blue-100 px-3 py-1 rounded">
          https://pryzma-sre.railway.app
        </code>
        <p className="text-sm text-blue-700 mt-3">
          All endpoints accept and return JSON. Use <code className="bg-blue-100 px-1 rounded">Content-Type: application/json</code> for POST/PUT requests.
        </p>
      </div>

      {/* API Sections */}
      <div className="space-y-4">
        {apiSections.map((section) => (
          <ApiSectionCard key={section.name} section={section} />
        ))}
      </div>

      {/* Authentication Note */}
      <div className="mt-8 bg-yellow-50 rounded-xl p-6">
        <h3 className="font-bold text-yellow-900 mb-2">Authentication</h3>
        <div className="text-sm text-yellow-800 space-y-2">
          <p>
            <strong>EHR Integration APIs</strong> (<code className="bg-yellow-100 px-1 rounded">/api/v1/*</code>) require API key authentication via the <code className="bg-yellow-100 px-1 rounded">ehr_api_keys</code> table.
            Pass the key as <code className="bg-yellow-100 px-1 rounded">api_key</code> in the request body, <code className="bg-yellow-100 px-1 rounded">?api_key=</code> query parameter, or <code className="bg-yellow-100 px-1 rounded">X-API-Key</code> header.
            Each key is scoped to an agency code (e.g., &quot;23A&quot;).
          </p>
          <p>
            <strong>Internal APIs</strong> (Pipeline, Batches, etc.) do not require authentication in this POC deployment.
            Production deployments should add proper role-based access.
          </p>
          <p>
            <strong>Exception:</strong> <code className="bg-yellow-100 px-1 rounded">/api/v1/health</code> requires no authentication — it is a connectivity check for EHR systems.
          </p>
        </div>
      </div>

      {/* Error Codes */}
      <div className="mt-8 bg-white rounded-xl shadow-lg p-6">
        <h3 className="text-xl font-bold text-gray-900 mb-4">Error Codes</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2 text-left font-medium text-gray-700">HTTP Code</th>
                <th className="px-4 py-2 text-left font-medium text-gray-700">Meaning</th>
                <th className="px-4 py-2 text-left font-medium text-gray-700">Common Causes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              <tr>
                <td className="px-4 py-2 font-mono">200</td>
                <td className="px-4 py-2 text-green-600">Success</td>
                <td className="px-4 py-2 text-gray-600">Request completed successfully</td>
              </tr>
              <tr>
                <td className="px-4 py-2 font-mono">400</td>
                <td className="px-4 py-2 text-yellow-600">Bad Request</td>
                <td className="px-4 py-2 text-gray-600">Invalid JSON, missing required fields, empty records array</td>
              </tr>
              <tr>
                <td className="px-4 py-2 font-mono">401</td>
                <td className="px-4 py-2 text-orange-600">Unauthorized</td>
                <td className="px-4 py-2 text-gray-600">Missing or invalid API key (EHR integration endpoints)</td>
              </tr>
              <tr>
                <td className="px-4 py-2 font-mono">403</td>
                <td className="px-4 py-2 text-orange-600">Forbidden</td>
                <td className="px-4 py-2 text-gray-600">API key valid but does not match requested agency_code</td>
              </tr>
              <tr>
                <td className="px-4 py-2 font-mono">404</td>
                <td className="px-4 py-2 text-orange-600">Not Found</td>
                <td className="px-4 py-2 text-gray-600">Resource ID does not exist</td>
              </tr>
              <tr>
                <td className="px-4 py-2 font-mono">500</td>
                <td className="px-4 py-2 text-red-600">Server Error</td>
                <td className="px-4 py-2 text-gray-600">Database error, validation engine failure</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* HL7 Message Types */}
      <div className="mt-8 bg-white rounded-xl shadow-lg p-6">
        <h3 className="text-xl font-bold text-gray-900 mb-4">HL7 ADT Message Types</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="border border-gray-200 rounded-lg p-4">
            <div className="text-lg font-bold text-blue-600">A01</div>
            <div className="text-sm font-medium text-gray-900">Admission</div>
            <div className="text-xs text-gray-700 mt-1">New patient admission to service</div>
          </div>
          <div className="border border-gray-200 rounded-lg p-4">
            <div className="text-lg font-bold text-purple-600">A03</div>
            <div className="text-sm font-medium text-gray-900">Discharge</div>
            <div className="text-xs text-gray-700 mt-1">Patient discharge from service</div>
          </div>
          <div className="border border-gray-200 rounded-lg p-4">
            <div className="text-lg font-bold text-green-600">A05</div>
            <div className="text-sm font-medium text-gray-900">Pre-Admit</div>
            <div className="text-xs text-gray-700 mt-1">Pending admission registration</div>
          </div>
          <div className="border border-gray-200 rounded-lg p-4">
            <div className="text-lg font-bold text-orange-600">A08</div>
            <div className="text-sm font-medium text-gray-900">Update</div>
            <div className="text-xs text-gray-700 mt-1">Patient information update</div>
          </div>
        </div>
      </div>
    </div>
  );
}
