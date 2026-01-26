'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  Download,
  RefreshCw,
  AlertTriangle,
  ChevronRight,
  Search,
} from 'lucide-react';

interface Batch {
  id: number;
  batch_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  total_records: number;
  valid_records: number;
  rejected_records: number;
  hl7_file_path: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

interface ValidationError {
  id: number;
  rule_id: string;
  field: string;
  segment: string;
  severity: 'FATAL' | 'WARNING';
  message: string;
  value: string | null;
}

// Demo data
const demoBatches: Batch[] = [
  {
    id: 1,
    batch_id: 'BATCH-20260123-001',
    status: 'completed',
    total_records: 5,
    valid_records: 4,
    rejected_records: 1,
    hl7_file_path: '/output/DBHDS_ADT_20260123_143022.hl7',
    started_at: '2026-01-23T14:30:00',
    completed_at: '2026-01-23T14:30:22',
    created_at: '2026-01-23T14:30:00',
  },
  {
    id: 2,
    batch_id: 'BATCH-20260123-002',
    status: 'completed',
    total_records: 3,
    valid_records: 3,
    rejected_records: 0,
    hl7_file_path: '/output/DBHDS_ADT_20260123_163045.hl7',
    started_at: '2026-01-23T16:30:00',
    completed_at: '2026-01-23T16:30:45',
    created_at: '2026-01-23T16:30:00',
  },
];

const demoErrors: ValidationError[] = [
  {
    id: 1,
    rule_id: 'PID_DOB_REQ',
    field: 'PID-7',
    segment: 'PID',
    severity: 'FATAL',
    message: 'Date of Birth is required for A01 messages',
    value: null,
  },
];

export default function BatchesPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchBatches();
  }, []);

  async function fetchBatches() {
    setLoading(true);
    try {
      const response = await fetch('/api/batches');
      if (response.ok) {
        const data = await response.json();
        // Use API data if available, otherwise fall back to demo data
        setBatches(data.batches?.length > 0 ? data.batches : demoBatches);
      } else {
        setBatches(demoBatches);
      }
    } catch {
      setBatches(demoBatches);
    } finally {
      setLoading(false);
    }
  }

  async function viewBatchDetails(batch: Batch) {
    setSelectedBatch(batch);
    try {
      const response = await fetch(`/api/batches?batch_id=${batch.batch_id}`);
      if (response.ok) {
        const data = await response.json();
        setErrors(data.errors || []);
      } else if (batch.rejected_records > 0) {
        setErrors(demoErrors);
      } else {
        setErrors([]);
      }
    } catch {
      if (batch.rejected_records > 0) {
        setErrors(demoErrors);
      } else {
        setErrors([]);
      }
    }
  }

  const getStatusIcon = (status: Batch['status']) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'failed':
        return <XCircle className="w-5 h-5 text-red-500" />;
      case 'processing':
        return <RefreshCw className="w-5 h-5 text-yellow-500 animate-spin" />;
      default:
        return <Clock className="w-5 h-5 text-gray-400" />;
    }
  };

  const getStatusBadge = (status: Batch['status']) => {
    const styles = {
      completed: 'bg-green-100 text-green-700',
      failed: 'bg-red-100 text-red-700',
      processing: 'bg-yellow-100 text-yellow-700',
      pending: 'bg-gray-100 text-gray-700',
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status]}`}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  const filteredBatches = batches.filter(
    (batch) =>
      batch.batch_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      batch.status.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Batch History</h1>
            <p className="text-gray-900 mt-1">
              View past DBHDS submissions and validation results
            </p>
          </div>
          <Link
            href="/pipeline"
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <RefreshCw className="w-4 h-4" />
            Run New Batch
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Batch List */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-xl shadow-lg overflow-hidden">
            {/* Search */}
            <div className="p-4 border-b border-gray-200">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search batches..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>

            {/* Batch Table */}
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                      Batch ID
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                      Records
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                      Completed
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-800 uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-gray-800">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                        Loading batches...
                      </td>
                    </tr>
                  ) : filteredBatches.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-gray-800">
                        <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
                        No batches found
                      </td>
                    </tr>
                  ) : (
                    filteredBatches.map((batch) => (
                      <tr
                        key={batch.id}
                        className={`hover:bg-gray-50 cursor-pointer ${
                          selectedBatch?.id === batch.id ? 'bg-blue-50' : ''
                        }`}
                        onClick={() => viewBatchDetails(batch)}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            {getStatusIcon(batch.status)}
                            <span className="font-medium text-gray-900">{batch.batch_id}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">{getStatusBadge(batch.status)}</td>
                        <td className="px-4 py-3">
                          <div className="text-sm">
                            <span className="text-green-600">{batch.valid_records}</span>
                            <span className="text-gray-700"> / </span>
                            <span className="text-gray-900">{batch.total_records}</span>
                            {batch.rejected_records > 0 && (
                              <span className="text-red-500 ml-1">
                                ({batch.rejected_records} rejected)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900">
                          {batch.completed_at
                            ? new Date(batch.completed_at).toLocaleString()
                            : '-'}
                        </td>
                        <td className="px-4 py-3">
                          <button className="text-blue-600 hover:text-blue-800">
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Batch Details */}
        <div className="lg:col-span-1">
          {selectedBatch ? (
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Batch Details</h2>

              <div className="space-y-4">
                <div>
                  <label className="text-xs text-gray-800 uppercase">Batch ID</label>
                  <div className="font-medium text-gray-900">{selectedBatch.batch_id}</div>
                </div>

                <div>
                  <label className="text-xs text-gray-800 uppercase">Status</label>
                  <div>{getStatusBadge(selectedBatch.status)}</div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-gray-50 p-3 rounded-lg text-center">
                    <div className="text-xl font-bold text-gray-900">
                      {selectedBatch.total_records}
                    </div>
                    <div className="text-xs text-gray-800">Total</div>
                  </div>
                  <div className="bg-green-50 p-3 rounded-lg text-center">
                    <div className="text-xl font-bold text-green-600">
                      {selectedBatch.valid_records}
                    </div>
                    <div className="text-xs text-gray-800">Valid</div>
                  </div>
                  <div className="bg-red-50 p-3 rounded-lg text-center">
                    <div className="text-xl font-bold text-red-600">
                      {selectedBatch.rejected_records}
                    </div>
                    <div className="text-xs text-gray-800">Rejected</div>
                  </div>
                </div>

                {selectedBatch.hl7_file_path && (
                  <div>
                    <label className="text-xs text-gray-800 uppercase">HL7 File</label>
                    <div className="flex items-center gap-2 mt-1">
                      <FileText className="w-4 h-4 text-gray-400" />
                      <span className="text-sm text-gray-700 truncate">
                        {selectedBatch.hl7_file_path.split('/').pop()}
                      </span>
                      <button className="text-blue-600 hover:text-blue-800">
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="text-xs text-gray-800 uppercase">Timing</label>
                  <div className="text-sm text-gray-700">
                    {selectedBatch.started_at && (
                      <div>Started: {new Date(selectedBatch.started_at).toLocaleString()}</div>
                    )}
                    {selectedBatch.completed_at && (
                      <div>Completed: {new Date(selectedBatch.completed_at).toLocaleString()}</div>
                    )}
                  </div>
                </div>
              </div>

              {/* Validation Errors */}
              {errors.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">Validation Errors</h3>
                  <div className="space-y-2">
                    {errors.map((error) => (
                      <div
                        key={error.id}
                        className={`p-3 rounded-lg text-sm ${
                          error.severity === 'FATAL'
                            ? 'bg-red-50 border border-red-200'
                            : 'bg-yellow-50 border border-yellow-200'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <AlertTriangle
                            className={`w-4 h-4 ${
                              error.severity === 'FATAL' ? 'text-red-500' : 'text-yellow-500'
                            }`}
                          />
                          <span className="font-medium">{error.rule_id}</span>
                          <span
                            className={`text-xs px-1.5 py-0.5 rounded ${
                              error.severity === 'FATAL'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-yellow-100 text-yellow-700'
                            }`}
                          >
                            {error.severity}
                          </span>
                        </div>
                        <div className="text-gray-700">{error.message}</div>
                        <div className="text-xs text-gray-800 mt-1">
                          Segment: {error.segment} | Field: {error.field}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-xl shadow-lg p-6 text-center text-gray-800">
              <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p>Select a batch to view details</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
