'use client';

import { useState, useEffect } from 'react';
import {
  PlayCircle,
  FileText,
  RefreshCw,
  Download,
  CheckCircle,
  AlertTriangle,
  Clock,
  FileCheck,
  Cog,
} from 'lucide-react';

interface Batch {
  id: number;
  batch_number: string;
  file_type: string;
  facility_id: string;
  total_records: number;
  total_transactions: number;
  status: string;
  is_certification: boolean;
  file_name: string;
  created_at: string;
}

export default function PipelinePage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genType, setGenType] = useState('');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    loadBatches();
  }, []);

  async function loadBatches() {
    setLoading(true);
    try {
      const res = await fetch('/api/pipeline');
      const data = await res.json();
      setBatches(data.recent_batches || data.batches || []);
    } catch {
      setError('Failed to load batches');
    } finally {
      setLoading(false);
    }
  }

  async function generateFile(fileType: string, isCert: boolean) {
    setGenerating(true);
    setGenType(isCert ? `CERT ${fileType}` : fileType);
    setResult(null);
    setError('');
    try {
      const res = await fetch('/api/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facility_id: '500703921',
          file_type: fileType,
          is_certification: isCert,
          submit_sftp: false,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setResult(data);
        loadBatches();
      } else {
        setError(data.error || 'Generation failed');
      }
    } catch {
      setError('Failed to generate file');
    } finally {
      setGenerating(false);
      setGenType('');
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Cog className="w-6 h-6 text-green-600" />
            Pipeline
          </h1>
          <p className="text-gray-500 mt-1">Generate and submit ROADS STATUS / SERVICE files to OHA</p>
        </div>
        <button
          onClick={loadBatches}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-gray-700 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Action Buttons */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4">Generate Files</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <ActionButton
            label="CERT STATUS"
            desc="Certification test file"
            icon={FileCheck}
            color="yellow"
            onClick={() => generateFile('STATUS', true)}
            disabled={generating}
            loading={generating && genType === 'CERT STATUS'}
          />
          <ActionButton
            label="STATUS File"
            desc="Treatment episodes"
            icon={FileText}
            color="green"
            onClick={() => generateFile('STATUS', false)}
            disabled={generating}
            loading={generating && genType === 'STATUS'}
          />
          <ActionButton
            label="CERT SERVICE"
            desc="Certification test file"
            icon={FileCheck}
            color="orange"
            onClick={() => generateFile('SERVICE', true)}
            disabled={generating}
            loading={generating && genType === 'CERT SERVICE'}
          />
          <ActionButton
            label="SERVICE File"
            desc="Non-Medicaid services"
            icon={FileText}
            color="blue"
            onClick={() => generateFile('SERVICE', false)}
            disabled={generating}
            loading={generating && genType === 'SERVICE'}
          />
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-800 p-4 rounded-lg mb-6 text-sm">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError('')} className="ml-auto text-red-600 hover:text-red-800 font-medium">
            Dismiss
          </button>
        </div>
      )}

      {/* Generation Result */}
      {result && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-6 mb-6">
          <div className="flex items-start gap-3 mb-4">
            <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-green-900 text-lg">File Generated Successfully</h3>
              <div className="mt-2 grid grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="text-green-700 block text-xs font-medium">File Name</span>
                  <span className="font-mono text-green-900">{result.file_name}</span>
                </div>
                <div>
                  <span className="text-green-700 block text-xs font-medium">Transactions</span>
                  <span className="text-green-900 font-bold">{result.total_transactions}</span>
                </div>
                <div>
                  <span className="text-green-700 block text-xs font-medium">Records</span>
                  <span className="text-green-900 font-bold">{result.total_records}</span>
                </div>
              </div>
            </div>
          </div>
          {result.file_content_preview && (
            <div className="relative">
              <div className="flex items-center justify-between bg-gray-900 rounded-t-lg px-4 py-2">
                <span className="text-gray-400 text-xs font-mono">File Preview — {result.file_name}</span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(result.file_content || result.file_content_preview);
                    }}
                    className="text-gray-400 hover:text-white text-xs flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" /> Copy Full File
                  </button>
                  <button
                    onClick={() => {
                      const content = result.file_content || result.file_content_preview;
                      const blob = new Blob([content], { type: 'text/plain' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = result.file_name;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="text-green-400 hover:text-green-300 text-xs flex items-center gap-1 font-medium"
                  >
                    <Download className="w-3 h-3" /> Download File
                  </button>
                </div>
              </div>
              <pre className="bg-gray-950 text-green-400 p-4 rounded-b-lg text-xs overflow-x-auto whitespace-pre-wrap font-mono leading-relaxed max-h-80 overflow-y-auto">
                {result.file_content || result.file_content_preview}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Batch History */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-2">
          <Clock className="w-5 h-5 text-green-600" />
          <h2 className="text-lg font-semibold text-gray-900">Batch History</h2>
          <span className="text-sm text-gray-400 ml-1">({batches.length})</span>
        </div>
        {batches.length === 0 ? (
          <div className="p-10 text-center text-gray-400">
            <FileText className="w-12 h-12 mx-auto mb-3 opacity-40" />
            <p className="text-sm font-medium">No batches yet</p>
            <p className="text-xs mt-1">Generate a STATUS or SERVICE file to get started.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-3 text-left">Batch #</th>
                  <th className="px-4 py-3 text-left">Type</th>
                  <th className="px-4 py-3 text-left">File Name</th>
                  <th className="px-4 py-3 text-left">Records</th>
                  <th className="px-4 py-3 text-left">Transactions</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Date</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b, i) => (
                  <tr key={b.id} className={`border-t border-gray-50 hover:bg-gray-50 transition-colors ${i % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'}`}>
                    <td className="px-4 py-3 font-mono text-xs">{b.batch_number}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                        b.file_type === 'STATUS' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'
                      }`}>
                        {b.file_type}
                      </span>
                      {b.is_certification && (
                        <span className="ml-1.5 text-xs text-yellow-700 bg-yellow-100 px-1.5 py-0.5 rounded font-medium">CERT</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-600 max-w-[200px] truncate">{b.file_name}</td>
                    <td className="px-4 py-3 text-gray-700">{b.total_records}</td>
                    <td className="px-4 py-3 text-gray-700">{b.total_transactions}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">
                      {b.created_at ? new Date(b.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function ActionButton({
  label,
  desc,
  icon: Icon,
  color,
  onClick,
  disabled,
  loading: isLoading,
}: {
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  color: 'yellow' | 'green' | 'blue' | 'orange';
  onClick: () => void;
  disabled: boolean;
  loading: boolean;
}) {
  const styles: Record<string, string> = {
    yellow: 'bg-yellow-600 hover:bg-yellow-700 focus:ring-yellow-500',
    green: 'bg-green-700 hover:bg-green-800 focus:ring-green-500',
    blue: 'bg-blue-600 hover:bg-blue-700 focus:ring-blue-500',
    orange: 'bg-orange-600 hover:bg-orange-700 focus:ring-orange-500',
  };
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${styles[color]} text-white rounded-lg p-4 text-left transition-all disabled:opacity-50 focus:ring-2 focus:ring-offset-2 shadow-sm hover:shadow`}
    >
      <div className="flex items-center gap-2 mb-1">
        {isLoading ? (
          <RefreshCw className="w-5 h-5 animate-spin" />
        ) : (
          <Icon className="w-5 h-5" />
        )}
        <span className="font-semibold text-sm">{isLoading ? 'Generating...' : label}</span>
      </div>
      <span className="text-xs opacity-80">{desc}</span>
    </button>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    generated: 'bg-blue-100 text-blue-800 border-blue-200',
    submitted: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    accepted: 'bg-green-100 text-green-800 border-green-200',
    rejected: 'bg-red-100 text-red-800 border-red-200',
  };
  const icons: Record<string, React.ComponentType<{ className?: string }>> = {
    pending: Clock,
    generated: FileText,
    submitted: PlayCircle,
    accepted: CheckCircle,
    rejected: AlertTriangle,
  };
  const Icon = icons[status] || Clock;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-800 border-gray-200'}`}>
      <Icon className="w-3 h-3" />
      {status}
    </span>
  );
}
