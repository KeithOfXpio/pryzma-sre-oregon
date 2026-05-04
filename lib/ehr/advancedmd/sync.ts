// AdvancedMD Sync Orchestrator
// Coordinates pull -> map -> ingest cycle for AMD provider data

import { providerQueries } from '@/lib/db';
import * as amdClient from './client';
import { mapPatientToCpd, mapProblemsToBhd, mapToAdd, determineTreatmentType, deriveClientTxStatus } from './mapper';

// ============================================
// Types
// ============================================

export interface SyncError {
  patientId: string;
  step: string;
  message: string;
}

export interface SyncResult {
  providerId: number;
  facilityId: string;
  startedAt: Date;
  completedAt: Date;
  patientsFound: number;
  patientsSynced: number;
  patientsSkipped: number;
  errors: SyncError[];
  newServerTime: string;
}

// ============================================
// Sync Provider
// ============================================

/**
 * Sync a single AdvancedMD provider.
 * Pulls updated patients from AMD, maps to ROADS segments, POSTs to /api/v1/extract.
 * @param providerId - Database ID of the provider
 * @param singlePatientId - Optional: sync only this patient (for manual/debug use)
 */
export class SyncInProgressError extends Error {
  constructor(public providerId: number, public startedAt: string | null) {
    super(`Sync already in progress for provider ${providerId} (started ${startedAt || 'unknown'})`);
    this.name = 'SyncInProgressError';
  }
}

export async function syncProvider(providerId: number, singlePatientId?: string): Promise<SyncResult> {
  const startedAt = new Date();
  const errors: SyncError[] = [];
  let patientsSynced = 0;
  let patientsSkipped = 0;

  // 1. Load provider
  const provider = await providerQueries.getById(providerId);
  if (!provider) throw new Error(`Provider ${providerId} not found`);
  if (provider.ehr_system !== 'AdvancedMD') throw new Error(`Provider ${providerId} is not AdvancedMD`);

  // 1a. Acquire concurrent-sync lock. Prevents two cron jobs (or a cron + manual
  // trigger) from overlapping and causing duplicate AMD calls / racing extracts.
  // Stale locks (>30min, e.g. from a crashed prior run) are auto-acquired.
  const acquired = await providerQueries.acquireSyncLock(provider.id);
  if (!acquired) {
    const existingStart = provider.config_json?.amd_sync_started_at || null;
    throw new SyncInProgressError(provider.id, existingStart);
  }

  try {
  const config = provider.config_json || {};
  const isTestMode = config.amd_test_mode || !config.amd_office_key;

  // 2. Get client (test or real)
  let client: ReturnType<typeof amdClient.createTestClient>;
  if (isTestMode) {
    client = amdClient.createTestClient();
  } else {
    const creds: amdClient.AmdCredentials = {
      officeKey: config.amd_office_key,
      username: config.amd_username,
      password: amdClient.decryptPassword(config.amd_password),
      appname: config.amd_appname || 'PryzmaSRE',
    };
    const auth = await amdClient.login(creds);
    // Wrap real client methods with the auth token
    client = {
      login: async () => auth,
      getUpdatedPatients: (dc: string) => amdClient.getUpdatedPatients(auth, dc),
      getDemographics: (pid: string) => amdClient.getDemographics(auth, pid),
      getEhrProblems: (pid: string) => amdClient.getEhrProblems(auth, pid),
      getEhrMedications: (pid: string) => amdClient.getEhrMedications(auth, pid),
      getEhrNotes: (pid: string) => amdClient.getEhrNotes(auth, pid),
    };
  }

  // 3. Pull updated patients
  // First-sync safety net: when there's no amd_last_sync_time yet (brand-new
  // provider connection), cap the lookback to amd_first_sync_window_days
  // (default 30) instead of the prior "since 2020" fallback. Most new AMD
  // customer builds have no historical data, but if they do (e.g. backfilled
  // from another EHR), this prevents an unbounded first sync.
  let lastSync: string;
  if (config.amd_last_sync_time) {
    lastSync = config.amd_last_sync_time;
  } else {
    const windowDays = typeof config.amd_first_sync_window_days === 'number' ? config.amd_first_sync_window_days : 30;
    const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
    lastSync = since.toISOString();
  }
  const { patients, servertime } = await client.getUpdatedPatients(lastSync);

  const toSync = singlePatientId
    ? patients.filter(p => p.id === singlePatientId)
    : patients.filter(p => p.updatestatus !== 'D');

  // 4. For each patient: pull details -> map -> ingest
  for (const patient of toSync) {
    try {
      // Pull full demographics
      const demographics = await client.getDemographics(patient.id);
      const problems = await client.getEhrProblems(patient.id);
      const medications = await client.getEhrMedications(patient.id);
      const notes = await client.getEhrNotes(patient.id);

      // Map to ROADS segments
      const cpd = mapPatientToCpd(demographics, provider.facility_id);
      const bhd = mapProblemsToBhd(problems, notes, demographics.insurancelist);
      const add = mapToAdd(notes, medications);
      const treatmentType = determineTreatmentType(bhd, add);

      // CPD field 27 (client_tx_status) is patient-level, derived across all
      // programs the patient is enrolled in. For co-occurring patients,
      // closing one program (e.g. SUD) doesn't discharge them — they're still
      // in BH. The helper handles this by only marking 03 when every admitted
      // program has a discharge date.
      cpd.client_tx_status = deriveClientTxStatus(
        bhd?.bh_date_of_admission ?? null,
        null,                             // BHD payload doesn't expose discharge yet
        (add as any)?.sud_admission_date ?? null,
        (add as any)?.sud_discharge_date ?? null,
      );

      // Assemble payload
      const payload: Record<string, unknown> = {
        treatment_type: treatmentType,
        cpd,
        // EHR identity tracking — let Pryzma detect AMD merges/splits by
        // comparing these IDs against what was previously stored. Pryzma
        // doesn't reject on mismatch (the EHR still owns its IDs) but logs
        // an identity-class intake_error so an operator can verify before
        // bad data flows through.
        external_ids: {
          amd_patient_id: patient.id,
          amd_chartnumber: demographics.chartnumber || null,
        },
      };
      if (bhd) payload.bhd = bhd;
      if (add) payload.add = add;

      // POST to extract endpoint (internal)
      const apiKey = await getProviderApiKey(provider.id, provider.facility_id);
      const res = await fetch(`${getBaseUrl()}/api/v1/extract`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiKey,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.status === 'accepted') {
        patientsSynced++;
      } else {
        errors.push({ patientId: patient.id, step: 'extract', message: data.message || `HTTP ${res.status}` });
        patientsSkipped++;
      }
    } catch (err) {
      errors.push({
        patientId: patient.id,
        step: 'sync',
        message: err instanceof Error ? err.message : String(err),
      });
      patientsSkipped++;
    }
  }

  // 5. Update last sync time
  if (servertime) {
    await providerQueries.updateConfigJson(provider.id, { amd_last_sync_time: servertime });
  }

  return {
    providerId: provider.id,
    facilityId: provider.facility_id,
    startedAt,
    completedAt: new Date(),
    patientsFound: patients.length,
    patientsSynced,
    patientsSkipped,
    errors,
    newServerTime: servertime,
  };
  } finally {
    // Always release the lock — including on errors. The next sync (cron or
    // manual) needs to be able to acquire it.
    await providerQueries.releaseSyncLock(provider.id);
  }
}

// ============================================
// Sync All Providers
// ============================================

/**
 * Sync all active AdvancedMD providers sequentially.
 * Used by scheduled cron jobs.
 */
export async function syncAllProviders(): Promise<SyncResult[]> {
  const providers = await providerQueries.getByEhrSystem('AdvancedMD');
  const results: SyncResult[] = [];
  for (const provider of providers) {
    try {
      const result = await syncProvider(provider.id);
      results.push(result);
    } catch (err) {
      results.push({
        providerId: provider.id,
        facilityId: provider.facility_id,
        startedAt: new Date(),
        completedAt: new Date(),
        patientsFound: 0,
        patientsSynced: 0,
        patientsSkipped: 0,
        errors: [{ patientId: '', step: 'login', message: err instanceof Error ? err.message : String(err) }],
        newServerTime: '',
      });
    }
  }
  return results;
}

// ============================================
// Helpers
// ============================================

async function getProviderApiKey(providerId: number, facilityId: string): Promise<string> {
  const { ehrApiKeyQueries } = await import('@/lib/db');
  // Look up by API key associated with this provider's facility
  // The ehrApiKeyQueries.getByApiKey expects the key itself, so we need a different approach:
  // Query for keys by facility_id using a direct query
  const { query } = await import('@/lib/db');
  const result = await query(
    'SELECT api_key FROM ehr_api_keys WHERE provider_id = $1 AND enabled = true LIMIT 1',
    [providerId]
  );
  if (result.rows.length > 0) return result.rows[0].api_key;

  // Fallback: look up by facility
  const result2 = await query(
    'SELECT api_key FROM ehr_api_keys WHERE facility_id = $1 AND enabled = true LIMIT 1',
    [facilityId]
  );
  if (result2.rows.length > 0) return result2.rows[0].api_key;

  throw new Error(`No API key found for provider ${providerId}`);
}

function getBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_BASE_URL) return process.env.NEXT_PUBLIC_BASE_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return 'http://localhost:3000';
}
