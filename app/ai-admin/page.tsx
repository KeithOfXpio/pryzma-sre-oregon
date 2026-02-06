'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Shield,
  FileText,
  BarChart3,
  History,
  Settings,
  Lock,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Eye,
  Edit,
  Save,
  X,
  Bot,
  Zap,
  Clock,
  DollarSign,
  Database,
  Play,
  Trash2,
  Users,
} from 'lucide-react';

interface PromptMetadata {
  id: string;
  name: string;
  filename: string;
  description: string;
  owner: string;
  requiresApproval: boolean;
  version: string;
  lastModified: string;
  sizeBytes: number;
  contentHash: string;
}

interface SafetyConfig {
  advisoryOnlyMode: boolean;
  requireExplanation: boolean;
  maxTokensPerRequest: number;
  maxRequestsPerMinute: number;
  maxRequestsPerHour: number;
  filterPHI: boolean;
  filterPII: boolean;
  auditAllRequests: boolean;
  auditRetentionDays: number;
  allowedModels: string[];
  highRiskErrorCodes: string[];
}

interface UsageMetrics {
  period: string;
  totalRequests: number;
  cachedRequests: number;
  totalTokens: number;
  avgLatencyMs: number;
  errorRate: number;
  topRequestTypes: { type: string; count: number }[];
  costEstimate: number;
}

interface ComplianceStatus {
  status: 'compliant' | 'warning' | 'non_compliant';
  controls: Record<string, boolean>;
  lastChecked: string;
}

export default function AIAdminPage() {
  const [activeTab, setActiveTab] = useState<'safety' | 'prompts' | 'usage' | 'audit' | 'database'>('safety');
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [seedResult, setSeedResult] = useState<{ success: boolean; message: string; results?: Record<string, unknown> } | null>(null);
  const [resetResult, setResetResult] = useState<{ success: boolean; message: string; results?: Record<string, unknown> } | null>(null);

  // Safety data
  const [safetyConfig, setSafetyConfig] = useState<SafetyConfig | null>(null);
  const [compliance, setCompliance] = useState<ComplianceStatus | null>(null);
  const [lockedSettings, setLockedSettings] = useState<string[]>([]);

  // Prompts data
  const [prompts, setPrompts] = useState<PromptMetadata[]>([]);
  const [selectedPrompt, setSelectedPrompt] = useState<string | null>(null);
  const [promptContent, setPromptContent] = useState<string>('');
  const [editMode, setEditMode] = useState(false);

  // Usage data
  const [metrics, setMetrics] = useState<UsageMetrics | null>(null);
  const [metricsPeriod, setMetricsPeriod] = useState<'hour' | 'day' | 'week' | 'month'>('day');

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (activeTab === 'usage') {
      loadMetrics();
    }
  }, [metricsPeriod, activeTab]);

  async function loadData() {
    setLoading(true);
    try {
      await Promise.all([loadSafetyConfig(), loadPrompts(), loadMetrics()]);
    } finally {
      setLoading(false);
    }
  }

  async function loadSafetyConfig() {
    try {
      const response = await fetch('/api/ai/safety?action=config');
      if (response.ok) {
        const data = await response.json();
        setSafetyConfig(data.config);
        setCompliance(data.compliance);
        setLockedSettings(data.lockedSettings || []);
      }
    } catch (error) {
      console.error('Failed to load safety config:', error);
    }
  }

  async function loadPrompts() {
    try {
      const response = await fetch('/api/ai/prompts');
      if (response.ok) {
        const data = await response.json();
        setPrompts(data.prompts || []);
      }
    } catch (error) {
      console.error('Failed to load prompts:', error);
    }
  }

  async function loadMetrics() {
    try {
      const response = await fetch(`/api/ai/safety?action=metrics&period=${metricsPeriod}`);
      if (response.ok) {
        const data = await response.json();
        setMetrics(data.metrics);
      }
    } catch (error) {
      console.error('Failed to load metrics:', error);
    }
  }

  async function loadPromptContent(promptId: string) {
    try {
      const response = await fetch(`/api/ai/prompts?id=${promptId}`);
      if (response.ok) {
        const data = await response.json();
        setPromptContent(data.prompt.content);
        setSelectedPrompt(promptId);
      }
    } catch (error) {
      console.error('Failed to load prompt content:', error);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <Settings className="w-8 h-8 text-purple-600" />
            Delphi AI Administration
          </h1>
          <p className="mt-2 text-gray-600">
            Manage AI prompts, safety controls, and monitor usage
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/ai-monitor"
            className="flex items-center gap-2 px-4 py-2 bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200"
          >
            <Bot className="w-4 h-4" />
            AI Monitor
          </Link>
          <button
            onClick={loadData}
            className="p-2 bg-gray-100 rounded-lg hover:bg-gray-200"
            title="Refresh"
            aria-label="Refresh"
          >
            <RefreshCw className={`w-5 h-5 text-gray-600 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-100 p-1 rounded-lg w-fit">
        {[
          { id: 'safety', label: 'Safety & Compliance', icon: Shield },
          { id: 'prompts', label: 'Prompts', icon: FileText },
          { id: 'usage', label: 'Usage Metrics', icon: BarChart3 },
          { id: 'audit', label: 'Audit Log', icon: History },
          { id: 'database', label: 'Test Data', icon: Database },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`flex items-center gap-2 px-4 py-2 rounded-md transition-colors ${
              activeTab === tab.id
                ? 'bg-white text-purple-700 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Safety Tab */}
      {activeTab === 'safety' && (
        <div className="space-y-6">
          {/* Compliance Status Card */}
          <div className={`rounded-xl shadow-lg p-6 ${
            compliance?.status === 'compliant' ? 'bg-green-50 border-2 border-green-200' :
            compliance?.status === 'warning' ? 'bg-yellow-50 border-2 border-yellow-200' :
            'bg-red-50 border-2 border-red-200'
          }`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {compliance?.status === 'compliant' ? (
                  <CheckCircle className="w-8 h-8 text-green-600" />
                ) : (
                  <AlertTriangle className="w-8 h-8 text-yellow-600" />
                )}
                <div>
                  <h2 className="text-xl font-bold text-gray-900">
                    {compliance?.status === 'compliant' ? 'All Safety Controls Active' : 'Review Required'}
                  </h2>
                  <p className="text-sm text-gray-600">
                    Last checked: {compliance?.lastChecked ? new Date(compliance.lastChecked).toLocaleString() : 'N/A'}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <div className={`text-2xl font-bold ${
                  compliance?.status === 'compliant' ? 'text-green-600' : 'text-yellow-600'
                }`}>
                  {compliance?.status?.toUpperCase()}
                </div>
              </div>
            </div>
          </div>

          {/* Safety Configuration */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Shield className="w-5 h-5 text-purple-600" />
              Safety Configuration
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Core Controls (Locked) */}
              <div>
                <h3 className="font-medium text-gray-900 mb-3 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-gray-700" />
                  Core Controls (Locked)
                </h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="text-gray-700">Advisory-Only Mode</span>
                    <span className={`font-medium ${safetyConfig?.advisoryOnlyMode ? 'text-green-600' : 'text-red-600'}`}>
                      {safetyConfig?.advisoryOnlyMode ? 'ENABLED' : 'DISABLED'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="text-gray-700">Require Explanation</span>
                    <span className={`font-medium ${safetyConfig?.requireExplanation ? 'text-green-600' : 'text-red-600'}`}>
                      {safetyConfig?.requireExplanation ? 'ENABLED' : 'DISABLED'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="text-gray-700">Audit All Requests</span>
                    <span className={`font-medium ${safetyConfig?.auditAllRequests ? 'text-green-600' : 'text-red-600'}`}>
                      {safetyConfig?.auditAllRequests ? 'ENABLED' : 'DISABLED'}
                    </span>
                  </div>
                </div>
                <p className="mt-2 text-xs text-gray-700">
                  These settings are locked and cannot be changed for compliance.
                </p>
              </div>

              {/* Configurable Settings */}
              <div>
                <h3 className="font-medium text-gray-900 mb-3">Rate Limits & Filters</h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="text-gray-700">Max Tokens/Request</span>
                    <span className="font-medium text-gray-900">{safetyConfig?.maxTokensPerRequest?.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="text-gray-700">Rate Limit (per minute)</span>
                    <span className="font-medium text-gray-900">{safetyConfig?.maxRequestsPerMinute}</span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="text-gray-700">PHI/PII Filtering</span>
                    <span className={`font-medium ${safetyConfig?.filterPHI ? 'text-green-600' : 'text-gray-600'}`}>
                      {safetyConfig?.filterPHI && safetyConfig?.filterPII ? 'ACTIVE' : 'PARTIAL'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="text-gray-700">Audit Retention</span>
                    <span className="font-medium text-gray-900">{safetyConfig?.auditRetentionDays} days</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Allowed Models */}
            <div className="mt-6">
              <h3 className="font-medium text-gray-900 mb-3">Allowed Models</h3>
              <div className="flex flex-wrap gap-2">
                {safetyConfig?.allowedModels?.map((model) => (
                  <span key={model} className="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm">
                    {model}
                  </span>
                ))}
              </div>
            </div>

            {/* High-Risk Error Codes */}
            <div className="mt-6">
              <h3 className="font-medium text-gray-900 mb-3">High-Risk Error Categories</h3>
              <p className="text-sm text-gray-600 mb-2">Errors in these categories are flagged for extra review:</p>
              <div className="flex flex-wrap gap-2">
                {safetyConfig?.highRiskErrorCodes?.map((code) => (
                  <span key={code} className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-sm">
                    {code}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Legal Notes */}
          <div className="bg-blue-50 rounded-xl p-6 border border-blue-200">
            <h3 className="font-bold text-blue-900 mb-3">Important Legal Notes</h3>
            <ul className="space-y-2 text-sm text-blue-800">
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                Delphi AI is advisory-only and cannot modify patient data
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                All data corrections must be made in NextGen EHR
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                All AI requests are logged for audit purposes
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                PHI/PII patterns are detected and flagged in requests
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Prompts Tab */}
      {activeTab === 'prompts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Prompt List */}
          <div className="lg:col-span-1 bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <FileText className="w-5 h-5 text-purple-600" />
              AI Prompts
            </h2>
            <div className="space-y-2">
              {prompts.map((prompt) => (
                <button
                  key={prompt.id}
                  onClick={() => loadPromptContent(prompt.id)}
                  className={`w-full text-left p-3 rounded-lg transition-colors ${
                    selectedPrompt === prompt.id
                      ? 'bg-purple-100 border-2 border-purple-300'
                      : 'bg-gray-50 hover:bg-gray-100 border-2 border-transparent'
                  }`}
                >
                  <div className="font-medium text-gray-900">{prompt.name}</div>
                  <div className="text-xs text-gray-700 mt-1">
                    v{prompt.version} • {prompt.owner}
                  </div>
                  {prompt.requiresApproval && (
                    <div className="flex items-center gap-1 text-xs text-yellow-600 mt-1">
                      <Lock className="w-3 h-3" />
                      Requires approval
                    </div>
                  )}
                </button>
              ))}
              {prompts.length === 0 && (
                <p className="text-gray-700 text-center py-4">No prompts found</p>
              )}
            </div>
          </div>

          {/* Prompt Content */}
          <div className="lg:col-span-2 bg-white rounded-xl shadow-lg p-6">
            {selectedPrompt ? (
              <>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold text-gray-900">
                    {prompts.find((p) => p.id === selectedPrompt)?.name}
                  </h2>
                  <div className="flex items-center gap-2">
                    {!editMode ? (
                      <button
                        onClick={() => setEditMode(true)}
                        className="flex items-center gap-2 px-3 py-1.5 bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200"
                      >
                        <Edit className="w-4 h-4" />
                        Edit
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => setEditMode(false)}
                          className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
                        >
                          <X className="w-4 h-4" />
                          Cancel
                        </button>
                        <button
                          onClick={() => {
                            // Would save here
                            setEditMode(false);
                          }}
                          className="flex items-center gap-2 px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700"
                        >
                          <Save className="w-4 h-4" />
                          Save
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {editMode ? (
                  <textarea
                    value={promptContent}
                    onChange={(e) => setPromptContent(e.target.value)}
                    className="w-full h-[500px] p-4 font-mono text-sm bg-gray-50 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                  />
                ) : (
                  <pre className="w-full h-[500px] p-4 font-mono text-sm bg-gray-50 border border-gray-200 rounded-lg overflow-auto whitespace-pre-wrap">
                    {promptContent}
                  </pre>
                )}
              </>
            ) : (
              <div className="flex items-center justify-center h-[500px] text-gray-700">
                <div className="text-center">
                  <Eye className="w-12 h-12 mx-auto mb-2 text-gray-600" />
                  <p>Select a prompt to view its content</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Usage Tab */}
      {activeTab === 'usage' && (
        <div className="space-y-6">
          {/* Period Selector */}
          <div className="flex gap-2">
            {(['hour', 'day', 'week', 'month'] as const).map((period) => (
              <button
                key={period}
                onClick={() => setMetricsPeriod(period)}
                className={`px-4 py-2 rounded-lg capitalize ${
                  metricsPeriod === period
                    ? 'bg-purple-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {period}
              </button>
            ))}
          </div>

          {/* Metrics Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex items-center gap-3 mb-2">
                <Zap className="w-6 h-6 text-blue-600" />
                <span className="text-gray-600">Total Requests</span>
              </div>
              <div className="text-3xl font-bold text-gray-900">{metrics?.totalRequests || 0}</div>
              <div className="text-sm text-gray-700 mt-1">
                {metrics?.cachedRequests || 0} cached ({metrics?.totalRequests ? Math.round((metrics.cachedRequests / metrics.totalRequests) * 100) : 0}%)
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex items-center gap-3 mb-2">
                <BarChart3 className="w-6 h-6 text-purple-600" />
                <span className="text-gray-600">Total Tokens</span>
              </div>
              <div className="text-3xl font-bold text-gray-900">{metrics?.totalTokens?.toLocaleString() || 0}</div>
              <div className="text-sm text-gray-700 mt-1">
                ~{metrics?.totalRequests ? Math.round(metrics.totalTokens / metrics.totalRequests) : 0} per request
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex items-center gap-3 mb-2">
                <Clock className="w-6 h-6 text-green-600" />
                <span className="text-gray-600">Avg Latency</span>
              </div>
              <div className="text-3xl font-bold text-gray-900">{metrics?.avgLatencyMs || 0}ms</div>
              <div className="text-sm text-gray-700 mt-1">
                Response time
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex items-center gap-3 mb-2">
                <DollarSign className="w-6 h-6 text-yellow-600" />
                <span className="text-gray-600">Est. Cost</span>
              </div>
              <div className="text-3xl font-bold text-gray-900">${metrics?.costEstimate?.toFixed(2) || '0.00'}</div>
              <div className="text-sm text-gray-700 mt-1">
                This {metricsPeriod}
              </div>
            </div>
          </div>

          {/* Request Types */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Request Types</h2>
            {metrics?.topRequestTypes && metrics.topRequestTypes.length > 0 ? (
              <div className="space-y-3">
                {metrics.topRequestTypes.map((type) => (
                  <div key={type.type} className="flex items-center gap-4">
                    <div className="w-32 text-sm text-gray-600 capitalize">
                      {type.type.replace(/_/g, ' ')}
                    </div>
                    <div className="flex-1">
                      <div className="w-full bg-gray-200 rounded-full h-4">
                        <div
                          className="bg-purple-500 h-4 rounded-full"
                          style={{
                            width: `${(type.count / (metrics?.totalRequests || 1)) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                    <div className="w-16 text-right text-sm font-medium text-gray-900">
                      {type.count}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-700 text-center py-8">No request data for this period</p>
            )}
          </div>
        </div>
      )}

      {/* Audit Tab */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-xl shadow-lg p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <History className="w-5 h-5 text-purple-600" />
            Recent AI Requests
          </h2>
          <p className="text-gray-700 text-center py-12">
            Audit log will populate as AI requests are made.
            <br />
            <span className="text-sm">All requests are logged with input/output previews, tokens used, and latency.</span>
          </p>
        </div>
      )}

      {/* Database/Test Data Tab */}
      {activeTab === 'database' && (
        <div className="space-y-6">
          {/* Test Data Management */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Database className="w-5 h-5 text-purple-600" />
              Test Data Management
            </h2>
            <p className="text-gray-600 mb-6">
              Seed the database with sample patients for state testing, or reset all test data.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Seed Section */}
              <div className="bg-green-50 rounded-lg p-6 border border-green-200">
                <div className="flex items-center gap-3 mb-4">
                  <Users className="w-8 h-8 text-green-600" />
                  <div>
                    <h3 className="font-bold text-green-900">Seed Test Patients</h3>
                    <p className="text-sm text-green-700">Add 5 sample patients with valid DBHDS data</p>
                  </div>
                </div>
                <ul className="text-sm text-green-800 mb-4 space-y-1">
                  <li>• Complete demographics (PID segment)</li>
                  <li>• Visit records (PV1 segment)</li>
                  <li>• Behavioral health data (ZAA segment)</li>
                  <li>• ICD-10 diagnoses (DG1 segment)</li>
                  <li>• Insurance info (IN1 segment)</li>
                </ul>
                <button
                  onClick={async () => {
                    setSeeding(true);
                    setSeedResult(null);
                    try {
                      const response = await fetch('/api/admin/seed', { method: 'POST' });
                      const data = await response.json();
                      setSeedResult(data);
                    } catch (error) {
                      setSeedResult({ success: false, message: String(error) });
                    } finally {
                      setSeeding(false);
                    }
                  }}
                  disabled={seeding}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {seeding ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      Seeding...
                    </>
                  ) : (
                    <>
                      <Play className="w-5 h-5" />
                      Seed Test Data
                    </>
                  )}
                </button>
                {seedResult && (
                  <div className={`mt-4 p-3 rounded-lg ${seedResult.success ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                    <div className="font-medium">{seedResult.success ? 'Success!' : 'Error'}</div>
                    <div className="text-sm">{seedResult.message}</div>
                    {seedResult.results && (
                      <div className="text-xs mt-2">
                        {Object.entries(seedResult.results).map(([key, value]) => (
                          <div key={key}>{key}: {JSON.stringify(value)}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Reset Section */}
              <div className="bg-red-50 rounded-lg p-6 border border-red-200">
                <div className="flex items-center gap-3 mb-4">
                  <Trash2 className="w-8 h-8 text-red-600" />
                  <div>
                    <h3 className="font-bold text-red-900">Reset All Data</h3>
                    <p className="text-sm text-red-700">Clear all patients, batches, and HL7 files</p>
                  </div>
                </div>
                <ul className="text-sm text-red-800 mb-4 space-y-1">
                  <li>• Deletes all patient records</li>
                  <li>• Clears batch history</li>
                  <li>• Removes generated HL7 files</li>
                  <li>• Resets database sequences</li>
                  <li>• Cannot be undone!</li>
                </ul>
                <button
                  onClick={async () => {
                    if (!confirm('Are you sure you want to reset ALL test data? This cannot be undone.')) {
                      return;
                    }
                    setResetting(true);
                    setResetResult(null);
                    try {
                      const response = await fetch('/api/admin/reset', { method: 'POST' });
                      const data = await response.json();
                      setResetResult(data);
                    } catch (error) {
                      setResetResult({ success: false, message: String(error) });
                    } finally {
                      setResetting(false);
                    }
                  }}
                  disabled={resetting}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {resetting ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin" />
                      Resetting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-5 h-5" />
                      Reset All Data
                    </>
                  )}
                </button>
                {resetResult && (
                  <div className={`mt-4 p-3 rounded-lg ${resetResult.success ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                    <div className="font-medium">{resetResult.success ? 'Reset Complete' : 'Error'}</div>
                    <div className="text-sm">{resetResult.message}</div>
                    {resetResult.results && (
                      <div className="text-xs mt-2">
                        {Object.entries(resetResult.results).map(([key, value]) => (
                          <div key={key}>{key}: {JSON.stringify(value)}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Test Workflow Guide */}
          <div className="bg-blue-50 rounded-xl p-6 border border-blue-200">
            <h3 className="font-bold text-blue-900 mb-4 flex items-center gap-2">
              <CheckCircle className="w-5 h-5" />
              State Testing Workflow
            </h3>
            <ol className="space-y-3 text-blue-800">
              <li className="flex items-start gap-3">
                <span className="bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold flex-shrink-0">1</span>
                <div>
                  <strong>Seed Test Data</strong> - Click above to add 5 sample patients with valid DBHDS codes
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold flex-shrink-0">2</span>
                <div>
                  <strong>Run Pipeline</strong> - Go to <Link href="/pipeline" className="underline">Pipeline</Link> and process records to generate HL7 messages
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold flex-shrink-0">3</span>
                <div>
                  <strong>Download HL7 Files</strong> - Get generated files from the <code className="bg-blue-200 px-1 rounded">output/</code> directory
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold flex-shrink-0">4</span>
                <div>
                  <strong>Submit to DBHDS</strong> - Upload to state test environment via Mirth Connect
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="bg-blue-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm font-bold flex-shrink-0">5</span>
                <div>
                  <strong>Reset & Repeat</strong> - Use Reset to clear data and test different scenarios
                </div>
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
