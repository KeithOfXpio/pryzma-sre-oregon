'use client';

import { useState, useEffect } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Radio,
  Activity,
  Play,
  Square,
  ExternalLink,
  Zap,
  Send,
} from 'lucide-react';

// Mirth Dashboard Types
interface MirthChannel {
  id: string;
  name: string;
  state: string;
  received: number;
  sent: number;
  error: number;
  filtered: number;
  queued: number;
  lastDeployed: string;
}

interface MirthActivity {
  timestamp: string;
  channelName: string;
  event: string;
  status: 'success' | 'error' | 'warning';
}

interface MirthDashboard {
  connected: boolean;
  serverInfo: {
    version: string;
    serverTime: string;
    serverTimezone: string;
  } | null;
  channels: MirthChannel[];
  summary: {
    totalChannels: number;
    runningChannels: number;
    stoppedChannels: number;
    totalReceived: number;
    totalSent: number;
    totalErrors: number;
  };
  recentActivity: MirthActivity[];
}

export default function MirthPage() {
  const [mirthData, setMirthData] = useState<MirthDashboard | null>(null);
  const [mirthLoading, setMirthLoading] = useState(false);
  const [mirthActionLoading, setMirthActionLoading] = useState<string | null>(null);
  const [sendingMessage, setSendingMessage] = useState<string | null>(null);

  const fetchMirthData = async () => {
    setMirthLoading(true);
    try {
      const response = await fetch('/api/mirth?action=dashboard');
      const data = await response.json();
      setMirthData(data);
    } catch (error) {
      console.error('Failed to fetch Mirth data:', error);
    } finally {
      setMirthLoading(false);
    }
  };

  const handleMirthAction = async (action: string, channelId: string) => {
    setMirthActionLoading(channelId);
    try {
      const response = await fetch('/api/mirth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, channelId }),
      });
      const data = await response.json();
      if (data.success) {
        await fetchMirthData();
      }
    } catch (error) {
      console.error('Mirth action failed:', error);
    } finally {
      setMirthActionLoading(null);
    }
  };

  const sendTestMessage = async (channelId: string) => {
    setSendingMessage(channelId);
    try {
      const response = await fetch('/api/mirth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sendMessage',
          channelId,
          message: 'TEST^MESSAGE|From Pryzma SRE Dashboard'
        }),
      });
      const data = await response.json();
      if (data.success) {
        alert('Test message sent!');
        await fetchMirthData();
      }
    } catch (error) {
      console.error('Send message failed:', error);
    } finally {
      setSendingMessage(null);
    }
  };

  useEffect(() => {
    fetchMirthData();
    // Auto-refresh every 30 seconds
    const interval = setInterval(fetchMirthData, 30000);
    return () => clearInterval(interval);
  }, []);

  const formatTimestamp = (ts: string) => {
    const date = new Date(ts);
    return date.toLocaleString();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Radio className="w-10 h-10 text-orange-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Mirth Connect Dashboard</h1>
              <p className="text-gray-900 font-medium">
                Real-time channel monitoring and control
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchMirthData}
              disabled={mirthLoading}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {mirthLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Refresh
            </button>
            <a
              href="https://localhost:8443"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2 bg-gray-600 text-white font-bold rounded-lg hover:bg-gray-700"
            >
              <ExternalLink className="w-4 h-4" />
              Open Mirth Admin
            </a>
          </div>
        </div>
      </div>

      {mirthLoading && !mirthData ? (
        <div className="bg-white rounded-xl shadow-lg p-12 text-center">
          <Loader2 className="w-16 h-16 mx-auto text-blue-600 animate-spin mb-4" />
          <p className="text-gray-900 font-medium text-lg">Connecting to Mirth Connect...</p>
        </div>
      ) : mirthData ? (
        <div className="space-y-6">
          {/* Connection Status */}
          <div className={`p-4 rounded-xl border-2 ${mirthData.connected ? 'bg-green-50 border-green-300' : 'bg-yellow-50 border-yellow-300'}`}>
            <div className="flex items-center gap-3">
              {mirthData.connected ? (
                <CheckCircle2 className="w-8 h-8 text-green-600" />
              ) : (
                <AlertTriangle className="w-8 h-8 text-yellow-600" />
              )}
              <div>
                <div className="font-bold text-gray-900 text-lg">
                  {mirthData.connected ? 'Connected to Mirth Connect' : 'Demo Mode (Mirth Not Connected)'}
                </div>
                <div className="text-gray-900">
                  {mirthData.serverInfo?.version} | Server Time: {mirthData.serverInfo?.serverTime ? formatTimestamp(mirthData.serverInfo.serverTime) : 'N/A'}
                </div>
              </div>
            </div>
          </div>

          {/* Summary Stats */}
          <div className="grid grid-cols-6 gap-4">
            <div className="bg-blue-100 border-2 border-blue-300 rounded-xl p-4 text-center">
              <div className="text-4xl font-bold text-blue-800">{mirthData.summary.totalChannels}</div>
              <div className="text-sm font-bold text-blue-700">Total Channels</div>
            </div>
            <div className="bg-green-100 border-2 border-green-300 rounded-xl p-4 text-center">
              <div className="text-4xl font-bold text-green-800">{mirthData.summary.runningChannels}</div>
              <div className="text-sm font-bold text-green-700">Running</div>
            </div>
            <div className="bg-gray-100 border-2 border-gray-300 rounded-xl p-4 text-center">
              <div className="text-4xl font-bold text-gray-800">{mirthData.summary.stoppedChannels}</div>
              <div className="text-sm font-bold text-gray-900">Stopped</div>
            </div>
            <div className="bg-indigo-100 border-2 border-indigo-300 rounded-xl p-4 text-center">
              <div className="text-4xl font-bold text-indigo-800">{mirthData.summary.totalReceived.toLocaleString()}</div>
              <div className="text-sm font-bold text-indigo-700">Received</div>
            </div>
            <div className="bg-purple-100 border-2 border-purple-300 rounded-xl p-4 text-center">
              <div className="text-4xl font-bold text-purple-800">{mirthData.summary.totalSent.toLocaleString()}</div>
              <div className="text-sm font-bold text-purple-700">Sent</div>
            </div>
            <div className="bg-red-100 border-2 border-red-300 rounded-xl p-4 text-center">
              <div className="text-4xl font-bold text-red-800">{mirthData.summary.totalErrors}</div>
              <div className="text-sm font-bold text-red-700">Errors</div>
            </div>
          </div>

          {/* Channels Table */}
          <div className="bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden">
            <div className="bg-gray-100 p-4 border-b-2 border-gray-300">
              <h2 className="font-bold text-gray-900 text-xl">Channel Status</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b-2 border-gray-300">
                    <th className="text-left p-4 font-bold text-gray-900">Channel Name</th>
                    <th className="text-center p-4 font-bold text-gray-900">Status</th>
                    <th className="text-right p-4 font-bold text-gray-900">Received</th>
                    <th className="text-right p-4 font-bold text-gray-900">Sent</th>
                    <th className="text-right p-4 font-bold text-gray-900">Errors</th>
                    <th className="text-right p-4 font-bold text-gray-900">Queued</th>
                    <th className="text-center p-4 font-bold text-gray-900">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {mirthData.channels.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-gray-800">
                        No channels found. Check Mirth connection.
                      </td>
                    </tr>
                  ) : (
                    mirthData.channels.map((channel) => (
                      <tr key={channel.id} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="p-4">
                          <div className="font-bold text-gray-900 text-lg">{channel.name}</div>
                          <div className="text-xs text-gray-900 font-mono">ID: {channel.id}</div>
                        </td>
                        <td className="p-4 text-center">
                          <span className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold ${
                            channel.state === 'STARTED' ? 'bg-green-200 text-green-800' :
                            channel.state === 'STOPPED' ? 'bg-gray-200 text-gray-800' :
                            channel.state === 'PAUSED' ? 'bg-yellow-200 text-yellow-800' :
                            'bg-blue-200 text-blue-800'
                          }`}>
                            {channel.state === 'STARTED' && <Activity className="w-4 h-4" />}
                            {channel.state === 'STOPPED' && <Square className="w-4 h-4" />}
                            {channel.state}
                          </span>
                        </td>
                        <td className="p-4 text-right font-mono text-lg text-gray-900 font-bold">{channel.received.toLocaleString()}</td>
                        <td className="p-4 text-right font-mono text-lg text-green-700 font-bold">{channel.sent.toLocaleString()}</td>
                        <td className="p-4 text-right font-mono text-lg text-red-700 font-bold">{channel.error.toLocaleString()}</td>
                        <td className="p-4 text-right font-mono text-lg text-blue-700 font-bold">{channel.queued.toLocaleString()}</td>
                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            {channel.state === 'STARTED' ? (
                              <button
                                onClick={() => handleMirthAction('stop', channel.id)}
                                disabled={mirthActionLoading === channel.id}
                                className="p-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 disabled:opacity-50"
                                title="Stop Channel"
                                aria-label="Stop Channel"
                              >
                                {mirthActionLoading === channel.id ? <Loader2 className="w-5 h-5 animate-spin" /> : <Square className="w-5 h-5" />}
                              </button>
                            ) : (
                              <button
                                onClick={() => handleMirthAction('start', channel.id)}
                                disabled={mirthActionLoading === channel.id}
                                className="p-2 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 disabled:opacity-50"
                                title="Start Channel"
                                aria-label="Start Channel"
                              >
                                {mirthActionLoading === channel.id ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5" />}
                              </button>
                            )}
                            <button
                              onClick={() => handleMirthAction('deploy', channel.id)}
                              disabled={mirthActionLoading === channel.id}
                              className="p-2 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 disabled:opacity-50"
                              title="Deploy Channel"
                              aria-label="Deploy Channel"
                            >
                              <Zap className="w-5 h-5" />
                            </button>
                            <button
                              onClick={() => sendTestMessage(channel.id)}
                              disabled={sendingMessage === channel.id}
                              className="p-2 bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 disabled:opacity-50"
                              title="Send Test Message"
                              aria-label="Send Test Message"
                            >
                              {sendingMessage === channel.id ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="bg-white rounded-xl shadow-lg border-2 border-gray-200 overflow-hidden">
            <div className="bg-gray-100 p-4 border-b-2 border-gray-300">
              <h2 className="font-bold text-gray-900 text-xl">Recent Activity</h2>
            </div>
            <div className="divide-y divide-gray-200">
              {mirthData.recentActivity.length === 0 ? (
                <div className="p-8 text-center text-gray-800">
                  No recent activity
                </div>
              ) : (
                mirthData.recentActivity.map((activity, idx) => (
                  <div key={idx} className="p-4 flex items-center gap-4 hover:bg-gray-50">
                    <div className={`p-3 rounded-full ${
                      activity.status === 'success' ? 'bg-green-100' :
                      activity.status === 'error' ? 'bg-red-100' :
                      'bg-yellow-100'
                    }`}>
                      {activity.status === 'success' && <CheckCircle2 className="w-6 h-6 text-green-600" />}
                      {activity.status === 'error' && <XCircle className="w-6 h-6 text-red-600" />}
                      {activity.status === 'warning' && <AlertTriangle className="w-6 h-6 text-yellow-600" />}
                    </div>
                    <div className="flex-1">
                      <div className="font-bold text-gray-900">{activity.event}</div>
                      <div className="text-sm text-gray-900">{activity.channelName}</div>
                    </div>
                    <div className="text-sm text-gray-800 font-medium">
                      {formatTimestamp(activity.timestamp)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-lg p-12 text-center">
          <Radio className="w-16 h-16 mx-auto text-gray-600 mb-4" />
          <p className="text-gray-900 text-lg">Click Refresh to load Mirth channel data</p>
        </div>
      )}
    </div>
  );
}
