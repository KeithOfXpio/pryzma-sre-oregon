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
  AlertTriangle,
  Search,
  HelpCircle,
  RotateCcw,
  Hash,
  Users,
  Pill,
  Heart,
  FileText,
  Lightbulb,
} from 'lucide-react';
import {
  completeSection,
  completeModule,
  getModuleProgress,
  getSectionProgress,
  type ModuleProgress,
} from '@/lib/training-progress';

const MODULE_ID = 'codes';

const sections = [
  { id: 'overview', title: 'Code Tables Overview' },
  { id: 'demographics', title: 'Demographics Codes' },
  { id: 'substance', title: 'Substance Use Codes' },
  { id: 'clinical', title: 'Clinical Codes' },
  { id: 'quiz', title: 'Knowledge Check' },
];

const quizQuestions = [
  {
    id: 1,
    question: 'What is the valid code for "Female" in the Gender field?',
    options: ['1', 'Female', 'F', '02'],
    correctIndex: 2,
  },
  {
    id: 2,
    question: 'Which drug type code represents Alcohol?',
    options: ['01', '02', '03', '04'],
    correctIndex: 1,
  },
  {
    id: 3,
    question: 'What does race code "5" represent?',
    options: ['White', 'Black', 'Asian', 'Native Hawaiian/Pacific Islander'],
    correctIndex: 3,
  },
  {
    id: 4,
    question: 'Where is the best place to find valid codes while entering data?',
    options: [
      'Memorize them all',
      'Use the dropdown menus in Pryzma',
      'Search Google',
      'Call DBHDS support',
    ],
    correctIndex: 1,
  },
];

export default function CodesModule() {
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
      case 0: // Code Tables Overview
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Hash className="w-6 h-6 text-teal-600" />
              Code Tables Overview
            </h2>

            <p className="text-gray-700 mb-6">
              DBHDS requires specific coded values for many fields. Understanding these codes
              is essential for accurate data entry and avoiding validation errors.
            </p>

            <div className="bg-teal-50 border-2 border-teal-200 rounded-xl p-6 mb-6">
              <h3 className="font-bold text-teal-900 text-lg mb-4">Why Codes Matter</h3>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-lg border border-teal-200">
                  <h4 className="font-bold text-teal-900 mb-2">Standardization</h4>
                  <p className="text-sm text-teal-800">
                    Codes ensure everyone reports data the same way. &quot;M&quot; always means Male,
                    &quot;02&quot; always means Alcohol.
                  </p>
                </div>

                <div className="bg-white p-4 rounded-lg border border-teal-200">
                  <h4 className="font-bold text-teal-900 mb-2">Data Quality</h4>
                  <p className="text-sm text-teal-800">
                    Using standard codes allows DBHDS to aggregate and analyze data
                    accurately across all providers.
                  </p>
                </div>

                <div className="bg-white p-4 rounded-lg border border-teal-200">
                  <h4 className="font-bold text-teal-900 mb-2">Validation</h4>
                  <p className="text-sm text-teal-800">
                    Invalid codes cause FATAL errors that block submission. Learning
                    valid codes prevents rejections.
                  </p>
                </div>

                <div className="bg-white p-4 rounded-lg border border-teal-200">
                  <h4 className="font-bold text-teal-900 mb-2">Compliance</h4>
                  <p className="text-sm text-teal-800">
                    State reporting requirements mandate specific code sets. Using
                    correct codes ensures compliance.
                  </p>
                </div>
              </div>
            </div>

            <h3 className="text-lg font-bold text-gray-900 mb-3">Code Categories in Pryzma</h3>

            <div className="space-y-3 mb-6">
              <div className="flex items-center gap-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <Users className="w-8 h-8 text-blue-600 flex-shrink-0" />
                <div>
                  <h4 className="font-bold text-blue-900">Demographics Codes</h4>
                  <p className="text-sm text-blue-800">
                    Gender, Race, Ethnicity, Marital Status, Employment Status
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 p-4 bg-purple-50 border border-purple-200 rounded-lg">
                <Pill className="w-8 h-8 text-purple-600 flex-shrink-0" />
                <div>
                  <h4 className="font-bold text-purple-900">Substance Use Codes</h4>
                  <p className="text-sm text-purple-800">
                    Drug Types, Method of Use, Frequency of Use, Route of Administration
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                <Heart className="w-8 h-8 text-green-600 flex-shrink-0" />
                <div>
                  <h4 className="font-bold text-green-900">Clinical Codes</h4>
                  <p className="text-sm text-green-800">
                    SMI/SED Status, Diagnosis (ICD-10), Living Arrangement, Referral Source
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4">
              <h3 className="font-bold text-green-900 flex items-center gap-2 mb-2">
                <Lightbulb className="w-5 h-5" />
                Pro Tip: Use Dropdowns!
              </h3>
              <p className="text-green-800">
                Pryzma provides <strong>dropdown menus</strong> for most coded fields. Always use
                the dropdown instead of typing codes manually. This prevents typos and ensures
                you use valid values.
              </p>
            </div>
          </div>
        );

      case 1: // Demographics Codes
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Users className="w-6 h-6 text-blue-600" />
              Demographics Codes
            </h2>

            <p className="text-gray-700 mb-6">
              Patient demographics use standardized codes defined by DBHDS.
              These are entered on the Patient tab of the admission form.
            </p>

            {/* Gender Codes */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-blue-600 text-white rounded flex items-center justify-center text-sm">1</span>
                Gender Codes
              </h3>
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-blue-300">
                      <th className="text-left py-2 px-2 font-bold text-blue-900">Code</th>
                      <th className="text-left py-2 px-2 font-bold text-blue-900">Meaning</th>
                      <th className="text-left py-2 px-2 font-bold text-blue-900">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="text-blue-800">
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">M</td>
                      <td className="py-2 px-2">Male</td>
                      <td className="py-2 px-2 text-blue-600">Most common</td>
                    </tr>
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">F</td>
                      <td className="py-2 px-2">Female</td>
                      <td className="py-2 px-2 text-blue-600">Most common</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2 font-mono font-bold">U</td>
                      <td className="py-2 px-2">Unknown</td>
                      <td className="py-2 px-2 text-blue-600">Use only when truly unknown</td>
                    </tr>
                  </tbody>
                </table>
                <div className="mt-3 p-2 bg-red-100 rounded text-red-800 text-sm">
                  <strong>Common Error:</strong> Entering &quot;Male&quot; or &quot;Female&quot; instead of &quot;M&quot; or &quot;F&quot;
                </div>
              </div>
            </div>

            {/* Race Codes */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-blue-600 text-white rounded flex items-center justify-center text-sm">2</span>
                Race Codes
              </h3>
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-blue-300">
                      <th className="text-left py-2 px-2 font-bold text-blue-900">Code</th>
                      <th className="text-left py-2 px-2 font-bold text-blue-900">Race</th>
                    </tr>
                  </thead>
                  <tbody className="text-blue-800">
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">1</td>
                      <td className="py-2 px-2">Alaska Native</td>
                    </tr>
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">2</td>
                      <td className="py-2 px-2">American Indian</td>
                    </tr>
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">3</td>
                      <td className="py-2 px-2">Asian</td>
                    </tr>
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">4</td>
                      <td className="py-2 px-2">Black or African American</td>
                    </tr>
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">5</td>
                      <td className="py-2 px-2">Native Hawaiian or Other Pacific Islander</td>
                    </tr>
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">6</td>
                      <td className="py-2 px-2">White</td>
                    </tr>
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">7</td>
                      <td className="py-2 px-2">Some Other Race Alone</td>
                    </tr>
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">8</td>
                      <td className="py-2 px-2">Two or More Races</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2 font-mono font-bold">9</td>
                      <td className="py-2 px-2">Unknown/Not Reported</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Ethnicity Codes */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-blue-600 text-white rounded flex items-center justify-center text-sm">3</span>
                Ethnicity Codes
              </h3>
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-blue-300">
                      <th className="text-left py-2 px-2 font-bold text-blue-900">Code</th>
                      <th className="text-left py-2 px-2 font-bold text-blue-900">Ethnicity</th>
                    </tr>
                  </thead>
                  <tbody className="text-blue-800">
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">1</td>
                      <td className="py-2 px-2">Hispanic or Latino</td>
                    </tr>
                    <tr className="border-b border-blue-200">
                      <td className="py-2 px-2 font-mono font-bold">2</td>
                      <td className="py-2 px-2">Not Hispanic or Latino</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2 font-mono font-bold">9</td>
                      <td className="py-2 px-2">Unknown/Not Reported</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4">
              <h3 className="font-bold text-yellow-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                Important Note
              </h3>
              <p className="text-yellow-800">
                Race and Ethnicity are <strong>separate fields</strong>. A patient can be any race
                AND Hispanic/Latino or Not Hispanic/Latino. Make sure to complete both fields.
              </p>
            </div>
          </div>
        );

      case 2: // Substance Use Codes
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Pill className="w-6 h-6 text-purple-600" />
              Substance Use Codes
            </h2>

            <p className="text-gray-700 mb-6">
              Substance use information is entered on the Primary, Secondary, and Tertiary
              Substance tabs. Each requires specific coded values.
            </p>

            {/* Drug Type Codes */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-purple-600 text-white rounded flex items-center justify-center text-sm">1</span>
                Drug Type Codes
              </h3>
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
                <div className="grid grid-cols-2 gap-2">
                  <table className="text-sm">
                    <thead>
                      <tr className="border-b border-purple-300">
                        <th className="text-left py-1 px-2 font-bold text-purple-900">Code</th>
                        <th className="text-left py-1 px-2 font-bold text-purple-900">Drug Type</th>
                      </tr>
                    </thead>
                    <tbody className="text-purple-800">
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">01</td>
                        <td className="py-1 px-2">None</td>
                      </tr>
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">02</td>
                        <td className="py-1 px-2">Alcohol</td>
                      </tr>
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">03</td>
                        <td className="py-1 px-2">Cocaine/Crack</td>
                      </tr>
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">04</td>
                        <td className="py-1 px-2">Marijuana/Hashish</td>
                      </tr>
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">05</td>
                        <td className="py-1 px-2">Heroin</td>
                      </tr>
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">06</td>
                        <td className="py-1 px-2">Non-Prescription Methadone</td>
                      </tr>
                      <tr>
                        <td className="py-1 px-2 font-mono font-bold">07</td>
                        <td className="py-1 px-2">Other Opiates/Synthetics</td>
                      </tr>
                    </tbody>
                  </table>
                  <table className="text-sm">
                    <thead>
                      <tr className="border-b border-purple-300">
                        <th className="text-left py-1 px-2 font-bold text-purple-900">Code</th>
                        <th className="text-left py-1 px-2 font-bold text-purple-900">Drug Type</th>
                      </tr>
                    </thead>
                    <tbody className="text-purple-800">
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">08</td>
                        <td className="py-1 px-2">PCP</td>
                      </tr>
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">09</td>
                        <td className="py-1 px-2">Hallucinogens</td>
                      </tr>
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">10</td>
                        <td className="py-1 px-2">Methamphetamine/Speed</td>
                      </tr>
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">11</td>
                        <td className="py-1 px-2">Other Amphetamines</td>
                      </tr>
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">12</td>
                        <td className="py-1 px-2">Other Stimulants</td>
                      </tr>
                      <tr className="border-b border-purple-200">
                        <td className="py-1 px-2 font-mono font-bold">13</td>
                        <td className="py-1 px-2">Benzodiazepines</td>
                      </tr>
                      <tr>
                        <td className="py-1 px-2 font-mono font-bold">14</td>
                        <td className="py-1 px-2">Other Sedatives/Hypnotics</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div className="bg-white p-2 rounded border border-purple-200">
                    <span className="font-mono font-bold text-purple-700">15</span> = Inhalants
                  </div>
                  <div className="bg-white p-2 rounded border border-purple-200">
                    <span className="font-mono font-bold text-purple-700">16</span> = Over-the-Counter
                  </div>
                  <div className="bg-white p-2 rounded border border-purple-200">
                    <span className="font-mono font-bold text-purple-700">17</span> = Other
                  </div>
                </div>
              </div>
            </div>

            {/* Method of Use Codes */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-purple-600 text-white rounded flex items-center justify-center text-sm">2</span>
                Method of Use Codes
              </h3>
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-purple-300">
                      <th className="text-left py-2 px-2 font-bold text-purple-900">Code</th>
                      <th className="text-left py-2 px-2 font-bold text-purple-900">Method</th>
                      <th className="text-left py-2 px-2 font-bold text-purple-900">Common Substances</th>
                    </tr>
                  </thead>
                  <tbody className="text-purple-800">
                    <tr className="border-b border-purple-200">
                      <td className="py-2 px-2 font-mono font-bold">1</td>
                      <td className="py-2 px-2">Oral</td>
                      <td className="py-2 px-2 text-purple-600">Alcohol, pills</td>
                    </tr>
                    <tr className="border-b border-purple-200">
                      <td className="py-2 px-2 font-mono font-bold">2</td>
                      <td className="py-2 px-2">Smoking</td>
                      <td className="py-2 px-2 text-purple-600">Marijuana, crack, meth</td>
                    </tr>
                    <tr className="border-b border-purple-200">
                      <td className="py-2 px-2 font-mono font-bold">3</td>
                      <td className="py-2 px-2">Inhalation</td>
                      <td className="py-2 px-2 text-purple-600">Inhalants, heroin</td>
                    </tr>
                    <tr className="border-b border-purple-200">
                      <td className="py-2 px-2 font-mono font-bold">4</td>
                      <td className="py-2 px-2">Injection (IV)</td>
                      <td className="py-2 px-2 text-purple-600">Heroin, meth</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2 font-mono font-bold">5</td>
                      <td className="py-2 px-2">Injection (Intramuscular)</td>
                      <td className="py-2 px-2 text-purple-600">Various</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Frequency Codes */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-purple-600 text-white rounded flex items-center justify-center text-sm">3</span>
                Frequency of Use Codes
              </h3>
              <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-purple-300">
                      <th className="text-left py-2 px-2 font-bold text-purple-900">Code</th>
                      <th className="text-left py-2 px-2 font-bold text-purple-900">Frequency</th>
                    </tr>
                  </thead>
                  <tbody className="text-purple-800">
                    <tr className="border-b border-purple-200">
                      <td className="py-2 px-2 font-mono font-bold">1</td>
                      <td className="py-2 px-2">No use in the past month</td>
                    </tr>
                    <tr className="border-b border-purple-200">
                      <td className="py-2 px-2 font-mono font-bold">2</td>
                      <td className="py-2 px-2">1-3 times in the past month</td>
                    </tr>
                    <tr className="border-b border-purple-200">
                      <td className="py-2 px-2 font-mono font-bold">3</td>
                      <td className="py-2 px-2">1-2 times per week</td>
                    </tr>
                    <tr className="border-b border-purple-200">
                      <td className="py-2 px-2 font-mono font-bold">4</td>
                      <td className="py-2 px-2">3-6 times per week</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2 font-mono font-bold">5</td>
                      <td className="py-2 px-2">Daily</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-red-50 border-2 border-red-200 rounded-xl p-4">
              <h3 className="font-bold text-red-900 flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5" />
                Common Mistakes
              </h3>
              <ul className="text-red-800 text-sm space-y-1">
                <li><strong>Entering &quot;Alcohol&quot; instead of &quot;02&quot;</strong> - Always use numeric codes</li>
                <li><strong>Leaving Secondary/Tertiary blank when there are multiple substances</strong></li>
                <li><strong>Mismatching drug type and method</strong> (e.g., IV alcohol)</li>
              </ul>
            </div>
          </div>
        );

      case 3: // Clinical Codes
        return (
          <div>
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Heart className="w-6 h-6 text-green-600" />
              Clinical Codes
            </h2>

            <p className="text-gray-700 mb-6">
              Clinical information is entered on the Clinical and Diagnosis tabs.
              These codes are critical for proper patient categorization.
            </p>

            {/* SMI/SED Status */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-green-600 text-white rounded flex items-center justify-center text-sm">1</span>
                SMI/SED Status Codes
              </h3>
              <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                <table className="w-full text-sm mb-4">
                  <thead>
                    <tr className="border-b border-green-300">
                      <th className="text-left py-2 px-2 font-bold text-green-900">Code</th>
                      <th className="text-left py-2 px-2 font-bold text-green-900">Status</th>
                      <th className="text-left py-2 px-2 font-bold text-green-900">Age Group</th>
                    </tr>
                  </thead>
                  <tbody className="text-green-800">
                    <tr className="border-b border-green-200">
                      <td className="py-2 px-2 font-mono font-bold">SMI</td>
                      <td className="py-2 px-2">Serious Mental Illness</td>
                      <td className="py-2 px-2">Adults (18+)</td>
                    </tr>
                    <tr className="border-b border-green-200">
                      <td className="py-2 px-2 font-mono font-bold">SED</td>
                      <td className="py-2 px-2">Serious Emotional Disturbance</td>
                      <td className="py-2 px-2">Children (&lt;18)</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2 font-mono font-bold">None</td>
                      <td className="py-2 px-2">Not SMI/SED</td>
                      <td className="py-2 px-2">Any age</td>
                    </tr>
                  </tbody>
                </table>
                <div className="bg-yellow-100 border border-yellow-300 rounded p-3 text-sm">
                  <strong className="text-yellow-900">Age Rule:</strong>
                  <span className="text-yellow-800"> Adults cannot be SED, children cannot be SMI. Validation will flag mismatches.</span>
                </div>
              </div>
            </div>

            {/* Living Arrangement */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-green-600 text-white rounded flex items-center justify-center text-sm">2</span>
                Living Arrangement Codes
              </h3>
              <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                <div className="grid grid-cols-2 gap-4">
                  <table className="text-sm">
                    <thead>
                      <tr className="border-b border-green-300">
                        <th className="text-left py-1 px-2 font-bold text-green-900">Code</th>
                        <th className="text-left py-1 px-2 font-bold text-green-900">Living Arrangement</th>
                      </tr>
                    </thead>
                    <tbody className="text-green-800">
                      <tr className="border-b border-green-200">
                        <td className="py-1 px-2 font-mono font-bold">01</td>
                        <td className="py-1 px-2">Homeless</td>
                      </tr>
                      <tr className="border-b border-green-200">
                        <td className="py-1 px-2 font-mono font-bold">02</td>
                        <td className="py-1 px-2">Dependent Living</td>
                      </tr>
                      <tr>
                        <td className="py-1 px-2 font-mono font-bold">03</td>
                        <td className="py-1 px-2">Independent Living</td>
                      </tr>
                    </tbody>
                  </table>
                  <div className="bg-white p-3 rounded border border-green-200 text-sm">
                    <h4 className="font-bold text-green-900 mb-2">Definitions:</h4>
                    <ul className="text-green-800 space-y-1">
                      <li><strong>Dependent:</strong> Living with family, group home, supervised housing</li>
                      <li><strong>Independent:</strong> Own apartment/house, roommates</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Referral Source */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-green-600 text-white rounded flex items-center justify-center text-sm">3</span>
                Referral Source Codes
              </h3>
              <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-green-300">
                      <th className="text-left py-2 px-2 font-bold text-green-900">Code</th>
                      <th className="text-left py-2 px-2 font-bold text-green-900">Referral Source</th>
                    </tr>
                  </thead>
                  <tbody className="text-green-800">
                    <tr className="border-b border-green-200">
                      <td className="py-2 px-2 font-mono font-bold">1</td>
                      <td className="py-2 px-2">Individual (Self)</td>
                    </tr>
                    <tr className="border-b border-green-200">
                      <td className="py-2 px-2 font-mono font-bold">2</td>
                      <td className="py-2 px-2">Substance Abuse Provider</td>
                    </tr>
                    <tr className="border-b border-green-200">
                      <td className="py-2 px-2 font-mono font-bold">3</td>
                      <td className="py-2 px-2">Other Health Care Provider</td>
                    </tr>
                    <tr className="border-b border-green-200">
                      <td className="py-2 px-2 font-mono font-bold">4</td>
                      <td className="py-2 px-2">School (Educational)</td>
                    </tr>
                    <tr className="border-b border-green-200">
                      <td className="py-2 px-2 font-mono font-bold">5</td>
                      <td className="py-2 px-2">Employer/EAP</td>
                    </tr>
                    <tr className="border-b border-green-200">
                      <td className="py-2 px-2 font-mono font-bold">6</td>
                      <td className="py-2 px-2">Other Community Referral</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-2 font-mono font-bold">7</td>
                      <td className="py-2 px-2">Court/Criminal Justice</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* ICD-10 Quick Reference */}
            <div className="mb-6">
              <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                <span className="w-6 h-6 bg-green-600 text-white rounded flex items-center justify-center text-sm">4</span>
                ICD-10 Diagnosis Codes
              </h3>
              <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                <p className="text-green-800 text-sm mb-3">
                  Diagnosis codes use the ICD-10-CM system. Common mental health prefixes:
                </p>
                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div className="bg-white p-2 rounded border border-green-200">
                    <span className="font-mono font-bold text-green-700">F10-F19</span>
                    <span className="text-green-800 block">Substance-related disorders</span>
                  </div>
                  <div className="bg-white p-2 rounded border border-green-200">
                    <span className="font-mono font-bold text-green-700">F20-F29</span>
                    <span className="text-green-800 block">Schizophrenia spectrum</span>
                  </div>
                  <div className="bg-white p-2 rounded border border-green-200">
                    <span className="font-mono font-bold text-green-700">F30-F39</span>
                    <span className="text-green-800 block">Mood disorders</span>
                  </div>
                  <div className="bg-white p-2 rounded border border-green-200">
                    <span className="font-mono font-bold text-green-700">F40-F48</span>
                    <span className="text-green-800 block">Anxiety disorders</span>
                  </div>
                  <div className="bg-white p-2 rounded border border-green-200">
                    <span className="font-mono font-bold text-green-700">F60-F69</span>
                    <span className="text-green-800 block">Personality disorders</span>
                  </div>
                  <div className="bg-white p-2 rounded border border-green-200">
                    <span className="font-mono font-bold text-green-700">F90-F98</span>
                    <span className="text-green-800 block">Child-onset disorders</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4">
              <h3 className="font-bold text-blue-900 flex items-center gap-2 mb-2">
                <Search className="w-5 h-5" />
                Need to Look Up a Code?
              </h3>
              <p className="text-blue-800">
                Use the <strong>AI Help</strong> feature! Describe what you&apos;re looking for
                (e.g., &quot;What&apos;s the code for alcohol use disorder?&quot;) and the AI will
                provide the correct ICD-10 code with details.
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
              Test your understanding of DBHDS codes. You need <strong>80% or higher</strong> to pass.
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
                              ? 'bg-teal-100 border-2 border-teal-500'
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
                            className="w-4 h-4 text-teal-600"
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
                        ? 'You passed! Module 7 is complete.'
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
                        className="flex items-center gap-2 px-6 py-3 bg-teal-600 text-white font-bold rounded-lg hover:bg-teal-700"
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
                        href="/training/reports"
                        className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700"
                      >
                        Next Module: Reports & History <ArrowRight className="w-5 h-5" />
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

        <div className="bg-teal-50 border-2 border-teal-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 bg-teal-600 rounded-xl flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 bg-teal-200 text-teal-800 rounded text-xs font-bold">Module 7</span>
                <span className="text-sm text-gray-600 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 15 min
                </span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">Code Reference</h1>
              <p className="text-gray-600">Learn DBHDS codes for demographics, substances, and clinical data</p>
            </div>
            {moduleProgress?.completed && <CheckCircle2 className="w-8 h-8 text-green-600 flex-shrink-0" />}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-sm text-gray-600 mb-2">
              <span>Section {currentSection + 1} of {sections.length}</span>
              <span>{sectionProgress.percentage}% Complete</span>
            </div>
            <div className="h-2 bg-teal-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-600 rounded-full transition-all duration-500"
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
                  ? 'bg-teal-600 text-white'
                  : isCompleted
                  ? 'bg-teal-100 text-teal-800 hover:bg-teal-200'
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
                className="flex items-center gap-2 px-6 py-3 bg-teal-600 text-white font-bold rounded-lg hover:bg-teal-700 ml-auto"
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
