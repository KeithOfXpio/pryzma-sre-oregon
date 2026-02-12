'use client';

import { useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  Shield,
  Database,
  FileText,
  Code,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowRight,
  PlayCircle,
  Loader2,
  Sparkles,
  Clock,
  TrendingUp,
  Users,
  Zap,
  ChevronDown,
  Download,
} from 'lucide-react';
import {
  demoErrors,
  demoPatient,
  sampleHL7Message,
  demoStats,
  pipelineSteps,
} from '@/lib/demo-data';
import { useRole } from '@/lib/role-context';

type PipelinePhase = 'idle' | 'extract' | 'validate' | 'transform' | 'load' | 'complete';

export default function DemoPage() {
  const [pipelinePhase, setPipelinePhase] = useState<PipelinePhase>('idle');
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [activityLog, setActivityLog] = useState<string[]>([]);
  const [errorsRevealed, setErrorsRevealed] = useState(false);
  const [fixesApplied, setFixesApplied] = useState<Set<number>>(new Set());
  const pipelineSectionRef = useRef<HTMLDivElement>(null);

  const { currentCustomer, currentAgency } = useRole();
  const agencyName = currentCustomer?.agency_name || currentAgency.name || 'DBHDS';
  const customerName = currentCustomer?.name || 'CSB';
  const agencyCode = currentCustomer?.agency_reporting_code || currentAgency.code || '23A';
  const ehrSystem = currentCustomer?.ehr_system || 'NextGen';

  const scrollToPipeline = () => {
    pipelineSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const runDemoPipeline = async () => {
    setPipelinePhase('extract');
    setActivityLog([]);
    setErrorsRevealed(false);
    setCurrentStepIndex(0);

    // Extract phase
    for (const detail of pipelineSteps[0].details) {
      setActivityLog(prev => [...prev, detail]);
      await new Promise(r => setTimeout(r, 200));
    }
    setCurrentStepIndex(1);
    setPipelinePhase('validate');

    // Validate phase
    for (const detail of pipelineSteps[1].details) {
      setActivityLog(prev => [...prev, detail]);
      await new Promise(r => setTimeout(r, 300));
    }
    await new Promise(r => setTimeout(r, 500));
    setErrorsRevealed(true);
    setCurrentStepIndex(2);
    setPipelinePhase('transform');

    // Transform phase (quick)
    for (const detail of pipelineSteps[2].details) {
      setActivityLog(prev => [...prev, detail]);
      await new Promise(r => setTimeout(r, 150));
    }
    setCurrentStepIndex(3);
    setPipelinePhase('load');

    // Load phase
    for (const detail of pipelineSteps[3].details) {
      setActivityLog(prev => [...prev, detail]);
      await new Promise(r => setTimeout(r, 150));
    }

    await new Promise(r => setTimeout(r, 300));
    setPipelinePhase('complete');
  };

  const applyAllFixes = () => {
    setFixesApplied(new Set([0, 1, 2]));
  };

  // Generate and download demo fix file as CSV
  const downloadFixFile = useCallback(() => {
    // Build CSV content with fix file data
    const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const headers = [
      'Consumer ID',
      'Patient Name',
      'Field',
      'Segment',
      'Rule ID',
      'Current Value',
      'Severity',
      'Error Description',
      'AI Suggestion',
      'Valid Values',
    ];

    const rows = demoErrors.map(error => [
      demoPatient.consumer_id,
      `${demoPatient.last_name}, ${demoPatient.first_name}`,
      error.displayName,
      error.segment,
      error.ruleId,
      error.currentValue,
      error.severity,
      error.error,
      error.aiSuggestion,
      (error.validValues || []).join('; '),
    ]);

    // Escape CSV values properly
    const escapeCSV = (value: string) => {
      if (value.includes(',') || value.includes('"') || value.includes('\n')) {
        return `"${value.replace(/"/g, '""')}"`;
      }
      return value;
    };

    const csvContent = [
      headers.map(escapeCSV).join(','),
      ...rows.map(row => row.map(escapeCSV).join(',')),
    ].join('\n');

    // Create and trigger download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `DBHDS_FixFile_PF-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, []);

  const allFixesApplied = fixesApplied.size === 3;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900">
      {/* SECTION 1: Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-600/20 to-purple-600/20" />
        <div className="max-w-6xl mx-auto px-4 py-20 relative">
          <div className="text-center">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-500/20 rounded-full text-blue-300 text-sm font-medium mb-6">
              <Shield className="w-4 h-4" />
              {agencyName} State Reporting
            </div>
            <h1 className="text-5xl md:text-6xl font-bold text-white mb-6">
              State Reporting<br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-400">
                Without Rejections
              </span>
            </h1>
            <p className="text-xl text-slate-300 max-w-2xl mx-auto mb-8">
              Pryzma validates, transforms, and submits your data automatically.
              <span className="text-white font-semibold"> 73+ {agencyName} rules.</span> Zero manual checking.
            </p>

            {/* Animated Flow */}
            <div className="flex items-center justify-center gap-4 mb-10">
              <div className="flex items-center gap-3 px-5 py-3 bg-slate-700/50 rounded-xl border border-slate-600">
                <Database className="w-6 h-6 text-blue-400" />
                <span className="text-white font-medium">EHR Data</span>
              </div>
              <ArrowRight className="w-6 h-6 text-slate-500 animate-pulse" />
              <div className="flex items-center gap-3 px-5 py-3 bg-gradient-to-r from-blue-600 to-purple-600 rounded-xl shadow-lg shadow-blue-500/25">
                <Shield className="w-6 h-6 text-white" />
                <span className="text-white font-bold">Pryzma SRE</span>
              </div>
              <ArrowRight className="w-6 h-6 text-slate-500 animate-pulse" />
              <div className="flex items-center gap-3 px-5 py-3 bg-green-600/30 rounded-xl border border-green-500/50">
                <CheckCircle2 className="w-6 h-6 text-green-400" />
                <span className="text-white font-medium">{agencyName}</span>
              </div>
            </div>

            <button
              onClick={scrollToPipeline}
              className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-bold text-lg rounded-xl hover:from-blue-500 hover:to-purple-500 transition-all shadow-lg shadow-blue-500/25"
            >
              <PlayCircle className="w-6 h-6" />
              Watch It Work
              <ChevronDown className="w-5 h-5 animate-bounce" />
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 2: The Problem */}
      <section className="py-16 bg-slate-800/50">
        <div className="max-w-6xl mx-auto px-4">
          <h2 className="text-3xl font-bold text-white text-center mb-4">
            The Manual Way Doesn&apos;t Scale
          </h2>
          <p className="text-slate-400 text-center mb-12 max-w-2xl mx-auto">
            Organizations struggle with {agencyName} reporting. Every rejection means rework, delays, and compliance risk.
          </p>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6">
              <div className="w-12 h-12 bg-red-500/20 rounded-lg flex items-center justify-center mb-4">
                <XCircle className="w-6 h-6 text-red-400" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">Manual Data Entry</h3>
              <p className="text-slate-400">Human errors creep into every batch. Typos, wrong codes, missing fields.</p>
            </div>

            <div className="bg-orange-500/10 border border-orange-500/30 rounded-xl p-6">
              <div className="w-12 h-12 bg-orange-500/20 rounded-lg flex items-center justify-center mb-4">
                <AlertTriangle className="w-6 h-6 text-orange-400" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">{agencyName} Rejections</h3>
              <p className="text-slate-400">Average rejection rate: 12-18%. Each rejection = rework + delays.</p>
            </div>

            <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-6">
              <div className="w-12 h-12 bg-yellow-500/20 rounded-lg flex items-center justify-center mb-4">
                <FileText className="w-6 h-6 text-yellow-400" />
              </div>
              <h3 className="text-xl font-bold text-white mb-2">73+ Validation Rules</h3>
              <p className="text-slate-400">Impossible to check manually. One missed rule = rejected submission.</p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: Live Demo Pipeline */}
      <section ref={pipelineSectionRef} className="py-20 bg-slate-900">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-white mb-4">
              See It In Action
            </h2>
            <p className="text-slate-400">
              Watch Pryzma catch errors BEFORE they reach {agencyName}
            </p>
          </div>

          {/* Sample Patient Card */}
          <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 mb-8">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-400" />
                Sample Patient: Jane Smith (DEMO-001)
              </h3>
              <span className="px-3 py-1 bg-blue-600 text-white text-sm font-bold rounded-full">
                A01 Admission
              </span>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Gender:</span>
                  <span className={`font-mono font-bold ${fixesApplied.has(0) ? 'text-green-400' : 'text-red-400'}`}>
                    {fixesApplied.has(0) ? 'F' : 'X'} {!fixesApplied.has(0) && <span className="text-red-400 text-xs">(Invalid)</span>}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">SSN:</span>
                  <span className={`font-mono font-bold ${fixesApplied.has(1) ? 'text-green-400' : 'text-yellow-400'}`}>
                    {fixesApplied.has(1) ? '(blank)' : '12345'} {!fixesApplied.has(1) && <span className="text-yellow-400 text-xs">(5 digits)</span>}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Employment:</span>
                  <span className={`font-mono font-bold ${fixesApplied.has(2) ? 'text-green-400' : 'text-red-400'}`}>
                    {fixesApplied.has(2) ? '04' : '99'} {!fixesApplied.has(2) && <span className="text-red-400 text-xs">(Invalid)</span>}
                  </span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">DOB:</span>
                  <span className="text-white font-mono">1985-03-15</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Race:</span>
                  <span className="text-white font-mono">05 (White)</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Admission:</span>
                  <span className="text-white font-mono">2025-01-15</span>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">County:</span>
                  <span className="text-white font-mono">Fairfax (51059)</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">SMI Status:</span>
                  <span className="text-white font-mono">1 (SMI)</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Drug Primary:</span>
                  <span className="text-white font-mono">01 (None)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Pipeline Steps */}
          <div className="flex items-center justify-between mb-8 overflow-x-auto pb-4">
            {pipelineSteps.map((step, idx) => {
              const isActive = pipelinePhase === step.id;
              const isComplete = currentStepIndex > idx || pipelinePhase === 'complete';
              const Icon = step.id === 'extract' ? Database :
                          step.id === 'validate' ? Shield :
                          step.id === 'transform' ? Code : FileText;

              return (
                <div key={step.id} className="flex items-center">
                  <div className={`flex flex-col items-center p-4 rounded-xl border-2 min-w-[140px] transition-all ${
                    isComplete ? 'bg-green-500/20 border-green-500 text-green-400' :
                    isActive ? 'bg-blue-500/20 border-blue-500 text-blue-400 animate-pulse' :
                    'bg-slate-800 border-slate-600 text-slate-400'
                  }`}>
                    <div className="mb-2">
                      {isComplete ? <CheckCircle2 className="w-8 h-8" /> :
                       isActive ? <Loader2 className="w-8 h-8 animate-spin" /> :
                       <Icon className="w-8 h-8" />}
                    </div>
                    <div className="font-bold text-sm">{step.name}</div>
                    <div className="text-xs opacity-75">{step.description}</div>
                  </div>
                  {idx < 3 && (
                    <ArrowRight className={`w-8 h-8 mx-2 ${
                      isComplete ? 'text-green-500' : 'text-slate-600'
                    }`} />
                  )}
                </div>
              );
            })}
          </div>

          {/* Run Button */}
          {pipelinePhase === 'idle' && (
            <div className="text-center mb-8">
              <button
                onClick={runDemoPipeline}
                className="inline-flex items-center gap-3 px-10 py-5 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-bold text-xl rounded-xl hover:from-blue-500 hover:to-purple-500 transition-all shadow-lg shadow-blue-500/25"
              >
                <PlayCircle className="w-7 h-7" />
                Run Demo Pipeline
              </button>
            </div>
          )}

          {/* Activity Log */}
          {activityLog.length > 0 && (
            <div className="bg-slate-950 rounded-xl border border-slate-700 p-4 mb-8 max-h-48 overflow-y-auto font-mono text-sm">
              {activityLog.map((log, idx) => (
                <div key={idx} className={`py-1 ${
                  log.includes('ERROR') || log.includes('FOUND') ? 'text-red-400 font-bold' :
                  log.includes('complete') || log.includes('Ready') ? 'text-green-400' :
                  'text-slate-400'
                }`}>
                  <span className="text-slate-600 mr-2">[{String(idx + 1).padStart(2, '0')}]</span>
                  {log}
                </div>
              ))}
            </div>
          )}

          {/* Errors Caught Banner */}
          {errorsRevealed && (
            <div className="bg-gradient-to-r from-red-500/20 to-orange-500/20 border-2 border-red-500/50 rounded-xl p-6 mb-8 animate-fade-in">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 bg-red-500/30 rounded-full flex items-center justify-center">
                  <Shield className="w-6 h-6 text-red-400" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white">3 Errors Caught Before Submission!</h3>
                  <p className="text-slate-400">These would have been rejected by {agencyName}</p>
                </div>
              </div>
              <div className="space-y-3">
                {demoErrors.map((error, idx) => (
                  <div key={idx} className={`flex items-center justify-between p-4 rounded-lg ${
                    fixesApplied.has(idx) ? 'bg-green-500/20 border border-green-500/30' : 'bg-slate-800'
                  }`}>
                    <div className="flex items-center gap-4">
                      {fixesApplied.has(idx) ? (
                        <CheckCircle2 className="w-6 h-6 text-green-400" />
                      ) : error.severity === 'FATAL' ? (
                        <XCircle className="w-6 h-6 text-red-400" />
                      ) : (
                        <AlertTriangle className="w-6 h-6 text-yellow-400" />
                      )}
                      <div>
                        <div className="text-white font-medium">
                          {error.displayName}: <span className="font-mono text-red-400">&quot;{error.currentValue}&quot;</span>
                          {fixesApplied.has(idx) && (
                            <span className="text-green-400"> → &quot;{error.fixedValue || '(blank)'}&quot;</span>
                          )}
                        </div>
                        <div className="text-sm text-slate-400">{error.error}</div>
                      </div>
                    </div>
                    <span className={`px-2 py-1 text-xs font-bold rounded ${
                      fixesApplied.has(idx) ? 'bg-green-500 text-white' :
                      error.severity === 'FATAL' ? 'bg-red-500 text-white' : 'bg-yellow-500 text-black'
                    }`}>
                      {fixesApplied.has(idx) ? 'FIXED' : error.severity}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 4: HL7 Comparison */}
      {pipelinePhase === 'complete' && (
        <section className="py-16 bg-slate-800/50">
          <div className="max-w-6xl mx-auto px-4">
            <h2 className="text-3xl font-bold text-white text-center mb-4">
              Before & After
            </h2>
            <p className="text-slate-400 text-center mb-8">
              Raw EHR data transformed into clean, validated HL7 v2.8
            </p>

            <div className="grid md:grid-cols-2 gap-6">
              {/* Before */}
              <div className="bg-red-500/10 border border-red-500/30 rounded-xl overflow-hidden">
                <div className="bg-red-500/20 px-4 py-3 flex items-center gap-2">
                  <XCircle className="w-5 h-5 text-red-400" />
                  <span className="font-bold text-white">Without Pryzma</span>
                </div>
                <div className="p-4 font-mono text-sm">
                  <div className="text-slate-400">// Raw data with errors</div>
                  <div className="mt-2 space-y-1">
                    <div>gender: <span className="text-red-400">&quot;X&quot;</span> <span className="text-red-400 text-xs">// REJECTED</span></div>
                    <div>ssn: <span className="text-yellow-400">&quot;12345&quot;</span> <span className="text-yellow-400 text-xs">// WARNING</span></div>
                    <div>employment: <span className="text-red-400">&quot;99&quot;</span> <span className="text-red-400 text-xs">// REJECTED</span></div>
                  </div>
                  <div className="mt-4 p-3 bg-red-500/20 rounded-lg text-red-400">
                    {agencyName} Response: REJECTED<br/>
                    Error: Invalid data in PID-8, ZAA-4
                  </div>
                </div>
              </div>

              {/* After */}
              <div className="bg-green-500/10 border border-green-500/30 rounded-xl overflow-hidden">
                <div className="bg-green-500/20 px-4 py-3 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-green-400" />
                  <span className="font-bold text-white">With Pryzma</span>
                </div>
                <div className="p-4 font-mono text-sm text-green-400 overflow-x-auto">
                  <div className="whitespace-pre-wrap break-all">
                    {sampleHL7Message.split('\n').map((line, idx) => (
                      <div key={idx} className="hover:bg-green-500/10 px-1 rounded">
                        <span className="text-yellow-400">{line.substring(0, 3)}</span>
                        <span className="text-green-300">{line.substring(3)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 p-3 bg-green-500/20 rounded-lg text-green-400">
                    {agencyName} Response: ACCEPTED<br/>
                    All 73 validation rules passed
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 5: Preflight Report & EHR Fix Workflow */}
      {errorsRevealed && (
        <section className="py-16 bg-slate-900">
          <div className="max-w-6xl mx-auto px-4">
            <div className="flex items-center justify-center gap-3 mb-4">
              <Sparkles className="w-8 h-8 text-purple-400" />
              <h2 className="text-3xl font-bold text-white">AI-Powered Fix Guidance</h2>
            </div>
            <p className="text-slate-400 text-center mb-8">
              Pryzma generates actionable reports for your EHR team
            </p>

            {/* Workflow Explanation */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6 mb-8">
              <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-400" />
                How Fixes Work
              </h3>
              <div className="grid md:grid-cols-4 gap-4">
                <div className="text-center p-4 bg-slate-700/50 rounded-lg">
                  <div className="w-10 h-10 bg-blue-500/20 rounded-full flex items-center justify-center mx-auto mb-2">
                    <span className="text-blue-400 font-bold">1</span>
                  </div>
                  <div className="text-sm text-white font-medium">Pryzma Detects</div>
                  <div className="text-xs text-slate-400">Preflight validation</div>
                </div>
                <div className="text-center p-4 bg-slate-700/50 rounded-lg">
                  <div className="w-10 h-10 bg-purple-500/20 rounded-full flex items-center justify-center mx-auto mb-2">
                    <span className="text-purple-400 font-bold">2</span>
                  </div>
                  <div className="text-sm text-white font-medium">Report Generated</div>
                  <div className="text-xs text-slate-400">With AI suggestions</div>
                </div>
                <div className="text-center p-4 bg-slate-700/50 rounded-lg">
                  <div className="w-10 h-10 bg-orange-500/20 rounded-full flex items-center justify-center mx-auto mb-2">
                    <span className="text-orange-400 font-bold">3</span>
                  </div>
                  <div className="text-sm text-white font-medium">Fix in {ehrSystem}</div>
                  <div className="text-xs text-slate-400">Staff corrects EHR</div>
                </div>
                <div className="text-center p-4 bg-slate-700/50 rounded-lg">
                  <div className="w-10 h-10 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-2">
                    <span className="text-green-400 font-bold">4</span>
                  </div>
                  <div className="text-sm text-white font-medium">Re-validate</div>
                  <div className="text-xs text-slate-400">Clean submission</div>
                </div>
              </div>
            </div>

            {/* Error Report Preview */}
            <div className="space-y-4 mb-8">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">Preflight Error Report</h3>
                <span className="text-sm text-slate-400">Patient: Jane Smith (DEMO-001)</span>
              </div>
              {demoErrors.map((error, idx) => (
                <div key={idx} className={`bg-slate-800 border rounded-xl p-6 transition-all ${
                  fixesApplied.has(idx) ? 'border-green-500/50' : 'border-purple-500/30'
                }`}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="px-2 py-0.5 bg-slate-700 text-slate-300 text-xs font-mono rounded">
                          {error.segment}-{error.field}
                        </span>
                        <span className={`px-2 py-0.5 text-xs font-bold rounded ${
                          error.severity === 'FATAL' ? 'bg-red-500 text-white' : 'bg-yellow-500 text-black'
                        }`}>
                          {error.severity}
                        </span>
                        {fixesApplied.has(idx) && (
                          <span className="px-2 py-0.5 text-xs font-bold rounded bg-green-500 text-white">
                            CORRECTED IN EHR
                          </span>
                        )}
                      </div>
                      <h4 className="text-lg font-bold text-white mb-1">{error.error}</h4>
                      <div className="flex items-center gap-2 text-purple-400 mb-2">
                        <Sparkles className="w-4 h-4" />
                        <span className="text-sm font-medium">AI Suggestion:</span>
                      </div>
                      <p className="text-sm text-slate-300 ml-6">{error.aiSuggestion}</p>
                      {fixesApplied.has(idx) && (
                        <div className="mt-3 p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
                          <span className="text-green-400 text-sm">
                            {ehrSystem} updated: <span className="font-mono">{error.displayName}</span> changed from
                            <span className="font-mono text-red-400"> &quot;{error.currentValue}&quot;</span> to
                            <span className="font-mono text-green-400"> &quot;{error.fixedValue || '(blank)'}&quot;</span>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* XLS Fix File Download */}
            {!allFixesApplied && (
              <div className="bg-gradient-to-r from-green-500/20 to-blue-500/20 border border-green-500/30 rounded-xl p-6 mb-6">
                <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 bg-green-600 rounded-xl flex items-center justify-center">
                      <FileText className="w-8 h-8 text-white" />
                    </div>
                    <div>
<<<<<<< HEAD
                      <h4 className="text-white font-bold text-lg">DBHDS_FixFile_PF-{new Date().toISOString().split('T')[0].replace(/-/g, '')}.csv</h4>
                      <p className="text-slate-400 text-sm">CSV file with all errors + valid values for each field</p>
=======
                      <h4 className="text-white font-bold text-lg">{agencyName}_FixFile_PF-20250203.xlsx</h4>
                      <p className="text-slate-400 text-sm">Excel file with all errors + valid values for each field</p>
>>>>>>> f8dd74f (Multi-agency platform: DB-driven validation, submission builders, customer switching)
                      <p className="text-green-400 text-xs mt-1">3 errors | 1 patient | Generated just now</p>
                    </div>
                  </div>
                  <button
                    onClick={downloadFixFile}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-xl hover:bg-green-500 transition-all"
                  >
                    <Download className="w-5 h-5" />
                    Download Fix File
                  </button>
                </div>
              </div>
            )}

            {/* Workflow Next Steps */}
            {!allFixesApplied && (
              <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
                <h4 className="text-white font-bold mb-4 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-orange-400" />
                  Next Steps for Staff
                </h4>
                <div className="grid md:grid-cols-3 gap-4 text-sm">
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-orange-500 rounded-full flex items-center justify-center text-white font-bold text-xs">1</div>
                    <div>
                      <div className="text-white font-medium">Download the XLS file</div>
                      <div className="text-slate-400">Open in Excel to see all errors</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-orange-500 rounded-full flex items-center justify-center text-white font-bold text-xs">2</div>
                    <div>
                      <div className="text-white font-medium">Fix in {ehrSystem}</div>
                      <div className="text-slate-400">Look up each patient, correct the field</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 bg-orange-500 rounded-full flex items-center justify-center text-white font-bold text-xs">3</div>
                    <div>
                      <div className="text-white font-medium">Next ETL picks it up</div>
                      <div className="text-slate-400">Automatically re-validates at next run</div>
                    </div>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-slate-700">
                  <button
                    onClick={applyAllFixes}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-purple-600 text-white font-medium rounded-lg hover:bg-purple-500 transition-all text-sm"
                  >
                    <Zap className="w-4 h-4" />
                    Simulate: Staff Fixed in {ehrSystem}
                  </button>
                  <span className="text-slate-500 text-xs ml-3">(Demo only - shows what happens after EHR corrections)</span>
                </div>
              </div>
            )}

            {allFixesApplied && (
              <div className="text-center p-6 bg-green-500/20 border border-green-500/30 rounded-xl">
                <CheckCircle2 className="w-12 h-12 text-green-400 mx-auto mb-3" />
                <h3 className="text-xl font-bold text-white mb-2">EHR Corrections Complete!</h3>
                <p className="text-slate-400 mb-4">{ehrSystem} data has been corrected. Re-running preflight validation...</p>
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg">
                  <CheckCircle2 className="w-5 h-5" />
                  All 73 {agencyName} rules now pass - Ready for submission
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* SECTION 6: Automation */}
      <section className="py-16 bg-slate-800/50">
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Clock className="w-8 h-8 text-blue-400" />
            <h2 className="text-3xl font-bold text-white">Runs Automatically 5x Daily</h2>
          </div>
          <p className="text-slate-400 text-center mb-12">
            Your staff focuses on patient care, not data entry
          </p>

          {/* Schedule */}
          <div className="flex justify-center gap-4 mb-12 flex-wrap">
            {demoStats.scheduledRuns.map((time, idx) => (
              <div key={idx} className="bg-slate-700 px-6 py-4 rounded-xl text-center">
                <div className="text-2xl font-bold text-white">{time}</div>
                <div className="text-sm text-slate-400">Daily</div>
              </div>
            ))}
          </div>

          {/* Stats */}
          <div className="grid md:grid-cols-4 gap-6">
            <div className="bg-slate-700/50 rounded-xl p-6 text-center">
              <div className="text-4xl font-bold text-white mb-2">{demoStats.last30Days.totalRecords.toLocaleString()}</div>
              <div className="text-slate-400">Records (30 days)</div>
            </div>
            <div className="bg-green-500/20 rounded-xl p-6 text-center">
              <div className="text-4xl font-bold text-green-400 mb-2">{demoStats.last30Days.firstPassRate}%</div>
              <div className="text-slate-400">First-Pass Rate</div>
            </div>
            <div className="bg-blue-500/20 rounded-xl p-6 text-center">
              <div className="text-4xl font-bold text-blue-400 mb-2">{demoStats.rulesActive}</div>
              <div className="text-slate-400">Active Rules</div>
            </div>
            <div className="bg-purple-500/20 rounded-xl p-6 text-center">
              <div className="text-4xl font-bold text-purple-400 mb-2">{demoStats.avgProcessingTime}</div>
              <div className="text-slate-400">Avg Processing</div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: CTA */}
      <section className="py-20 bg-gradient-to-r from-blue-600 to-purple-600">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-4xl font-bold text-white mb-4">
            Ready to Eliminate Rejections?
          </h2>
          <p className="text-xl text-blue-100 mb-8">
            See the full Pryzma State Reporting Engine in action
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/pipeline"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-white text-blue-600 font-bold rounded-xl hover:bg-blue-50 transition-all"
            >
              <TrendingUp className="w-5 h-5" />
              Explore Full System
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-blue-500/30 text-white font-bold rounded-xl hover:bg-blue-500/40 transition-all border border-white/30"
            >
              <Database className="w-5 h-5" />
              View Dashboard
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 bg-slate-900 border-t border-slate-800">
        <div className="max-w-6xl mx-auto px-4 text-center text-slate-500 text-sm">
          <p>Pryzma State Reporting Engine | {customerName} ({agencyCode}) | {agencyName}</p>
        </div>
      </footer>
    </div>
  );
}
