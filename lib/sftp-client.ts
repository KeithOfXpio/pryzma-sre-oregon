// Pryzma SRE - SFTP Client
// Drops fix files to configured SFTP location for clinician access

import SftpClient from 'ssh2-sftp-client';
import fs from 'fs';
import path from 'path';

// Configuration from environment
const SFTP_CONFIG = {
  host: process.env.SFTP_HOST || '',
  port: parseInt(process.env.SFTP_PORT || '22', 10),
  username: process.env.SFTP_USER || '',
  password: process.env.SFTP_PASSWORD,
  privateKey: process.env.SFTP_KEY_PATH
    ? fs.existsSync(process.env.SFTP_KEY_PATH)
      ? fs.readFileSync(process.env.SFTP_KEY_PATH)
      : undefined
    : undefined,
  passphrase: process.env.SFTP_KEY_PASSPHRASE,
};

const SFTP_DROP_PATH = process.env.SFTP_DROP_PATH || '/incoming/fix-files/';
const SFTP_ENABLED = process.env.SFTP_ENABLED === 'true';

export interface SftpUploadResult {
  success: boolean;
  remotePath?: string;
  fileSize?: number;
  error?: string;
}

export interface SftpListResult {
  success: boolean;
  files?: Array<{
    name: string;
    size: number;
    modifiedAt: Date;
    isDirectory: boolean;
  }>;
  error?: string;
}

/**
 * Check if SFTP is properly configured
 */
export function isSftpConfigured(): boolean {
  return SFTP_ENABLED && !!SFTP_CONFIG.host && !!SFTP_CONFIG.username;
}

/**
 * Create SFTP client with configured connection
 */
async function createClient(): Promise<SftpClient> {
  const sftp = new SftpClient();

  if (!SFTP_CONFIG.host) {
    throw new Error('SFTP_HOST not configured');
  }

  if (!SFTP_CONFIG.username) {
    throw new Error('SFTP_USER not configured');
  }

  if (!SFTP_CONFIG.password && !SFTP_CONFIG.privateKey) {
    throw new Error('SFTP_PASSWORD or SFTP_KEY_PATH must be configured');
  }

  await sftp.connect({
    host: SFTP_CONFIG.host,
    port: SFTP_CONFIG.port,
    username: SFTP_CONFIG.username,
    password: SFTP_CONFIG.password,
    privateKey: SFTP_CONFIG.privateKey,
    passphrase: SFTP_CONFIG.passphrase,
    readyTimeout: 10000,
    retries: 2,
    retry_minTimeout: 2000,
  });

  return sftp;
}

/**
 * Upload a fix file to the SFTP server
 */
export async function uploadFixFile(localFilePath: string, remoteFileName?: string): Promise<SftpUploadResult> {
  if (!isSftpConfigured()) {
    return {
      success: false,
      error: 'SFTP not configured. Set SFTP_ENABLED=true and configure SFTP_HOST, SFTP_USER, and credentials.',
    };
  }

  if (!fs.existsSync(localFilePath)) {
    return {
      success: false,
      error: `Local file not found: ${localFilePath}`,
    };
  }

  let sftp: SftpClient | null = null;

  try {
    sftp = await createClient();

    // Ensure remote directory exists
    const remoteDirExists = await sftp.exists(SFTP_DROP_PATH);
    if (!remoteDirExists) {
      await sftp.mkdir(SFTP_DROP_PATH, true);
      console.log(`Created remote directory: ${SFTP_DROP_PATH}`);
    }

    // Build remote path
    const fileName = remoteFileName || path.basename(localFilePath);
    const remotePath = path.posix.join(SFTP_DROP_PATH, fileName);

    // Get file size
    const stats = fs.statSync(localFilePath);

    // Upload file
    await sftp.put(localFilePath, remotePath);

    console.log(`SFTP upload successful: ${remotePath} (${stats.size} bytes)`);

    return {
      success: true,
      remotePath,
      fileSize: stats.size,
    };
  } catch (error) {
    console.error('SFTP upload error:', error);
    return {
      success: false,
      error: String(error),
    };
  } finally {
    if (sftp) {
      await sftp.end();
    }
  }
}

/**
 * List files in the SFTP drop directory
 */
export async function listFixFiles(): Promise<SftpListResult> {
  if (!isSftpConfigured()) {
    return {
      success: false,
      error: 'SFTP not configured',
    };
  }

  let sftp: SftpClient | null = null;

  try {
    sftp = await createClient();

    const exists = await sftp.exists(SFTP_DROP_PATH);
    if (!exists) {
      return {
        success: true,
        files: [],
      };
    }

    const list = await sftp.list(SFTP_DROP_PATH);

    const files = list.map(item => ({
      name: item.name,
      size: item.size,
      modifiedAt: new Date(item.modifyTime),
      isDirectory: item.type === 'd',
    }));

    // Sort by modification time (newest first)
    files.sort((a, b) => b.modifiedAt.getTime() - a.modifiedAt.getTime());

    return {
      success: true,
      files,
    };
  } catch (error) {
    console.error('SFTP list error:', error);
    return {
      success: false,
      error: String(error),
    };
  } finally {
    if (sftp) {
      await sftp.end();
    }
  }
}

/**
 * Download a fix file from the SFTP server (for processing corrections)
 */
export async function downloadFixFile(remoteFileName: string, localDestination: string): Promise<SftpUploadResult> {
  if (!isSftpConfigured()) {
    return {
      success: false,
      error: 'SFTP not configured',
    };
  }

  let sftp: SftpClient | null = null;

  try {
    sftp = await createClient();

    const remotePath = path.posix.join(SFTP_DROP_PATH, remoteFileName);

    // Check if file exists
    const exists = await sftp.exists(remotePath);
    if (!exists) {
      return {
        success: false,
        error: `Remote file not found: ${remotePath}`,
      };
    }

    // Ensure local directory exists
    const localDir = path.dirname(localDestination);
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }

    // Download file
    await sftp.get(remotePath, localDestination);

    const stats = fs.statSync(localDestination);

    console.log(`SFTP download successful: ${remotePath} -> ${localDestination} (${stats.size} bytes)`);

    return {
      success: true,
      remotePath,
      fileSize: stats.size,
    };
  } catch (error) {
    console.error('SFTP download error:', error);
    return {
      success: false,
      error: String(error),
    };
  } finally {
    if (sftp) {
      await sftp.end();
    }
  }
}

/**
 * Delete a processed fix file from the SFTP server
 */
export async function deleteFixFile(remoteFileName: string): Promise<{ success: boolean; error?: string }> {
  if (!isSftpConfigured()) {
    return {
      success: false,
      error: 'SFTP not configured',
    };
  }

  let sftp: SftpClient | null = null;

  try {
    sftp = await createClient();

    const remotePath = path.posix.join(SFTP_DROP_PATH, remoteFileName);

    // Check if file exists
    const exists = await sftp.exists(remotePath);
    if (!exists) {
      return {
        success: true, // Already deleted or never existed
      };
    }

    // Delete file
    await sftp.delete(remotePath);

    console.log(`SFTP delete successful: ${remotePath}`);

    return { success: true };
  } catch (error) {
    console.error('SFTP delete error:', error);
    return {
      success: false,
      error: String(error),
    };
  } finally {
    if (sftp) {
      await sftp.end();
    }
  }
}

/**
 * Test SFTP connection
 */
export async function testConnection(): Promise<{ success: boolean; message: string }> {
  if (!isSftpConfigured()) {
    return {
      success: false,
      message: 'SFTP not configured. Set SFTP_ENABLED=true and configure SFTP_HOST, SFTP_USER, and credentials.',
    };
  }

  let sftp: SftpClient | null = null;

  try {
    sftp = await createClient();

    // Try to list the root directory
    await sftp.list('/');

    return {
      success: true,
      message: `Connected to ${SFTP_CONFIG.host}:${SFTP_CONFIG.port} as ${SFTP_CONFIG.username}`,
    };
  } catch (error) {
    return {
      success: false,
      message: `Connection failed: ${error}`,
    };
  } finally {
    if (sftp) {
      await sftp.end();
    }
  }
}
