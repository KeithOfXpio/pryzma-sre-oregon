// ROADS SFTP Client
// Handles file upload to OHA ROADS SFTP server and results.xml retrieval
//
// Certification files must be prefixed with "CERT"
// Production files: STATUS or SERVICE prefix
//
// After upload, OHA generates a results.xml file available via SFTP and Portal

import SftpClient from 'ssh2-sftp-client';

export interface SFTPConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  uploadDir: string;     // Directory to upload STATUS/SERVICE files
  resultsDir: string;    // Directory where results.xml appears
}

function getSFTPConfig(): SFTPConfig {
  const host = process.env.ROADS_SFTP_HOST;
  const username = process.env.ROADS_SFTP_USERNAME;
  const password = process.env.ROADS_SFTP_PASSWORD;

  if (!host || !username || !password) {
    throw new Error('ROADS SFTP credentials not configured. Set ROADS_SFTP_HOST, ROADS_SFTP_USERNAME, ROADS_SFTP_PASSWORD');
  }

  return {
    host,
    port: parseInt(process.env.ROADS_SFTP_PORT || '22', 10),
    username,
    password,
    uploadDir: process.env.ROADS_SFTP_UPLOAD_DIR || '/upload',
    resultsDir: process.env.ROADS_SFTP_RESULTS_DIR || '/results',
  };
}

/**
 * Upload a ROADS file (STATUS or SERVICE) to OHA SFTP.
 */
export async function uploadFile(
  fileName: string,
  content: string
): Promise<{ success: boolean; remotePath: string; error?: string }> {
  const config = getSFTPConfig();
  const sftp = new SftpClient();
  const remotePath = `${config.uploadDir}/${fileName}`;

  try {
    await sftp.connect({
      host: config.host,
      port: config.port,
      username: config.username,
      password: config.password,
    });

    const buffer = Buffer.from(content, 'utf-8');
    await sftp.put(buffer, remotePath);

    return { success: true, remotePath };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown SFTP error';
    console.error('SFTP upload error:', message);
    return { success: false, remotePath, error: message };
  } finally {
    await sftp.end();
  }
}

/**
 * List results files available on the SFTP server.
 */
export async function listResultsFiles(): Promise<string[]> {
  const config = getSFTPConfig();
  const sftp = new SftpClient();

  try {
    await sftp.connect({
      host: config.host,
      port: config.port,
      username: config.username,
      password: config.password,
    });

    const listing = await sftp.list(config.resultsDir);
    return listing
      .filter(f => f.name.endsWith('.xml'))
      .map(f => f.name);
  } catch (error) {
    console.error('SFTP list error:', error);
    return [];
  } finally {
    await sftp.end();
  }
}

/**
 * Download a results.xml file from OHA SFTP.
 */
export async function downloadResultsFile(fileName: string): Promise<string | null> {
  const config = getSFTPConfig();
  const sftp = new SftpClient();
  const remotePath = `${config.resultsDir}/${fileName}`;

  try {
    await sftp.connect({
      host: config.host,
      port: config.port,
      username: config.username,
      password: config.password,
    });

    const buffer = await sftp.get(remotePath);
    if (Buffer.isBuffer(buffer)) {
      return buffer.toString('utf-8');
    }
    return null;
  } catch (error) {
    console.error('SFTP download error:', error);
    return null;
  } finally {
    await sftp.end();
  }
}

/**
 * Test SFTP connectivity.
 */
export async function testConnection(): Promise<{ connected: boolean; error?: string }> {
  const config = getSFTPConfig();
  const sftp = new SftpClient();

  try {
    await sftp.connect({
      host: config.host,
      port: config.port,
      username: config.username,
      password: config.password,
    });

    // Try listing the upload directory to verify access
    await sftp.list(config.uploadDir);

    return { connected: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown connection error';
    return { connected: false, error: message };
  } finally {
    await sftp.end();
  }
}
