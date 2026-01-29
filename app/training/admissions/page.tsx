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
  User,
  Calendar,
  Pill,
  Stethoscope,
  ClipboardList,
  Activity,
  CreditCard,
  AlertTriangle,
  HelpCircle,
  RotateCcw,
  Save,
  Send,
} from 'lucide-react';
import {
  completeSection,
  completeModule,
  getModuleProgress,
  getSectionProgress,
  type ModuleProgress,
} from '@/lib/training-progress';

const MODULE_ID = 'admissions';

const sections = [
  { id: 'patient', title: 'Patient Tab', icon: User },
  { id: 'visit', title: 'Visit Tab', icon: Calendar },
  { id: 'substance', title: 'Substance Tabs', icon: Pill },
  { id: 'clinical', title: 'Clinical Tab', icon: Stethoscope },
  { id: 'assessments', title: 'Assessments Tab', icon: ClipboardList },
  { id: 'diagnosis', title: 'Diagnosis Tab', icon: Activity },
  { id: 'insurance', title: 'Insurance Tab', icon: CreditCard },
  { id: 'quiz', title: 'Knowledge Check', icon: CheckCircle2 },
];

const quizQuestions = [
  {
    id: 1,
    question: 'Which tab contains the Consumer ID field?',
    options: ['Visit Tab', 'Patient Tab', 'Clinical Tab', 'Insurance Tab'],
    correctIndex: 1,
  },
  {
    id: 2,
    question: 'What does A01 message type represent?',
    options: ['Patient Update', 'Patient Discharge', 'Patient Admission', 'Patient Transfer'],
    correctIndex: 2,
  },
  {
    id: 3,
    question: 'Where do you enter the primary drug of choice?',
    options: ['Patient Tab', 'Clinical Tab', 'Substance (Primary) Tab', 'Assessments Tab'],
    correctIndex: 2,
  },
  {
    id: 4,
    question: 'What is the difference between "Save" and "Save & Process"?',
    options: [
      'Save deletes the record, Save & Process keeps it',
      'Save stores locally, Save & Process sends to DBHDS immediately',
      'Save stores the record, Save & Process queues it for batch submission',
      'There is no difference',
    ],
    correctIndex: 2,
  },
];

export default function AdmissionsModule() {
  const [currentSection, setCurrentSection] = useState(0);
  const [moduleProgress, setModuleProgress] = useState<ModuleProgress | null>(null);
  const [sectionProgress, setSectionProgress] = useState({ completed: 0, total: 8, percentage: 0 });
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
      case 0: // Patient Tab
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <User className="w-6 h-6 text-blue-600" />
              Patient Tab - Demographics
            </h2>

            <p className="text-gray-700 mb-6">
              The Patient tab captures core demographic information required by DBHDS.
              This data identifies the patient and provides essential background.
            </p>

            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-6">
              <h3 className="font-bold text-blue-900 mb-2">Key Fields</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h4 className="font-bold text-blue-800">Consumer ID *</h4>
                  <p className="text-sm text-blue-700">Unique patient identifier from your EHR</p>
                </div>
                <div>
                  <h4 className="font-bold text-blue-800">Date of Birth *</h4>
                  <p className="text-sm text-blue-700">Format: MM/DD/YYYY</p>
                </div>
                <div>
                  <h4 className="font-bold text-blue-800">Gender *</h4>
                  <p className="text-sm text-blue-700">M = Male, F = Female, U = Unknown</p>
                </div>
                <div>
                  <h4 className="font-bold text-blue-800">Race *</h4>
                  <p className="text-sm text-blue-700">Use DBHDS race codes (see Code Reference)</p>
                </div>
              </div>
            </div>

            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4 mb-6">
              <h3 className="font-bold text-yellow-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                Common Errors on Patient Tab
              </h3>
              <ul className="text-yellow-800 space-y-1 text-sm">
                <li><strong>Invalid Gender Code:</strong> Use only M, F, or U - not &quot;Male&quot; or &quot;Female&quot;</li>
                <li><strong>Missing Consumer ID:</strong> This field is required for all submissions</li>
                <li><strong>Invalid Race Code:</strong> Must use DBHDS codes (1-9), not descriptions</li>
              </ul>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <HelpCircle className="w-5 h-5" />
                Pro Tip
              </h3>
              <p className="text-green-800">
                Always use the dropdown menus when available - they show valid DBHDS codes.
                Never type codes manually unless you&apos;re certain of the exact format.
              </p>
            </div>
          </div>
        );

      case 1: // Visit Tab
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Calendar className="w-6 h-6 text-purple-600" />
              Visit Tab - Admission Details
            </h2>

            <p className="text-gray-700 mb-6">
              The Visit tab captures information about this specific service episode,
              including dates and the type of message being sent to DBHDS.
            </p>

            <div className="bg-purple-50 border-l-4 border-purple-500 p-4 mb-6">
              <h3 className="font-bold text-purple-900 mb-2">Key Fields</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h4 className="font-bold text-purple-800">Admission Date *</h4>
                  <p className="text-sm text-purple-700">When the patient entered services</p>
                </div>
                <div>
                  <h4 className="font-bold text-purple-800">Discharge Date</h4>
                  <p className="text-sm text-purple-700">Only for A03 (discharge) messages</p>
                </div>
                <div>
                  <h4 className="font-bold text-purple-800">Message Type *</h4>
                  <p className="text-sm text-purple-700">A01, A03, or A08 (see below)</p>
                </div>
                <div>
                  <h4 className="font-bold text-purple-800">Patient Class</h4>
                  <p className="text-sm text-purple-700">Inpatient, Outpatient, etc.</p>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Message Types Explained</h3>
            <div className="space-y-3 mb-6">
              <div className="flex items-start gap-3 p-3 bg-green-50 border border-green-200 rounded-lg">
                <div className="w-12 h-12 bg-green-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-white font-bold">A01</span>
                </div>
                <div>
                  <h4 className="font-bold text-green-900">Admit</h4>
                  <p className="text-sm text-green-800">
                    New patient admission. Use when a patient enters services for the first time or returns after discharge.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                <div className="w-12 h-12 bg-red-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-white font-bold">A03</span>
                </div>
                <div>
                  <h4 className="font-bold text-red-900">Discharge</h4>
                  <p className="text-sm text-red-800">
                    Patient discharge. Requires a discharge date. Use when ending services.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-white font-bold">A08</span>
                </div>
                <div>
                  <h4 className="font-bold text-blue-900">Update</h4>
                  <p className="text-sm text-blue-800">
                    Update existing admission. Use when correcting or adding information to an existing record.
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-red-50 border-2 border-red-200 rounded-xl p-4">
              <h3 className="font-bold text-red-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                Warning: A03 Without Discharge Date
              </h3>
              <p className="text-red-800">
                Selecting A03 (Discharge) without entering a discharge date will cause a FATAL validation error.
                The record will not be submitted until this is corrected.
              </p>
            </div>
          </div>
        );

      case 2: // Substance Tabs
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Pill className="w-6 h-6 text-orange-600" />
              Substance Tabs - Drug Use Information
            </h2>

            <p className="text-gray-700 mb-6">
              There are three substance tabs: Primary, Secondary, and Tertiary.
              These capture the patient&apos;s drug use history for substance abuse reporting.
            </p>

            <div className="bg-orange-50 border-l-4 border-orange-500 p-4 mb-6">
              <h3 className="font-bold text-orange-900 mb-2">Primary Substance Tab</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <h4 className="font-bold text-orange-800">Drug Type *</h4>
                  <p className="text-orange-700">Primary substance of abuse (e.g., Alcohol, Heroin, Marijuana)</p>
                </div>
                <div>
                  <h4 className="font-bold text-orange-800">Method of Use</h4>
                  <p className="text-orange-700">How the drug is consumed (oral, IV, smoking, etc.)</p>
                </div>
                <div>
                  <h4 className="font-bold text-orange-800">Frequency of Use</h4>
                  <p className="text-orange-700">How often (daily, weekly, monthly, etc.)</p>
                </div>
                <div>
                  <h4 className="font-bold text-orange-800">Age at First Use</h4>
                  <p className="text-orange-700">Age when patient first used this substance</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <h4 className="font-bold text-gray-800 mb-2">Secondary Substance</h4>
                <p className="text-sm text-gray-600">
                  If the patient uses multiple substances, enter the second most problematic drug here.
                  Same fields as primary.
                </p>
              </div>
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <h4 className="font-bold text-gray-800 mb-2">Tertiary Substance</h4>
                <p className="text-sm text-gray-600">
                  Third substance if applicable. Leave blank if the patient only uses one or two substances.
                </p>
              </div>
            </div>

            <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4 mb-6">
              <h3 className="font-bold text-blue-900 mb-2">Common Drug Type Codes</h3>
              <div className="grid grid-cols-3 gap-2 text-sm">
                <div className="bg-white p-2 rounded"><strong>01</strong> - None</div>
                <div className="bg-white p-2 rounded"><strong>02</strong> - Alcohol</div>
                <div className="bg-white p-2 rounded"><strong>03</strong> - Cocaine/Crack</div>
                <div className="bg-white p-2 rounded"><strong>04</strong> - Marijuana</div>
                <div className="bg-white p-2 rounded"><strong>05</strong> - Heroin</div>
                <div className="bg-white p-2 rounded"><strong>06</strong> - Non-Rx Methadone</div>
                <div className="bg-white p-2 rounded"><strong>07</strong> - Other Opiates</div>
                <div className="bg-white p-2 rounded"><strong>08</strong> - PCP</div>
                <div className="bg-white p-2 rounded"><strong>09</strong> - Hallucinogens</div>
              </div>
              <p className="text-xs text-blue-700 mt-2">
                See the Code Reference module for the complete list of drug type codes.
              </p>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <HelpCircle className="w-5 h-5" />
                When to Leave Substance Tabs Empty
              </h3>
              <p className="text-green-800">
                For mental health patients without substance abuse history, you can select &quot;01 - None&quot;
                for primary drug type. Secondary and tertiary tabs can be left blank.
              </p>
            </div>
          </div>
        );

      case 3: // Clinical Tab
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Stethoscope className="w-6 h-6 text-red-600" />
              Clinical Tab - SMI/SED & Status
            </h2>

            <p className="text-gray-700 mb-6">
              The Clinical tab captures mental health designations and other clinical indicators
              required for state reporting.
            </p>

            <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-6">
              <h3 className="font-bold text-red-900 mb-2">Key Fields</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <h4 className="font-bold text-red-800">SMI/SED Status *</h4>
                  <p className="text-red-700">Serious Mental Illness / Serious Emotional Disturbance designation</p>
                </div>
                <div>
                  <h4 className="font-bold text-red-800">Pregnant Status</h4>
                  <p className="text-red-700">Y = Yes, N = No (females only)</p>
                </div>
                <div>
                  <h4 className="font-bold text-red-800">Military Status</h4>
                  <p className="text-red-700">Veteran or active military status</p>
                </div>
                <div>
                  <h4 className="font-bold text-red-800">Gender Identity</h4>
                  <p className="text-red-700">Optional field for gender identity reporting</p>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">SMI/SED Codes</h3>
            <div className="space-y-2 mb-6">
              <div className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                <div className="w-10 h-10 bg-purple-600 rounded flex items-center justify-center">
                  <span className="text-white font-bold">1</span>
                </div>
                <div>
                  <span className="font-bold text-gray-900">SMI - Serious Mental Illness</span>
                  <span className="text-gray-600 text-sm ml-2">(Adults 18+)</span>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                <div className="w-10 h-10 bg-blue-600 rounded flex items-center justify-center">
                  <span className="text-white font-bold">2</span>
                </div>
                <div>
                  <span className="font-bold text-gray-900">SED - Serious Emotional Disturbance</span>
                  <span className="text-gray-600 text-sm ml-2">(Children under 18)</span>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                <div className="w-10 h-10 bg-gray-600 rounded flex items-center justify-center">
                  <span className="text-white font-bold">3</span>
                </div>
                <div>
                  <span className="font-bold text-gray-900">Neither SMI nor SED</span>
                  <span className="text-gray-600 text-sm ml-2">(Doesn&apos;t meet criteria)</span>
                </div>
              </div>
            </div>

            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4">
              <h3 className="font-bold text-yellow-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                Age and SMI/SED Mismatch
              </h3>
              <p className="text-yellow-800">
                DBHDS validation will flag records where a child (under 18) has SMI status
                or an adult (18+) has SED status. Use SMI for adults and SED for children.
              </p>
            </div>
          </div>
        );

      case 4: // Assessments Tab
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <ClipboardList className="w-6 h-6 text-teal-600" />
              Assessments Tab - Clinical Screening
            </h2>

            <p className="text-gray-700 mb-6">
              The Assessments tab captures standardized clinical screening results
              that are reported to DBHDS for quality measures.
            </p>

            <div className="bg-teal-50 border-l-4 border-teal-500 p-4 mb-6">
              <h3 className="font-bold text-teal-900 mb-2">Available Assessments</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <h4 className="font-bold text-teal-800">PHQ-9</h4>
                  <p className="text-teal-700">Depression screening (0-27 scale)</p>
                </div>
                <div>
                  <h4 className="font-bold text-teal-800">GAD-7</h4>
                  <p className="text-teal-700">Anxiety screening (0-21 scale)</p>
                </div>
                <div>
                  <h4 className="font-bold text-teal-800">Columbia Suicide</h4>
                  <p className="text-teal-700">Suicide risk screening</p>
                </div>
                <div>
                  <h4 className="font-bold text-teal-800">CAGE-AID</h4>
                  <p className="text-teal-700">Substance use screening</p>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-6">
              <h4 className="font-bold text-gray-800 mb-2">How to Enter Assessment Scores</h4>
              <ol className="text-sm text-gray-700 space-y-2">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 bg-teal-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">1</span>
                  <span>Select the assessment type from the dropdown</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 bg-teal-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">2</span>
                  <span>Enter the date the assessment was administered</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 bg-teal-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">3</span>
                  <span>Enter the total score (within valid range for that assessment)</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 bg-teal-600 text-white rounded-full flex items-center justify-center flex-shrink-0 text-xs">4</span>
                  <span>Add additional assessments using the &quot;Add Assessment&quot; button</span>
                </li>
              </ol>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <HelpCircle className="w-5 h-5" />
                Optional But Valuable
              </h3>
              <p className="text-green-800">
                Assessments are not required for DBHDS submission but are highly valuable for
                quality reporting. Enter them when available to improve data completeness.
              </p>
            </div>
          </div>
        );

      case 5: // Diagnosis Tab
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Activity className="w-6 h-6 text-indigo-600" />
              Diagnosis Tab - ICD-10 Codes
            </h2>

            <p className="text-gray-700 mb-6">
              The Diagnosis tab captures the patient&apos;s diagnoses using ICD-10-CM codes.
              At least one primary diagnosis is required for DBHDS submission.
            </p>

            <div className="bg-indigo-50 border-l-4 border-indigo-500 p-4 mb-6">
              <h3 className="font-bold text-indigo-900 mb-2">Key Fields</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <h4 className="font-bold text-indigo-800">Primary Diagnosis *</h4>
                  <p className="text-indigo-700">Main reason for treatment (ICD-10-CM code)</p>
                </div>
                <div>
                  <h4 className="font-bold text-indigo-800">Secondary Diagnosis</h4>
                  <p className="text-indigo-700">Additional diagnoses if applicable</p>
                </div>
                <div>
                  <h4 className="font-bold text-indigo-800">Diagnosis Date</h4>
                  <p className="text-indigo-700">When the diagnosis was made</p>
                </div>
                <div>
                  <h4 className="font-bold text-indigo-800">Diagnosing Provider</h4>
                  <p className="text-indigo-700">Clinician who made the diagnosis</p>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Common Mental Health ICD-10 Codes</h3>
            <div className="grid grid-cols-2 gap-2 mb-6 text-sm">
              <div className="bg-gray-50 p-2 rounded border"><strong>F32.1</strong> - Major depressive disorder, moderate</div>
              <div className="bg-gray-50 p-2 rounded border"><strong>F33.1</strong> - Major depressive disorder, recurrent</div>
              <div className="bg-gray-50 p-2 rounded border"><strong>F41.1</strong> - Generalized anxiety disorder</div>
              <div className="bg-gray-50 p-2 rounded border"><strong>F43.10</strong> - Post-traumatic stress disorder</div>
              <div className="bg-gray-50 p-2 rounded border"><strong>F31.9</strong> - Bipolar disorder, unspecified</div>
              <div className="bg-gray-50 p-2 rounded border"><strong>F20.9</strong> - Schizophrenia, unspecified</div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Common Substance Use ICD-10 Codes</h3>
            <div className="grid grid-cols-2 gap-2 mb-6 text-sm">
              <div className="bg-gray-50 p-2 rounded border"><strong>F10.20</strong> - Alcohol dependence, uncomplicated</div>
              <div className="bg-gray-50 p-2 rounded border"><strong>F11.20</strong> - Opioid dependence, uncomplicated</div>
              <div className="bg-gray-50 p-2 rounded border"><strong>F12.20</strong> - Cannabis dependence, uncomplicated</div>
              <div className="bg-gray-50 p-2 rounded border"><strong>F14.20</strong> - Cocaine dependence, uncomplicated</div>
            </div>

            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4">
              <h3 className="font-bold text-yellow-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                Diagnosis Code Format
              </h3>
              <p className="text-yellow-800">
                Enter ICD-10 codes with the decimal point (e.g., F32.1, not F321).
                The system will validate the format and flag invalid codes.
              </p>
            </div>
          </div>
        );

      case 6: // Insurance Tab
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <CreditCard className="w-6 h-6 text-green-600" />
              Insurance Tab - Payer Information
            </h2>

            <p className="text-gray-700 mb-6">
              The Insurance tab captures the patient&apos;s primary insurance or payer information.
              This helps DBHDS understand funding sources for behavioral health services.
            </p>

            <div className="bg-green-50 border-l-4 border-green-500 p-4 mb-6">
              <h3 className="font-bold text-green-900 mb-2">Key Fields</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <h4 className="font-bold text-green-800">Primary Payer</h4>
                  <p className="text-green-700">Main source of payment for services</p>
                </div>
                <div>
                  <h4 className="font-bold text-green-800">Insurance ID</h4>
                  <p className="text-green-700">Member ID or policy number</p>
                </div>
                <div>
                  <h4 className="font-bold text-green-800">Group Number</h4>
                  <p className="text-green-700">Employer group ID if applicable</p>
                </div>
                <div>
                  <h4 className="font-bold text-green-800">Authorization Number</h4>
                  <p className="text-green-700">Prior auth number if required</p>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Common Payer Types</h3>
            <div className="space-y-2 mb-6">
              <div className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                <div className="w-10 h-10 bg-blue-600 rounded flex items-center justify-center">
                  <span className="text-white font-bold text-xs">MC</span>
                </div>
                <span className="font-medium text-gray-900">Medicaid</span>
              </div>
              <div className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                <div className="w-10 h-10 bg-red-600 rounded flex items-center justify-center">
                  <span className="text-white font-bold text-xs">MR</span>
                </div>
                <span className="font-medium text-gray-900">Medicare</span>
              </div>
              <div className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                <div className="w-10 h-10 bg-purple-600 rounded flex items-center justify-center">
                  <span className="text-white font-bold text-xs">PI</span>
                </div>
                <span className="font-medium text-gray-900">Private Insurance</span>
              </div>
              <div className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                <div className="w-10 h-10 bg-gray-600 rounded flex items-center justify-center">
                  <span className="text-white font-bold text-xs">SF</span>
                </div>
                <span className="font-medium text-gray-900">Self-Pay / Uninsured</span>
              </div>
            </div>

            <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4 mb-6">
              <h3 className="font-bold text-blue-900 flex items-center gap-2 mb-2">
                <Save className="w-5 h-5" />
                Save vs. Save & Process
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="bg-white p-3 rounded border">
                  <h4 className="font-bold text-gray-800 flex items-center gap-1">
                    <Save className="w-4 h-4" /> Save
                  </h4>
                  <p className="text-gray-600">
                    Stores the record locally. It will NOT be included in the next batch submission.
                    Use this for incomplete records.
                  </p>
                </div>
                <div className="bg-white p-3 rounded border">
                  <h4 className="font-bold text-gray-800 flex items-center gap-1">
                    <Send className="w-4 h-4" /> Save & Process
                  </h4>
                  <p className="text-gray-600">
                    Stores the record AND queues it for batch submission. The record will be
                    validated and included in the next scheduled batch.
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <CheckCircle2 className="w-5 h-5" />
                You&apos;ve Completed the Form Walkthrough!
              </h3>
              <p className="text-green-800">
                You now understand all 8 tabs of the admission form. Next, take the knowledge check
                to confirm your understanding.
              </p>
            </div>
          </div>
        );

      case 7: // Quiz
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-6 h-6 text-green-600" />
              Knowledge Check
            </h2>

            <p className="text-gray-700 mb-6">
              Test your understanding of the admission form. You need <strong>80% or higher</strong> to pass.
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
                    onClick={() => setCurrentSection(6)}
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
                        ? 'You passed! Module 2 is complete.'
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
                        href="/training/validation"
                        className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700"
                      >
                        Next Module: Validation <ArrowRight className="w-5 h-5" />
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

        <div className="bg-green-50 border-2 border-green-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 bg-green-600 rounded-xl flex items-center justify-center flex-shrink-0">
              <FileText className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 bg-green-200 text-green-800 rounded text-xs font-bold">Module 2</span>
                <span className="text-sm text-gray-600 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 20 min
                </span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">Entering Patient Admissions</h1>
              <p className="text-gray-600">Step-by-step guide to the 8-tab admission form</p>
            </div>
            {moduleProgress?.completed && <CheckCircle2 className="w-8 h-8 text-green-600 flex-shrink-0" />}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-sm text-gray-600 mb-2">
              <span>Section {currentSection + 1} of {sections.length}</span>
              <span>{sectionProgress.percentage}% Complete</span>
            </div>
            <div className="h-2 bg-green-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-green-600 rounded-full transition-all duration-500"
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
          const SectionIcon = section.icon;

          return (
            <button
              key={section.id}
              onClick={() => setCurrentSection(index)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg font-medium whitespace-nowrap transition-colors ${
                isCurrent
                  ? 'bg-green-600 text-white'
                  : isCompleted
                  ? 'bg-green-100 text-green-800 hover:bg-green-200'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {isCompleted ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <SectionIcon className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">{section.title}</span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="bg-white border-2 border-gray-200 rounded-xl overflow-hidden">
        <div className="p-6">
          {renderSectionContent()}

          {/* Navigation (not for quiz section) */}
          {currentSection < 7 && (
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
                className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 ml-auto"
              >
                {currentSection === 6 ? 'Take Quiz' : 'Next'} <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
