'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  CheckCircle2,
  Circle,
  FileSpreadsheet,
  Mail,
  Download,
  Upload,
  AlertTriangle,
  HelpCircle,
  RotateCcw,
  Timer,
  Bell,
  Monitor,
  FileText,
} from 'lucide-react';
import {
  completeSection,
  completeModule,
  getModuleProgress,
  getSectionProgress,
  type ModuleProgress,
} from '@/lib/training-progress';

const MODULE_ID = 'preflight-clinician';

const sections = [
  { id: 'overview', title: 'What Happens at 11am?' },
  { id: 'fixfile', title: 'Using the Fix File' },
  { id: 'dashboard', title: 'Dashboard Corrections' },
  { id: 'deadline', title: 'Meeting the Deadline' },
  { id: 'quiz', title: 'Knowledge Check' },
];

const quizQuestions = [
  {
    id: 1,
    question: 'What time does the pre-flight validation run?',
    options: ['9:00 AM', '10:00 AM', '11:00 AM', '12:00 PM'],
    correctIndex: 2,
  },
  {
    id: 2,
    question: 'Which column in the fix file do you enter corrections?',
    options: ['Current Value (red)', 'Corrected Value (green)', 'Valid Values', 'Error Message'],
    correctIndex: 1,
  },
  {
    id: 3,
    question: 'What happens to records with unfixed FATAL errors at 3pm?',
    options: [
      'They are submitted anyway',
      'They are deleted permanently',
      'They are held until the next business day',
      'They trigger a system alert',
    ],
    correctIndex: 2,
  },
  {
    id: 4,
    question: 'Where can you fix errors besides the XLSX file?',
    options: [
      'Email the corrections to IT',
      'Fix them directly in the dashboard',
      'Call DBHDS directly',
      'Errors cannot be fixed',
    ],
    correctIndex: 1,
  },
];

export default function PreflightClinicianModule() {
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
      case 0: // Overview
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Bell className="w-6 h-6 text-yellow-600" />
              What Happens at 11am?
            </h2>

            <p className="text-gray-700 mb-6">
              Every weekday at <strong>11:00 AM</strong>, Pryzma runs a pre-flight validation check
              on all records scheduled for today&apos;s submission. This gives you time to fix errors
              before the <strong>3:00 PM</strong> deadline.
            </p>

            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-yellow-900 text-lg mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5" />
                The 11am Pre-flight Process
              </h3>

              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-yellow-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    1
                  </div>
                  <div>
                    <h4 className="font-bold text-yellow-900">System Scans Records</h4>
                    <p className="text-yellow-800 text-sm">
                      All new and changed records are validated against 70+ DBHDS rules
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-yellow-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    2
                  </div>
                  <div>
                    <h4 className="font-bold text-yellow-900">Fix File Generated</h4>
                    <p className="text-yellow-800 text-sm">
                      An Excel file (XLSX) is created listing all errors that need correction
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-yellow-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    3
                  </div>
                  <div>
                    <h4 className="font-bold text-yellow-900">Notifications Sent</h4>
                    <p className="text-yellow-800 text-sm">
                      Email alerts are sent to clinicians with a summary and link to the dashboard
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">What You&apos;ll Receive</h3>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Mail className="w-5 h-5 text-blue-600" />
                  <h4 className="font-bold text-blue-900">Email Notification</h4>
                </div>
                <p className="text-sm text-blue-800">
                  Summary of errors found, number of records affected, and a link to the dashboard.
                  <strong className="block mt-1">No patient information is included in the email.</strong>
                </p>
              </div>

              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Monitor className="w-5 h-5 text-green-600" />
                  <h4 className="font-bold text-green-900">Dashboard Access</h4>
                </div>
                <p className="text-sm text-green-800">
                  The pre-flight dashboard shows all errors and lets you download the fix file
                  or make corrections directly.
                </p>
              </div>
            </div>

            <div className="bg-red-50 border-2 border-red-200 rounded-xl p-4">
              <h3 className="font-bold text-red-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                HIPAA Security Note
              </h3>
              <p className="text-red-800">
                For security, email notifications contain <strong>NO patient information</strong>.
                All patient data is only accessible through the authenticated dashboard.
                Fix files must be downloaded via secure login.
              </p>
            </div>
          </div>
        );

      case 1: // Fix File
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <FileSpreadsheet className="w-6 h-6 text-green-600" />
              Using the Fix File
            </h2>

            <p className="text-gray-700 mb-6">
              The fix file is an Excel spreadsheet that lists all validation errors.
              You can download it, make corrections, and upload the fixed version.
            </p>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Step-by-Step Guide</h3>

            <div className="space-y-4 mb-6">
              {/* Step 1 */}
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                    1
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-900 flex items-center gap-2">
                      <Download className="w-4 h-4 text-blue-600" />
                      Download the Fix File
                    </h4>
                    <p className="text-gray-700 text-sm mt-1">
                      Go to the Pre-flight page and click &quot;Download Fix File&quot;.
                      The file will be named something like <code className="bg-gray-200 px-1 rounded">DBHDS_FixFile_PF-20250127-001.xlsx</code>
                    </p>
                  </div>
                </div>
              </div>

              {/* Step 2 */}
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                    2
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-900">Open in Excel</h4>
                    <p className="text-gray-700 text-sm mt-1">
                      Open the file in Microsoft Excel or Google Sheets.
                      Go to the <strong>&quot;Validation Errors&quot;</strong> tab.
                    </p>
                  </div>
                </div>
              </div>

              {/* Step 3 */}
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                    3
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-900">Find Your Patients</h4>
                    <p className="text-gray-700 text-sm mt-1">
                      Look at the &quot;Patient Name&quot; and &quot;Consumer ID&quot; columns
                      to find records you need to fix.
                    </p>
                  </div>
                </div>
              </div>

              {/* Step 4 */}
              <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-green-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                    4
                  </div>
                  <div>
                    <h4 className="font-bold text-green-900">Enter Corrections in the GREEN Column</h4>
                    <p className="text-green-800 text-sm mt-1">
                      The &quot;Corrected Value&quot; column is highlighted green.
                      Enter the correct value here. Use the dropdown if available!
                    </p>
                    <div className="mt-2 bg-white rounded p-2 text-xs">
                      <strong>Important:</strong> The &quot;Valid Values&quot; column shows what codes are acceptable.
                    </div>
                  </div>
                </div>
              </div>

              {/* Step 5 */}
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                    5
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-900 flex items-center gap-2">
                      <Upload className="w-4 h-4 text-blue-600" />
                      Upload the Fixed File
                    </h4>
                    <p className="text-gray-700 text-sm mt-1">
                      Save the file and upload it back through the Pre-flight dashboard.
                      The system will apply your corrections automatically.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Fix File Column Guide</h3>
            <div className="overflow-x-auto mb-6">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="border p-2 text-left">Column</th>
                    <th className="border p-2 text-left">Purpose</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border p-2 font-medium bg-red-100">Priority</td>
                    <td className="border p-2">FATAL or WARNING - FATAL must be fixed</td>
                  </tr>
                  <tr>
                    <td className="border p-2 font-medium">Patient ID</td>
                    <td className="border p-2">Consumer ID from your EHR</td>
                  </tr>
                  <tr>
                    <td className="border p-2 font-medium">Error Field</td>
                    <td className="border p-2">Which field has the error (e.g., PID-8 = Gender)</td>
                  </tr>
                  <tr>
                    <td className="border p-2 font-medium">Current Value</td>
                    <td className="border p-2">What&apos;s currently in the field (might be empty)</td>
                  </tr>
                  <tr className="bg-green-100">
                    <td className="border p-2 font-bold">Corrected Value</td>
                    <td className="border p-2 font-bold">Enter your correction HERE</td>
                  </tr>
                  <tr>
                    <td className="border p-2 font-medium">Valid Values</td>
                    <td className="border p-2">List of acceptable codes for this field</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4">
              <h3 className="font-bold text-yellow-900 flex items-center gap-2 mb-2">
                <HelpCircle className="w-5 h-5" />
                Pro Tip: Use the Dropdowns
              </h3>
              <p className="text-yellow-800">
                Many cells in the &quot;Corrected Value&quot; column have dropdown menus.
                Click the cell and look for a dropdown arrow - this shows all valid codes
                so you don&apos;t have to type them manually.
              </p>
            </div>
          </div>
        );

      case 2: // Dashboard Corrections
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Monitor className="w-6 h-6 text-blue-600" />
              Dashboard Corrections
            </h2>

            <p className="text-gray-700 mb-6">
              If you prefer not to use the Excel file, you can fix errors directly
              in the Pryzma dashboard. This is faster for small numbers of corrections.
            </p>

            <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-blue-900 text-lg mb-4">How to Fix Errors in the Dashboard</h3>

              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-blue-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    1
                  </div>
                  <div>
                    <h4 className="font-bold text-blue-900">Go to the Pre-flight Page</h4>
                    <p className="text-blue-800 text-sm">
                      Click &quot;Pre-flight&quot; in the navigation or follow the link in your email notification.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-blue-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    2
                  </div>
                  <div>
                    <h4 className="font-bold text-blue-900">Find the Error</h4>
                    <p className="text-blue-800 text-sm">
                      Scroll through the error list or use the search/filter to find specific patients.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-blue-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    3
                  </div>
                  <div>
                    <h4 className="font-bold text-blue-900">Click a Valid Value</h4>
                    <p className="text-blue-800 text-sm">
                      Each error shows valid options. Click on the correct value to apply the fix instantly.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-green-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    4
                  </div>
                  <div>
                    <h4 className="font-bold text-green-900">Verify the Fix</h4>
                    <p className="text-green-800 text-sm">
                      The error will be marked as &quot;Fixed&quot; and move to the completed section.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">When to Use Each Method</h3>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h4 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                  <FileSpreadsheet className="w-5 h-5" />
                  Use Fix File When:
                </h4>
                <ul className="text-sm text-green-800 space-y-1">
                  <li>You have many errors to fix (10+)</li>
                  <li>You prefer working in Excel</li>
                  <li>You need to review all errors at once</li>
                  <li>You want to share fixes with a supervisor</li>
                </ul>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="font-bold text-blue-900 flex items-center gap-2 mb-2">
                  <Monitor className="w-5 h-5" />
                  Use Dashboard When:
                </h4>
                <ul className="text-sm text-blue-800 space-y-1">
                  <li>You have just a few errors (1-5)</li>
                  <li>You need quick corrections</li>
                  <li>You know the correct values</li>
                  <li>You&apos;re close to the deadline</li>
                </ul>
              </div>
            </div>

            <div className="bg-purple-50 border-2 border-purple-200 rounded-xl p-4">
              <h3 className="font-bold text-purple-900 flex items-center gap-2 mb-2">
                <HelpCircle className="w-5 h-5" />
                Can&apos;t Find the Right Value?
              </h3>
              <p className="text-purple-800">
                Use the <strong>AI Help</strong> button in the navigation bar.
                Describe the error and ask for guidance - the AI can explain what values
                are valid and why, and help you find the correct code.
              </p>
            </div>
          </div>
        );

      case 3: // Deadline
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Timer className="w-6 h-6 text-red-600" />
              Meeting the 3pm Deadline
            </h2>

            <p className="text-gray-700 mb-6">
              All corrections must be submitted by <strong>3:00 PM</strong>.
              Records with unfixed FATAL errors will not be sent to DBHDS that day.
            </p>

            <div className="bg-red-50 border-2 border-red-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-red-900 text-lg mb-4 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                The 3pm Deadline
              </h3>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <h4 className="font-bold text-red-800 mb-2">What Happens at 3pm:</h4>
                  <ul className="text-red-700 text-sm space-y-2">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
                      <span>Fixed records are submitted to DBHDS</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
                      <span>Clean records (no errors) are submitted</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                      <span><strong>Unfixed FATAL errors are held</strong></span>
                    </li>
                  </ul>
                </div>

                <div>
                  <h4 className="font-bold text-red-800 mb-2">Held Records:</h4>
                  <ul className="text-red-700 text-sm space-y-2">
                    <li>Roll over to the next business day</li>
                    <li>Appear in tomorrow&apos;s pre-flight</li>
                    <li>May affect compliance timelines</li>
                    <li>Supervisor notified of delays</li>
                  </ul>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Priority Levels Explained</h3>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-red-100 border-2 border-red-300 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-red-600 rounded flex items-center justify-center">
                    <span className="text-white font-bold text-sm">!</span>
                  </div>
                  <h4 className="font-bold text-red-900">FATAL</h4>
                </div>
                <p className="text-sm text-red-800">
                  <strong>Must be fixed</strong> before submission.
                  Record will NOT be sent to DBHDS until corrected.
                </p>
                <p className="text-xs text-red-700 mt-2">
                  Examples: Invalid gender code, missing Consumer ID, invalid drug type
                </p>
              </div>

              <div className="bg-yellow-100 border-2 border-yellow-300 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-yellow-500 rounded flex items-center justify-center">
                    <span className="text-white font-bold text-sm">?</span>
                  </div>
                  <h4 className="font-bold text-yellow-900">WARNING</h4>
                </div>
                <p className="text-sm text-yellow-800">
                  <strong>Optional to fix.</strong>
                  Record will still be submitted but data quality may be affected.
                </p>
                <p className="text-xs text-yellow-700 mt-2">
                  Examples: Missing optional field, unusual date range
                </p>
              </div>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4 mb-6">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <Clock className="w-5 h-5" />
                Best Practice: Start Early
              </h3>
              <p className="text-green-800">
                Check your email by <strong>11:30 AM</strong> for the pre-flight notification.
                This gives you 3.5 hours to fix errors. Don&apos;t wait until 2:30!
              </p>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Quick Reference Timeline</h3>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-4">
                  <span className="font-bold text-gray-900 w-24">11:00 AM</span>
                  <span className="text-gray-700">Pre-flight runs, fix file generated</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-bold text-gray-900 w-24">11:05 AM</span>
                  <span className="text-gray-700">Email notifications sent</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-bold text-yellow-700 w-24">11:30 AM</span>
                  <span className="text-yellow-700">Recommended: Start reviewing errors</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-bold text-orange-700 w-24">2:00 PM</span>
                  <span className="text-orange-700">One hour warning - prioritize FATAL errors</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-bold text-red-700 w-24">3:00 PM</span>
                  <span className="text-red-700">DEADLINE - Batch submission begins</span>
                </div>
              </div>
            </div>
          </div>
        );

      case 4: // Quiz
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-6 h-6 text-green-600" />
              Knowledge Check
            </h2>

            <p className="text-gray-700 mb-6">
              Test your understanding of the pre-flight workflow. You need <strong>80% or higher</strong> to pass.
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
                              ? 'bg-purple-100 border-2 border-purple-500'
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
                            className="w-4 h-4 text-purple-600"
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
                      {quizScore >= 80 ? 'Congratulations!' : 'Not quite there yet'}
                    </h3>
                    <p className={quizScore >= 80 ? 'text-green-700' : 'text-red-700'}>
                      {quizScore >= 80
                        ? 'You passed! Module 4 is complete.'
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
                        className="flex items-center gap-2 px-6 py-3 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700"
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
                        href="/training/preflight-supervisor"
                        className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700"
                      >
                        Next Module: Supervisor View <ArrowRight className="w-5 h-5" />
                      </Link>
                    </>
                  )}
                </div>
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

        <div className="bg-purple-50 border-2 border-purple-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 bg-purple-600 rounded-xl flex items-center justify-center flex-shrink-0">
              <Clock className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 bg-purple-200 text-purple-800 rounded text-xs font-bold">Module 4</span>
                <span className="text-sm text-gray-600 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 15 min
                </span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">Pre-flight Workflow (Clinicians)</h1>
              <p className="text-gray-600">How to fix errors before the 3pm submission deadline</p>
            </div>
            {moduleProgress?.completed && <CheckCircle2 className="w-8 h-8 text-green-600 flex-shrink-0" />}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-sm text-gray-600 mb-2">
              <span>Section {currentSection + 1} of {sections.length}</span>
              <span>{sectionProgress.percentage}% Complete</span>
            </div>
            <div className="h-2 bg-purple-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-purple-600 rounded-full transition-all duration-500"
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
                  ? 'bg-purple-600 text-white'
                  : isCompleted
                  ? 'bg-purple-100 text-purple-800 hover:bg-purple-200'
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
                className="flex items-center gap-2 px-6 py-3 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700 ml-auto"
              >
                {currentSection === 3 ? 'Take Quiz' : 'Next'} <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
