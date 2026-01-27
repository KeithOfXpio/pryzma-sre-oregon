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
  affectedPatients: string[];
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

  // Mock data for demonstration
  const [metrics] = useState({
    todaySuccessRate: 94.2,
    weekSuccessRate: 91.8,
    trend: 'improving' as 'improving' | 'declining' | 'stable',
    trendChange: 2.4,
    pendingFixes: 8,
    avgFixTimeMinutes: 4.5,
    batchesProcessed: 5,
    totalRecords: 127,
  });

  const [topErrors] = useState<ErrorSummary[]>([
    { errorCode: 'GENDER-001', count: 5, description: 'Invalid Gender Code', affectedPatients: ['Smith, John', 'Jones, Mary', 'Wilson, Robert', 'Brown, Sarah', 'Davis, Michael'] },
    { errorCode: 'DATE-003', count: 3, description: 'Missing Discharge Date', affectedPatients: ['Brown, Sarah', 'Davis, Michael', 'Lee, Jennifer'] },
    { errorCode: 'DRUG-002', count: 2, description: 'Invalid Drug Type Code', affectedPatients: ['Garcia, Ana', 'Martinez, Carlos'] },
  ]);

  const [aiInsight] = useState(
    "Today's batch had 8 rejections, primarily due to invalid gender codes (5) and missing discharge dates (3). The gender errors are from records entered this morning - recommend reviewing the intake training materials with that team. Overall success rate is improving compared to last week."
  );

  useEffect(() => {
    fetchAIStatus();
  }, []);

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

  const suggestedQuestions = [
    'What is the ZAA segment used for?',
    'How do I fix gender code errors?',
    'What are the valid discharge status codes?',
    'How does the validation engine work?',
  ];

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
            onClick={fetchAIStatus}
            className="p-2 bg-blue-100 rounded-lg hover:bg-blue-200 transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-5 h-5 text-blue-600 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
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
                <p><span className="text-gray-500">Enabled:</span> {aiStatus?.enabled ? 'Yes' : 'No'}</p>
                <p><span className="text-gray-500">API Key:</span> {aiStatus?.hasApiKey ? 'Configured' : 'Not Set'}</p>
                <p><span className="text-gray-500">Model:</span> {aiStatus?.model || 'N/A'}</p>
                <p><span className="text-gray-500">Cache TTL:</span> {aiStatus?.cacheTtl || 24} hours</p>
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
              <p className="mt-2 text-xs text-gray-500">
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
                <span className="text-sm text-gray-500">Today&apos;s Success Rate</span>
                <span className="text-2xl font-bold text-gray-900">{metrics.todaySuccessRate}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3">
                <div
                  className="bg-green-500 h-3 rounded-full transition-all"
                  style={{ width: `${metrics.todaySuccessRate}%` }}
                />
              </div>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">vs Last Week</span>
              <span className={`flex items-center gap-1 font-medium ${
                metrics.trend === 'improving' ? 'text-green-600' :
                metrics.trend === 'declining' ? 'text-red-600' : 'text-gray-600'
              }`}>
                {metrics.trend === 'improving' && <TrendingUp className="w-4 h-4" />}
                {metrics.trend === 'declining' && <TrendingDown className="w-4 h-4" />}
                {metrics.trend === 'stable' && <Minus className="w-4 h-4" />}
                {metrics.trend === 'improving' ? '+' : ''}{metrics.trendChange}%
              </span>
            </div>
            <div className="pt-4 border-t border-gray-200 grid grid-cols-2 gap-4 text-center">
              <div>
                <div className="text-2xl font-bold text-gray-900">{metrics.batchesProcessed}</div>
                <div className="text-xs text-gray-500">Batches Today</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-gray-900">{metrics.totalRecords}</div>
                <div className="text-xs text-gray-500">Records Processed</div>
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
              <span className="bg-red-100 text-red-700 text-xs px-2 py-1 rounded-full">
                {alerts.length} new
              </span>
            )}
          </h2>
          {alerts.length === 0 ? (
            <div className="text-center py-8">
              <CheckCircle className="w-12 h-12 mx-auto text-green-500 mb-2" />
              <p className="text-gray-600 font-medium">No active alerts</p>
              <p className="text-sm text-gray-500">All systems operating normally</p>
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
              <span className="text-xl font-bold text-red-600">{metrics.pendingFixes}</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
              <span className="text-gray-700">Avg Fix Time</span>
              <span className="text-xl font-bold text-blue-600">{metrics.avgFixTimeMinutes} min</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-green-50 rounded-lg">
              <span className="text-gray-700">Week Success Rate</span>
              <span className="text-xl font-bold text-green-600">{metrics.weekSuccessRate}%</span>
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
        <p className="text-right text-sm text-gray-500 mt-2">- Delphi AI</p>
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
                  <div className="text-sm text-gray-500">
                    Code: {error.errorCode} | Affects: {error.affectedPatients.slice(0, 3).join(', ')}
                    {error.affectedPatients.length > 3 && `, +${error.affectedPatients.length - 3} more`}
                  </div>
                </div>
              </div>
              <button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium">
                Get Fix Instructions
              </button>
            </div>
          ))}
        </div>
      </div>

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
                <div className="text-xs text-gray-500 mb-1">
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
            <div className="text-sm text-gray-500 mb-2">Suggested questions:</div>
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
    </div>
  );
}
