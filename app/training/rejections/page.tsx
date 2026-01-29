'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  XCircle,
  CheckCircle2,
  Circle,
  Clock,
  AlertTriangle,
  Search,
  Filter,
  RefreshCw,
  Trash2,
  MousePointer,
  List,
  HelpCircle,
  RotateCcw,
  Zap,
  Eye,
} from 'lucide-react';
import {
  completeSection,
  completeModule,
  getModuleProgress,
  getSectionProgress,
  type ModuleProgress,
} from '@/lib/training-progress';

const MODULE_ID = 'rejections';

const sections = [
  { id: 'overview', title: 'What Are Rejections?' },
  { id: 'finding', title: 'Finding Rejections' },
  { id: 'fixing', title: 'Fixing Errors' },
  { id: 'resubmit', title: 'Resubmitting Records' },
  { id: 'quiz', title: 'Knowledge Check' },
];

const quizQuestions = [
  {
    id: 1,
    question: 'What causes a record to appear in the rejection queue?',
    options: [
      'The clinician clicked "reject" on the form',
      'A validation error prevented submission to DBHDS',
      'DBHDS rejected the record after submission',
      'The patient was discharged',
    ],
    correctIndex: 1,
  },
  {
    id: 2,
    question: 'How do you apply a fix using the dropdown?',
    options: [
      'Type the correction in the search box',
      'Click on the correct value from the Valid Values list',
      'Email the correction to IT support',
      'Download the fix file first',
    ],
    correctIndex: 1,
  },
  {
    id: 3,
    question: 'What happens after you fix all errors on a record?',
    options: [
      'It is automatically submitted immediately',
      'It moves to the "Ready to Resubmit" status for the next batch',
      'You must manually call DBHDS',
      'Nothing - you must create a new record',
    ],
    correctIndex: 1,
  },
  {
    id: 4,
    question: 'When should you use the "Dismiss" option?',
    options: [
      'Whenever you want to skip an error',
      'Only for errors you cannot fix',
      'For false positives or when the error is not applicable',
      'Never - all errors must be fixed',
    ],
    correctIndex: 2,
  },
];

export default function RejectionsModule() {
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
              <XCircle className="w-6 h-6 text-red-600" />
              What Are Rejections?
            </h2>

            <p className="text-gray-700 mb-6">
              The Rejection Queue contains records that failed validation and could not be submitted
              to DBHDS. These records need your attention to fix the errors and get them submitted.
            </p>

            <div className="bg-red-50 border-2 border-red-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-red-900 text-lg mb-4">How Records Become Rejections</h3>

              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-red-600 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    1
                  </div>
                  <div>
                    <h4 className="font-bold text-red-900">Pre-flight Validation</h4>
                    <p className="text-red-800 text-sm">
                      At 11am, records are validated. Those with FATAL errors that aren&apos;t fixed
                      by 3pm become rejections.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-red-600 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    2
                  </div>
                  <div>
                    <h4 className="font-bold text-red-900">Save & Process Validation</h4>
                    <p className="text-red-800 text-sm">
                      When you submit a new record, if validation fails, it goes directly to rejections.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-red-600 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    3
                  </div>
                  <div>
                    <h4 className="font-bold text-red-900">DBHDS Response</h4>
                    <p className="text-red-800 text-sm">
                      Rarely, DBHDS may reject records after submission due to data issues on their end.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Rejection vs. Pre-flight Error</h3>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <h4 className="font-bold text-yellow-900 mb-2 flex items-center gap-2">
                  <Clock className="w-5 h-5" />
                  Pre-flight Error
                </h4>
                <p className="text-sm text-yellow-800">
                  Caught at 11am, you have until 3pm to fix it.
                  Not yet a &quot;rejection&quot; - just a warning.
                </p>
              </div>

              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <h4 className="font-bold text-red-900 mb-2 flex items-center gap-2">
                  <XCircle className="w-5 h-5" />
                  Rejection
                </h4>
                <p className="text-sm text-red-800">
                  The deadline passed or submission failed.
                  Now in the queue waiting for your fix.
                </p>
              </div>
            </div>

            <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4">
              <h3 className="font-bold text-blue-900 flex items-center gap-2 mb-2">
                <HelpCircle className="w-5 h-5" />
                Why Fix Rejections Quickly?
              </h3>
              <ul className="text-blue-800 text-sm space-y-1">
                <li><strong>Compliance:</strong> State reporting has timeliness requirements</li>
                <li><strong>Accuracy:</strong> Old data becomes stale and harder to correct</li>
                <li><strong>Workload:</strong> Rejections accumulate if not addressed daily</li>
                <li><strong>Funding:</strong> Unfixed records may affect reimbursement</li>
              </ul>
            </div>
          </div>
        );

      case 1: // Finding Rejections
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Search className="w-6 h-6 text-blue-600" />
              Finding Your Rejections
            </h2>

            <p className="text-gray-700 mb-6">
              The Rejection Queue provides several ways to find and organize the records
              that need your attention.
            </p>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Accessing the Queue</h3>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
              <ol className="space-y-3 text-sm">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 bg-red-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">1</span>
                  <div>
                    <span className="font-bold">Click &quot;Rejections&quot;</span> in the navigation bar
                    <p className="text-gray-600">The red badge shows how many rejections are waiting</p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 bg-red-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">2</span>
                  <div>
                    <span className="font-bold">View your assigned records</span>
                    <p className="text-gray-600">By default, you see rejections for patients you&apos;re responsible for</p>
                  </div>
                </li>
              </ol>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Search & Filter Tools</h3>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Search className="w-5 h-5 text-blue-600" />
                  <h4 className="font-bold text-blue-900">Search</h4>
                </div>
                <p className="text-sm text-blue-800">
                  Search by Consumer ID, patient name, or error message to find specific records.
                </p>
              </div>

              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Filter className="w-5 h-5 text-purple-600" />
                  <h4 className="font-bold text-purple-900">Filter by Priority</h4>
                </div>
                <p className="text-sm text-purple-800">
                  Show only FATAL errors (most urgent) or include WARNING errors too.
                </p>
              </div>

              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <List className="w-5 h-5 text-green-600" />
                  <h4 className="font-bold text-green-900">Filter by Error Type</h4>
                </div>
                <p className="text-sm text-green-800">
                  Focus on specific error categories (e.g., all &quot;Invalid Code&quot; errors).
                </p>
              </div>

              <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Clock className="w-5 h-5 text-orange-600" />
                  <h4 className="font-bold text-orange-900">Sort by Date</h4>
                </div>
                <p className="text-sm text-orange-800">
                  Oldest first (recommended) or newest first. Address old rejections promptly.
                </p>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Understanding the List View</h3>

            <div className="bg-gray-50 border-2 border-gray-200 rounded-xl p-4 mb-6">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 px-2">Column</th>
                      <th className="text-left py-2 px-2">Shows</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b">
                      <td className="py-2 px-2 font-medium">Priority</td>
                      <td className="py-2 px-2 text-gray-600">FATAL (red) or WARNING (yellow)</td>
                    </tr>
                    <tr className="border-b">
                      <td className="py-2 px-2 font-medium">Consumer ID</td>
                      <td className="py-2 px-2 text-gray-600">Patient identifier from your EHR</td>
                    </tr>
                    <tr className="border-b">
                      <td className="py-2 px-2 font-medium">Patient Name</td>
                      <td className="py-2 px-2 text-gray-600">Full name for identification</td>
                    </tr>
                    <tr className="border-b">
                      <td className="py-2 px-2 font-medium">Error Field</td>
                      <td className="py-2 px-2 text-gray-600">Which field has the problem (e.g., PID-8)</td>
                    </tr>
                    <tr className="border-b">
                      <td className="py-2 px-2 font-medium">Current Value</td>
                      <td className="py-2 px-2 text-gray-600">The invalid value currently in the record</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2 font-medium">Valid Values</td>
                      <td className="py-2 px-2 text-gray-600">Clickable list of acceptable values</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <Eye className="w-5 h-5" />
                Pro Tip: Daily Routine
              </h3>
              <p className="text-green-800">
                Check the Rejection Queue each morning before 11am. Clearing yesterday&apos;s rejections
                ensures they&apos;re included in today&apos;s batch submission.
              </p>
            </div>
          </div>
        );

      case 2: // Fixing Errors
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <MousePointer className="w-6 h-6 text-green-600" />
              Fixing Errors
            </h2>

            <p className="text-gray-700 mb-6">
              Fixing errors in the Rejection Queue is designed to be quick and easy.
              Most fixes can be applied with a single click.
            </p>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Method 1: Click-to-Fix (Recommended)</h3>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-6 mb-6">
              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-green-600 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    1
                  </div>
                  <div>
                    <h4 className="font-bold text-green-900">Find the Error Row</h4>
                    <p className="text-green-800 text-sm">
                      Locate the record with the error in the rejection queue.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-green-600 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    2
                  </div>
                  <div>
                    <h4 className="font-bold text-green-900">Review Valid Values</h4>
                    <p className="text-green-800 text-sm">
                      Look at the &quot;Valid Values&quot; column - these are the acceptable codes.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-green-600 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    3
                  </div>
                  <div>
                    <h4 className="font-bold text-green-900">Click the Correct Value</h4>
                    <p className="text-green-800 text-sm">
                      Simply <strong>click</strong> on the correct value. The fix is applied instantly!
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-8 h-8 bg-green-600 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                    4
                  </div>
                  <div>
                    <h4 className="font-bold text-green-900">Verify the Fix</h4>
                    <p className="text-green-800 text-sm">
                      The row turns green and shows &quot;Fixed&quot; status. Move to the next error.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Method 2: Manual Entry</h3>

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
              <p className="text-blue-800 text-sm mb-3">
                For errors where valid values aren&apos;t pre-populated (like diagnosis codes or free-text fields):
              </p>
              <ol className="text-blue-800 text-sm space-y-2">
                <li><strong>1.</strong> Click the &quot;Edit&quot; button on the error row</li>
                <li><strong>2.</strong> Enter the correct value in the text field</li>
                <li><strong>3.</strong> Click &quot;Apply&quot; to save your correction</li>
                <li><strong>4.</strong> The system validates your entry before accepting</li>
              </ol>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Special Actions</h3>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Trash2 className="w-5 h-5 text-yellow-600" />
                  <h4 className="font-bold text-yellow-900">Dismiss</h4>
                </div>
                <p className="text-sm text-yellow-800">
                  Use for false positives or errors that don&apos;t apply.
                  <strong> Requires a reason</strong> for audit purposes.
                </p>
              </div>

              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <HelpCircle className="w-5 h-5 text-purple-600" />
                  <h4 className="font-bold text-purple-900">AI Help</h4>
                </div>
                <p className="text-sm text-purple-800">
                  Click &quot;AI Help&quot; for guidance on unfamiliar error codes
                  or to understand what value to use.
                </p>
              </div>
            </div>

            <div className="bg-red-50 border-2 border-red-200 rounded-xl p-4">
              <h3 className="font-bold text-red-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                Warning: Don&apos;t Guess!
              </h3>
              <p className="text-red-800">
                If you&apos;re unsure about the correct value, <strong>don&apos;t guess</strong>.
                Use the AI Help feature, check the patient chart, or ask your supervisor.
                Incorrect data is worse than delayed data.
              </p>
            </div>
          </div>
        );

      case 3: // Resubmitting
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <RefreshCw className="w-6 h-6 text-blue-600" />
              Resubmitting Fixed Records
            </h2>

            <p className="text-gray-700 mb-6">
              Once you&apos;ve fixed all errors on a record, it needs to be resubmitted to DBHDS.
              Here&apos;s how the resubmission process works.
            </p>

            <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-blue-900 text-lg mb-4">After Fixing an Error</h3>

              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-green-500 text-white rounded-lg flex items-center justify-center flex-shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="font-bold text-blue-900">Status: Fixed</h4>
                    <p className="text-blue-800 text-sm">
                      The error row shows green &quot;Fixed&quot; badge. The record is validated again
                      to confirm the fix is valid.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-blue-500 text-white rounded-lg flex items-center justify-center flex-shrink-0">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="font-bold text-blue-900">Status: Ready to Resubmit</h4>
                    <p className="text-blue-800 text-sm">
                      When ALL errors on a record are fixed, it moves to &quot;Ready to Resubmit&quot;
                      status and will be included in the next batch.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-purple-500 text-white rounded-lg flex items-center justify-center flex-shrink-0">
                    <Zap className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="font-bold text-blue-900">Status: Submitted</h4>
                    <p className="text-blue-800 text-sm">
                      At 3pm, ready records are converted to HL7 and sent to DBHDS.
                      They disappear from the rejection queue.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Batch Resubmission Schedule</h3>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
              <p className="text-gray-700 text-sm mb-3">
                Fixed records are resubmitted in the daily 3pm batch:
              </p>
              <ul className="text-gray-700 text-sm space-y-2">
                <li><strong>Fix before 11am:</strong> Included in today&apos;s pre-flight and 3pm batch</li>
                <li><strong>Fix between 11am-3pm:</strong> May be included in today&apos;s batch if validated in time</li>
                <li><strong>Fix after 3pm:</strong> Included in tomorrow&apos;s batch</li>
              </ul>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Multiple Errors per Record</h3>

            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4 mb-6">
              <h4 className="font-bold text-yellow-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                Important: All Errors Must Be Fixed
              </h4>
              <p className="text-yellow-800 text-sm">
                If a record has multiple errors, <strong>all of them</strong> must be fixed before
                the record will be resubmitted. Partial fixes don&apos;t count - the record stays
                in the queue until every FATAL error is resolved.
              </p>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Tracking Your Progress</h3>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h4 className="font-bold text-green-900 mb-2">Rejection Count Badge</h4>
                <p className="text-sm text-green-800">
                  The red number on &quot;Rejections&quot; in the nav decreases as you fix errors.
                  Goal: Get it to zero!
                </p>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="font-bold text-blue-900 mb-2">Queue Statistics</h4>
                <p className="text-sm text-blue-800">
                  Top of the rejection page shows: Total Rejections, Fixed Today, Ready to Submit.
                </p>
              </div>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <CheckCircle2 className="w-5 h-5" />
                Success Workflow
              </h3>
              <p className="text-green-800">
                <strong>Best practice:</strong> Clear all rejections by 11am each day. This ensures
                previously failed records are validated with today&apos;s batch and submitted by 3pm.
                Don&apos;t let rejections accumulate!
              </p>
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
              Test your understanding of the rejection queue. You need <strong>80% or higher</strong> to pass.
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
                              ? 'bg-red-100 border-2 border-red-500'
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
                            className="w-4 h-4 text-red-600"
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
                        ? 'You passed! Module 6 is complete.'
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
                        className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700"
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
                        href="/training/codes"
                        className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700"
                      >
                        Next Module: Code Reference <ArrowRight className="w-5 h-5" />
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

        <div className="bg-red-50 border-2 border-red-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 bg-red-600 rounded-xl flex items-center justify-center flex-shrink-0">
              <XCircle className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 bg-red-200 text-red-800 rounded text-xs font-bold">Module 6</span>
                <span className="text-sm text-gray-600 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 15 min
                </span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">Rejection Queue</h1>
              <p className="text-gray-600">Find and fix validation errors that blocked submission</p>
            </div>
            {moduleProgress?.completed && <CheckCircle2 className="w-8 h-8 text-green-600 flex-shrink-0" />}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-sm text-gray-600 mb-2">
              <span>Section {currentSection + 1} of {sections.length}</span>
              <span>{sectionProgress.percentage}% Complete</span>
            </div>
            <div className="h-2 bg-red-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-red-600 rounded-full transition-all duration-500"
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
                  ? 'bg-red-600 text-white'
                  : isCompleted
                  ? 'bg-red-100 text-red-800 hover:bg-red-200'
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
                className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white font-bold rounded-lg hover:bg-red-700 ml-auto"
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
