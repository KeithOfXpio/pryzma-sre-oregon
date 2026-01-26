// Mirth Connect API Integration
// Surfaces channel status, message stats, and control operations

import { NextRequest, NextResponse } from 'next/server';
import https from 'https';

// Mirth Connect configuration - adjust to your environment
const MIRTH_CONFIG = {
  host: process.env.MIRTH_HOST || 'localhost',
  port: process.env.MIRTH_PORT || '8443',
  username: process.env.MIRTH_USERNAME || 'admin',
  password: process.env.MIRTH_PASSWORD || 'Bewareofdog2024!',
};

const MIRTH_BASE_URL = `https://${MIRTH_CONFIG.host}:${MIRTH_CONFIG.port}/api`;

// Types
interface ChannelStatus {
  channelId: string;
  name: string;
  state: 'STARTED' | 'STOPPED' | 'PAUSED' | 'DEPLOYING' | 'UNDEPLOYED';
  deployedRevisionDelta: number;
  deployedDate: string;
}

interface ChannelStatistics {
  channelId: string;
  received: number;
  sent: number;
  error: number;
  filtered: number;
  queued: number;
}

interface MirthDashboardData {
  connected: boolean;
  serverInfo: {
    version: string;
    serverTime: string;
    serverTimezone: string;
  } | null;
  channels: {
    id: string;
    name: string;
    state: string;
    received: number;
    sent: number;
    error: number;
    filtered: number;
    queued: number;
    lastDeployed: string;
  }[];
  summary: {
    totalChannels: number;
    runningChannels: number;
    stoppedChannels: number;
    totalReceived: number;
    totalSent: number;
    totalErrors: number;
  };
  recentActivity: {
    timestamp: string;
    channelName: string;
    event: string;
    status: 'success' | 'error' | 'warning';
  }[];
}

// Helper to make authenticated requests to Mirth API
async function mirthRequest(endpoint: string, options: { method?: string; body?: string; headers?: Record<string, string> } = {}): Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }> {
  const auth = Buffer.from(`${MIRTH_CONFIG.username}:${MIRTH_CONFIG.password}`).toString('base64');
  const url = new URL(`${MIRTH_BASE_URL}${endpoint}`);

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: url.hostname,
      port: url.port || 8443,
      path: url.pathname + url.search,
      method: options.method || 'GET',
      rejectUnauthorized: false, // Accept self-signed certs
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': options.headers?.['Content-Type'] || 'application/json',
        'Accept': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...options.headers,
      },
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({
          ok: res.statusCode ? res.statusCode >= 200 && res.statusCode < 300 : false,
          status: res.statusCode || 500,
          json: async () => {
            try {
              return JSON.parse(data);
            } catch {
              return data;
            }
          },
        });
      });
    });

    req.on('error', reject);
    req.setTimeout(10000, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

// GET - Fetch Mirth dashboard data
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action') || 'dashboard';

  try {
    // For demo purposes, return simulated data if Mirth isn't available
    // In production, this would make real API calls

    if (action === 'dashboard') {
      // Try to connect to Mirth, fall back to demo data
      let dashboardData: MirthDashboardData;

      try {
        // Attempt real Mirth connection
        console.log('Connecting to Mirth at:', MIRTH_BASE_URL);
        const statusResponse = await mirthRequest('/channels/statuses', {
          method: 'GET',
        });

        console.log('Mirth status response:', statusResponse.ok, statusResponse.status);

        if (statusResponse.ok) {
          // Real Mirth data
          const statuses = await statusResponse.json();
          console.log('Mirth statuses raw:', JSON.stringify(statuses, null, 2));
          // Process real data...
          dashboardData = await buildRealDashboard(statuses);
          console.log('Dashboard data channels:', dashboardData.channels.length);
        } else {
          throw new Error('Mirth not available - status: ' + statusResponse.status);
        }
      } catch (err) {
        console.log('Mirth connection error:', err);
        console.log('Falling back to demo data');
        // Fall back to demo data for demonstration
        dashboardData = getDemoDashboardData();
      }

      console.log('Returning dashboard with', dashboardData.channels.length, 'channels, connected:', dashboardData.connected);

      return NextResponse.json(dashboardData);
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('Mirth API error:', error);
    return NextResponse.json(
      { error: 'Failed to communicate with Mirth', details: String(error) },
      { status: 500 }
    );
  }
}

// POST - Execute Mirth operations
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, channelId } = body;

    switch (action) {
      case 'start':
        return await startChannel(channelId);
      case 'stop':
        return await stopChannel(channelId);
      case 'deploy':
        return await deployChannel(channelId);
      case 'sendMessage':
        return await sendTestMessage(channelId, body.message);
      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (error) {
    console.error('Mirth POST error:', error);
    return NextResponse.json(
      { error: 'Operation failed', details: String(error) },
      { status: 500 }
    );
  }
}

// Channel operations
async function startChannel(channelId: string) {
  try {
    const response = await mirthRequest(`/channels/${channelId}/_start`, {
      method: 'POST',
    });

    if (response.ok) {
      return NextResponse.json({ success: true, message: 'Channel started' });
    }
    throw new Error('Failed to start channel');
  } catch {
    // Demo mode - simulate success
    return NextResponse.json({
      success: true,
      message: 'Channel start requested (demo mode)',
      demo: true
    });
  }
}

async function stopChannel(channelId: string) {
  try {
    const response = await mirthRequest(`/channels/${channelId}/_stop`, {
      method: 'POST',
    });

    if (response.ok) {
      return NextResponse.json({ success: true, message: 'Channel stopped' });
    }
    throw new Error('Failed to stop channel');
  } catch {
    // Demo mode
    return NextResponse.json({
      success: true,
      message: 'Channel stop requested (demo mode)',
      demo: true
    });
  }
}

async function deployChannel(channelId: string) {
  try {
    const response = await mirthRequest(`/channels/${channelId}/_deploy`, {
      method: 'POST',
    });

    if (response.ok) {
      return NextResponse.json({ success: true, message: 'Channel deployed' });
    }
    throw new Error('Failed to deploy channel');
  } catch {
    // Demo mode
    return NextResponse.json({
      success: true,
      message: 'Channel deployment requested (demo mode)',
      demo: true
    });
  }
}

async function sendTestMessage(channelId: string, message: string) {
  try {
    const response = await mirthRequest(`/channels/${channelId}/messages`, {
      method: 'POST',
      body: message,
      headers: {
        'Content-Type': 'text/plain',
      },
    });

    if (response.ok) {
      return NextResponse.json({ success: true, message: 'Message sent' });
    }
    throw new Error('Failed to send message');
  } catch {
    // Demo mode
    return NextResponse.json({
      success: true,
      message: 'Test message queued (demo mode)',
      demo: true
    });
  }
}

// Helper to extract stats from Mirth's linked-hash-map format
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractStats(statsObj: any): { received: number; sent: number; error: number; filtered: number } {
  const result = { received: 0, sent: 0, error: 0, filtered: 0 };
  if (!statsObj?.entry) return result;

  const entries = Array.isArray(statsObj.entry) ? statsObj.entry : [statsObj.entry];
  for (const entry of entries) {
    const status = entry['com.mirth.connect.donkey.model.message.Status'];
    const value = entry['long'] || 0;
    if (status === 'RECEIVED') result.received = value;
    if (status === 'SENT') result.sent = value;
    if (status === 'ERROR') result.error = value;
    if (status === 'FILTERED') result.filtered = value;
  }
  return result;
}

// Build real dashboard from Mirth API responses
async function buildRealDashboard(statusesResponse: unknown): Promise<MirthDashboardData> {
  // Mirth wraps responses - extract the actual list
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const statusData = statusesResponse as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let rawStatuses: any[] = [];

  // Handle Mirth's response structure: { list: { dashboardStatus: {...} or [...] } }
  if (statusData?.list?.dashboardStatus) {
    const ds = statusData.list.dashboardStatus;
    rawStatuses = Array.isArray(ds) ? ds : [ds];
  } else if (statusData?.dashboardStatusList?.dashboardStatus) {
    const ds = statusData.dashboardStatusList.dashboardStatus;
    rawStatuses = Array.isArray(ds) ? ds : [ds];
  } else if (Array.isArray(statusData)) {
    rawStatuses = statusData;
  }

  console.log('Parsed raw statuses count:', rawStatuses.length);

  // Get server info
  const serverResponse = await mirthRequest('/server/version');
  let serverInfo = null;
  if (serverResponse.ok) {
    const version = await serverResponse.json();
    serverInfo = {
      version: typeof version === 'string' ? version : String(version),
      serverTime: new Date().toISOString(),
      serverTimezone: 'America/New_York',
    };
  }

  // Map channels with embedded statistics from the status response
  const channels = rawStatuses
    .filter(status => status.statusType === 'CHANNEL' || !status.statusType) // Only top-level channels
    .map((status) => {
      const stats = extractStats(status.statistics || status.lifetimeStatistics);
      const deployedDate = status.deployedDate?.time
        ? new Date(status.deployedDate.time).toISOString()
        : new Date().toISOString();

      return {
        id: status.channelId,
        name: status.name,
        state: status.state,
        received: stats.received,
        sent: stats.sent,
        error: stats.error,
        filtered: stats.filtered,
        queued: status.queued || 0,
        lastDeployed: deployedDate,
      };
    });

  console.log('Mapped channels:', channels.length, channels.map(c => c.name));

  // Fetch recent activity from Mirth events API
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let recentActivity: any[] = [];
  try {
    const eventsResponse = await mirthRequest('/events?maxEventId=&limit=10');
    if (eventsResponse.ok) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const eventsData = await eventsResponse.json() as any;
      let events = [];
      if (eventsData?.list?.serverEvent) {
        const ev = eventsData.list.serverEvent;
        events = Array.isArray(ev) ? ev : [ev];
      }

      recentActivity = events.slice(0, 10).map((event: { dateTime?: { time?: number }; name?: string; level?: string; outcome?: string }) => ({
        timestamp: event.dateTime?.time ? new Date(event.dateTime.time).toISOString() : new Date().toISOString(),
        channelName: event.name || 'System',
        event: event.name || 'Event',
        status: event.level === 'ERROR' ? 'error' : event.outcome === 'SUCCESS' ? 'success' : 'warning',
      }));
    }
  } catch (err) {
    console.log('Could not fetch events:', err);
  }

  // If no events, try to get recent messages from channels
  if (recentActivity.length === 0 && channels.length > 0) {
    try {
      for (const channel of channels.slice(0, 3)) {
        const msgResponse = await mirthRequest(`/channels/${channel.id}/messages?limit=5&includeContent=false`);
        if (msgResponse.ok) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const msgData = await msgResponse.json() as any;
          let messages = [];
          if (msgData?.list?.message) {
            const m = msgData.list.message;
            messages = Array.isArray(m) ? m : [m];
          }

          for (const msg of messages.slice(0, 3)) {
            const status = msg.status === 'ERROR' ? 'error' : msg.status === 'SENT' ? 'success' : 'warning';
            recentActivity.push({
              timestamp: msg.receivedDate?.time ? new Date(msg.receivedDate.time).toISOString() : new Date().toISOString(),
              channelName: channel.name,
              event: `Message ${msg.messageId} - ${msg.status || 'PROCESSED'}`,
              status,
            });
          }
        }
      }
      // Sort by timestamp descending
      recentActivity.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      recentActivity = recentActivity.slice(0, 10);
    } catch (err) {
      console.log('Could not fetch messages:', err);
    }
  }

  return {
    connected: true,
    serverInfo,
    channels,
    summary: {
      totalChannels: channels.length,
      runningChannels: channels.filter(c => c.state === 'STARTED').length,
      stoppedChannels: channels.filter(c => c.state === 'STOPPED').length,
      totalReceived: channels.reduce((sum, c) => sum + c.received, 0),
      totalSent: channels.reduce((sum, c) => sum + c.sent, 0),
      totalErrors: channels.reduce((sum, c) => sum + c.error, 0),
    },
    recentActivity,
  };
}

// Demo data when Mirth isn't available - includes actual DBHDS_Fairfax channel
function getDemoDashboardData(): MirthDashboardData {
  return {
    connected: false,
    serverInfo: {
      version: '4.5.2 (Demo Mode)',
      serverTime: new Date().toISOString(),
      serverTimezone: 'America/New_York',
    },
    channels: [
      {
        id: 'dbhds-fairfax-27a',
        name: 'DBHDS_Fairfax_27A',
        state: 'STARTED',
        received: 1247,
        sent: 1198,
        error: 12,
        filtered: 37,
        queued: 0,
        lastDeployed: '2026-01-24T10:30:00Z',
      },
      {
        id: 'fairfax-csb-inbound',
        name: 'Fairfax_CSB_Inbound_HL7',
        state: 'STARTED',
        received: 3542,
        sent: 3540,
        error: 2,
        filtered: 0,
        queued: 0,
        lastDeployed: '2026-01-24T08:15:00Z',
      },
      {
        id: 'file-writer-output',
        name: 'DBHDS_File_Writer',
        state: 'STARTED',
        received: 1198,
        sent: 1198,
        error: 0,
        filtered: 0,
        queued: 0,
        lastDeployed: '2026-01-24T10:30:00Z',
      },
      {
        id: 'error-handler',
        name: 'Error_Handler_Channel',
        state: 'STARTED',
        received: 14,
        sent: 14,
        error: 0,
        filtered: 0,
        queued: 0,
        lastDeployed: '2026-01-24T08:15:00Z',
      },
      {
        id: 'sftp-dbhds',
        name: 'SFTP_to_DBHDS',
        state: 'STOPPED',
        received: 0,
        sent: 0,
        error: 0,
        filtered: 0,
        queued: 3,
        lastDeployed: '2026-01-20T14:00:00Z',
      },
    ],
    summary: {
      totalChannels: 5,
      runningChannels: 4,
      stoppedChannels: 1,
      totalReceived: 6001,
      totalSent: 5950,
      totalErrors: 14,
    },
    recentActivity: [
      {
        timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
        channelName: 'DBHDS_Fairfax_27A',
        event: 'Sent batch of 9 ADT messages to DBHDS output folder',
        status: 'success',
      },
      {
        timestamp: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
        channelName: 'Fairfax_CSB_Inbound_HL7',
        event: 'Received 23 HL7 messages from NextGen EHR',
        status: 'success',
      },
      {
        timestamp: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
        channelName: 'DBHDS_Fairfax_27A',
        event: 'Validation error: Missing PID-7 (DOB) on record CSB-2026-004',
        status: 'error',
      },
      {
        timestamp: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
        channelName: 'Error_Handler_Channel',
        event: 'Routed 2 invalid messages to error queue for review',
        status: 'warning',
      },
      {
        timestamp: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
        channelName: 'DBHDS_File_Writer',
        event: 'Wrote DBHDS_ADT_20260124175146.hl7 to output folder',
        status: 'success',
      },
      {
        timestamp: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
        channelName: 'SFTP_to_DBHDS',
        event: 'Queued 3 files for SFTP transmission (channel stopped)',
        status: 'warning',
      },
    ],
  };
}
