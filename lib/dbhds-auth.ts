/**
 * DBHDS API Authentication Client
 *
 * Custom auth flow per DBHDS Connectivity Doc V3 (2025-10-08):
 * - POST to /auth with credentials in HEADERS (not body)
 * - Response: double-nested JSON { body: { body: "{\"idToken\":\"...\",\"accessToken\":\"...\"}" } }
 * - idToken valid 15 min, used as Bearer token for submit endpoint
 * - refreshToken is a static credential rotated every 90 days by DBHDS ops via email
 */

export interface DBHDSAuthConfig {
  authEndpoint: string;
  clientId: string;
  clientSecret: string;
  username: string;
  /** Static credential rotated every 90 days by DBHDS ops team via email. NOT an OAuth refresh token. */
  refreshToken: string;
}

export interface DBHDSTokenResult {
  idToken: string;
  accessToken: string;
  obtainedAt: number;
}

// In-memory cache. Railway runs single Node.js process per service — sufficient for now.
// If horizontal scaling added, move to DB or Redis.
let cachedToken: DBHDSTokenResult | null = null;
const TOKEN_TTL_MS = 13 * 60 * 1000; // 13 min (2 min safety margin on 15 min DBHDS TTL)

export function isTokenValid(): boolean {
  if (!cachedToken) return false;
  return (Date.now() - cachedToken.obtainedAt) < TOKEN_TTL_MS;
}

export function getTokenAge(): { ageDays: number; warning: boolean } | null {
  if (!cachedToken) return null;
  const ageDays = Math.floor((Date.now() - cachedToken.obtainedAt) / (1000 * 60 * 60 * 24));
  return { ageDays, warning: ageDays > 75 };
}

export function clearTokenCache(): void {
  cachedToken = null;
}

/**
 * Get a valid idToken, fetching a new one if cache is expired or empty.
 */
export async function getDBHDSToken(config: DBHDSAuthConfig): Promise<string> {
  if (isTokenValid() && cachedToken) {
    return cachedToken.idToken;
  }
  const result = await refreshDBHDSToken(config);
  return result.idToken;
}

/**
 * Force a fresh token exchange. Updates cache.
 */
export async function refreshDBHDSToken(config: DBHDSAuthConfig): Promise<DBHDSTokenResult> {
  if (!config.authEndpoint) {
    throw new Error('DBHDS auth endpoint not configured (DBHDS_AUTH_ENDPOINT)');
  }
  if (!config.clientId || !config.clientSecret || !config.username || !config.refreshToken) {
    throw new Error('DBHDS auth credentials incomplete — check DBHDS_CLIENT_ID, DBHDS_CLIENT_SECRET, DBHDS_USERNAME, DBHDS_REFRESH_TOKEN');
  }

  const response = await fetch(config.authEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'client_id': config.clientId,
      'client_secret': config.clientSecret,
      'username': config.username,
      'refresh_token': config.refreshToken,
      'User-Agent': 'dbhds-ehr-useragent',
    },
    body: '',
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '(no body)');
    throw new Error(`DBHDS auth failed: HTTP ${response.status} — ${text.slice(0, 500)}`);
  }

  let outer: any;
  try {
    outer = await response.json();
  } catch {
    throw new Error('DBHDS auth returned non-JSON response');
  }

  // DBHDS returns double-nested: { statusCode, body: { statusCode, body: "{\"idToken\":\"...\",\"accessToken\":\"...\"}" } }
  let inner: any;
  try {
    const bodyStr = typeof outer?.body?.body === 'string' ? outer.body.body : JSON.stringify(outer?.body?.body);
    inner = JSON.parse(bodyStr);
  } catch {
    throw new Error(`DBHDS auth returned unexpected response shape: ${JSON.stringify(outer).slice(0, 500)}`);
  }

  if (!inner.idToken) {
    throw new Error(`DBHDS auth response missing idToken: ${JSON.stringify(outer).slice(0, 500)}`);
  }

  const result: DBHDSTokenResult = {
    idToken: inner.idToken,
    accessToken: inner.accessToken || '',
    obtainedAt: Date.now(),
  };

  cachedToken = result;
  return result;
}

/**
 * DBHDS Cognito JWE refresh tokens end with '\'.
 * Railway and other env var stores strip trailing backslashes.
 */
function ensureTrailingBackslash(token: string): string {
  if (!token) return token;
  if (!token.endsWith('\\')) return token + '\\';
  return token;
}

/**
 * Build auth config from environment variables.
 */
export function getDBHDSAuthConfigFromEnv(): DBHDSAuthConfig {
  return {
    authEndpoint: process.env.DBHDS_AUTH_ENDPOINT || '',
    clientId: process.env.DBHDS_CLIENT_ID || '',
    clientSecret: process.env.DBHDS_CLIENT_SECRET || '',
    username: process.env.DBHDS_USERNAME || process.env.DBHDS_USER || '',
    // DBHDS Cognito refresh tokens end with '\' which Railway strips.
    // Strip newlines/spaces from Railway line-wrapping, then ensure trailing backslash.
    refreshToken: ensureTrailingBackslash((process.env.DBHDS_REFRESH_TOKEN || '').replace(/[\r\n\s]/g, '')),
  };
}
