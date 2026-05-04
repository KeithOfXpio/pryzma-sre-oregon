// AdvancedMD API Client
// Handles authentication (two-step redirect), rate-limited API calls, and test mode
// Reference: AdvancedMD API Documentation October 2025 (924 pages)

import crypto from 'crypto';

// ============================================
// Types
// ============================================

export interface AmdCredentials {
  officeKey: string;
  username: string;
  password: string;  // encrypted in DB, decrypted before use
  appname: string;
}

export interface AmdAuthToken {
  token: string;
  webserverUrl: string;
  officeKey: string;
  expiresAt: Date;
}

export interface AmdPatient {
  id: string;
  updatestatus: 'N' | 'C' | 'D';
  lastname: string;
  firstname: string;
  middlename?: string;
  dob: string;
  sex: string;
  ssn?: string;
  chartnumber?: string;
  maritalstatus?: string;
  languageid?: string;
  ethnicityid?: string;
  races?: string;
  genderidentity?: string;
  genderidentityother?: string;
  insurancelist?: AmdInsurance[];
  referralplanlist?: AmdReferralPlan[];
}

export interface AmdDemographics extends AmdPatient {
  address: {
    zip: string;
    city: string;
    state: string;
    address1: string;
    address2?: string;
    areacode?: string;
  };
  contactinfo: {
    homephone?: string;
    officephone?: string;
    email?: string;
  };
}

export interface AmdInsurance {
  id: string;
  seqnum: string;
  carname: string;
  carcode: string;
  active?: string;
  effectivestartdate?: string;
  effectiveenddate?: string;
}

export interface AmdReferralPlan {
  id: string;
  referraltype: string;
  reason: string;
  byreferringproviderfid?: string;
}

export interface AmdProblem {
  id: string;
  DiagnosisCode: string;
  DiagnosisDescription: string;
  DiagnosisCodeSet: string;
  Status: string;
  ProblemDate: string;
  StatusChangedDate?: string;
}

export interface AmdMedication {
  id: string;
  drugname: string;
  drugstrength?: string;
  doseform?: string;
  frequency?: string;
}

export interface AmdNote {
  id: string;
  templateid: string;
  templatename: string;
  notedatetime: string;
  pages: AmdNotePage[];
}

export interface AmdNotePage {
  id: string;
  pagename: string;
  fields: AmdNoteField[];
}

export interface AmdNoteField {
  id: string;
  fieldname: string;
  value: string;
  ordinal: string;
}

// ============================================
// Password Encryption (AES-256-GCM)
// ============================================

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const KEY_ENV = 'AMD_ENCRYPTION_KEY';

function getEncryptionKey(): Buffer {
  const hex = process.env[KEY_ENV];
  if (!hex) throw new Error(`${KEY_ENV} environment variable is required`);
  return Buffer.from(hex, 'hex');
}

export function encryptPassword(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decryptPassword(stored: string): string {
  const key = getEncryptionKey();
  const [ivHex, authTagHex, ciphertext] = stored.split(':');
  if (!ivHex || !authTagHex || !ciphertext) throw new Error('Invalid encrypted password format');
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(ciphertext, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

// ============================================
// Rate Limiter
// ============================================

type RateTier = 'tier1' | 'tier2' | 'tier3';

const RATE_LIMITS: Record<RateTier, { peak: number; offPeak: number }> = {
  tier1: { peak: 1, offPeak: 60 },
  tier2: { peak: 12, offPeak: 120 },
  tier3: { peak: 24, offPeak: 120 },
};

// Track: officeKey -> tier -> timestamps of calls in current minute
const callLog: Map<string, Map<RateTier, number[]>> = new Map();

function isPeakHours(): boolean {
  // Peak: 6am-6pm Mountain Time, Mon-Fri
  const now = new Date();
  const mtOffset = -7; // MDT (summer) — approximate
  const mtHour = (now.getUTCHours() + 24 + mtOffset) % 24;
  const day = now.getUTCDay();
  return day >= 1 && day <= 5 && mtHour >= 6 && mtHour < 18;
}

export async function waitForSlot(tier: RateTier, officeKey: string): Promise<void> {
  const limit = isPeakHours() ? RATE_LIMITS[tier].peak : RATE_LIMITS[tier].offPeak;
  const now = Date.now();
  const oneMinuteAgo = now - 60_000;

  if (!callLog.has(officeKey)) callLog.set(officeKey, new Map());
  const tierLog = callLog.get(officeKey)!;
  if (!tierLog.has(tier)) tierLog.set(tier, []);

  const timestamps = tierLog.get(tier)!;
  // Prune old entries
  const recent = timestamps.filter(t => t > oneMinuteAgo);
  tierLog.set(tier, recent);

  if (recent.length >= limit) {
    // Wait until oldest call is >1 minute old
    const waitMs = recent[0] + 60_000 - now + 100; // +100ms buffer
    await new Promise(resolve => setTimeout(resolve, waitMs));
  }

  // Record this call
  tierLog.get(tier)!.push(Date.now());
}

// ============================================
// Authentication
// ============================================

const LOGIN_URL = 'https://partnerlogin.advancedmd.com/practicemanager/xmlrpc/processrequest.aspx';
const tokenCache: Map<string, AmdAuthToken> = new Map();
// Stash creds keyed by officeKey so ensureFreshAuth() can re-login without
// needing every call site to thread creds through. The map only lives for the
// process lifetime — no encryption issues since this is RAM only.
const credsCache: Map<string, AmdCredentials> = new Map();
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;  // refresh if <5 min remaining

function buildLoginPayload(creds: AmdCredentials): string {
  return JSON.stringify({
    ppmdmsg: {
      '@action': 'login',
      '@class': 'login',
      '@msgtime': new Date().toLocaleString('en-US'),
      '@username': creds.username,
      '@psw': creds.password,
      '@officecode': creds.officeKey,
      '@appname': creds.appname,
    },
  });
}

export async function login(creds: AmdCredentials): Promise<AmdAuthToken> {
  // Check cache first. Refresh proactively when <5min remain so a long-running
  // sync doesn't have a token expire mid-call (would silently fail remaining
  // patients per the boundary audit).
  const cached = tokenCache.get(creds.officeKey);
  if (cached && cached.expiresAt.getTime() > Date.now() + TOKEN_REFRESH_BUFFER_MS) {
    credsCache.set(creds.officeKey, creds);  // keep latest creds tracked
    return cached;
  }

  // Step 1: Initial login -> get redirect URL
  const body = buildLoginPayload(creds);
  const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };

  const res1 = await fetch(LOGIN_URL, { method: 'POST', headers, body });
  const data1 = await res1.json();

  const webserver = data1?.PPMDResults?.Results?.usercontext?.['@webserver'];
  if (!webserver) {
    throw new Error(`AMD login redirect failed: ${JSON.stringify(data1?.PPMDResults?.Error)}`);
  }

  // Step 2: Re-login at redirected URL
  const redirectUrl = `${webserver}/xmlrpc/processrequest.aspx`;
  const res2 = await fetch(redirectUrl, { method: 'POST', headers, body });
  const data2 = await res2.json();

  const results = data2?.PPMDResults?.Results;
  if (results?.['@success'] !== '1') {
    throw new Error(`AMD login failed at redirect: ${JSON.stringify(data2?.PPMDResults?.Error)}`);
  }

  // Extract token from usercontext text content
  const usercontext = results?.usercontext;
  const token = typeof usercontext === 'string' ? usercontext : usercontext?.['#text'] || '';
  if (!token) throw new Error('AMD login succeeded but no token returned');

  const authToken: AmdAuthToken = {
    token,
    webserverUrl: webserver,
    officeKey: creds.officeKey,
    expiresAt: new Date(Date.now() + 23 * 60 * 60 * 1000), // 23 hours
  };

  tokenCache.set(creds.officeKey, authToken);
  credsCache.set(creds.officeKey, creds);
  return authToken;
}

/**
 * Ensure an auth token has at least TOKEN_REFRESH_BUFFER_MS of life left,
 * re-logging in if not. Call this before any AMD request to avoid mid-sync
 * expiry. Falls back to the (possibly stale) auth if no creds are cached —
 * the request will fail and the caller can surface that.
 */
async function ensureFreshAuth(auth: AmdAuthToken): Promise<AmdAuthToken> {
  if (auth.expiresAt.getTime() > Date.now() + TOKEN_REFRESH_BUFFER_MS) return auth;
  const creds = credsCache.get(auth.officeKey);
  if (!creds) return auth;  // can't refresh; let the request fail with a clear error
  return login(creds);
}

// ============================================
// API Request Helper
// ============================================

async function amdRequest(
  auth: AmdAuthToken,
  action: string,
  cls: string,
  tier: RateTier,
  additionalAttrs: Record<string, unknown> = {},
  childElements: Record<string, unknown> = {},
): Promise<unknown> {
  // Refresh token if it's near expiry. A sync of 100+ patients can run long
  // enough that a token nearing 23h gets used past expiry mid-loop.
  const fresh = await ensureFreshAuth(auth);
  await waitForSlot(tier, fresh.officeKey);

  const url = `${fresh.webserverUrl}/xmlrpc/processrequest.aspx`;
  const payload = {
    ppmdmsg: {
      '@action': action,
      '@class': cls,
      '@msgtime': new Date().toLocaleString('en-US'),
      '@nocookie': '1',
      usercontext: fresh.token,
      ...additionalAttrs,
      ...childElements,
    },
  };

  // Retry on 429 (rate limit) and transient 5xx with exponential backoff.
  // AMD's tiered rate limiter is conservative but bursts can briefly exceed
  // the per-tier window. Treating 429 as fatal aborts the entire sync — we
  // back off and retry instead. Cap at 3 attempts so we don't loop forever.
  const MAX_ATTEMPTS = 3;
  let res: Response | null = null;
  let lastError: string = '';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) break;
    const retriable = res.status === 429 || (res.status >= 500 && res.status < 600);
    if (!retriable || attempt === MAX_ATTEMPTS) {
      lastError = `HTTP ${res.status}`;
      break;
    }
    // Honor Retry-After if AMD sends one, else exponential backoff: 1s, 2s, 4s
    const retryAfterHeader = res.headers.get('Retry-After');
    const retryAfterSec = retryAfterHeader ? parseInt(retryAfterHeader, 10) : 0;
    const delayMs = retryAfterSec > 0 ? retryAfterSec * 1000 : Math.pow(2, attempt - 1) * 1000;
    // eslint-disable-next-line no-console
    console.warn(`[AMD client] HTTP ${res.status} on ${action}; retrying in ${delayMs}ms (attempt ${attempt}/${MAX_ATTEMPTS})`);
    await new Promise(r => setTimeout(r, delayMs));
  }
  if (!res || !res.ok) throw new Error(`AMD API error: ${lastError || `HTTP ${res?.status ?? 'no response'}`}`);
  const data = await res.json();

  const error = data?.PPMDResults?.Error?.Fault;
  if (error) throw new Error(`AMD API fault: ${error?.detail?.description || error?.faultstring}`);

  return data?.PPMDResults?.Results;
}

// ============================================
// Data Methods
// ============================================

export async function getUpdatedPatients(
  auth: AmdAuthToken,
  dateChanged: string,
): Promise<{ patients: AmdPatient[]; servertime: string }> {
  const results = await amdRequest(auth, 'getupdatedpatients', 'api', 'tier1',
    { '@datechanged': dateChanged },
    {
      patient: {
        '@lastname': 'LastName', '@firstname': 'FirstName', '@middlename': 'MiddleName',
        '@dob': 'DOB', '@sex': 'Sex', '@ssn': 'SSN', '@chartnumber': 'ChartNumber',
        '@maritalstatus': 'MaritalStatus', '@languageid': 'LanguageID',
        '@ethnicityid': 'EthnicityID', '@races': 'Races',
        '@genderidentity': 'GenderIdentity', '@genderidentityother': 'GenderIdentityOther',
      },
      insurance: {
        '@carname': 'CarName', '@carcode': 'CarCode', '@carcity': 'CarCity',
        '@active': 'Active', '@effectivestartdate': 'EffectiveStartDate',
        '@effectiveenddate': 'EffectiveEndDate',
      },
    },
  ) as Record<string, unknown>;

  const servertime = (results as Record<string, unknown>)?.['@servertime'] as string || '';
  const patientlist = (results as Record<string, unknown>)?.patientlist as Record<string, unknown> | undefined;
  const rawPatients = patientlist?.patient;
  const patients: AmdPatient[] = !rawPatients ? [] : Array.isArray(rawPatients) ? rawPatients : [rawPatients as AmdPatient];

  return { patients: patients.map(normalizePatient), servertime };
}

export async function getDemographics(auth: AmdAuthToken, patientId: string): Promise<AmdDemographics> {
  const results = await amdRequest(auth, 'getdemographic', 'demographics', 'tier2',
    { '@patientid': patientId },
  );
  return normalizeDemographics(results);
}

export async function getEhrProblems(auth: AmdAuthToken, patientId: string): Promise<AmdProblem[]> {
  const results = await amdRequest(auth, 'getehrproblems', 'api', 'tier3',
    { '@patientid': patientId, '@includedeleted': '0' },
    {
      problem: {
        '@diagnosiscode': 'DiagnosisCode', '@diagnosisdescription': 'DiagnosisDescription',
        '@diagnosiscodeset': 'DiagnosisCodeSet', '@status': 'Status',
        '@problemdate': 'ProblemDate', '@statuschangeddate': 'StatusChangedDate',
      },
    },
  ) as Record<string, unknown>;

  const problemlist = (results as Record<string, unknown>)?.problemlist as Record<string, unknown> | undefined;
  const rawProblems = problemlist?.problem;
  if (!rawProblems) return [];
  return Array.isArray(rawProblems) ? rawProblems : [rawProblems as AmdProblem];
}

export async function getEhrMedications(auth: AmdAuthToken, patientId: string): Promise<AmdMedication[]> {
  const results = await amdRequest(auth, 'getehrmedications', 'api', 'tier3',
    { '@patientid': patientId },
    {
      drug: {
        '@drugname': 'DrugName', '@drugstrength': 'DrugStrength',
        '@doseform': 'DoseForm', '@frequency': 'Frequency',
      },
    },
  ) as Record<string, unknown>;

  const druglist = (results as Record<string, unknown>)?.druglist as Record<string, unknown> | undefined;
  const rawDrugs = druglist?.drug;
  if (!rawDrugs) return [];
  return Array.isArray(rawDrugs) ? rawDrugs : [rawDrugs as AmdMedication];
}

export async function getEhrNotes(auth: AmdAuthToken, patientId: string): Promise<AmdNote[]> {
  const results = await amdRequest(auth, 'getehrnotes', 'api', 'tier3',
    { '@patientid': patientId },
    {
      patientnote: {
        '@templateid': 'TemplateID', '@templatename': 'TemplateName',
        '@notedatetime': 'NoteDatetime', '@comments': 'Comments',
      },
      page: { '@pagename': 'PageName', '@pageindex': 'PageIndex' },
      field: { '@fieldname': 'FieldName', '@value': 'Value', '@ordinal': 'Ordinal' },
    },
  ) as Record<string, unknown>;

  // AMD returns flat note/page/field lists — need to restructure into nested format
  return normalizeNotes(results);
}

// ============================================
// Response Normalizers
// ============================================

/* eslint-disable @typescript-eslint/no-explicit-any */

function normalizePatient(raw: any): AmdPatient {
  return {
    id: String(raw['@id'] || raw.id || '').replace(/^pat/, ''),
    updatestatus: raw['@updatestatus'] || 'N',
    lastname: raw['@lastname'] || raw['@LastName'] || '',
    firstname: raw['@firstname'] || raw['@FirstName'] || '',
    middlename: raw['@middlename'] || raw['@MiddleName'] || undefined,
    dob: raw['@dob'] || raw['@DOB'] || '',
    sex: raw['@sex'] || raw['@Sex'] || '',
    ssn: raw['@ssn'] || raw['@SSN'] || undefined,
    chartnumber: raw['@chartnumber'] || raw['@ChartNumber'] || undefined,
    maritalstatus: raw['@maritalstatus'] || raw['@MaritalStatus'] || undefined,
    languageid: raw['@languageid'] || raw['@LanguageID'] || undefined,
    ethnicityid: raw['@ethnicityid'] || raw['@EthnicityID'] || undefined,
    races: raw['@races'] || raw['@Races'] || undefined,
    genderidentity: raw['@genderidentity'] || raw['@GenderIdentity'] || undefined,
    genderidentityother: raw['@genderidentityother'] || undefined,
    insurancelist: normalizeList(raw.insurancelist?.insurance).map(normalizeInsurance),
    referralplanlist: normalizeList(raw.referralplanlist?.referralplan),
  };
}

function normalizeDemographics(raw: any): AmdDemographics {
  const patient = raw?.patientlist?.patient || raw;
  const base = normalizePatient(patient);
  return {
    ...base,
    address: {
      zip: patient.address?.['@zip'] || patient.address?.zip || '',
      city: patient.address?.['@city'] || patient.address?.city || '',
      state: patient.address?.['@state'] || patient.address?.state || '',
      address1: patient.address?.['@address1'] || patient.address?.address1 || '',
      address2: patient.address?.['@address2'] || patient.address?.address2 || undefined,
      areacode: patient.address?.['@areacode'] || undefined,
    },
    contactinfo: {
      homephone: patient.contactinfo?.['@homephone'] || undefined,
      officephone: patient.contactinfo?.['@officephone'] || undefined,
      email: patient.contactinfo?.['@email'] || undefined,
    },
  };
}

function normalizeInsurance(raw: any): AmdInsurance {
  return {
    id: String(raw['@id'] || ''),
    seqnum: String(raw['@seqnum'] || raw['@sequencenumber'] || ''),
    carname: raw['@carname'] || raw['@CarName'] || '',
    carcode: raw['@carcode'] || raw['@CarCode'] || '',
    active: raw['@active'] || undefined,
    effectivestartdate: raw['@effectivestartdate'] || undefined,
    effectiveenddate: raw['@effectiveenddate'] || undefined,
  };
}

function normalizeList(val: unknown): any[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function normalizeNotes(results: any): AmdNote[] {
  // AMD returns notes with nested page/field structure
  const notes = normalizeList(results?.patientnotelist?.patientnote || results?.patientnote);
  return notes.map((n: any) => ({
    id: String(n['@id'] || ''),
    templateid: n['@templateid'] || n['@TemplateID'] || '',
    templatename: n['@templatename'] || n['@TemplateName'] || '',
    notedatetime: n['@notedatetime'] || n['@NoteDatetime'] || '',
    pages: normalizeList(n.pagelist?.page || n.page).map((p: any) => ({
      id: String(p['@id'] || ''),
      pagename: p['@pagename'] || p['@PageName'] || '',
      fields: normalizeList(p.fieldlist?.field || p.field).map((f: any) => ({
        id: String(f['@id'] || ''),
        fieldname: f['@fieldname'] || f['@FieldName'] || '',
        value: f['@value'] || f['@Value'] || '',
        ordinal: f['@ordinal'] || f['@Ordinal'] || '',
      })),
    })),
  }));
}

/* eslint-enable @typescript-eslint/no-explicit-any */

// ============================================
// Test Mode
// ============================================

export function createTestClient(): {
  login: () => Promise<AmdAuthToken>;
  getUpdatedPatients: (dateChanged: string) => Promise<{ patients: AmdPatient[]; servertime: string }>;
  getDemographics: (patientId: string) => Promise<AmdDemographics>;
  getEhrProblems: (patientId: string) => Promise<AmdProblem[]>;
  getEhrMedications: (patientId: string) => Promise<AmdMedication[]>;
  getEhrNotes: (patientId: string) => Promise<AmdNote[]>;
} {
  const fakeAuth: AmdAuthToken = {
    token: 'TEST-TOKEN-' + Date.now(),
    webserverUrl: 'https://test.advancedmd.com',
    officeKey: 'TEST000',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  };

  return {
    login: async () => fakeAuth,
    getUpdatedPatients: async () => ({
      servertime: new Date().toISOString(),
      patients: [
        { id: '10001', updatestatus: 'C', lastname: 'MARTINEZ', firstname: 'DAVID', dob: '06/14/1978', sex: 'M', chartnumber: 'AMD-10001', ssn: '456789123', maritalstatus: '3', genderidentity: '', races: '1', ethnicityid: '2', insurancelist: [{ id: '5001', seqnum: '1', carname: 'OREGON HEALTH PLAN', carcode: 'OHP01', active: '1' }] },
        { id: '10002', updatestatus: 'N', lastname: 'JOHNSON', firstname: 'SARAH', dob: '03/15/1992', sex: 'F', chartnumber: 'AMD-10002', ssn: '567891234', maritalstatus: '1', genderidentity: '', races: '1', ethnicityid: '2', insurancelist: [{ id: '5002', seqnum: '1', carname: 'BLUE CROSS BLUE SHIELD', carcode: 'BCBS1', active: '1' }] },
        { id: '10003', updatestatus: 'C', lastname: 'WILLIAMS', firstname: 'JAMES', dob: '05/01/2000', sex: 'M', chartnumber: 'AMD-10003', ssn: '678912345', maritalstatus: '1', genderidentity: '', races: '2', ethnicityid: '2' },
      ],
    }),
    getDemographics: async (pid) => ({
      id: pid, updatestatus: 'C' as const, lastname: 'MARTINEZ', firstname: 'DAVID', dob: '06/14/1978', sex: 'M',
      chartnumber: `AMD-${pid}`, ssn: '456789123', maritalstatus: '3', races: '1', ethnicityid: '2',
      insurancelist: [{ id: '5001', seqnum: '1', carname: 'OREGON HEALTH PLAN', carcode: 'OHP01', active: '1' }],
      address: { zip: '97401', city: 'EUGENE', state: 'OR', address1: '123 MAIN ST' },
      contactinfo: { homephone: '(541) 555-0123', email: 'dmartinez@example.com' },
    }),
    getEhrProblems: async () => [
      { id: '3001', DiagnosisCode: 'F32.1', DiagnosisDescription: 'MAJOR DEPRESSIVE DISORDER, SINGLE EPISODE, MODERATE', DiagnosisCodeSet: '10', Status: 'Current', ProblemDate: '01/15/2026' },
      { id: '3002', DiagnosisCode: 'F10.20', DiagnosisDescription: 'ALCOHOL DEPENDENCE, UNCOMPLICATED', DiagnosisCodeSet: '10', Status: 'Current', ProblemDate: '01/15/2026' },
      { id: '3003', DiagnosisCode: 'F41.1', DiagnosisDescription: 'GENERALIZED ANXIETY DISORDER', DiagnosisCodeSet: '10', Status: 'Current', ProblemDate: '03/01/2026' },
    ],
    getEhrMedications: async () => [
      { id: '7001', drugname: 'Buprenorphine-Naloxone', drugstrength: '8-2 mg', doseform: 'sublingual film', frequency: 'BID' },
      { id: '7002', drugname: 'Sertraline', drugstrength: '100 mg', doseform: 'tablet', frequency: 'QD' },
    ],
    getEhrNotes: async () => [
      {
        id: '9001', templateid: 'BH-INTAKE', templatename: 'Behavioral Health Intake Assessment',
        notedatetime: '01/15/2026 10:30:00 AM',
        pages: [{
          id: 'p1', pagename: 'Assessment',
          fields: [
            { id: 'f1', fieldname: 'GAF', value: '55', ordinal: '1' },
            { id: 'f2', fieldname: 'TobaccoUse', value: 'Yes', ordinal: '2' },
            { id: 'f3', fieldname: 'Pregnant', value: 'No', ordinal: '3' },
            { id: 'f4', fieldname: 'PrimarySubstance', value: 'Alcohol', ordinal: '4' },
            { id: 'f5', fieldname: 'AgeFirstUseAlcohol', value: '16', ordinal: '5' },
            { id: 'f6', fieldname: 'FrequencyAlcohol', value: 'Daily', ordinal: '6' },
            { id: 'f7', fieldname: 'TreatmentServiceSetting', value: '72', ordinal: '7' },
          ],
        }],
      },
    ],
  };
}
