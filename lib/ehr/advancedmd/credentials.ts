// AdvancedMD credential management — pure logic for setting and testing
// per-provider AMD API credentials.
//
// Per PORTING.md: framework-agnostic. No NextRequest/NextResponse here.
// Route handlers in app/api/admin/amd/* are thin shells that call these.
//
// Storage shape: provider.config_json holds:
//   {
//     amd_office_key: string        // 4-char AMD office code
//     amd_username: string
//     amd_password: string          // AES-256-GCM encrypted; AMD_ENCRYPTION_KEY env required
//     amd_appname: string           // "PryzmaSRE" by default
//     amd_test_mode: boolean        // explicit opt-in to test client; defaults to true if no office_key
//     amd_first_sync_window_days?: number  // cap initial sync date range (default 30)
//   }

import { providerQueries } from '@/lib/db';
import * as amdClient from './client';

export interface AmdCredentialsInput {
  providerId: number;
  officeKey: string;
  username: string;
  password: string;
  appname?: string;
  firstSyncWindowDays?: number;
}

export interface SetCredentialsResult {
  ok: boolean;
  providerId: number;
  facilityId: string;
  testModeOff: boolean;
  message: string;
}

/**
 * Encrypt the password and persist all four AMD config values into the
 * provider's config_json. Auto-disables test mode (since real creds are now
 * present). Does NOT verify the credentials work — call testConnection() for
 * that. Separating set + verify lets operators set creds first, then run a
 * deliberate test call without timing-coupling the two.
 */
export async function setCredentials(input: AmdCredentialsInput): Promise<SetCredentialsResult> {
  const provider = await providerQueries.getById(input.providerId);
  if (!provider) {
    return { ok: false, providerId: input.providerId, facilityId: '', testModeOff: false, message: `Provider ${input.providerId} not found` };
  }
  if (provider.ehr_system !== 'AdvancedMD') {
    return { ok: false, providerId: input.providerId, facilityId: provider.facility_id, testModeOff: false, message: `Provider ${input.providerId} is ${provider.ehr_system}, not AdvancedMD` };
  }
  if (!input.officeKey || !input.username || !input.password) {
    return { ok: false, providerId: input.providerId, facilityId: provider.facility_id, testModeOff: false, message: 'office_key, username, and password are all required' };
  }

  let encrypted: string;
  try {
    encrypted = amdClient.encryptPassword(input.password);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, providerId: input.providerId, facilityId: provider.facility_id, testModeOff: false, message: `Encryption failed: ${msg}` };
  }

  await providerQueries.updateConfigJson(provider.id, {
    amd_office_key: input.officeKey,
    amd_username: input.username,
    amd_password: encrypted,
    amd_appname: input.appname || 'PryzmaSRE',
    amd_test_mode: false,
    amd_first_sync_window_days: input.firstSyncWindowDays ?? 30,
  });

  return {
    ok: true,
    providerId: provider.id,
    facilityId: provider.facility_id,
    testModeOff: true,
    message: `Live AMD credentials set for ${provider.agency_name} (${provider.facility_id}). Test mode disabled. Run /api/admin/amd/test-connection to verify.`,
  };
}

export interface TestConnectionResult {
  ok: boolean;
  providerId: number;
  facilityId: string;
  testMode: boolean;
  webserverUrl?: string;
  tokenExpiresAt?: string;
  message: string;
}

/**
 * Attempt an AMD login using the stored credentials and report the result.
 * Doesn't fetch any patient data, doesn't write anything — just login + cache
 * the token. Idempotent.
 *
 * If the provider is in test mode, returns testMode:true without attempting a
 * real login (test client doesn't have a real auth flow).
 */
export async function testConnection(providerId: number): Promise<TestConnectionResult> {
  const provider = await providerQueries.getById(providerId);
  if (!provider) {
    return { ok: false, providerId, facilityId: '', testMode: false, message: `Provider ${providerId} not found` };
  }
  if (provider.ehr_system !== 'AdvancedMD') {
    return { ok: false, providerId, facilityId: provider.facility_id, testMode: false, message: `Provider is ${provider.ehr_system}, not AdvancedMD` };
  }

  const config = provider.config_json || {};
  const isTestMode = config.amd_test_mode || !config.amd_office_key;

  if (isTestMode) {
    return {
      ok: true,
      providerId: provider.id,
      facilityId: provider.facility_id,
      testMode: true,
      message: 'Provider is in TEST MODE. Set live credentials via /api/admin/amd/credentials to enable real AMD calls.',
    };
  }

  if (!config.amd_username || !config.amd_password) {
    return {
      ok: false,
      providerId: provider.id,
      facilityId: provider.facility_id,
      testMode: false,
      message: 'amd_office_key is set but amd_username or amd_password is missing. Set credentials again.',
    };
  }

  try {
    const password = amdClient.decryptPassword(config.amd_password);
    const auth = await amdClient.login({
      officeKey: config.amd_office_key,
      username: config.amd_username,
      password,
      appname: config.amd_appname || 'PryzmaSRE',
    });
    return {
      ok: true,
      providerId: provider.id,
      facilityId: provider.facility_id,
      testMode: false,
      webserverUrl: auth.webserverUrl,
      tokenExpiresAt: auth.expiresAt.toISOString(),
      message: `Live AMD login OK. Token valid until ${auth.expiresAt.toISOString()}.`,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      providerId: provider.id,
      facilityId: provider.facility_id,
      testMode: false,
      message: `AMD login failed: ${msg}`,
    };
  }
}

/**
 * For status display — returns whether each piece of credentials is set
 * without leaking the actual values. Safe to expose in UI.
 */
export interface CredentialStatus {
  providerId: number;
  facilityId: string;
  hasOfficeKey: boolean;
  hasUsername: boolean;
  hasPassword: boolean;
  appname: string;
  testMode: boolean;
  firstSyncWindowDays: number;
  lastSyncAt: string | null;
}

export async function getCredentialStatus(providerId: number): Promise<CredentialStatus | null> {
  const provider = await providerQueries.getById(providerId);
  if (!provider || provider.ehr_system !== 'AdvancedMD') return null;
  const config = provider.config_json || {};
  return {
    providerId: provider.id,
    facilityId: provider.facility_id,
    hasOfficeKey: !!config.amd_office_key,
    hasUsername: !!config.amd_username,
    hasPassword: !!config.amd_password,
    appname: config.amd_appname || 'PryzmaSRE',
    testMode: !!config.amd_test_mode || !config.amd_office_key,
    firstSyncWindowDays: typeof config.amd_first_sync_window_days === 'number' ? config.amd_first_sync_window_days : 30,
    lastSyncAt: config.amd_last_sync_time || null,
  };
}
