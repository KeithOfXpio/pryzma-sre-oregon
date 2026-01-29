'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Circle,
  Clock,
  ChevronRight,
  Award,
  BarChart3,
} from 'lucide-react';
import {
  loadProgress,
  getOverallProgress,
  getCompletedModuleCount,
  getTotalTimeSpent,
  TRAINING_MODULES,
  type TrainingProgress,
} from '@/lib/training-progress';

interface ProgressTrackerProps {
  currentModule?: string;
  showDetails?: boolean;
  compact?: boolean;
}

export default function ProgressTracker({
  currentModule,
  showDetails = true,
  compact = false,
}: ProgressTrackerProps) {
  const [progress, setProgress] = useState<TrainingProgress | null>(null);
  const [overallPercent, setOverallPercent] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [timeSpent, setTimeSpent] = useState(0);

  useEffect(() => {
    const p = loadProgress();
    setProgress(p);
    setOverallPercent(getOverallProgress());
    setCompletedCount(getCompletedModuleCount());
    setTimeSpent(getTotalTimeSpent());
  }, []);

  if (!progress && !compact) {
    return (
      <div className="bg-gray-50 border-2 border-gray-200 rounded-xl p-4">
        <p className="text-gray-600 text-center">
          Start your training to track progress
        </p>
        <div className="text-center mt-2">
          <Link
            href="/training"
            className="text-blue-600 font-bold hover:underline"
          >
            Go to Training
          </Link>
        </div>
      </div>
    );
  }

  // Compact version for navigation or headers
  if (compact) {
    return (
      <Link
        href="/training"
        className="flex items-center gap-2 px-3 py-2 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
      >
        <div className="relative w-8 h-8">
          <svg className="w-8 h-8 transform -rotate-90">
            <circle
              cx="16"
              cy="16"
              r="14"
              stroke="currentColor"
              strokeWidth="3"
              fill="none"
              className="text-gray-200"
            />
            <circle
              cx="16"
              cy="16"
              r="14"
              stroke="currentColor"
              strokeWidth="3"
              fill="none"
              strokeDasharray={`${overallPercent * 0.88} 100`}
              className="text-blue-600"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-blue-600">
            {overallPercent}%
          </span>
        </div>
        <div className="text-xs">
          <div className="font-bold text-blue-800">Training</div>
          <div className="text-blue-600">{completedCount}/{TRAINING_MODULES.length}</div>
        </div>
      </Link>
    );
  }

  return (
    <div className="bg-white border-2 border-gray-200 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-4 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BarChart3 className="w-6 h-6" />
            <div>
              <h3 className="font-bold">Training Progress</h3>
              <p className="text-blue-200 text-sm">
                {completedCount} of {TRAINING_MODULES.length} modules complete
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold">{overallPercent}%</div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-3 h-2 bg-white/20 rounded-full overflow-hidden">
          <div
            className="h-full bg-white rounded-full transition-all duration-500"
            style={{ width: `${overallPercent}%` }}
          />
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-3 divide-x divide-gray-200 border-b border-gray-200">
        <div className="p-3 text-center">
          <div className="text-xl font-bold text-gray-900">{completedCount}</div>
          <div className="text-xs text-gray-600">Completed</div>
        </div>
        <div className="p-3 text-center">
          <div className="text-xl font-bold text-gray-900">
            {TRAINING_MODULES.length - completedCount}
          </div>
          <div className="text-xs text-gray-600">Remaining</div>
        </div>
        <div className="p-3 text-center">
          <div className="text-xl font-bold text-gray-900">{timeSpent}m</div>
          <div className="text-xs text-gray-600">Time Spent</div>
        </div>
      </div>

      {/* Module List */}
      {showDetails && (
        <div className="divide-y divide-gray-100">
          {TRAINING_MODULES.map((module, index) => {
            const moduleProgress = progress?.modules.find(
              (m) => m.moduleId === module.id
            );
            const isCompleted = moduleProgress?.completed;
            const isCurrent = currentModule === module.id;
            const quizScore = moduleProgress?.quizScore;

            return (
              <Link
                key={module.id}
                href={`/training/${module.id}`}
                className={`flex items-center gap-3 p-3 hover:bg-gray-50 transition-colors ${
                  isCurrent ? 'bg-blue-50' : ''
                }`}
              >
                {/* Status Icon */}
                <div className="flex-shrink-0">
                  {isCompleted ? (
                    <CheckCircle2 className="w-6 h-6 text-green-600" />
                  ) : isCurrent ? (
                    <div className="w-6 h-6 border-2 border-blue-600 rounded-full flex items-center justify-center">
                      <div className="w-2 h-2 bg-blue-600 rounded-full" />
                    </div>
                  ) : (
                    <Circle className="w-6 h-6 text-gray-300" />
                  )}
                </div>

                {/* Module Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500">
                      Module {index + 1}
                    </span>
                    {isCurrent && (
                      <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-bold">
                        CURRENT
                      </span>
                    )}
                  </div>
                  <div
                    className={`font-medium truncate ${
                      isCompleted
                        ? 'text-green-700'
                        : isCurrent
                        ? 'text-blue-700'
                        : 'text-gray-700'
                    }`}
                  >
                    {module.title}
                  </div>
                </div>

                {/* Quiz Score or Arrow */}
                <div className="flex-shrink-0 flex items-center gap-2">
                  {quizScore !== undefined && (
                    <span
                      className={`text-sm font-bold ${
                        quizScore >= 80 ? 'text-green-600' : 'text-yellow-600'
                      }`}
                    >
                      {quizScore}%
                    </span>
                  )}
                  <ChevronRight className="w-5 h-5 text-gray-400" />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Certificate Banner */}
      {overallPercent === 100 && (
        <div className="bg-gradient-to-r from-yellow-50 to-orange-50 border-t-2 border-yellow-200 p-4">
          <div className="flex items-center gap-3">
            <Award className="w-8 h-8 text-yellow-600" />
            <div>
              <div className="font-bold text-yellow-800">
                Certificate Earned!
              </div>
              <p className="text-sm text-yellow-700">
                You&apos;ve completed all training modules
              </p>
            </div>
            <Link
              href="/training"
              className="ml-auto px-4 py-2 bg-yellow-600 text-white font-bold rounded-lg hover:bg-yellow-700"
            >
              View
            </Link>
          </div>
        </div>
      )}

      {/* Continue Button */}
      {overallPercent < 100 && (
        <div className="p-4 bg-gray-50 border-t border-gray-200">
          {(() => {
            const nextModule = TRAINING_MODULES.find(
              (m) => !progress?.modules.find((p) => p.moduleId === m.id)?.completed
            );
            if (nextModule) {
              return (
                <Link
                  href={`/training/${nextModule.id}`}
                  className="flex items-center justify-center gap-2 w-full px-4 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700"
                >
                  {completedCount === 0 ? 'Start Training' : 'Continue'}{' '}
                  <ChevronRight className="w-5 h-5" />
                </Link>
              );
            }
            return null;
          })()}
        </div>
      )}
    </div>
  );
}

// Mini version for inline use
export function ProgressBadge() {
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    setPercent(getOverallProgress());
  }, []);

  if (percent === 0) return null;

  return (
    <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-bold">
      <Clock className="w-3 h-3" />
      {percent}% Complete
    </span>
  );
}
