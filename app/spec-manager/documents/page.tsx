'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  FileText,
  Upload,
  Search,
  RefreshCw,
  Filter,
  Eye,
  Download,
  CheckCircle2,
  Clock,
  Sparkles,
  Loader2,
  Zap,
  AlertTriangle,
} from 'lucide-react';

interface Document {
  id: number;
  agency_id: number;
  agency_code: string;
  agency_name: string;
  state_code: string;
  document_type: string;
  title: string;
  version: string | null;
  effective_date: string | null;
  file_path: string | null;
  status: string;
  notes: string | null;
  created_at: string;
}

const DOCUMENT_TYPES = [
  { value: '', label: 'All Types' },
  { value: 'specification', label: 'Technical Specification' },
  { value: 'implementation_guide', label: 'Implementation Guide' },
  { value: 'code_table', label: 'Code Table Document' },
  { value: 'addendum', label: 'Addendum/Update' },
  { value: 'mapping', label: 'Data Mapping Document' },
  { value: 'other', label: 'Other' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'pending', label: 'Pending Review' },
  { value: 'processing', label: 'Processing' },
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
];

interface AnalysisResult {
  documentId: number;
  counts: {
    total: number;
    engineFixable: number;
    nextgenRequired: number;
    documentationOnly: number;
  };
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [analyzingId, setAnalyzingId] = useState<number | null>(null);
  const [analysisResults, setAnalysisResults] = useState<Record<number, AnalysisResult>>({});
  const [showAnalysisModal, setShowAnalysisModal] = useState(false);
  const [currentAnalysis, setCurrentAnalysis] = useState<AnalysisResult | null>(null);

  useEffect(() => {
    fetchDocuments();
  }, [typeFilter, statusFilter]);

  async function fetchDocuments() {
    setLoading(true);
    try {
      let url = '/api/spec-manager/documents?';
      if (typeFilter) url += `type=${typeFilter}&`;
      if (statusFilter) url += `status=${statusFilter}&`;

      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        setDocuments(data.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch documents:', error);
    } finally {
      setLoading(false);
    }
  }

  async function analyzeDocument(docId: number) {
    setAnalyzingId(docId);
    try {
      const response = await fetch('/api/spec-manager/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId: docId }),
      });

      if (response.ok) {
        const data = await response.json();
        const result: AnalysisResult = {
          documentId: docId,
          counts: data.counts,
        };
        setAnalysisResults(prev => ({ ...prev, [docId]: result }));
        setCurrentAnalysis(result);
        setShowAnalysisModal(true);
        // Refresh documents to show updated status
        fetchDocuments();
      } else {
        const error = await response.json();
        alert(`Analysis failed: ${error.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Failed to analyze document:', error);
      alert('Failed to analyze document. Please try again.');
    } finally {
      setAnalyzingId(null);
    }
  }

  const filteredDocuments = documents.filter(doc =>
    doc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    doc.agency_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    doc.agency_code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-bold">
            <CheckCircle2 className="w-3 h-3" /> Active
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-bold">
            <Clock className="w-3 h-3" /> Pending
          </span>
        );
      case 'processing':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-bold">
            <Sparkles className="w-3 h-3" /> Processing
          </span>
        );
      case 'analyzed':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-800 rounded-full text-xs font-bold">
            <Zap className="w-3 h-3" /> Analyzed
          </span>
        );
      case 'archived':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-bold">
            Archived
          </span>
        );
      default:
        return (
          <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded-full text-xs font-bold">
            {status}
          </span>
        );
    }
  };

  const getTypeLabel = (type: string) => {
    const found = DOCUMENT_TYPES.find(t => t.value === type);
    return found ? found.label : type;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <FileText className="w-10 h-10 text-purple-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Document Library</h1>
              <p className="text-gray-800">
                Manage specification documents across all agencies
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchDocuments}
              className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-900 font-bold rounded-lg hover:bg-gray-200"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              href="/spec-manager/documents/upload"
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700"
            >
              <Upload className="w-4 h-4" />
              Upload Document
            </Link>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-lg p-4 mb-6">
        <div className="flex items-center gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-600" />
            <input
              type="text"
              placeholder="Search documents..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-5 h-5 text-gray-700" />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            >
              {DOCUMENT_TYPES.map(type => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            >
              {STATUS_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Documents Table */}
      <div className="bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-100 border-b-2 border-gray-200">
              <th className="text-left p-4 font-bold text-gray-900">Document</th>
              <th className="text-left p-4 font-bold text-gray-900">Agency</th>
              <th className="text-left p-4 font-bold text-gray-900">Type</th>
              <th className="text-center p-4 font-bold text-gray-900">Version</th>
              <th className="text-center p-4 font-bold text-gray-900">Status</th>
              <th className="text-left p-4 font-bold text-gray-900">Uploaded</th>
              <th className="text-center p-4 font-bold text-gray-900">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center">
                  <RefreshCw className="w-8 h-8 mx-auto text-purple-600 animate-spin mb-2" />
                  <p className="text-gray-800">Loading documents...</p>
                </td>
              </tr>
            ) : filteredDocuments.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center">
                  <FileText className="w-12 h-12 mx-auto text-gray-600 mb-3" />
                  <p className="text-gray-800 font-medium">No documents found</p>
                  <Link
                    href="/spec-manager/documents/upload"
                    className="mt-3 inline-flex items-center gap-2 text-purple-600 font-bold hover:underline"
                  >
                    <Upload className="w-4 h-4" /> Upload your first document
                  </Link>
                </td>
              </tr>
            ) : (
              filteredDocuments.map((doc) => (
                <tr key={doc.id} className="border-b border-gray-200 hover:bg-gray-50">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <FileText className="w-8 h-8 text-purple-600 flex-shrink-0" />
                      <div>
                        <div className="font-bold text-gray-900">{doc.title}</div>
                        {doc.notes && (
                          <div className="text-xs text-gray-600 mt-1 truncate max-w-xs">
                            {doc.notes}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <Link
                      href={`/spec-manager/agencies/${doc.agency_id}`}
                      className="hover:text-purple-600"
                    >
                      <div className="font-bold text-gray-900">{doc.agency_name}</div>
                      <div className="text-sm text-gray-600">{doc.state_code}</div>
                    </Link>
                  </td>
                  <td className="p-4">
                    <span className="text-gray-800">{getTypeLabel(doc.document_type)}</span>
                  </td>
                  <td className="p-4 text-center">
                    <span className="font-mono text-gray-800">{doc.version || '-'}</span>
                  </td>
                  <td className="p-4 text-center">
                    {getStatusBadge(doc.status)}
                  </td>
                  <td className="p-4">
                    <div className="text-gray-800">
                      {new Date(doc.created_at).toLocaleDateString()}
                    </div>
                    {doc.effective_date && (
                      <div className="text-xs text-gray-600">
                        Effective: {new Date(doc.effective_date).toLocaleDateString()}
                      </div>
                    )}
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        className="p-2 hover:bg-gray-100 rounded-lg"
                        title="View Document"
                      >
                        <Eye className="w-4 h-4 text-gray-600" />
                      </button>
                      {doc.file_path && (
                        <button
                          className="p-2 hover:bg-gray-100 rounded-lg"
                          title="Download"
                        >
                          <Download className="w-4 h-4 text-gray-600" />
                        </button>
                      )}
                      <button
                        onClick={() => analyzeDocument(doc.id)}
                        disabled={analyzingId === doc.id}
                        className="p-2 hover:bg-purple-100 rounded-lg disabled:opacity-50"
                        title={doc.status === 'analyzed' ? 'Re-analyze with AI' : 'Analyze with AI'}
                      >
                        {analyzingId === doc.id ? (
                          <Loader2 className="w-4 h-4 text-purple-600 animate-spin" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-purple-600" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Stats Summary */}
      {!loading && filteredDocuments.length > 0 && (
        <div className="mt-6 bg-gray-100 rounded-xl p-4">
          <div className="flex items-center justify-between text-sm text-gray-800">
            <span>
              Showing {filteredDocuments.length} of {documents.length} documents
            </span>
            <span>
              Pending Review: {documents.filter(d => d.status === 'pending').length} |
              Analyzed: {documents.filter(d => d.status === 'analyzed').length} |
              Active: {documents.filter(d => d.status === 'active').length}
            </span>
          </div>
        </div>
      )}

      {/* Analysis Results Modal */}
      {showAnalysisModal && currentAnalysis && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full mx-4 overflow-hidden">
            <div className="bg-purple-600 px-6 py-4 flex items-center gap-3">
              <Sparkles className="w-6 h-6 text-white" />
              <h2 className="text-xl font-bold text-white">Analysis Complete</h2>
            </div>
            <div className="p-6">
              <p className="text-gray-800 mb-4">
                AI analysis has detected the following changes in the document:
              </p>
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="bg-gray-100 rounded-lg p-4 text-center">
                  <div className="text-3xl font-bold text-gray-900">{currentAnalysis.counts.total}</div>
                  <div className="text-sm text-gray-600">Total Changes</div>
                </div>
                <div className="bg-green-100 rounded-lg p-4 text-center">
                  <div className="text-3xl font-bold text-green-700">{currentAnalysis.counts.engineFixable}</div>
                  <div className="text-sm text-green-700">Auto-Fixable</div>
                </div>
                <div className="bg-orange-100 rounded-lg p-4 text-center">
                  <div className="text-3xl font-bold text-orange-700">{currentAnalysis.counts.nextgenRequired}</div>
                  <div className="text-sm text-orange-700">NextGen Required</div>
                </div>
                <div className="bg-blue-100 rounded-lg p-4 text-center">
                  <div className="text-3xl font-bold text-blue-700">{currentAnalysis.counts.documentationOnly}</div>
                  <div className="text-sm text-blue-700">Documentation Only</div>
                </div>
              </div>
              {currentAnalysis.counts.nextgenRequired > 0 && (
                <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-orange-800">
                    <strong>{currentAnalysis.counts.nextgenRequired} changes</strong> require NextGen EHR updates.
                    These have been flagged for manual review.
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowAnalysisModal(false)}
                  className="px-4 py-2 bg-gray-200 text-gray-700 font-bold rounded-lg hover:bg-gray-300"
                >
                  Close
                </button>
                <Link
                  href="/spec-manager/changes"
                  className="px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700"
                >
                  Review Changes
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
