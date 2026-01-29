'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ShieldAlert,
  CheckCircle2,
  Circle,
  Clock,
  AlertTriangle,
  AlertCircle,
  XCircle,
  HelpCircle,
  RotateCcw,
  Search,
  FileWarning,
  CheckCheck,
  Lightbulb,
} from 'lucide-react';
import {
  completeSection,
  completeModule,
  getModuleProgress,
  getSectionProgress,
  type ModuleProgress,
} from '@/lib/training-progress';

const MODULE_ID = 'validation';

const sections = [
  { id: 'overview', title: 'What is Validation?' },
  { id: 'priorities', title: 'FATAL vs WARNING' },
  { id: 'common-errors', title: 'Common Errors' },
  { id: 'reading-errors', title: 'Reading Error Messages' },
  { id: 'quiz', title: 'Knowledge Check' },
];

const quizQuestions = [
  {
    id: 1,
    question: 'What happens to records with FATAL validation errors?',
    options: [
      'They are submitted anyway with a warning flag',
      'They are NOT submitted until the error is fixed',
      'They are deleted from the system',
      'They are sent to a supervisor for approval',
    ],
    correctIndex: 1,
  },
  {
    id: 2,
    question: 'Which error type can be ignored if needed?',
    options: ['FATAL errors', 'WARNING errors', 'Both types', 'Neither type'],
    correctIndex: 1,
  },
  {
    id: 3,
    question: 'What does error code "Invalid Gender Code" typically mean?',
    options: [
      'The gender field is missing',
      'The value entered is not M, F, or U',
      'The patient is too young',
      'The gender does not match insurance records',
    ],
    correctIndex: 1,
  },
  {
    id: 4,
    question: 'Where can you find valid values for a field?',
    options: [
      'Only in the DBHDS manual',
      'In the fix file Valid Values column or dashboard dropdowns',
      'By calling DBHDS support',
      'Valid values are not provided',
    ],
    correctIndex: 1,
  },
];

export default function ValidationModule() {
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
              <ShieldAlert className="w-6 h-6 text-orange-600" />
              What is Validation?
            </h2>

            <p className="text-gray-700 mb-6">
              Before any patient record is sent to DBHDS, Pryzma runs it through <strong>70+ validation rules</strong>.
              This catches errors before they reach the state, preventing rejections and ensuring data quality.
            </p>

            <div className="bg-orange-50 border-2 border-orange-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-orange-900 text-lg mb-4">Why Validation Matters</h3>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-lg border border-orange-200">
                  <div className="flex items-center gap-2 mb-2">
                    <XCircle className="w-5 h-5 text-red-600" />
                    <h4 className="font-bold text-gray-900">Without Validation</h4>
                  </div>
                  <ul className="text-sm text-gray-700 space-y-1">
                    <li>Records rejected by DBHDS</li>
                    <li>Delayed reporting deadlines</li>
                    <li>Compliance issues</li>
                    <li>Manual rework required</li>
                  </ul>
                </div>

                <div className="bg-white p-4 rounded-lg border border-orange-200">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCheck className="w-5 h-5 text-green-600" />
                    <h4 className="font-bold text-gray-900">With Validation</h4>
                  </div>
                  <ul className="text-sm text-gray-700 space-y-1">
                    <li>Errors caught before submission</li>
                    <li>Clear instructions to fix</li>
                    <li>Higher first-pass acceptance</li>
                    <li>Automated compliance</li>
                  </ul>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">When Does Validation Run?</h3>

            <div className="space-y-3 mb-6">
              <div className="flex items-start gap-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-white font-bold">1</span>
                </div>
                <div>
                  <h4 className="font-bold text-blue-900">At 11:00 AM (Pre-flight)</h4>
                  <p className="text-sm text-blue-800">
                    All records scheduled for today&apos;s batch are validated. Errors are compiled into a fix file.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                <div className="w-10 h-10 bg-green-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-white font-bold">2</span>
                </div>
                <div>
                  <h4 className="font-bold text-green-900">When You Save & Process</h4>
                  <p className="text-sm text-green-800">
                    Immediate validation when submitting new records. Errors shown right away.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 p-4 bg-purple-50 border border-purple-200 rounded-lg">
                <div className="w-10 h-10 bg-purple-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-white font-bold">3</span>
                </div>
                <div>
                  <h4 className="font-bold text-purple-900">After Fixes Applied</h4>
                  <p className="text-sm text-purple-800">
                    Re-validation confirms your corrections are valid before resubmission.
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 border-2 border-gray-200 rounded-xl p-4">
              <h3 className="font-bold text-gray-900 flex items-center gap-2 mb-2">
                <Lightbulb className="w-5 h-5 text-yellow-600" />
                Key Concept
              </h3>
              <p className="text-gray-700">
                Validation is your <strong>safety net</strong>. It prevents bad data from reaching DBHDS
                and gives you clear instructions on how to fix issues. Embrace it as a helpful tool,
                not an obstacle!
              </p>
            </div>
          </div>
        );

      case 1: // FATAL vs WARNING
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <AlertTriangle className="w-6 h-6 text-red-600" />
              FATAL vs WARNING Errors
            </h2>

            <p className="text-gray-700 mb-6">
              Not all validation errors are equal. Pryzma categorizes errors into two priority levels
              that determine how urgently they need to be fixed.
            </p>

            <div className="grid grid-cols-2 gap-6 mb-6">
              {/* FATAL */}
              <div className="bg-red-50 border-2 border-red-300 rounded-xl p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 bg-red-600 rounded-xl flex items-center justify-center">
                    <XCircle className="w-7 h-7 text-white" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-red-900">FATAL</h3>
                    <span className="text-red-700 text-sm">Blocking Error</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="bg-white p-3 rounded-lg border border-red-200">
                    <h4 className="font-bold text-red-800 mb-1">What it means:</h4>
                    <p className="text-sm text-red-700">
                      This record <strong>CANNOT</strong> be submitted to DBHDS until the error is fixed.
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-red-200">
                    <h4 className="font-bold text-red-800 mb-1">What happens:</h4>
                    <ul className="text-sm text-red-700 space-y-1">
                      <li>Record is held from batch</li>
                      <li>Rolls to next business day if unfixed</li>
                      <li>Counts against compliance timelines</li>
                    </ul>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-red-200">
                    <h4 className="font-bold text-red-800 mb-1">Action required:</h4>
                    <p className="text-sm text-red-700 font-bold">
                      MUST be fixed before 3pm deadline
                    </p>
                  </div>
                </div>
              </div>

              {/* WARNING */}
              <div className="bg-yellow-50 border-2 border-yellow-300 rounded-xl p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 bg-yellow-500 rounded-xl flex items-center justify-center">
                    <AlertCircle className="w-7 h-7 text-white" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-yellow-900">WARNING</h3>
                    <span className="text-yellow-700 text-sm">Advisory Notice</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="bg-white p-3 rounded-lg border border-yellow-200">
                    <h4 className="font-bold text-yellow-800 mb-1">What it means:</h4>
                    <p className="text-sm text-yellow-700">
                      Record <strong>CAN</strong> be submitted, but there may be data quality issues.
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-yellow-200">
                    <h4 className="font-bold text-yellow-800 mb-1">What happens:</h4>
                    <ul className="text-sm text-yellow-700 space-y-1">
                      <li>Record is submitted normally</li>
                      <li>Warning logged for review</li>
                      <li>May affect data quality metrics</li>
                    </ul>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-yellow-200">
                    <h4 className="font-bold text-yellow-800 mb-1">Action required:</h4>
                    <p className="text-sm text-yellow-700 font-bold">
                      Optional - fix if time permits
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Priority Strategy</h3>

            <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4 mb-6">
              <div className="flex items-start gap-4">
                <div className="flex-shrink-0">
                  <div className="w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center font-bold">
                    !
                  </div>
                </div>
                <div>
                  <h4 className="font-bold text-blue-900 mb-2">Always Fix FATAL Errors First</h4>
                  <p className="text-blue-800 text-sm mb-2">
                    When reviewing errors, focus on FATAL issues before warnings. Here&apos;s the recommended approach:
                  </p>
                  <ol className="text-blue-800 text-sm space-y-1">
                    <li><strong>1.</strong> Filter to show only FATAL errors</li>
                    <li><strong>2.</strong> Fix all FATAL errors (these block submission)</li>
                    <li><strong>3.</strong> If time permits, address WARNING errors</li>
                    <li><strong>4.</strong> Warnings can wait until tomorrow if needed</li>
                  </ol>
                </div>
              </div>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <HelpCircle className="w-5 h-5" />
                Quick Reference
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="font-bold text-red-700">FATAL =</span>
                  <span className="text-green-800"> Must fix now</span>
                </div>
                <div>
                  <span className="font-bold text-yellow-700">WARNING =</span>
                  <span className="text-green-800"> Fix if you can</span>
                </div>
              </div>
            </div>
          </div>
        );

      case 2: // Common Errors
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <FileWarning className="w-6 h-6 text-red-600" />
              Common Validation Errors
            </h2>

            <p className="text-gray-700 mb-6">
              These are the most frequently encountered validation errors. Knowing them helps you
              prevent issues and fix them quickly when they occur.
            </p>

            {/* Invalid Code Errors */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-red-600 text-white rounded flex items-center justify-center text-sm">1</span>
                Invalid Code Errors
              </h3>
              <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                <div className="space-y-3">
                  <div className="bg-white p-3 rounded-lg border border-red-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-red-900">Invalid Gender Code</span>
                      <span className="px-2 py-0.5 bg-red-600 text-white text-xs rounded">FATAL</span>
                    </div>
                    <p className="text-sm text-gray-700 mb-2">
                      The gender value is not M, F, or U.
                    </p>
                    <div className="flex gap-4 text-sm">
                      <span className="text-red-700"><strong>Wrong:</strong> Male, Female, 1, 2</span>
                      <span className="text-green-700"><strong>Correct:</strong> M, F, U</span>
                    </div>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-red-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-red-900">Invalid Race Code</span>
                      <span className="px-2 py-0.5 bg-red-600 text-white text-xs rounded">FATAL</span>
                    </div>
                    <p className="text-sm text-gray-700 mb-2">
                      Race code is not a valid DBHDS code (1-9).
                    </p>
                    <div className="flex gap-4 text-sm">
                      <span className="text-red-700"><strong>Wrong:</strong> White, Black, Asian</span>
                      <span className="text-green-700"><strong>Correct:</strong> 1, 2, 3, 4, 5...</span>
                    </div>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-red-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-red-900">Invalid Drug Type Code</span>
                      <span className="px-2 py-0.5 bg-red-600 text-white text-xs rounded">FATAL</span>
                    </div>
                    <p className="text-sm text-gray-700 mb-2">
                      Drug type is not a valid DBHDS substance code.
                    </p>
                    <div className="flex gap-4 text-sm">
                      <span className="text-red-700"><strong>Wrong:</strong> Alcohol, Heroin</span>
                      <span className="text-green-700"><strong>Correct:</strong> 02, 05, 04...</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Missing Required Fields */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-red-600 text-white rounded flex items-center justify-center text-sm">2</span>
                Missing Required Fields
              </h3>
              <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                <div className="space-y-3">
                  <div className="bg-white p-3 rounded-lg border border-red-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-red-900">Missing Consumer ID</span>
                      <span className="px-2 py-0.5 bg-red-600 text-white text-xs rounded">FATAL</span>
                    </div>
                    <p className="text-sm text-gray-700">
                      Every record must have a Consumer ID. Check the Patient tab.
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-red-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-red-900">Missing Admission Date</span>
                      <span className="px-2 py-0.5 bg-red-600 text-white text-xs rounded">FATAL</span>
                    </div>
                    <p className="text-sm text-gray-700">
                      All admissions require an admission date on the Visit tab.
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-red-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-red-900">Missing Primary Diagnosis</span>
                      <span className="px-2 py-0.5 bg-red-600 text-white text-xs rounded">FATAL</span>
                    </div>
                    <p className="text-sm text-gray-700">
                      At least one ICD-10 diagnosis code is required on the Diagnosis tab.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Date & Logic Errors */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-yellow-500 text-white rounded flex items-center justify-center text-sm">3</span>
                Date & Logic Errors
              </h3>
              <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
                <div className="space-y-3">
                  <div className="bg-white p-3 rounded-lg border border-yellow-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-yellow-900">Discharge Without A03</span>
                      <span className="px-2 py-0.5 bg-red-600 text-white text-xs rounded">FATAL</span>
                    </div>
                    <p className="text-sm text-gray-700">
                      Discharge date entered but message type is not A03 (Discharge).
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-yellow-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-yellow-900">SMI/SED Age Mismatch</span>
                      <span className="px-2 py-0.5 bg-yellow-500 text-white text-xs rounded">WARNING</span>
                    </div>
                    <p className="text-sm text-gray-700">
                      Adult marked as SED (children only) or child marked as SMI (adults only).
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-yellow-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-yellow-900">Future Date</span>
                      <span className="px-2 py-0.5 bg-yellow-500 text-white text-xs rounded">WARNING</span>
                    </div>
                    <p className="text-sm text-gray-700">
                      Admission or service date is in the future.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <Lightbulb className="w-5 h-5" />
                Prevention Tip
              </h3>
              <p className="text-green-800">
                <strong>Always use dropdown menus</strong> when entering codes. Pryzma provides dropdowns
                with valid values for most coded fields. This prevents 90% of code-related errors.
              </p>
            </div>
          </div>
        );

      case 3: // Reading Error Messages
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Search className="w-6 h-6 text-blue-600" />
              Reading Error Messages
            </h2>

            <p className="text-gray-700 mb-6">
              Understanding error messages helps you quickly identify and fix issues.
              Here&apos;s how to decode Pryzma validation messages.
            </p>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Anatomy of an Error Message</h3>

            <div className="bg-gray-50 border-2 border-gray-200 rounded-xl p-4 mb-6">
              <div className="bg-red-100 border-l-4 border-red-600 p-4 rounded-r-lg mb-4">
                <div className="flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-mono text-sm text-gray-800">
                      <span className="text-red-600 font-bold">[FATAL]</span>{' '}
                      <span className="text-purple-600">PID-8</span>{' '}
                      Invalid Gender Code: &quot;<span className="text-orange-600">Male</span>&quot; is not a valid value.{' '}
                      <span className="text-green-600">Valid: M, F, U</span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="bg-white p-3 rounded-lg border">
                  <span className="font-bold text-red-600">[FATAL]</span>
                  <p className="text-gray-600 mt-1">Priority level - must be fixed</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <span className="font-bold text-purple-600">PID-8</span>
                  <p className="text-gray-600 mt-1">HL7 field code (Patient ID segment, field 8 = Gender)</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <span className="font-bold text-gray-800">Invalid Gender Code</span>
                  <p className="text-gray-600 mt-1">Error type description</p>
                </div>
                <div className="bg-white p-3 rounded-lg border">
                  <span className="font-bold text-orange-600">&quot;Male&quot;</span>
                  <p className="text-gray-600 mt-1">The invalid value you entered</p>
                </div>
                <div className="col-span-2 bg-white p-3 rounded-lg border">
                  <span className="font-bold text-green-600">Valid: M, F, U</span>
                  <p className="text-gray-600 mt-1">Acceptable values - use one of these!</p>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Common HL7 Field Codes</h3>

            <div className="overflow-x-auto mb-6">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="border p-2 text-left">Code</th>
                    <th className="border p-2 text-left">Field Name</th>
                    <th className="border p-2 text-left">Tab in Pryzma</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border p-2 font-mono text-purple-600">PID-3</td>
                    <td className="border p-2">Consumer ID</td>
                    <td className="border p-2">Patient Tab</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="border p-2 font-mono text-purple-600">PID-7</td>
                    <td className="border p-2">Date of Birth</td>
                    <td className="border p-2">Patient Tab</td>
                  </tr>
                  <tr>
                    <td className="border p-2 font-mono text-purple-600">PID-8</td>
                    <td className="border p-2">Gender</td>
                    <td className="border p-2">Patient Tab</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="border p-2 font-mono text-purple-600">PID-10</td>
                    <td className="border p-2">Race</td>
                    <td className="border p-2">Patient Tab</td>
                  </tr>
                  <tr>
                    <td className="border p-2 font-mono text-purple-600">PV1-2</td>
                    <td className="border p-2">Patient Class</td>
                    <td className="border p-2">Visit Tab</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="border p-2 font-mono text-purple-600">PV1-44</td>
                    <td className="border p-2">Admission Date</td>
                    <td className="border p-2">Visit Tab</td>
                  </tr>
                  <tr>
                    <td className="border p-2 font-mono text-purple-600">DG1-3</td>
                    <td className="border p-2">Diagnosis Code</td>
                    <td className="border p-2">Diagnosis Tab</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Finding More Information</h3>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Search className="w-5 h-5 text-blue-600" />
                  <h4 className="font-bold text-blue-900">In the Fix File</h4>
                </div>
                <p className="text-sm text-blue-800">
                  The &quot;Valid Values&quot; column shows all acceptable codes for that field.
                  Use the dropdown in the &quot;Corrected Value&quot; column.
                </p>
              </div>

              <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <HelpCircle className="w-5 h-5 text-purple-600" />
                  <h4 className="font-bold text-purple-900">AI Help</h4>
                </div>
                <p className="text-sm text-purple-800">
                  Click the AI Help button and paste the error message. The AI will explain
                  what it means and suggest the correct value.
                </p>
              </div>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <CheckCircle2 className="w-5 h-5" />
                Ready to Practice?
              </h3>
              <p className="text-green-800">
                You now understand how validation works! Take the quiz to test your knowledge,
                then try fixing some real errors in the rejection queue.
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
              Test your understanding of validation. You need <strong>80% or higher</strong> to pass.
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
                              ? 'bg-orange-100 border-2 border-orange-500'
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
                            className="w-4 h-4 text-orange-600"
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
                        ? 'You passed! Module 3 is complete.'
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
                        className="flex items-center gap-2 px-6 py-3 bg-orange-600 text-white font-bold rounded-lg hover:bg-orange-700"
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
                        href="/training/preflight-clinician"
                        className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700"
                      >
                        Next Module: Pre-flight Workflow <ArrowRight className="w-5 h-5" />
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

        <div className="bg-orange-50 border-2 border-orange-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 bg-orange-600 rounded-xl flex items-center justify-center flex-shrink-0">
              <ShieldAlert className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 bg-orange-200 text-orange-800 rounded text-xs font-bold">Module 3</span>
                <span className="text-sm text-gray-600 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 15 min
                </span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">Understanding Validation</h1>
              <p className="text-gray-600">Learn about validation rules, error types, and how to fix issues</p>
            </div>
            {moduleProgress?.completed && <CheckCircle2 className="w-8 h-8 text-green-600 flex-shrink-0" />}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-sm text-gray-600 mb-2">
              <span>Section {currentSection + 1} of {sections.length}</span>
              <span>{sectionProgress.percentage}% Complete</span>
            </div>
            <div className="h-2 bg-orange-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-orange-600 rounded-full transition-all duration-500"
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
                  ? 'bg-orange-600 text-white'
                  : isCompleted
                  ? 'bg-orange-100 text-orange-800 hover:bg-orange-200'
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
                className="flex items-center gap-2 px-6 py-3 bg-orange-600 text-white font-bold rounded-lg hover:bg-orange-700 ml-auto"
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
