// Pryzma SRE - Training Progress Tracking
// LocalStorage-based progress tracking with completion checkpoints and quiz scores

export interface ModuleProgress {
  moduleId: string;
  completed: boolean;
  quizScore?: number;
  completedAt?: string;
  sectionsCompleted: string[];
  timeSpent: number; // minutes
  lastAccessedAt: string;
}

export interface TrainingProgress {
  userId: string;
  modules: ModuleProgress[];
  startedAt: string;
  certificateEarnedAt?: string;
}

const STORAGE_KEY = 'pryzma_training_progress';

// Training module definitions
export const TRAINING_MODULES = [
  { id: 'getting-started', title: 'Getting Started', sections: ['intro', 'workflow', 'dashboard', 'quiz'] },
  { id: 'admissions', title: 'Entering Patient Admissions', sections: ['patient', 'visit', 'substance', 'clinical', 'assessments', 'diagnosis', 'insurance', 'quiz'] },
  { id: 'validation', title: 'Understanding Validation', sections: ['rules', 'errors', 'reading', 'quiz'] },
  { id: 'preflight-clinician', title: 'Pre-flight Workflow (Clinicians)', sections: ['overview', 'fixfile', 'dashboard', 'deadline', 'quiz'] },
  { id: 'preflight-supervisor', title: 'Pre-flight Workflow (Supervisors)', sections: ['monitoring', 'tracking', 'notifications', 'quiz'] },
  { id: 'rejections', title: 'Rejection Queue', sections: ['finding', 'fixing', 'bulk', 'resubmit', 'quiz'] },
  { id: 'codes', title: 'DBHDS Code Reference', sections: ['overview', 'gender', 'race', 'drugs', 'quiz'] },
  { id: 'reports', title: 'Reports & History', sections: ['batches', 'patients', 'audit', 'quiz'] },
] as const;

/**
 * Get the current user ID (for demo, uses a random ID stored in localStorage)
 */
export function getUserId(): string {
  let userId = localStorage.getItem('pryzma_user_id');
  if (!userId) {
    userId = `user_${Math.random().toString(36).substring(2, 11)}`;
    localStorage.setItem('pryzma_user_id', userId);
  }
  return userId;
}

/**
 * Load training progress from localStorage
 */
export function loadProgress(): TrainingProgress | null {
  if (typeof window === 'undefined') return null;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (error) {
    console.error('Failed to load training progress:', error);
  }
  return null;
}

/**
 * Save training progress to localStorage
 */
export function saveProgress(progress: TrainingProgress): void {
  if (typeof window === 'undefined') return;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (error) {
    console.error('Failed to save training progress:', error);
  }
}

/**
 * Initialize progress for a new user
 */
export function initializeProgress(): TrainingProgress {
  const progress: TrainingProgress = {
    userId: getUserId(),
    modules: TRAINING_MODULES.map(m => ({
      moduleId: m.id,
      completed: false,
      sectionsCompleted: [],
      timeSpent: 0,
      lastAccessedAt: new Date().toISOString(),
    })),
    startedAt: new Date().toISOString(),
  };
  saveProgress(progress);
  return progress;
}

/**
 * Get or initialize progress
 */
export function getOrInitProgress(): TrainingProgress {
  const existing = loadProgress();
  if (existing) return existing;
  return initializeProgress();
}

/**
 * Get progress for a specific module
 */
export function getModuleProgress(moduleId: string): ModuleProgress | null {
  const progress = loadProgress();
  if (!progress) return null;
  return progress.modules.find(m => m.moduleId === moduleId) || null;
}

/**
 * Mark a section as completed
 */
export function completeSection(moduleId: string, sectionId: string): ModuleProgress {
  const progress = getOrInitProgress();
  const moduleProgress = progress.modules.find(m => m.moduleId === moduleId);

  if (moduleProgress && !moduleProgress.sectionsCompleted.includes(sectionId)) {
    moduleProgress.sectionsCompleted.push(sectionId);
    moduleProgress.lastAccessedAt = new Date().toISOString();

    // Check if all sections are completed
    const moduleDefinition = TRAINING_MODULES.find(m => m.id === moduleId);
    if (moduleDefinition) {
      const allSectionsCompleted = moduleDefinition.sections.every(
        s => moduleProgress.sectionsCompleted.includes(s)
      );
      if (allSectionsCompleted && !moduleProgress.completed) {
        moduleProgress.completed = true;
        moduleProgress.completedAt = new Date().toISOString();
      }
    }

    saveProgress(progress);
  }

  return moduleProgress || {
    moduleId,
    completed: false,
    sectionsCompleted: [sectionId],
    timeSpent: 0,
    lastAccessedAt: new Date().toISOString(),
  };
}

/**
 * Mark a module as completed
 */
export function completeModule(moduleId: string, quizScore?: number): ModuleProgress {
  const progress = getOrInitProgress();
  const moduleProgress = progress.modules.find(m => m.moduleId === moduleId);

  if (moduleProgress) {
    moduleProgress.completed = true;
    moduleProgress.completedAt = new Date().toISOString();
    moduleProgress.lastAccessedAt = new Date().toISOString();
    if (quizScore !== undefined) {
      moduleProgress.quizScore = quizScore;
    }

    // Check if all modules completed for certificate
    const allComplete = progress.modules.every(m => m.completed);
    if (allComplete && !progress.certificateEarnedAt) {
      progress.certificateEarnedAt = new Date().toISOString();
    }

    saveProgress(progress);
  }

  return moduleProgress || {
    moduleId,
    completed: true,
    quizScore,
    completedAt: new Date().toISOString(),
    sectionsCompleted: [],
    timeSpent: 0,
    lastAccessedAt: new Date().toISOString(),
  };
}

/**
 * Record quiz score for a module
 */
export function recordQuizScore(moduleId: string, score: number, passed: boolean): ModuleProgress {
  const progress = getOrInitProgress();
  const moduleProgress = progress.modules.find(m => m.moduleId === moduleId);

  if (moduleProgress) {
    moduleProgress.quizScore = score;
    moduleProgress.lastAccessedAt = new Date().toISOString();

    // Mark quiz section as completed if passed
    if (passed && !moduleProgress.sectionsCompleted.includes('quiz')) {
      moduleProgress.sectionsCompleted.push('quiz');

      // Check if module is now complete
      const moduleDefinition = TRAINING_MODULES.find(m => m.id === moduleId);
      if (moduleDefinition) {
        const allSectionsCompleted = moduleDefinition.sections.every(
          s => moduleProgress.sectionsCompleted.includes(s)
        );
        if (allSectionsCompleted) {
          moduleProgress.completed = true;
          moduleProgress.completedAt = new Date().toISOString();
        }
      }
    }

    saveProgress(progress);
  }

  return moduleProgress || {
    moduleId,
    completed: false,
    quizScore: score,
    sectionsCompleted: passed ? ['quiz'] : [],
    timeSpent: 0,
    lastAccessedAt: new Date().toISOString(),
  };
}

/**
 * Update time spent on a module
 */
export function updateTimeSpent(moduleId: string, additionalMinutes: number): void {
  const progress = getOrInitProgress();
  const moduleProgress = progress.modules.find(m => m.moduleId === moduleId);

  if (moduleProgress) {
    moduleProgress.timeSpent += additionalMinutes;
    moduleProgress.lastAccessedAt = new Date().toISOString();
    saveProgress(progress);
  }
}

/**
 * Get overall completion percentage
 */
export function getOverallProgress(): number {
  const progress = loadProgress();
  if (!progress) return 0;

  const completedCount = progress.modules.filter(m => m.completed).length;
  return Math.round((completedCount / progress.modules.length) * 100);
}

/**
 * Get completed module count
 */
export function getCompletedModuleCount(): number {
  const progress = loadProgress();
  if (!progress) return 0;
  return progress.modules.filter(m => m.completed).length;
}

/**
 * Get total time spent across all modules
 */
export function getTotalTimeSpent(): number {
  const progress = loadProgress();
  if (!progress) return 0;
  return progress.modules.reduce((sum, m) => sum + m.timeSpent, 0);
}

/**
 * Check if certificate is earned
 */
export function isCertificateEarned(): boolean {
  const progress = loadProgress();
  return progress?.certificateEarnedAt !== undefined;
}

/**
 * Get next recommended module
 */
export function getNextModule(): string | null {
  const progress = loadProgress();
  if (!progress) return 'getting-started';

  const incomplete = progress.modules.find(m => !m.completed);
  return incomplete?.moduleId || null;
}

/**
 * Reset all progress
 */
export function resetProgress(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Export progress for backup
 */
export function exportProgress(): string {
  const progress = loadProgress();
  return JSON.stringify(progress, null, 2);
}

/**
 * Import progress from backup
 */
export function importProgress(data: string): boolean {
  try {
    const progress = JSON.parse(data) as TrainingProgress;
    if (progress.userId && progress.modules && progress.startedAt) {
      saveProgress(progress);
      return true;
    }
  } catch (error) {
    console.error('Failed to import progress:', error);
  }
  return false;
}

/**
 * Calculate section progress for a module
 */
export function getSectionProgress(moduleId: string): { completed: number; total: number; percentage: number } {
  const moduleDefinition = TRAINING_MODULES.find(m => m.id === moduleId);
  if (!moduleDefinition) return { completed: 0, total: 0, percentage: 0 };

  const moduleProgress = getModuleProgress(moduleId);
  const completed = moduleProgress?.sectionsCompleted.length || 0;
  const total = moduleDefinition.sections.length;
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;

  return { completed, total, percentage };
}

/**
 * Get learning path progress
 */
export function getLearningPathProgress(moduleNumbers: number[]): { completed: number; total: number; percentage: number } {
  const progress = loadProgress();
  if (!progress) return { completed: 0, total: moduleNumbers.length, percentage: 0 };

  const moduleIds = moduleNumbers.map(num => {
    const index = num - 1;
    return TRAINING_MODULES[index]?.id;
  }).filter(Boolean);

  const completed = moduleIds.filter(id =>
    progress.modules.find(m => m.moduleId === id)?.completed
  ).length;

  const total = moduleNumbers.length;
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;

  return { completed, total, percentage };
}
