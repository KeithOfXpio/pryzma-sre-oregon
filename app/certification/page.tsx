'use client';

import { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle,
  Clock,
  AlertTriangle,
  RefreshCw,
  Building2,
  Phone,
  Mail,
  ExternalLink,
  FileCheck,
  ArrowRight,
} from 'lucide-react';

interface Provider {
  id: number;
  facility_id: string;
  roads_id?: string;
  agency_name: string;
  contact_name: string;
  contact_phone: string;
  contact_email?: string;
  ehr_system: string;
  certification_status: string;
  active: boolean;
}

const CERT_STEPS = [
  {
    key: 'registration',
    label: 'Agency/Facility Registration with OHA',
    desc: 'Register your agency with OHA and obtain your P# and UPN credentials.',
  },
  {
    key: 'credentials',
    label: 'Received P#, UPN, and SFTP password',
    desc: 'OHA issues provider number, unique provider number, and SFTP credentials.',
  },
  {
    key: 'sftp',
    label: 'SFTP connectivity established',
    desc: 'Test SFTP connection to OHA servers and confirm file upload works.',
  },
  {
    key: 'status_cert_1',
    label: 'STATUS Certification File #1 submitted and approved',
    desc: 'First STATUS test file with 5-10 sample records, reviewed and approved by OHA.',
  },
  {
    key: 'status_cert_2',
    label: 'STATUS Certification File #2 submitted and approved',
    desc: 'Second STATUS test file with corrections from file #1 feedback.',
  },
  {
    key: 'nms_cert_1',
    label: 'NMS/SERVICE Certification File #1 submitted and approved',
    desc: 'First SERVICE (Non-Medicaid) test file, reviewed by OHA.',
  },
  {
    key: 'nms_cert_2',
    label: 'NMS/SERVICE Certification File #2 submitted and approved',
    desc: 'Second SERVICE test file with corrections from file #1 feedback.',
  },
  {
    key: 'certified',
    label: 'Full EDI certification received from OHA',
    desc: 'All test files approved. Agency cleared for production data submission.',
  },
];

const STATUS_ORDER = ['pending', 'registration', 'credentials', 'sftp', 'status_cert_1', 'status_cert_2', 'nms_cert_1', 'nms_cert_2', 'certified'];

export default function CertificationPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  function loadProviders() {
    setLoading(true);
    setError('');
    fetch('/api/customers')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(data => setProviders(data.providers || []))
      .catch(err => setError(`Failed to load providers: ${err.message}`))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadProviders();
  }, []);

  function getStepIndex(status: string) {
    const idx = STATUS_ORDER.indexOf(status);
    return idx === -1 ? 0 : idx;
  }

  function getProgressPercent(status: string) {
    const idx = getStepIndex(status);
    return Math.round((idx / (CERT_STEPS.length)) * 100);
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-green-600" />
            EDI Certification
          </h1>
          <p className="text-gray-500 mt-1">
            Track OHA ROADS certification progress. Providers must pass 2 STATUS + 2 NMS cert files before submitting live data.
          </p>
        </div>
        <button
          onClick={loadProviders}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-gray-700 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* OHA Contact Card */}
      <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-xl p-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="font-semibold text-green-900 flex items-center gap-2">
              <Building2 className="w-5 h-5" />
              Oregon Health Authority (OHA) - ROADS Certification
            </h2>
            <p className="text-sm text-green-700 mt-1">EDI certification is managed by the OHA ROADS team. Contact them for test file review and approval.</p>
          </div>
          <div className="flex flex-col gap-1.5 text-sm flex-shrink-0">
            <div className="flex items-center gap-2 text-green-800">
              <Phone className="w-4 h-4" />
              <span className="font-medium">Jodie Kraemer</span> &mdash; ROADS EDI Lead
            </div>
            <div className="flex items-center gap-2 text-green-800">
              <Mail className="w-4 h-4" />
              <span>jodie.kraemer@oha.oregon.gov</span>
            </div>
            <a
              href="https://www.oregon.gov/oha/HSD/AMH/Pages/ROADS.aspx"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-green-700 hover:text-green-900 font-medium"
            >
              <ExternalLink className="w-4 h-4" />
              OHA ROADS Documentation
            </a>
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-800 p-4 rounded-lg mb-6 text-sm">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
          <button onClick={loadProviders} className="ml-auto text-red-600 hover:text-red-800 font-medium flex items-center gap-1">
            <RefreshCw className="w-3 h-3" /> Retry
          </button>
        </div>
      )}

      {/* Loading */}
      {loading ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-10 text-center text-gray-400">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-3" />
          <p className="text-sm">Loading providers...</p>
        </div>
      ) : providers.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-10 text-center text-gray-400">
          <Building2 className="w-12 h-12 mx-auto mb-3 opacity-40" />
          <p className="text-sm font-medium">No providers registered</p>
          <p className="text-xs mt-1">Seed data first via <code className="bg-gray-100 px-1 rounded">POST /api/admin/seed</code></p>
        </div>
      ) : (
        <div className="space-y-6">
          {providers.map(provider => {
            const currentStep = getStepIndex(provider.certification_status);
            const progress = getProgressPercent(provider.certification_status);
            const isCertified = provider.certification_status === 'certified';

            return (
              <div key={provider.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                {/* Provider Header */}
                <div className="px-6 py-5 border-b border-gray-100">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                        <Building2 className="w-5 h-5 text-green-600" />
                        {provider.agency_name}
                      </h2>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-sm text-gray-500">
                        <span>Facility: <span className="font-mono text-gray-700">{provider.facility_id}</span></span>
                        {provider.roads_id && <span>ROADS ID: <span className="font-mono text-gray-700">{provider.roads_id}</span></span>}
                        <span>EHR: <span className="text-gray-700">{provider.ehr_system}</span></span>
                        <span>Contact: <span className="text-gray-700">{provider.contact_name}</span></span>
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold ${
                      isCertified
                        ? 'bg-green-100 text-green-800 border border-green-200'
                        : 'bg-yellow-100 text-yellow-800 border border-yellow-200'
                    }`}>
                      {isCertified ? <CheckCircle className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                      {isCertified ? 'Certified' : provider.certification_status}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-medium text-gray-500">Certification Progress</span>
                      <span className={`text-xs font-bold ${isCertified ? 'text-green-700' : 'text-gray-700'}`}>{progress}%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                      <div
                        className={`h-3 rounded-full transition-all duration-500 ${
                          isCertified ? 'bg-green-500' : progress > 50 ? 'bg-green-400' : 'bg-yellow-400'
                        }`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Timeline */}
                <div className="px-6 py-5">
                  <div className="relative">
                    {/* Vertical line */}
                    <div className="absolute left-4 top-3 bottom-3 w-0.5 bg-gray-200" />

                    <div className="space-y-4">
                      {CERT_STEPS.map((step, i) => {
                        const done = i < currentStep || (i === currentStep && isCertified);
                        const isCurrent = i === currentStep && !isCertified;

                        return (
                          <div key={i} className="relative flex items-start gap-4 pl-1">
                            {/* Circle */}
                            <div className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border-2 transition-all ${
                              done
                                ? 'bg-green-500 border-green-500 text-white'
                                : isCurrent
                                  ? 'bg-yellow-400 border-yellow-400 text-yellow-900 shadow-md shadow-yellow-200'
                                  : 'bg-white border-gray-300 text-gray-400'
                            }`}>
                              {done ? (
                                <CheckCircle className="w-4 h-4" />
                              ) : isCurrent ? (
                                <ArrowRight className="w-4 h-4" />
                              ) : (
                                <span className="text-xs font-bold">{i + 1}</span>
                              )}
                            </div>

                            {/* Content */}
                            <div className={`flex-1 pb-1 ${done ? 'opacity-60' : ''}`}>
                              <div className={`text-sm font-medium ${
                                done ? 'text-gray-400 line-through' :
                                isCurrent ? 'text-green-900' :
                                'text-gray-700'
                              }`}>
                                {step.label}
                              </div>
                              {(isCurrent || done) && (
                                <p className={`text-xs mt-0.5 ${done ? 'text-gray-400' : 'text-gray-500'}`}>
                                  {step.desc}
                                </p>
                              )}
                            </div>

                            {/* Status pill */}
                            {done && (
                              <span className="text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full font-medium flex-shrink-0">
                                Complete
                              </span>
                            )}
                            {isCurrent && (
                              <span className="text-xs text-yellow-700 bg-yellow-50 px-2 py-0.5 rounded-full font-medium flex-shrink-0 flex items-center gap-1">
                                <Clock className="w-3 h-3" /> In Progress
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
