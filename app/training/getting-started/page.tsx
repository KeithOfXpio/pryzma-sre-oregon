'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Play,
  Building2,
  FileText,
  Zap,
  AlertTriangle,
  Send,
  RotateCcw,
  BarChart3,
  Calendar,
  Users,
  HelpCircle,
} from 'lucide-react';
import {
  completeSection,
  completeModule,
  getModuleProgress,
  getSectionProgress,
  type ModuleProgress,
} from '@/lib/training-progress';

const MODULE_ID = 'getting-started';

const sections = [
  { id: 'intro', title: 'What is DBHDS Reporting?' },
  { id: 'workflow', title: 'The Daily Workflow' },
  { id: 'dashboard', title: 'Navigating the Dashboard' },
  { id: 'quiz', title: 'Knowledge Check' },
];

const quizQuestions = [
  {
    id: 1,
    question: 'What does DBHDS stand for?',
    options: [
      'Department of Behavioral Health and Developmental Services',
      'Database Health Data System',
      'Division of Behavioral Health Data Services',
      'Department of Behavioral Human Development Services',
    ],
    correctIndex: 0,
  },
  {
    id: 2,
    question: 'At what time does the pre-flight validation run?',
    options: ['9:00 AM', '11:00 AM', '1:00 PM', '3:00 PM'],
    correctIndex: 1,
  },
  {
    id: 3,
    question: 'What happens at 3:00 PM in the daily workflow?',
    options: [
      'Pre-flight validation begins',
      'Fix files are generated',
      'Corrected records are submitted to DBHDS',
      'The system shuts down',
    ],
    correctIndex: 2,
  },
  {
    id: 4,
    question: 'What format does Pryzma convert records to for state submission?',
    options: ['CSV files', 'PDF documents', 'HL7 v2.8 ADT messages', 'Excel spreadsheets'],
    correctIndex: 2,
  },
];

export default function GettingStartedModule() {
  const [currentSection, setCurrentSection] = useState(0);
  const [moduleProgress, setModuleProgress] = useState<ModuleProgress | null>(null);
  const [sectionProgress, setSectionProgress] = useState({ completed: 0, total: 4, percentage: 0 });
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
    // Complete current section
    handleSectionComplete(sections[currentSection].id);

    // Move to next section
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

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-6">
        <Link
          href="/training"
          className="inline-flex items-center gap-2 text-blue-600 hover:text-blue-800 mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Training Hub
        </Link>

        <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 bg-blue-600 rounded-xl flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 bg-blue-200 text-blue-800 rounded text-xs font-bold">
                  Module 1
                </span>
                <span className="text-sm text-gray-600 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 10 min
                </span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">Getting Started</h1>
              <p className="text-gray-600">
                Learn what DBHDS reporting is and how Pryzma SRE automates the process
              </p>
            </div>
            {moduleProgress?.completed && (
              <CheckCircle2 className="w-8 h-8 text-green-600 flex-shrink-0" />
            )}
          </div>

          {/* Progress Bar */}
          <div className="mt-4">
            <div className="flex items-center justify-between text-sm text-gray-600 mb-2">
              <span>Section {currentSection + 1} of {sections.length}</span>
              <span>{sectionProgress.percentage}% Complete</span>
            </div>
            <div className="h-2 bg-blue-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 rounded-full transition-all duration-500"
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
                  ? 'bg-blue-600 text-white'
                  : isCompleted
                  ? 'bg-green-100 text-green-800 hover:bg-green-200'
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

      {/* Content Sections */}
      <div className="bg-white border-2 border-gray-200 rounded-xl overflow-hidden">
        {/* Section 1: What is DBHDS Reporting? */}
        {currentSection === 0 && (
          <div className="p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Building2 className="w-6 h-6 text-blue-600" />
              What is DBHDS Reporting?
            </h2>

            <div className="prose prose-blue max-w-none">
              <p className="text-gray-700 mb-4">
                <strong>DBHDS</strong> stands for the <strong>Virginia Department of Behavioral Health and Developmental Services</strong>.
                This state agency requires all community services boards (CSBs) like Fairfax to report patient admission and discharge data.
              </p>

              <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-6">
                <h3 className="font-bold text-blue-900 mb-2">Why do we report?</h3>
                <ul className="text-blue-800 space-y-1">
                  <li>State funding allocation depends on accurate patient data</li>
                  <li>Regulatory compliance with Virginia state requirements</li>
                  <li>Population health tracking and resource planning</li>
                  <li>Federal reporting requirements (SAMHSA)</li>
                </ul>
              </div>

              <h3 className="text-lg font-bold text-gray-900 mb-3">What data is reported?</h3>
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h4 className="font-bold text-gray-800 mb-2">Patient Demographics</h4>
                  <ul className="text-sm text-gray-600 space-y-1">
                    <li>Consumer ID</li>
                    <li>Date of Birth</li>
                    <li>Gender, Race, Ethnicity</li>
                    <li>Address, Employment</li>
                  </ul>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h4 className="font-bold text-gray-800 mb-2">Service Information</h4>
                  <ul className="text-sm text-gray-600 space-y-1">
                    <li>Admission/Discharge Dates</li>
                    <li>Service Type (SA, MH)</li>
                    <li>Diagnosis Codes (ICD-10)</li>
                    <li>Clinical Assessments</li>
                  </ul>
                </div>
              </div>

              <h3 className="text-lg font-bold text-gray-900 mb-3">What is Pryzma SRE?</h3>
              <p className="text-gray-700 mb-4">
                <strong>Pryzma State Reporting Engine (SRE)</strong> automates the entire DBHDS reporting process:
              </p>

              <div className="flex items-start gap-4 mb-4">
                <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-green-700 font-bold">1</span>
                </div>
                <div>
                  <h4 className="font-bold text-gray-800">Collects Data</h4>
                  <p className="text-sm text-gray-600">Pulls patient records from your EHR (NextGen)</p>
                </div>
              </div>

              <div className="flex items-start gap-4 mb-4">
                <div className="w-10 h-10 bg-yellow-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-yellow-700 font-bold">2</span>
                </div>
                <div>
                  <h4 className="font-bold text-gray-800">Validates</h4>
                  <p className="text-sm text-gray-600">Checks against 70+ DBHDS rules to catch errors before submission</p>
                </div>
              </div>

              <div className="flex items-start gap-4 mb-4">
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-blue-700 font-bold">3</span>
                </div>
                <div>
                  <h4 className="font-bold text-gray-800">Converts</h4>
                  <p className="text-sm text-gray-600">Transforms records to HL7 v2.8 ADT messages (state-required format)</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-purple-700 font-bold">4</span>
                </div>
                <div>
                  <h4 className="font-bold text-gray-800">Transmits</h4>
                  <p className="text-sm text-gray-600">Sends to DBHDS via secure Mirth Connect channel</p>
                </div>
              </div>
            </div>

            {/* Next Button */}
            <div className="mt-8 flex justify-end">
              <button
                onClick={handleNextSection}
                className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700"
              >
                Next: The Daily Workflow <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* Section 2: The Daily Workflow */}
        {currentSection === 1 && (
          <div className="p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Calendar className="w-6 h-6 text-purple-600" />
              The Daily Workflow
            </h2>

            <p className="text-gray-700 mb-6">
              Pryzma SRE uses a <strong>two-phase daily batch workflow</strong> to ensure accurate submissions
              while giving clinicians time to fix any errors.
            </p>

            {/* Timeline Visual */}
            <div className="relative mb-8">
              <div className="absolute left-8 top-0 bottom-0 w-1 bg-gray-200"></div>

              {/* 11 AM */}
              <div className="relative flex items-start gap-4 mb-8">
                <div className="w-16 h-16 bg-yellow-500 rounded-full flex items-center justify-center z-10 border-4 border-white shadow-lg">
                  <Clock className="w-8 h-8 text-white" />
                </div>
                <div className="flex-1 bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-2xl font-bold text-yellow-800">11:00 AM</span>
                    <span className="px-2 py-1 bg-yellow-200 text-yellow-800 rounded text-sm font-bold">
                      PRE-FLIGHT
                    </span>
                  </div>
                  <h3 className="font-bold text-gray-900 mb-1">Pre-flight Validation Runs</h3>
                  <p className="text-gray-600 text-sm mb-2">
                    The system scans all new and updated records, checking them against 70+ validation rules.
                  </p>
                  <ul className="text-sm text-gray-700 space-y-1">
                    <li className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-yellow-600" />
                      Fix file (XLSX) generated with all errors
                    </li>
                    <li className="flex items-center gap-2">
                      <Send className="w-4 h-4 text-yellow-600" />
                      Email notification sent to clinicians
                    </li>
                  </ul>
                </div>
              </div>

              {/* 11 AM - 3 PM */}
              <div className="relative flex items-start gap-4 mb-8">
                <div className="w-16 h-16 bg-blue-500 rounded-full flex items-center justify-center z-10 border-4 border-white shadow-lg">
                  <Users className="w-8 h-8 text-white" />
                </div>
                <div className="flex-1 bg-blue-50 border-2 border-blue-200 rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-2xl font-bold text-blue-800">11 AM - 3 PM</span>
                    <span className="px-2 py-1 bg-blue-200 text-blue-800 rounded text-sm font-bold">
                      FIX WINDOW
                    </span>
                  </div>
                  <h3 className="font-bold text-gray-900 mb-1">Clinicians Fix Errors</h3>
                  <p className="text-gray-600 text-sm mb-2">
                    4-hour window for staff to correct validation errors before submission.
                  </p>
                  <ul className="text-sm text-gray-700 space-y-1">
                    <li className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-blue-600" />
                      Download fix file, enter corrections
                    </li>
                    <li className="flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-blue-600" />
                      Or fix directly in the dashboard
                    </li>
                  </ul>
                </div>
              </div>

              {/* 3 PM */}
              <div className="relative flex items-start gap-4">
                <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center z-10 border-4 border-white shadow-lg">
                  <Send className="w-8 h-8 text-white" />
                </div>
                <div className="flex-1 bg-green-50 border-2 border-green-200 rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-2xl font-bold text-green-800">3:00 PM</span>
                    <span className="px-2 py-1 bg-green-200 text-green-800 rounded text-sm font-bold">
                      SUBMISSION
                    </span>
                  </div>
                  <h3 className="font-bold text-gray-900 mb-1">Corrected Records Submitted</h3>
                  <p className="text-gray-600 text-sm mb-2">
                    All fixed records are converted to HL7 and sent to DBHDS.
                  </p>
                  <ul className="text-sm text-gray-700 space-y-1">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-green-600" />
                      Valid records submitted successfully
                    </li>
                    <li className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-600" />
                      Unfixed errors held until next day
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="bg-red-50 border-2 border-red-200 rounded-xl p-4 mb-6">
              <h3 className="font-bold text-red-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                Important: The 3pm Deadline
              </h3>
              <p className="text-red-800">
                Records with <strong>FATAL errors</strong> that are not corrected by 3pm will NOT be submitted.
                They will be held and included in the next day&apos;s batch instead.
              </p>
            </div>

            {/* Navigation */}
            <div className="mt-8 flex justify-between">
              <button
                onClick={() => setCurrentSection(0)}
                className="flex items-center gap-2 px-6 py-3 bg-gray-100 text-gray-700 font-bold rounded-lg hover:bg-gray-200"
              >
                <ArrowLeft className="w-5 h-5" /> Previous
              </button>
              <button
                onClick={handleNextSection}
                className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700"
              >
                Next: Navigating the Dashboard <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* Section 3: Navigating the Dashboard */}
        {currentSection === 2 && (
          <div className="p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-green-600" />
              Navigating the Dashboard
            </h2>

            <p className="text-gray-700 mb-6">
              The Pryzma SRE dashboard provides quick access to all reporting functions.
              Here&apos;s an overview of the main pages:
            </p>

            <div className="grid gap-4 mb-6">
              {/* Dashboard */}
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <BarChart3 className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">Dashboard (Home)</h3>
                    <p className="text-sm text-gray-600 mb-2">
                      Overview of today&apos;s pipeline status, pending records, and recent activity.
                      Start here to see the big picture.
                    </p>
                    <Link href="/" className="text-blue-600 text-sm font-medium hover:underline">
                      View Dashboard &rarr;
                    </Link>
                  </div>
                </div>
              </div>

              {/* Admission */}
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <FileText className="w-5 h-5 text-green-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">Admission Form</h3>
                    <p className="text-sm text-gray-600 mb-2">
                      Enter new patient admissions using the 8-tab form. Covers demographics,
                      visit info, substance use, clinical data, and more.
                    </p>
                    <Link href="/admission" className="text-blue-600 text-sm font-medium hover:underline">
                      View Admission Form &rarr;
                    </Link>
                  </div>
                </div>
              </div>

              {/* Rejections */}
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <AlertTriangle className="w-5 h-5 text-red-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">Rejection Queue</h3>
                    <p className="text-sm text-gray-600 mb-2">
                      View and fix records that failed validation. Click valid values to apply fixes,
                      then resubmit corrected records.
                    </p>
                    <Link href="/rejections" className="text-blue-600 text-sm font-medium hover:underline">
                      View Rejections &rarr;
                    </Link>
                  </div>
                </div>
              </div>

              {/* Pre-flight */}
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Clock className="w-5 h-5 text-purple-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">Pre-flight Dashboard</h3>
                    <p className="text-sm text-gray-600 mb-2">
                      Monitor the 11am pre-flight validation. Download fix files, track corrections,
                      and see countdown to 3pm submission.
                    </p>
                    <Link href="/preflight" className="text-blue-600 text-sm font-medium hover:underline">
                      View Pre-flight &rarr;
                    </Link>
                  </div>
                </div>
              </div>

              {/* Batches */}
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Zap className="w-5 h-5 text-orange-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">Batch History</h3>
                    <p className="text-sm text-gray-600 mb-2">
                      View historical batch submissions. See what was sent to DBHDS,
                      including success rates and any rejections.
                    </p>
                    <Link href="/batches" className="text-blue-600 text-sm font-medium hover:underline">
                      View Batches &rarr;
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4 mb-6">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <HelpCircle className="w-5 h-5" />
                Pro Tip: AI Help
              </h3>
              <p className="text-green-800">
                Click the <strong>AI Help</strong> button in the navigation bar anytime you need assistance.
                The AI can explain error messages, suggest fixes, and guide you through any workflow.
              </p>
            </div>

            {/* Navigation */}
            <div className="mt-8 flex justify-between">
              <button
                onClick={() => setCurrentSection(1)}
                className="flex items-center gap-2 px-6 py-3 bg-gray-100 text-gray-700 font-bold rounded-lg hover:bg-gray-200"
              >
                <ArrowLeft className="w-5 h-5" /> Previous
              </button>
              <button
                onClick={handleNextSection}
                className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700"
              >
                Next: Knowledge Check <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* Section 4: Quiz */}
        {currentSection === 3 && (
          <div className="p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-6 h-6 text-green-600" />
              Knowledge Check
            </h2>

            <p className="text-gray-700 mb-6">
              Test your understanding of DBHDS reporting and the Pryzma SRE workflow.
              You need <strong>80% or higher</strong> to pass.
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
                              ? 'bg-blue-100 border-2 border-blue-500'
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
                            className="w-4 h-4 text-blue-600"
                          />
                          <span className="text-gray-700">{option}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}

                <div className="flex justify-between items-center pt-4">
                  <button
                    onClick={() => setCurrentSection(2)}
                    className="flex items-center gap-2 px-6 py-3 bg-gray-100 text-gray-700 font-bold rounded-lg hover:bg-gray-200"
                  >
                    <ArrowLeft className="w-5 h-5" /> Review Material
                  </button>
                  <button
                    onClick={handleQuizSubmit}
                    disabled={Object.keys(quizAnswers).length < quizQuestions.length}
                    className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Submit Quiz <CheckCircle2 className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ) : (
              <div>
                {/* Quiz Results */}
                <div
                  className={`p-6 rounded-xl mb-6 ${
                    quizScore >= 80
                      ? 'bg-green-50 border-2 border-green-200'
                      : 'bg-red-50 border-2 border-red-200'
                  }`}
                >
                  <div className="text-center">
                    <div
                      className={`text-5xl font-bold mb-2 ${
                        quizScore >= 80 ? 'text-green-600' : 'text-red-600'
                      }`}
                    >
                      {quizScore}%
                    </div>
                    <h3
                      className={`text-xl font-bold ${
                        quizScore >= 80 ? 'text-green-800' : 'text-red-800'
                      }`}
                    >
                      {quizScore >= 80 ? 'Congratulations!' : 'Not quite there yet'}
                    </h3>
                    <p
                      className={`${
                        quizScore >= 80 ? 'text-green-700' : 'text-red-700'
                      }`}
                    >
                      {quizScore >= 80
                        ? 'You passed! Module 1 is complete.'
                        : 'You need 80% to pass. Review the material and try again.'}
                    </p>
                  </div>
                </div>

                {/* Show correct answers */}
                <div className="space-y-4 mb-6">
                  {quizQuestions.map((q, qIndex) => {
                    const userAnswer = quizAnswers[q.id];
                    const isCorrect = userAnswer === q.correctIndex;

                    return (
                      <div
                        key={q.id}
                        className={`p-4 rounded-lg border ${
                          isCorrect
                            ? 'bg-green-50 border-green-200'
                            : 'bg-red-50 border-red-200'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {isCorrect ? (
                            <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                          )}
                          <div>
                            <p className="font-medium text-gray-900">
                              {qIndex + 1}. {q.question}
                            </p>
                            <p
                              className={`text-sm mt-1 ${
                                isCorrect ? 'text-green-700' : 'text-red-700'
                              }`}
                            >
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

                {/* Next actions */}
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
                        className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700"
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
                        href="/training/admissions"
                        className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700"
                      >
                        Next Module: Entering Admissions <ArrowRight className="w-5 h-5" />
                      </Link>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
