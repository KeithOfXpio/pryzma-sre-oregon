/**
 * WaMS SFTP Client — VIDES assessment submission transport
 *
 * CREDENTIAL STRATEGY — OPTION A (env vars, Railway):
 *   getWaMSCredentials() reads DBHDS_WAMS_SFTP_* environment variables.
 *   This is the correct approach for single-tenant or shared-account scenarios.
 *
 * CREDENTIAL STRATEGY — OPTION B (AWS Secrets Manager, future):
 *   When migrating to AWS, replace the body of getWaMSCredentials() with an
 *   AWS Secrets Manager lookup keyed by customerId. The ARN will live in
 *   customers.config_json.wamsSecretsArn. All callers are unaffected —
 *   only this function changes.
 *
 *   Example Option B implementation (do not code until AWS env is defined):
 *   ```
 *   const customer = await customerQueries.getById(customerId);
 *   const arn = customer.config_json.wamsSecretsArn;
 *   const secret = await secretsManagerClient.getSecretValue({ SecretId: arn });
 *   return JSON.parse(secret.SecretString);
 *   ```
 *
 * Upload pattern: one JSON file per VIDES assessment, uploaded to the
 * customer's configured SFTP inbound folder. No temp files — content is
 * streamed from memory as a Buffer.
 */

import SftpClient from 'ssh2-sftp-client';

// =============================================================================
// Types
// =============================================================================

export interface WaMSCredentials {
  host: string;
  port: number;
  username: string;
  password: string;
  inboundPath: string;
}

export interface WaMSFilePayload {
  fileName: string;
  content: string; // JSON string — uploaded as UTF-8 Buffer
}

export interface WaMSUploadResult {
  success: boolean;
  uploaded: Array<{ fileName: string; remotePath: string; bytes: number }>;
  failed: Array<{ fileName: string; error: string }>;
  error?: string; // top-level error (e.g. connection failure)
}

// =============================================================================
// Credential retrieval — swap this function body for Option B
// =============================================================================

/**
 * Returns WaMS SFTP credentials for the given customer.
 *
 * OPTION A: reads from environment variables (all customers share one account).
 * OPTION B (future): fetches per-customer secret from AWS Secrets Manager
 *   using the ARN stored in customers.config_json.wamsSecretsArn.
 *
 * @param _customerId  Reserved for Option B per-customer lookup.
 */
export async function getWaMSCredentials(_customerId: number): Promise<WaMSCredentials> {
  const host     = process.env.DBHDS_WAMS_SFTP_HOST;
  const port     = parseInt(process.env.DBHDS_WAMS_SFTP_PORT || '22', 10);
  const username = process.env.DBHDS_WAMS_SFTP_USERNAME;
  const password = process.env.DBHDS_WAMS_SFTP_PASSWORD;
  const inboundPath = process.env.DBHDS_WAMS_SFTP_INBOUND_PATH || '/inbound/';

  if (!host || !username || !password) {
    throw new Error(
      'WaMS SFTP not configured. Set DBHDS_WAMS_SFTP_HOST, ' +
      'DBHDS_WAMS_SFTP_USERNAME, and DBHDS_WAMS_SFTP_PASSWORD.'
    );
  }

  return { host, port, username, password, inboundPath };
}

// =============================================================================
// Connection helper
// =============================================================================

async function createSftpClient(creds: WaMSCredentials): Promise<SftpClient> {
  const sftp = new SftpClient();
  await sftp.connect({
    host: creds.host,
    port: creds.port,
    username: creds.username,
    password: creds.password,
    readyTimeout: 15000,
    retries: 2,
    retry_minTimeout: 2000,
  });
  return sftp;
}

// =============================================================================
// Upload
// =============================================================================

/**
 * Upload one or more VIDES JSON files to the DBHDS WaMS SFTP inbound folder.
 *
 * Opens a single SFTP connection, uploads all files sequentially (preserving
 * order), then closes the connection. On connection failure the entire batch
 * is reported as failed. On per-file failure the connection stays open and
 * remaining files continue.
 */
export async function uploadVidesFiles(
  customerId: number,
  files: WaMSFilePayload[],
): Promise<WaMSUploadResult> {
  if (!files.length) {
    return { success: true, uploaded: [], failed: [] };
  }

  let creds: WaMSCredentials;
  try {
    creds = await getWaMSCredentials(customerId);
  } catch (err) {
    return {
      success: false,
      uploaded: [],
      failed: files.map(f => ({ fileName: f.fileName, error: String(err) })),
      error: String(err),
    };
  }

  let sftp: SftpClient | null = null;
  const uploaded: WaMSUploadResult['uploaded'] = [];
  const failed: WaMSUploadResult['failed'] = [];

  try {
    sftp = await createSftpClient(creds);

    // Ensure the inbound directory exists
    const dirExists = await sftp.exists(creds.inboundPath);
    if (!dirExists) {
      await sftp.mkdir(creds.inboundPath, true);
      console.log(`[WaMS] Created remote directory: ${creds.inboundPath}`);
    }

    // Upload each file
    for (const file of files) {
      const remotePath = `${creds.inboundPath.replace(/\/$/, '')}/${file.fileName}`;
      try {
        const buffer = Buffer.from(file.content, 'utf-8');
        await sftp.put(buffer, remotePath);
        uploaded.push({ fileName: file.fileName, remotePath, bytes: buffer.length });
        console.log(`[WaMS] Uploaded: ${remotePath} (${buffer.length} bytes)`);
      } catch (fileErr) {
        const error = String(fileErr);
        failed.push({ fileName: file.fileName, error });
        console.error(`[WaMS] Upload failed for ${file.fileName}:`, error);
      }
    }
  } catch (connErr) {
    // Connection-level failure — all remaining files fail
    const error = `SFTP connection error: ${connErr}`;
    const notYetAttempted = files.filter(
      f => !uploaded.find(u => u.fileName === f.fileName) &&
           !failed.find(ff => ff.fileName === f.fileName)
    );
    for (const f of notYetAttempted) {
      failed.push({ fileName: f.fileName, error });
    }
    console.error('[WaMS] SFTP connection error:', connErr);
  } finally {
    if (sftp) {
      await sftp.end().catch(() => { /* ignore disconnect errors */ });
    }
  }

  return {
    success: failed.length === 0,
    uploaded,
    failed,
  };
}

// =============================================================================
// Connection test (for admin/diagnostics)
// =============================================================================

export async function testWaMSConnection(
  customerId: number,
): Promise<{ success: boolean; message: string }> {
  let creds: WaMSCredentials;
  try {
    creds = await getWaMSCredentials(customerId);
  } catch (err) {
    return { success: false, message: String(err) };
  }

  let sftp: SftpClient | null = null;
  try {
    sftp = await createSftpClient(creds);
    await sftp.list('/');
    return {
      success: true,
      message: `Connected to ${creds.host}:${creds.port} as ${creds.username}`,
    };
  } catch (err) {
    return { success: false, message: `Connection failed: ${err}` };
  } finally {
    if (sftp) await sftp.end().catch(() => { /* ignore */ });
  }
}
