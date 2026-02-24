'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  Building2,
  ArrowLeft,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Globe,
  Users,
  Upload,
  Plus,
  RefreshCw,
  ExternalLink,
  Database,
  Code,
  Mail,
  Phone,
} from 'lucide-react';

interface AgencyContact {
  id: number;
  contact_type: string;
  name: string;
  title: string | null;
  email: string;
  phone: string | null;
  notify_on_spec_change: number;
  notify_on_breaking_change: number;
}

interface SpecDocument {
  id: number;
  document_type: string;
  title: string;
  version: string | null;
  status: string;
  created_at: string;
}

interface CodeTable {
  id: number;
  table_name: string;
  hl7_segment: string | null;
  hl7_field: string | null;
  status: string;
}

interface SpecChange {
  id: number;
  change_type: string;
  severity: string;
  description: string;
  status: string;
  created_at: string;
}

interface UrlMonitor {
  id: number;
  url: string;
  monitor_type: string;
  enabled: number;
  last_check: string | null;
}

interface AgencyDetail {
  id: number;
  code: string;
  name: string;
  full_name: string | null;
  state_code: string;
  agency_type: string;
  website_url: string | null;
  spec_url: string | null;
  hl7_version: string;
  message_types: string;
  timezone: string;
  active: number;
  check_frequency_hours: number;
  last_spec_check: string | null;
  created_at: string;
  contacts: AgencyContact[];
  documents: SpecDocument[];
  codeTables: CodeTable[];
  changes: SpecChange[];
  monitors: UrlMonitor[];
}

export default function AgencyDetailPage() {
  const params = useParams();
  const agencyId = params.agencyId as string;
  const [agency, setAgency] = useState<AgencyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    fetchAgency();
  }, [agencyId]);

  async function fetchAgency() {
    setLoading(true);
    try {
      const response = await fetch(`/api/spec-manager/agencies/${agencyId}`);
      if (response.ok) {
        const data = await response.json();
        setAgency(data.data);
      }
    } catch (error) {
      console.error('Failed to fetch agency:', error);
    } finally {
      setLoading(false);
    }
  }

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'breaking':
        return <span className="px-2 py-1 bg-red-200 text-red-800 rounded-full text-xs font-bold">BREAKING</span>;
      case 'major':
        return <span className="px-2 py-1 bg-orange-200 text-orange-800 rounded-full text-xs font-bold">MAJOR</span>;
      case 'minor':
        return <span className="px-2 py-1 bg-yellow-200 text-yellow-800 rounded-full text-xs font-bold">MINOR</span>;
      default:
        return <span className="px-2 py-1 bg-gray-200 text-gray-800 rounded-full text-xs font-bold">{severity.toUpperCase()}</span>;
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-xl shadow-lg p-12 text-center">
          <RefreshCw className="w-12 h-12 mx-auto text-purple-600 animate-spin mb-4" />
          <p className="text-gray-800 font-medium">Loading agency details...</p>
        </div>
      </div>
    );
  }

  if (!agency) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-xl shadow-lg p-12 text-center">
          <Building2 className="w-12 h-12 mx-auto text-gray-600 mb-4" />
          <p className="text-gray-800 font-medium">Agency not found</p>
          <Link href="/spec-manager/agencies" className="mt-4 inline-flex items-center gap-2 text-purple-600 font-bold hover:underline">
            <ArrowLeft className="w-4 h-4" /> Back to agencies
          </Link>
        </div>
      </div>
    );
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Building2 },
    { id: 'documents', label: 'Documents', icon: FileText, count: agency.documents.length },
    { id: 'code-tables', label: 'Code Tables', icon: Database, count: agency.codeTables.length },
    { id: 'changes', label: 'Changes', icon: AlertTriangle, count: agency.changes.length },
    { id: 'contacts', label: 'Contacts', icon: Users, count: agency.contacts.length },
    { id: 'monitors', label: 'Monitors', icon: Globe, count: agency.monitors.length },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/spec-manager/agencies" className="p-2 hover:bg-gray-100 rounded-lg">
              <ArrowLeft className="w-6 h-6 text-gray-600" />
            </Link>
            <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
              <span className="text-xl font-bold text-purple-600">{agency.state_code}</span>
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{agency.name}</h1>
              <p className="text-gray-800">
                {agency.full_name || agency.code} • HL7 v{agency.hl7_version}
              </p>
            </div>
            {agency.active ? (
              <span className="ml-4 px-3 py-1 bg-green-100 text-green-800 rounded-full font-bold text-sm">
                Active
              </span>
            ) : (
              <span className="ml-4 px-3 py-1 bg-gray-100 text-gray-600 rounded-full font-bold text-sm">
                Inactive
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {agency.website_url && (
              <a
                href={agency.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-900 font-bold rounded-lg hover:bg-gray-200"
              >
                <ExternalLink className="w-4 h-4" />
                Website
              </a>
            )}
            <Link
              href={`/spec-manager/documents/upload?agency=${agency.id}`}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700"
            >
              <Upload className="w-4 h-4" />
              Upload Spec
            </Link>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-lg mb-6">
        <div className="flex border-b-2 border-gray-200">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-6 py-4 font-bold transition-colors ${
                activeTab === tab.id
                  ? 'text-purple-600 border-b-2 border-purple-600 -mb-0.5'
                  : 'text-gray-600 hover:text-purple-600'
              }`}
            >
              <tab.icon className="w-5 h-5" />
              {tab.label}
              {tab.count !== undefined && tab.count > 0 && (
                <span className={`ml-1 px-2 py-0.5 rounded-full text-xs ${
                  activeTab === tab.id ? 'bg-purple-100 text-purple-800' : 'bg-gray-100 text-gray-600'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="p-6">
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-2 gap-6">
              <div>
                <h3 className="font-bold text-gray-900 text-lg mb-4">Agency Information</h3>
                <dl className="space-y-3">
                  <div className="flex">
                    <dt className="w-40 text-gray-600 font-medium">Code:</dt>
                    <dd className="font-mono font-bold text-gray-900">{agency.code}</dd>
                  </div>
                  <div className="flex">
                    <dt className="w-40 text-gray-600 font-medium">State:</dt>
                    <dd className="font-bold text-gray-900">{agency.state_code}</dd>
                  </div>
                  <div className="flex">
                    <dt className="w-40 text-gray-600 font-medium">Type:</dt>
                    <dd className="font-bold text-gray-900 capitalize">{agency.agency_type}</dd>
                  </div>
                  <div className="flex">
                    <dt className="w-40 text-gray-600 font-medium">HL7 Version:</dt>
                    <dd className="font-bold text-gray-900">{agency.hl7_version}</dd>
                  </div>
                  <div className="flex">
                    <dt className="w-40 text-gray-600 font-medium">Message Types:</dt>
                    <dd className="font-mono text-gray-900">{agency.message_types}</dd>
                  </div>
                  <div className="flex">
                    <dt className="w-40 text-gray-600 font-medium">Timezone:</dt>
                    <dd className="text-gray-900">{agency.timezone}</dd>
                  </div>
                  <div className="flex">
                    <dt className="w-40 text-gray-600 font-medium">Check Frequency:</dt>
                    <dd className="text-gray-900">Every {agency.check_frequency_hours} hours</dd>
                  </div>
                </dl>
              </div>
              <div>
                <h3 className="font-bold text-gray-900 text-lg mb-4">Quick Stats</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-purple-50 border-2 border-purple-200 rounded-lg p-4 text-center">
                    <FileText className="w-8 h-8 mx-auto text-purple-600 mb-2" />
                    <div className="text-2xl font-bold text-purple-800">{agency.documents.length}</div>
                    <div className="text-sm font-bold text-purple-700">Documents</div>
                  </div>
                  <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-4 text-center">
                    <Database className="w-8 h-8 mx-auto text-blue-600 mb-2" />
                    <div className="text-2xl font-bold text-blue-800">{agency.codeTables.length}</div>
                    <div className="text-sm font-bold text-blue-700">Code Tables</div>
                  </div>
                  <div className="bg-yellow-50 border-2 border-yellow-200 rounded-lg p-4 text-center">
                    <AlertTriangle className="w-8 h-8 mx-auto text-yellow-600 mb-2" />
                    <div className="text-2xl font-bold text-yellow-800">{agency.changes.length}</div>
                    <div className="text-sm font-bold text-yellow-700">Pending Changes</div>
                  </div>
                  <div className="bg-green-50 border-2 border-green-200 rounded-lg p-4 text-center">
                    <Globe className="w-8 h-8 mx-auto text-green-600 mb-2" />
                    <div className="text-2xl font-bold text-green-800">{agency.monitors.filter(m => m.enabled).length}</div>
                    <div className="text-sm font-bold text-green-700">Active Monitors</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Documents Tab */}
          {activeTab === 'documents' && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900 text-lg">Specification Documents</h3>
                <Link
                  href={`/spec-manager/documents/upload?agency=${agency.id}`}
                  className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700"
                >
                  <Upload className="w-4 h-4" />
                  Upload Document
                </Link>
              </div>
              {agency.documents.length === 0 ? (
                <div className="text-center py-8 bg-gray-50 rounded-lg">
                  <FileText className="w-12 h-12 mx-auto text-gray-600 mb-3" />
                  <p className="text-gray-800 font-medium">No documents uploaded yet</p>
                </div>
              ) : (
                <table className="w-full">
                  <thead>
                    <tr className="border-b-2 border-gray-200">
                      <th className="text-left p-3 font-bold text-gray-900">Title</th>
                      <th className="text-left p-3 font-bold text-gray-900">Type</th>
                      <th className="text-left p-3 font-bold text-gray-900">Version</th>
                      <th className="text-left p-3 font-bold text-gray-900">Status</th>
                      <th className="text-left p-3 font-bold text-gray-900">Uploaded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agency.documents.map((doc) => (
                      <tr key={doc.id} className="border-b border-gray-200 hover:bg-gray-50">
                        <td className="p-3 font-bold text-gray-900">{doc.title}</td>
                        <td className="p-3 text-gray-800">{doc.document_type}</td>
                        <td className="p-3 font-mono text-gray-800">{doc.version || '-'}</td>
                        <td className="p-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                            doc.status === 'active' ? 'bg-green-100 text-green-800' :
                            doc.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                            'bg-gray-100 text-gray-800'
                          }`}>
                            {doc.status.toUpperCase()}
                          </span>
                        </td>
                        <td className="p-3 text-gray-600">{new Date(doc.created_at).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Code Tables Tab */}
          {activeTab === 'code-tables' && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900 text-lg">Code Tables</h3>
                <button className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700">
                  <Plus className="w-4 h-4" />
                  Add Code Table
                </button>
              </div>
              {agency.codeTables.length === 0 ? (
                <div className="text-center py-8 bg-gray-50 rounded-lg">
                  <Database className="w-12 h-12 mx-auto text-gray-600 mb-3" />
                  <p className="text-gray-800 font-medium">No code tables defined yet</p>
                  <p className="text-gray-600 text-sm mt-1">Upload a spec document to extract code tables automatically</p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-4">
                  {agency.codeTables.map((table) => (
                    <div key={table.id} className="border-2 border-gray-200 rounded-lg p-4 hover:border-purple-300">
                      <div className="flex items-center gap-2 mb-2">
                        <Code className="w-5 h-5 text-purple-600" />
                        <span className="font-bold text-gray-900">{table.table_name}</span>
                      </div>
                      {table.hl7_segment && (
                        <div className="text-sm text-gray-600">
                          {table.hl7_segment}-{table.hl7_field}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Changes Tab */}
          {activeTab === 'changes' && (
            <div>
              <h3 className="font-bold text-gray-900 text-lg mb-4">Pending Changes</h3>
              {agency.changes.length === 0 ? (
                <div className="text-center py-8 bg-green-50 rounded-lg">
                  <CheckCircle2 className="w-12 h-12 mx-auto text-green-500 mb-3" />
                  <p className="text-gray-800 font-medium">No pending changes!</p>
                  <p className="text-gray-600 text-sm mt-1">All specifications are up to date</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {agency.changes.map((change) => (
                    <div key={change.id} className="border-2 border-gray-200 rounded-lg p-4 hover:border-purple-300">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold text-gray-900">{change.description}</div>
                          <div className="text-sm text-gray-600 mt-1">
                            {change.change_type} • {new Date(change.created_at).toLocaleDateString()}
                          </div>
                        </div>
                        {getSeverityBadge(change.severity)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Contacts Tab */}
          {activeTab === 'contacts' && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900 text-lg">Agency Contacts</h3>
                <button className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700">
                  <Plus className="w-4 h-4" />
                  Add Contact
                </button>
              </div>
              {agency.contacts.length === 0 ? (
                <div className="text-center py-8 bg-gray-50 rounded-lg">
                  <Users className="w-12 h-12 mx-auto text-gray-600 mb-3" />
                  <p className="text-gray-800 font-medium">No contacts added yet</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  {agency.contacts.map((contact) => (
                    <div key={contact.id} className="border-2 border-gray-200 rounded-lg p-4">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center">
                          <Users className="w-5 h-5 text-purple-600" />
                        </div>
                        <div>
                          <div className="font-bold text-gray-900">{contact.name}</div>
                          {contact.title && <div className="text-sm text-gray-600">{contact.title}</div>}
                        </div>
                        <span className="ml-auto px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs font-bold">
                          {contact.contact_type}
                        </span>
                      </div>
                      <div className="space-y-1 text-sm">
                        <div className="flex items-center gap-2 text-gray-800">
                          <Mail className="w-4 h-4 text-gray-600" />
                          {contact.email}
                        </div>
                        {contact.phone && (
                          <div className="flex items-center gap-2 text-gray-800">
                            <Phone className="w-4 h-4 text-gray-600" />
                            {contact.phone}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Monitors Tab */}
          {activeTab === 'monitors' && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900 text-lg">URL Monitors</h3>
                <button className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700">
                  <Plus className="w-4 h-4" />
                  Add Monitor
                </button>
              </div>
              {agency.monitors.length === 0 ? (
                <div className="text-center py-8 bg-gray-50 rounded-lg">
                  <Globe className="w-12 h-12 mx-auto text-gray-600 mb-3" />
                  <p className="text-gray-800 font-medium">No URL monitors configured</p>
                  <p className="text-gray-600 text-sm mt-1">Add a monitor to watch for spec updates automatically</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {agency.monitors.map((monitor) => (
                    <div key={monitor.id} className="border-2 border-gray-200 rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-mono text-gray-900 text-sm">{monitor.url}</div>
                          <div className="text-sm text-gray-600 mt-1">
                            {monitor.monitor_type} • Last checked: {monitor.last_check ? new Date(monitor.last_check).toLocaleString() : 'Never'}
                          </div>
                        </div>
                        {monitor.enabled ? (
                          <span className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm font-bold">Enabled</span>
                        ) : (
                          <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-sm font-bold">Disabled</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
