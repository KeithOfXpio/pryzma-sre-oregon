'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Upload,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  Send,
  Zap,
  ChevronDown,
  ChevronRight,
  Loader2,
  Building2,
  ArrowRight,
  Shield,
  Wrench,
} from 'lucide-react';

interface TransactionError {
  segment: string;
  field: number;
  fieldName: string;
  code: string;
  message: string;
}

interface TransactionResult {
  transactionId: string;
  clientId: string;
  lastName: string;
  status: 'accepted' | 'rejected';
  errorCount: number;
  errors: TransactionError[];
}

interface ValidationSummary {
  batchNumber: string;
  facilityId: string;
  totalTransactions: number;
  accepted: number;
  rejected: number;
  fileErrors: number;
  processStatus: string;
}

interface ValidationResponse {
  resultsXml: string;
  summary: ValidationSummary;
  transactions: TransactionResult[];
  fileErrors: TransactionError[];
}

// ============================================
// Flow Step Visualization
// ============================================

function FlowStep({ label, icon, active, done }: { label: string; icon: React.ReactNode; active?: boolean; done?: boolean }) {
  return (
    <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all ${
      done ? 'bg-green-100 text-green-800 border border-green-300' :
      active ? 'bg-emerald-600 text-white shadow-md' :
      'bg-gray-100 text-gray-400 border border-gray-200'
    }`}>
      {icon}
      {label}
    </div>
  );
}

// ============================================
// Main Page Component
// ============================================

export default function ROADSSimulatorPage() {
  const router = useRouter();
  const [fileContent, setFileContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [quickTestLoading, setQuickTestLoading] = useState(false);
  const [sendingResults, setSendingResults] = useState(false);
  const [result, setResult] = useState<ValidationResponse | null>(null);
  const [resultsSent, setResultsSent] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [expandedTx, setExpandedTx] = useState<Set<string>>(new Set());
  const [showXml, setShowXml] = useState(false);
  const [fixNavLoading, setFixNavLoading] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Resolve a ROADS-sim transaction (which only carries the EHR client_id) to
  // a client_profile DB id, then navigate to /advancedmd-sim?fix=...&errors=...
  async function handleFixInAdvancedMD(tx: TransactionResult) {
    if (fixNavLoading) return;
    setFixNavLoading(tx.transactionId);
    try {
      const facilityId = result?.summary?.facilityId || '';
      const res = await fetch('/api/v1/extract');
      if (!res.ok) throw new Error(`Lookup failed: HTTP ${res.status}`);
      const data = await res.json();
      const clients: Array<Record<string, unknown>> = data.clients || [];
      const match = clients.find(c =>
        String(c.client_id) === tx.clientId &&
        (!facilityId || String(c.facility_id) === facilityId)
      );
      if (!match || match.id == null) {
        alert(`Could not find ${tx.clientId} in client_profiles. Has the patient been submitted to Pryzma yet?`);
        return;
      }
      const errorFields = Array.from(new Set(tx.errors.map(e => e.fieldName).filter(Boolean)));
      const params = new URLSearchParams({
        fix: String(match.id),
        errors: errorFields.join(','),
      });
      router.push(`/advancedmd-sim?${params.toString()}`);
    } catch (err: any) {
      alert(`Fix navigation failed: ${err.message}`);
    } finally {
      setFixNavLoading(null);
    }
  }

  // Current flow step
  const flowStep = resultsSent ? 4 : result ? 3 : (loading || quickTestLoading) ? 2 : fileContent ? 1 : 0;

  async function handleValidate() {
    if (!fileContent.trim()) return;
    setLoading(true);
    setResult(null);
    setResultsSent(false);
    try {
      const res = await fetch('/api/roads-sim/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: fileContent,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Validation failed');
      setResult(data);
      // Auto-expand rejected transactions
      const rejected = new Set<string>();
      data.transactions.forEach((t: TransactionResult) => {
        if (t.status === 'rejected') rejected.add(t.transactionId);
      });
      setExpandedTx(rejected);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickTest() {
    setQuickTestLoading(true);
    setResult(null);
    setResultsSent(false);
    setSendError(null);
    try {
      // Generate a fresh STATUS file from the pipeline
      const genRes = await fetch('/api/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facility_id: '500703921', mode: 'full' }),
      });
      const genData = await genRes.json();
      let statusContent = '';

      if (genData.file_content) {
        statusContent = genData.file_content;
      } else if (genData.content) {
        statusContent = genData.content;
      } else if (!genRes.ok) {
        throw new Error(genData.error || 'Pipeline generation failed');
      } else {
        throw new Error('No pending records to generate. Submit a patient from the AMD or NextGen simulator first.');
      }

      setFileContent(statusContent);

      // Validate it
      const valRes = await fetch('/api/roads-sim/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: statusContent,
      });
      const valData = await valRes.json();
      if (!valRes.ok) throw new Error(valData.error || 'Validation failed');
      setResult(valData);
      const rejected = new Set<string>();
      valData.transactions.forEach((t: TransactionResult) => {
        if (t.status === 'rejected') rejected.add(t.transactionId);
      });
      setExpandedTx(rejected);

      // Auto-send results back to Pryzma to update statuses
      if (valData.resultsXml) {
        try {
          const sendRes = await fetch('/api/results/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'text/xml' },
            body: valData.resultsXml,
          });
          if (sendRes.ok) {
            setResultsSent(true);
          } else {
            const body = await sendRes.json().catch(() => ({}));
            setSendError(body.detail || body.error || `Auto-send failed: HTTP ${sendRes.status}`);
          }
        } catch (e: any) {
          setSendError(`Auto-send failed: ${e?.message || 'network error'}`);
        }
      }
    } catch (err: any) {
      alert(`Quick Test Error: ${err.message}`);
    } finally {
      setQuickTestLoading(false);
    }
  }

  async function handleSendResults() {
    if (!result?.resultsXml) return;
    setSendingResults(true);
    setSendError(null);
    try {
      const res = await fetch('/api/results/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'text/xml' },
        body: result.resultsXml,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || data.error || 'Failed to send results');
      setResultsSent(true);
    } catch (err: any) {
      setSendError(err.message);
      alert(`Send Error: ${err.message}`);
    } finally {
      setSendingResults(false);
    }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setFileContent(ev.target?.result as string || '');
      setResult(null);
      setResultsSent(false);
    };
    reader.readAsText(file);
  }

  function toggleTx(txId: string) {
    setExpandedTx(prev => {
      const next = new Set(prev);
      if (next.has(txId)) next.delete(txId); else next.add(txId);
      return next;
    });
  }

  return (
    <div className="min-h-screen bg-stone-100">
      {/* ======= OHA Government-Style Header ======= */}
      <header className="bg-gradient-to-r from-[#1a3a2a] to-[#2d5a3d] text-white shadow-lg">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Shield className="w-8 h-8 text-green-300" />
                <div>
                  <div className="font-bold text-base tracking-wide">OHA ROADS Receiver</div>
                  <div className="text-[10px] text-green-300 tracking-wider uppercase">Oregon Health Authority - Simulator</div>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-xs bg-green-900/50 border border-green-600 px-3 py-1 rounded">
                EDI v2 Validation Engine
              </div>
              <div className="text-xs text-green-400 hidden sm:block">
                ROADS Data Submission System
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ======= Sub-header: Pipeline Flow ======= */}
      <div className="bg-white border-b shadow-sm">
        <div className="max-w-[1400px] mx-auto px-4 py-2.5">
          <div className="flex items-center gap-2 overflow-x-auto">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mr-1">Pipeline:</span>
            <FlowStep label="Pryzma SRE" icon={<Building2 className="w-3 h-3" />} done={flowStep >= 1} />
            <ArrowRight className="w-3 h-3 text-gray-300 flex-shrink-0" />
            <FlowStep label="Upload File" icon={<Upload className="w-3 h-3" />} done={flowStep >= 1} active={flowStep === 1} />
            <ArrowRight className="w-3 h-3 text-gray-300 flex-shrink-0" />
            <FlowStep label="ROADS Validation" icon={<Shield className="w-3 h-3" />} done={flowStep >= 3} active={flowStep === 2} />
            <ArrowRight className="w-3 h-3 text-gray-300 flex-shrink-0" />
            <FlowStep label="Results XML" icon={<FileText className="w-3 h-3" />} done={flowStep >= 3} active={flowStep === 3} />
            <ArrowRight className="w-3 h-3 text-gray-300 flex-shrink-0" />
            <FlowStep label="Return to Pryzma" icon={<Send className="w-3 h-3" />} done={flowStep >= 4} active={flowStep === 4} />
          </div>
        </div>
      </div>

      {/* ======= Main Content ======= */}
      <div className="max-w-[1400px] mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-6">

          {/* ======= LEFT: File Input & Results ======= */}
          <div className="space-y-4">
            {/* File Input Card */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200">
              <div className="border-b bg-[#2d5a3d] text-white px-4 py-3 rounded-t-lg flex items-center justify-between">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Upload className="w-4 h-4" />
                  STATUS File Submission
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleQuickTest}
                    disabled={quickTestLoading}
                    className="px-3 py-1 text-xs font-medium bg-yellow-500 hover:bg-yellow-400 text-yellow-900 rounded transition-colors disabled:opacity-50 flex items-center gap-1"
                  >
                    {quickTestLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                    Quick Test
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1 text-xs font-medium bg-green-600 hover:bg-green-500 rounded transition-colors"
                  >
                    Upload File
                  </button>
                  <input ref={fileInputRef} type="file" accept=".txt,.dat,.status" className="hidden" onChange={handleFileUpload} />
                </div>
              </div>

              <div className="p-4">
                <textarea
                  value={fileContent}
                  onChange={(e) => { setFileContent(e.target.value); setResult(null); setResultsSent(false); }}
                  placeholder={"Paste your ROADS STATUS file here...\n\nExample:\nHDR*STATUS*1*20260407*000777777**Jane Doe*5035551234*2*~\nCPD*000777777**000001**...~\nBHD*...~\nTRL*1*1*2*~"}
                  className="w-full h-48 text-xs font-mono bg-gray-50 border border-gray-200 rounded p-3 focus:ring-2 focus:ring-green-500 focus:border-green-500 focus:outline-none resize-y"
                  spellCheck={false}
                />

                <div className="flex items-center justify-between mt-3">
                  <div className="text-xs text-gray-500">
                    {fileContent ? `${fileContent.split('~').filter(s => s.trim()).length} segments detected` : 'No file loaded'}
                  </div>
                  <button
                    onClick={handleValidate}
                    disabled={!fileContent.trim() || loading}
                    className="px-5 py-2 text-sm font-bold bg-[#2d5a3d] hover:bg-[#1a3a2a] text-white rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 shadow"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                    Validate &amp; Process
                  </button>
                </div>
              </div>
            </div>

            {/* ======= Validation Results ======= */}
            {result && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200">
                <div className={`px-4 py-3 rounded-t-lg border-b flex items-center justify-between ${
                  result.summary.rejected === 0
                    ? 'bg-green-50 border-green-200'
                    : result.summary.accepted === 0
                    ? 'bg-red-50 border-red-200'
                    : 'bg-amber-50 border-amber-200'
                }`}>
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    {result.summary.rejected === 0
                      ? <><CheckCircle2 className="w-4 h-4 text-green-600" /> All Transactions Accepted</>
                      : result.summary.accepted === 0
                      ? <><XCircle className="w-4 h-4 text-red-600" /> All Transactions Rejected</>
                      : <><AlertTriangle className="w-4 h-4 text-amber-600" /> Passed with Errors</>
                    }
                  </h2>
                  <span className="text-xs font-mono text-gray-500">
                    Batch #{result.summary.batchNumber}
                  </span>
                </div>

                {/* Summary Stats */}
                <div className="grid grid-cols-4 gap-3 p-4 border-b">
                  <div className="text-center p-2 bg-gray-50 rounded">
                    <div className="text-lg font-bold text-gray-700">{result.summary.totalTransactions}</div>
                    <div className="text-[10px] text-gray-500 uppercase">Total</div>
                  </div>
                  <div className="text-center p-2 bg-green-50 rounded border border-green-100">
                    <div className="text-lg font-bold text-green-700">{result.summary.accepted}</div>
                    <div className="text-[10px] text-green-600 uppercase">Accepted</div>
                  </div>
                  <div className="text-center p-2 bg-red-50 rounded border border-red-100">
                    <div className="text-lg font-bold text-red-700">{result.summary.rejected}</div>
                    <div className="text-[10px] text-red-600 uppercase">Rejected</div>
                  </div>
                  <div className="text-center p-2 bg-gray-50 rounded">
                    <div className="text-lg font-bold text-gray-700">
                      {result.summary.totalTransactions > 0
                        ? Math.round((result.summary.accepted / result.summary.totalTransactions) * 100)
                        : 0}%
                    </div>
                    <div className="text-[10px] text-gray-500 uppercase">Pass Rate</div>
                  </div>
                </div>

                {/* File-level errors */}
                {result.fileErrors.length > 0 && (
                  <div className="px-4 py-3 bg-red-50 border-b">
                    <div className="text-xs font-bold text-red-700 mb-2">File-Level Errors</div>
                    {result.fileErrors.map((e, i) => (
                      <div key={i} className="text-xs text-red-600 flex items-start gap-2 py-0.5">
                        <XCircle className="w-3 h-3 mt-0.5 flex-shrink-0" />
                        <span><span className="font-mono font-bold">{e.segment}</span> Field {e.field}: {e.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Transaction list */}
                <div className="divide-y max-h-[400px] overflow-y-auto">
                  {result.transactions.map((tx) => (
                    <div key={tx.transactionId}>
                      <button
                        onClick={() => toggleTx(tx.transactionId)}
                        className={`w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-gray-50 transition-colors ${
                          tx.status === 'rejected' ? 'bg-red-50/50' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {tx.status === 'accepted'
                            ? <CheckCircle2 className="w-4 h-4 text-green-500" />
                            : <XCircle className="w-4 h-4 text-red-500" />
                          }
                          <span className="text-xs font-mono font-bold">{tx.transactionId}</span>
                          <span className="text-xs text-gray-500">{tx.lastName}</span>
                          <span className="text-xs text-gray-400">({tx.clientId})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {tx.status === 'rejected' && (
                            <span className="text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-medium">
                              {tx.errorCount} error{tx.errorCount !== 1 ? 's' : ''}
                            </span>
                          )}
                          {tx.status === 'accepted' && (
                            <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
                              ACK
                            </span>
                          )}
                          {expandedTx.has(tx.transactionId)
                            ? <ChevronDown className="w-3 h-3 text-gray-400" />
                            : <ChevronRight className="w-3 h-3 text-gray-400" />
                          }
                        </div>
                      </button>

                      {expandedTx.has(tx.transactionId) && tx.errors.length > 0 && (
                        <div className="px-4 pb-3 bg-red-50/50">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="text-left text-[10px] text-gray-500 uppercase">
                                <th className="py-1 pr-3 w-16">Segment</th>
                                <th className="py-1 pr-3 w-12">Field</th>
                                <th className="py-1 pr-3 w-24">Code</th>
                                <th className="py-1">Message</th>
                              </tr>
                            </thead>
                            <tbody>
                              {tx.errors.map((err, i) => (
                                <tr key={i} className="border-t border-red-100">
                                  <td className="py-1.5 pr-3 font-mono font-bold text-red-700">{err.segment}</td>
                                  <td className="py-1.5 pr-3 font-mono">{err.field || '-'}</td>
                                  <td className="py-1.5 pr-3">
                                    <span className="bg-red-100 text-red-800 px-1.5 py-0.5 rounded text-[10px] font-medium">
                                      {err.code}
                                    </span>
                                  </td>
                                  <td className="py-1.5 text-gray-700">{err.message}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <div className="mt-3 flex justify-end">
                            <button
                              onClick={() => handleFixInAdvancedMD(tx)}
                              disabled={fixNavLoading === tx.transactionId}
                              className="px-3 py-1.5 rounded text-xs font-semibold text-white hover:opacity-90 transition-opacity flex items-center gap-1.5 disabled:opacity-50"
                              style={{ backgroundColor: '#fc6719' }}
                            >
                              {fixNavLoading === tx.transactionId
                                ? <Loader2 className="w-3 h-3 animate-spin" />
                                : <Wrench className="w-3 h-3" />}
                              Fix in AdvancedMD
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ======= RIGHT: Actions & XML Panel ======= */}
          <div className="space-y-4">
            {/* Quick Actions */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200">
              <div className="border-b bg-gray-50 px-4 py-3 rounded-t-lg">
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">Actions</h3>
              </div>
              <div className="p-4 space-y-3">
                <button
                  onClick={handleQuickTest}
                  disabled={quickTestLoading}
                  className="w-full px-4 py-2.5 text-sm font-bold bg-amber-500 hover:bg-amber-400 text-amber-900 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
                >
                  {quickTestLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                  Quick Test (Fetch &amp; Validate)
                </button>

                {sendError && (
                  <div className="text-xs bg-red-50 border border-red-200 text-red-800 rounded px-3 py-2">
                    <div className="font-semibold mb-0.5">Auto-send to Pryzma failed</div>
                    <div className="text-[11px] font-mono break-all">{sendError}</div>
                  </div>
                )}

                {result && (
                  <>
                    <button
                      onClick={handleSendResults}
                      disabled={sendingResults || resultsSent}
                      className={`w-full px-4 py-2.5 text-sm font-bold rounded-lg transition-colors flex items-center justify-center gap-2 shadow-sm ${
                        resultsSent
                          ? 'bg-green-100 text-green-800 border border-green-300 cursor-default'
                          : 'bg-[#2d5a3d] hover:bg-[#1a3a2a] text-white disabled:opacity-50'
                      }`}
                    >
                      {sendingResults ? <Loader2 className="w-4 h-4 animate-spin" /> :
                       resultsSent ? <CheckCircle2 className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                      {resultsSent ? 'Results Sent to Pryzma' : 'Send Results to Pryzma'}
                    </button>

                    <button
                      onClick={() => setShowXml(!showXml)}
                      className="w-full px-4 py-2 text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {showXml ? 'Hide' : 'View'} Raw results.xml
                    </button>
                  </>
                )}

                <div className="border-t pt-3 mt-3">
                  <a
                    href="/pipeline"
                    className="block text-center px-4 py-2 text-xs font-medium text-green-700 hover:bg-green-50 rounded-lg border border-green-200 transition-colors"
                  >
                    Open Pipeline to Generate Files
                  </a>
                </div>

                <div className="border-t pt-3">
                  <a
                    href="/"
                    className="block text-center px-4 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 rounded-lg border border-gray-200 transition-colors"
                  >
                    Return to Pryzma Dashboard
                  </a>
                </div>
              </div>
            </div>

            {/* Validation Info */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200">
              <div className="border-b bg-gray-50 px-4 py-3 rounded-t-lg">
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">Validation Rules Active</h3>
              </div>
              <div className="p-4 space-y-2 text-xs text-gray-600">
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                  HDR: Batch, date, facility, contact
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                  CPD: Required fields, county codes, gender identity, tx status
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                  BHD: Admission date, diagnosis ICD-10 format
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                  ADD: Substance problems, SUD admission date
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                  Transaction: Segment completeness per treatment type
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                  Dates: CCYYMMDD format + calendar validity
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                  Code tables: 36 Oregon counties, employment, living
                </div>
              </div>
            </div>

            {/* Results XML viewer */}
            {showXml && result && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200">
                <div className="border-b bg-gray-50 px-4 py-3 rounded-t-lg flex items-center justify-between">
                  <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">results.xml</h3>
                  <button
                    onClick={() => { navigator.clipboard.writeText(result.resultsXml); }}
                    className="text-[10px] text-green-700 hover:text-green-900 font-medium"
                  >
                    Copy
                  </button>
                </div>
                <div className="p-3">
                  <pre className="text-[10px] font-mono bg-gray-900 text-green-400 p-3 rounded overflow-auto max-h-[400px] whitespace-pre-wrap">
                    {result.resultsXml}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ======= Footer ======= */}
      <footer className="mt-8 border-t bg-[#1a3a2a] text-green-300 py-4">
        <div className="max-w-[1400px] mx-auto px-4 flex items-center justify-between text-[10px]">
          <div>Oregon Health Authority - ROADS EDI v2 Simulator</div>
          <div className="text-green-500">This is a development simulator. Not connected to OHA production systems.</div>
        </div>
      </footer>
    </div>
  );
}
