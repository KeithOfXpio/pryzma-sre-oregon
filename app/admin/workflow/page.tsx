'use client';

// Workflow + rule taxonomy reference page. Articulates "what runs where"
// across the AdvancedMD → Pryzma → OHA pipeline, the validation/storage/
// identity checkpoints between them, and the cert state machine.

import {
  Stethoscope,
  ShieldCheck,
  Database,
  Send,
  Building2,
  AlertOctagon,
  AlertTriangle,
  Wrench,
  ArrowRight,
  ArrowDown,
  CheckCircle2,
  XCircle,
  Lock,
  Users,
  GitBranch,
  FileText,
  Printer,
} from 'lucide-react';

interface RuleRow {
  rule: string;
  where: 'ehr' | 'pryzma' | 'shared';
  why: string;
  evidence?: string;
}

const RULE_TAXONOMY: RuleRow[] = [
  // Pryzma-owned (persistent rules)
  { rule: 'ROADS code-table values (gender, county, race, insurance, ASAM LOC, …)', where: 'pryzma', why: 'Spec-driven; same for every submission to OHA', evidence: '/api/lookups · code_values table' },
  { rule: 'Required-field enforcement (CPD, BHD, ADD, MCD, MOB, INS)', where: 'pryzma', why: 'EDI Spec v1.52 mandates these', evidence: '/api/validation · validation_rules table' },
  { rule: 'Field length / format checks (NPI = 9 digits, dates = CCYYMMDD, …)', where: 'pryzma', why: 'Spec-driven format compliance', evidence: 'validation_rules.validation_regex' },
  { rule: 'Cross-segment dependencies (MOB requires MCD, behavioral_health requires BHD)', where: 'pryzma', why: 'Transaction-shape rules from spec', evidence: 'validateTransactionSegments()' },
  { rule: 'Order rules: STATUS-before-NMS, transaction-id uniqueness', where: 'pryzma', why: 'Spec p.15, p.17', evidence: 'lib/cert-phases.ts · /api/v1/extract/nms' },
  { rule: 'Certification phase state machine (pending → status_cert_1 → … → certified)', where: 'pryzma', why: 'Spec Appendix B; one source of truth per provider', evidence: 'providers.certification_status · lib/cert-phases.ts' },
  { rule: 'Patient identity tracking (chart merge/split detection)', where: 'pryzma', why: 'Stable identity for ROADS reporting even if chart numbers change', evidence: 'client_profiles.external_ids' },

  // AMD-owned (entry-time rules)
  { rule: 'Form-level required fields, dropdown enforcement at chart entry', where: 'ehr', why: 'Closest to the clinician; prevents bad data at the source', evidence: 'AdvancedMD chart UI' },
  { rule: 'Workflow ordering inside the chart (admission → assessment → service → discharge)', where: 'ehr', why: 'AdvancedMD owns the patient lifecycle in its own model', evidence: 'AdvancedMD chart workflow' },
  { rule: 'Patient consent capture (BAA, release of information)', where: 'ehr', why: 'Compliance lives where the relationship is — not at the SRE', evidence: 'AdvancedMD chart' },
  { rule: 'Role-based access — who can submit, who can correct', where: 'ehr', why: 'AdvancedMD has the user/permission model', evidence: 'AdvancedMD user roles' },
  { rule: 'Veteran / employment / living-arrangement capture (ROADS-required, not in AMD demographics)', where: 'ehr', why: 'Pryzma rejects null on these — must be captured in intake form or note template', evidence: 'mapper.ts comment block' },

  // Shared / Pryzma is source of truth, AMD consumes
  { rule: 'Field-level validation', where: 'shared', why: 'AMD pre-checks via /api/validation for inline UX, Pryzma re-validates on submit. Defense in depth.', evidence: 'AMD sim PREFLIGHT button → /api/validation' },
  { rule: 'County resolution (ZIP → county)', where: 'shared', why: 'Pryzma offers ZIP-to-county convenience map; AMD must own a manual fallback for unmapped ZIPs', evidence: 'lib/vendors/advancedmd/mapper.ts OR_ZIP_TO_COUNTY' },
  { rule: 'Time windows (admit ≤7d, discharge ≤30d, status update ≤90d)', where: 'shared', why: 'AMD shows warnings as records age; Pryzma gates batches', evidence: '(future) batch precondition checks' },
];

const FLOW_STAGES = [
  {
    actor: 'AdvancedMD',
    actorIcon: <Stethoscope className="w-5 h-5 text-orange-600" />,
    actorColor: 'orange',
    description: 'Clinician enters patient data in chart. Form-level rules + dropdowns sourced from Pryzma\'s code tables prevent obvious bad data at the source.',
    rules: ['Required fields enforced at form entry', 'Dropdowns from /api/lookups', 'Optional inline preflight via /api/validation'],
    next: { label: 'Submit / sync', detail: 'POST /api/v1/extract' },
  },
  {
    actor: 'Pryzma SRE — Intake',
    actorIcon: <Database className="w-5 h-5 text-emerald-700" />,
    actorColor: 'emerald',
    description: 'Auth + validate + persist. Catches anything AdvancedMD missed. Hard-rejects on storage / format / identity / missing-required violations. Distinct from OHA rejections.',
    rules: [
      'API key auth (per-provider)',
      'Field validation against /api/validation rules',
      'Storage failures → /intake-errors (source=storage)',
      'Validation failures → /intake-errors (source=validation)',
      'Identity mismatches → /intake-errors (source=identity)',
      'NMS gate: STATUS must be accepted by OHA first (spec p.17)',
    ],
    next: { label: 'Pipeline run', detail: 'POST /api/pipeline (STATUS) or /api/pipeline/nms (SERVICE)' },
  },
  {
    actor: 'Pryzma SRE — Pipeline',
    actorIcon: <GitBranch className="w-5 h-5 text-emerald-700" />,
    actorColor: 'emerald',
    description: 'Builds the EDI flat file. Auto-prefixes CERT during cert phases per the state machine. Records the batch and marks included clients as "submitted".',
    rules: [
      'File format: HDR + segments + TRL, asterisk-delimited',
      'CERT prefix auto-applied based on provider.certification_status',
      'Cert vs production decided by lib/cert-phases.ts (operator can\'t skip cert)',
      'NMS records track membership in nms_batch_items (spec p.15: NMS IDs never reused)',
    ],
    next: { label: 'SFTP upload', detail: 'OHA ROADS sftp.roads.oha.oregon.gov' },
  },
  {
    actor: 'OHA ROADS',
    actorIcon: <Building2 className="w-5 h-5 text-green-800" />,
    actorColor: 'green',
    description: 'Oregon Health Authority\'s state reporting endpoint. Validates the file, returns results.xml with accepted + rejected transactions.',
    rules: [
      'Spec compliance check at OHA',
      'STATUS cert gating during cert phases',
      'Returns AA (accepted) or AE (rejected) per transaction',
    ],
    next: { label: 'results.xml', detail: 'POST /api/results/upload' },
  },
  {
    actor: 'Pryzma SRE — Results',
    actorIcon: <FileText className="w-5 h-5 text-emerald-700" />,
    actorColor: 'emerald',
    description: 'Parses results.xml, marks accepted/rejected per client, populates the rejection_queue with field-level OHA errors. Auto-advances cert phase on full acceptance.',
    rules: [
      'Accepted clients → submission_status="accepted"',
      'Rejected clients → submission_status="rejected" + rejection_queue rows',
      'STATUS acceptance unlocks NMS (sets nms_eligible_at)',
      'Cert file acceptance auto-advances provider.certification_status',
    ],
    next: { label: 'Operator fix loop', detail: '/rejections page → "Fix in AdvancedMD"' },
  },
  {
    actor: 'Operator + AdvancedMD — Fix loop',
    actorIcon: <Wrench className="w-5 h-5 text-orange-600" />,
    actorColor: 'orange',
    description: 'Rejections route the user back to AMD with the bad fields highlighted. Re-submission marks the rejection as fixed and queues the corrected record for the next batch.',
    rules: [
      'Each rejection links to /advancedmd-sim?fix={profile_id}&errors={fields}',
      'Bad fields highlighted red in the form',
      'Re-submit → rejection_queue.fixed = true → client status = "fixed" → next pipeline includes corrected record',
    ],
    next: null,
  },
];

const CERT_STEPS = [
  { code: 'pending', label: 'Pending', desc: 'Initial state — no OHA contact yet' },
  { code: 'registration', label: 'Registered', desc: 'Agency registered with OHA' },
  { code: 'credentials', label: 'Credentials', desc: 'P#, UPN, SFTP password received' },
  { code: 'sftp', label: 'SFTP OK', desc: 'SFTP connectivity confirmed' },
  { code: 'status_cert_1', label: 'STATUS Cert 1', desc: 'First STATUS cert file approved by OHA' },
  { code: 'status_cert_2', label: 'STATUS Cert 2', desc: 'Second STATUS cert file approved (STATUS certified — NMS now allowed)' },
  { code: 'nms_cert_1', label: 'NMS Cert 1', desc: 'First NMS cert file approved' },
  { code: 'nms_cert_2', label: 'NMS Cert 2', desc: 'Second NMS cert file approved (fully certified — production)' },
];

// Static class lookups — Tailwind scans source for literal class names at
// build time, so dynamic concatenation like `bg-${color}-50` produces classes
// that aren't in the compiled CSS. Keep these as full literal strings.
function stageHeaderClasses(color: string): string {
  // Solid bg-{color}-50 instead of bg-{color}-50/40 — fractional opacity
  // syntax wasn't surviving the Tailwind build / deploy reliably, leaving
  // headers transparent in the PDF. Solid 50-shade is light enough.
  switch (color) {
    case 'orange': return 'bg-orange-50 border-orange-100';
    case 'emerald': return 'bg-emerald-50 border-emerald-100';
    case 'green': return 'bg-green-50 border-green-100';
    default: return 'bg-gray-50 border-gray-100';
  }
}
function stageIconBorderClasses(color: string): string {
  switch (color) {
    case 'orange': return 'border-orange-200';
    case 'emerald': return 'border-emerald-200';
    case 'green': return 'border-green-200';
    default: return 'border-gray-200';
  }
}

function WhereBadge({ where }: { where: RuleRow['where'] }) {
  if (where === 'pryzma') return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wide"><Database className="w-3 h-3" /> Pryzma</span>;
  if (where === 'ehr') return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 text-[10px] font-bold uppercase tracking-wide"><Stethoscope className="w-3 h-3" /> AdvancedMD</span>;
  return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold uppercase tracking-wide"><GitBranch className="w-3 h-3" /> Both</span>;
}

export default function WorkflowPage() {
  const grouped = {
    pryzma: RULE_TAXONOMY.filter(r => r.where === 'pryzma'),
    ehr: RULE_TAXONOMY.filter(r => r.where === 'ehr'),
    shared: RULE_TAXONOMY.filter(r => r.where === 'shared'),
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <GitBranch className="w-6 h-6 text-green-600" />
              Workflow &amp; Rule Taxonomy
            </h1>
            <p className="text-sm text-gray-600 mt-1 max-w-3xl">
              How data flows from the clinician&apos;s chart in AdvancedMD, through Pryzma SRE,
              to Oregon Health Authority&apos;s ROADS endpoint, and back. Articulates which rules
              live in AdvancedMD vs Pryzma, and why.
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

        {/* Print-only header — only shows when printing */}
        <div className="hidden print:block print:mb-4">
          <div className="text-[10px] text-gray-500 uppercase tracking-wider">Pryzma SRE — Oregon ROADS</div>
          <div className="text-[10px] text-gray-500">Generated {new Date().toLocaleString()}</div>
        </div>

        {/* ===== Flow Diagram ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">End-to-end flow</h2>
          <p className="text-sm text-gray-600 mb-6">
            Each stage has its own validation surface and its own remediation path. A bad record
            can be caught at any stage — the further left it&apos;s caught, the cheaper the fix.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Top row: AMD → Pryzma → OHA */}
            <FlowNode
              icon={<Stethoscope className="w-6 h-6" />}
              title="AdvancedMD"
              subtitle="Chart entry"
              color="orange"
              points={['Clinician enters data', 'Form-level rules from /api/lookups', 'Optional preflight']}
            />
            <FlowNode
              icon={<Database className="w-6 h-6" />}
              title="Pryzma SRE"
              subtitle="Intake → Pipeline → Results"
              color="emerald"
              points={['Auth + validate + persist', 'Build EDI file (CERT or production)', 'Process OHA results']}
              isCenter
            />
            <FlowNode
              icon={<Building2 className="w-6 h-6" />}
              title="OHA ROADS"
              subtitle="Oregon Health Authority"
              color="green"
              points={['Spec compliance check', 'Cert gating', 'Returns results.xml']}
            />
          </div>

          {/* Arrows */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3 mb-3">
            <ArrowLabel left="POST /api/v1/extract" />
            <ArrowLabel left="SFTP upload (CERT or production)" />
            <ArrowLabel left="results.xml → /api/results/upload" reverse />
          </div>

          {/* Stage detail */}
          <div className="space-y-3 mt-8">
            {FLOW_STAGES.map((stage, idx) => (
              <div key={stage.actor} className="border border-gray-200 rounded-lg overflow-hidden">
                <div className={`flex items-start gap-3 p-4 border-b ${stageHeaderClasses(stage.actorColor)}`}>
                  <div className={`flex-shrink-0 w-9 h-9 rounded-full bg-white border flex items-center justify-center ${stageIconBorderClasses(stage.actorColor)}`}>
                    {stage.actorIcon}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-gray-500">STAGE {idx + 1}</span>
                      <h3 className="font-semibold text-gray-900">{stage.actor}</h3>
                    </div>
                    <p className="text-xs text-gray-600 mt-0.5">{stage.description}</p>
                  </div>
                </div>
                <div className="px-4 py-3 bg-white">
                  <ul className="space-y-1.5">
                    {stage.rules.map(r => (
                      <li key={r} className="flex items-start gap-2 text-xs text-gray-700">
                        <span className="text-emerald-600 font-bold flex-shrink-0 mt-0.5" aria-hidden="true">✓</span>
                        {r}
                      </li>
                    ))}
                  </ul>
                  {stage.next && (
                    <div className="mt-3 pt-3 border-t border-gray-100 flex items-center gap-2 text-[11px] text-gray-500">
                      <ArrowDown className="w-3 h-3" />
                      <span className="font-medium">{stage.next.label}:</span>
                      <code className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-700">{stage.next.detail}</code>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ===== Two-stage filter ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Two-stage error surface</h2>
          <p className="text-sm text-gray-600 mb-4">
            Errors are tracked separately depending on where they were caught. This is critical for the demo
            narrative: show clients we have defense in depth, not a black box.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ErrorStageCard
              title="Intake Errors"
              icon={<AlertOctagon className="w-5 h-5 text-orange-600" />}
              color="orange"
              when="Caught at Pryzma's boundary (/api/v1/extract)"
              types={['storage (length / type / FK)', 'validation (required / format / code)', 'identity (AMD ID changed)', 'auth (bad API key)']}
              link="/intake-errors"
            />
            <ErrorStageCard
              title="OHA Rejections"
              icon={<AlertTriangle className="w-5 h-5 text-red-600" />}
              color="red"
              when="Returned by OHA in results.xml after submission"
              types={['Spec validation that Pryzma\'s engine missed', 'Cross-batch / inter-record rules OHA enforces', 'Rare: OHA-side data quality flags']}
              link="/rejections"
            />
          </div>
          <p className="text-xs text-gray-500 mt-4">
            <Lock className="w-3 h-3 inline mr-1" />
            <strong>Goal:</strong> empty <code>/rejections</code>. Every error caught at <code>/intake-errors</code>
            instead is one fewer round-trip to OHA and one fewer wasted batch.
          </p>
        </section>

        {/* ===== Rule taxonomy ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Rule taxonomy — where each rule lives</h2>
          <p className="text-sm text-gray-600 mb-6">
            <strong>Pryzma owns persistent rules</strong> (anything from the OHA spec).
            <strong> AdvancedMD owns entry-time rules</strong> (form UX, workflow, role-based access).
            <strong> Shared rules</strong> live in Pryzma but AdvancedMD consumes them via <code>/api/lookups</code> + <code>/api/validation</code> for inline UX.
          </p>

          <RuleSection title="Pryzma (persistent, spec-driven)" rows={grouped.pryzma} accent="emerald" />
          <RuleSection title="AdvancedMD (entry-time, UX)" rows={grouped.ehr} accent="orange" />
          <RuleSection title="Shared — Pryzma is source of truth, AdvancedMD consumes" rows={grouped.shared} accent="blue" />
        </section>

        {/* ===== Cert state machine ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Certification state machine</h2>
          <p className="text-sm text-gray-600 mb-6">
            Per EDI Spec v1.52 Appendix B, every provider must complete this sequence before going live.
            Pryzma encodes the phase in <code>providers.certification_status</code> and auto-advances when OHA accepts a cert file.
          </p>
          <div className="flex flex-wrap items-center gap-1">
            {CERT_STEPS.map((step, idx) => (
              <div key={step.code} className="flex items-center gap-1">
                <div className="border border-gray-300 rounded-lg px-3 py-2 bg-gray-50">
                  <div className="text-[10px] font-mono text-gray-500 uppercase">{step.code}</div>
                  <div className="text-xs font-semibold text-gray-900">{step.label}</div>
                  <div className="text-[10px] text-gray-500 max-w-[140px]">{step.desc}</div>
                </div>
                {idx < CERT_STEPS.length - 1 && <ArrowRight className="w-3 h-3 text-gray-400" />}
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-4">
            Live phase per provider on the <a className="text-green-700 underline" href="/certification">/certification page</a>.
            File-mode decision logic in <code>lib/cert-phases.ts</code>.
          </p>
        </section>

        {/* ===== Order rules ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Order &amp; sequencing rules</h2>
          <p className="text-sm text-gray-600 mb-4">
            From EDI Spec v1.52. These are sequencing rules Pryzma enforces on every submission so OHA never sees an out-of-order file.
          </p>
          <div className="space-y-2 text-xs">
            <OrderRow num="p.17" rule="STATUS-before-NMS" detail="An error-free STATUS transaction must be received before NMS is accepted for that client. Pryzma gates at /api/v1/extract/nms via client_profiles.nms_eligible_at." />
            <OrderRow num="p.13" rule="Admission first" detail="First transaction for a client should be admission (status_tx_status=01). Mapper derives from BHD admission date; null falls through to required-field validation." />
            <OrderRow num="p.15" rule="STATUS Transaction_ID unique per batch only" detail="STATUS Transaction IDs are reusable across files but must be unique within a single batch." />
            <OrderRow num="p.15" rule="NMS Transaction_ID globally unique forever" detail="NMS Transaction IDs may NEVER be reused across any file ever. Pryzma enforces via UNIQUE constraint + pre-check at /api/v1/extract/nms." />
            <OrderRow num="App. B" rule="Cert sequence" detail="STATUS pass1 → STATUS pass2 → NMS pass1 → NMS pass2 → production. Pryzma blocks NMS until STATUS cert complete. Auto-advances on each acceptance." />
            <OrderRow num="p.13" rule="Time windows" detail="Admission ≤7 days, discharge ≤30 days, status updates ≤90 days. (Currently informational — not yet a blocking gate.)" />
          </div>
        </section>

        {/* ===== Patient reporting lifecycle ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Patient reporting lifecycle</h2>
          <p className="text-sm text-gray-600 mb-4">
            Each phase shows what happens in AdvancedMD, what Pryzma does with it, and what OHA returns. Same data flow as the high-level diagram above, but tracked across a single patient&apos;s chart from open to close.
          </p>
          <div className="space-y-3">
            <LifecycleRow
              phase="Intake (Admission)"
              tx="status_tx_status = 01 (Active)"
              window="≤ 7 days from start of treatment"
              amd="Clinician opens new chart in AdvancedMD: demographics screen, problem list (F-codes), intake note template (employment, living arrangement, veteran), insurance/billing, admission date."
              pryzma="Sync pulls demographics + problems + medications + notes via AMD API. Mapper aggregates into CPD + BHD segments. /api/v1/extract validates against ROADS rules; storage failures and missing required fields hard-reject to /intake-errors."
              oha="STATUS file submitted (CERT prefix during cert). OHA validates and returns results.xml. AA = Accepted (client unlocks NMS eligibility); AE = Rejected with field-level errors → /rejections queue."
            />
            <LifecycleRow
              phase="Update (Status review)"
              tx="status_tx_status = 01 (Active) — same code, new transaction"
              window="≥ every 90 days while patient is in treatment"
              amd="Progress notes, GAF score, treatment plan changes, insurance updates. Clinician works in chart normally — no separate ROADS form to fill."
              pryzma="Next sync detects changes via data_hash (covers CPD + BHD + ADD fields). Only re-submits if hash differs. Same intake validation applies."
              oha="STATUS update in next batch. Re-acceptance refreshes nms_eligible_at."
            />
            <LifecycleRow
              phase="Discharge"
              tx="status_tx_status = 03 (Tx Completed) — or 05/06/07/08/09/10 for non-routine endings"
              window="≤ 30 days from end of treatment"
              amd="Clinician sets discharge date in chart event or note template. Closes BHD episode. Optionally captures discharge reason if non-routine (left AMA, transferred, incarcerated, etc.)."
              pryzma="deriveClientTxStatus() sees discharge date populated → returns '03'. CPD field 27 changes from 01 to 03 in next pipeline run. STATUS submitted with the new code. Patient lifecycle closes for ROADS."
              oha="Final STATUS accepted. Client may be re-opened later only after this discharge is acknowledged (spec p.15: closed status required before re-admission)."
            />
            <LifecycleRow
              phase="Rejection / correction loop"
              tx="(any phase, any status code)"
              window="Until corrected — no time limit, but record stays in 'rejected' status until re-submitted"
              amd="/rejections row links back to AdvancedMD with the bad fields highlighted. Operator (or clinician) updates the chart at the source — same place the data was originally captured."
              pryzma="Re-submission on the same client_id detects hash change → status flips to 'fixed'. rejection_queue marked resolved. Next pipeline batch includes the corrected record."
              oha="Corrected STATUS in next batch. AA accepted closes the loop. Spec doesn&apos;t require corrections to use a special transaction_id — new id is fine."
            />
          </div>
        </section>

        {/* ===== Data capture map ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Data capture map — where ROADS fields come from in AdvancedMD</h2>
          <p className="text-sm text-gray-600 mb-4">
            Pryzma aggregates from AdvancedMD&apos;s native chart areas. Clinicians work in their normal screens; nothing duplicates the EHR&apos;s existing data entry.
          </p>
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-gray-50">
                <tr className="text-left text-[10px] text-gray-500 uppercase">
                  <th className="px-3 py-1.5 w-32">ROADS field</th>
                  <th className="px-3 py-1.5 w-44">AMD source</th>
                  <th className="px-3 py-1.5">How aggregated / derived</th>
                </tr>
              </thead>
              <tbody>
                <CaptureRow field="last_name, first_name, middle_name, dob, ssn" amd="Demographics screen" detail="Direct map from AMD demographics. SSN normalized (dashes stripped)." />
                <CaptureRow field="gender_identity" amd="Demographics — sex / gender_identity fields" detail="If AMD genderidentity is set (TM/TF/NB/OT), maps to ROADS code. Else falls back to sex (M/F → 01/02). Manual override possible at chart entry." />
                <CaptureRow field="marital_status" amd="Demographics — marital_status" detail="Code-table mapped (1→Never Married, 2→Now Married, …)." />
                <CaptureRow field="primary_race_ethnicity" amd="Demographics — races + ethnicityid" detail="Hispanic ethnicity wins over race when both set (per ROADS convention). Mapped to ROADS code table." />
                <CaptureRow field="county_of_residence / responsibility" amd="Address ZIP code" detail="ZIP-to-county auto-resolution covers ~75 most populous OR ZIPs. Unmapped ZIPs leave county null → Pryzma rejects → operator sets county directly." />
                <CaptureRow field="zip_code_of_residence" amd="Address ZIP" detail="First 5 digits only." />
                <CaptureRow field="client_id (chart number)" amd="AMD chartnumber" detail="Falls back to AMD internal patient.id if chartnumber unset. external_ids JSONB stores both for merge/split detection." />
                <CaptureRow field="diagnosis (BHD)" amd="Problem list — F-codes" detail="All active F-codes (ICD-10) joined pipe-delimited. Mapper filters to mental health / SUD diagnoses." />
                <CaptureRow field="bh_date_of_admission" amd="Problem list / chart event" detail="Earliest of relevant F-code problem dates. deriveClientTxStatus uses this to set status_tx_status=01 when present." />
                <CaptureRow field="bh_discharge_date" amd="Chart event or note template" detail="When set, deriveClientTxStatus flips to 03 (Tx Completed). Multi-episode handling: latest discharge wins." />
                <CaptureRow field="primary_insurance" amd="Insurance / billing" detail="Mapped from carcode prefix (MC→Medicare, MD/OHP→Medicaid, BC→Private, …). Defaults to 9 (Unknown) if no carrier matches." />
                <CaptureRow field="rendering_provider_id" amd="Provider record — NPI" detail="9-digit NPI per spec (BHD field 33 format)." />
                <CaptureRow field="treatment_service_setting" amd="Note template field" detail="Captured in admission/intake note template. Required by spec; if missing, intake validation rejects." />
                <CaptureRow field="employment, living, veteran, gaf_score, tobacco, pregnant" amd="Note template fields" detail="ROADS-specific items captured in the intake / progress note templates. Pryzma rejects null on the required ones so AMD must capture them — no silent defaults." />
                <CaptureRow field="medications (for SUD MAT)" amd="Medication list" detail="Mapper scans for buprenorphine/methadone/naltrexone to flag MAT for ADD segment." />
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-500 mt-3">
            <strong>Pattern:</strong> AdvancedMD captures data in its native chart locations; Pryzma aggregates them into ROADS-shaped submissions.
            No standalone state-reporting form for clinicians to fill out — and no clinician double-entry.
          </p>
        </section>

        {/* ===== Treatment status alignment ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Treatment status alignment</h2>
          <p className="text-sm text-gray-600 mb-4">
            The ROADS <code>client_tx_status</code> field (CPD #27) needs to stay aligned with what AdvancedMD&apos;s chart says is happening clinically. Misalignment (e.g. ROADS thinks &quot;active&quot; but the chart was closed) is a quiet failure mode that only surfaces months later.
          </p>

          <h3 className="text-sm font-bold text-gray-900 mt-4 mb-2">Derivation order</h3>
          <ol className="space-y-2 text-xs">
            <AlignmentStep n={1} title="Explicit override (chart wins)" detail="If AdvancedMD captures a ROADS-tx-status field in the intake or progress note template, that value is used as-is. Clinician judgment overrides any derivation. This is required for non-routine codes (02 Crisis, 05 AMA, 07 Transferred, 08 Incarcerated, 10 Death, …) — the system never invents these." />
            <AlignmentStep n={2} title="All admitted programs discharged" detail="For co-occurring patients (BH + SUD): only flip to 03 (Tx Completed) when EVERY program they're enrolled in has a discharge date. Closing one program with the other still active stays 01 (Active) — the patient is still in care." />
            <AlignmentStep n={3} title="At least one program admitted, no full discharge" detail="If the patient has an admission date for any program and not all programs are discharged, status = 01 (Active)." />
            <AlignmentStep n={4} title="No program signal" detail="Leave status null. Pryzma's required-field validation rejects the submission, forcing the EHR to capture explicit status before next batch. No silent defaults." />
          </ol>

          <h3 className="text-sm font-bold text-gray-900 mt-5 mb-2">Misalignment safeguards</h3>
          <ul className="space-y-1.5 text-xs text-gray-700">
            <li className="flex items-start gap-2"><span className="text-emerald-600 font-bold flex-shrink-0 mt-0.5" aria-hidden="true">✓</span><span><strong>No fabrication:</strong> mapper never invents a status code. If AMD doesn&apos;t supply enough signal, Pryzma rejects.</span></li>
            <li className="flex items-start gap-2"><span className="text-emerald-600 font-bold flex-shrink-0 mt-0.5" aria-hidden="true">✓</span><span><strong>Hash-based change detection:</strong> when AMD updates discharge date, the data_hash changes → record auto-flagged for re-submission with the new status code. No manual sync needed.</span></li>
            <li className="flex items-start gap-2"><span className="text-emerald-600 font-bold flex-shrink-0 mt-0.5" aria-hidden="true">✓</span><span><strong>Re-admission gate:</strong> per spec p.15, a client must have a closed/inactive STATUS submission before being reopened with a new admission date. Pryzma respects the order.</span></li>
            <li className="flex items-start gap-2"><span className="text-emerald-600 font-bold flex-shrink-0 mt-0.5" aria-hidden="true">✓</span><span><strong>Reconciliation view (planned):</strong> /clients page can surface chart-state vs last-submitted-state per patient so misalignments are visible before they become an OHA rejection.</span></li>
          </ul>

          <h3 className="text-sm font-bold text-gray-900 mt-5 mb-2">Common conflict cases</h3>
          <ul className="space-y-1.5 text-xs text-gray-700">
            <li><strong>Co-occurring patient, SUD ends but BH continues:</strong> patient stays status 01 (Active) until BH also has a discharge date. SUD-specific data (ADD segment with sud_discharge_date) reflects the program closure, but the patient&apos;s overall ROADS status doesn&apos;t flip prematurely.</li>
            <li><strong>Co-occurring patient, BH ends but SUD continues:</strong> mirror case — BHD has bh_discharge_date, ADD doesn&apos;t, status stays 01. Only when both close does status flip to 03.</li>
            <li><strong>Chart closed but no discharge date:</strong> mapper sees admission only → derives 01 (Active). Operator must capture discharge date in chart for it to flow. Rejection is &quot;by absence&quot; — not a false positive.</li>
            <li><strong>Crisis episode during BH treatment:</strong> requires explicit chart capture (status 02 = Crisis Services). Mapper won&apos;t derive crisis from BH-only signals.</li>
            <li><strong>Patient transferred to another facility:</strong> requires explicit status 07 (Transferred). Discharge date alone yields 03; operator must override at the chart.</li>
          </ul>
        </section>

        {/* ===== Hybrid programs + auditability ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Hybrid programs &amp; auditability</h2>
          <p className="text-sm text-gray-600 mb-4">
            Most behavioral health agencies run multiple service lines (mental health and SUD/recovery, sometimes plus crisis). Pryzma supports running all of them through a single AdvancedMD instance and a single ROADS submission stream — patients can be in one program, the other, or both simultaneously.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
            <div className="border border-gray-200 rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-gray-500">Mental health only</div>
              <code className="text-xs text-gray-900">treatment_type = behavioral_health</code>
              <div className="text-xs text-gray-600 mt-1">CPD + BHD segments. Most BH-only patients.</div>
            </div>
            <div className="border border-gray-200 rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-gray-500">SUD / Recovery only</div>
              <code className="text-xs text-gray-900">treatment_type = sud</code>
              <div className="text-xs text-gray-600 mt-1">CPD + BHD + ADD segments. Substance-specific reporting.</div>
            </div>
            <div className="border border-gray-200 rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-gray-500">Both (co-occurring)</div>
              <code className="text-xs text-gray-900">treatment_type = co_occurring</code>
              <div className="text-xs text-gray-600 mt-1">CPD + BHD + ADD. One patient, one submission, both programs reported together.</div>
            </div>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            <strong>Audit trail per patient:</strong> the <a className="text-green-700 underline" href="/clients">/clients</a> page is clickable. Selecting any patient opens an audit view showing:
          </p>
          <ul className="space-y-1 text-xs text-gray-700 ml-2">
            <li>• Identity card (name, DOB, chartnumber, external IDs, current submission status, ROADS treatment status)</li>
            <li>• All captured data per segment (CPD, BHD, ADD, MCD, MOB, INS) with populated/empty field counts</li>
            <li>• OHA rejection history (open + resolved, with batch and timestamp)</li>
            <li>• Pryzma intake errors (storage / validation / identity events)</li>
            <li>• NMS service records with batch membership</li>
            <li>• Last submission detail (batch number, file type, cert flag, results.xml path)</li>
          </ul>
          <p className="text-xs text-gray-500 mt-3">
            Every event has a timestamp and ties back to the batch / transaction that produced it. Reviewers can trace one patient end-to-end without opening multiple tools.
          </p>
        </section>

        {/* ===== Architecture rationale ===== */}
        <section className="bg-white border border-gray-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Architecture: why middleware vs. all-in-EHR</h2>
          <p className="text-sm text-gray-600 mb-4">
            Some EHRs build state reporting entirely inside the chart — a dedicated form clinicians fill out, EDI generation in-product, SFTP from the EHR. That works, but moves the spec-compliance burden to the EHR vendor and couples EDI logic to the chart UI. Pryzma takes a different tack:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-gray-200 rounded-lg p-4">
              <h3 className="text-sm font-bold text-gray-900 mb-2 flex items-center gap-1.5"><Stethoscope className="w-4 h-4 text-orange-600" /> AdvancedMD owns</h3>
              <ul className="space-y-1 text-xs text-gray-700">
                <li>• Chart UX — clinician&apos;s native workflow, no second tool</li>
                <li>• Data capture in normal chart locations (demographics, problems, notes)</li>
                <li>• Patient consent, role-based access, audit log</li>
                <li>• Source of truth for clinical data</li>
              </ul>
            </div>
            <div className="border border-gray-200 rounded-lg p-4">
              <h3 className="text-sm font-bold text-gray-900 mb-2 flex items-center gap-1.5"><Database className="w-4 h-4 text-emerald-700" /> Pryzma owns</h3>
              <ul className="space-y-1 text-xs text-gray-700">
                <li>• ROADS EDI v2 spec compliance (one place to update)</li>
                <li>• File generation, SFTP transport, results parsing</li>
                <li>• Cert state machine, time-window enforcement</li>
                <li>• Operator queues for intake errors and OHA rejections</li>
              </ul>
            </div>
          </div>

          <h3 className="text-sm font-bold text-gray-900 mt-5 mb-2">Why this split is the right one for AdvancedMD</h3>
          <ul className="space-y-1.5 text-xs text-gray-700">
            <li className="flex items-start gap-2"><span className="text-emerald-600 font-bold flex-shrink-0 mt-0.5" aria-hidden="true">✓</span><strong>Spec changes don&apos;t touch the chart.</strong> When OHA revises the EDI spec (data dictionary or v2 → v3), Pryzma&apos;s rule set updates. Clinicians notice nothing; operators see the new rules in /admin/workflow.</li>
            <li className="flex items-start gap-2"><span className="text-emerald-600 font-bold flex-shrink-0 mt-0.5" aria-hidden="true">✓</span><strong>No double-entry.</strong> Clinician captures patient data once in AdvancedMD&apos;s native screens. Pryzma aggregates into ROADS shape. No separate ROADS-only form.</li>
            <li className="flex items-start gap-2"><span className="text-emerald-600 font-bold flex-shrink-0 mt-0.5" aria-hidden="true">✓</span><strong>EDI complexity is centralized.</strong> Asterisk-delimited segment building, cert prefixing, transaction-id rules, results.xml parsing — these live in one place, tested once, deployed once.</li>
            <li className="flex items-start gap-2"><span className="text-emerald-600 font-bold flex-shrink-0 mt-0.5" aria-hidden="true">✓</span><strong>Operator visibility is dedicated.</strong> /intake-errors, /rejections, /certification, /admin/workflow are operator surfaces — not clinician-facing. Compliance staff get tools designed for compliance.</li>
            <li className="flex items-start gap-2"><span className="text-emerald-600 font-bold flex-shrink-0 mt-0.5" aria-hidden="true">✓</span><strong>From the clinician&apos;s view, nothing changed.</strong> They still document in AdvancedMD. Validation feedback (when surfaced inline) comes back through AdvancedMD&apos;s UI via the preflight API — chart UX is preserved.</li>
          </ul>
          <p className="text-xs text-gray-500 mt-4">
            The split is at the <em>technical</em> layer (compliance code lives in Pryzma), not the <em>user-visible</em> layer (clinicians see only AdvancedMD).
            Same outcome as all-in-EHR — data goes to OHA correctly — with the maintenance burden in the right place.
          </p>
        </section>

        {/* ===== AMD ↔ Pryzma contract ===== */}
        <section className="bg-gradient-to-r from-emerald-50 to-blue-50 border border-emerald-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">AdvancedMD ↔ Pryzma contract</h2>
          <p className="text-sm text-gray-700">
            AdvancedMD calls these Pryzma APIs to validate, submit, and resolve corrections:
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-gray-700">
            <li><code className="bg-white px-1.5 py-0.5 rounded">GET /api/lookups</code> — code tables for chart dropdowns</li>
            <li><code className="bg-white px-1.5 py-0.5 rounded">GET /api/validation</code> — full rule list</li>
            <li><code className="bg-white px-1.5 py-0.5 rounded">POST /api/validation</code> — preflight a record without committing</li>
            <li><code className="bg-white px-1.5 py-0.5 rounded">POST /api/v1/extract</code> — submit a STATUS record</li>
            <li><code className="bg-white px-1.5 py-0.5 rounded">POST /api/v1/extract/nms</code> — submit an NMS record</li>
          </ul>
          <p className="text-sm text-gray-700 mt-3">
            When OHA revises the spec, Pryzma&apos;s rule set updates centrally — AdvancedMD picks up the new
            constraints automatically through these APIs.
          </p>
        </section>
      </div>
    </div>
  );
}

// ============================================
// Subcomponents
// ============================================

function FlowNode({
  icon, title, subtitle, color, points, isCenter,
}: {
  icon: React.ReactNode; title: string; subtitle: string; color: string; points: string[]; isCenter?: boolean;
}) {
  const colorMap: Record<string, string> = {
    orange: 'border-orange-300 bg-orange-50',
    emerald: 'border-emerald-300 bg-emerald-50',
    green: 'border-green-300 bg-green-50',
  };
  return (
    <div className={`border-2 rounded-xl p-4 ${colorMap[color] || 'border-gray-300 bg-gray-50'} ${isCenter ? 'ring-2 ring-offset-2 ring-emerald-300' : ''}`}>
      <div className="flex items-center gap-2 mb-1">
        {icon}
        <div>
          <div className="font-semibold text-gray-900">{title}</div>
          <div className="text-[11px] text-gray-600">{subtitle}</div>
        </div>
      </div>
      <ul className="mt-3 space-y-1 text-xs text-gray-700">
        {points.map(p => <li key={p} className="flex items-start gap-1.5"><span className="text-gray-400">•</span> {p}</li>)}
      </ul>
    </div>
  );
}

function ArrowLabel({ left, reverse }: { left: string; reverse?: boolean }) {
  return (
    <div className="flex items-center justify-center text-[10px] text-gray-500">
      <code className="bg-gray-100 px-2 py-1 rounded font-mono">{left}</code>
      {reverse ? <ArrowRight className="w-3 h-3 ml-1 rotate-180" /> : <ArrowRight className="w-3 h-3 ml-1" />}
    </div>
  );
}

function ErrorStageCard({
  title, icon, color, when, types, link,
}: {
  title: string; icon: React.ReactNode; color: string; when: string; types: string[]; link: string;
}) {
  const colorMap: Record<string, string> = {
    orange: 'border-orange-300 bg-orange-50',
    red: 'border-red-300 bg-red-50',
  };
  return (
    <div className={`border rounded-lg p-4 ${colorMap[color]}`}>
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <h3 className="font-semibold text-gray-900">{title}</h3>
        <a href={link} className="ml-auto text-[11px] text-gray-600 hover:text-gray-900 underline">View →</a>
      </div>
      <p className="text-xs text-gray-700 mb-2">{when}</p>
      <ul className="space-y-1 text-xs text-gray-700">
        {types.map(t => <li key={t} className="flex items-start gap-1.5"><span className="text-gray-400">•</span> {t}</li>)}
      </ul>
    </div>
  );
}

function RuleSection({ title, rows, accent }: { title: string; rows: RuleRow[]; accent: string }) {
  const accentColor: Record<string, string> = {
    emerald: 'bg-emerald-100 text-emerald-900',
    orange: 'bg-orange-100 text-orange-900',
    blue: 'bg-blue-100 text-blue-900',
  };
  return (
    <div className="mb-5">
      <h3 className={`text-sm font-bold mb-2 px-2 py-1 rounded inline-block ${accentColor[accent]}`}>{title}</h3>
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-gray-50">
            <tr className="text-left text-[10px] text-gray-500 uppercase">
              <th className="px-3 py-1.5 w-24">Where</th>
              <th className="px-3 py-1.5">Rule</th>
              <th className="px-3 py-1.5 hidden md:table-cell">Why there</th>
              <th className="px-3 py-1.5 hidden md:table-cell w-56">Evidence</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-gray-100">
                <td className="px-3 py-2"><WhereBadge where={r.where} /></td>
                <td className="px-3 py-2 font-medium text-gray-900">{r.rule}</td>
                <td className="px-3 py-2 text-gray-600 hidden md:table-cell">{r.why}</td>
                <td className="px-3 py-2 text-gray-500 font-mono text-[10px] hidden md:table-cell">{r.evidence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function OrderRow({ num, rule, detail }: { num: string; rule: string; detail: string }) {
  return (
    <div className="flex gap-3 p-3 bg-gray-50 rounded-lg">
      <div className="flex-shrink-0 px-2 py-0.5 bg-white border border-gray-300 rounded text-[10px] font-mono font-bold text-gray-700 self-start">{num}</div>
      <div className="flex-1">
        <div className="font-semibold text-gray-900">{rule}</div>
        <div className="text-gray-600 mt-0.5">{detail}</div>
      </div>
    </div>
  );
}

function LifecycleRow({
  phase, tx, window: timeWindow, amd, pryzma, oha,
}: {
  phase: string; tx: string; window: string; amd: string; pryzma: string; oha: string;
}) {
  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="font-semibold text-gray-900">{phase}</div>
          <div className="flex items-center gap-3 text-[10px]">
            <code className="bg-white border border-gray-300 px-1.5 py-0.5 rounded text-gray-700">{tx}</code>
            <span className="text-gray-500">{timeWindow}</span>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-gray-200">
        <div className="p-3">
          <div className="flex items-center gap-1.5 mb-1.5"><Stethoscope className="w-3.5 h-3.5 text-orange-600" /> <span className="text-[10px] uppercase tracking-wider font-bold text-orange-800">AdvancedMD</span></div>
          <div className="text-xs text-gray-700">{amd}</div>
        </div>
        <div className="p-3">
          <div className="flex items-center gap-1.5 mb-1.5"><Database className="w-3.5 h-3.5 text-emerald-700" /> <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-800">Pryzma</span></div>
          <div className="text-xs text-gray-700">{pryzma}</div>
        </div>
        <div className="p-3">
          <div className="flex items-center gap-1.5 mb-1.5"><Building2 className="w-3.5 h-3.5 text-green-800" /> <span className="text-[10px] uppercase tracking-wider font-bold text-green-900">OHA ROADS</span></div>
          <div className="text-xs text-gray-700">{oha}</div>
        </div>
      </div>
    </div>
  );
}

function CaptureRow({ field, amd, detail }: { field: string; amd: string; detail: string }) {
  return (
    <tr className="border-t border-gray-100">
      <td className="px-3 py-2 font-mono text-[11px] text-gray-900 align-top">{field}</td>
      <td className="px-3 py-2 align-top"><span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-orange-800 text-[10px]"><Stethoscope className="w-3 h-3" />{amd}</span></td>
      <td className="px-3 py-2 text-gray-700 align-top">{detail}</td>
    </tr>
  );
}

function AlignmentStep({ n, title, detail }: { n: number; title: string; detail: string }) {
  return (
    <li className="flex gap-3 p-3 bg-gray-50 rounded-lg">
      <div className="flex-shrink-0 w-6 h-6 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center self-start">{n}</div>
      <div className="flex-1">
        <div className="font-semibold text-gray-900 text-xs">{title}</div>
        <div className="text-gray-600 mt-0.5 text-xs">{detail}</div>
      </div>
    </li>
  );
}
