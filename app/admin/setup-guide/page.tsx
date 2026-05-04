'use client';

// Pryzma Setup Guide for AdvancedMD — technical configuration reference for
// CFD operations, IT, and AdvancedMD admin staff. Covers what's needed from
// AMD, what Pryzma provides, the field-level mapping, the API contract,
// operational steps, and the cert path to production.
//
// Designed to print cleanly to PDF via the Export button (see globals.css
// @media print rules + .no-print on interactive controls).

import {
  Settings,
  Stethoscope,
  Database,
  KeyRound,
  Server,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Printer,
  GitBranch,
  Shield,
  Lock,
  ClipboardList,
  Wrench,
  FileText,
} from 'lucide-react';

interface FieldMapRow {
  roads: string;
  amdSource: string;
  notes: string;
}

const FIELD_MAP: FieldMapRow[] = [
  // CPD
  { roads: 'CPD-7 last_name', amdSource: 'Demographics → lastname', notes: 'Direct copy.' },
  { roads: 'CPD-8 first_name', amdSource: 'Demographics → firstname', notes: 'Direct copy.' },
  { roads: 'CPD-9 middle_name', amdSource: 'Demographics → middlename', notes: 'Optional.' },
  { roads: 'CPD-13 date_of_birth', amdSource: 'Demographics → dob', notes: 'Format CCYYMMDD; AMD provides YYYY-MM-DD, Pryzma normalizes.' },
  { roads: 'CPD-14 ssn', amdSource: 'Demographics → ssn', notes: 'Dashes/spaces stripped before submission.' },
  { roads: 'CPD-15 client_id', amdSource: 'Demographics → chartnumber (preferred), patient.id (fallback)', notes: 'Stable per-patient ID. external_ids JSONB tracks both for merge/split detection.' },
  { roads: 'CPD-17 county_of_residence', amdSource: 'Address → zip + ZIP→county lookup', notes: 'OR_ZIP_TO_COUNTY covers ~75 most populous OR ZIPs. Unmapped ZIPs leave field null and intake rejects — operator captures county directly in chart.' },
  { roads: 'CPD-18 county_of_responsibility', amdSource: 'Same as residence (override per facility)', notes: 'Defaults to county_of_residence; can be overridden per provider config.' },
  { roads: 'CPD-19 gender_identity', amdSource: 'Demographics → genderidentity (preferred), sex (fallback)', notes: 'AMD genderidentity codes (TM/TF/NB/OT) map to ROADS 04/03/05/97. Else sex M/F → 01/02.' },
  { roads: 'CPD-21 marital_status', amdSource: 'Demographics → maritalstatus', notes: 'AMD codes 1–6,9 map to ROADS values (Never Married, Now Married, …).' },
  { roads: 'CPD-22 primary_race_ethnicity', amdSource: 'Demographics → races + ethnicityid', notes: 'Hispanic ethnicity (id=1) wins over race when both set. Otherwise race code maps directly.' },
  { roads: 'CPD-26 veteran', amdSource: 'Note template — "veteran" field', notes: 'Not in AMD demographics. Captured in intake note template; required by spec.' },
  { roads: 'CPD-27 client_tx_status', amdSource: 'Derived from program admission/discharge dates', notes: 'Patient-level. For co-occurring (BH+SUD), only flips to 03 (Tx Completed) when ALL admitted programs have a discharge. Non-routine codes (02 Crisis, 05 AMA, 07 Transferred, 08, 10) require explicit chart capture.' },
  { roads: 'CPD-28 competitive_employment', amdSource: 'Note template — "employment" field', notes: 'Required; EHR-captured.' },
  { roads: 'CPD-29 living_arrangement', amdSource: 'Note template — "living_arrangement" field', notes: 'Required; EHR-captured. v1.37 code table.' },
  { roads: 'CPD-31 assessment_screening_date', amdSource: 'Chart event or note', notes: 'Required when client_tx_status = 04 (Assessment) or 16 (BHRN Screening).' },
  // BHD
  { roads: 'BHD-6 bh_date_of_admission', amdSource: 'Problem list earliest F-code date / chart event', notes: 'Drives client_tx_status derivation.' },
  { roads: 'BHD-15 primary_health_insurance', amdSource: 'Insurance / billing → carcode prefix', notes: 'Mapped: MC→Medicare(3), MD/OHP→Medicaid(4), BC→Private(2), SP→Self Pay(1), WC→Other(9).' },
  { roads: 'BHD-17 tobacco_use', amdSource: 'Note template field', notes: 'Yes / No / UNK.' },
  { roads: 'BHD-18 pregnant', amdSource: 'Note template field', notes: 'Conditional — required when gender_identity = 02. Yes/No/Unknown/N/A.' },
  { roads: 'BHD-24 diagnosis', amdSource: 'Problem list — F-codes (active)', notes: 'All active mental-health/SUD ICD-10 codes joined pipe-delimited.' },
  { roads: 'BHD-25 gaf_score', amdSource: 'Note template / chart event', notes: '1–100. Optional but reported when available.' },
  { roads: 'BHD-26 bh_discharge_date', amdSource: 'Chart event / note template', notes: 'When set, drives client_tx_status to 03.' },
  { roads: 'BHD-30 treatment_service_setting', amdSource: 'Note template field', notes: 'Required.' },
  { roads: 'BHD-33 rendering_provider_id', amdSource: 'Provider record → NPI', notes: '9 digits per spec format.' },
  // ADD (SUD/co_occurring only)
  { roads: 'ADD-2 substance_problems', amdSource: 'Note template — substance assessment', notes: 'Up to 7 substances, each with code + age of first use + frequency + route + MAT.' },
  { roads: 'ADD-3 addiction_assessed_loc', amdSource: 'Note template field', notes: 'ASAM 3rd or 4th edition code (v1.38).' },
  { roads: 'ADD-4 addiction_current_loc', amdSource: 'Note template field', notes: 'ASAM 3rd or 4th edition code.' },
  { roads: 'ADD-9 sud_discharge_date', amdSource: 'Chart event / note template', notes: 'For co-occurring patients, this discharges SUD program only — patient stays Active until BH also closes.' },
  { roads: 'ADD-11 sud_admission_date', amdSource: 'Chart event / note template', notes: 'Required for SUD treatment_type.' },
];

const SETUP_STEPS = [
  {
    title: 'AdvancedMD API credentials',
    icon: <KeyRound className="w-4 h-4" />,
    items: [
      'AMD Office Key (the 4-character code from AMD Practice Manager)',
      'API Username + Password — created via AMD admin: System → Security → Users with API permission',
      'App Name registered with AMD Partner Console (typically "PryzmaSRE")',
      'Confirm API access tier (tier1/2/3 rate-limit allowances)',
    ],
  },
  {
    title: 'Note template configuration',
    icon: <ClipboardList className="w-4 h-4" />,
    items: [
      'Add a "ROADS Intake" note template with required ROADS-only fields:',
      '  • veteran (Yes / No)',
      '  • competitive_employment (code from /api/lookups · table=competitive_employment)',
      '  • living_arrangement (code from /api/lookups · table=living_arrangement)',
      '  • tobacco_use (Yes / No / UNK)',
      '  • pregnant (Yes / No / Unknown / N/A — only when gender = 02)',
      '  • treatment_service_setting (BHD field 30)',
      '  • rendering_provider_id (NPI, 9 digits)',
      '  • client_tx_status_override (optional explicit code; takes precedence over derivation)',
      'Note template field names map directly to Pryzma payload keys (snake_case).',
    ],
  },
  {
    title: 'Provider record in Pryzma',
    icon: <Server className="w-4 h-4" />,
    items: [
      'facility_id: 9-digit OHA MMIS (e.g. 500703921)',
      'roads_id: assigned by OHA after registration',
      'agency_name, contact_name, contact_phone',
      'ehr_system: "AdvancedMD"',
      'config_json.amd_office_key, amd_username, amd_password (encrypted), amd_appname',
      'config_json.amd_test_mode = true initially; flip to false after first live cert',
    ],
  },
  {
    title: 'OHA registration',
    icon: <Shield className="w-4 h-4" />,
    items: [
      'Register agency with OHA ROADS team',
      'Receive: P# (provider number), UPN (unique provider number), SFTP password',
      'Confirm SFTP connectivity to sftp.roads.oha.oregon.gov:22',
      'Configure ROADS_SFTP_USERNAME, ROADS_SFTP_PASSWORD, ROADS_SFTP_UPLOAD_DIR, ROADS_SFTP_RESULTS_DIR in Pryzma env',
    ],
  },
  {
    title: 'Certification submissions',
    icon: <CheckCircle2 className="w-4 h-4" />,
    items: [
      'Phase auto-managed by lib/cert-phases.ts state machine.',
      'Run /api/pipeline → first STATUS file gets CERT prefix automatically (status_cert_1).',
      'OHA reviews; on acceptance, Pryzma auto-advances to status_cert_2. Repeat.',
      'After STATUS cert complete (status_cert_2 approved), submit NMS cert via /api/pipeline/nms.',
      'Two NMS cert passes → fully certified → CERT prefix automatically dropped from filenames.',
    ],
  },
  {
    title: 'Operational handoff',
    icon: <Wrench className="w-4 h-4" />,
    items: [
      'Daily: review /intake-errors and /rejections; click "Fix in AdvancedMD" to remediate at source.',
      'Weekly: check /pipeline for stale records (>90 days since last status update).',
      'Monthly: verify /certification page shows all phases certified, no rolled-back cert states.',
      'On AMD merge/split events: identity intake_errors will fire — verify and dismiss.',
    ],
  },
];

export default function SetupGuidePage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8 print:space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Settings className="w-6 h-6 text-green-600" />
              Pryzma Setup Guide — AdvancedMD
            </h1>
            <p className="text-sm text-gray-600 mt-1 max-w-3xl">
              Technical configuration reference for connecting AdvancedMD to Pryzma SRE for Oregon ROADS state reporting.
              Covers credentials, field mapping, API contract, certification path, and operational handoff.
            </p>
          </div>
          <div className="no-print flex flex-col items-end gap-1">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-sm font-medium text-gray-700 transition-colors shadow-sm"
            >
              <Printer className="w-4 h-4" />
              Export PDF
            </button>
            <p className="text-[10px] text-gray-500 max-w-[260px] text-right leading-tight">
              In the print dialog: choose <strong>Save as PDF</strong>, expand <strong>More settings</strong>, and enable <strong>Background graphics</strong> so colors and icons render.
            </p>
          </div>
        </div>

        {/* Print-only header */}
        <div className="hidden print:block print:mb-4">
          <div className="text-[10px] text-gray-500 uppercase tracking-wider">Pryzma SRE — AdvancedMD Setup Guide</div>
          <div className="text-[10px] text-gray-500">Generated {new Date().toLocaleString()}</div>
        </div>

        {/* ===== Architecture summary ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">Architecture at a glance</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <ArchNode icon={<Stethoscope className="w-5 h-5 text-orange-600" />} title="AdvancedMD" subtitle="EHR / Clinician chart" detail="Clinician documents in native chart screens. ROADS-only fields captured via custom note templates." />
            <ArchNode icon={<Database className="w-5 h-5 text-emerald-700" />} title="Pryzma SRE" subtitle="Middleware (this app)" detail="Pulls from AMD via XMLRPC/JSON API, validates, generates EDI v2 files, transmits via SFTP, processes results." />
            <ArchNode icon={<Server className="w-5 h-5 text-green-800" />} title="OHA ROADS" subtitle="Oregon Health Authority" detail="State reporting endpoint. Validates files against EDI Spec v1.52, returns results.xml." />
          </div>
        </section>

        {/* ===== Setup checklist ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Setup checklist</h2>
          <p className="text-sm text-gray-600 mb-4">Steps to bring a new AdvancedMD-connected facility live with Pryzma.</p>
          <div className="space-y-3">
            {SETUP_STEPS.map((step, idx) => (
              <div key={step.title} className="border border-gray-200 rounded-lg p-4">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-2">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-600 text-white text-[10px] font-bold">{idx + 1}</span>
                  {step.icon} {step.title}
                </h3>
                <ul className="space-y-1 text-xs text-gray-700 ml-8">
                  {step.items.map((item, i) => (
                    <li key={i} className={item.startsWith('  ') ? 'text-gray-600' : ''}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* ===== AMD API contract ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">AdvancedMD API contract (Pryzma → AMD)</h2>
          <p className="text-sm text-gray-600 mb-4">Pryzma calls these AMD endpoints during sync. All authenticated with the user-context token from login redirect.</p>
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-gray-50">
                <tr className="text-left text-[10px] text-gray-500 uppercase">
                  <th className="px-3 py-1.5 w-32">AMD action</th>
                  <th className="px-3 py-1.5 w-20">Class</th>
                  <th className="px-3 py-1.5 w-16">Tier</th>
                  <th className="px-3 py-1.5">Used for</th>
                </tr>
              </thead>
              <tbody>
                <ApiRow action="login" cls="login" tier="—" use="Initial auth + redirect to webserver-specific URL. Token cached 23h with 5min refresh buffer." />
                <ApiRow action="getupdatedpatients" cls="api" tier="tier1" use="Pull patient delta since last sync (1 call/min peak)." />
                <ApiRow action="getdemographics" cls="api" tier="tier3" use="Per-patient demographics (24/min peak)." />
                <ApiRow action="getehrproblems" cls="api" tier="tier3" use="Active ICD-10 problem list." />
                <ApiRow action="getehrmedications" cls="api" tier="tier3" use="Medication list (used for SUD MAT detection)." />
                <ApiRow action="getehrnotes" cls="api" tier="tier3" use="Note templates incl. ROADS Intake — provides veteran, employment, living_arrangement, tobacco, pregnant." />
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-500 mt-3">Sync hardening: 23-hour token with 5-min refresh; per-provider sync lock; 429/5xx exponential backoff (3 attempts, 1s/2s/4s); Retry-After honored.</p>
        </section>

        {/* ===== Pryzma API contract for AMD ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Pryzma API contract (AMD → Pryzma)</h2>
          <p className="text-sm text-gray-600 mb-4">When AdvancedMD pushes records (e.g. from sync.ts orchestrator), it calls these Pryzma endpoints.</p>
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-gray-50">
                <tr className="text-left text-[10px] text-gray-500 uppercase">
                  <th className="px-3 py-1.5 w-44">Endpoint</th>
                  <th className="px-3 py-1.5 w-24">Method</th>
                  <th className="px-3 py-1.5">Purpose</th>
                </tr>
              </thead>
              <tbody>
                <ApiPathRow path="/api/lookups" method="GET" use="Fetch all code tables (gender, county, marital, race, insurance, ASAM LOC, etc.) for chart dropdowns." />
                <ApiPathRow path="/api/validation" method="GET" use="List all validation rules with severity, regex, code-table refs. Used to render rule documentation or build dynamic form validation." />
                <ApiPathRow path="/api/validation" method="POST" use="Pre-flight a record without committing. Body: {segment, record, treatment_type}. Returns {valid, errors[], warnings[]}." />
                <ApiPathRow path="/api/v1/extract" method="POST" use="Submit a STATUS record with cpd + optional bhd/add/mcd/mob/ins. Hard-rejects on validation/storage/identity errors." />
                <ApiPathRow path="/api/v1/extract/nms" method="POST" use="Submit a single NMS service record. Requires nms_eligible_at on the client (STATUS-before-NMS gate)." />
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-500 mt-3">All authenticated via X-API-Key header (per-facility key in ehr_api_keys table).</p>
        </section>

        {/* ===== Field mapping reference ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">ROADS field mapping</h2>
          <p className="text-sm text-gray-600 mb-4">Where each ROADS field comes from in AdvancedMD and how Pryzma derives or normalizes it.</p>
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-gray-50">
                <tr className="text-left text-[10px] text-gray-500 uppercase">
                  <th className="px-3 py-1.5 w-44">ROADS field</th>
                  <th className="px-3 py-1.5 w-56">AdvancedMD source</th>
                  <th className="px-3 py-1.5">Notes / mapping logic</th>
                </tr>
              </thead>
              <tbody>
                {FIELD_MAP.map(r => (
                  <tr key={r.roads} className="border-t border-gray-100 align-top">
                    <td className="px-3 py-2 font-mono text-[10px] text-gray-900">{r.roads}</td>
                    <td className="px-3 py-2 text-orange-800">{r.amdSource}</td>
                    <td className="px-3 py-2 text-gray-600">{r.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ===== Treatment-type configurations ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Treatment-type configurations</h2>
          <p className="text-sm text-gray-600 mb-4">CFD&apos;s likely setup: separate service lines for mental health and SUD/recovery, with co-occurring patients submitted as one consolidated record.</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <TtCard title="Mental health only" code="behavioral_health" segments="CPD + BHD" detail="Most common configuration. BHD captures BH admission, GAF, treatment service setting, etc." />
            <TtCard title="SUD / Recovery only" code="sud" segments="CPD + BHD + ADD" detail="ADD segment carries substance assessments, ASAM LOCs, SUD admission/discharge." />
            <TtCard title="Co-occurring (both)" code="co_occurring" segments="CPD + BHD + ADD" detail="Single submission. Patient stays Active (status 01) until BOTH BH and SUD programs have discharge dates. Closing one program ≠ discharging the patient." />
          </div>
        </section>

        {/* ===== Cert path ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Certification path to production</h2>
          <p className="text-sm text-gray-600 mb-4">Per EDI Spec v1.52 Appendix B. Pryzma encodes phase in providers.certification_status and auto-advances on each OHA acceptance.</p>
          <div className="flex flex-wrap items-center gap-1 text-xs">
            <CertStep code="pending" label="Pending" />
            <ArrowRight className="w-3 h-3 text-gray-400" />
            <CertStep code="registration" label="Registered with OHA" />
            <ArrowRight className="w-3 h-3 text-gray-400" />
            <CertStep code="credentials" label="P# + UPN + SFTP" />
            <ArrowRight className="w-3 h-3 text-gray-400" />
            <CertStep code="sftp" label="SFTP confirmed" />
            <ArrowRight className="w-3 h-3 text-gray-400" />
            <CertStep code="status_cert_1" label="STATUS cert 1" highlight />
            <ArrowRight className="w-3 h-3 text-gray-400" />
            <CertStep code="status_cert_2" label="STATUS cert 2" highlight />
            <ArrowRight className="w-3 h-3 text-gray-400" />
            <CertStep code="nms_cert_1" label="NMS cert 1" highlight />
            <ArrowRight className="w-3 h-3 text-gray-400" />
            <CertStep code="nms_cert_2" label="NMS cert 2" highlight />
            <ArrowRight className="w-3 h-3 text-gray-400" />
            <CertStep code="certified" label="Production" success />
          </div>
          <p className="text-xs text-gray-500 mt-3">CERT prefix on filenames is auto-applied during cert phases and dropped automatically when the provider reaches certified.</p>
        </section>

        {/* ===== Environment variables ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Pryzma environment variables</h2>
          <p className="text-sm text-gray-600 mb-4">Required env vars for Pryzma to operate.</p>
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-gray-50">
                <tr className="text-left text-[10px] text-gray-500 uppercase">
                  <th className="px-3 py-1.5 w-56">Variable</th>
                  <th className="px-3 py-1.5">Purpose</th>
                </tr>
              </thead>
              <tbody>
                <EnvRow name="DATABASE_URL" purpose="PostgreSQL connection string for Pryzma's own data store." />
                <EnvRow name="ROADS_SFTP_HOST" purpose="OHA SFTP host (sftp.roads.oha.oregon.gov)." />
                <EnvRow name="ROADS_SFTP_PORT" purpose="SFTP port (default 22)." />
                <EnvRow name="ROADS_SFTP_USERNAME" purpose="UPN issued by OHA after registration." />
                <EnvRow name="ROADS_SFTP_PASSWORD" purpose="SFTP password issued by OHA." />
                <EnvRow name="ROADS_SFTP_UPLOAD_DIR" purpose="Remote dir for STATUS/SERVICE file uploads." />
                <EnvRow name="ROADS_SFTP_RESULTS_DIR" purpose="Remote dir to poll for results.xml responses." />
                <EnvRow name="AMD_ENCRYPTION_KEY" purpose="Hex-encoded 32-byte key (64 hex chars) for AES-256-GCM password encryption. Required when storing live AdvancedMD credentials. Generate once with `openssl rand -hex 32` and never rotate (would invalidate stored creds)." />
                <EnvRow name="ANTHROPIC_API_KEY" purpose="Optional — used for AI-suggested fixes on rejections." />
                <EnvRow name="NEXT_PUBLIC_APP_URL" purpose="Public URL of the Pryzma app (used for internal API calls in sync orchestrator)." />
              </tbody>
            </table>
          </div>
        </section>

        {/* ===== Live credential setup ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Switching from test mode to live AdvancedMD</h2>
          <p className="text-sm text-gray-600 mb-4">
            Two admin endpoints handle the credential lifecycle. Test mode stays the default until live creds are explicitly set, so the demo never breaks accidentally.
          </p>

          <div className="space-y-3">
            <div className="border border-gray-200 rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Step 1 — Set live credentials</div>
              <code className="text-xs block bg-gray-50 p-2 rounded font-mono whitespace-pre">{`POST /api/admin/amd/credentials
{
  "provider_id": 1,
  "office_key": "ABCD",
  "username": "amd-api-user",
  "password": "...",
  "appname": "PryzmaSRE",
  "first_sync_window_days": 30
}`}</code>
              <p className="text-xs text-gray-600 mt-2">
                Password is encrypted with <code>AMD_ENCRYPTION_KEY</code> (AES-256-GCM) before storage. Test mode auto-disables on success. Returns sanitized confirmation — no secrets echoed back.
              </p>
            </div>

            <div className="border border-gray-200 rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Step 2 — Verify the connection</div>
              <code className="text-xs block bg-gray-50 p-2 rounded font-mono">GET /api/admin/amd/test-connection?provider_id=1</code>
              <p className="text-xs text-gray-600 mt-2">
                Attempts an AMD login (the two-step redirect). Doesn&apos;t fetch any patient data, doesn&apos;t write anything. Returns <code>{`{ ok, webserverUrl, tokenExpiresAt }`}</code> on success or a structured error message.
              </p>
            </div>

            <div className="border border-gray-200 rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-gray-500 mb-1">Status check (no secrets leaked)</div>
              <code className="text-xs block bg-gray-50 p-2 rounded font-mono">GET /api/admin/amd/credentials?provider_id=1</code>
              <p className="text-xs text-gray-600 mt-2">
                Returns booleans — has_office_key / has_username / has_password — plus test_mode flag, appname, first-sync window, and last_sync_at. Safe to expose in operator UI.
              </p>
            </div>
          </div>

          <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
            <strong>One-time setup:</strong> Generate <code>AMD_ENCRYPTION_KEY</code> once and add to Pryzma env vars. Never rotate — rotating invalidates every stored AMD password.
            <code className="block mt-1.5 bg-white p-1.5 rounded font-mono">openssl rand -hex 32</code>
          </div>
        </section>

        {/* ===== Failure modes ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Common failure modes &amp; remediation</h2>
          <p className="text-sm text-gray-600 mb-4">Where things break and how Pryzma responds.</p>
          <div className="space-y-2 text-xs">
            <FailureRow when="AMD API auth fails" what="Sync aborts before pulling patients. Check amd_office_key, amd_username, amd_password in provider config_json. Token cache cleared automatically; next sync retries login." />
            <FailureRow when="AMD rate-limit (429)" what="amdRequest retries with exponential backoff (1s/2s/4s). After 3 attempts, that patient is skipped, sync continues." />
            <FailureRow when="AMD merge/split — patient ID changed" what="Identity intake_error logged with old vs new IDs. Submission still proceeds (we trust AMD's current state); operator reviews to confirm." />
            <FailureRow when="ZIP code unknown to county lookup" what="county field stays null; intake validation rejects record. Operator captures county directly in chart, re-syncs." />
            <FailureRow when="Required field missing (employment, veteran, etc.)" what="Pryzma intake validation rejects with HTTP 422. Record never reaches OHA. /intake-errors lists what's missing per patient." />
            <FailureRow when="OHA rejects a transaction" what="rejection_queue row created with field-level detail. /rejections page links back to AdvancedMD with bad fields highlighted via fix= URL params." />
            <FailureRow when="Cert file rejected by OHA" what="Provider stays at current cert phase (no advance). Operator fixes and resubmits same cert pass." />
            <FailureRow when="Concurrent sync triggered" what="Second sync rejected with SyncInProgressError. Stale locks (>30min) auto-released. Prevents duplicate AMD calls." />
          </div>
        </section>

        {/* ===== Cross-references ===== */}
        <section className="bg-gradient-to-r from-emerald-50 to-blue-50 border border-emerald-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">Related documentation</h2>
          <ul className="space-y-1.5 text-sm text-gray-700">
            <li>• <a className="text-green-700 underline" href="/admin/workflow">/admin/workflow</a> — Workflow &amp; rule taxonomy (how data flows; which rules live where)</li>
            <li>• <a className="text-green-700 underline" href="/certification">/certification</a> — Live cert phase per provider</li>
            <li>• <a className="text-green-700 underline" href="/intake-errors">/intake-errors</a> — Pryzma-side rejections caught before OHA submission</li>
            <li>• <a className="text-green-700 underline" href="/rejections">/rejections</a> — OHA-returned rejections from results.xml</li>
            <li>• <a className="text-green-700 underline" href="/clients">/clients</a> — Patient list (click any patient for the full audit view)</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

// ============================================
// Subcomponents
// ============================================

function ArchNode({ icon, title, subtitle, detail }: { icon: React.ReactNode; title: string; subtitle: string; detail: string }) {
  return (
    <div className="border-2 border-gray-300 rounded-xl p-4 bg-gray-50">
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <div>
          <div className="font-semibold text-gray-900">{title}</div>
          <div className="text-[11px] text-gray-600">{subtitle}</div>
        </div>
      </div>
      <p className="text-xs text-gray-700">{detail}</p>
    </div>
  );
}

function ApiRow({ action, cls, tier, use }: { action: string; cls: string; tier: string; use: string }) {
  return (
    <tr className="border-t border-gray-100">
      <td className="px-3 py-1.5 font-mono text-[11px] text-gray-900">{action}</td>
      <td className="px-3 py-1.5 font-mono text-[11px] text-gray-700">{cls}</td>
      <td className="px-3 py-1.5 text-gray-600">{tier}</td>
      <td className="px-3 py-1.5 text-gray-700">{use}</td>
    </tr>
  );
}

function ApiPathRow({ path, method, use }: { path: string; method: string; use: string }) {
  const methodColor: Record<string, string> = { GET: 'bg-blue-100 text-blue-800', POST: 'bg-green-100 text-green-800' };
  return (
    <tr className="border-t border-gray-100">
      <td className="px-3 py-1.5 font-mono text-[11px] text-gray-900">{path}</td>
      <td className="px-3 py-1.5"><span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${methodColor[method] || 'bg-gray-100 text-gray-700'}`}>{method}</span></td>
      <td className="px-3 py-1.5 text-gray-700">{use}</td>
    </tr>
  );
}

function TtCard({ title, code, segments, detail }: { title: string; code: string; segments: string; detail: string }) {
  return (
    <div className="border border-gray-200 rounded-lg p-3">
      <div className="text-[10px] uppercase tracking-wider text-gray-500">{title}</div>
      <code className="text-xs text-gray-900 block mt-0.5">treatment_type = {code}</code>
      <div className="text-[11px] text-gray-700 mt-1.5"><strong>Segments:</strong> {segments}</div>
      <div className="text-xs text-gray-600 mt-1.5">{detail}</div>
    </div>
  );
}

function CertStep({ code, label, highlight, success }: { code: string; label: string; highlight?: boolean; success?: boolean }) {
  const cls = success
    ? 'bg-green-100 border-green-400 text-green-900'
    : highlight
      ? 'bg-amber-50 border-amber-300 text-amber-900'
      : 'bg-gray-50 border-gray-300 text-gray-700';
  return (
    <div className={`border rounded-lg px-2 py-1.5 ${cls}`}>
      <div className="text-[9px] font-mono uppercase">{code}</div>
      <div className="text-[11px] font-semibold">{label}</div>
    </div>
  );
}

function EnvRow({ name, purpose }: { name: string; purpose: string }) {
  return (
    <tr className="border-t border-gray-100">
      <td className="px-3 py-1.5 font-mono text-[11px] text-gray-900">{name}</td>
      <td className="px-3 py-1.5 text-gray-700">{purpose}</td>
    </tr>
  );
}

function FailureRow({ when, what }: { when: string; what: string }) {
  return (
    <div className="flex gap-3 p-2.5 bg-gray-50 rounded">
      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mt-0.5" />
      <div>
        <div className="font-semibold text-gray-900">{when}</div>
        <div className="text-gray-600 mt-0.5">{what}</div>
      </div>
    </div>
  );
}
