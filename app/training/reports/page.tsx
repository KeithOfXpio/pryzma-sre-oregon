'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  FileText,
  CheckCircle2,
  Circle,
  Clock,
  AlertTriangle,
  Search,
  HelpCircle,
  RotateCcw,
  History,
  Download,
  Eye,
  Calendar,
  BarChart3,
  Filter,
  FileCheck,
  Award,
  Lightbulb,
} from 'lucide-react';
import {
  completeSection,
  completeModule,
  getModuleProgress,
  getSectionProgress,
  type ModuleProgress,
} from '@/lib/training-progress';

const MODULE_ID = 'reports';

const sections = [
  { id: 'batch-history', title: 'Batch History' },
  { id: 'patient-records', title: 'Finding Patient Records' },
  { id: 'audit-trail', title: 'Audit Trail' },
  { id: 'reports', title: 'Generating Reports' },
  { id: 'quiz', title: 'Knowledge Check' },
];

const quizQuestions = [
  {
    id: 1,
    question: 'What does a batch status of "Submitted" mean?',
    options: [
      'The batch is waiting to be sent',
      'The batch has been successfully sent to DBHDS',
      'The batch has errors that need fixing',
      'The batch was rejected by DBHDS',
    ],
    correctIndex: 1,
  },
  {
    id: 2,
    question: 'Where can you find the complete history of changes to a patient record?',
    options: [
      'The Patients page only',
      'The Audit Trail section',
      'Email notifications',
      'The DBHDS website',
    ],
    correctIndex: 1,
  },
  {
    id: 3,
    question: 'How long are batch records retained in Pryzma?',
    options: [
      '30 days',
      '90 days',
      '1 year',
      '7 years (per DBHDS requirements)',
    ],
    correctIndex: 3,
  },
  {
    id: 4,
    question: 'What information can you find in the Batch History?',
    options: [
      'Only successful submissions',
      'Only failed submissions',
      'Submission date, record count, status, and acknowledgment details',
      'Only patient names',
    ],
    correctIndex: 2,
  },
];

export default function ReportsModule() {
  const [currentSection, setCurrentSection] = useState(0);
  const [moduleProgress, setModuleProgress] = useState<ModuleProgress | null>(null);
  const [sectionProgress, setSectionProgress] = useState({ completed: 0, total: 5, percentage: 0 });
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizScore, setQuizScore] = useState(0);

  useEffect(() => {
    const progress = getModuleProgress(MODULE_ID);
    setModuleProgress(progress);
    setSectionProgress(getSectionProgress(MODULE_ID));
  }, []);

  const handleSectionComplete = (sectionId: string) => {
    completeSection(MODULE_ID, sectionId);
    setSectionProgress(getSectionProgress(MODULE_ID));
    setModuleProgress(getModuleProgress(MODULE_ID));
  };

  const handleNextSection = () => {
    handleSectionComplete(sections[currentSection].id);
    if (currentSection < sections.length - 1) {
      setCurrentSection(currentSection + 1);
    }
  };

  const handleQuizSubmit = () => {
    const correct = quizQuestions.filter(
      (q) => quizAnswers[q.id] === q.correctIndex
    ).length;
    const score = Math.round((correct / quizQuestions.length) * 100);
    setQuizScore(score);
    setQuizSubmitted(true);

    if (score >= 80) {
      completeModule(MODULE_ID, score);
      setSectionProgress(getSectionProgress(MODULE_ID));
      setModuleProgress(getModuleProgress(MODULE_ID));
    }
  };

  const handleQuizRetry = () => {
    setQuizAnswers({});
    setQuizSubmitted(false);
    setQuizScore(0);
  };

  const renderSectionContent = () => {
    switch (currentSection) {
      case 0: // Batch History
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <History className="w-6 h-6 text-cyan-600" />
              Batch History
            </h2>

            <p className="text-gray-700 mb-6">
              The Batch History page shows all submissions to DBHDS, including successful
              transmissions, pending batches, and any that encountered issues.
            </p>

            <div className="bg-cyan-50 border-2 border-cyan-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-cyan-900 text-lg mb-4">Accessing Batch History</h3>

              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-cyan-600 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    1
                  </div>
                  <div>
                    <h4 className="font-bold text-cyan-900">Click &quot;Batches&quot; in Navigation</h4>
                    <p className="text-cyan-800 text-sm">
                      Find the Batches link in the main navigation bar at the top of Pryzma.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-cyan-600 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    2
                  </div>
                  <div>
                    <h4 className="font-bold text-cyan-900">View Recent Batches</h4>
                    <p className="text-cyan-800 text-sm">
                      The page shows the most recent batches first. Each row represents one daily submission.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-cyan-600 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    3
                  </div>
                  <div>
                    <h4 className="font-bold text-cyan-900">Filter by Date Range</h4>
                    <p className="text-cyan-800 text-sm">
                      Use the date pickers to view batches from specific time periods.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Understanding Batch Status</h3>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-green-600 rounded flex items-center justify-center">
                    <CheckCircle2 className="w-5 h-5 text-white" />
                  </div>
                  <h4 className="font-bold text-green-900">Submitted</h4>
                </div>
                <p className="text-sm text-green-800">
                  Batch was successfully sent to DBHDS. Records are awaiting acknowledgment.
                </p>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-blue-600 rounded flex items-center justify-center">
                    <FileCheck className="w-5 h-5 text-white" />
                  </div>
                  <h4 className="font-bold text-blue-900">Acknowledged</h4>
                </div>
                <p className="text-sm text-blue-800">
                  DBHDS confirmed receipt and accepted the records. Submission complete!
                </p>
              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-yellow-500 rounded flex items-center justify-center">
                    <Clock className="w-5 h-5 text-white" />
                  </div>
                  <h4 className="font-bold text-yellow-900">Pending</h4>
                </div>
                <p className="text-sm text-yellow-800">
                  Batch is queued and waiting for the 3pm submission window.
                </p>
              </div>

              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-red-600 rounded flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5 text-white" />
                  </div>
                  <h4 className="font-bold text-red-900">Error</h4>
                </div>
                <p className="text-sm text-red-800">
                  Transmission failed. Check the error details and contact support if needed.
                </p>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Batch Details</h3>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
              <p className="text-gray-700 text-sm mb-3">
                Click on any batch row to view detailed information:
              </p>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-white p-3 rounded border border-gray-200">
                  <strong className="text-gray-900">Batch ID:</strong>
                  <span className="text-gray-600 ml-2">Unique identifier (e.g., B-20250127-001)</span>
                </div>
                <div className="bg-white p-3 rounded border border-gray-200">
                  <strong className="text-gray-900">Record Count:</strong>
                  <span className="text-gray-600 ml-2">Number of patient records in batch</span>
                </div>
                <div className="bg-white p-3 rounded border border-gray-200">
                  <strong className="text-gray-900">Submission Time:</strong>
                  <span className="text-gray-600 ml-2">When batch was sent to DBHDS</span>
                </div>
                <div className="bg-white p-3 rounded border border-gray-200">
                  <strong className="text-gray-900">Acknowledgment:</strong>
                  <span className="text-gray-600 ml-2">DBHDS response and timestamp</span>
                </div>
              </div>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <Download className="w-5 h-5" />
                Downloading Batch Records
              </h3>
              <p className="text-green-800">
                Click the <strong>Download</strong> button on any batch to export the HL7 messages
                that were sent. This is useful for audits and troubleshooting.
              </p>
            </div>
          </div>
        );

      case 1: // Finding Patient Records
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Search className="w-6 h-6 text-blue-600" />
              Finding Patient Records
            </h2>

            <p className="text-gray-700 mb-6">
              The Patients page allows you to search and view all patient records in the system,
              including their submission history and current status.
            </p>

            <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-blue-900 text-lg mb-4">Search Options</h3>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-lg border border-blue-200">
                  <h4 className="font-bold text-blue-900 mb-2">By Consumer ID</h4>
                  <p className="text-sm text-blue-800 mb-2">
                    Enter the exact Consumer ID from your EHR system.
                  </p>
                  <div className="bg-blue-100 p-2 rounded text-sm font-mono text-blue-700">
                    Example: 12345678
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border border-blue-200">
                  <h4 className="font-bold text-blue-900 mb-2">By Patient Name</h4>
                  <p className="text-sm text-blue-800 mb-2">
                    Search by last name, first name, or both.
                  </p>
                  <div className="bg-blue-100 p-2 rounded text-sm font-mono text-blue-700">
                    Example: Smith, John
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border border-blue-200">
                  <h4 className="font-bold text-blue-900 mb-2">By Date Range</h4>
                  <p className="text-sm text-blue-800 mb-2">
                    Find records admitted or updated within a specific period.
                  </p>
                  <div className="bg-blue-100 p-2 rounded text-sm font-mono text-blue-700">
                    Example: 01/01/2025 - 01/31/2025
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border border-blue-200">
                  <h4 className="font-bold text-blue-900 mb-2">By Status</h4>
                  <p className="text-sm text-blue-800 mb-2">
                    Filter by submission status (Active, Discharged, Pending, etc.).
                  </p>
                  <div className="bg-blue-100 p-2 rounded text-sm font-mono text-blue-700">
                    Example: Show Active only
                  </div>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Patient Record Details</h3>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
              <p className="text-gray-700 text-sm mb-3">
                Clicking on a patient opens their full record with multiple tabs:
              </p>
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-3 p-2 bg-white rounded border border-gray-200">
                  <span className="w-24 font-bold text-gray-900">Demographics</span>
                  <span className="text-gray-600">Name, DOB, Gender, Race, Contact Info</span>
                </div>
                <div className="flex items-center gap-3 p-2 bg-white rounded border border-gray-200">
                  <span className="w-24 font-bold text-gray-900">Episodes</span>
                  <span className="text-gray-600">Admission/Discharge history, Dates</span>
                </div>
                <div className="flex items-center gap-3 p-2 bg-white rounded border border-gray-200">
                  <span className="w-24 font-bold text-gray-900">Submissions</span>
                  <span className="text-gray-600">All HL7 messages sent for this patient</span>
                </div>
                <div className="flex items-center gap-3 p-2 bg-white rounded border border-gray-200">
                  <span className="w-24 font-bold text-gray-900">Audit Log</span>
                  <span className="text-gray-600">Change history with timestamps and users</span>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Quick Actions</h3>

            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
                <Eye className="w-8 h-8 text-green-600 mx-auto mb-2" />
                <h4 className="font-bold text-green-900 mb-1">View Details</h4>
                <p className="text-xs text-green-800">See full patient information</p>
              </div>

              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4 text-center">
                <FileText className="w-8 h-8 text-purple-600 mx-auto mb-2" />
                <h4 className="font-bold text-purple-900 mb-1">View HL7</h4>
                <p className="text-xs text-purple-800">See raw message data</p>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-center">
                <Download className="w-8 h-8 text-blue-600 mx-auto mb-2" />
                <h4 className="font-bold text-blue-900 mb-1">Export</h4>
                <p className="text-xs text-blue-800">Download patient data</p>
              </div>
            </div>

            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4">
              <h3 className="font-bold text-yellow-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                HIPAA Reminder
              </h3>
              <p className="text-yellow-800">
                Patient records contain Protected Health Information (PHI). Only access records
                for patients you have a legitimate need to view. All access is logged for audit purposes.
              </p>
            </div>
          </div>
        );

      case 2: // Audit Trail
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <History className="w-6 h-6 text-purple-600" />
              Audit Trail
            </h2>

            <p className="text-gray-700 mb-6">
              Pryzma maintains a comprehensive audit trail of all changes to patient records.
              This is essential for compliance, troubleshooting, and quality assurance.
            </p>

            <div className="bg-purple-50 border-2 border-purple-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-purple-900 text-lg mb-4">What&apos;s Tracked</h3>

              <div className="space-y-3">
                <div className="bg-white p-4 rounded-lg border border-purple-200">
                  <h4 className="font-bold text-purple-900 mb-2">Record Creation</h4>
                  <p className="text-sm text-purple-800">
                    When a new patient admission is entered, including who created it and when.
                  </p>
                </div>

                <div className="bg-white p-4 rounded-lg border border-purple-200">
                  <h4 className="font-bold text-purple-900 mb-2">Field Changes</h4>
                  <p className="text-sm text-purple-800">
                    Every change to any field, showing old value → new value, user, and timestamp.
                  </p>
                </div>

                <div className="bg-white p-4 rounded-lg border border-purple-200">
                  <h4 className="font-bold text-purple-900 mb-2">Validation Fixes</h4>
                  <p className="text-sm text-purple-800">
                    All corrections made through the pre-flight dashboard or fix file.
                  </p>
                </div>

                <div className="bg-white p-4 rounded-lg border border-purple-200">
                  <h4 className="font-bold text-purple-900 mb-2">Submissions</h4>
                  <p className="text-sm text-purple-800">
                    Every time a record is included in a batch to DBHDS, with batch ID reference.
                  </p>
                </div>

                <div className="bg-white p-4 rounded-lg border border-purple-200">
                  <h4 className="font-bold text-purple-900 mb-2">Access Logs</h4>
                  <p className="text-sm text-purple-800">
                    Who viewed the record and when (for HIPAA compliance).
                  </p>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Viewing the Audit Trail</h3>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
              <ol className="space-y-3 text-sm">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 bg-purple-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">1</span>
                  <div>
                    <span className="font-bold">Navigate to the Patients page</span>
                    <p className="text-gray-600">Click &quot;Patients&quot; in the main navigation</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 bg-purple-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">2</span>
                  <div>
                    <span className="font-bold">Search for the patient</span>
                    <p className="text-gray-600">Use Consumer ID or name to find the record</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 bg-purple-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">3</span>
                  <div>
                    <span className="font-bold">Click &quot;Audit Log&quot; tab</span>
                    <p className="text-gray-600">View the complete history of changes</p>
                  </div>
                </li>
              </ol>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Example Audit Entry</h3>

            <div className="bg-white border-2 border-gray-200 rounded-xl p-4 mb-6">
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2 text-gray-700">
                  <Calendar className="w-4 h-4" />
                  <span>January 27, 2025 at 2:45 PM</span>
                </div>
                <div className="flex items-center gap-2 text-gray-700">
                  <span className="font-bold">User:</span>
                  <span>jsmith@clinic.org</span>
                </div>
                <div className="flex items-center gap-2 text-gray-700">
                  <span className="font-bold">Action:</span>
                  <span>Field Updated</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-gray-700">Change:</span>
                  <span className="text-red-600 line-through">Gender: Male</span>
                  <ArrowRight className="w-4 h-4 text-gray-400" />
                  <span className="text-green-600">Gender: M</span>
                </div>
                <div className="flex items-center gap-2 text-gray-700">
                  <span className="font-bold">Reason:</span>
                  <span>Pre-flight validation fix</span>
                </div>
              </div>
            </div>

            <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4">
              <h3 className="font-bold text-blue-900 flex items-center gap-2 mb-2">
                <Lightbulb className="w-5 h-5" />
                Retention Period
              </h3>
              <p className="text-blue-800">
                Audit records are retained for <strong>7 years</strong> per DBHDS requirements.
                This ensures compliance with state regulations and supports any future audits.
              </p>
            </div>
          </div>
        );

      case 3: // Generating Reports
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-green-600" />
              Generating Reports
            </h2>

            <p className="text-gray-700 mb-6">
              Pryzma provides several built-in reports to help you monitor submission
              status, track errors, and ensure compliance.
            </p>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-green-900 text-lg mb-4">Available Reports</h3>

              <div className="space-y-4">
                <div className="bg-white p-4 rounded-lg border border-green-200">
                  <div className="flex items-center gap-3 mb-2">
                    <BarChart3 className="w-6 h-6 text-green-600" />
                    <h4 className="font-bold text-green-900">Submission Summary</h4>
                  </div>
                  <p className="text-sm text-green-800 mb-2">
                    Overview of submissions by date range showing total records, success rate, and errors.
                  </p>
                  <div className="flex gap-2">
                    <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded">Daily</span>
                    <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded">Weekly</span>
                    <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded">Monthly</span>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border border-green-200">
                  <div className="flex items-center gap-3 mb-2">
                    <AlertTriangle className="w-6 h-6 text-yellow-600" />
                    <h4 className="font-bold text-green-900">Error Analysis</h4>
                  </div>
                  <p className="text-sm text-green-800 mb-2">
                    Breakdown of validation errors by type, showing most common issues and trends.
                  </p>
                  <div className="flex gap-2">
                    <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs rounded">By Error Type</span>
                    <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs rounded">By Field</span>
                    <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs rounded">By User</span>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border border-green-200">
                  <div className="flex items-center gap-3 mb-2">
                    <History className="w-6 h-6 text-blue-600" />
                    <h4 className="font-bold text-green-900">Rejection History</h4>
                  </div>
                  <p className="text-sm text-green-800 mb-2">
                    List of all rejected records, their errors, resolution status, and time to fix.
                  </p>
                  <div className="flex gap-2">
                    <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded">Open Rejections</span>
                    <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded">Resolved</span>
                    <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded">Aged</span>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border border-green-200">
                  <div className="flex items-center gap-3 mb-2">
                    <FileCheck className="w-6 h-6 text-purple-600" />
                    <h4 className="font-bold text-green-900">Compliance Dashboard</h4>
                  </div>
                  <p className="text-sm text-green-800 mb-2">
                    Metrics on timeliness, completion rates, and compliance with DBHDS requirements.
                  </p>
                  <div className="flex gap-2">
                    <span className="px-2 py-1 bg-purple-100 text-purple-800 text-xs rounded">Timeliness</span>
                    <span className="px-2 py-1 bg-purple-100 text-purple-800 text-xs rounded">Completeness</span>
                    <span className="px-2 py-1 bg-purple-100 text-purple-800 text-xs rounded">Quality Score</span>
                  </div>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Exporting Reports</h3>

            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-center">
                <FileText className="w-8 h-8 text-blue-600 mx-auto mb-2" />
                <h4 className="font-bold text-blue-900 mb-1">PDF</h4>
                <p className="text-xs text-blue-800">Formatted for printing and sharing</p>
              </div>

              <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
                <Download className="w-8 h-8 text-green-600 mx-auto mb-2" />
                <h4 className="font-bold text-green-900 mb-1">Excel (XLSX)</h4>
                <p className="text-xs text-green-800">For analysis and manipulation</p>
              </div>

              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4 text-center">
                <FileText className="w-8 h-8 text-purple-600 mx-auto mb-2" />
                <h4 className="font-bold text-purple-900 mb-1">CSV</h4>
                <p className="text-xs text-purple-800">For data import/export</p>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Scheduling Reports</h3>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
              <p className="text-gray-700 text-sm mb-3">
                Reports can be scheduled for automatic delivery:
              </p>
              <ul className="text-gray-700 text-sm space-y-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-600" />
                  <span>Daily summary reports delivered each morning</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-600" />
                  <span>Weekly error analysis for quality improvement</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-600" />
                  <span>Monthly compliance reports for leadership</span>
                </li>
              </ul>
              <p className="text-gray-600 text-xs mt-3 italic">
                Note: Contact your administrator to configure scheduled reports.
              </p>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <Award className="w-5 h-5" />
                Congratulations!
              </h3>
              <p className="text-green-800">
                You&apos;ve reached the final section of the training! Complete the quiz to
                earn your certificate and demonstrate your mastery of Pryzma SRE.
              </p>
            </div>
          </div>
        );

      case 4: // Quiz
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-6 h-6 text-green-600" />
              Final Knowledge Check
            </h2>

            <p className="text-gray-700 mb-6">
              Complete this final quiz to finish your training. You need <strong>80% or higher</strong> to pass.
            </p>

            {!quizSubmitted ? (
              <div className="space-y-6">
                {quizQuestions.map((q, qIndex) => (
                  <div key={q.id} className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                    <h3 className="font-bold text-gray-900 mb-3">
                      {qIndex + 1}. {q.question}
                    </h3>
                    <div className="space-y-2">
                      {q.options.map((option, oIndex) => (
                        <label
                          key={oIndex}
                          className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors ${
                            quizAnswers[q.id] === oIndex
                              ? 'bg-cyan-100 border-2 border-cyan-500'
                              : 'bg-white border border-gray-200 hover:bg-gray-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`question-${q.id}`}
                            checked={quizAnswers[q.id] === oIndex}
                            onChange={() =>
                              setQuizAnswers({ ...quizAnswers, [q.id]: oIndex })
                            }
                            className="w-4 h-4 text-cyan-600"
                          />
                          <span className="text-gray-700">{option}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="flex justify-between items-center pt-4">
                  <button
                    onClick={() => setCurrentSection(3)}
                    className="flex items-center gap-2 px-6 py-3 bg-gray-100 text-gray-700 font-bold rounded-lg hover:bg-gray-200"
                  >
                    <ArrowLeft className="w-5 h-5" /> Review Material
                  </button>
                  <button
                    onClick={handleQuizSubmit}
                    disabled={Object.keys(quizAnswers).length < quizQuestions.length}
                    className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 disabled:opacity-50"
                  >
                    Submit Quiz <CheckCircle2 className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div
                  className={`p-6 rounded-xl mb-6 ${
                    quizScore >= 80
                      ? 'bg-green-50 border-2 border-green-200'
                      : 'bg-red-50 border-2 border-red-200'
                  }`}
                >
                  <div className="text-center">
                    <div className={`text-5xl font-bold mb-2 ${quizScore >= 80 ? 'text-green-600' : 'text-red-600'}`}>
                      {quizScore}%
                    </div>
                    <h3 className={`text-xl font-bold ${quizScore >= 80 ? 'text-green-800' : 'text-red-800'}`}>
                      {quizScore >= 80 ? '🎉 Congratulations!' : 'Not quite there yet'}
                    </h3>
                    <p className={quizScore >= 80 ? 'text-green-700' : 'text-red-700'}>
                      {quizScore >= 80
                        ? 'You passed! You have completed all training modules!'
                        : 'You need 80% to pass. Review the material and try again.'}
                    </p>
                  </div>
                </div>

                <div className="space-y-4 mb-6">
                  {quizQuestions.map((q, qIndex) => {
                    const userAnswer = quizAnswers[q.id];
                    const isCorrect = userAnswer === q.correctIndex;
                    return (
                      <div
                        key={q.id}
                        className={`p-4 rounded-lg border ${
                          isCorrect ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {isCorrect ? (
                            <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                          )}
                          <div>
                            <p className="font-medium text-gray-900">{qIndex + 1}. {q.question}</p>
                            <p className={`text-sm mt-1 ${isCorrect ? 'text-green-700' : 'text-red-700'}`}>
                              {isCorrect
                                ? `Correct: ${q.options[q.correctIndex]}`
                                : `Your answer: ${q.options[userAnswer]}. Correct: ${q.options[q.correctIndex]}`}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex justify-between items-center">
                  {quizScore < 80 ? (
                    <>
                      <button
                        onClick={() => setCurrentSection(0)}
                        className="flex items-center gap-2 px-6 py-3 bg-gray-100 text-gray-700 font-bold rounded-lg hover:bg-gray-200"
                      >
                        <ArrowLeft className="w-5 h-5" /> Review Material
                      </button>
                      <button
                        onClick={handleQuizRetry}
                        className="flex items-center gap-2 px-6 py-3 bg-cyan-600 text-white font-bold rounded-lg hover:bg-cyan-700"
                      >
                        <RotateCcw className="w-5 h-5" /> Try Again
                      </button>
                    </>
                  ) : (
                    <>
                      <Link
                        href="/training"
                        className="flex items-center gap-2 px-6 py-3 bg-gray-100 text-gray-700 font-bold rounded-lg hover:bg-gray-200"
                      >
                        <ArrowLeft className="w-5 h-5" /> Back to Training Hub
                      </Link>
                      <Link
                        href="/training"
                        className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700"
                      >
                        <Award className="w-5 h-5" /> View Certificate
                      </Link>
                    </>
                  )}
                </div>

                {quizScore >= 80 && (
                  <div className="mt-6 bg-gradient-to-r from-green-50 to-blue-50 border-2 border-green-200 rounded-xl p-6 text-center">
                    <Award className="w-16 h-16 text-yellow-500 mx-auto mb-4" />
                    <h3 className="text-2xl font-bold text-gray-900 mb-2">Training Complete!</h3>
                    <p className="text-gray-700 mb-4">
                      You have successfully completed all 8 modules of the Pryzma SRE Training Program.
                    </p>
                    <div className="grid grid-cols-4 gap-2 text-sm text-gray-600">
                      <div className="bg-white p-2 rounded">✓ Getting Started</div>
                      <div className="bg-white p-2 rounded">✓ Admissions</div>
                      <div className="bg-white p-2 rounded">✓ Validation</div>
                      <div className="bg-white p-2 rounded">✓ Pre-flight</div>
                      <div className="bg-white p-2 rounded">✓ Supervisor View</div>
                      <div className="bg-white p-2 rounded">✓ Rejections</div>
                      <div className="bg-white p-2 rounded">✓ Code Reference</div>
                      <div className="bg-white p-2 rounded">✓ Reports</div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-6">
        <Link href="/training" className="inline-flex items-center gap-2 text-blue-600 hover:text-blue-800 mb-4">
          <ArrowLeft className="w-4 h-4" />
          Back to Training Hub
        </Link>

        <div className="bg-cyan-50 border-2 border-cyan-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 bg-cyan-600 rounded-xl flex items-center justify-center flex-shrink-0">
              <FileText className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 bg-cyan-200 text-cyan-800 rounded text-xs font-bold">Module 8</span>
                <span className="text-sm text-gray-600 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 15 min
                </span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">Reports & History</h1>
              <p className="text-gray-600">View batch history, find records, and generate compliance reports</p>
            </div>
            {moduleProgress?.completed && <CheckCircle2 className="w-8 h-8 text-green-600 flex-shrink-0" />}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-sm text-gray-600 mb-2">
              <span>Section {currentSection + 1} of {sections.length}</span>
              <span>{sectionProgress.percentage}% Complete</span>
            </div>
            <div className="h-2 bg-cyan-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-cyan-600 rounded-full transition-all duration-500"
                style={{ width: `${sectionProgress.percentage}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Section Navigation */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
        {sections.map((section, index) => {
          const isCompleted = moduleProgress?.sectionsCompleted.includes(section.id);
          const isCurrent = index === currentSection;

          return (
            <button
              key={section.id}
              onClick={() => setCurrentSection(index)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium whitespace-nowrap transition-colors ${
                isCurrent
                  ? 'bg-cyan-600 text-white'
                  : isCompleted
                  ? 'bg-cyan-100 text-cyan-800 hover:bg-cyan-200'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {isCompleted ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Circle className="w-4 h-4" />
              )}
              {section.title}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="bg-white border-2 border-gray-200 rounded-xl overflow-hidden">
        <div className="p-6">
          {renderSectionContent()}

          {/* Navigation (not for quiz section) */}
          {currentSection < 4 && (
            <div className="mt-8 flex justify-between">
              {currentSection > 0 && (
                <button
                  onClick={() => setCurrentSection(currentSection - 1)}
                  className="flex items-center gap-2 px-6 py-3 bg-gray-100 text-gray-700 font-bold rounded-lg hover:bg-gray-200"
                >
                  <ArrowLeft className="w-5 h-5" /> Previous
                </button>
              )}
              <button
                onClick={handleNextSection}
                className="flex items-center gap-2 px-6 py-3 bg-cyan-600 text-white font-bold rounded-lg hover:bg-cyan-700 ml-auto"
              >
                {currentSection === 3 ? 'Take Final Quiz' : 'Next'} <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
