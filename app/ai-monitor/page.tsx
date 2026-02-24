'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Bot,
  AlertTriangle,
  CheckCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  MessageSquare,
  Send,
  Settings,
  Power,
  PowerOff,
  Lightbulb,
  FileText,
  ArrowRight,
  Clock,
  Zap,
  History,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface Alert {
  type: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  recommendation?: string;
  timestamp: string;
}

interface AIStatus {
  enabled: boolean;
  hasApiKey: boolean;
  model: string;
  cacheTtl: number;
}

interface ErrorSummary {
  errorCode: string;
  count: number;
  description: string;
  field?: string;
}

interface Metrics {
  todaySuccessRate: number;
  weekSuccessRate: number;
  trend: 'improving' | 'declining' | 'stable';
  trendChange: number;
  pendingFixes: number;
  avgFixTimeMinutes: number;
  batchesProcessed: number;
  totalRecords: number;
}

interface AuditLogEntry {
  id: number;
  success: boolean;
  request_type: string;
  action_taken: string;
  request_input: string;
  response_summary?: string;
  error_message?: string;
  created_at: string;
  response_time_ms?: number;
  tokens_input?: number;
}

export default function AIMonitorPage() {
  const [aiStatus, setAIStatus] = useState<AIStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [question, setQuestion] = useState('');
  const [chatMessages, setChatMessages] = useState<{ role: string; content: string }[]>([]);
  const [askingQuestion, setAskingQuestion] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [selectedError, setSelectedError] = useState<ErrorSummary | null>(null);
  const [fixInstructions, setFixInstructions] = useState<string | null>(null);
  const [loadingInstructions, setLoadingInstructions] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [showAuditLog, setShowAuditLog] = useState(false);
  const [mounted, setMounted] = useState(false);
  const REFRESH_INTERVAL = 60000; // 60 seconds

  // Real data from API
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [topErrors, setTopErrors] = useState<ErrorSummary[]>([]);
  const [aiInsight, setAiInsight] = useState<string>('');
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>([
    'What is the ZAA segment used for?',
    'How do I fix gender code errors?',
    'What are the valid discharge status codes?',
    'How does the validation engine work?',
  ]);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  // Fetch monitor data from API
  async function fetchMonitorData() {
    try {
      const res = await fetch('/api/ai/monitor');
      const data = await res.json();
      if (data.success) {
        setMetrics(data.metrics || null);
        setAlerts(data.alerts || []);
        setTopErrors(data.topErrors || []);
        setAiInsight(data.aiInsight || '');
        if (data.suggestedQuestions) {
          setSuggestedQuestions(data.suggestedQuestions);
        }
        setLastUpdated(data.lastUpdated || new Date().toISOString());
      }
    } catch (error) {
      console.error('Failed to fetch monitor data:', error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setMounted(true);
    fetchAIStatus();
    fetchAuditLog();
    fetchMonitorData();
  }, []);

  // Auto-refresh polling for live monitoring
  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(() => {
      fetchAIStatus();
      fetchAuditLog();
      fetchMonitorData();
      setLastRefresh(new Date());
    }, REFRESH_INTERVAL);

    return () => clearInterval(interval);
  }, [autoRefresh]);

  // Fetch audit log
  async function fetchAuditLog() {
    try {
      const response = await fetch('/api/ai/audit-log');
      if (response.ok) {
        const data = await response.json();
        setAuditLog(data.entries || []);
      }
    } catch (error) {
      console.error('Failed to fetch audit log:', error);
    }
  }

  // Function to get AI-generated fix instructions
  async function getFixInstructions(error: ErrorSummary) {
    setSelectedError(error);
    setLoadingInstructions(true);
    setFixInstructions(null);

    try {
      const response = await fetch('/api/ai/analyze-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          errorCode: error.errorCode,
          description: error.description,
          field: error.field,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setFixInstructions(data.instructions || data.analysis?.nextgenFixInstructions || generateFallbackInstructions(error));
      } else {
        // Use fallback instructions if API fails
        setFixInstructions(generateFallbackInstructions(error));
      }
    } catch (err) {
      console.error('Failed to get fix instructions:', err);
      setFixInstructions(generateFallbackInstructions(error));
    } finally {
      setLoadingInstructions(false);
    }
  }

  // Fallback instructions when AI is unavailable
  function generateFallbackInstructions(error: ErrorSummary): string {
    const instructions: Record<string, string> = {
      'GENDER-001': `**How to Fix Invalid Gender Code in NextGen:**

1. Open **Patient Demographics** screen
2. Search for the affected patient
3. Click **Edit** on the Demographics tab
4. Find the **Gender** field (under Personal Information)
5. Change the value to one of these valid DBHDS codes:
   • **01A** - Male
   • **02A** - Female
   • **97A** - Unknown
   • **98A** - Not Collected
6. Click **Save**

⏱️ Estimated fix time: 2 minutes per patient

💡 **Tip:** NextGen may display "Male" or "Female" but DBHDS requires coded values like "01A"`,

      'DATE-003': `**How to Fix Missing Discharge Date in NextGen:**

1. Open **Patient Visit** screen
2. Search for the affected patient
3. Click the **Visit/Episode** that needs discharge
4. Navigate to the **Discharge** tab
5. Enter the **Discharge Date** in YYYYMMDD format
6. Ensure **Discharge Status** is also set
7. Click **Save**

⏱️ Estimated fix time: 3 minutes per patient

⚠️ **Important:** Discharge date is REQUIRED for all A03 (Discharge) messages`,

      'DRUG-002': `**How to Fix Invalid Drug Type Code in NextGen:**

1. Open **Behavioral Health Assessment** screen
2. Search for the affected patient
3. Click the active **Episode** or **Visit**
4. Navigate to **Substance Use** section (ZAA segment)
5. Find **Primary Drug Type** field
6. Select from valid DBHDS codes:
   • **01A** - None
   • **02A** - Alcohol
   • **03A** - Marijuana/Hashish
   • **04A** - Crack
   • **05A** - Other Cocaine
   • **06A** - Heroin
   • **07A** - Non-Rx Methadone
   • **08A** - Other Opiates/Synthetics
7. Click **Save**

⏱️ Estimated fix time: 3 minutes per patient`,
    };

    return instructions[error.errorCode] || `**Fix Instructions for ${error.description}:**

1. Open NextGen EHR
2. Search for affected patients with this error
3. Navigate to the relevant data entry screen (Field: ${error.field || 'see error details'})
4. Correct the field value according to DBHDS specifications
5. Save the record

For detailed DBHDS field requirements, consult the DBHDS EDW Interface Design document v2.1.`;
  }

  async function fetchAIStatus() {
    try {
      const response = await fetch('/api/ai/config');
      if (response.ok) {
        const data = await response.json();
        setAIStatus(data.status);
      }
    } catch (error) {
      console.error('Failed to fetch AI status:', error);
    } finally {
      setLoading(false);
    }
  }

  async function toggleAI() {
    setSettingsLoading(true);
    try {
      const response = await fetch('/api/ai/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: aiStatus?.enabled ? 'disable' : 'enable' }),
      });
      if (response.ok) {
        await fetchAIStatus();
      }
    } catch (error) {
      console.error('Failed to toggle AI:', error);
    } finally {
      setSettingsLoading(false);
    }
  }

  async function setCustomApiKey() {
    if (!apiKey.trim()) return;
    setSettingsLoading(true);
    try {
      const response = await fetch('/api/ai/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_api_key', apiKey: apiKey.trim() }),
      });
      if (response.ok) {
        setApiKey('');
        await fetchAIStatus();
        setShowSettings(false);
      }
    } catch (error) {
      console.error('Failed to set API key:', error);
    } finally {
      setSettingsLoading(false);
    }
  }

  async function askQuestion() {
    if (!question.trim() || !aiStatus?.enabled) return;

    setAskingQuestion(true);
    setChatMessages(prev => [...prev, { role: 'user', content: question }]);

    try {
      const response = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });

      if (response.ok) {
        const data = await response.json();
        setChatMessages(prev => [...prev, { role: 'assistant', content: data.response }]);
      } else {
        setChatMessages(prev => [...prev, { role: 'assistant', content: 'Sorry, I encountered an error processing your question.' }]);
      }
    } catch (error) {
      console.error('Failed to ask question:', error);
      setChatMessages(prev => [...prev, { role: 'assistant', content: 'Sorry, there was a network error.' }]);
    } finally {
      setQuestion('');
      setAskingQuestion(false);
    }
  }

  // Show loading state
  if (loading || !metrics) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8 flex items-center justify-center min-h-screen">
        <div className="text-center">
          <RefreshCw className="w-12 h-12 text-purple-600 animate-spin mx-auto mb-4" />
          <p className="text-gray-600 font-medium">Loading AI Monitor...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <Bot className="w-8 h-8 text-blue-600" />
            AI State Reporting Monitor
          </h1>
          <p className="mt-2 text-gray-600">
            AI-powered oversight of HL7 submissions and validation errors
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="p-2 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            title="Settings"
            aria-label="Settings"
          >
            <Settings className="w-5 h-5 text-gray-600" />
          </button>
          <button
            onClick={toggleAI}
            disabled={settingsLoading}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
              aiStatus?.enabled
                ? 'bg-green-100 text-green-700 hover:bg-green-200'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {aiStatus?.enabled ? (
              <>
                <Power className="w-4 h-4" />
                AI Enabled
              </>
            ) : (
              <>
                <PowerOff className="w-4 h-4" />
                AI Disabled
              </>
            )}
          </button>
          <button
            onClick={() => { fetchAIStatus(); fetchMonitorData(); setLastRefresh(new Date()); }}
            className="p-2 bg-blue-100 rounded-lg hover:bg-blue-200 transition-colors"
            title="Refresh"
            aria-label="Refresh"
          >
            <RefreshCw className="w-5 h-5 text-blue-600" />
          </button>
        </div>
      </div>

      {/* Live Refresh Indicator */}
      <div className="flex items-center justify-between mb-4 text-sm">
        <div className="flex items-center gap-4 text-gray-700">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Last refreshed: {mounted ? lastRefresh.toLocaleTimeString() : '--:--:--'}
            {autoRefresh && <span className="text-green-600">(Auto-refresh every 60s)</span>}
          </div>
          {lastUpdated && (
            <div className="flex items-center gap-2 text-gray-600">
              <span>|</span>
              <span>Data updated: {mounted ? new Date(lastUpdated).toLocaleTimeString() : '--:--:--'}</span>
            </div>
          )}
        </div>
        <button
          onClick={() => setAutoRefresh(!autoRefresh)}
          className={`px-3 py-1 rounded-full text-xs font-medium ${
            autoRefresh
              ? 'bg-green-100 text-green-700 hover:bg-green-200'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          {autoRefresh ? 'Disable Auto-Refresh' : 'Enable Auto-Refresh'}
        </button>
      </div>

      {/* Settings Panel */}
      {showSettings && (
        <div className="bg-white rounded-xl shadow-lg p-6 mb-8 border-2 border-blue-200">
          <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <Settings className="w-5 h-5" />
            AI Settings
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-medium text-gray-900 mb-2">Current Status</h3>
              <div className="space-y-2 text-sm">
                <p><span className="text-gray-700">Enabled:</span> {aiStatus?.enabled ? 'Yes' : 'No'}</p>
                <p><span className="text-gray-700">API Key:</span> {aiStatus?.hasApiKey ? 'Configured' : 'Not Set'}</p>
                <p><span className="text-gray-700">Model:</span> {aiStatus?.model || 'N/A'}</p>
                <p><span className="text-gray-700">Cache TTL:</span> {aiStatus?.cacheTtl || 24} hours</p>
              </div>
            </div>
            <div>
              <h3 className="font-medium text-gray-900 mb-2">Set Custom API Key</h3>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-ant-..."
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                <button
                  onClick={setCustomApiKey}
                  disabled={settingsLoading || !apiKey.trim()}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Save
                </button>
              </div>
              <p className="mt-2 text-xs text-gray-700">
                Anthropic API keys start with &quot;sk-ant-&quot;. Get one at console.anthropic.com
              </p>
            </div>
          </div>
        </div>
      )}

      {/* AI Disabled Warning */}
      {!aiStatus?.enabled && !loading && (
        <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-6 mb-8">
          <div className="flex items-start gap-4">
            <AlertTriangle className="w-8 h-8 text-yellow-600 flex-shrink-0" />
            <div>
              <h2 className="text-lg font-bold text-yellow-800">AI Features Disabled</h2>
              <p className="text-yellow-700 mt-1">
                AI-powered analysis is currently disabled. Enable AI to get intelligent error analysis,
                fix instructions, and batch health monitoring.
              </p>
              {!aiStatus?.hasApiKey && (
                <p className="text-yellow-700 mt-2">
                  <strong>Missing API Key:</strong> Configure an Anthropic API key to enable AI features.
                </p>
              )}
              <button
                onClick={toggleAI}
                disabled={!aiStatus?.hasApiKey}
                className="mt-4 px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Enable AI Features
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Batch Health Card */}
        <div className="bg-white rounded-xl shadow-lg p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-green-600" />
            Batch Health
          </h2>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-sm text-gray-700">Today&apos;s Success Rate</span>
                <span className="text-2xl font-bold text-gray-900">{metrics?.todaySuccessRate ?? 0}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3">
                <div
                  className="bg-green-500 h-3 rounded-full transition-all"
                  style={{ width: `${metrics?.todaySuccessRate ?? 0}%` }}
                />
              </div>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-700">vs Last Week</span>
              <span className={`flex items-center gap-1 font-medium ${
                metrics?.trend === 'improving' ? 'text-green-600' :
                metrics?.trend === 'declining' ? 'text-red-600' : 'text-gray-600'
              }`}>
                {metrics?.trend === 'improving' && <TrendingUp className="w-4 h-4" />}
                {metrics?.trend === 'declining' && <TrendingDown className="w-4 h-4" />}
                {metrics?.trend === 'stable' && <Minus className="w-4 h-4" />}
                {metrics?.trend === 'improving' ? '+' : ''}{metrics?.trendChange ?? 0}%
              </span>
            </div>
            <div className="pt-4 border-t border-gray-200 grid grid-cols-2 gap-4 text-center">
              <div>
                <div className="text-2xl font-bold text-gray-900">{metrics?.batchesProcessed ?? 0}</div>
                <div className="text-xs text-gray-700">Batches Today</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-gray-900">{metrics?.totalRecords ?? 0}</div>
                <div className="text-xs text-gray-700">Records Processed</div>
              </div>
            </div>
          </div>
        </div>

        {/* Active Alerts Card */}
        <div className="bg-white rounded-xl shadow-lg p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-yellow-600" />
            Active Alerts
            {alerts.length > 0 && (
              <span className="bg-red-100 text-red-800 text-xs px-2 py-1 rounded-full">
                {alerts.length} new
              </span>
            )}
          </h2>
          {alerts.length === 0 ? (
            <div className="text-center py-8">
              <CheckCircle className="w-12 h-12 mx-auto text-green-500 mb-2" />
              <p className="text-gray-600 font-medium">No active alerts</p>
              <p className="text-sm text-gray-700">All systems operating normally</p>
            </div>
          ) : (
            <div className="space-y-3">
              {alerts.map((alert, index) => (
                <div
                  key={index}
                  className={`p-3 rounded-lg ${
                    alert.severity === 'critical' ? 'bg-red-50 border border-red-200' :
                    alert.severity === 'warning' ? 'bg-yellow-50 border border-yellow-200' :
                    'bg-blue-50 border border-blue-200'
                  }`}
                >
                  <div className="font-medium text-gray-900">{alert.title}</div>
                  <div className="text-sm text-gray-600 mt-1">{alert.message}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Stats Card */}
        <div className="bg-white rounded-xl shadow-lg p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <Zap className="w-5 h-5 text-purple-600" />
            Quick Stats
          </h2>
          <div className="space-y-4">
            <div className="flex justify-between items-center p-3 bg-red-50 rounded-lg">
              <span className="text-gray-700">Pending Fixes</span>
              <span className="text-xl font-bold text-red-600">{metrics?.pendingFixes ?? 0}</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
              <span className="text-gray-700">Avg Fix Time</span>
              <span className="text-xl font-bold text-blue-600">{metrics?.avgFixTimeMinutes ?? 0} min</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-green-50 rounded-lg">
              <span className="text-gray-700">Week Success Rate</span>
              <span className="text-xl font-bold text-green-600">{metrics?.weekSuccessRate ?? 0}%</span>
            </div>
            <Link
              href="/rejections"
              className="flex items-center justify-center gap-2 w-full py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <FileText className="w-4 h-4" />
              View Rejections
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* AI Insights */}
      <div className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-xl shadow-lg p-6 mb-8 border border-blue-200">
        <h2 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
          <Lightbulb className="w-5 h-5 text-yellow-500" />
          AI Insights
        </h2>
        <p className="text-gray-700 leading-relaxed">
          &quot;{aiInsight}&quot;
        </p>
        <p className="text-right text-sm text-gray-700 mt-2">- Delphi AI</p>
      </div>

      {/* Top Errors */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-8">
        <h2 className="text-lg font-bold text-gray-900 mb-4">
          Top Errors (Click for NextGen Fix Instructions)
        </h2>
        <div className="space-y-4">
          {topErrors.map((error, index) => (
            <div
              key={error.errorCode}
              className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-4">
                <div className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center text-red-600 font-bold">
                  {index + 1}
                </div>
                <div>
                  <div className="font-medium text-gray-900">
                    {error.description} ({error.count} occurrences)
                  </div>
                  <div className="text-sm text-gray-700">
                    Code: {error.errorCode} | Field: {error.field || 'N/A'}
                  </div>
                </div>
              </div>
              <button
                onClick={() => getFixInstructions(error)}
                disabled={loadingInstructions && selectedError?.errorCode === error.errorCode}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium disabled:opacity-50 flex items-center gap-2"
              >
                {loadingInstructions && selectedError?.errorCode === error.errorCode ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Loading...
                  </>
                ) : (
                  'Get Fix Instructions'
                )}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Fix Instructions Panel */}
      {(selectedError || loadingInstructions) && (
        <div className="bg-white rounded-xl shadow-lg p-6 mb-8 border-2 border-blue-200">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-blue-600" />
              NextGen Fix Instructions
              {selectedError && (
                <span className="text-sm font-normal text-gray-700">
                  ({selectedError.description})
                </span>
              )}
            </h2>
            <button
              onClick={() => { setSelectedError(null); setFixInstructions(null); }}
              className="text-gray-600 hover:text-gray-600"
            >
              ✕
            </button>
          </div>

          {loadingInstructions ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="w-8 h-8 text-blue-600 animate-spin" />
              <span className="ml-3 text-gray-600">Generating fix instructions...</span>
            </div>
          ) : fixInstructions ? (
            <div className="prose prose-sm max-w-none">
              <div className="bg-white border-2 border-blue-200 rounded-lg p-4 whitespace-pre-wrap font-mono text-sm text-gray-900">
                {fixInstructions}
              </div>
              {selectedError && (
                <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <div className="font-medium text-yellow-800">Error Details:</div>
                  <div className="text-yellow-700 text-sm mt-1">
                    {selectedError.count} occurrence(s) | Field: {selectedError.field || 'N/A'}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Knowledge Assistant */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-blue-600" />
          Knowledge Assistant
        </h2>
        <p className="text-gray-600 mb-4">
          Ask questions about the system, state reporting requirements, DBHDS rules, or how to fix specific errors.
        </p>

        {/* Chat Messages */}
        {chatMessages.length > 0 && (
          <div className="mb-4 p-4 bg-gray-50 rounded-lg max-h-64 overflow-y-auto space-y-3">
            {chatMessages.map((msg, index) => (
              <div
                key={index}
                className={`p-3 rounded-lg ${
                  msg.role === 'user'
                    ? 'bg-blue-100 ml-8'
                    : 'bg-white border border-gray-200 mr-8'
                }`}
              >
                <div className="text-xs text-gray-700 mb-1">
                  {msg.role === 'user' ? 'You' : 'Delphi AI'}
                </div>
                <div className="text-sm text-gray-800 whitespace-pre-wrap">{msg.content}</div>
              </div>
            ))}
          </div>
        )}

        {/* Suggested Questions */}
        {chatMessages.length === 0 && (
          <div className="mb-4">
            <div className="text-sm text-gray-700 mb-2">Suggested questions:</div>
            <div className="flex flex-wrap gap-2">
              {suggestedQuestions.map((q, index) => (
                <button
                  key={index}
                  onClick={() => setQuestion(q)}
                  className="px-3 py-1.5 bg-gray-100 rounded-full text-sm text-gray-700 hover:bg-gray-200 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Question Input */}
        <div className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && askQuestion()}
            placeholder="Ask about state reporting, DBHDS rules, or how to fix errors..."
            disabled={!aiStatus?.enabled || askingQuestion}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
          />
          <button
            onClick={askQuestion}
            disabled={!aiStatus?.enabled || !question.trim() || askingQuestion}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {askingQuestion ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            Ask
          </button>
        </div>
        {!aiStatus?.enabled && (
          <p className="mt-2 text-sm text-yellow-600">
            Enable AI features to use the knowledge assistant.
          </p>
        )}
      </div>

      {/* AI Audit Log */}
      <div className="bg-white rounded-xl shadow-lg p-6 mt-8">
        <button
          onClick={() => setShowAuditLog(!showAuditLog)}
          className="w-full flex items-center justify-between"
        >
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <History className="w-5 h-5 text-purple-600" />
            AI Audit Log
            <span className="text-sm font-normal text-gray-700">
              ({auditLog.length} entries)
            </span>
          </h2>
          {showAuditLog ? (
            <ChevronUp className="w-5 h-5 text-gray-700" />
          ) : (
            <ChevronDown className="w-5 h-5 text-gray-700" />
          )}
        </button>

        {showAuditLog && (
          <div className="mt-4">
            <p className="text-sm text-gray-600 mb-4">
              All AI interactions are logged for compliance. The AI is advisory-only - no data changes are made automatically.
            </p>

            {auditLog.length === 0 ? (
              <div className="text-center py-8 text-gray-700">
                <History className="w-12 h-12 mx-auto mb-2 opacity-30" />
                <p>No AI interactions logged yet</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {auditLog.map((entry, index) => (
                  <div
                    key={entry.id || index}
                    className={`p-3 rounded-lg border ${
                      entry.success ? 'bg-gray-50 border-gray-200' : 'bg-red-50 border-red-200'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 text-sm">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                            entry.request_type === 'knowledge_query'
                              ? 'bg-blue-100 text-blue-800'
                              : entry.request_type === 'error_analysis'
                              ? 'bg-yellow-100 text-yellow-800'
                              : 'bg-purple-100 text-purple-800'
                          }`}>
                            {entry.request_type?.replace(/_/g, ' ').toUpperCase() || 'QUERY'}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                            entry.action_taken === 'none'
                              ? 'bg-gray-100 text-gray-600'
                              : 'bg-green-100 text-green-800'
                          }`}>
                            Action: {entry.action_taken === 'none' ? 'None (Advisory)' : entry.action_taken}
                          </span>
                        </div>
                        <div className="mt-1 text-sm text-gray-700">
                          <strong>Input:</strong> {entry.request_input?.substring(0, 100)}
                          {entry.request_input?.length > 100 && '...'}
                        </div>
                        {entry.response_summary && (
                          <div className="mt-1 text-sm text-gray-600">
                            <strong>Response:</strong> {entry.response_summary}
                          </div>
                        )}
                        {entry.error_message && (
                          <div className="mt-1 text-sm text-red-600">
                            <strong>Error:</strong> {entry.error_message}
                          </div>
                        )}
                      </div>
                      <div className="text-right text-xs text-gray-700 whitespace-nowrap ml-4">
                        <div>{mounted ? new Date(entry.created_at).toLocaleString() : '--'}</div>
                        {entry.response_time_ms && (
                          <div>{entry.response_time_ms}ms</div>
                        )}
                        {entry.tokens_input && (
                          <div>{entry.tokens_input} tokens</div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
