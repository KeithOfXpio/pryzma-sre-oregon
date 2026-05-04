/**
 * WaMS SFTP Connection Test
 *
 * GET /api/wams/test-connection
 *
 * Verifies DBHDS_WAMS_SFTP_* env vars are set and a live SFTP connection can
 * be established. Lists the root directory so the actual folder names on the
 * SFTP server can be confirmed against the path in DBHDS_WAMS_SFTP_INBOUND_PATH
 * before any files are uploaded.
 *
 * No files are read or written — connection only.
 *
 * Query params:
 *   ?customerId=1  (optional — defaults to 1 / Fairfax CSB)
 */

import { NextRequest, NextResponse } from 'next/server';
import { getWaMSCredentials } from '@/lib/agencies/dbhds/wams-client';
import SftpClient from 'ssh2-sftp-client';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const customerId = parseInt(searchParams.get('customerId') || '1', 10);

  // Resolve credentials first — report config failures separately from
  // connection failures so the cause is unambiguous
  let creds: Awaited<ReturnType<typeof getWaMSCredentials>>;
  try {
    creds = await getWaMSCredentials(customerId);
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        stage: 'credentials',
        message: String(err),
        hint: 'Set DBHDS_WAMS_SFTP_HOST, DBHDS_WAMS_SFTP_USERNAME, and DBHDS_WAMS_SFTP_PASSWORD in Railway environment variables.',
      },
      { status: 500 },
    );
  }

  const sftp = new SftpClient();
  try {
    await sftp.connect({
      host: creds.host,
      port: creds.port,
      username: creds.username,
      password: creds.password,
      readyTimeout: 15000,
    });

    // List root so we can confirm actual folder names match the configured
    // inbound path — the spec uses en-dashes and spaces which can differ
    // between environments
    const rootListing = await sftp.list('/');
    const rootFolders = rootListing
      .filter(f => f.type === 'd')
      .map(f => f.name)
      .sort();

    // Also attempt to list one level deeper if a single root folder exists
    let subfolders: string[] = [];
    if (rootFolders.length === 1) {
      try {
        const sub = await sftp.list(`/${rootFolders[0]}`);
        subfolders = sub.filter(f => f.type === 'd').map(f => f.name).sort();
      } catch {
        // Non-fatal — root listing already confirmed connectivity
      }
    }

    await sftp.end();

    return NextResponse.json({
      success: true,
      stage: 'connection',
      message: `Connected to ${creds.host}:${creds.port} as ${creds.username}`,
      config: {
        host: creds.host,
        port: creds.port,
        username: creds.username,
        inboundPath: creds.inboundPath,
      },
      serverLayout: {
        rootFolders,
        subfolders: subfolders.length > 0 ? { [`/${rootFolders[0]}`]: subfolders } : {},
        note: 'Confirm that inboundPath matches one of the folders listed above.',
      },
    });
  } catch (err) {
    await sftp.end().catch(() => { /* ignore disconnect errors */ });
    return NextResponse.json(
      {
        success: false,
        stage: 'connection',
        message: `SFTP connection failed: ${err}`,
        config: {
          host: creds.host,
          port: creds.port,
          username: creds.username,
          inboundPath: creds.inboundPath,
        },
      },
      { status: 502 },
    );
  }
}
