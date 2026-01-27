'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  User,
  Calendar,
  MapPin,
  Phone,
  Mail,
  FileText,
  Activity,
  AlertTriangle,
  ArrowLeft,
  Clock,
  CheckCircle,
  XCircle,
  Edit,
} from 'lucide-react';

interface Patient {
  id: number;
  consumer_id: string;
  first_name: string;
  last_name: string;
  middle_name: string | null;
  date_of_birth: string | null;
  gender_code: string | null;
  race_code: string | null;
  ssn: string | null;
  street_address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  phone: string | null;
  email: string | null;
  created_at: string;
  updated_at: string;
}

interface Visit {
  id: number;
  visit_number: string;
  admission_date: string | null;
  discharge_date: string | null;
  discharge_status: string | null;
  message_type: string;
}

interface Rejection {
  id: number;
  error_code: string;
  error_message: string;
  segment: string;
  field: string;
  status: string;
  created_at: string;
}

const GENDER_LABELS: Record<string, string> = {
  '01A': 'Male',
  '02A': 'Female',
  '97A': 'Other',
  '98A': 'Unknown',
};

const RACE_LABELS: Record<string, string> = {
  '01A': 'Alaska Native',
  '02A': 'American Indian',
  '03A': 'Asian or Pacific Islander',
  '04A': 'Black',
  '05A': 'White',
  '06A': 'Other Single Race',
  '07A': 'Two or More Races',
  '97A': 'Unknown',
};

export default function PatientDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [rejections, setRejections] = useState<Rejection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchPatientData() {
      try {
        const response = await fetch(`/api/patients/${params.id}`);
        if (response.ok) {
          const data = await response.json();
          setPatient(data.patient);
          setVisits(data.visits || []);
          setRejections(data.rejections || []);
        } else if (response.status === 404) {
          setError('Patient not found');
        } else {
          setError('Failed to load patient data');
        }
      } catch (err) {
        console.error('Error fetching patient:', err);
        setError('Failed to load patient data');
      } finally {
        setLoading(false);
      }
    }

    fetchPatientData();
  }, [params.id]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  if (error || !patient) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center">
          <AlertTriangle className="w-12 h-12 mx-auto text-red-500 mb-4" />
          <h1 className="text-xl font-bold text-red-800">{error || 'Patient not found'}</h1>
          <p className="text-red-600 mt-2">The requested patient record could not be found.</p>
          <Link
            href="/rejections"
            className="inline-flex items-center gap-2 mt-4 px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Rejections
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              {patient.last_name}, {patient.first_name} {patient.middle_name || ''}
            </h1>
            <p className="text-gray-500">Consumer ID: {patient.consumer_id}</p>
          </div>
        </div>
        <Link
          href={`/admission?edit=${patient.id}`}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <Edit className="w-4 h-4" />
          Edit in NextGen
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Demographics */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <User className="w-5 h-5 text-blue-600" />
              Demographics (PID Segment)
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm text-gray-500">Date of Birth</label>
                <p className="font-medium text-gray-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gray-400" />
                  {patient.date_of_birth || 'Not specified'}
                </p>
              </div>
              <div>
                <label className="text-sm text-gray-500">Gender (PID-8)</label>
                <p className="font-medium text-gray-900">
                  {patient.gender_code
                    ? `${GENDER_LABELS[patient.gender_code] || patient.gender_code} (${patient.gender_code})`
                    : 'Not specified'}
                </p>
              </div>
              <div>
                <label className="text-sm text-gray-500">Race (PID-10)</label>
                <p className="font-medium text-gray-900">
                  {patient.race_code
                    ? `${RACE_LABELS[patient.race_code] || patient.race_code} (${patient.race_code})`
                    : 'Not specified'}
                </p>
              </div>
              <div>
                <label className="text-sm text-gray-500">SSN (PID-19)</label>
                <p className="font-medium text-gray-900">
                  {patient.ssn ? `***-**-${patient.ssn.slice(-4)}` : 'Not provided'}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-green-600" />
              Contact Information
            </h2>
            <div className="space-y-3">
              <div>
                <label className="text-sm text-gray-500">Address (PID-11)</label>
                <p className="font-medium text-gray-900">
                  {patient.street_address
                    ? `${patient.street_address}, ${patient.city}, ${patient.state} ${patient.zip_code}`
                    : 'Not specified'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm text-gray-500">Phone (PID-13)</label>
                  <p className="font-medium text-gray-900 flex items-center gap-2">
                    <Phone className="w-4 h-4 text-gray-400" />
                    {patient.phone || 'Not provided'}
                  </p>
                </div>
                <div>
                  <label className="text-sm text-gray-500">Email (PID-13)</label>
                  <p className="font-medium text-gray-900 flex items-center gap-2">
                    <Mail className="w-4 h-4 text-gray-400" />
                    {patient.email || 'Not provided'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Visits */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Activity className="w-5 h-5 text-purple-600" />
              Service Episodes (PV1 Segment)
            </h2>
            {visits.length === 0 ? (
              <p className="text-gray-500 text-center py-4">No visits on record</p>
            ) : (
              <div className="space-y-3">
                {visits.map((visit) => (
                  <div
                    key={visit.id}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          visit.message_type === 'A01'
                            ? 'bg-green-100 text-green-600'
                            : visit.message_type === 'A03'
                            ? 'bg-purple-100 text-purple-600'
                            : 'bg-blue-100 text-blue-600'
                        }`}
                      >
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-medium text-gray-900">
                          {visit.message_type} - {visit.visit_number}
                        </div>
                        <div className="text-sm text-gray-500">
                          Admitted: {visit.admission_date || 'N/A'}
                          {visit.discharge_date && ` | Discharged: ${visit.discharge_date}`}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        visit.discharge_date
                          ? 'bg-gray-100 text-gray-700'
                          : 'bg-green-100 text-green-700'
                      }`}
                    >
                      {visit.discharge_date ? 'Discharged' : 'Active'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar - Rejections & Status */}
        <div className="space-y-6">
          {/* Quick Status */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Clock className="w-5 h-5 text-orange-600" />
              Submission Status
            </h2>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">DBHDS Status</span>
                {rejections.filter((r) => r.status === 'pending').length > 0 ? (
                  <span className="flex items-center gap-1 text-red-600 font-medium">
                    <XCircle className="w-4 h-4" />
                    Has Rejections
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-green-600 font-medium">
                    <CheckCircle className="w-4 h-4" />
                    Valid
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Last Updated</span>
                <span className="text-gray-900 font-medium">
                  {new Date(patient.updated_at).toLocaleDateString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Record Created</span>
                <span className="text-gray-900 font-medium">
                  {new Date(patient.created_at).toLocaleDateString()}
                </span>
              </div>
            </div>
          </div>

          {/* Rejections */}
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              Validation Errors
              {rejections.filter((r) => r.status === 'pending').length > 0 && (
                <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded-full text-xs font-medium">
                  {rejections.filter((r) => r.status === 'pending').length} pending
                </span>
              )}
            </h2>
            {rejections.length === 0 ? (
              <div className="text-center py-4">
                <CheckCircle className="w-8 h-8 mx-auto text-green-500 mb-2" />
                <p className="text-gray-600">No validation errors</p>
              </div>
            ) : (
              <div className="space-y-3">
                {rejections.slice(0, 5).map((rejection) => (
                  <div
                    key={rejection.id}
                    className={`p-3 rounded-lg border ${
                      rejection.status === 'pending'
                        ? 'bg-red-50 border-red-200'
                        : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="font-medium text-gray-900 text-sm">
                      {rejection.error_code}
                    </div>
                    <div className="text-xs text-gray-600 mt-1">
                      {rejection.segment}.{rejection.field}: {rejection.error_message}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          rejection.status === 'pending'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-green-100 text-green-700'
                        }`}
                      >
                        {rejection.status}
                      </span>
                      <span className="text-gray-500">
                        {new Date(rejection.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
                {rejections.length > 5 && (
                  <Link
                    href={`/rejections?patient=${patient.id}`}
                    className="block text-center text-blue-600 hover:text-blue-800 text-sm font-medium"
                  >
                    View all {rejections.length} rejections
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Instructions */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
            <h3 className="font-bold text-yellow-800 mb-2">Fix in NextGen</h3>
            <p className="text-sm text-yellow-700">
              All data corrections must be made in NextGen EHR. Changes will be automatically detected
              and included in the next batch submission.
            </p>
            <Link
              href="/ai-monitor"
              className="inline-flex items-center gap-1 mt-2 text-yellow-800 hover:text-yellow-900 text-sm font-medium"
            >
              Get AI Fix Instructions &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
