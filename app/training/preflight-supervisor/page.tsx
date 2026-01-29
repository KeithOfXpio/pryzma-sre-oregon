'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  CheckCircle2,
  Circle,
  Users,
  BarChart3,
  AlertTriangle,
  Bell,
  Eye,
  TrendingUp,
  PieChart,
  Download,
  Mail,
  HelpCircle,
  RotateCcw,
  Shield,
  Activity,
} from 'lucide-react';
import {
  completeSection,
  completeModule,
  getModuleProgress,
  getSectionProgress,
  type ModuleProgress,
} from '@/lib/training-progress';

const MODULE_ID = 'preflight-supervisor';

const sections = [
  { id: 'dashboard', title: 'Monitoring the Dashboard' },
  { id: 'metrics', title: 'Understanding Metrics' },
  { id: 'team-tracking', title: 'Tracking Team Progress' },
  { id: 'escalation', title: 'Handling Unfixed Records' },
  { id: 'quiz', title: 'Knowledge Check' },
];

const quizQuestions = [
  {
    id: 1,
    question: 'What metric shows the percentage of errors that have been corrected?',
    options: ['Total Records', 'Fix Rate', 'Error Count', 'Submission Rate'],
    correctIndex: 1,
  },
  {
    id: 2,
    question: 'What should supervisors prioritize monitoring?',
    options: [
      'WARNING errors only',
      'FATAL errors - they block submission',
      'Records from yesterday',
      'All records equally',
    ],
    correctIndex: 1,
  },
  {
    id: 3,
    question: 'What happens to records with unfixed FATAL errors at 3pm?',
    options: [
      'They are submitted with errors',
      'They are deleted from the system',
      'They are held until the next business day',
      'They are automatically fixed',
    ],
    correctIndex: 2,
  },
  {
    id: 4,
    question: 'How are clinicians notified about pre-flight errors?',
    options: [
      'Phone call from supervisor',
      'Text message',
      'Email notification (no PHI) with dashboard link',
      'No notification - they must check manually',
    ],
    correctIndex: 2,
  },
];

export default function PreflightSupervisorModule() {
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
      case 0: // Monitoring the Dashboard
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Eye className="w-6 h-6 text-indigo-600" />
              Monitoring the Pre-flight Dashboard
            </h2>

            <p className="text-gray-700 mb-6">
              As a supervisor, the Pre-flight Dashboard gives you a real-time view of today&apos;s
              validation status and your team&apos;s progress fixing errors before the 3pm deadline.
            </p>

            <div className="bg-indigo-50 border-2 border-indigo-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-indigo-900 text-lg mb-4 flex items-center gap-2">
                <BarChart3 className="w-5 h-5" />
                Dashboard Overview
              </h3>

              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-indigo-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                    1
                  </div>
                  <div>
                    <h4 className="font-bold text-indigo-900">Summary Cards</h4>
                    <p className="text-indigo-800 text-sm">
                      Top of dashboard shows: Total Records, FATAL Errors, WARNING Errors, Fix Rate
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-indigo-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                    2
                  </div>
                  <div>
                    <h4 className="font-bold text-indigo-900">Countdown Timer</h4>
                    <p className="text-indigo-800 text-sm">
                      Shows time remaining until the 3pm submission deadline
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-indigo-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                    3
                  </div>
                  <div>
                    <h4 className="font-bold text-indigo-900">Error List</h4>
                    <p className="text-indigo-800 text-sm">
                      Detailed list of all validation errors, filterable by priority and status
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-indigo-600 text-white rounded-lg flex items-center justify-center font-bold flex-shrink-0">
                    4
                  </div>
                  <div>
                    <h4 className="font-bold text-indigo-900">Progress Tracking</h4>
                    <p className="text-indigo-800 text-sm">
                      Visual indicators showing which errors have been fixed vs. pending
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Accessing the Dashboard</h3>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
              <ol className="space-y-2 text-sm">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 bg-indigo-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">1</span>
                  <span>Click <strong>&quot;Pre-flight&quot;</strong> in the navigation bar (available after 11am)</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 bg-indigo-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">2</span>
                  <span>Or click the link in the email notification sent at 11am</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 bg-indigo-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">3</span>
                  <span>The dashboard auto-refreshes every 30 seconds to show latest status</span>
                </li>
              </ol>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <HelpCircle className="w-5 h-5" />
                Supervisor Best Practice
              </h3>
              <p className="text-green-800">
                Check the pre-flight dashboard at <strong>11:30 AM</strong> for initial status,
                then monitor every hour until 3pm. Focus attention on records still showing
                FATAL errors after 1pm.
              </p>
            </div>
          </div>
        );

      case 1: // Understanding Metrics
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <TrendingUp className="w-6 h-6 text-blue-600" />
              Understanding Key Metrics
            </h2>

            <p className="text-gray-700 mb-6">
              The pre-flight dashboard displays several metrics that help you understand
              today&apos;s submission readiness and identify potential issues.
            </p>

            <div className="grid grid-cols-2 gap-4 mb-6">
              {/* Total Records */}
              <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
                    <Activity className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="font-bold text-blue-900">Total Records</h3>
                </div>
                <p className="text-sm text-blue-800 mb-2">
                  Number of patient records scheduled for today&apos;s batch submission.
                </p>
                <div className="bg-white p-2 rounded text-center">
                  <span className="text-2xl font-bold text-blue-600">247</span>
                  <span className="text-sm text-gray-600 block">records in today&apos;s batch</span>
                </div>
              </div>

              {/* FATAL Errors */}
              <div className="bg-red-50 border-2 border-red-200 rounded-xl p-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-red-600 rounded-lg flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="font-bold text-red-900">FATAL Errors</h3>
                </div>
                <p className="text-sm text-red-800 mb-2">
                  Blocking errors that <strong>MUST</strong> be fixed before submission.
                </p>
                <div className="bg-white p-2 rounded text-center">
                  <span className="text-2xl font-bold text-red-600">12</span>
                  <span className="text-sm text-gray-600 block">must fix before 3pm</span>
                </div>
              </div>

              {/* WARNING Errors */}
              <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-yellow-500 rounded-lg flex items-center justify-center">
                    <Bell className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="font-bold text-yellow-900">WARNING Errors</h3>
                </div>
                <p className="text-sm text-yellow-800 mb-2">
                  Advisory issues - records will submit but data quality may be affected.
                </p>
                <div className="bg-white p-2 rounded text-center">
                  <span className="text-2xl font-bold text-yellow-600">8</span>
                  <span className="text-sm text-gray-600 block">optional to fix</span>
                </div>
              </div>

              {/* Fix Rate */}
              <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-green-600 rounded-lg flex items-center justify-center">
                    <PieChart className="w-5 h-5 text-white" />
                  </div>
                  <h3 className="font-bold text-green-900">Fix Rate</h3>
                </div>
                <p className="text-sm text-green-800 mb-2">
                  Percentage of errors that have been corrected so far.
                </p>
                <div className="bg-white p-2 rounded text-center">
                  <span className="text-2xl font-bold text-green-600">75%</span>
                  <span className="text-sm text-gray-600 block">errors resolved</span>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Target Metrics</h3>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2">Metric</th>
                    <th className="text-left py-2">Target by 3pm</th>
                    <th className="text-left py-2">Why it Matters</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b">
                    <td className="py-2 font-medium text-red-700">FATAL Errors</td>
                    <td className="py-2"><strong>0</strong></td>
                    <td className="py-2 text-gray-600">Any unfixed = delayed submission</td>
                  </tr>
                  <tr className="border-b">
                    <td className="py-2 font-medium text-green-700">Fix Rate (FATAL)</td>
                    <td className="py-2"><strong>100%</strong></td>
                    <td className="py-2 text-gray-600">All blocking errors must be resolved</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-medium text-yellow-700">Fix Rate (Overall)</td>
                    <td className="py-2"><strong>&gt;90%</strong></td>
                    <td className="py-2 text-gray-600">Shows team diligence on data quality</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4">
              <h3 className="font-bold text-blue-900 flex items-center gap-2 mb-2">
                <TrendingUp className="w-5 h-5" />
                Progress Tracking
              </h3>
              <p className="text-blue-800">
                The fix rate updates in real-time as clinicians correct errors. A healthy workflow
                shows fix rate climbing steadily from 11am to 3pm, with FATAL errors reaching zero
                well before the deadline.
              </p>
            </div>
          </div>
        );

      case 2: // Team Tracking
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Users className="w-6 h-6 text-purple-600" />
              Tracking Team Progress
            </h2>

            <p className="text-gray-700 mb-6">
              As a supervisor, you can track which team members have errors assigned to them
              and monitor their progress throughout the day.
            </p>

            <div className="bg-purple-50 border-2 border-purple-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-purple-900 text-lg mb-4">Team View Features</h3>

              <div className="space-y-4">
                <div className="bg-white p-4 rounded-lg border border-purple-200">
                  <h4 className="font-bold text-purple-800 mb-2">Error Assignment</h4>
                  <p className="text-sm text-purple-700">
                    Errors are grouped by the clinician responsible for that patient record.
                    Filter by team member to see their specific workload.
                  </p>
                </div>

                <div className="bg-white p-4 rounded-lg border border-purple-200">
                  <h4 className="font-bold text-purple-800 mb-2">Progress Indicators</h4>
                  <p className="text-sm text-purple-700">
                    Each team member shows: Total Errors, Fixed, Remaining, and their individual Fix Rate.
                  </p>
                </div>

                <div className="bg-white p-4 rounded-lg border border-purple-200">
                  <h4 className="font-bold text-purple-800 mb-2">Last Activity</h4>
                  <p className="text-sm text-purple-700">
                    See when each clinician last made a correction. Identify who may need a reminder.
                  </p>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Using the Fix File for Oversight</h3>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
              <div className="flex items-start gap-4">
                <Download className="w-6 h-6 text-purple-600 flex-shrink-0 mt-1" />
                <div>
                  <h4 className="font-bold text-gray-900 mb-2">Download the Master Fix File</h4>
                  <p className="text-sm text-gray-700 mb-2">
                    The supervisor view can download the complete fix file with all errors, not just
                    errors for a specific clinician.
                  </p>
                  <ul className="text-sm text-gray-600 space-y-1">
                    <li>Filter by clinician to see their assigned errors</li>
                    <li>Track completion status for each error row</li>
                    <li>Export reports for compliance documentation</li>
                  </ul>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Notification Status</h3>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Mail className="w-5 h-5 text-green-600" />
                  <h4 className="font-bold text-green-900">Email Sent</h4>
                </div>
                <p className="text-sm text-green-800">
                  Confirmation that the 11am email notification was successfully sent
                  to each clinician with errors.
                </p>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Eye className="w-5 h-5 text-blue-600" />
                  <h4 className="font-bold text-blue-900">Dashboard Access</h4>
                </div>
                <p className="text-sm text-blue-800">
                  Track when team members have logged into the dashboard to review their errors.
                </p>
              </div>
            </div>

            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4">
              <h3 className="font-bold text-yellow-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                Action Needed Alert
              </h3>
              <p className="text-yellow-800">
                If a team member has FATAL errors but hasn&apos;t accessed the dashboard by <strong>1pm</strong>,
                consider reaching out directly. The system does not send reminder emails automatically.
              </p>
            </div>
          </div>
        );

      case 3: // Handling Unfixed Records
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Shield className="w-6 h-6 text-red-600" />
              Handling Unfixed Records
            </h2>

            <p className="text-gray-700 mb-6">
              When the 3pm deadline arrives, any records with remaining FATAL errors cannot be submitted.
              Here&apos;s what happens and how to handle it.
            </p>

            <div className="bg-red-50 border-2 border-red-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-red-900 text-lg mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5" />
                At 3:00 PM
              </h3>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-lg border border-red-200">
                  <h4 className="font-bold text-green-700 mb-2 flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5" />
                    Clean + Fixed Records
                  </h4>
                  <ul className="text-sm text-gray-700 space-y-1">
                    <li>Converted to HL7 format</li>
                    <li>Transmitted to DBHDS</li>
                    <li>Marked as &quot;Submitted&quot; in system</li>
                    <li>Appear in Batch History</li>
                  </ul>
                </div>

                <div className="bg-white p-4 rounded-lg border border-red-200">
                  <h4 className="font-bold text-red-700 mb-2 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5" />
                    Unfixed FATAL Records
                  </h4>
                  <ul className="text-sm text-gray-700 space-y-1">
                    <li>NOT submitted to DBHDS</li>
                    <li>Held in system</li>
                    <li>Rolled to next business day</li>
                    <li>Supervisor notified</li>
                  </ul>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Escalation Workflow</h3>

            <div className="space-y-3 mb-6">
              <div className="flex items-start gap-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                <div className="w-8 h-8 bg-yellow-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                  1
                </div>
                <div>
                  <h4 className="font-bold text-yellow-900">2:00 PM - One Hour Warning</h4>
                  <p className="text-sm text-yellow-800">
                    Review remaining FATAL errors. Contact clinicians who haven&apos;t started fixes.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 p-4 bg-orange-50 border border-orange-200 rounded-lg">
                <div className="w-8 h-8 bg-orange-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                  2
                </div>
                <div>
                  <h4 className="font-bold text-orange-900">2:30 PM - Critical Review</h4>
                  <p className="text-sm text-orange-800">
                    For remaining errors: Can you fix them yourself? Is the clinician available?
                    Document any blockers.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                <div className="w-8 h-8 bg-red-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                  3
                </div>
                <div>
                  <h4 className="font-bold text-red-900">3:00 PM - Deadline</h4>
                  <p className="text-sm text-red-800">
                    Any remaining FATAL errors will cause those records to be held.
                    Note which records were affected for follow-up.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="w-8 h-8 bg-blue-500 text-white rounded-full flex items-center justify-center font-bold flex-shrink-0">
                  4
                </div>
                <div>
                  <h4 className="font-bold text-blue-900">Next Business Day</h4>
                  <p className="text-sm text-blue-800">
                    Held records appear in tomorrow&apos;s pre-flight. Prioritize these as they&apos;re
                    already delayed.
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-purple-50 border-2 border-purple-200 rounded-xl p-4 mb-6">
              <h3 className="font-bold text-purple-900 flex items-center gap-2 mb-2">
                <HelpCircle className="w-5 h-5" />
                Can Supervisors Fix Errors Directly?
              </h3>
              <p className="text-purple-800">
                <strong>Yes!</strong> Supervisors with appropriate access can fix errors in the dashboard
                or fix file just like clinicians. This is useful for emergencies when the assigned
                clinician is unavailable.
              </p>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <TrendingUp className="w-5 h-5" />
                Continuous Improvement
              </h3>
              <p className="text-green-800">
                Track which error types occur most frequently and which clinicians need additional training.
                Common errors often indicate EHR workflow issues that can be addressed proactively.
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
              Test your understanding of the supervisor pre-flight workflow. You need <strong>80% or higher</strong> to pass.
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
                              ? 'bg-indigo-100 border-2 border-indigo-500'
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
                            className="w-4 h-4 text-indigo-600"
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
                        ? 'You passed! Module 5 is complete.'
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
                        className="flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700"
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
                        href="/training/rejections"
                        className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700"
                      >
                        Next Module: Rejection Queue <ArrowRight className="w-5 h-5" />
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

        <div className="bg-indigo-50 border-2 border-indigo-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 bg-indigo-600 rounded-xl flex items-center justify-center flex-shrink-0">
              <Users className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 bg-indigo-200 text-indigo-800 rounded text-xs font-bold">Module 5</span>
                <span className="text-sm text-gray-600 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 15 min
                </span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">Pre-flight Workflow (Supervisors)</h1>
              <p className="text-gray-600">Monitor team progress and manage the daily submission workflow</p>
            </div>
            {moduleProgress?.completed && <CheckCircle2 className="w-8 h-8 text-green-600 flex-shrink-0" />}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-sm text-gray-600 mb-2">
              <span>Section {currentSection + 1} of {sections.length}</span>
              <span>{sectionProgress.percentage}% Complete</span>
            </div>
            <div className="h-2 bg-indigo-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all duration-500"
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
                  ? 'bg-indigo-600 text-white'
                  : isCompleted
                  ? 'bg-indigo-100 text-indigo-800 hover:bg-indigo-200'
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
                className="flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 ml-auto"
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
