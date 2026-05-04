'use client';

import { useState, useEffect } from 'react';
import {
  HelpCircle,
  BookOpen,
  Search,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  RefreshCw,
  FileText,
  Table,
  ShieldCheck,
  CheckCircle,
} from 'lucide-react';

interface CodeTable {
  table_name: string;
  segment: string;
  field_number: string;
  values: { code: string; description: string }[];
}

interface ValidationRule {
  segment: string;
  field_number: string;
  field_name: string;
  rule_type: string;
  severity: string;
  description: string;
}

const SEGMENT_DOCS: {
  segment: string;
  name: string;
  usedIn: string;
  fields: { num: number; name: string; type: string; required: boolean; notes: string }[];
}[] = [
  {
    segment: 'HDR',
    name: 'Header',
    usedIn: 'All files (one per batch)',
    fields: [
      { num: 1, name: 'Record Type', type: 'AN', required: true, notes: '"HDR"' },
      { num: 2, name: 'P Number', type: 'AN', required: true, notes: 'Provider ROADS ID (P#)' },
      { num: 3, name: 'UPN', type: 'AN', required: true, notes: 'Unique Provider Number' },
      { num: 4, name: 'File Type', type: 'AN', required: true, notes: '"STATUS" or "SERVICE"' },
      { num: 5, name: 'File Date', type: 'DT', required: true, notes: 'CCYYMMDD' },
      { num: 6, name: 'File Time', type: 'TM', required: true, notes: 'HHMMSS' },
      { num: 7, name: 'EDI Version', type: 'AN', required: true, notes: '"2"' },
    ],
  },
  {
    segment: 'CPD',
    name: 'Client Profile Data',
    usedIn: 'All STATUS transactions (33 fields per EDI v2 spec v1.52)',
    fields: [
      { num: 1, name: 'Record Type', type: 'AN', required: true, notes: '"CPD"' },
      { num: 2, name: 'Facility ID', type: 'N', required: false, notes: '9-digit MMIS ID (required if no ROADS ID)' },
      { num: 3, name: 'ROADS ID', type: 'N', required: false, notes: 'Required if no Facility ID' },
      { num: 4, name: 'Status Transaction ID', type: 'AN', required: true, notes: '1-50 chars, unique per batch' },
      { num: 5, name: 'Transaction Type', type: 'A', required: false, notes: '"Change" or blank' },
      { num: 6, name: 'Original Client ID', type: 'AN', required: false, notes: 'Required if Transaction Type = Change' },
      { num: 7, name: 'Last Name', type: 'A', required: true, notes: 'Max 60 chars' },
      { num: 8, name: 'First Name', type: 'A', required: true, notes: 'Max 35 chars' },
      { num: 9, name: 'Middle Name', type: 'A', required: false, notes: 'Max 25 chars' },
      { num: 10, name: 'Last Name at Birth', type: 'A', required: true, notes: 'Max 60 chars' },
      { num: 11, name: 'Suffix', type: 'N', required: false, notes: '01-08 (Jr, Sr, II-VII)' },
      { num: 12, name: 'Alias', type: 'R', required: false, notes: 'Repeating: type:first:middle:last' },
      { num: 13, name: 'Date of Birth', type: 'D', required: true, notes: 'CCYYMMDD' },
      { num: 14, name: 'SSN', type: 'N', required: false, notes: '9 digits, no dashes' },
      { num: 15, name: 'Client ID', type: 'AN', required: true, notes: 'Unique per facility' },
      { num: 16, name: 'Client Medicaid ID', type: 'AN', required: false, notes: 'AANNNNNA/AAANNNNA/NNNNNNNA' },
      { num: 17, name: 'County of Residence', type: 'N', required: true, notes: '2-digit OR county code' },
      { num: 18, name: 'County of Responsibility', type: 'N', required: true, notes: '2-digit OR county code' },
      { num: 19, name: 'Gender Identity', type: 'N', required: true, notes: 'Multi-value, see code table' },
      { num: 20, name: 'Gender Identity Specified', type: 'AN', required: false, notes: 'Open text' },
      { num: 21, name: 'Marital Status', type: 'A', required: true, notes: 'See marital_status code table' },
      { num: 22, name: 'Primary Race Ethnicity', type: 'N', required: true, notes: 'See primary_race_ethnicity table' },
      { num: 23, name: 'Open Race Ethnicity', type: 'AN', required: false, notes: 'Open text' },
      { num: 24, name: 'Race Ethnicity Identity', type: 'N', required: false, notes: 'Multi-value' },
      { num: 25, name: 'Other Specified Race Ethnicity', type: 'AN', required: false, notes: 'Open text' },
      { num: 26, name: 'Veteran', type: 'A', required: true, notes: 'Yes/No' },
      { num: 27, name: 'Client Tx Status', type: 'N', required: true, notes: '01-16 per code table' },
      { num: 28, name: 'Competitive Employment', type: 'N', required: true, notes: 'Multi-value, see code table' },
      { num: 29, name: 'Living Arrangement', type: 'N', required: true, notes: '01-33, 99 (v1.37: +32, +33)' },
      { num: 30, name: 'Date Changed Living Arrangement', type: 'D', required: false, notes: 'CCYYMMDD' },
      { num: 31, name: 'Assessment/Screening Date', type: 'D', required: false, notes: 'Req when Tx Status 04 or 16' },
      { num: 32, name: 'Zip Code of Residence', type: 'N', required: true, notes: 'NNNNN (5 digits)' },
      { num: 33, name: 'Screening Time', type: 'T', required: false, notes: 'HHMM, req when Tx Status 16' },
    ],
  },
  {
    segment: 'BHD',
    name: 'Behavioral Health Data',
    usedIn: 'BH episodes, SUD, co-occurring (36 fields per EDI v2 spec v1.52)',
    fields: [
      { num: 1, name: 'Record Type', type: 'AN', required: true, notes: '"BHD"' },
      { num: 2, name: 'SID Number', type: 'N', required: false, notes: '6-8 digits' },
      { num: 3, name: 'ODL/OI Number', type: 'AN', required: false, notes: 'Required if DUII' },
      { num: 4, name: 'State of Residence', type: 'A', required: true, notes: '2-char state code' },
      { num: 5, name: 'Tribal Affiliation', type: 'N', required: true, notes: 'Multi-value 01-11' },
      { num: 6, name: 'BH Admission Date', type: 'D', required: true, notes: 'CCYYMMDD' },
      { num: 7, name: 'Total Number of Dependents', type: 'N', required: true, notes: 'NN' },
      { num: 8, name: 'Number of Child Dependents', type: 'N', required: true, notes: 'NN' },
      { num: 9, name: 'Treatment Plan Indicators', type: 'A', required: true, notes: 'Multi-value' },
      { num: 10, name: 'Source of Income / Support', type: 'A', required: true, notes: 'See code table' },
      { num: 11, name: 'Estimated Gross Monthly Income', type: 'N', required: true, notes: 'NNNNN' },
      { num: 12, name: 'Legal Status', type: 'N', required: true, notes: 'Multi-value 01-17, 99' },
      { num: 13, name: 'Referred From', type: 'N', required: true, notes: 'Multi-value (v1.37: +100-102)' },
      { num: 14, name: 'Referred To', type: 'N', required: true, notes: 'Multi-value' },
      { num: 15, name: 'Primary Health Insurance', type: 'N', required: true, notes: '1-7, 9' },
      { num: 16, name: 'Expected Source of Payment', type: 'N', required: true, notes: 'Multi-value 01-10' },
      { num: 17, name: 'Tobacco Use', type: 'A', required: true, notes: 'Yes/No/UNK' },
      { num: 18, name: 'Pregnant', type: 'A', required: true, notes: 'Yes/No/N/A/UNK' },
      { num: 19, name: 'Arrests Past Month', type: 'N', required: false, notes: 'NN' },
      { num: 20, name: 'Total Arrests', type: 'N', required: false, notes: 'NNN' },
      { num: 21, name: 'Total DUII Arrests', type: 'N', required: false, notes: 'NNN' },
      { num: 22, name: 'Peer Delivered Services', type: 'N', required: true, notes: '1-5' },
      { num: 23, name: 'Years of Education', type: 'N', required: true, notes: '01-24' },
      { num: 24, name: 'Diagnosis', type: 'AN', required: true, notes: 'ICD-10 multi-value, up to 7 chars' },
      { num: 25, name: 'GAF Score', type: 'N', required: false, notes: '1-100' },
      { num: 26, name: 'BH Discharge Date', type: 'D', required: false, notes: 'CCYYMMDD' },
      { num: 27, name: 'Client Last Contact Date BH', type: 'D', required: false, notes: 'Req when discharge provided (v1.38)' },
      { num: 28, name: 'Substance Use Reported', type: 'AN', required: true, notes: 'Yes/No/UNK (v1.31)' },
      { num: 29, name: 'Last Date of Substance Use', type: 'D', required: false, notes: 'CCYYMMDD' },
      { num: 30, name: 'Treatment Service Setting', type: 'N', required: true, notes: '01-08, 72-76, 96' },
      { num: 31, name: 'Treatment Type', type: 'N', required: true, notes: '01=BH, 02=SUD, 03=Co-Occurring' },
      { num: 32, name: 'Service Element', type: 'R', required: true, notes: 'Repeating: prog:start:end' },
      { num: 33, name: 'Rendering Provider ID', type: 'N', required: false, notes: '9-digit MMIS' },
      { num: 34, name: 'CRS Start Date', type: 'D', required: false, notes: 'CCYYMMDD' },
      { num: 35, name: 'CRS End Date', type: 'D', required: false, notes: 'CCYYMMDD' },
      { num: 36, name: 'DUII Service Type', type: 'N', required: false, notes: '01=Education, 02=Rehabilitation' },
    ],
  },
  {
    segment: 'ADD',
    name: 'Addiction Detail',
    usedIn: 'SUD and co-occurring episodes (12 fields per EDI v2 spec v1.52)',
    fields: [
      { num: 1, name: 'Record Type', type: 'AN', required: true, notes: '"ADD"' },
      { num: 2, name: 'Substance Problem', type: 'R', required: true, notes: 'Repeating: substance:age:freq:route:mat (up to 7)' },
      { num: 3, name: 'Addiction Assessed LOC', type: 'N', required: true, notes: 'ASAM 3rd (01-16) or 4th (17-26) edition' },
      { num: 4, name: 'Addiction Current LOC', type: 'N', required: true, notes: 'ASAM 3rd (01-16) or 4th (17-26) edition' },
      { num: 5, name: 'Frequency Self Help Programs', type: 'N', required: true, notes: '1-6, 9' },
      { num: 6, name: 'Positive Alcohol / Drug Tests', type: 'N', required: true, notes: 'NN' },
      { num: 7, name: 'Parent in Residential w/ Children', type: 'R', required: false, notes: 'Repeating: dob:admit:discharge' },
      { num: 8, name: 'DUII Completion Date', type: 'D', required: false, notes: 'CCYYMMDD' },
      { num: 9, name: 'SUD Discharge Date', type: 'D', required: false, notes: 'CCYYMMDD' },
      { num: 10, name: 'Client Last Contact Date SUD', type: 'D', required: false, notes: 'CCYYMMDD' },
      { num: 11, name: 'SUD Admission Date', type: 'D', required: true, notes: 'CCYYMMDD' },
      { num: 12, name: 'SUD Treatment Status', type: 'N', required: false, notes: '01=Active, 03-10' },
    ],
  },
  {
    segment: 'TRL',
    name: 'Trailer',
    usedIn: 'All files (one per batch)',
    fields: [
      { num: 1, name: 'Record Type', type: 'AN', required: true, notes: '"TRL"' },
      { num: 2, name: 'Total Records', type: 'NM', required: true, notes: 'Count of all records in file' },
      { num: 3, name: 'Total Transactions', type: 'NM', required: true, notes: 'Count of CPD segments' },
    ],
  },
];

export default function HelpPage() {
  const [codeTables, setCodeTables] = useState<CodeTable[]>([]);
  const [rules, setRules] = useState<ValidationRule[]>([]);
  const [loadingTables, setLoadingTables] = useState(true);
  const [loadingRules, setLoadingRules] = useState(true);
  const [tableError, setTableError] = useState('');
  const [ruleError, setRuleError] = useState('');
  const [search, setSearch] = useState('');
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<'segments' | 'rules' | 'codes' | 'format'>('segments');
  const [expandedSegments, setExpandedSegments] = useState<Record<string, boolean>>({ HDR: true, CPD: true });

  function loadTables() {
    setLoadingTables(true);
    setTableError('');
    fetch('/api/lookups')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(data => {
        const tables = data.tables || [];
        setCodeTables(tables);
        // Auto-expand first 3
        const expanded: Record<string, boolean> = {};
        tables.slice(0, 3).forEach((t: CodeTable) => { expanded[t.table_name] = true; });
        setExpandedTables(expanded);
      })
      .catch(err => setTableError(`Failed to load code tables: ${err.message}`))
      .finally(() => setLoadingTables(false));
  }

  function loadRules() {
    setLoadingRules(true);
    setRuleError('');
    fetch('/api/validation')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(data => setRules(data.rules || []))
      .catch(err => setRuleError(`Failed to load validation rules: ${err.message}`))
      .finally(() => setLoadingRules(false));
  }

  useEffect(() => {
    loadTables();
    loadRules();
  }, []);

  const filteredTables = codeTables.filter(t =>
    !search || t.table_name.toLowerCase().includes(search.toLowerCase()) ||
    t.segment?.toLowerCase().includes(search.toLowerCase()) ||
    t.values?.some(v => v.code.toLowerCase().includes(search.toLowerCase()) || v.description.toLowerCase().includes(search.toLowerCase()))
  );

  const filteredRules = rules.filter(r =>
    !search || r.field_name?.toLowerCase().includes(search.toLowerCase()) ||
    r.segment?.toLowerCase().includes(search.toLowerCase()) ||
    r.description?.toLowerCase().includes(search.toLowerCase())
  );

  const tabs = [
    { key: 'segments' as const, label: 'Segment Reference', icon: BookOpen },
    { key: 'rules' as const, label: `Validation Rules (${rules.length})`, icon: ShieldCheck },
    { key: 'codes' as const, label: `Code Tables (${codeTables.length})`, icon: Table },
    { key: 'format' as const, label: 'File Format', icon: FileText },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <HelpCircle className="w-6 h-6 text-green-600" />
            Help &amp; Technical Reference
          </h1>
          <div className="flex items-center gap-2 mt-2">
            <span className="px-2.5 py-1 bg-green-100 text-green-800 rounded-full text-xs font-semibold border border-green-200">Data Dictionary v1.39</span>
            <span className="px-2.5 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-semibold border border-blue-200">EDI Specs v1.52</span>
            <span className="px-2.5 py-1 bg-gray-100 text-gray-600 rounded-full text-xs border border-gray-200">March 2026</span>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          placeholder="Search segments, rules, code tables..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none"
        />
        {search && (
          <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm">
            Clear
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-100 rounded-lg p-1">
        {tabs.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-all ${
                activeTab === tab.key
                  ? 'bg-white text-green-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Segment Reference Tab */}
      {activeTab === 'segments' && (
        <div className="space-y-4">
          {/* Segment summary table */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden mb-4">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-3 text-left">Segment</th>
                  <th className="px-4 py-3 text-left">Name</th>
                  <th className="px-4 py-3 text-left">Used In</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['HDR', 'Header', 'All files (one per batch)'],
                  ['CPD', 'Client Profile Data', 'All STATUS transactions'],
                  ['BHD', 'Behavioral Health Data', 'BH episodes, SUD, co-occurring'],
                  ['ADD', 'Addiction Detail', 'SUD, co-occurring episodes'],
                  ['MCD', 'Mental Health Crisis', 'MH crisis events'],
                  ['MOB', 'Mobile Crisis', 'Mobile crisis dispatch'],
                  ['INS', 'Involuntary Service', 'Pre-commitment, revocation'],
                  ['SSI', 'Stabilization Intake', 'Stabilization services'],
                  ['SSD', 'Stabilization Discharge', 'Stabilization discharge'],
                  ['BRN', 'BHRN Services', 'Behavioral Health Resource Network'],
                  ['RLD', 'REALD/SOGI', 'Race, Ethnicity, Language, Disability'],
                  ['NMS', 'Non-Medicaid Service', 'SERVICE files (billing)'],
                  ['TRL', 'Trailer', 'All files (one per batch)'],
                ].filter(([seg, name, used]) =>
                  !search ||
                  seg.toLowerCase().includes(search.toLowerCase()) ||
                  name.toLowerCase().includes(search.toLowerCase()) ||
                  used.toLowerCase().includes(search.toLowerCase())
                ).map(([seg, name, used], i) => (
                  <tr key={seg} className={`border-t border-gray-50 ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'}`}>
                    <td className="px-4 py-2.5">
                      <span className="font-mono font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded">{seg}</span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-gray-900">{name}</td>
                    <td className="px-4 py-2.5 text-gray-600">{used}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Detailed field docs */}
          <h3 className="text-lg font-semibold text-gray-900 mt-6 mb-3">Field-Level Documentation</h3>
          {SEGMENT_DOCS.filter(s =>
            !search ||
            s.segment.toLowerCase().includes(search.toLowerCase()) ||
            s.name.toLowerCase().includes(search.toLowerCase()) ||
            s.fields.some(f => f.name.toLowerCase().includes(search.toLowerCase()))
          ).map(seg => {
            const isExpanded = expandedSegments[seg.segment] || false;
            return (
              <div key={seg.segment} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <button
                  onClick={() => setExpandedSegments(prev => ({ ...prev, [seg.segment]: !prev[seg.segment] }))}
                  className="w-full flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-green-700 bg-green-50 px-2.5 py-1 rounded text-sm">{seg.segment}</span>
                    <span className="font-semibold text-gray-900">{seg.name}</span>
                    <span className="text-xs text-gray-400">{seg.fields.length} fields</span>
                  </div>
                  {isExpanded ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                </button>
                {isExpanded && (
                  <div className="border-t border-gray-100">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                        <tr>
                          <th className="px-4 py-2 text-left w-16">#</th>
                          <th className="px-4 py-2 text-left">Field Name</th>
                          <th className="px-4 py-2 text-left w-16">Type</th>
                          <th className="px-4 py-2 text-left w-20">Required</th>
                          <th className="px-4 py-2 text-left">Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {seg.fields.map((f, i) => (
                          <tr key={f.num} className={`border-t border-gray-50 ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'}`}>
                            <td className="px-4 py-2 font-mono text-gray-500">{f.num}</td>
                            <td className="px-4 py-2 font-medium text-gray-900">{f.name}</td>
                            <td className="px-4 py-2">
                              <span className="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded font-mono">{f.type}</span>
                            </td>
                            <td className="px-4 py-2">
                              {f.required ? (
                                <CheckCircle className="w-4 h-4 text-green-500" />
                              ) : (
                                <span className="text-gray-300">-</span>
                              )}
                            </td>
                            <td className="px-4 py-2 text-gray-600 text-xs">{f.notes}</td>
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

      {/* Validation Rules Tab */}
      {activeTab === 'rules' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-green-600" />
              Validation Rules
              <span className="text-sm text-gray-400 font-normal">({filteredRules.length})</span>
            </h2>
            {ruleError && (
              <button onClick={loadRules} className="text-sm text-green-700 hover:text-green-900 flex items-center gap-1">
                <RefreshCw className="w-3 h-3" /> Retry
              </button>
            )}
          </div>
          {ruleError ? (
            <div className="p-6 text-center">
              <AlertTriangle className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
              <p className="text-sm text-gray-600 mb-2">{ruleError}</p>
              <button onClick={loadRules} className="text-sm text-green-700 hover:text-green-900 font-medium flex items-center gap-1 mx-auto">
                <RefreshCw className="w-3 h-3" /> Retry
              </button>
            </div>
          ) : loadingRules ? (
            <div className="p-8 text-center text-gray-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
              Loading validation rules...
            </div>
          ) : filteredRules.length === 0 ? (
            <div className="p-8 text-center text-gray-400 text-sm">
              {search ? `No rules matching "${search}"` : 'No validation rules loaded. Run POST /api/admin/seed first.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-4 py-3 text-left">Segment</th>
                    <th className="px-4 py-3 text-left">Field #</th>
                    <th className="px-4 py-3 text-left">Field</th>
                    <th className="px-4 py-3 text-left">Type</th>
                    <th className="px-4 py-3 text-left">Severity</th>
                    <th className="px-4 py-3 text-left">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRules.map((r, i) => (
                    <tr key={i} className={`border-t border-gray-50 hover:bg-gray-50 ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'}`}>
                      <td className="px-4 py-2.5">
                        <span className="font-mono text-green-700 bg-green-50 px-2 py-0.5 rounded text-xs">{r.segment}</span>
                      </td>
                      <td className="px-4 py-2.5 text-gray-600">{r.field_number}</td>
                      <td className="px-4 py-2.5 font-medium text-gray-900">{r.field_name}</td>
                      <td className="px-4 py-2.5">
                        <span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded">{r.rule_type}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${
                          r.severity === 'error' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'
                        }`}>
                          {r.severity === 'error' ? <AlertTriangle className="w-3 h-3" /> : null}
                          {r.severity}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-gray-600 text-xs max-w-[300px]">{r.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Code Tables Tab */}
      {activeTab === 'codes' && (
        <div>
          {tableError ? (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 text-center">
              <AlertTriangle className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
              <p className="text-sm text-gray-600 mb-2">{tableError}</p>
              <button onClick={loadTables} className="text-sm text-green-700 hover:text-green-900 font-medium flex items-center gap-1 mx-auto">
                <RefreshCw className="w-3 h-3" /> Retry
              </button>
            </div>
          ) : loadingTables ? (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center text-gray-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
              Loading code tables...
            </div>
          ) : filteredTables.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center text-gray-400 text-sm">
              {search ? `No code tables matching "${search}"` : 'No code tables loaded. Run POST /api/admin/seed first.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTables.map(table => {
                const isExpanded = expandedTables[table.table_name] || false;
                return (
                  <div key={table.table_name} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                    <button
                      onClick={() => setExpandedTables(prev => ({ ...prev, [table.table_name]: !prev[table.table_name] }))}
                      className="w-full flex items-center justify-between px-6 py-3.5 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        {isExpanded ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                        <span className="font-semibold text-gray-900 text-sm">{table.table_name}</span>
                        <span className="text-xs text-gray-400">
                          {table.segment} field {table.field_number}
                        </span>
                      </div>
                      <span className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-full font-medium">
                        {table.values?.length || 0} values
                      </span>
                    </button>
                    {isExpanded && (
                      <div className="border-t border-gray-100">
                        <table className="w-full text-sm">
                          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                            <tr>
                              <th className="px-6 py-2 text-left w-32">Code</th>
                              <th className="px-6 py-2 text-left">Description</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(table.values || []).map((v, i) => (
                              <tr key={i} className={`border-t border-gray-50 ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'}`}>
                                <td className="px-6 py-1.5 font-mono text-green-700 text-xs">{v.code}</td>
                                <td className="px-6 py-1.5 text-gray-700">{v.description}</td>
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
      )}

      {/* File Format Tab */}
      {activeTab === 'format' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <FileText className="w-5 h-5 text-green-600" />
            File Format Rules
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold text-gray-800 mb-3 text-sm uppercase tracking-wide">Delimiters</h3>
              <div className="space-y-3">
                {[
                  { char: '*', label: 'Asterisk', desc: 'Field delimiter (separates fields within a segment)' },
                  { char: '~', label: 'Tilde', desc: 'Segment terminator (end of each record) + newline' },
                  { char: '|', label: 'Pipe', desc: 'Multi-value separator within a single field' },
                  { char: ':', label: 'Colon', desc: 'Sub-element separator for composite fields' },
                ].map(d => (
                  <div key={d.char} className="flex items-start gap-3">
                    <code className="bg-gray-900 text-green-400 px-3 py-1 rounded font-mono text-lg flex-shrink-0">{d.char}</code>
                    <div>
                      <span className="font-medium text-gray-900 text-sm">{d.label}</span>
                      <p className="text-xs text-gray-500">{d.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-gray-800 mb-3 text-sm uppercase tracking-wide">File Naming</h3>
              <div className="space-y-2 text-sm">
                <div className="bg-gray-50 rounded-lg p-3">
                  <div className="font-mono text-xs text-gray-500 mb-1">STATUS file:</div>
                  <code className="text-green-700 font-medium">STATUS + P# (15 digits) + CCYYMMDD + HHMMSS</code>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <div className="font-mono text-xs text-gray-500 mb-1">SERVICE file:</div>
                  <code className="text-blue-700 font-medium">SERVICE + P# (15 digits) + CCYYMMDD + HHMMSS</code>
                </div>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                  <div className="font-mono text-xs text-yellow-600 mb-1">Certification prefix:</div>
                  <code className="text-yellow-800 font-medium">CERT + TYPE + ...</code>
                </div>
              </div>
              <h3 className="font-semibold text-gray-800 mt-6 mb-3 text-sm uppercase tracking-wide">Other Rules</h3>
              <ul className="space-y-1.5 text-sm text-gray-700">
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                  Dates in <code className="bg-gray-100 px-1 rounded text-xs">CCYYMMDD</code> format
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                  Trailer segment: no newline after tilde
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                  EDI version must be &quot;2&quot;
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                  All text fields left-justified, no trailing spaces
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
