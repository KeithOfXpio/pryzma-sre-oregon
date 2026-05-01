/**
 * WaMS Outbound IP Diagnostic
 * GET /api/wams/outbound-ip
 *
 * Makes an outbound HTTP request from the Railway server to an IP echo
 * service and returns the public IP that external servers will see.
 * Used to determine which IP DBHDS needs to allowlist for WaMS SFTP access.
 */
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    // Query two independent echo services for confirmation
    const [ipify, awsCheck] = await Promise.allSettled([
      fetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(8000) })
        .then(r => r.json()),
      fetch('https://checkip.amazonaws.com', { signal: AbortSignal.timeout(8000) })
        .then(r => r.text())
        .then(t => ({ ip: t.trim() })),
    ]);

    const ipifyResult  = ipify.status  === 'fulfilled' ? ipify.value  : null;
    const awsResult    = awsCheck.status === 'fulfilled' ? awsCheck.value : null;

    const outboundIp =
      ipifyResult?.ip ??
      awsResult?.ip ??
      'Could not determine';

    return NextResponse.json({
      outbound_ip: outboundIp,
      sources: {
        ipify:     ipifyResult  ?? 'failed',
        amazonaws: awsResult    ?? 'failed',
      },
      note: 'Provide this IP to DBHDS to allowlist on uat.wamsvirginia.org port 22',
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'IP lookup failed', details: String(error) },
      { status: 500 }
    );
  }
}
