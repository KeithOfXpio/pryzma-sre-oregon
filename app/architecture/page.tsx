'use client';

import { useState, useMemo } from 'react';
import {
  Database,
  Server,
  FileText,
  ArrowRight,
  ArrowDown,
  CheckCircle,
  Clock,
  Layers,
  Globe,
  Shield,
  Zap,
  Bot,
  Sparkles,
  X,
  Loader2,
} from 'lucide-react';
import { useRole } from '@/lib/role-context';

// AI Guide explanations for architecture components — built dynamically
function buildAiExplanations(agencyName: string, customerName: string, agencyCode: string, ehrSystem: string): Record<string, { title: string; explanation: string; keyPoints: string[] }> {
  return {
    ehr: {
      title: `${ehrSystem} EHR Integration`,
      explanation: `${ehrSystem} is the primary Electronic Health Record system used by ${customerName}. Patient demographics, encounters, diagnoses, and insurance information flow from ${ehrSystem} into Pryzma for state reporting. This integration ensures clinical staff continue working in their familiar EHR while Pryzma handles the complex ${agencyName} formatting requirements.`,
      keyPoints: [
        'Source of truth for patient demographics (PID segment)',
        'Encounter data maps to patient visits (PV1 segment)',
        'Diagnoses become DG1 segments in HL7 messages',
        'All data corrections must be made here, not in Pryzma',
      ],
    },
    manual: {
      title: 'Manual Entry Form',
      explanation: `The admission form provides a structured interface for entering new patient data when direct EHR integration is not available. The 8-tab workflow guides staff through all required ${agencyName} fields with real-time validation, catching errors before submission.`,
      keyPoints: [
        '8 tabs: Patient, Visit, Substance Use (3), Clinical, Assessments, Diagnosis, Insurance',
        'Pre-validation highlights errors before batch processing',
        'Maps directly to HL7 segments (PID, PV1, ZAA, DG1, IN1)',
        'Useful for data entry audits and manual overrides',
      ],
    },
    import: {
      title: 'CSV Batch Import',
      explanation: 'For bulk data migration or batch uploads from external systems, CSV import processes multiple patient records simultaneously. The system validates all records before committing, providing a detailed error report for any issues.',
      keyPoints: [
        'Supports bulk migration from legacy systems',
        'Pre-import validation catches formatting issues',
        `Maps CSV columns to ${agencyName} field requirements`,
        'Useful for historical data backfills',
      ],
    },
    validation: {
      title: `Validation Engine - ${agencyName} Rules`,
      explanation: `The validation engine implements all business rules from the ${agencyName} specification. Each record is checked against message-type-specific requirements (A01 vs A03 have different required fields), code table lookups, format validation, and cross-field logic.`,
      keyPoints: [
        'Message-type rules: A01 (Admit), A03 (Discharge), A05 (Pre-admit), A08 (Update)',
        'Code tables: Gender (01A-98A), Race, Drug Types, Discharge Status, etc.',
        'Format checks: SSN (9 digits), Medicaid (12 digits), dates, phone numbers',
        'Cross-field: Pregnant status requires Female gender, SMI/SED age requirements',
      ],
    },
    transform: {
      title: `Code Mapper - ${agencyName} Lookup Tables`,
      explanation: `${agencyName} requires specific coded values, not human-readable text. The Code Mapper transforms input like "Male" to "01A" or "Heroin" to "04A". Over 30 lookup tables contain 500+ valid codes that must match exactly.`,
      keyPoints: [
        'Gender: 01A (Male), 02A (Female), 97A (Other), 98A (Unknown)',
        'Race: 01A through 07A plus 97A (Unknown)',
        'Drug Types: 01A (Alcohol) through 99A (None)',
        `All codes from ${agencyName} Interface Design specification`,
      ],
    },
    hl7: {
      title: 'HL7 v2.8 Message Builder',
      explanation: `Generates compliant HL7 version 2.8 ADT (Admit/Discharge/Transfer) messages. Each message contains multiple segments with specific field positions. The ZAA segment is a custom ${agencyName} segment with 52 fields for behavioral health data.`,
      keyPoints: [
        `MSH: Message header with Agency Code ${agencyCode} (${customerName})`,
        'PID: Patient identification - 17 demographic fields',
        'PV1: Patient visit - admission/discharge dates and status',
        `ZAA: Custom behavioral health segment - 52 ${agencyName}-specific fields`,
        'DG1/IN1: Repeatable diagnosis and insurance segments',
      ],
    },
    scheduler: {
      title: 'Batch Scheduler - 5x Daily',
      explanation: `Automated batch processing runs 5 times daily to ensure timely submission to ${agencyName}. Each batch collects all pending records, processes them through validation and HL7 generation, and queues them for transmission.`,
      keyPoints: [
        'Schedule: 7:00 AM, 10:00 AM, 1:00 PM, 4:00 PM, 7:00 PM',
        'Processes records since last successful batch',
        'Tracks status: Pending → Processing → Completed/Failed',
        'Failed records enter rejection queue for remediation',
      ],
    },
    database: {
      title: 'PostgreSQL Database Schema',
      explanation: `The database stores all patient data, visit records, batch history, and rejection queue items. Tables are designed to mirror HL7 segment structure for efficient message generation. The schema supports the full ${agencyName} data model.`,
      keyPoints: [
        'patients: Demographics matching PID segment',
        'patient_visits: Admission/discharge matching PV1',
        'zaa_segments: All 52 behavioral health fields',
        'rejection_queue: Failed records with AI fix instructions',
        'ai_audit_log: Compliance tracking for all AI interactions',
      ],
    },
    metadata: {
      title: 'Field Metadata Catalog',
      explanation: `The field metadata layer eliminates hardcoded field mappings. Three tables (field_catalog, ehr_field_mappings, agency_field_mappings) document every field's journey from ${ehrSystem} through Pryzma to ${agencyName}. Adding a new field or supporting a new EHR becomes a data-only change — no code deploy needed.`,
      keyPoints: [
        'field_catalog: 80+ canonical field definitions with validation_key bridge',
        `ehr_field_mappings: ${ehrSystem} screen/field → Pryzma column (with transform type)`,
        `agency_field_mappings: Pryzma column → ${agencyName} HL7 segment/position`,
        'Validation mapping: DB column names → SHORT keys (dob, gender, smi_sed)',
        'Field Lineage page: Interactive tracing from EHR source to HL7 output',
      ],
    },
    mirth: {
      title: `${ehrSystem} Mirth Connect - HL7 Integration Engine`,
      explanation: `${ehrSystem} Mirth Connect is a healthcare integration engine. It handles HL7 message routing and transmission, seamlessly integrating with ${ehrSystem} EHR. Mirth reads generated messages, routes them based on type, and transmits to ${agencyName} via TCP/IP. ACK/NAK responses are parsed and fed back to Pryzma.`,
      keyPoints: [
        `${ehrSystem} Healthcare integration platform`,
        'Reads HL7 files from Pryzma output directory',
        `TCP/IP transmission to ${agencyName} state endpoint`,
        'Parses ACK (accepted) and NAK (rejected) responses',
        'Full audit trail of all transmissions',
      ],
    },
    dbhds: {
      title: `${agencyName} - State Reporting System`,
      explanation: `${agencyName} operates the Enterprise Data Warehouse (EDW) that receives all CSB submissions. ${agencyName} validates messages against their business rules and returns ACK for accepted records or NAK with error codes for rejections.`,
      keyPoints: [
        'EDW receives HL7 v2.8 ADT messages via TCP/IP',
        'Validates against state business rules',
        'ACK response: Record accepted into state system',
        'NAK response: Includes error code, segment, and field reference',
      ],
    },
    ai: {
      title: 'Delphi AI Monitor - Advisory Agent',
      explanation: `The AI State Reporting Agent provides intelligent oversight of the submission process. It analyzes validation errors, generates ${ehrSystem} fix instructions, monitors batch health, and answers questions about ${agencyName} requirements. Critically, the AI is advisory-only - it never modifies data automatically.`,
      keyPoints: [
        `Error Analysis: AI explains why errors occurred and how to fix in ${ehrSystem}`,
        'Batch Monitoring: Tracks success rates, trends, and generates alerts',
        `Knowledge Assistant: Answers questions about ${agencyName} rules and HL7 formats`,
        'All interactions logged in ai_audit_log for compliance',
        `Advisory-only: Staff must make all corrections in ${ehrSystem} EHR`,
      ],
    },
  };
}

export default function ArchitecturePage() {
  const [activeLayer, setActiveLayer] = useState<string | null>(null);
  const [guideMode, setGuideMode] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<{ title: string; explanation: string; keyPoints: string[] } | null>(null);
  const [loadingExplanation, setLoadingExplanation] = useState(false);

  const { currentCustomer, currentAgency } = useRole();
  const agencyName = currentCustomer?.agency_name || currentAgency.name || 'DBHDS';
  const customerName = currentCustomer?.name || 'CSB';
  const agencyCode = currentCustomer?.agency_reporting_code || currentAgency.code || '23A';
  const ehrSystem = currentCustomer?.ehr_system || 'NextGen';

  const aiExplanations = useMemo(
    () => buildAiExplanations(agencyName, customerName, agencyCode, ehrSystem),
    [agencyName, customerName, agencyCode, ehrSystem]
  );

  const handleComponentClick = async (componentId: string) => {
    if (guideMode) {
      setLoadingExplanation(true);
      // Simulate AI thinking delay for demo effect
      await new Promise((resolve) => setTimeout(resolve, 500));
      setAiExplanation(aiExplanations[componentId] || null);
      setLoadingExplanation(false);
    } else {
      setActiveLayer(activeLayer === componentId ? null : componentId);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* AI Guide Mode Panel */}
      {guideMode && aiExplanation && (
        <div className="fixed top-20 right-4 w-96 bg-white rounded-xl shadow-2xl border-2 border-purple-400 z-50 max-h-[80vh] overflow-y-auto">
          <div className="bg-gradient-to-r from-purple-600 to-blue-600 text-white p-4 rounded-t-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5" />
                <span className="font-bold">AI Guide</span>
              </div>
              <button
                onClick={() => setAiExplanation(null)}
                className="p-1 hover:bg-white/20 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="p-4">
            <h3 className="font-bold text-gray-900 text-lg mb-2">{aiExplanation.title}</h3>
            <p className="text-gray-700 text-sm mb-4">{aiExplanation.explanation}</p>
            <div className="bg-purple-50 rounded-lg p-3">
              <h4 className="font-semibold text-purple-900 text-sm mb-2">Key Points:</h4>
              <ul className="space-y-1">
                {aiExplanation.keyPoints.map((point, i) => (
                  <li key={i} className="text-sm text-purple-800 flex items-start gap-2">
                    <span className="text-purple-500 mt-1">•</span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Loading indicator */}
      {loadingExplanation && (
        <div className="fixed top-20 right-4 w-96 bg-white rounded-xl shadow-2xl border-2 border-purple-400 z-50 p-8">
          <div className="flex items-center justify-center gap-3">
            <Loader2 className="w-6 h-6 text-purple-600 animate-spin" />
            <span className="text-gray-700">AI analyzing component...</span>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">System Architecture</h1>
          <p className="mt-2 text-gray-600">
            Pryzma State Reporting Engine - {agencyName} Submission System
          </p>
        </div>
        <button
          onClick={() => {
            setGuideMode(!guideMode);
            if (guideMode) {
              setAiExplanation(null);
            }
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all ${
            guideMode
              ? 'bg-purple-600 text-white shadow-lg'
              : 'bg-gray-100 text-gray-700 hover:bg-purple-100 hover:text-purple-700'
          }`}
        >
          <Sparkles className={`w-5 h-5 ${guideMode ? 'animate-pulse' : ''}`} />
          {guideMode ? 'AI Guide ON' : 'AI Guide Mode'}
        </button>
      </div>

      {/* Guide Mode Instructions */}
      {guideMode && !aiExplanation && (
        <div className="mb-6 bg-gradient-to-r from-purple-50 to-blue-50 border-2 border-purple-200 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <Sparkles className="w-6 h-6 text-purple-600 animate-pulse" />
            <div>
              <p className="font-semibold text-purple-900">AI Guide Mode Active</p>
              <p className="text-sm text-purple-700">Click any component in the diagram to get an AI-powered explanation</p>
            </div>
          </div>
        </div>
      )}

      {/* Architecture Overview Diagram */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-8">
        <h2 className="text-xl font-bold text-gray-900 mb-6">System Overview</h2>

        {/* Main Flow Diagram */}
        <div className="relative">
          {/* Row 1: Data Sources */}
          <div className="flex justify-center mb-4">
            <div className="text-center text-sm font-medium text-gray-700 bg-gray-100 px-4 py-1 rounded-full">
              DATA SOURCES
            </div>
          </div>

          <div className="flex justify-center gap-4 mb-6">
            <div
              className={`border-2 rounded-lg p-4 w-40 text-center cursor-pointer transition-all ${activeLayer === 'ehr' ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-blue-300'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
              onClick={() => handleComponentClick('ehr')}
            >
              <Server className="w-8 h-8 mx-auto mb-2 text-blue-600" />
              <div className="font-semibold text-gray-900">{ehrSystem} EHR</div>
              <div className="text-xs text-gray-500">Patient Records</div>
            </div>
            <div
              className={`border-2 rounded-lg p-4 w-40 text-center cursor-pointer transition-all ${activeLayer === 'manual' ? 'border-green-500 bg-green-50' : 'border-gray-200 hover:border-green-300'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
              onClick={() => handleComponentClick('manual')}
            >
              <FileText className="w-8 h-8 mx-auto mb-2 text-green-600" />
              <div className="font-semibold text-gray-900">Manual Entry</div>
              <div className="text-xs text-gray-700">Admission Form</div>
            </div>
            <div
              className={`border-2 rounded-lg p-4 w-40 text-center cursor-pointer transition-all ${activeLayer === 'import' ? 'border-purple-500 bg-purple-50' : 'border-gray-200 hover:border-purple-300'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
              onClick={() => handleComponentClick('import')}
            >
              <Layers className="w-8 h-8 mx-auto mb-2 text-purple-600" />
              <div className="font-semibold text-gray-900">CSV Import</div>
              <div className="text-xs text-gray-700">Batch Upload</div>
            </div>
          </div>

          {/* Arrow */}
          <div className="flex justify-center mb-6">
            <ArrowDown className="w-8 h-8 text-gray-600" />
          </div>

          {/* Row 2: Pryzma Core */}
          <div className="flex justify-center mb-4">
            <div className="text-center text-sm font-medium text-gray-700 bg-gray-100 px-4 py-1 rounded-full">
              PRYZMA SRE CORE
            </div>
          </div>

          <div className="bg-gradient-to-r from-blue-50 to-blue-100 border-2 border-blue-300 rounded-xl p-6 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div
                className={`bg-white rounded-lg p-4 text-center cursor-pointer transition-all ${activeLayer === 'validation' ? 'ring-2 ring-yellow-500' : 'hover:shadow-md'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
                onClick={() => handleComponentClick('validation')}
              >
                <Shield className="w-8 h-8 mx-auto mb-2 text-yellow-600" />
                <div className="font-semibold text-gray-900">Validation Engine</div>
                <div className="text-xs text-gray-500">{agencyName} Rules</div>
              </div>
              <div
                className={`bg-white rounded-lg p-4 text-center cursor-pointer transition-all ${activeLayer === 'transform' ? 'ring-2 ring-purple-500' : 'hover:shadow-md'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
                onClick={() => handleComponentClick('transform')}
              >
                <Zap className="w-8 h-8 mx-auto mb-2 text-purple-600" />
                <div className="font-semibold text-gray-900">Code Mapper</div>
                <div className="text-xs text-gray-700">Lookup Tables</div>
              </div>
              <div
                className={`bg-white rounded-lg p-4 text-center cursor-pointer transition-all ${activeLayer === 'hl7' ? 'ring-2 ring-green-500' : 'hover:shadow-md'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
                onClick={() => handleComponentClick('hl7')}
              >
                <FileText className="w-8 h-8 mx-auto mb-2 text-green-600" />
                <div className="font-semibold text-gray-900">HL7 Builder</div>
                <div className="text-xs text-gray-700">v2.8 ADT Messages</div>
              </div>
              <div
                className={`bg-white rounded-lg p-4 text-center cursor-pointer transition-all ${activeLayer === 'scheduler' ? 'ring-2 ring-blue-500' : 'hover:shadow-md'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
                onClick={() => handleComponentClick('scheduler')}
              >
                <Clock className="w-8 h-8 mx-auto mb-2 text-blue-600" />
                <div className="font-semibold text-gray-900">Scheduler</div>
                <div className="text-xs text-gray-700">5x Daily Batches</div>
              </div>
            </div>

            {/* Database, Metadata, and AI Row */}
            <div className="mt-4 flex justify-center gap-4 flex-wrap">
              <div
                className={`bg-white rounded-lg p-4 text-center w-52 cursor-pointer transition-all ${activeLayer === 'database' ? 'ring-2 ring-orange-500' : 'hover:shadow-md'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
                onClick={() => handleComponentClick('database')}
              >
                <Database className="w-8 h-8 mx-auto mb-2 text-orange-600" />
                <div className="font-semibold text-gray-900">PostgreSQL Database</div>
                <div className="text-xs text-gray-700">Patients, Visits, Batches, Rejections</div>
              </div>
              <div
                className={`bg-white rounded-lg p-4 text-center w-52 cursor-pointer transition-all ${activeLayer === 'metadata' ? 'ring-2 ring-indigo-500' : 'hover:shadow-md'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
                onClick={() => handleComponentClick('metadata')}
              >
                <Layers className="w-8 h-8 mx-auto mb-2 text-indigo-600" />
                <div className="font-semibold text-gray-900">Field Metadata</div>
                <div className="text-xs text-gray-700">EHR → Pryzma → HL7 Mapping</div>
              </div>
              <div
                className={`bg-white rounded-lg p-4 text-center w-52 cursor-pointer transition-all ${activeLayer === 'ai' ? 'ring-2 ring-purple-500' : 'hover:shadow-md'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
                onClick={() => handleComponentClick('ai')}
              >
                <Bot className="w-8 h-8 mx-auto mb-2 text-purple-600" />
                <div className="font-semibold text-gray-900">AI Monitor</div>
                <div className="text-xs text-gray-700">Delphi AI Analysis & Insights</div>
              </div>
            </div>
          </div>

          {/* Arrow */}
          <div className="flex justify-center mb-6">
            <ArrowDown className="w-8 h-8 text-gray-600" />
          </div>

          {/* Row 3: Integration */}
          <div className="flex justify-center mb-4">
            <div className="text-center text-sm font-medium text-gray-700 bg-gray-100 px-4 py-1 rounded-full">
              INTEGRATION LAYER
            </div>
          </div>

          <div className="flex justify-center gap-4 mb-6">
            <div
              className={`border-2 rounded-lg p-4 w-48 text-center cursor-pointer transition-all ${activeLayer === 'mirth' ? 'border-orange-500 bg-orange-50' : 'border-gray-200 hover:border-orange-300'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
              onClick={() => handleComponentClick('mirth')}
            >
              <Server className="w-8 h-8 mx-auto mb-2 text-orange-600" />
              <div className="font-semibold text-gray-900">{ehrSystem} Mirth</div>
              <div className="text-xs text-gray-500">HL7 Router / TCP Sender</div>
            </div>
          </div>

          {/* Arrow */}
          <div className="flex justify-center mb-6">
            <ArrowDown className="w-8 h-8 text-gray-600" />
          </div>

          {/* Row 4: Destination */}
          <div className="flex justify-center mb-4">
            <div className="text-center text-sm font-medium text-gray-700 bg-gray-100 px-4 py-1 rounded-full">
              STATE SYSTEM
            </div>
          </div>

          <div className="flex justify-center">
            <div
              className={`border-2 rounded-lg p-4 w-56 text-center cursor-pointer transition-all ${activeLayer === 'dbhds' ? 'border-red-500 bg-red-50' : 'border-gray-200 hover:border-red-300'} ${guideMode ? 'ring-2 ring-purple-300 ring-offset-2' : ''}`}
              onClick={() => handleComponentClick('dbhds')}
            >
              <Globe className="w-8 h-8 mx-auto mb-2 text-red-600" />
              <div className="font-semibold text-gray-900">{agencyName}</div>
              <div className="text-xs text-gray-500">State Reporting System</div>
              <div className="text-xs text-gray-400 mt-1">ACK/NAK Responses</div>
            </div>
          </div>
        </div>

        {/* Detail Panel */}
        {activeLayer && (
          <div className="mt-8 p-4 bg-gray-50 rounded-lg border border-gray-200">
            {activeLayer === 'ehr' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">{ehrSystem} EHR Integration</h3>
                <p className="text-gray-600 text-sm">Electronic Health Record system containing patient demographics, encounters, diagnoses, and insurance information. Data can be pulled via API or exported for batch processing.</p>
              </div>
            )}
            {activeLayer === 'manual' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">Manual Entry Form</h3>
                <p className="text-gray-600 text-sm">Web-based admission form with 8 tabs covering Patient, Visit, Substance (Primary/Secondary/Tertiary), Clinical, Assessments, Diagnosis, and Insurance data. Pre-validation highlights errors before submission.</p>
              </div>
            )}
            {activeLayer === 'import' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">CSV Batch Import</h3>
                <p className="text-gray-600 text-sm">Upload CSV files containing multiple patient records for batch processing. System validates all records and reports errors before committing to database.</p>
              </div>
            )}
            {activeLayer === 'validation' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">Validation Engine</h3>
                <p className="text-gray-600 text-sm mb-2">Implements {agencyName} business rules:</p>
                <ul className="text-sm text-gray-600 list-disc list-inside space-y-1">
                  <li>Required field validation per message type (A01, A03, A05, A08)</li>
                  <li>Code table lookups (Gender, Race, Discharge Status, Drug Types, etc.)</li>
                  <li>Format validation (SSN, dates, phone, Medicaid numbers)</li>
                  <li>Cross-field rules (Pregnant status vs Gender, SMI/SED vs Age)</li>
                  <li>Date range validation (DOB, Admission, Discharge)</li>
                </ul>
              </div>
            )}
            {activeLayer === 'transform' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">Code Mapper</h3>
                <p className="text-gray-600 text-sm mb-2">Maps input values to {agencyName}-approved codes:</p>
                <ul className="text-sm text-gray-600 list-disc list-inside space-y-1">
                  <li>30+ lookup tables with 500+ valid codes</li>
                  <li>Gender, Race, Hispanic Origin, Military Status</li>
                  <li>Discharge Status, Referral Source, Residence Type</li>
                  <li>Drug Types, Methods, Frequency, Age at First Use</li>
                  <li>Insurance Types, Transaction Types, Assessment Actions</li>
                </ul>
              </div>
            )}
            {activeLayer === 'hl7' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">HL7 v2.8 Message Builder</h3>
                <p className="text-gray-600 text-sm mb-2">Generates compliant ADT messages with segments:</p>
                <ul className="text-sm text-gray-600 list-disc list-inside space-y-1">
                  <li><strong>MSH</strong> - Message Header (Agency: {agencyCode})</li>
                  <li><strong>EVN</strong> - Event Type (A01/A03/A05/A08)</li>
                  <li><strong>PID</strong> - Patient Identification (17 fields)</li>
                  <li><strong>PV1</strong> - Patient Visit (Admission, Discharge)</li>
                  <li><strong>ZAA</strong> - Behavioral Health Custom (52 fields)</li>
                  <li><strong>DG1</strong> - Diagnosis (repeatable)</li>
                  <li><strong>IN1</strong> - Insurance (repeatable)</li>
                </ul>
              </div>
            )}
            {activeLayer === 'scheduler' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">Batch Scheduler</h3>
                <p className="text-gray-600 text-sm mb-2">Automated submission schedule:</p>
                <ul className="text-sm text-gray-600 list-disc list-inside space-y-1">
                  <li>5x daily: 7:00 AM, 10:00 AM, 1:00 PM, 4:00 PM, 7:00 PM</li>
                  <li>Processes all pending records since last batch</li>
                  <li>Tracks batch status: Pending → Processing → Completed/Failed</li>
                  <li>Records validation errors and rejection queue items</li>
                </ul>
              </div>
            )}
            {activeLayer === 'database' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">PostgreSQL Database</h3>
                <p className="text-gray-600 text-sm mb-2">Core data tables:</p>
                <ul className="text-sm text-gray-600 list-disc list-inside space-y-1">
                  <li><strong>patients</strong> - Demographics, SSN, contact info</li>
                  <li><strong>patient_visits</strong> - Admission/discharge records</li>
                  <li><strong>zaa_segments</strong> - Behavioral health data (52 fields)</li>
                  <li><strong>diagnoses</strong> - ICD-10 codes per visit</li>
                  <li><strong>insurances</strong> - Coverage information</li>
                  <li><strong>batches</strong> - Submission tracking</li>
                  <li><strong>rejection_queue</strong> - Failed records for remediation</li>
                </ul>
              </div>
            )}
            {activeLayer === 'metadata' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">Field Metadata Catalog</h3>
                <p className="text-gray-600 text-sm mb-2">Metadata-driven field mapping eliminates hardcoded mappings:</p>
                <ul className="text-sm text-gray-600 list-disc list-inside space-y-1">
                  <li><strong>field_catalog</strong> - 80+ canonical field definitions with validation_key bridge</li>
                  <li><strong>ehr_field_mappings</strong> - {ehrSystem} screen/field to Pryzma column mapping</li>
                  <li><strong>agency_field_mappings</strong> - Pryzma column to {agencyName} HL7 position mapping</li>
                  <li><strong>validation_key</strong> - Bridges DB column names to SHORT validation keys (dob, gender, smi_sed)</li>
                  <li>Adding new fields or EHR systems is a data-only change — no code deploy</li>
                </ul>
                <p className="text-gray-600 text-sm mt-2"><strong>Explore:</strong> <a href="/field-lineage" className="text-indigo-600 hover:underline">Field Lineage page</a> shows the full journey of every field.</p>
              </div>
            )}
            {activeLayer === 'mirth' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">{ehrSystem} Mirth Connect</h3>
                <p className="text-gray-600 text-sm mb-2">{ehrSystem} Healthcare integration engine:</p>
                <ul className="text-sm text-gray-600 list-disc list-inside space-y-1">
                  <li>{ehrSystem} Healthcare integration platform</li>
                  <li>Reads HL7 files from output directory</li>
                  <li>Routes messages based on type and destination</li>
                  <li>TCP/IP transmission to {agencyName} endpoint</li>
                  <li>Receives and parses ACK/NAK responses</li>
                  <li>Logs all transactions for audit trail</li>
                </ul>
              </div>
            )}
            {activeLayer === 'dbhds' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">{agencyName}</h3>
                <p className="text-gray-600 text-sm mb-2">State reporting system:</p>
                <ul className="text-sm text-gray-600 list-disc list-inside space-y-1">
                  <li>Receives ADT messages via HL7 v2.8</li>
                  <li>Validates against state business rules</li>
                  <li>Returns ACK (accepted) or NAK (rejected) responses</li>
                  <li>NAK includes error codes and field references</li>
                  <li>Rejected records enter remediation workflow</li>
                </ul>
              </div>
            )}
            {activeLayer === 'ai' && (
              <div>
                <h3 className="font-bold text-gray-900 mb-2">AI State Reporting Monitor</h3>
                <p className="text-gray-600 text-sm mb-2">Delphi AI-powered oversight and analysis:</p>
                <ul className="text-sm text-gray-600 list-disc list-inside space-y-1">
                  <li><strong>Error Analysis</strong> - Analyzes validation errors and generates {ehrSystem} fix instructions</li>
                  <li><strong>Batch Monitoring</strong> - Tracks batch health, success rates, and trends</li>
                  <li><strong>Alert Generation</strong> - Creates alerts for rejection spikes, SLA breaches</li>
                  <li><strong>Knowledge Assistant</strong> - Answers questions about {agencyName} rules and system usage</li>
                  <li><strong>Insights</strong> - AI-generated summaries and recommendations</li>
                </ul>
                <p className="text-gray-600 text-sm mt-2"><strong>Note:</strong> AI is advisory-only. All data fixes must be made in {ehrSystem} EHR.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Data Flow */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-8">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Data Flow</h2>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {[
            { step: '1', name: 'Input', desc: 'Patient data entered', color: 'bg-blue-500' },
            { step: '2', name: 'Validate', desc: '70+ rule checks', color: 'bg-yellow-500' },
            { step: '3', name: 'Transform', desc: 'Code mapping', color: 'bg-purple-500' },
            { step: '4', name: 'Build HL7', desc: 'Generate message', color: 'bg-green-500' },
            { step: '5', name: 'Queue', desc: 'Batch staging', color: 'bg-indigo-500' },
            { step: '6', name: 'Transmit', desc: 'Mirth sends', color: 'bg-orange-500' },
            { step: '7', name: 'Respond', desc: 'ACK/NAK', color: 'bg-red-500' },
          ].map((item, index, arr) => (
            <div key={item.step} className="flex items-center">
              <div className={`${item.color} text-white px-4 py-3 rounded-lg text-center min-w-[100px]`}>
                <div className="text-xs opacity-80">Step {item.step}</div>
                <div className="font-semibold">{item.name}</div>
                <div className="text-xs opacity-80">{item.desc}</div>
              </div>
              {index < arr.length - 1 && (
                <ArrowRight className="w-6 h-6 text-gray-600 mx-1" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Technology Stack */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl shadow-lg p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Frontend</h3>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>Next.js 14</strong> - React Framework</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>TypeScript</strong> - Type Safety</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>Tailwind CSS</strong> - Styling</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>Lucide Icons</strong> - UI Icons</span>
            </li>
          </ul>
        </div>

        <div className="bg-white rounded-xl shadow-lg p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Backend</h3>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>Next.js API Routes</strong> - REST APIs</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>PostgreSQL</strong> - Database</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>pg</strong> - DB Driver</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>Node.js</strong> - Runtime</span>
            </li>
          </ul>
        </div>

        <div className="bg-white rounded-xl shadow-lg p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Infrastructure</h3>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>Railway</strong> - Hosting (Demo)</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>GitHub</strong> - Source Control</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>{ehrSystem} Mirth</strong> - HL7 Integration</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <span><strong>TCP/IP</strong> - State Transmission</span>
            </li>
          </ul>
        </div>

        <div className="bg-gradient-to-r from-green-50 to-blue-50 rounded-xl shadow-lg p-6 border border-green-200">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Production Deployment</h3>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <span><strong>AWS RDS PostgreSQL</strong> - Production Database</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <span><strong>Multi-Factor Authentication</strong> - Required for all users</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <span><strong>AWS IAM</strong> - Role-based access control</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <span><strong>TLS 1.3</strong> - Encrypted transmission</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <span><strong>HIPAA Compliant</strong> - PHI data protection</span>
            </li>
          </ul>
          <p className="text-xs text-gray-700 mt-3">
            Note: Uses Railway PostgreSQL for demo. Production uses AWS RDS PostgreSQL with full MFA enforcement.
          </p>
        </div>
      </div>

      {/* AI Features Section */}
      <div className="mt-8 bg-gradient-to-r from-purple-50 to-blue-50 rounded-xl shadow-lg p-6 border border-purple-200">
        <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          <Bot className="w-6 h-6 text-purple-600" />
          AI State Reporting Agent
        </h2>
        <p className="text-gray-600 mb-4">
          Powered by Delphi AI (Anthropic), the AI agent provides advisory-only oversight of state reporting operations.
          All data corrections must be made in {ehrSystem} EHR - the agent provides guidance on what to fix and how.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-lg p-4">
            <h4 className="font-semibold text-purple-900 mb-2">Error Analysis</h4>
            <p className="text-sm text-gray-600">AI analyzes validation errors and generates step-by-step {ehrSystem} fix instructions</p>
          </div>
          <div className="bg-white rounded-lg p-4">
            <h4 className="font-semibold text-purple-900 mb-2">Batch Monitoring</h4>
            <p className="text-sm text-gray-600">Real-time tracking of batch health, success rates, and trend analysis</p>
          </div>
          <div className="bg-white rounded-lg p-4">
            <h4 className="font-semibold text-purple-900 mb-2">Alert Generation</h4>
            <p className="text-sm text-gray-600">Automatic alerts for rejection spikes, SLA breaches, and recurring errors</p>
          </div>
          <div className="bg-white rounded-lg p-4">
            <h4 className="font-semibold text-purple-900 mb-2">Knowledge Assistant</h4>
            <p className="text-sm text-gray-600">AI chatbot answers questions about {agencyName} rules, HL7 segments, and system usage</p>
          </div>
        </div>
        <div className="mt-4 text-sm text-gray-700">
          <strong>Configuration:</strong> Set <code className="bg-gray-100 px-1 rounded">ANTHROPIC_API_KEY</code> environment variable.
          AI can be enabled/disabled via <code className="bg-gray-100 px-1 rounded">AI_ENABLED</code> setting or the AI Monitor dashboard.
        </div>
      </div>
    </div>
  );
}
