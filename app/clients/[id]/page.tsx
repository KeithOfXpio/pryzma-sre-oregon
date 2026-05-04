'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  User,
  Calendar,
  MapPin,
  Stethoscope,
  Database,
  Building2,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  Wrench,
  Loader2,
  Users,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

interface AuditBundle {
  client: any;
  segments: {
    bhd: any | null;
    add: any | null;
    mcd: any | null;
    mob: any | null;
    ins: any | null;
  };
  rejections: any[];
  intake_errors: any[];
  last_batch: any | null;
  nms_records: any[];
  audit_metadata: { retrieved_at: string; notes: string[] };
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending submission',
  submitted: 'Submitted (awaiting OHA results)',
  accepted: 'Accepted by OHA',
  rejected: 'Rejected by OHA',
  fixed: 'Corrected, ready to resubmit',
};

const TX_STATUS_LABEL: Record<string, string> = {
  '01': 'Active / In treatment',
  '02': 'Crisis Services',
  '03': 'Treatment Completed',
  '04': 'Assessment Only',
  '05': 'Left against professional advice',
  '06': 'Service discontinued by facility',
  '07': 'Transferred',
  '08': 'Incarcerated',
  '09': 'Aged out',
  '10': 'Death',
  '11': 'Involuntary Services',
  '12': 'Stabilization Service',
  '13': 'REALD',
  '14': 'BHRN Active',
  '15': 'BHRN Discharged',
  '16': 'BHRN Screening Services',
};

const TREATMENT_TYPE_LABEL: Record<string, string> = {
  behavioral_health: 'Behavioral Health',
  sud: 'Substance Use Disorder',
  co_occurring: 'Co-occurring (BH + SUD)',
  mh_crisis: 'Mental Health Crisis',
  mobile_crisis: 'Mobile Crisis',
  involuntary: 'Involuntary',
  stabilization: 'Stabilization',
  bhrn: 'BHRN',
  reald: 'REALD',
};

export default function ClientAuditPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const { id } = params;
  const [data, setData] = useState<AuditBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/clients/${id}/audit`)
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(d => { if (!cancelled) setData(d); })
      .catch(e => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-800">
          {error || 'Failed to load audit data.'}
        </div>
      </div>
    );
  }

  const c = data.client;
  const openRejections = data.rejections.filter(r => !r.fixed);
  const fixedRejections = data.rejections.filter(r => r.fixed);
  const openIntakeErrors = data.intake_errors.filter(e => !e.resolved);
  const externalIds = c.external_ids || {};

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Back */}
        <button
          onClick={() => router.push('/clients')}
          className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="w-4 h-4" /> Back to clients
        </button>

        {/* Identity card */}
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 text-white flex items-center justify-center font-bold text-lg">
                {(c.first_name?.[0] || '') + (c.last_name?.[0] || '')}
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">
                  {c.last_name}, {c.first_name} {c.middle_name || ''}
                </h1>
                <div className="text-xs text-gray-500 font-mono mt-1">client_id: {c.client_id} · profile_id: {c.id}</div>
                <div className="flex flex-wrap gap-3 mt-3 text-xs text-gray-700">
                  {c.date_of_birth && <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> DOB {formatDate(c.date_of_birth)}</span>}
                  {c.zip_code_of_residence && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> ZIP {c.zip_code_of_residence}</span>}
                  {c.gender_identity && <span className="flex items-center gap-1"><User className="w-3 h-3" /> Gender {c.gender_identity}</span>}
                  {c.treatment_type && <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium">{TREATMENT_TYPE_LABEL[c.treatment_type] || c.treatment_type}</span>}
                </div>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <SubmissionStatusBadge status={c.submission_status} />
              {c.client_tx_status && (
                <span className="text-[11px] text-gray-600">
                  ROADS status: <code className="bg-gray-100 px-1 rounded">{c.client_tx_status}</code> {TX_STATUS_LABEL[c.client_tx_status] || ''}
                </span>
              )}
              {c.nms_eligible_at && (
                <span className="text-[11px] text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> NMS-eligible since {formatDateTime(c.nms_eligible_at)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Tiles */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Tile
            label="Open OHA rejections"
            value={openRejections.length}
            color={openRejections.length > 0 ? 'red' : 'gray'}
            icon={<AlertTriangle className="w-3 h-3" />}
          />
          <Tile
            label="Resolved rejections"
            value={fixedRejections.length}
            color="green"
            icon={<CheckCircle2 className="w-3 h-3" />}
          />
          <Tile
            label="Open intake errors"
            value={openIntakeErrors.length}
            color={openIntakeErrors.length > 0 ? 'orange' : 'gray'}
            icon={<AlertOctagon className="w-3 h-3" />}
          />
          <Tile
            label="NMS records"
            value={data.nms_records.length}
            color="blue"
            icon={<FileText className="w-3 h-3" />}
          />
        </div>

        {/* Last batch */}
        {data.last_batch && (
          <Section title="Last submission" icon={<FileText className="w-4 h-4" />}>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
              <KV label="Batch #" value={data.last_batch.batch_number} mono />
              <KV label="File" value={data.last_batch.file_type} />
              <KV label="Status" value={data.last_batch.status} />
              <KV label="Cert?" value={data.last_batch.is_certification ? 'CERT pass' : 'Production'} />
              <KV label="Submitted" value={formatDateTime(data.last_batch.created_at)} />
              <KV label="Accepted" value={String(data.last_batch.accepted_records ?? 0)} />
              <KV label="Rejected" value={String(data.last_batch.rejected_records ?? 0)} />
              <KV label="Results XML" value={data.last_batch.results_xml_path || '—'} />
              <KV label="Filename" value={data.last_batch.file_name} mono />
              <KV label="Completed" value={data.last_batch.completed_at ? formatDateTime(data.last_batch.completed_at) : '—'} />
            </div>
          </Section>
        )}

        {/* External IDs / identity tracking */}
        <Section title="Identity tracking (external IDs)" icon={<Users className="w-4 h-4" />}>
          {Object.keys(externalIds).length === 0 ? (
            <p className="text-xs text-gray-500">No external IDs recorded yet. Future EHR submissions will populate this.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {Object.entries(externalIds).map(([k, v]: any) => (
                <KV key={k} label={k} value={String(v)} mono />
              ))}
            </div>
          )}
          {data.intake_errors.filter(e => e.source === 'identity').length > 0 && (
            <div className="mt-3 pt-3 border-t border-gray-100">
              <div className="text-[10px] uppercase tracking-wider text-gray-500 mb-1.5">Identity events</div>
              <ul className="space-y-1 text-xs">
                {data.intake_errors.filter(e => e.source === 'identity').map(e => (
                  <li key={e.id} className="text-gray-700"><Clock className="w-3 h-3 inline mr-1 text-gray-400" />{formatDateTime(e.created_at)} — {e.error_message}</li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        {/* Captured data per segment */}
        <Section title="Captured data — by segment" icon={<Database className="w-4 h-4" />}>
          <SegmentBlock title="CPD (Client Profile)" segment="CPD" record={c} fields={[
            ['facility_id', 'Facility ID'],
            ['client_id', 'Client ID (chartnumber)'],
            ['last_name', 'Last name'],
            ['first_name', 'First name'],
            ['middle_name', 'Middle name'],
            ['date_of_birth', 'DOB'],
            ['ssn', 'SSN'],
            ['gender_identity', 'Gender Identity'],
            ['marital_status', 'Marital Status'],
            ['primary_race_ethnicity', 'Primary Race/Ethnicity'],
            ['veteran', 'Veteran'],
            ['client_tx_status', 'Treatment Status'],
            ['competitive_employment', 'Competitive Employment'],
            ['living_arrangement', 'Living Arrangement'],
            ['county_of_residence', 'County (residence)'],
            ['county_of_responsibility', 'County (responsibility)'],
            ['zip_code_of_residence', 'ZIP'],
            ['assessment_screening_date', 'Assessment Screening Date'],
          ]} />
          {data.segments.bhd && (
            <SegmentBlock title="BHD (Behavioral Health Data)" segment="BHD" record={data.segments.bhd} fields={[
              ['bh_date_of_admission', 'BH Admission Date'],
              ['bh_discharge_date', 'BH Discharge Date'],
              ['last_seen_date', 'Last Seen Date'],
              ['diagnosis', 'Diagnosis (ICD-10)'],
              ['gaf_score', 'GAF Score'],
              ['primary_health_insurance', 'Primary Health Insurance'],
              ['tobacco_use', 'Tobacco Use'],
              ['pregnant', 'Pregnant'],
              ['treatment_service_setting', 'Treatment Service Setting'],
              ['rendering_provider_id', 'Rendering Provider ID'],
              ['substance_use_reported', 'Substance Use Reported'],
            ]} />
          )}
          {data.segments.add && (
            <SegmentBlock title="ADD (Addiction Detail)" segment="ADD" record={data.segments.add} fields={[
              ['sud_admission_date', 'SUD Admission Date'],
              ['sud_discharge_date', 'SUD Discharge Date'],
              ['client_last_contact_sud', 'Last Contact (SUD)'],
              ['sud_treatment_status', 'SUD Treatment Status'],
              ['addiction_assessed_loc', 'Assessed LOC (ASAM)'],
              ['addiction_current_loc', 'Current LOC (ASAM)'],
              ['frequency_self_help', 'Frequency Self-Help'],
              ['positive_tests', 'Positive Tests'],
              ['duii_completion_date', 'DUII Completion Date'],
            ]} />
          )}
          {data.segments.mcd && (
            <SegmentBlock title="MCD (Mental Health Crisis)" segment="MCD" record={data.segments.mcd} fields={[
              ['date_of_service', 'Date of Service'],
              ['time_of_service', 'Time of Service'],
              ['place_of_service', 'Place of Service'],
              ['diagnosis', 'Diagnosis'],
              ['danger_suicide', 'Danger: Suicide'],
              ['danger_self_harm', 'Danger: Self-Harm'],
              ['danger_others', 'Danger: Others'],
              ['danger_property', 'Danger: Property'],
            ]} />
          )}
          {data.segments.mob && (
            <SegmentBlock title="MOB (Mobile Crisis)" segment="MOB" record={data.segments.mob} fields={[
              ['date_received_call', 'Date Received Call'],
              ['time_received_call', 'Time Received Call'],
              ['dispatch_location', 'Dispatch Location'],
              ['responder', 'Responder'],
              ['reason_for_dispatch', 'Reason for Dispatch'],
              ['dispatch_date', 'Dispatch Date'],
              ['date_arrived', 'Date Arrived'],
            ]} />
          )}
        </Section>

        {/* OHA rejections */}
        <Section
          title={`OHA rejections (${data.rejections.length})`}
          icon={<AlertTriangle className="w-4 h-4" />}
          headerAction={openRejections.length > 0 && (
            <a href={`/advancedmd-sim?fix=${c.id}&errors=${encodeURIComponent(openRejections.map((r: any) => r.field_name).filter(Boolean).join(','))}`}
               className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold text-white hover:opacity-90"
               style={{ backgroundColor: '#fc6719' }}>
              <Wrench className="w-3 h-3" /> Fix in AdvancedMD
            </a>
          )}
        >
          {data.rejections.length === 0 ? (
            <p className="text-xs text-gray-500">No OHA rejections for this patient. Clean lifecycle.</p>
          ) : (
            <ul className="space-y-1.5">
              {data.rejections.map(r => (
                <li key={r.id} className={`flex items-start gap-2 p-2 rounded text-xs ${r.fixed ? 'bg-gray-50 text-gray-500' : 'bg-red-50 text-red-900'}`}>
                  {r.fixed ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600 flex-shrink-0 mt-0.5" /> : <XCircle className="w-3.5 h-3.5 text-red-600 flex-shrink-0 mt-0.5" />}
                  <div className="flex-1">
                    <div>
                      <span className="font-mono text-[10px] text-gray-500 mr-2">{formatDateTime(r.created_at)}</span>
                      <strong>{r.segment || '—'}</strong> · {r.field_name || r.error_code} · {r.error_message}
                    </div>
                    {r.fixed && r.fixed_at && (
                      <div className="text-[10px] text-gray-500 mt-0.5">Resolved {formatDateTime(r.fixed_at)}</div>
                    )}
                    <div className="text-[10px] text-gray-500 mt-0.5">
                      Batch #{r.batch_number} {r.is_certification ? '(CERT)' : ''} · transaction_id: <code>{r.transaction_id}</code>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {/* Intake errors */}
        <Section title={`Intake errors — Pryzma boundary (${data.intake_errors.length})`} icon={<AlertOctagon className="w-4 h-4" />}>
          {data.intake_errors.length === 0 ? (
            <p className="text-xs text-gray-500">No intake errors. Submissions for this patient have passed Pryzma&apos;s validation cleanly.</p>
          ) : (
            <ul className="space-y-1.5">
              {data.intake_errors.map(e => (
                <li key={e.id} className={`flex items-start gap-2 p-2 rounded text-xs ${e.resolved ? 'bg-gray-50 text-gray-500' : 'bg-orange-50 text-orange-900'}`}>
                  <span className="px-1.5 py-0.5 rounded bg-white border border-current text-[9px] font-bold uppercase tracking-wider flex-shrink-0">{e.source}</span>
                  <div className="flex-1">
                    <span className="font-mono text-[10px] text-gray-500 mr-2">{formatDateTime(e.created_at)}</span>
                    {e.segment && <strong>{e.segment}</strong>}{e.field_name && <span> · {e.field_name}</span>} · {e.error_message}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {/* NMS records */}
        {data.nms_records.length > 0 && (
          <Section title={`NMS service records (${data.nms_records.length})`} icon={<FileText className="w-4 h-4" />}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-50">
                  <tr className="text-left text-[10px] text-gray-500 uppercase">
                    <th className="px-3 py-1.5">Service date</th>
                    <th className="px-3 py-1.5">Procedure</th>
                    <th className="px-3 py-1.5">Units</th>
                    <th className="px-3 py-1.5">Charges</th>
                    <th className="px-3 py-1.5">Service Tx ID</th>
                    <th className="px-3 py-1.5">Batch</th>
                  </tr>
                </thead>
                <tbody>
                  {data.nms_records.map((n: any) => (
                    <tr key={n.id} className="border-t border-gray-100">
                      <td className="px-3 py-1.5 font-mono">{formatDate(n.service_date)}</td>
                      <td className="px-3 py-1.5 font-mono">{n.procedure_code}</td>
                      <td className="px-3 py-1.5">{n.units}</td>
                      <td className="px-3 py-1.5">${Number(n.charges).toFixed(2)}</td>
                      <td className="px-3 py-1.5 font-mono text-[10px]">{n.service_transaction_id}</td>
                      <td className="px-3 py-1.5">{n.batch_number ? `#${n.batch_number} (${n.batch_status})` : <span className="text-gray-400">not yet batched</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        )}

        {/* Audit metadata */}
        <Section title="Audit metadata" icon={<ShieldCheck className="w-4 h-4" />}>
          <div className="text-[11px] text-gray-600">
            <div>Retrieved: <code>{data.audit_metadata.retrieved_at}</code></div>
            <ul className="mt-2 space-y-1 list-disc list-inside text-gray-500">
              {data.audit_metadata.notes.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          </div>
        </Section>
      </div>
    </div>
  );
}

// ============================================
// Subcomponents
// ============================================

function Section({ title, icon, headerAction, children }: { title: string; icon: React.ReactNode; headerAction?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-gray-200 rounded-xl">
      <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
        <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-1.5">
          {icon} {title}
        </h2>
        {headerAction}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Tile({ label, value, color, icon }: { label: string; value: number; color: string; icon: React.ReactNode }) {
  const colorMap: Record<string, string> = {
    red: 'bg-red-50 border-red-200 text-red-900',
    orange: 'bg-orange-50 border-orange-200 text-orange-900',
    green: 'bg-green-50 border-green-200 text-green-900',
    blue: 'bg-blue-50 border-blue-200 text-blue-900',
    gray: 'bg-gray-50 border-gray-200 text-gray-700',
  };
  return (
    <div className={`border rounded-lg p-3 ${colorMap[color] || colorMap.gray}`}>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-[10px] uppercase tracking-wider flex items-center gap-1">{icon} {label}</div>
    </div>
  );
}

function KV({ label, value, mono }: { label: string; value: any; mono?: boolean }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-gray-500">{label}</div>
      <div className={`text-gray-900 ${mono ? 'font-mono' : ''}`}>{value || <span className="text-gray-300">—</span>}</div>
    </div>
  );
}

function SegmentBlock({ title, segment, record, fields }: { title: string; segment: string; record: any; fields: [string, string][] }) {
  const [expanded, setExpanded] = useState(true);
  const populated = fields.filter(([k]) => record[k] != null && record[k] !== '');
  const empty = fields.filter(([k]) => !(record[k] != null && record[k] !== ''));
  return (
    <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 hover:bg-gray-100 transition-colors"
      >
        <div className="flex items-center gap-2 text-xs">
          {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          <span className="px-1.5 py-0.5 rounded bg-white border border-gray-300 font-mono font-bold text-[10px]">{segment}</span>
          <span className="font-medium text-gray-900">{title}</span>
        </div>
        <span className="text-[10px] text-gray-500">{populated.length}/{fields.length} fields populated</span>
      </button>
      {expanded && (
        <div className="p-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {populated.map(([k, label]) => (
              <KV key={k} label={label} value={Array.isArray(record[k]) ? record[k].join(', ') : String(record[k])} />
            ))}
          </div>
          {empty.length > 0 && (
            <div className="mt-3 pt-3 border-t border-gray-100">
              <div className="text-[10px] uppercase tracking-wider text-gray-400 mb-1">Empty ({empty.length})</div>
              <div className="text-[11px] text-gray-400">{empty.map(([, label]) => label).join(' · ')}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SubmissionStatusBadge({ status }: { status: string }) {
  const colorMap: Record<string, string> = {
    pending: 'bg-gray-100 text-gray-700 border-gray-300',
    submitted: 'bg-blue-100 text-blue-800 border-blue-300',
    accepted: 'bg-green-100 text-green-800 border-green-300',
    rejected: 'bg-red-100 text-red-800 border-red-300',
    fixed: 'bg-amber-100 text-amber-800 border-amber-300',
  };
  return (
    <span className={`px-3 py-1 rounded-full border text-xs font-semibold ${colorMap[status] || colorMap.pending}`}>
      {STATUS_LABEL[status] || status}
    </span>
  );
}

function formatDate(s: string | null | undefined) {
  if (!s) return '—';
  // ROADS dates are CCYYMMDD; ISO is also accepted
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  if (s.includes('T')) return s.slice(0, 10);
  return s;
}
function formatDateTime(s: string | null | undefined) {
  if (!s) return '—';
  return new Date(s).toLocaleString();
}
