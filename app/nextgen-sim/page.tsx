'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Database,
  RefreshCw,
  Save,
  CheckCircle,
  AlertTriangle,
  User,
  Calendar,
  ArrowRight,
  Clock,
  Activity,
  FileText,
  ChevronDown,
  ChevronUp,
  Zap,
  Send,
} from 'lucide-react';

interface Patient {
  id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name: string | null;
  date_of_birth: string | null;
  gender_code: string | null;
  street_address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  phone: string | null;
  updated_at: string | null;
  visit?: {
    id: number;
    visit_number: string;
    admission_date: string | null;
    discharge_date: string | null;
    message_type: string;
    last_submitted_at: string | null;
    last_submitted_type: string | null;
  };
}

interface ChangeLogEntry {
  id: number;
  table_name: string;
  record_id: number;
  patient_id: number;
  operation: string;
  message_type: string;
  processed: boolean;
  created_at: string;
}

interface ETLStatus {
  lastScan: string | null;
  recordsDetected: number;
  a01Count: number;
  a03Count: number;
  a08Count: number;
  pendingChanges: number;
}

export default function NextGenSimPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [editedFields, setEditedFields] = useState<Partial<Patient>>({});
  const [saving, setSaving] = useState(false);
  const [saveResult, setSaveResult] = useState<{ success: boolean; message: string; messageType?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [etlStatus, setETLStatus] = useState<ETLStatus | null>(null);
  const [recentChanges, setRecentChanges] = useState<ChangeLogEntry[]>([]);
  const [showChanges, setShowChanges] = useState(true);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      await Promise.all([loadPatients(), loadETLStatus(), loadRecentChanges()]);
    } finally {
      setLoading(false);
    }
  }

  async function loadPatients() {
    try {
      const response = await fetch('/api/etl/patients');
      if (response.ok) {
        const data = await response.json();
        setPatients(data.patients || []);
      }
    } catch (error) {
      console.error('Failed to load patients:', error);
    }
  }

  async function loadETLStatus() {
    try {
      const response = await fetch('/api/etl/status');
      if (response.ok) {
        const data = await response.json();
        setETLStatus(data);
      }
    } catch (error) {
      console.error('Failed to load ETL status:', error);
    }
  }

  async function loadRecentChanges() {
    try {
      const response = await fetch('/api/etl/changes');
      if (response.ok) {
        const data = await response.json();
        setRecentChanges(data.changes || []);
      }
    } catch (error) {
      console.error('Failed to load changes:', error);
    }
  }

  function selectPatient(patient: Patient) {
    setSelectedPatient(patient);
    setEditedFields({});
    setSaveResult(null);
  }

  function updateField(field: keyof Patient, value: string) {
    setEditedFields((prev) => ({ ...prev, [field]: value }));
  }

  async function saveToNextGen() {
    if (!selectedPatient) return;

    setSaving(true);
    setSaveResult(null);

    try {
      const response = await fetch('/api/etl/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: selectedPatient.id,
          visitId: selectedPatient.visit?.id,
          changes: editedFields,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setSaveResult({
          success: true,
          message: data.message || 'Changes saved and detected!',
          messageType: data.messageType,
        });
        // Reload data to show the change
        await Promise.all([loadPatients(), loadETLStatus(), loadRecentChanges()]);
        setEditedFields({});
      } else {
        setSaveResult({
          success: false,
          message: data.error || 'Failed to save changes',
        });
      }
    } catch (error) {
      setSaveResult({
        success: false,
        message: String(error),
      });
    } finally {
      setSaving(false);
    }
  }

  async function runETLScan() {
    setScanning(true);
    try {
      const response = await fetch('/api/etl/scan', { method: 'POST' });
      const data = await response.json();
      if (response.ok) {
        await Promise.all([loadETLStatus(), loadRecentChanges()]);
      }
    } catch (error) {
      console.error('ETL scan failed:', error);
    } finally {
      setScanning(false);
    }
  }

  const hasChanges = Object.keys(editedFields).length > 0;
  const currentValue = (field: keyof Patient) => {
    if (field in editedFields) {
      return editedFields[field as keyof typeof editedFields] as string;
    }
    return (selectedPatient?.[field] as string) || '';
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Header - NextGen Style */}
      <div className="bg-gradient-to-r from-orange-600 to-orange-500 rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="bg-white rounded-lg p-2">
              <Image
                src="/NG_Logo_Final_RGB.svg"
                alt="NextGen Healthcare"
                width={120}
                height={40}
                className="h-8 w-auto"
              />
            </div>
            <div className="text-white">
              <h1 className="text-2xl font-bold">NextGen EHR Simulation</h1>
              <p className="text-orange-100 text-sm">
                State Reporting Fields - Fairfax CSB (23A)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="bg-orange-700 text-orange-100 px-3 py-1.5 rounded-lg text-sm">
              Demo Mode
            </div>
            <button
              onClick={loadData}
              className="bg-white/20 hover:bg-white/30 text-white p-2 rounded-lg"
              aria-label="Refresh data"
            >
              <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* ETL Status Banner */}
      <div className="bg-white rounded-xl shadow-lg p-4 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-blue-600" />
              <span className="font-medium text-gray-700">ETL Status:</span>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center gap-1">
                <Clock className="w-4 h-4 text-gray-400" />
                <span className="text-gray-600">
                  Last Scan: {etlStatus?.lastScan ? new Date(etlStatus.lastScan).toLocaleTimeString() : 'Never'}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <span className="bg-green-100 text-green-700 px-2 py-1 rounded">
                  A01: {etlStatus?.a01Count || 0}
                </span>
                <span className="bg-purple-100 text-purple-700 px-2 py-1 rounded">
                  A03: {etlStatus?.a03Count || 0}
                </span>
                <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded">
                  A08: {etlStatus?.a08Count || 0}
                </span>
              </div>
              <div className="flex items-center gap-1 text-orange-600 font-medium">
                <AlertTriangle className="w-4 h-4" />
                {etlStatus?.pendingChanges || 0} pending
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={runETLScan}
              disabled={scanning}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              <Zap className={`w-4 h-4 ${scanning ? 'animate-pulse' : ''}`} />
              {scanning ? 'Scanning...' : 'Run ETL Scan'}
            </button>
            <Link
              href="/pipeline"
              className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
            >
              <Send className="w-4 h-4" />
              Pipeline
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Patient List */}
        <div className="lg:col-span-1 bg-white rounded-xl shadow-lg overflow-hidden">
          <div className="bg-gray-50 px-4 py-3 border-b border-gray-200">
            <h2 className="font-bold text-gray-900 flex items-center gap-2">
              <User className="w-5 h-5 text-orange-600" />
              Patient Records
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Click to edit state reporting fields
            </p>
          </div>
          <div className="max-h-[500px] overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-gray-500">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
                Loading patients...
              </div>
            ) : patients.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                <Database className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                <p>No patients in database</p>
                <Link href="/ai-admin" className="text-blue-600 text-sm hover:underline">
                  Seed test data
                </Link>
              </div>
            ) : (
              patients.map((patient) => (
                <button
                  key={patient.id}
                  onClick={() => selectPatient(patient)}
                  className={`w-full text-left p-4 border-b border-gray-100 hover:bg-gray-50 transition-colors ${
                    selectedPatient?.id === patient.id ? 'bg-orange-50 border-l-4 border-l-orange-500' : ''
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-bold text-gray-900">
                        {patient.last_name}, {patient.first_name}
                      </div>
                      <div className="text-sm text-gray-600">{patient.consumer_id}</div>
                    </div>
                    <div className="text-right">
                      {patient.visit?.last_submitted_type ? (
                        <span className={`text-xs px-2 py-1 rounded font-medium ${
                          patient.visit.last_submitted_type === 'A01'
                            ? 'bg-green-100 text-green-700'
                            : patient.visit.last_submitted_type === 'A03'
                            ? 'bg-purple-100 text-purple-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}>
                          Sent: {patient.visit.last_submitted_type}
                        </span>
                      ) : (
                        <span className="text-xs px-2 py-1 rounded bg-yellow-100 text-yellow-700">
                          New
                        </span>
                      )}
                    </div>
                  </div>
                  {patient.visit && (
                    <div className="mt-2 text-xs text-gray-500 flex items-center gap-2">
                      <Calendar className="w-3 h-3" />
                      Admitted: {patient.visit.admission_date || 'N/A'}
                    </div>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Edit Form - NextGen Style */}
        <div className="lg:col-span-2 space-y-6">
          {/* Edit Panel */}
          <div className="bg-white rounded-xl shadow-lg overflow-hidden">
            {selectedPatient ? (
              <>
                <div className="bg-orange-50 px-6 py-4 border-b border-orange-100">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">
                        {selectedPatient.first_name} {selectedPatient.last_name}
                      </h2>
                      <p className="text-sm text-gray-600">
                        {selectedPatient.consumer_id} | DOB: {selectedPatient.date_of_birth || 'N/A'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {hasChanges && (
                        <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-1 rounded animate-pulse">
                          Unsaved Changes
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {/* Demographics Section */}
                  <div>
                    <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3">
                      Demographics (PID)
                    </h3>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">First Name</label>
                        <input
                          type="text"
                          value={currentValue('first_name')}
                          onChange={(e) => updateField('first_name', e.target.value)}
                          className={`w-full px-3 py-2 border rounded-lg text-sm ${
                            editedFields.first_name !== undefined
                              ? 'border-orange-400 bg-orange-50'
                              : 'border-gray-300'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Last Name</label>
                        <input
                          type="text"
                          value={currentValue('last_name')}
                          onChange={(e) => updateField('last_name', e.target.value)}
                          className={`w-full px-3 py-2 border rounded-lg text-sm ${
                            editedFields.last_name !== undefined
                              ? 'border-orange-400 bg-orange-50'
                              : 'border-gray-300'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                        <input
                          type="text"
                          value={currentValue('phone')}
                          onChange={(e) => updateField('phone', e.target.value)}
                          className={`w-full px-3 py-2 border rounded-lg text-sm ${
                            editedFields.phone !== undefined
                              ? 'border-orange-400 bg-orange-50'
                              : 'border-gray-300'
                          }`}
                        />
                      </div>
                      <div className="col-span-2 md:col-span-3">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Street Address</label>
                        <input
                          type="text"
                          value={currentValue('street_address')}
                          onChange={(e) => updateField('street_address', e.target.value)}
                          className={`w-full px-3 py-2 border rounded-lg text-sm ${
                            editedFields.street_address !== undefined
                              ? 'border-orange-400 bg-orange-50'
                              : 'border-gray-300'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                        <input
                          type="text"
                          value={currentValue('city')}
                          onChange={(e) => updateField('city', e.target.value)}
                          className={`w-full px-3 py-2 border rounded-lg text-sm ${
                            editedFields.city !== undefined
                              ? 'border-orange-400 bg-orange-50'
                              : 'border-gray-300'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                        <input
                          type="text"
                          value={currentValue('state')}
                          onChange={(e) => updateField('state', e.target.value)}
                          className={`w-full px-3 py-2 border rounded-lg text-sm ${
                            editedFields.state !== undefined
                              ? 'border-orange-400 bg-orange-50'
                              : 'border-gray-300'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">ZIP Code</label>
                        <input
                          type="text"
                          value={currentValue('zip_code')}
                          onChange={(e) => updateField('zip_code', e.target.value)}
                          className={`w-full px-3 py-2 border rounded-lg text-sm ${
                            editedFields.zip_code !== undefined
                              ? 'border-orange-400 bg-orange-50'
                              : 'border-gray-300'
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Save Result */}
                  {saveResult && (
                    <div className={`p-4 rounded-lg flex items-start gap-3 ${
                      saveResult.success
                        ? 'bg-green-50 border border-green-200'
                        : 'bg-red-50 border border-red-200'
                    }`}>
                      {saveResult.success ? (
                        <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className={`font-medium ${saveResult.success ? 'text-green-800' : 'text-red-800'}`}>
                          {saveResult.success ? 'Change Detected!' : 'Error'}
                        </div>
                        <div className={`text-sm ${saveResult.success ? 'text-green-700' : 'text-red-700'}`}>
                          {saveResult.message}
                        </div>
                        {saveResult.messageType && (
                          <div className="mt-2 flex items-center gap-2">
                            <ArrowRight className="w-4 h-4 text-green-600" />
                            <span className={`text-sm font-medium px-2 py-1 rounded ${
                              saveResult.messageType === 'A01'
                                ? 'bg-green-200 text-green-800'
                                : saveResult.messageType === 'A03'
                                ? 'bg-purple-200 text-purple-800'
                                : 'bg-blue-200 text-blue-800'
                            }`}>
                              Will generate {saveResult.messageType} message
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                    <div className="text-sm text-gray-500">
                      Simulates clinician saving changes in NextGen EHR
                    </div>
                    <button
                      onClick={saveToNextGen}
                      disabled={saving || !hasChanges}
                      className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition-all ${
                        hasChanges
                          ? 'bg-orange-600 text-white hover:bg-orange-700 shadow-lg'
                          : 'bg-gray-200 text-gray-500 cursor-not-allowed'
                      }`}
                    >
                      {saving ? (
                        <RefreshCw className="w-5 h-5 animate-spin" />
                      ) : (
                        <Save className="w-5 h-5" />
                      )}
                      {saving ? 'Saving to NextGen...' : 'Save to NextGen'}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-12 text-center text-gray-500">
                <User className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                <p className="text-lg font-medium">Select a patient to edit</p>
                <p className="text-sm">Changes will be detected and queued for state submission</p>
              </div>
            )}
          </div>

          {/* Recent Changes Feed */}
          <div className="bg-white rounded-xl shadow-lg overflow-hidden">
            <button
              onClick={() => setShowChanges(!showChanges)}
              className="w-full bg-gray-50 px-6 py-4 border-b border-gray-200 flex items-center justify-between hover:bg-gray-100"
            >
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <span className="font-bold text-gray-900">Change Detection Log</span>
                <span className="text-sm text-gray-500">
                  ({recentChanges.filter(c => !c.processed).length} pending)
                </span>
              </div>
              {showChanges ? (
                <ChevronUp className="w-5 h-5 text-gray-400" />
              ) : (
                <ChevronDown className="w-5 h-5 text-gray-400" />
              )}
            </button>
            {showChanges && (
              <div className="max-h-[300px] overflow-y-auto">
                {recentChanges.length === 0 ? (
                  <div className="p-8 text-center text-gray-500">
                    <Activity className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                    <p>No changes detected yet</p>
                    <p className="text-sm">Edit a patient above to see change detection in action</p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {recentChanges.map((change) => (
                      <div
                        key={change.id}
                        className={`px-6 py-3 flex items-center justify-between ${
                          change.processed ? 'bg-gray-50' : 'bg-yellow-50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className={`w-2 h-2 rounded-full ${
                            change.processed ? 'bg-gray-400' : 'bg-yellow-500 animate-pulse'
                          }`} />
                          <div>
                            <div className="text-sm font-medium text-gray-900">
                              Patient #{change.patient_id} - {change.operation}
                            </div>
                            <div className="text-xs text-gray-500">
                              {new Date(change.created_at).toLocaleString()}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-xs px-2 py-1 rounded font-medium ${
                            change.message_type === 'A01'
                              ? 'bg-green-100 text-green-700'
                              : change.message_type === 'A03'
                              ? 'bg-purple-100 text-purple-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}>
                            {change.message_type}
                          </span>
                          {change.processed ? (
                            <CheckCircle className="w-4 h-4 text-green-500" />
                          ) : (
                            <Clock className="w-4 h-4 text-yellow-500" />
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

      {/* Flow Explanation */}
      <div className="mt-6 bg-blue-50 rounded-xl p-6 border border-blue-200">
        <h3 className="font-bold text-blue-900 mb-4 flex items-center gap-2">
          <Activity className="w-5 h-5" />
          How This Works
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm text-blue-800">
          <div className="flex items-start gap-2">
            <span className="bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 font-bold">1</span>
            <div>
              <strong>Clinician Edit</strong>
              <p className="text-blue-700">Select a patient and modify fields like address or phone</p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <span className="bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 font-bold">2</span>
            <div>
              <strong>Save to NextGen</strong>
              <p className="text-blue-700">Changes saved with updated_at timestamp</p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <span className="bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 font-bold">3</span>
            <div>
              <strong>Change Detection</strong>
              <p className="text-blue-700">ETL creates change_log entry with A01/A03/A08 type</p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <span className="bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 font-bold">4</span>
            <div>
              <strong>Batch Processing</strong>
              <p className="text-blue-700">Scheduler picks up changes and sends HL7 to DBHDS</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
