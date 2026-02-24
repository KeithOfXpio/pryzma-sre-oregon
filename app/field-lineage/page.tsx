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
} from 'lucide-react';
import { useRole } from '@/lib/role-context';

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
  target_segment: string | null;
  target_field: string | null;
  target_position: number | null;
  required_by_agency: boolean | null;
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

type ViewMode = 'end-to-end' | 'ehr-source' | 'agency-output';

export default function FieldLineagePage() {
  const { currentCustomer, currentAgency } = useRole();
  const agencyName = currentCustomer?.agency_name || currentAgency.name || 'DBHDS';
  const customerName = currentCustomer?.name || 'CSB';
  const ehrSystem = currentCustomer?.ehr_system || 'NextGen';
  const agencyId = currentCustomer?.agency_id || 1;

  const [viewMode, setViewMode] = useState<ViewMode>('end-to-end');
  const [searchTerm, setSearchTerm] = useState('');
  const [segmentFilter, setSegmentFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lineageData, setLineageData] = useState<LineageField[]>([]);
  const [ehrData, setEhrData] = useState<EhrField[]>([]);
  const [expandedSegments, setExpandedSegments] = useState<Set<string>>(new Set(['PID', 'ZAA']));

  useEffect(() => {
    fetchData();
  }, [viewMode, agencyId, ehrSystem]);

  async function fetchData() {
    setLoading(true);
    setError(null);
    try {
      if (viewMode === 'end-to-end') {
        const res = await fetch(`/api/field-lineage?ehr_system=${ehrSystem}&agency_id=${agencyId}${searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : ''}`);
        if (!res.ok) throw new Error(`API error: ${res.status}`);
        const data = await res.json();
        setLineageData(data.lineage || []);
      } else if (viewMode === 'ehr-source') {
        const res = await fetch(`/api/field-lineage?ehr_system=${ehrSystem}${segmentFilter !== 'all' ? `&segment=${segmentFilter}` : ''}${searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : ''}`);
        if (!res.ok) throw new Error(`API error: ${res.status}`);
        const data = await res.json();
        setEhrData(data.fields || []);
      } else {
        const res = await fetch(`/api/field-lineage?agency_id=${agencyId}&format=hl7_v28${segmentFilter !== 'all' ? `&segment=${segmentFilter}` : ''}${searchTerm ? `&search=${encodeURIComponent(searchTerm)}` : ''}`);
        if (!res.ok) throw new Error(`API error: ${res.status}`);
        const data = await res.json();
        setLineageData(data.fields?.map((f: any) => ({
          ...f,
          ehr_source_location: null,
          ehr_source_field: null,
          ehr_api_field: null,
          transform_type: null,
        })) || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load field lineage');
    } finally {
      setLoading(false);
    }
  }

  // Group end-to-end data by segment
  const groupedBySegment = useMemo(() => {
    const data = viewMode === 'ehr-source' ? ehrData : lineageData;
    const groups: Record<string, any[]> = {};
    for (const field of data) {
      const seg = (field as any).target_segment || (field as any).hl7_segment || field.pryzma_table || 'Other';
      if (!groups[seg]) groups[seg] = [];
      groups[seg].push(field);
    }
    // Sort segments: PID, PV1, ZAA, DG1, IN1, ZBB, then rest
    const order = ['PID', 'PV1', 'ZAA', 'DG1', 'IN1', 'ZBB', 'PR1'];
    const sorted: Record<string, any[]> = {};
    for (const seg of order) {
      if (groups[seg]) sorted[seg] = groups[seg];
    }
    for (const seg of Object.keys(groups).sort()) {
      if (!sorted[seg]) sorted[seg] = groups[seg];
    }
    return sorted;
  }, [lineageData, ehrData, viewMode]);

  const segments = Object.keys(groupedBySegment);

  const toggleSegment = (seg: string) => {
    const next = new Set(expandedSegments);
    if (next.has(seg)) next.delete(seg);
    else next.add(seg);
    setExpandedSegments(next);
  };

  const handleSearch = () => {
    fetchData();
  };

  const transformBadge = (type: string | null) => {
    if (!type) return null;
    const colors: Record<string, string> = {
      direct: 'bg-green-100 text-green-800',
      code_map: 'bg-blue-100 text-blue-800',
      date_format: 'bg-yellow-100 text-yellow-800',
      calculated: 'bg-purple-100 text-purple-800',
    };
    return (
      <span className={`px-2 py-0.5 rounded text-xs font-medium ${colors[type] || 'bg-gray-100 text-gray-800'}`}>
        {type}
      </span>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <GitBranch className="w-12 h-12 text-indigo-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Field Lineage</h1>
              <p className="text-gray-900 font-medium">
                Trace every field from {ehrSystem} through Pryzma to {agencyName}
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm text-gray-500">Customer</div>
            <div className="font-bold text-indigo-700">{customerName}</div>
          </div>
        </div>

        {/* Info Banner */}
        <div className="mt-4 bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200 rounded-lg p-4">
          <p className="text-sm text-indigo-800">
            This page answers <strong>&quot;where in {ehrSystem} does this data come from?&quot;</strong> for every field
            submitted to {agencyName}. Use it to trace a field from its source screen in {ehrSystem}, through the
            Pryzma database, to its final position in the HL7 message.
          </p>
        </div>
      </div>

      {/* View Mode Tabs + Search */}
      <div className="bg-white rounded-xl shadow-lg p-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          {/* View Mode */}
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

          {/* Segment Filter */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <select
              value={segmentFilter}
              onChange={(e) => { setSegmentFilter(e.target.value); }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-700"
            >
              <option value="all">All Segments</option>
              <option value="PID">PID - Patient ID</option>
              <option value="PV1">PV1 - Visit</option>
              <option value="ZAA">ZAA - Behavioral Health</option>
              <option value="DG1">DG1 - Diagnosis</option>
              <option value="IN1">IN1 - Insurance</option>
              <option value="ZBB">ZBB - Pre-Admission</option>
            </select>
          </div>

          {/* Search */}
          <div className="flex-1 flex items-center gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="Search fields... (e.g., drug, pregnant, SSN)"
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

      {/* Loading / Error */}
      {loading && (
        <div className="bg-white rounded-xl shadow-lg p-12 text-center">
          <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto mb-3" />
          <p className="text-gray-600">Loading field lineage...</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 mb-6 flex items-center gap-3">
          <AlertCircle className="w-6 h-6 text-red-500" />
          <div>
            <p className="font-medium text-red-800">Failed to load field lineage</p>
            <p className="text-sm text-red-600">{error}</p>
          </div>
        </div>
      )}

      {/* Results */}
      {!loading && !error && (
        <>
          {/* Summary Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
            <div className="bg-white rounded-xl shadow p-4 text-center">
              <div className="text-2xl font-bold text-indigo-600">
                {viewMode === 'ehr-source' ? ehrData.length : lineageData.length}
              </div>
              <div className="text-sm text-gray-500">Total Fields</div>
            </div>
            <div className="bg-white rounded-xl shadow p-4 text-center">
              <div className="text-2xl font-bold text-blue-600">{segments.length}</div>
              <div className="text-sm text-gray-500">Segments</div>
            </div>
            <div className="bg-white rounded-xl shadow p-4 text-center">
              <div className="text-2xl font-bold text-green-600">
                {viewMode === 'end-to-end' ? lineageData.filter(f => f.required_by_agency).length : '—'}
              </div>
              <div className="text-sm text-gray-500">Required Fields</div>
            </div>
            <div className="bg-white rounded-xl shadow p-4 text-center">
              <div className="text-2xl font-bold text-purple-600">
                {viewMode === 'ehr-source'
                  ? ehrData.filter(f => f.transform_type === 'code_map').length
                  : lineageData.filter(f => f.transform_type === 'code_map').length}
              </div>
              <div className="text-sm text-gray-500">Code Mapped</div>
            </div>
          </div>

          {/* Legend */}
          <div className="bg-white rounded-xl shadow p-4 mb-6 flex flex-wrap items-center gap-4 text-sm">
            <span className="font-medium text-gray-700">Transform types:</span>
            {transformBadge('direct')} <span className="text-gray-500">Verbatim</span>
            {transformBadge('code_map')} <span className="text-gray-500">Code lookup</span>
            {transformBadge('date_format')} <span className="text-gray-500">Date reformatting</span>
            {transformBadge('calculated')} <span className="text-gray-500">Computed by Pryzma</span>
          </div>

          {/* Segment Groups */}
          {segments.map((seg) => {
            const fields = groupedBySegment[seg];
            const expanded = expandedSegments.has(seg);
            const segLabel: Record<string, string> = {
              PID: 'Patient Identification',
              PV1: 'Patient Visit',
              ZAA: 'Behavioral Health (Custom)',
              DG1: 'Diagnosis',
              IN1: 'Insurance',
              ZBB: 'Pre-Admission Screening',
              PR1: 'Procedures',
              patients: 'Patient Demographics',
              patient_visits: 'Visit Records',
              zaa_segments: 'ZAA Behavioral Health',
              diagnoses: 'Diagnoses',
              insurances: 'Insurance',
            };

            return (
              <div key={seg} className="bg-white rounded-xl shadow-lg overflow-hidden mb-4">
                <button
                  onClick={() => toggleSegment(seg)}
                  className="w-full p-4 flex items-center justify-between bg-gray-800 text-white hover:bg-gray-700 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Table2 className="w-5 h-5" />
                    <span className="font-bold text-lg">{seg}</span>
                    <span className="text-gray-300 text-sm">— {segLabel[seg] || seg}</span>
                    <span className="bg-gray-600 px-2 py-0.5 rounded text-xs">{fields.length} fields</span>
                  </div>
                  {expanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                </button>

                {expanded && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          {viewMode === 'end-to-end' && (
                            <>
                              <th className="px-4 py-3 text-left font-semibold text-gray-700 w-44">
                                <div className="flex items-center gap-1"><Server className="w-3 h-3" /> {ehrSystem} Location</div>
                              </th>
                              <th className="px-4 py-3 text-left font-semibold text-gray-700 w-36">
                                <div className="flex items-center gap-1"><Server className="w-3 h-3" /> {ehrSystem} Field</div>
                              </th>
                              <th className="px-4 py-3 text-center font-semibold text-gray-700 w-20">Transform</th>
                            </>
                          )}
                          {viewMode === 'ehr-source' && (
                            <>
                              <th className="px-4 py-3 text-left font-semibold text-gray-700 w-44">
                                <div className="flex items-center gap-1"><Server className="w-3 h-3" /> {ehrSystem} Location</div>
                              </th>
                              <th className="px-4 py-3 text-left font-semibold text-gray-700 w-36">
                                <div className="flex items-center gap-1"><Server className="w-3 h-3" /> {ehrSystem} Field</div>
                              </th>
                              <th className="px-4 py-3 text-center font-semibold text-gray-700 w-20">Transform</th>
                            </>
                          )}
                          <th className="px-4 py-3 text-left font-semibold text-gray-700">
                            <div className="flex items-center gap-1"><Database className="w-3 h-3" /> Pryzma Column</div>
                          </th>
                          <th className="px-4 py-3 text-left font-semibold text-gray-700 w-28">Display Name</th>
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
                                <td className="px-4 py-2 text-gray-600">
                                  {field.ehr_source_location || <span className="text-gray-300">—</span>}
                                </td>
                                <td className="px-4 py-2 font-medium text-gray-900">
                                  {field.ehr_source_field || <span className="text-gray-300">—</span>}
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
                  </div>
                )}
              </div>
            );
          })}

          {segments.length === 0 && (
            <div className="bg-white rounded-xl shadow-lg p-12 text-center">
              <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">No field lineage data found. Run the seed endpoint to populate metadata tables.</p>
              <p className="text-sm text-gray-400 mt-2">POST /api/admin/seed</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
