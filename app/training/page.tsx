'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Award,
  Play,
  ArrowRight,
  GraduationCap,
  Users,
  FileText,
  AlertTriangle,
  Zap,
  Database,
  BarChart3,
  Settings,
  HelpCircle,
  Star,
  Lock,
} from 'lucide-react';

// Training module definitions
const trainingModules = [
  {
    id: 'getting-started',
    number: 1,
    title: 'Getting Started',
    description: 'Learn what DBHDS reporting is and how Pryzma SRE automates the process',
    duration: '10 min',
    icon: BookOpen,
    topics: ['What is DBHDS?', 'Daily workflow overview', 'Dashboard navigation'],
    audience: 'Everyone',
    color: 'blue',
  },
  {
    id: 'admissions',
    number: 2,
    title: 'Entering Patient Admissions',
    description: 'Step-by-step guide to the 8-tab admission form',
    duration: '20 min',
    icon: FileText,
    topics: ['Patient demographics', 'Visit information', 'Substance use data', 'Clinical assessments'],
    audience: 'Clinicians',
    color: 'green',
  },
  {
    id: 'validation',
    number: 3,
    title: 'Understanding Validation',
    description: 'Learn about DBHDS validation rules and error types',
    duration: '15 min',
    icon: AlertTriangle,
    topics: ['FATAL vs WARNING errors', 'Common validation errors', 'Reading error messages'],
    audience: 'Everyone',
    color: 'yellow',
  },
  {
    id: 'preflight-clinician',
    number: 4,
    title: 'Pre-flight Workflow (Clinicians)',
    description: 'How to fix errors before the 3pm submission deadline',
    duration: '15 min',
    icon: Clock,
    topics: ['The 11am pre-flight', 'Using the fix file', 'Dashboard corrections', 'Meeting the deadline'],
    audience: 'Clinicians',
    color: 'purple',
  },
  {
    id: 'preflight-supervisor',
    number: 5,
    title: 'Pre-flight Workflow (Supervisors)',
    description: 'Monitor team progress and manage notifications',
    duration: '10 min',
    icon: Users,
    topics: ['Progress monitoring', 'Team tracking', 'Notification channels'],
    audience: 'Supervisors',
    color: 'indigo',
  },
  {
    id: 'rejections',
    number: 6,
    title: 'Rejection Queue',
    description: 'Handle rejected records and resubmit corrections',
    duration: '15 min',
    icon: Zap,
    topics: ['Finding rejections', 'Applying fixes', 'Bulk operations', 'Resubmission'],
    audience: 'Clinicians',
    color: 'red',
  },
  {
    id: 'codes',
    number: 7,
    title: 'DBHDS Code Reference',
    description: 'Master the code tables used for state reporting',
    duration: '10 min',
    icon: Database,
    topics: ['Gender codes', 'Race codes', 'Drug type codes', 'Valid value lookups'],
    audience: 'Everyone',
    color: 'teal',
  },
  {
    id: 'reports',
    number: 8,
    title: 'Reports & History',
    description: 'View batch history and audit trails',
    duration: '10 min',
    icon: BarChart3,
    topics: ['Batch history', 'Patient records', 'Submission audit trail'],
    audience: 'Supervisors',
    color: 'orange',
  },
];

// Role-based learning paths
const learningPaths = [
  {
    role: 'Clinician',
    description: 'For staff who enter patient data and fix validation errors',
    modules: [1, 2, 3, 4, 6, 7],
    icon: FileText,
    color: 'green',
  },
  {
    role: 'Supervisor',
    description: 'For team leads who monitor submissions and team progress',
    modules: [1, 3, 5, 6, 8],
    icon: Users,
    color: 'purple',
  },
  {
    role: 'Administrator',
    description: 'Complete training covering all system features',
    modules: [1, 2, 3, 4, 5, 6, 7, 8],
    icon: Settings,
    color: 'blue',
  },
];

interface ModuleProgress {
  moduleId: string;
  completed: boolean;
  quizScore?: number;
  completedAt?: string;
}

export default function TrainingPage() {
  const [progress, setProgress] = useState<ModuleProgress[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [showCertificate, setShowCertificate] = useState(false);

  useEffect(() => {
    // Load progress from localStorage
    const saved = localStorage.getItem('pryzma_training_progress');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Handle both old format (array) and new format (object with modules property)
        if (Array.isArray(parsed)) {
          setProgress(parsed);
        } else if (parsed && Array.isArray(parsed.modules)) {
          setProgress(parsed.modules);
        }
      } catch (e) {
        console.error('Failed to parse training progress:', e);
      }
    }
  }, []);

  const getModuleProgress = (moduleId: string): ModuleProgress | undefined => {
    return progress.find(p => p.moduleId === moduleId);
  };

  const completedCount = progress.filter(p => p.completed).length;
  const totalModules = trainingModules.length;
  const progressPercent = Math.round((completedCount / totalModules) * 100);

  const isPathComplete = (path: typeof learningPaths[0]) => {
    return path.modules.every(num => {
      const module = trainingModules.find(m => m.number === num);
      return module && getModuleProgress(module.id)?.completed;
    });
  };

  const getColorClasses = (color: string) => {
    const colors: Record<string, { bg: string; border: string; text: string; light: string }> = {
      blue: { bg: 'bg-blue-600', border: 'border-blue-300', text: 'text-blue-800', light: 'bg-blue-100' },
      green: { bg: 'bg-green-600', border: 'border-green-300', text: 'text-green-800', light: 'bg-green-100' },
      yellow: { bg: 'bg-yellow-600', border: 'border-yellow-300', text: 'text-yellow-800', light: 'bg-yellow-100' },
      purple: { bg: 'bg-purple-600', border: 'border-purple-300', text: 'text-purple-800', light: 'bg-purple-100' },
      indigo: { bg: 'bg-indigo-600', border: 'border-indigo-300', text: 'text-indigo-800', light: 'bg-indigo-100' },
      red: { bg: 'bg-red-600', border: 'border-red-300', text: 'text-red-800', light: 'bg-red-100' },
      teal: { bg: 'bg-teal-600', border: 'border-teal-300', text: 'text-teal-800', light: 'bg-teal-100' },
      orange: { bg: 'bg-orange-600', border: 'border-orange-300', text: 'text-orange-800', light: 'bg-orange-100' },
    };
    return colors[color] || colors.blue;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-2xl shadow-xl p-8 mb-8 text-white">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center">
                <GraduationCap className="w-8 h-8" />
              </div>
              <div>
                <h1 className="text-3xl font-bold">Pryzma SRE Training</h1>
                <p className="text-blue-100">Master DBHDS State Reporting</p>
              </div>
            </div>
            <p className="text-lg text-blue-100 max-w-2xl">
              Learn how to use the Pryzma State Reporting Engine step-by-step.
              Complete interactive lessons, practice with sample data, and earn your certification.
            </p>
          </div>
          {completedCount > 0 && (
            <div className="text-right">
              <div className="text-5xl font-bold">{progressPercent}%</div>
              <div className="text-blue-200">{completedCount} of {totalModules} complete</div>
            </div>
          )}
        </div>

        {/* Progress Bar */}
        <div className="mt-6">
          <div className="flex items-center justify-between text-sm text-blue-200 mb-2">
            <span>Your Progress</span>
            <span>{completedCount} modules completed</span>
          </div>
          <div className="h-3 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Quick Start / Continue */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {completedCount === 0 ? (
          <div className="md:col-span-2 bg-green-50 border-2 border-green-200 rounded-xl p-6">
            <h2 className="text-xl font-bold text-green-900 mb-2 flex items-center gap-2">
              <Play className="w-6 h-6" />
              Start Your Training
            </h2>
            <p className="text-green-800 mb-4">
              New to Pryzma SRE? Begin with Module 1 to learn the basics of DBHDS reporting
              and how the system automates your daily workflow.
            </p>
            <Link
              href="/training/getting-started"
              className="inline-flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700"
            >
              Begin Module 1 <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        ) : completedCount < totalModules ? (
          <div className="md:col-span-2 bg-blue-50 border-2 border-blue-200 rounded-xl p-6">
            <h2 className="text-xl font-bold text-blue-900 mb-2 flex items-center gap-2">
              <Play className="w-6 h-6" />
              Continue Learning
            </h2>
            <p className="text-blue-800 mb-4">
              You&apos;re making great progress! Continue with your next module to keep building your skills.
            </p>
            {(() => {
              const nextModule = trainingModules.find(m => !getModuleProgress(m.id)?.completed);
              if (nextModule) {
                return (
                  <Link
                    href={`/training/${nextModule.id}`}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700"
                  >
                    Continue: {nextModule.title} <ArrowRight className="w-5 h-5" />
                  </Link>
                );
              }
              return null;
            })()}
          </div>
        ) : (
          <div className="md:col-span-2 bg-purple-50 border-2 border-purple-200 rounded-xl p-6">
            <h2 className="text-xl font-bold text-purple-900 mb-2 flex items-center gap-2">
              <Award className="w-6 h-6" />
              Training Complete!
            </h2>
            <p className="text-purple-800 mb-4">
              Congratulations! You&apos;ve completed all training modules.
              You&apos;re now a certified Pryzma SRE user.
            </p>
            <button
              onClick={() => setShowCertificate(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700"
            >
              View Certificate <Award className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Quick Stats */}
        <div className="bg-white border-2 border-gray-200 rounded-xl p-6">
          <h3 className="font-bold text-gray-900 mb-4">Training Overview</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-gray-600">Total Modules</span>
              <span className="font-bold text-gray-900">{totalModules}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-600">Estimated Time</span>
              <span className="font-bold text-gray-900">~2 hours</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-600">Interactive Quizzes</span>
              <span className="font-bold text-gray-900">8</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-600">Practice Exercises</span>
              <span className="font-bold text-gray-900">5</span>
            </div>
          </div>
        </div>
      </div>

      {/* Learning Paths */}
      <div className="mb-8">
        <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          <Users className="w-6 h-6 text-purple-600" />
          Learning Paths
        </h2>
        <p className="text-gray-600 mb-4">Choose a path based on your role for a focused learning experience.</p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {learningPaths.map((path) => {
            const colors = getColorClasses(path.color);
            const pathComplete = isPathComplete(path);
            const PathIcon = path.icon;

            return (
              <button
                key={path.role}
                onClick={() => setSelectedPath(selectedPath === path.role ? null : path.role)}
                className={`text-left p-4 rounded-xl border-2 transition-all ${
                  selectedPath === path.role
                    ? `${colors.light} ${colors.border}`
                    : 'bg-white border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 ${colors.light} rounded-lg flex items-center justify-center`}>
                    <PathIcon className={`w-5 h-5 ${colors.text}`} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-gray-900">{path.role}</h3>
                      {pathComplete && <CheckCircle2 className="w-5 h-5 text-green-600" />}
                    </div>
                    <p className="text-sm text-gray-600">{path.description}</p>
                    <p className="text-xs text-gray-700 mt-1">{path.modules.length} modules</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* All Modules */}
      <div>
        <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          <BookOpen className="w-6 h-6 text-blue-600" />
          {selectedPath ? `${selectedPath} Path Modules` : 'All Training Modules'}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {trainingModules
            .filter(module => {
              if (!selectedPath) return true;
              const path = learningPaths.find(p => p.role === selectedPath);
              return path?.modules.includes(module.number);
            })
            .map((module) => {
              const colors = getColorClasses(module.color);
              const moduleProgress = getModuleProgress(module.id);
              const isCompleted = moduleProgress?.completed;
              const ModuleIcon = module.icon;

              return (
                <Link
                  key={module.id}
                  href={`/training/${module.id}`}
                  className={`block p-5 rounded-xl border-2 transition-all hover:shadow-lg ${
                    isCompleted
                      ? 'bg-green-50 border-green-200'
                      : 'bg-white border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div className={`w-12 h-12 ${colors.light} rounded-xl flex items-center justify-center flex-shrink-0`}>
                      <ModuleIcon className={`w-6 h-6 ${colors.text}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`px-2 py-0.5 ${colors.light} ${colors.text} rounded text-xs font-bold`}>
                          Module {module.number}
                        </span>
                        <span className="text-xs text-gray-700 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {module.duration}
                        </span>
                        {isCompleted && (
                          <CheckCircle2 className="w-5 h-5 text-green-600" />
                        )}
                      </div>
                      <h3 className="font-bold text-gray-900 mb-1">{module.title}</h3>
                      <p className="text-sm text-gray-600 mb-2">{module.description}</p>
                      <div className="flex flex-wrap gap-1">
                        {module.topics.map((topic, i) => (
                          <span key={i} className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded text-xs">
                            {topic}
                          </span>
                        ))}
                      </div>
                      {moduleProgress?.quizScore !== undefined && (
                        <div className="mt-2 flex items-center gap-1 text-sm">
                          <Star className="w-4 h-4 text-yellow-500" />
                          <span className="text-gray-600">Quiz Score: {moduleProgress.quizScore}%</span>
                        </div>
                      )}
                    </div>
                    <ArrowRight className={`w-5 h-5 flex-shrink-0 ${isCompleted ? 'text-green-600' : 'text-gray-600'}`} />
                  </div>
                </Link>
              );
            })}
        </div>
      </div>

      {/* Help Section */}
      <div className="mt-8 bg-gray-50 border-2 border-gray-200 rounded-xl p-6">
        <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-gray-600" />
          Need Help?
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <h4 className="font-bold text-gray-800 mb-1">Training Support</h4>
            <p className="text-gray-600">
              Contact your supervisor or IT department for assistance with training content.
            </p>
          </div>
          <div>
            <h4 className="font-bold text-gray-800 mb-1">Technical Issues</h4>
            <p className="text-gray-600">
              Visit the <Link href="/help" className="text-blue-600 hover:underline">Help & Documentation</Link> page for technical reference.
            </p>
          </div>
          <div>
            <h4 className="font-bold text-gray-800 mb-1">Reset Progress</h4>
            <p className="text-gray-600">
              <button
                onClick={() => {
                  if (confirm('Are you sure you want to reset all training progress?')) {
                    localStorage.removeItem('pryzma_training_progress');
                    setProgress([]);
                  }
                }}
                className="text-red-600 hover:underline"
              >
                Click here
              </button> to reset your training progress and start over.
            </p>
          </div>
        </div>
      </div>

      {/* Certificate Modal */}
      {showCertificate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-8">
            <div className="text-center">
              <div className="w-20 h-20 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Award className="w-10 h-10 text-purple-600" />
              </div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">Certificate of Completion</h2>
              <p className="text-gray-600 mb-6">This certifies that you have successfully completed</p>

              <div className="bg-gradient-to-r from-blue-50 to-purple-50 border-2 border-purple-200 rounded-xl p-6 mb-6">
                <h3 className="text-xl font-bold text-purple-900">Pryzma SRE Training Program</h3>
                <p className="text-purple-700">Virginia DBHDS State Reporting</p>
                <p className="text-sm text-gray-600 mt-2">
                  Completed on {new Date().toLocaleDateString()}
                </p>
              </div>

              <div className="grid grid-cols-4 gap-2 mb-6">
                {trainingModules.map((module) => {
                  const ModuleIcon = module.icon;
                  return (
                    <div key={module.id} className="text-center">
                      <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center mx-auto mb-1">
                        <ModuleIcon className="w-5 h-5 text-green-600" />
                      </div>
                      <div className="text-xs text-gray-600">Module {module.number}</div>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={() => setShowCertificate(false)}
                className="px-6 py-3 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
