/**
 * EHR API Key Authentication
 *
 * Validates X-API-Key header (or body api_key field) against the ehr_api_keys table.
 * Used by /api/v1/extract, /api/v1/status, and any future EHR integration endpoints.
 */

import { queryOne, execute } from '@/lib/db';

interface AuthResult {
  valid: boolean;
  agencyCode?: string;
  apiKeyId?: number;
  error?: string;
}

export async function validateApiKey(
  request: Request,
  bodyApiKey?: string
): Promise<AuthResult> {
  // Check header first, fall back to body field
  const apiKey = request.headers.get('X-API-Key') || bodyApiKey;

  if (!apiKey) {
    return { valid: false, error: 'X-API-Key header is required' };
  }

  try {
    const key = await queryOne<{
      id: number;
      api_key: string;
      agency_code: string;
      csb_name: string;
      ehr_system: string | null;
      enabled: boolean;
    }>(
      'SELECT id, api_key, agency_code, csb_name, ehr_system, enabled FROM ehr_api_keys WHERE api_key = $1',
      [apiKey]
    );

    if (!key) {
      return { valid: false, error: 'Invalid API key' };
    }

    if (!key.enabled) {
      return { valid: false, error: 'API key is disabled' };
    }

    // Update last_used_at (fire-and-forget)
    execute('UPDATE ehr_api_keys SET last_used_at = NOW() WHERE id = $1', [key.id]).catch(() => {});

    return {
      valid: true,
      agencyCode: key.agency_code,
      apiKeyId: key.id,
    };
  } catch (err) {
    console.error('EHR auth error:', err);
    return { valid: false, error: 'Authentication service error' };
  }
}
