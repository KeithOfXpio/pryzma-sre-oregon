'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  GitBranch,
  Search,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  Database,
  Server,
  FileText,
  Globe,
  Filter,
  Loader2,
  AlertCircle,
  Table2,
  ClipboardList,
  Baby,
  Users,
  User,
  Info,
} from 'lucide-react';
import { useRole } from '@/lib/role-context';

// ─── Types ────────────────────────────────────────────────────────────────────

interface LineageField {
  ehr_source_location: string | null;
  ehr_source_field: string | null;
  ehr_api_field: string | null;
  transform_type: string | null;
  display_name: string;
  pryzma_table: string;
  pryzma_column: string;
  validation_key: string | null;
  code_table_name: string | null;
  description: string | null;
  target_segment: string | null;
  target_field: string | null;
  target_position: number | null;
  required_by_agency: boolean | null;
  mapping_notes: string | null;
}

interface EhrField {
  pryzma_table: string;
  pryzma_column: string;
  display_name: string;
  data_type: string;
  hl7_segment: string | null;
  code_table_name: string | null;
  validation_key: string | null;
  ehr_api_field: string;
  ehr_source_location: string | null;
  ehr_source_field: string | null;
  transform_type: string | null;
}

type SubmissionType = 'adt' | 'vides';
type VidesType = 'adult' | 'child' | 'infant';
type ViewMode = 'end-to-end' | 'ehr-source' | 'agency-output';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function transformBadge(type: string | null) {
  if (!type) return null;
  const colors: Record<string, string> = {
    direct:      'bg-green-100 text-green-800',
    code_map:    'bg-blue-100 text-blue-800',
    date_format: 'bg-yellow-100 text-yellow-800',
    calculated:  'bg-purple-100 text-purple-800',
    form:        'bg-teal-100 text-teal-800',
  };
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-medium ${colors[type] || 'bg-gray-100 text-gray-800'}`}>
      {type}
    </span>
  );
}

function sectionColor(seg: string): string {
  const map: Record<string, string> = {
    'Assessment Header':    'bg-indigo-800',
    'S1: Health Supports':  'bg-red-800',
    'S2: Communication':    'bg-orange-700',
    'S3: Task Learning':    'bg-yellow-700',
    'S4: Personal / Self-Care': 'bg-green-800',
    'S5: Motor Skills':     'bg-teal-800',
    'S6: Behavior':         'bg-rose-800',
    'S7: Community Living': 'bg-blue-800',
    'S8: Self Direction':   'bg-purple-800',
    'PID': 'bg-gray-800',
    'PV1': 'bg-gray-700',
    'ZAA': 'bg-gray-800',
    'DG1': 'bg-gray-700',
    'IN1': 'bg-gray-700',
    'ZBB': 'bg-gray-800',
    'PR1': 'bg-gray-700',
  };
  return map[seg] || 'bg-gray-800';
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function FieldLineagePage() {
  const { currentCustomer, currentAgency } = useRole();
  const agencyName  = currentCustomer?.agency_name || currentAgency.name || 'DBHDS';
  const customerName = currentCustomer?.name || 'CSB';
  const ehrSystem   = currentCustomer?.ehr_system || 'NextGen';
  const agencyId    = currentCustomer?.agency_id || 1;

  const [submissionType, setSubmissionType] = useState<SubmissionType>('vides');
  const [videsType,  setVidesType]  = useState<VidesType>('adult');
  const [viewMode,   setViewMode]   = useState<ViewMode>('end-to-end');
  const [searchTerm, setSearchTerm] = useState('');
  const [segmentFilter, setSegmentFilter] = useState('all');
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);
  const [lineageData, setLineageData] = useState<LineageField[]>([]);
  const [ehrData,     setEhrData]     = useState<EhrField[]>([]);
  const [expandedSegments, setExpandedSegments] = useState<Set<string>>(
    new Set(['S1: Health Supports', 'S2: Communication', 'Assessment Header'])
  );

  // Reset expanded segments when switching modes
  useEffect(() => {
    if (submissionType === 'vides') {
      setExpandedSegments(new Set(['Assessment Header', 'S1: Health Supports', 'S2: Communication']));
    } else {
      setExpandedSegments(new Set(['PID', 'ZAA']));
    }
  }, [submissionType, videsType]);

  useEffect(() => {
    if (videsType !== 'infant') {
      fetchData();
    }
  }, [viewMode, submissionType, videsType, agencyId, ehrSystem]);

  async function fetchData() {
    setLoading(true);
    setError(null);
    try {
      if (submissionType === 'vides') {
        const res = await fetch(
          `/api/field-lineage?submission_type=vides&vides_type=${videsType}${searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : ''}`
        );
        if (!res.ok) throw new Error(`API error: ${res.status}`);
        const data = await res.json();
        setLineageData(data.lineage || []);
      } else {
        // ADT modes
        if (viewMode === 'end-to-end') {
          const res = await fetch(
            `/api/field-lineage?ehr_system=${ehrSystem}&agency_id=${agencyId}${searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : ''}`
          );
          if (!res.ok) throw new Error(`API error: ${res.status}`);
          const data = await res.json();
          setLineageData(data.lineage || []);
        } else if (viewMode === 'ehr-source') {
          const res = await fetch(
            `/api/field-lineage?ehr_system=${ehrSystem}${segmentFilter !== 'all' ? `&segment=${segmentFilter}` : ''}${searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : ''}`
          );
          if (!res.ok) throw new Error(`API error: ${res.status}`);
          const data = await res.json();
          setEhrData(data.fields || []);
        } else {
          const res = await fetch(
            `/api/field-lineage?agency_id=${agencyId}&format=hl7_v28${segmentFilter !== 'all' ? `&segment=${segmentFilter}` : ''}${searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : ''}`
          );
          if (!res.ok) throw new Error(`API error: ${res.status}`);
          const data = await res.json();
          setLineageData(data.fields?.map((f: any) => ({
            ...f,
            ehr_source_location: null,
            ehr_source_field: null,
            ehr_api_field: null,
            transform_type: null,
            description: null,
            mapping_notes: null,
          })) || []);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load field lineage');
    } finally {
      setLoading(false);
    }
  }

  // Group data by segment/section
  const groupedBySegment = useMemo(() => {
    const data = (submissionType === 'adt' && viewMode === 'ehr-source') ? ehrData : lineageData;
    const groups: Record<string, any[]> = {};
    for (const field of data) {
      const seg = (field as any).target_segment || (field as any).hl7_segment || field.pryzma_table || 'Other';
      if (!groups[seg]) groups[seg] = [];
      groups[seg].push(field);
    }

    if (submissionType === 'vides') {
      // Sort VIDES sections in order
      const order = [
        'Assessment Header',
        'S1: Health Supports', 'S2: Communication', 'S3: Task Learning',
        'S4: Personal / Self-Care', 'S5: Motor Skills', 'S6: Behavior',
        'S7: Community Living', 'S8: Self Direction',
      ];
      const sorted: Record<string, any[]> = {};
      for (const seg of order) { if (groups[seg]) sorted[seg] = groups[seg]; }
      for (const seg of Object.keys(groups).sort()) { if (!sorted[seg]) sorted[seg] = groups[seg]; }
      return sorted;
    } else {
      // Sort ADT segments
      const order = ['PID', 'PV1', 'ZAA', 'DG1', 'IN1', 'ZBB', 'PR1'];
      const sorted: Record<string, any[]> = {};
      for (const seg of order) { if (groups[seg]) sorted[seg] = groups[seg]; }
      for (const seg of Object.keys(groups).sort()) { if (!sorted[seg]) sorted[seg] = groups[seg]; }
      return sorted;
    }
  }, [lineageData, ehrData, viewMode, submissionType]);

  const segments = Object.keys(groupedBySegment);

  const toggleSegment = (seg: string) => {
    const next = new Set(expandedSegments);
    if (next.has(seg)) next.delete(seg); else next.add(seg);
    setExpandedSegments(next);
  };

  const handleSearch = () => fetchData();

  const totalFields = (submissionType === 'adt' && viewMode === 'ehr-source')
    ? ehrData.length
    : lineageData.length;

  const requiredCount = lineageData.filter(f => f.required_by_agency).length;

  const codeMappedCount = (submissionType === 'adt' && viewMode === 'ehr-source')
    ? ehrData.filter((f: any) => f.transform_type === 'code_map').length
    : lineageData.filter(f => f.transform_type === 'code_map').length;

  // ─── ADT segment labels ────────────────────────────────────────────────────
  const adtSegLabel: Record<string, string> = {
    PID: 'Patient Identification', PV1: 'Patient Visit',
    ZAA: 'Behavioral Health (Custom)', DG1: 'Diagnosis', IN1: 'Insurance',
    ZBB: 'Pre-Admission Screening', PR1: 'Procedures',
    patients: 'Patient Demographics', patient_visits: 'Visit Records',
    zaa_segments: 'ZAA Behavioral Health', diagnoses: 'Diagnoses', insurances: 'Insurance',
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

      {/* ── Header ── */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <GitBranch className="w-12 h-12 text-indigo-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Field Lineage</h1>
              <p className="text-gray-600 text-sm">
                Trace every field from {ehrSystem} through Pryzma to {agencyName}
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm text-gray-500">Customer</div>
            <div className="font-bold text-indigo-700">{customerName}</div>
          </div>
        </div>

        {/* Submission Type Toggle */}
        <div className="mt-5">
          <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
            Submission Type
          </div>
          <div className="flex rounded-lg border border-gray-300 overflow-hidden w-fit">
            <button
              onClick={() => { setSubmissionType('adt'); setViewMode('end-to-end'); }}
              className={`px-6 py-2.5 text-sm font-medium flex items-center gap-2 transition-colors ${
                submissionType === 'adt'
                  ? 'bg-gray-800 text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              <FileText className="w-4 h-4" />
              ADT HL7
            </button>
            <button
              onClick={() => { setSubmissionType('vides'); setVidesType('adult'); setViewMode('end-to-end'); }}
              className={`px-6 py-2.5 text-sm font-medium flex items-center gap-2 border-l transition-colors ${
                submissionType === 'vides'
                  ? 'bg-teal-700 text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              VIDES Assessment
            </button>
          </div>
        </div>

        {/* Info banner */}
        {submissionType === 'vides' ? (
          <div className="mt-4 bg-gradient-to-r from-teal-50 to-cyan-50 border border-teal-200 rounded-lg p-4">
            <p className="text-sm text-teal-800">
              <strong>VIDES Field Lineage</strong> traces each assessment question from its source in
              the <strong>NextGen VIDES form template</strong> (tls_va_vides_*) through the{' '}
              <strong>Pryzma assessment table</strong> to the final <strong>WaMS JSON q_* key</strong>{' '}
              submitted to DBHDS via SFTP.
            </p>
          </div>
        ) : (
          <div className="mt-4 bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200 rounded-lg p-4">
            <p className="text-sm text-indigo-800">
              <strong>ADT HL7 Field Lineage</strong> traces each field from its source in{' '}
              <strong>{ehrSystem}</strong> through the Pryzma database to its final position in the{' '}
              <strong>DBHDS HL7 v2.8 ADT message</strong> sent via Mirth Connect.{' '}
              <em className="text-indigo-600">NextGen source locations for most fields are TBD and will be documented as the {ehrSystem} integration matures.</em>
            </p>
          </div>
        )}
      </div>

      {/* ── VIDES Sub-tabs ── */}
      {submissionType === 'vides' && (
        <div className="bg-white rounded-xl shadow-lg p-4 mb-4">
          <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
            Assessment Type
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setVidesType('adult')}
              className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium border transition-colors ${
                videsType === 'adult'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-teal-50'
              }`}
            >
              <Users className="w-4 h-4" />
              Adult (≥18)
            </button>
            <button
              onClick={() => setVidesType('child')}
              className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium border transition-colors ${
                videsType === 'child'
                  ? 'bg-cyan-700 text-white border-cyan-700'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-cyan-50'
              }`}
            >
              <User className="w-4 h-4" />
              Child (3–17)
            </button>
            <button
              onClick={() => setVidesType('infant')}
              className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-medium border transition-colors ${
                videsType === 'infant'
                  ? 'bg-sky-700 text-white border-sky-700'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-sky-50'
              }`}
            >
              <Baby className="w-4 h-4" />
              Infant (&lt;3)
            </button>
          </div>
        </div>
      )}

      {/* ── Infant Placeholder ── */}
      {submissionType === 'vides' && videsType === 'infant' && (
        <div className="bg-white rounded-xl shadow-lg p-12 text-center">
          <Baby className="w-16 h-16 text-sky-400 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-800 mb-2">Infant Assessment — Coming Soon</h2>
          <p className="text-gray-500 max-w-lg mx-auto mb-4">
            The VIDES Infant assessment template (<code className="text-xs bg-gray-100 px-1 rounded">tls_va_vides_infant_</code>)
            is being developed by NextGen. Once the template is finalized, field lineage for
            developmental milestone questions will appear here.
          </p>
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-sky-50 border border-sky-200 rounded-lg text-sm text-sky-800">
            <Info className="w-4 h-4" />
            Infant WaMS JSON keys (q_2a–q_5o) are already mapped in the pipeline — source columns TBD.
          </div>
        </div>
      )}

      {/* ── View Mode + Search (not shown for infant placeholder) ── */}
      {!(submissionType === 'vides' && videsType === 'infant') && (
        <div className="bg-white rounded-xl shadow-lg p-4 mb-6">
          <div className="flex flex-wrap items-center gap-4">

            {/* ADT view mode tabs */}
            {submissionType === 'adt' && (
              <div className="flex rounded-lg border border-gray-300 overflow-hidden">
                <button
                  onClick={() => setViewMode('end-to-end')}
                  className={`px-4 py-2 text-sm font-medium transition-colors ${viewMode === 'end-to-end' ? 'bg-indigo-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                >
                  End-to-End
                </button>
                <button
                  onClick={() => setViewMode('ehr-source')}
                  className={`px-4 py-2 text-sm font-medium border-l transition-colors ${viewMode === 'ehr-source' ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                >
                  {ehrSystem} Source
                </button>
                <button
                  onClick={() => setViewMode('agency-output')}
                  className={`px-4 py-2 text-sm font-medium border-l transition-colors ${viewMode === 'agency-output' ? 'bg-green-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                >
                  {agencyName} Output
                </button>
              </div>
            )}

            {/* ADT segment filter */}
            {submissionType === 'adt' && viewMode !== 'end-to-end' && (
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-gray-400" />
                <select
                  value={segmentFilter}
                  onChange={(e) => setSegmentFilter(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-700"
                >
                  <option value="all">All Segments</option>
                  <option value="PID">PID — Patient ID</option>
                  <option value="PV1">PV1 — Visit</option>
                  <option value="ZAA">ZAA — Behavioral Health</option>
                  <option value="DG1">DG1 — Diagnosis</option>
                  <option value="IN1">IN1 — Insurance</option>
                  <option value="ZBB">ZBB — Pre-Admission</option>
                </select>
              </div>
            )}

            {/* VIDES view mode label */}
            {submissionType === 'vides' && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-teal-50 border border-teal-200 rounded-lg text-sm text-teal-800">
                <ArrowRight className="w-4 h-4" />
                <span>NextGen form column → Pryzma table column → WaMS JSON key</span>
              </div>
            )}

            {/* Search */}
            <div className="flex-1 flex items-center gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  placeholder={submissionType === 'vides' ? 'Search questions...' : 'Search fields... (e.g., drug, pregnant, SSN)'}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700"
                />
              </div>
              <button
                onClick={handleSearch}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors"
              >
                Search
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Loading / Error ── */}
      {!(submissionType === 'vides' && videsType === 'infant') && loading && (
        <div className="bg-white rounded-xl shadow-lg p-12 text-center">
          <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto mb-3" />
          <p className="text-gray-600">Loading field lineage...</p>
        </div>
      )}

      {!(submissionType === 'vides' && videsType === 'infant') && error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 mb-6 flex items-center gap-3">
          <AlertCircle className="w-6 h-6 text-red-500 flex-shrink-0" />
          <div>
            <p className="font-medium text-red-800">Failed to load field lineage</p>
            <p className="text-sm text-red-600">{error}</p>
          </div>
        </div>
      )}

      {/* ── Results ── */}
      {!(submissionType === 'vides' && videsType === 'infant') && !loading && !error && (
        <>
          {/* Summary Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
            <div className="bg-white rounded-xl shadow p-4 text-center">
              <div className={`text-2xl font-bold ${submissionType === 'vides' ? 'text-teal-600' : 'text-indigo-600'}`}>
                {totalFields}
              </div>
              <div className="text-sm text-gray-500">Total Fields</div>
            </div>
            <div className="bg-white rounded-xl shadow p-4 text-center">
              <div className="text-2xl font-bold text-blue-600">{segments.length}</div>
              <div className="text-sm text-gray-500">{submissionType === 'vides' ? 'Sections' : 'Segments'}</div>
            </div>
            <div className="bg-white rounded-xl shadow p-4 text-center">
              <div className="text-2xl font-bold text-green-600">
                {(viewMode === 'end-to-end' || submissionType === 'vides') ? requiredCount : '—'}
              </div>
              <div className="text-sm text-gray-500">Required Fields</div>
            </div>
            <div className="bg-white rounded-xl shadow p-4 text-center">
              <div className="text-2xl font-bold text-purple-600">{codeMappedCount}</div>
              <div className="text-sm text-gray-500">Code Mapped</div>
            </div>
          </div>

          {/* Legend */}
          <div className="bg-white rounded-xl shadow p-4 mb-6 flex flex-wrap items-center gap-4 text-sm">
            <span className="font-medium text-gray-700">Transform types:</span>
            {transformBadge('direct')} <span className="text-gray-500">Verbatim</span>
            {transformBadge('form')} <span className="text-gray-500">NextGen form field</span>
            {transformBadge('code_map')} <span className="text-gray-500">Code lookup</span>
            {transformBadge('date_format')} <span className="text-gray-500">Date reformatting</span>
            {transformBadge('calculated')} <span className="text-gray-500">Computed by Pryzma</span>
          </div>

          {/* Section / Segment Groups */}
          {segments.map((seg) => {
            const fields = groupedBySegment[seg];
            const expanded = expandedSegments.has(seg);
            const headerColor = sectionColor(seg);
            const segLabel = submissionType === 'adt' ? (adtSegLabel[seg] || seg) : seg;

            return (
              <div key={seg} className="bg-white rounded-xl shadow-lg overflow-hidden mb-4">
                <button
                  onClick={() => toggleSegment(seg)}
                  className={`w-full p-4 flex items-center justify-between ${headerColor} text-white hover:opacity-90 transition-opacity`}
                >
                  <div className="flex items-center gap-3">
                    <Table2 className="w-5 h-5" />
                    <span className="font-bold text-lg">
                      {submissionType === 'vides' ? seg : seg}
                    </span>
                    {submissionType === 'adt' && (
                      <span className="text-gray-300 text-sm">— {segLabel}</span>
                    )}
                    <span className="bg-white/20 px-2 py-0.5 rounded text-xs">{fields.length} fields</span>
                  </div>
                  {expanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                </button>

                {expanded && (
                  <div className="overflow-x-auto">
                    {submissionType === 'vides' ? (
                      /* ── VIDES table layout ── */
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left font-semibold text-gray-700 w-20">
                              <div className="flex items-center gap-1"><Globe className="w-3 h-3" /> WaMS Key</div>
                            </th>
                            <th className="px-4 py-3 text-left font-semibold text-gray-700 w-52">Question / Field</th>
                            <th className="px-4 py-3 text-left font-semibold text-gray-700">
                              <div className="flex items-center gap-1"><Database className="w-3 h-3" /> Pryzma Column</div>
                            </th>
                            <th className="px-4 py-3 text-left font-semibold text-gray-700">
                              <div className="flex items-center gap-1"><Server className="w-3 h-3" /> NextGen Column</div>
                            </th>
                            <th className="px-4 py-3 text-center font-semibold text-gray-700 w-16">Req?</th>
                            <th className="px-4 py-3 text-left font-semibold text-gray-700 w-48">Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {fields.map((field: any, idx: number) => (
                            <tr key={idx} className="hover:bg-teal-50 transition-colors">
                              <td className="px-4 py-2">
                                {field.target_field ? (
                                  <code className="text-xs bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded font-mono text-teal-800 font-bold">
                                    {field.target_field}
                                  </code>
                                ) : <span className="text-gray-300">—</span>}
                              </td>
                              <td className="px-4 py-2 font-medium text-gray-900">{field.display_name}</td>
                              <td className="px-4 py-2">
                                <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded font-mono text-gray-700">
                                  {field.pryzma_column}
                                </code>
                              </td>
                              <td className="px-4 py-2">
                                {field.ehr_source_field ? (
                                  <code className="text-xs bg-blue-50 px-1.5 py-0.5 rounded font-mono text-blue-700">
                                    {field.ehr_source_field}
                                  </code>
                                ) : (
                                  <span className="text-xs text-gray-400 italic">pending Mirth</span>
                                )}
                              </td>
                              <td className="px-4 py-2 text-center">
                                {field.required_by_agency ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-red-100 text-red-800">REQ</span>
                                ) : (
                                  <span className="text-gray-300">—</span>
                                )}
                              </td>
                              <td className="px-4 py-2 text-xs text-gray-500 italic">
                                {field.mapping_notes || ''}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      /* ── ADT table layout ── */
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50">
                          <tr>
                            {(viewMode === 'end-to-end' || viewMode === 'ehr-source') && (
                              <>
                                <th className="px-4 py-3 text-left font-semibold text-gray-700 w-44">
                                  <div className="flex items-center gap-1"><Server className="w-3 h-3" /> {ehrSystem} Location</div>
                                </th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-700 w-36">
                                  <div className="flex items-center gap-1"><Server className="w-3 h-3" /> {ehrSystem} Field</div>
                                </th>
                                <th className="px-4 py-3 text-center font-semibold text-gray-700 w-24">Transform</th>
                              </>
                            )}
                            <th className="px-4 py-3 text-left font-semibold text-gray-700">
                              <div className="flex items-center gap-1"><Database className="w-3 h-3" /> Pryzma Column</div>
                            </th>
                            <th className="px-4 py-3 text-left font-semibold text-gray-700 w-36">Display Name</th>
                            {(viewMode === 'end-to-end' || viewMode === 'agency-output') && (
                              <>
                                <th className="px-4 py-3 text-left font-semibold text-gray-700 w-24">
                                  <div className="flex items-center gap-1"><Globe className="w-3 h-3" /> HL7 Field</div>
                                </th>
                                <th className="px-4 py-3 text-center font-semibold text-gray-700 w-16">Req?</th>
                              </>
                            )}
                            <th className="px-4 py-3 text-left font-semibold text-gray-700 w-20">Val Key</th>
                            <th className="px-4 py-3 text-left font-semibold text-gray-700 w-24">Code Table</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {fields.map((field: any, idx: number) => (
                            <tr key={idx} className="hover:bg-indigo-50 transition-colors">
                              {(viewMode === 'end-to-end' || viewMode === 'ehr-source') && (
                                <>
                                  <td className="px-4 py-2 text-gray-500 text-xs">
                                    {field.ehr_source_location || (
                                      <span className="text-gray-300 italic">TBD</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-2 font-medium text-gray-900">
                                    {field.ehr_source_field || (
                                      <span className="text-gray-300 italic">TBD</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-2 text-center">
                                    {field.transform_type ? (
                                      <div className="flex items-center justify-center gap-1">
                                        {transformBadge(field.transform_type)}
                                        <ArrowRight className="w-3 h-3 text-gray-400" />
                                      </div>
                                    ) : <span className="text-gray-300">—</span>}
                                  </td>
                                </>
                              )}
                              <td className="px-4 py-2">
                                <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded font-mono text-gray-800">
                                  {field.pryzma_table}.{field.pryzma_column}
                                </code>
                              </td>
                              <td className="px-4 py-2 text-gray-700">{field.display_name}</td>
                              {(viewMode === 'end-to-end' || viewMode === 'agency-output') && (
                                <>
                                  <td className="px-4 py-2">
                                    {field.target_field ? (
                                      <code className="text-xs bg-blue-50 px-1.5 py-0.5 rounded font-mono text-blue-800">
                                        {field.target_field}
                                      </code>
                                    ) : <span className="text-gray-300">—</span>}
                                  </td>
                                  <td className="px-4 py-2 text-center">
                                    {field.required_by_agency ? (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-red-100 text-red-800">REQ</span>
                                    ) : (
                                      <span className="text-gray-300">—</span>
                                    )}
                                  </td>
                                </>
                              )}
                              <td className="px-4 py-2">
                                {field.validation_key ? (
                                  <code className="text-xs bg-purple-50 px-1.5 py-0.5 rounded font-mono text-purple-700">
                                    {field.validation_key}
                                  </code>
                                ) : <span className="text-gray-300">—</span>}
                              </td>
                              <td className="px-4 py-2">
                                {field.code_table_name ? (
                                  <span className="text-xs bg-yellow-50 px-1.5 py-0.5 rounded text-yellow-800">
                                    {field.code_table_name}
                                  </span>
                                ) : <span className="text-gray-300">—</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {segments.length === 0 && (
            <div className="bg-white rounded-xl shadow-lg p-12 text-center">
              <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 font-medium mb-1">No field lineage data found</p>
              <p className="text-sm text-gray-400 mb-4">
                Run the migration to populate the metadata tables.
              </p>
              <code className="text-xs bg-gray-100 px-3 py-1.5 rounded text-gray-600">
                database/migrations/027_field_lineage_vides_seed.sql
              </code>
            </div>
          )}
        </>
      )}
    </div>
  );
}
