'use client';

import { useState, useMemo } from 'react';
import {
  BookOpen,
  Database,
  Shield,
  Code,
  FileText,
  Search,
  ChevronDown,
  ChevronRight,
  Radio,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Info,
  Workflow,
  Server,
  HardDrive,
} from 'lucide-react';
import { useLookups, type LookupOption } from '@/lib/hooks/use-lookups';
import { useRole } from '@/lib/role-context';

// Code table metadata — maps DB table names to HL7 segment/field positions
const CODE_TABLE_META: Array<{ id: string; dbTable: string; name: string; segment: string; field: string }> = [
  { id: 'gender', dbTable: 'gender', name: 'Gender (PID-8)', segment: 'PID', field: '8' },
  { id: 'race', dbTable: 'race', name: 'Race (PID-10)', segment: 'PID', field: '10' },
  { id: 'hispanic', dbTable: 'hispanic_origin', name: 'Hispanic Origin (PID-22)', segment: 'PID', field: '22' },
  { id: 'military', dbTable: 'military_status', name: 'Military Status (PID-27)', segment: 'PID', field: '27' },
  { id: 'patientClass', dbTable: 'patient_class', name: 'Patient Class (PV1-2)', segment: 'PV1', field: '2' },
  { id: 'referral', dbTable: 'referral_source', name: 'Referral Source (PV1-16)', segment: 'PV1', field: '16' },
  { id: 'discharge', dbTable: 'discharge_status', name: 'Discharge Status (PV1-36)', segment: 'PV1', field: '36' },
  { id: 'residence', dbTable: 'type_of_residence', name: 'Type of Residence (ZAA-1)', segment: 'ZAA', field: '1' },
  { id: 'school', dbTable: 'school_attendance', name: 'School Attendance (ZAA-2)', segment: 'ZAA', field: '2' },
  { id: 'education', dbTable: 'education', name: 'Education Level (ZAA-3)', segment: 'ZAA', field: '3' },
  { id: 'employment', dbTable: 'employment', name: 'Employment Status (ZAA-4)', segment: 'ZAA', field: '4' },
  { id: 'priorEpisodes', dbTable: 'prior_episodes', name: 'Prior Episodes (ZAA-5)', segment: 'ZAA', field: '5' },
  { id: 'drugType', dbTable: 'drug_type', name: 'Drug Type (ZAA-6,10,14)', segment: 'ZAA', field: '6/10/14' },
  { id: 'method', dbTable: 'method_of_use', name: 'Method of Use (ZAA-7,11,15)', segment: 'ZAA', field: '7/11/15' },
  { id: 'frequency', dbTable: 'frequency_of_use', name: 'Frequency of Use (ZAA-8,12,16)', segment: 'ZAA', field: '8/12/16' },
  { id: 'ageFirstUse', dbTable: 'age_first_use', name: 'Age at First Use (ZAA-9,13,17)', segment: 'ZAA', field: '9/13/17' },
  { id: 'genderIdentity', dbTable: 'gender_identity', name: 'Gender Identity (ZAA-19)', segment: 'ZAA', field: '19' },
  { id: 'smiSed', dbTable: 'smi_sed', name: 'SMI/SED Status (ZAA-20)', segment: 'ZAA', field: '20' },
  { id: 'insurance', dbTable: 'insurance_type', name: 'Insurance Type (IN1-15)', segment: 'IN1', field: '15' },
  { id: 'diagnosisType', dbTable: 'diagnosis_type', name: 'Diagnosis Type (DG1-6)', segment: 'DG1', field: '6' },
  { id: 'messageType', dbTable: 'message_type', name: 'Message Type (MSH-9)', segment: 'MSH', field: '9' },
  { id: 'transaction', dbTable: 'transaction_type', name: 'Transaction Type (ZAA-23)', segment: 'ZAA', field: '23' },
];

// Build HL7 segment reference with dynamic agency code
function buildHL7Segments(agencyCode: string, ehrSystem: string) {
  return [
    {
      segment: 'MSH',
      name: 'Message Header',
      description: 'Contains message metadata including sending/receiving applications, message type, and version.',
      fields: [
        { pos: '1', name: 'Field Separator', value: '|' },
        { pos: '2', name: 'Encoding Characters', value: '^~\\&' },
        { pos: '3', name: 'Sending Application', value: ehrSystem },
        { pos: '4', name: 'Sending Facility', value: `${agencyCode} (Agency Code)` },
        { pos: '5', name: 'Receiving Application', value: 'CSBDE' },
        { pos: '6', name: 'Receiving Facility', value: 'DBHDSADED' },
        { pos: '7', name: 'Date/Time of Message', value: 'YYYYMMDDHHMMSS' },
        { pos: '9', name: 'Message Type', value: 'ADT^A01 or ADT^A03' },
        { pos: '10', name: 'Message Control ID', value: 'Unique identifier' },
        { pos: '11', name: 'Processing ID', value: 'P (Production)' },
        { pos: '12', name: 'Version ID', value: '2.8' },
      ],
    },
    {
      segment: 'EVN',
      name: 'Event Type',
      description: 'Contains event-specific information about the trigger event.',
      fields: [
        { pos: '2', name: 'Recorded Date/Time', value: 'YYYYMMDDHHMMSS' },
        { pos: '5', name: 'Operator ID', value: 'SYSTEM^Pryzma^SRE' },
        { pos: '6', name: 'Event Occurred', value: 'YYYYMMDDHHMMSS' },
        { pos: '7', name: 'Event Facility', value: `${agencyCode} (Agency Code)` },
      ],
    },
    {
      segment: 'PID',
      name: 'Patient Identification',
      description: 'Contains patient demographic and identification information.',
      fields: [
        { pos: '2', name: 'Patient ID', value: 'Consumer ID^^^Agency^PI', required: true },
        { pos: '5', name: 'Patient Name', value: 'Last^First^Middle', required: true },
        { pos: '7', name: 'Date of Birth', value: 'YYYYMMDD', required: true },
        { pos: '8', name: 'Administrative Sex', value: 'Gender Code', required: true },
        { pos: '10', name: 'Race', value: 'Race Code' },
        { pos: '11', name: 'Patient Address', value: 'Street^^City^State^ZIP' },
        { pos: '13', name: 'Phone Number', value: '(XXX)XXX-XXXX' },
        { pos: '19', name: 'SSN', value: 'XXXXXXXXX (no dashes)' },
        { pos: '22', name: 'Ethnic Group', value: 'Hispanic Origin Code' },
        { pos: '27', name: 'Veterans Military Status', value: 'Military Status Code' },
      ],
    },
    {
      segment: 'PV1',
      name: 'Patient Visit',
      description: 'Contains visit-specific information including admission and discharge details.',
      fields: [
        { pos: '2', name: 'Patient Class', value: 'O/I/E/P/N', required: true },
        { pos: '3', name: 'Assigned Patient Location', value: 'Agency^^^Facility' },
        { pos: '16', name: 'Referral Source', value: 'Referral Source Code' },
        { pos: '36', name: 'Discharge Disposition', value: 'Discharge Status Code' },
        { pos: '44', name: 'Admit Date/Time', value: 'YYYYMMDD', required: true },
        { pos: '45', name: 'Discharge Date/Time', value: 'YYYYMMDD (A03 only)' },
      ],
    },
    {
      segment: 'ZAA',
      name: 'Custom Behavioral Health Segment',
      description: 'Custom segment for behavioral health data per state reporting requirements.',
      fields: [
        { pos: '1', name: 'Type of Residence', value: 'Residence Code' },
        { pos: '2', name: 'School Attendance', value: 'School Code' },
        { pos: '3', name: 'Education Level', value: 'Education Code' },
        { pos: '4', name: 'Employment Status', value: 'Employment Code' },
        { pos: '5', name: 'Prior Episodes', value: 'Prior Episodes Code' },
        { pos: '6-9', name: 'Primary Substance', value: 'Drug/Method/Freq/Age' },
        { pos: '10-13', name: 'Secondary Substance', value: 'Drug/Method/Freq/Age' },
        { pos: '14-17', name: 'Tertiary Substance', value: 'Drug/Method/Freq/Age' },
        { pos: '18', name: 'Pregnant', value: 'Yes/No Code' },
        { pos: '19', name: 'Gender Identity', value: 'Gender Identity Code' },
        { pos: '20', name: 'SMI/SED Status', value: 'SMI/SED Code' },
        { pos: '21', name: 'Independent Living', value: 'Yes/No Code' },
        { pos: '23', name: 'Transaction Type', value: 'A/C/D' },
      ],
    },
    {
      segment: 'DG1',
      name: 'Diagnosis',
      description: 'Contains diagnosis information using ICD-10 codes.',
      fields: [
        { pos: '1', name: 'Set ID', value: 'Sequential number' },
        { pos: '3', name: 'Diagnosis Code', value: 'ICD10^Description^ICD10' },
        { pos: '5', name: 'Diagnosis Date/Time', value: 'YYYYMMDD' },
        { pos: '6', name: 'Diagnosis Type', value: 'A/F/W/D' },
      ],
    },
    {
      segment: 'IN1',
      name: 'Insurance',
      description: 'Contains insurance coverage information.',
      fields: [
        { pos: '1', name: 'Set ID', value: 'Sequential number' },
        { pos: '2', name: 'Insurance Plan ID', value: 'Plan identifier' },
        { pos: '3', name: 'Insurance Company ID', value: 'Company identifier' },
        { pos: '4', name: 'Insurance Type', value: 'Insurance Type Code' },
        { pos: '15', name: 'Medicaid Number', value: 'State Medicaid ID' },
      ],
    },
  ];
}

// Validation Rules
const validationRules = [
  { id: 'DBHDS_001', field: 'PID-2', name: 'Consumer ID Required', severity: 'FATAL', description: 'Consumer ID must be present for all messages' },
  { id: 'DBHDS_002', field: 'PID-5.2', name: 'First Name Required', severity: 'FATAL', description: 'Patient first name is required' },
  { id: 'DBHDS_003', field: 'PID-5.1', name: 'Last Name Required', severity: 'FATAL', description: 'Patient last name is required' },
  { id: 'DBHDS_004', field: 'PID-7', name: 'DOB Required (A01/A03)', severity: 'FATAL', description: 'Date of birth is required for Admit and Discharge messages' },
  { id: 'DBHDS_005', field: 'PID-8', name: 'Gender Required (A01/A03)', severity: 'FATAL', description: 'Gender code is required for Admit and Discharge messages' },
  { id: 'DBHDS_006', field: 'PV1-44', name: 'Admission Date Required', severity: 'FATAL', description: 'Admission date is required for all messages' },
  { id: 'DBHDS_007', field: 'PV1-45', name: 'Discharge Date Required (A03)', severity: 'FATAL', description: 'Discharge date is required for Discharge messages' },
  { id: 'DBHDS_008', field: 'PV1-36', name: 'Discharge Status Required (A03)', severity: 'FATAL', description: 'Discharge status is required for Discharge messages' },
  { id: 'DBHDS_009', field: 'PID-10', name: 'Race Recommended', severity: 'WARNING', description: 'Race code is recommended but not required' },
  { id: 'DBHDS_010', field: 'PID-27', name: 'Military Status Recommended', severity: 'WARNING', description: 'Military status is recommended for reporting' },
  { id: 'DBHDS_011', field: 'PV1-16', name: 'Referral Source Recommended', severity: 'WARNING', description: 'Referral source helps track admission pathways' },
  { id: 'DBHDS_012', field: 'ZAA-1', name: 'Type of Residence', severity: 'WARNING', description: 'Living situation at time of admission' },
  { id: 'DBHDS_013', field: 'ZAA-6', name: 'Primary Substance', severity: 'WARNING', description: 'Primary substance of abuse (for SUD treatment)' },
];

export default function HelpPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedSection, setExpandedSection] = useState<string | null>('overview');
  const [expandedTable, setExpandedTable] = useState<string | null>(null);

  const { currentCustomer, currentAgency } = useRole();
  const agencyName = currentCustomer?.agency_name || currentAgency.name || 'DBHDS';
  const customerName = currentCustomer?.name || 'CSB';
  const agencyCode = currentCustomer?.agency_reporting_code || currentAgency.code || '23A';
  const ehrSystem = currentCustomer?.ehr_system || 'NextGen';

  // Load all lookup tables from DB for the current agency
  const { tables: lookups } = useLookups(
    CODE_TABLE_META.map(t => t.dbTable)
  );

  // Build code tables from DB-loaded lookups + static metadata
  const codeTables = useMemo(() =>
    CODE_TABLE_META.map(meta => ({
      id: meta.id,
      name: meta.name,
      segment: meta.segment,
      field: meta.field,
      options: lookups[meta.dbTable] || [],
    })),
    [lookups]
  );

  // Build HL7 segments with dynamic agency values
  const hl7Segments = useMemo(
    () => buildHL7Segments(agencyCode, ehrSystem),
    [agencyCode, ehrSystem]
  );

  const toggleSection = (section: string) => {
    setExpandedSection(expandedSection === section ? null : section);
  };

  const toggleTable = (table: string) => {
    setExpandedTable(expandedTable === table ? null : table);
  };

  // Filter code tables based on search
  const filteredTables = codeTables.filter(table =>
    table.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    table.options.some(opt =>
      opt.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      opt.description.toLowerCase().includes(searchTerm.toLowerCase())
    )
  );

  // Filter options within tables
  const filterOptions = (options: LookupOption[]) => {
    if (!searchTerm) return options;
    return options.filter(opt =>
      opt.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      opt.description.toLowerCase().includes(searchTerm.toLowerCase())
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center gap-4">
          <BookOpen className="w-12 h-12 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{agencyName} State Reporting Technical Reference</h1>
            <p className="text-gray-900 font-medium">
              {agencyName} Interface Design — {customerName} ({agencyCode})
            </p>
          </div>
        </div>
      </div>

      {/* AI Assistant Info */}
      <div className="bg-gradient-to-r from-purple-600 to-blue-600 rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
            <Info className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">{agencyName} Technical Reference</h2>
            <p className="text-purple-100 text-sm">
              Browse code tables, HL7 segments, and validation rules below. Use the AI Monitor for interactive help.
            </p>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="bg-white rounded-xl shadow-lg p-4 mb-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-600" />
          <input
            type="text"
            placeholder="Search codes, fields, segments..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-3 border-2 border-gray-300 rounded-lg text-lg font-medium focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Main Content */}
      <div className="space-y-4">
        {/* System Overview */}
        <div className="bg-white rounded-xl shadow-lg overflow-hidden">
          <button
            onClick={() => toggleSection('overview')}
            className="w-full p-4 flex items-center justify-between bg-blue-600 text-white hover:bg-blue-700"
          >
            <div className="flex items-center gap-3">
              <Workflow className="w-6 h-6" />
              <span className="font-bold text-lg">System Overview - How Pryzma SRE Works</span>
            </div>
            {expandedSection === 'overview' ? <ChevronDown className="w-6 h-6" /> : <ChevronRight className="w-6 h-6" />}
          </button>
          {expandedSection === 'overview' && (
            <div className="p-6">
              <div className="mb-6">
                <h3 className="text-xl font-bold text-gray-900 mb-4">ETL Pipeline Architecture</h3>
                <p className="text-gray-900 mb-4">
                  Pryzma State Reporting Engine (SRE) transforms {customerName} admission data into HL7 v2.8 ADT messages
                  for submission to {agencyName}. The system uses a transparent 4-stage ETL pipeline:
                </p>

                <div className="grid grid-cols-4 gap-4 mb-6">
                  <div className="bg-blue-50 border-2 border-blue-300 rounded-lg p-4 text-center">
                    <Database className="w-10 h-10 mx-auto text-blue-600 mb-2" />
                    <div className="font-bold text-gray-900">1. EXTRACT</div>
                    <div className="text-sm text-gray-900">Pull records from PostgreSQL database with patient, visit, and ZAA segment data</div>
                  </div>
                  <div className="bg-yellow-50 border-2 border-yellow-300 rounded-lg p-4 text-center">
                    <Shield className="w-10 h-10 mx-auto text-yellow-600 mb-2" />
                    <div className="font-bold text-gray-900">2. VALIDATE</div>
                    <div className="text-sm text-gray-900">Apply {agencyName} business rules - check required fields, format, code values</div>
                  </div>
                  <div className="bg-purple-50 border-2 border-purple-300 rounded-lg p-4 text-center">
                    <Code className="w-10 h-10 mx-auto text-purple-600 mb-2" />
                    <div className="font-bold text-gray-900">3. TRANSFORM</div>
                    <div className="text-sm text-gray-900">Map database fields to HL7 segments (MSH, EVN, PID, PV1, ZAA, DG1, IN1)</div>
                  </div>
                  <div className="bg-green-50 border-2 border-green-300 rounded-lg p-4 text-center">
                    <FileText className="w-10 h-10 mx-auto text-green-600 mb-2" />
                    <div className="font-bold text-gray-900">4. LOAD</div>
                    <div className="text-sm text-gray-900">Write HL7 file to output folder for Mirth Connect pickup</div>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-2 mb-6">
                  <div className="bg-gray-100 px-4 py-2 rounded-lg font-mono text-sm">PostgreSQL</div>
                  <ArrowRight className="w-5 h-5 text-gray-400" />
                  <div className="bg-gray-100 px-4 py-2 rounded-lg font-mono text-sm">Pipeline API</div>
                  <ArrowRight className="w-5 h-5 text-gray-400" />
                  <div className="bg-gray-100 px-4 py-2 rounded-lg font-mono text-sm">HL7 File</div>
                  <ArrowRight className="w-5 h-5 text-gray-400" />
                  <div className="bg-orange-100 px-4 py-2 rounded-lg font-mono text-sm flex items-center gap-2">
                    <Radio className="w-4 h-4 text-orange-600" />
                    Mirth Connect
                  </div>
                  <ArrowRight className="w-5 h-5 text-gray-400" />
                  <div className="bg-blue-100 px-4 py-2 rounded-lg font-mono text-sm">{agencyName} SFTP</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="border-2 border-gray-200 rounded-lg p-4">
                  <h4 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
                    <Server className="w-5 h-5 text-blue-600" />
                    Technology Stack
                  </h4>
                  <ul className="space-y-2 text-sm">
                    <li><span className="font-bold">Frontend:</span> Next.js 14, React, TailwindCSS</li>
                    <li><span className="font-bold">Backend:</span> Next.js API Routes</li>
                    <li><span className="font-bold">Database:</span> PostgreSQL (pg)</li>
                    <li><span className="font-bold">HL7 Version:</span> 2.8</li>
                    <li><span className="font-bold">Integration:</span> Mirth Connect 4.x</li>
                    <li><span className="font-bold">Transport:</span> SFTP to {agencyName}</li>
                  </ul>
                </div>
                <div className="border-2 border-gray-200 rounded-lg p-4">
                  <h4 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
                    <HardDrive className="w-5 h-5 text-purple-600" />
                    Data Flow
                  </h4>
                  <ul className="space-y-2 text-sm">
                    <li><span className="font-bold">Input:</span> {customerName} Admission Form (web UI)</li>
                    <li><span className="font-bold">Storage:</span> patients, patient_visits, zaa_segments, diagnoses, insurances tables</li>
                    <li><span className="font-bold">Output:</span> HL7 ADT^A01 (Admit) or ADT^A03 (Discharge)</li>
                    <li><span className="font-bold">Delivery:</span> Mirth picks up from /output folder</li>
                    <li><span className="font-bold">Destination:</span> {agencyName} system via SFTP</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* HL7 Segments */}
        <div className="bg-white rounded-xl shadow-lg overflow-hidden">
          <button
            onClick={() => toggleSection('segments')}
            className="w-full p-4 flex items-center justify-between bg-purple-600 text-white hover:bg-purple-700"
          >
            <div className="flex items-center gap-3">
              <Code className="w-6 h-6" />
              <span className="font-bold text-lg">HL7 v2.8 Segment Reference</span>
            </div>
            {expandedSection === 'segments' ? <ChevronDown className="w-6 h-6" /> : <ChevronRight className="w-6 h-6" />}
          </button>
          {expandedSection === 'segments' && (
            <div className="p-6 space-y-4">
              {hl7Segments.map((seg) => (
                <div key={seg.segment} className="border-2 border-gray-200 rounded-lg overflow-hidden">
                  <div className="bg-gray-100 p-3 flex items-center gap-3">
                    <span className="bg-purple-600 text-white px-3 py-1 rounded font-mono font-bold">{seg.segment}</span>
                    <span className="font-bold text-gray-900">{seg.name}</span>
                  </div>
                  <div className="p-4">
                    <p className="text-gray-900 mb-3">{seg.description}</p>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b-2 border-gray-200">
                          <th className="text-left p-2 font-bold text-gray-900 w-20">Field</th>
                          <th className="text-left p-2 font-bold text-gray-900">Name</th>
                          <th className="text-left p-2 font-bold text-gray-900">Value/Format</th>
                          <th className="text-center p-2 font-bold text-gray-900 w-24">Required</th>
                        </tr>
                      </thead>
                      <tbody>
                        {seg.fields.map((field, idx) => (
                          <tr key={idx} className="border-b border-gray-100">
                            <td className="p-2 font-mono text-purple-700 font-bold">{seg.segment}-{field.pos}</td>
                            <td className="p-2 font-medium">{field.name}</td>
                            <td className="p-2 font-mono text-sm text-gray-900">{field.value}</td>
                            <td className="p-2 text-center">
                              {field.required && <CheckCircle2 className="w-5 h-5 text-green-600 mx-auto" />}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Validation Rules */}
        <div className="bg-white rounded-xl shadow-lg overflow-hidden">
          <button
            onClick={() => toggleSection('validation')}
            className="w-full p-4 flex items-center justify-between bg-yellow-600 text-white hover:bg-yellow-700"
          >
            <div className="flex items-center gap-3">
              <Shield className="w-6 h-6" />
              <span className="font-bold text-lg">Validation Rules</span>
            </div>
            {expandedSection === 'validation' ? <ChevronDown className="w-6 h-6" /> : <ChevronRight className="w-6 h-6" />}
          </button>
          {expandedSection === 'validation' && (
            <div className="p-6">
              <p className="text-gray-900 mb-4">
                Records are validated against {agencyName} business rules before HL7 generation.
                FATAL errors reject the record; WARNING issues are logged but allowed.
              </p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b-2 border-gray-300 bg-gray-100">
                    <th className="text-left p-3 font-bold text-gray-900">Rule ID</th>
                    <th className="text-left p-3 font-bold text-gray-900">Field</th>
                    <th className="text-left p-3 font-bold text-gray-900">Rule Name</th>
                    <th className="text-center p-3 font-bold text-gray-900">Severity</th>
                    <th className="text-left p-3 font-bold text-gray-900">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {validationRules.map((rule) => (
                    <tr key={rule.id} className="border-b border-gray-200 hover:bg-gray-50">
                      <td className="p-3 font-mono font-bold text-blue-700">{rule.id}</td>
                      <td className="p-3 font-mono">{rule.field}</td>
                      <td className="p-3 font-medium">{rule.name}</td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-1 rounded text-xs font-bold ${
                          rule.severity === 'FATAL' ? 'bg-red-200 text-red-800' : 'bg-yellow-200 text-yellow-800'
                        }`}>
                          {rule.severity}
                        </span>
                      </td>
                      <td className="p-3 text-gray-900">{rule.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Code Tables */}
        <div className="bg-white rounded-xl shadow-lg overflow-hidden">
          <button
            onClick={() => toggleSection('codes')}
            className="w-full p-4 flex items-center justify-between bg-green-600 text-white hover:bg-green-700"
          >
            <div className="flex items-center gap-3">
              <Database className="w-6 h-6" />
              <span className="font-bold text-lg">{agencyName} Code Tables ({filteredTables.length} tables)</span>
            </div>
            {expandedSection === 'codes' ? <ChevronDown className="w-6 h-6" /> : <ChevronRight className="w-6 h-6" />}
          </button>
          {expandedSection === 'codes' && (
            <div className="p-6 space-y-2">
              {filteredTables.map((table) => {
                const filteredOpts = filterOptions(table.options);
                return (
                  <div key={table.id} className="border-2 border-gray-200 rounded-lg overflow-hidden">
                    <button
                      onClick={() => toggleTable(table.id)}
                      className="w-full p-3 flex items-center justify-between bg-gray-100 hover:bg-gray-200 text-left"
                    >
                      <div className="flex items-center gap-3">
                        {expandedTable === table.id ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                        <span className="bg-green-600 text-white px-2 py-1 rounded font-mono text-sm">{table.segment}-{table.field}</span>
                        <span className="font-bold text-gray-900">{table.name}</span>
                        <span className="text-gray-800 text-sm">({filteredOpts.length} codes)</span>
                      </div>
                    </button>
                    {expandedTable === table.id && (
                      <div className="p-4">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b-2 border-gray-200">
                              <th className="text-left p-2 font-bold text-gray-900 w-24">Code</th>
                              <th className="text-left p-2 font-bold text-gray-900">Description</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredOpts.map((opt, idx) => (
                              <tr key={idx} className="border-b border-gray-100 hover:bg-green-50">
                                <td className="p-2 font-mono font-bold text-green-700">{opt.code}</td>
                                <td className="p-2">{opt.description}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Reference */}
        <div className="bg-white rounded-xl shadow-lg overflow-hidden">
          <button
            onClick={() => toggleSection('quick')}
            className="w-full p-4 flex items-center justify-between bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <div className="flex items-center gap-3">
              <Info className="w-6 h-6" />
              <span className="font-bold text-lg">Quick Reference</span>
            </div>
            {expandedSection === 'quick' ? <ChevronDown className="w-6 h-6" /> : <ChevronRight className="w-6 h-6" />}
          </button>
          {expandedSection === 'quick' && (
            <div className="p-6">
              <div className="grid grid-cols-2 gap-6">
                <div className="border-2 border-gray-200 rounded-lg p-4">
                  <h4 className="font-bold text-gray-900 mb-3">Message Types</h4>
                  <ul className="space-y-2 text-sm">
                    <li><span className="font-mono bg-green-100 px-2 py-1 rounded">ADT^A01</span> - Admit / Start of Episode</li>
                    <li><span className="font-mono bg-purple-100 px-2 py-1 rounded">ADT^A03</span> - Discharge / End of Episode</li>
                    <li><span className="font-mono bg-blue-100 px-2 py-1 rounded">ADT^A08</span> - Update Patient Information</li>
                  </ul>
                </div>
                <div className="border-2 border-gray-200 rounded-lg p-4">
                  <h4 className="font-bold text-gray-900 mb-3">Common Codes</h4>
                  <ul className="space-y-2 text-sm">
                    <li><span className="font-mono bg-gray-100 px-2 py-1 rounded">96A</span> - Not Applicable</li>
                    <li><span className="font-mono bg-gray-100 px-2 py-1 rounded">97A</span> - Unknown</li>
                    <li><span className="font-mono bg-gray-100 px-2 py-1 rounded">98A</span> - Not Collected</li>
                  </ul>
                </div>
                <div className="border-2 border-gray-200 rounded-lg p-4">
                  <h4 className="font-bold text-gray-900 mb-3">Date Formats</h4>
                  <ul className="space-y-2 text-sm">
                    <li><span className="font-mono">YYYYMMDD</span> - Date only (e.g., 20260126)</li>
                    <li><span className="font-mono">YYYYMMDDHHMMSS</span> - Full timestamp</li>
                    <li><span className="font-mono">YYYY-MM-DD</span> - Database format (converted)</li>
                  </ul>
                </div>
                <div className="border-2 border-gray-200 rounded-lg p-4">
                  <h4 className="font-bold text-gray-900 mb-3">Agency Code ({customerName})</h4>
                  <div className="bg-blue-100 p-3 rounded-lg">
                    <span className="font-mono text-2xl font-bold text-blue-800">{agencyCode}</span>
                    <p className="text-sm text-blue-700 mt-1">{customerName}</p>
                  </div>
                </div>
              </div>

              <div className="mt-6 p-4 bg-yellow-50 border-2 border-yellow-300 rounded-lg">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-6 h-6 text-yellow-600 flex-shrink-0 mt-1" />
                  <div>
                    <h4 className="font-bold text-gray-900">Important Notes</h4>
                    <ul className="text-sm text-gray-900 mt-2 space-y-1">
                      <li>- SSN must be submitted without dashes (9 digits)</li>
                      <li>- Dates in HL7 use YYYYMMDD format (no dashes)</li>
                      <li>- Consumer ID format: ID^^^AgencyCode^PI</li>
                      <li>- ZAA segment is custom to {agencyName} (not standard HL7)</li>
                      <li>- All codes are case-sensitive</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
