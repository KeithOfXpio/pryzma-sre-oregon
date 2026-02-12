// EHR Integration API - Authentication Helper
// Validates API keys for /api/v1/* endpoints (per-CSB authentication)

import { ehrApiKeyQueries } from './db';

export interface AuthResult {
  valid: boolean;
  agencyCode?: string;
  apiKeyId?: number;
  csbName?: string;
  error?: string;
}

/**
 * Validate an EHR API key from the request.
 * Checks the X-API-Key header first, falls back to api_key in the request body.
 */
export async function validateApiKey(request: Request, bodyApiKey?: string): Promise<AuthResult> {
  const apiKey = request.headers.get('X-API-Key') || bodyApiKey;

  if (!apiKey) {
    return { valid: false, error: 'X-API-Key header is required' };
  }

  try {
    const key = await ehrApiKeyQueries.getByApiKey(apiKey);

    if (!key) {
      return { valid: false, error: 'Invalid or disabled API key' };
    }

    // Update last_used_at (fire-and-forget, don't block the response)
    ehrApiKeyQueries.updateLastUsed(key.id).catch(() => {});

    return {
      valid: true,
      agencyCode: key.agency_code,
      apiKeyId: key.id,
      csbName: key.csb_name,
    };
  } catch (error) {
    console.error('EHR auth error:', error);
    return { valid: false, error: 'Authentication service unavailable' };
  }
}
