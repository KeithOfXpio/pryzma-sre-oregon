/**
 * NextGen Enterprise API — OAuth2/GSA Token Management
 *
 * Handles authentication for Pryzma's scheduled pulls from the
 * NextGen Enterprise API (800+ REST routes).
 *
 * Two auth modes:
 *   GSA (Global Service Account) — backend automation, no user session.
 *     Uses OAuth2 Client Credentials flow. This is what the scheduled
 *     job uses to pull demographics, encounters, diagnoses, etc.
 *
 *   EAL (External Application Launch) — clinician SMART launch from
 *     inside NextGen EHR. Uses OAuth2 Authorization Code flow.
 *     This is for when clinicians launch Pryzma to review fix files.
 *
 * Environment variables:
 *   NEXTGEN_CLIENT_ID          — OAuth2 client ID (from NextGen developer portal)
 *   NEXTGEN_CLIENT_SECRET      — OAuth2 client secret
 *   NEXTGEN_TOKEN_URL          — Token endpoint (e.g., https://nge-api.nextgen.com/nge-api/token)
 *   NEXTGEN_API_BASE_URL       — API base URL (e.g., https://nge-api.nextgen.com/nge-api/api)
 *   NEXTGEN_AUTHORIZE_URL      — Authorization endpoint (for EAL flow)
 *   NEXTGEN_OAUTH_CALLBACK_URL — OAuth callback URL (for EAL flow)
 *   NEXTGEN_ENVIRONMENT        — 'sandbox' or 'production'
 */

// ── Config ──

const NEXTGEN_CLIENT_ID = process.env.NEXTGEN_CLIENT_ID || '';
const NEXTGEN_CLIENT_SECRET = process.env.NEXTGEN_CLIENT_SECRET || '';
const NEXTGEN_TOKEN_URL = process.env.NEXTGEN_TOKEN_URL || '';
const NEXTGEN_API_BASE_URL = process.env.NEXTGEN_API_BASE_URL || '';
const NEXTGEN_AUTHORIZE_URL = process.env.NEXTGEN_AUTHORIZE_URL || '';
const NEXTGEN_OAUTH_CALLBACK_URL = process.env.NEXTGEN_OAUTH_CALLBACK_URL || '';
const NEXTGEN_ENVIRONMENT = process.env.NEXTGEN_ENVIRONMENT || 'sandbox';

// ── Token cache ──

interface TokenCache {
  access_token: string;
  token_type: string;
  expires_at: number; // epoch ms
  scope?: string;
}

let gsaTokenCache: TokenCache | null = null;

// ── Public API ──

export function isNextGenApiConfigured(): boolean {
  return !!(NEXTGEN_CLIENT_ID && NEXTGEN_CLIENT_SECRET && NEXTGEN_TOKEN_URL && NEXTGEN_API_BASE_URL);
}

export function getNextGenEnvironment(): string {
  return NEXTGEN_ENVIRONMENT;
}

export function getNextGenApiBaseUrl(): string {
  return NEXTGEN_API_BASE_URL;
}

/**
 * Get a valid GSA access token (Client Credentials flow).
 * Caches the token and refreshes 60 seconds before expiry.
 */
export async function getGsaToken(): Promise<string> {
  if (!isNextGenApiConfigured()) {
    throw new Error('NextGen Enterprise API is not configured. Set NEXTGEN_CLIENT_ID, NEXTGEN_CLIENT_SECRET, NEXTGEN_TOKEN_URL, and NEXTGEN_API_BASE_URL.');
  }

  // Return cached token if still valid (with 60s buffer)
  if (gsaTokenCache && Date.now() < gsaTokenCache.expires_at - 60_000) {
    return gsaTokenCache.access_token;
  }

  // Request new token
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: NEXTGEN_CLIENT_ID,
    client_secret: NEXTGEN_CLIENT_SECRET,
  });

  const response = await fetch(NEXTGEN_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`NextGen GSA token request failed (${response.status}): ${errorText}`);
  }

  const data = await response.json();

  if (!data.access_token) {
    throw new Error('NextGen GSA token response missing access_token');
  }

  // Cache with expiry (default 3600s if not specified)
  const expiresIn = data.expires_in || 3600;
  gsaTokenCache = {
    access_token: data.access_token,
    token_type: data.token_type || 'Bearer',
    expires_at: Date.now() + expiresIn * 1000,
    scope: data.scope,
  };

  return gsaTokenCache.access_token;
}

/**
 * Make an authenticated GET request to the NextGen Enterprise API.
 */
export async function nextgenApiGet<T = any>(path: string): Promise<T> {
  const token = await getGsaToken();
  const url = `${NEXTGEN_API_BASE_URL}${path}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/json',
    },
  });

  if (response.status === 401) {
    // Token may have been revoked — clear cache and retry once
    gsaTokenCache = null;
    const retryToken = await getGsaToken();
    const retryResponse = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${retryToken}`,
        'Accept': 'application/json',
      },
    });
    if (!retryResponse.ok) {
      throw new Error(`NextGen API GET ${path} failed after retry (${retryResponse.status})`);
    }
    return retryResponse.json();
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`NextGen API GET ${path} failed (${response.status}): ${errorText}`);
  }

  return response.json();
}

/**
 * Clear the cached GSA token (e.g., after credential rotation).
 */
export function clearGsaTokenCache(): void {
  gsaTokenCache = null;
}

// ── EAL (External Application Launch) helpers ──

/**
 * Build the OAuth2 Authorization URL for EAL (SMART launch).
 * Clinicians clicking "Launch Pryzma" in NextGen are redirected here.
 */
export function buildEalAuthorizationUrl(state: string, launchContext?: string): string {
  if (!NEXTGEN_AUTHORIZE_URL || !NEXTGEN_CLIENT_ID || !NEXTGEN_OAUTH_CALLBACK_URL) {
    throw new Error('NextGen EAL not configured. Set NEXTGEN_AUTHORIZE_URL, NEXTGEN_CLIENT_ID, and NEXTGEN_OAUTH_CALLBACK_URL.');
  }

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: NEXTGEN_CLIENT_ID,
    redirect_uri: NEXTGEN_OAUTH_CALLBACK_URL,
    state,
  });

  if (launchContext) {
    params.set('launch', launchContext);
  }

  return `${NEXTGEN_AUTHORIZE_URL}?${params.toString()}`;
}

/**
 * Exchange an authorization code for tokens (EAL flow).
 */
export async function exchangeEalCode(code: string): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
  patient?: string;
}> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: NEXTGEN_CLIENT_ID,
    client_secret: NEXTGEN_CLIENT_SECRET,
    redirect_uri: NEXTGEN_OAUTH_CALLBACK_URL,
  });

  const response = await fetch(NEXTGEN_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`NextGen EAL token exchange failed (${response.status}): ${errorText}`);
  }

  return response.json();
}
