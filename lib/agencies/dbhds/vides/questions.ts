/**
 * lib/vides/questions.ts
 *
 * Synthetic WaMS assessment question generation.
 *
 * WaMS assessments require a complete set of q_* answers for each section.
 * Until Mirth populates the opt_* columns on the assessment tables with real
 * NextGen data, the pipeline generates synthetic but spec-compliant answers
 * from this module.
 *
 * All generated values fall within WaMS-allowed ranges:
 *   Section 0 (intake): dates in yyyymmdd, small integers for categorical items
 *   Sections 1–8 (scored): integers 1–5
 *   Infant milestones (Sections 1–5): integers 1–2 (present/absent)
 *
 * This module is intentionally free of DB access and side effects.
 */

import type { VidesAssessmentType } from '@/lib/agencies/dbhds/vides-types';

/**
 * Generate a complete set of synthetic q_* answers for the given assessment type.
 * Values are valid per the WaMS specification but are not real clinical data.
 */
export function generateQuestions(type: VidesAssessmentType): Record<string, unknown> {
  const questions: Record<string, unknown> = {};

  const today      = new Date();
  const yyyymmdd   = today.toISOString().slice(0, 10).replace(/-/g, '');
  const priorMonth = new Date(today);
  priorMonth.setDate(today.getDate() - 30);
  const priorYyyymmdd = priorMonth.toISOString().slice(0, 10).replace(/-/g, '');

  /* Section 0 — Intake (shared across all types) */
  questions.q_0a = 1;               /* reason for assessment */
  questions.q_0b = 'assessor';      /* assessor last name */
  questions.q_0c = 'test';          /* assessor first name */
  questions.q_0d = priorYyyymmdd;   /* assessment start date */
  questions.q_0e = yyyymmdd;        /* assessment completion date */
  questions.q_0g = type === 'adult' ? 1 : type === 'child' ? 2 : 3;
  questions.q_0h = 1;
  questions.q_0i = 1;

  if (type === 'adult') {
    /* Section 1 — Health Status */
    questions.q_1a = 3; questions.q_1b = 2; questions.q_1c = 4; questions.q_1d = 2;
    questions.q_1e = 3; questions.q_1f = 1; questions.q_1g = 2; questions.q_1h = 3;
    questions.q_1i = 2; questions.q_1nc = null;
    /* Section 2 — Communication */
    questions.q_2a = 2; questions.q_2b = 3; questions.q_2c = 2; questions.q_2d = 4;
    questions.q_2e = 3; questions.q_2f = 2; questions.q_2g1 = 3; questions.q_2nc = null;
    /* Section 3 — Task Learning Skills */
    questions.q_3a = 3; questions.q_3b = 2; questions.q_3c = 4; questions.q_3d = 2;
    questions.q_3e = 3; questions.q_3f = 1; questions.q_3g = 2; questions.q_3h = 3;
    questions.q_3i = 2; questions.q_3nc = null;
    /* Section 4 — Personal/Self-Care */
    questions.q_4a1 = 3; questions.q_4b = 2; questions.q_4c = 3; questions.q_4d = 2; questions.q_4nc = null;
    /* Section 5 — Motor Skills */
    questions.q_5a = 2; questions.q_5b = 3; questions.q_5c = 2; questions.q_5d = 3; questions.q_5nc = null;
    /* Section 6 — Behavior */
    questions.q_6a = 1; questions.q_6b = 2; questions.q_6c = 3; questions.q_6d = 2;
    questions.q_6e = 1; questions.q_6nc = null;
    /* Section 7 — Community Living Skills */
    questions.q_7a = 3; questions.q_7b = 2; questions.q_7c = 4; questions.q_7d = 2;
    questions.q_7e = 3; questions.q_7f = 1; questions.q_7g = 2; questions.q_7nc = null;
    /* Section 8 — Self Direction Skills */
    questions.q_8a = 2; questions.q_8b = 3; questions.q_8c = 2; questions.q_8d = 4;
    questions.q_8e = 3; questions.q_8f = 2; questions.q_8g = 3; questions.q_8h = 2;
    questions.q_8i = 1; questions.q_8nc = null;
  } else if (type === 'child') {
    /* Section 1 */
    questions.q_1a = 2; questions.q_1b = 3; questions.q_1c = 2; questions.q_1d = 3;
    questions.q_1e = 2; questions.q_1f = 1; questions.q_1g = 3; questions.q_1h = 2;
    questions.q_1i = 3; questions.q_1nc = null;
    /* Section 2 */
    questions.q_2a = 3; questions.q_2b = 2; questions.q_2c = 3; questions.q_2d = 2;
    questions.q_2e = 3; questions.q_2f = 2; questions.q_2g = 3; questions.q_2g1 = 2; questions.q_2nc = null;
    /* Section 3 */
    questions.q_3a = 2; questions.q_3b = 3; questions.q_3c1 = 2; questions.q_3c = 3; questions.q_3d = 2;
    questions.q_3e = 3; questions.q_3f = 2; questions.q_3g = 3; questions.q_3h = 2;
    questions.q_3i = 3; questions.q_3nc = null;
    /* Section 4 */
    questions.q_4a = 3; questions.q_4a1 = 2; questions.q_4b = 3; questions.q_4c = 2;
    questions.q_4d = 3; questions.q_4nc = null;
    /* Section 5 */
    questions.q_5a = 3; questions.q_5b = 2; questions.q_5c = 3; questions.q_5d = 2; questions.q_5nc = null;
    /* Section 6 */
    questions.q_6a = 2; questions.q_6b = 1; questions.q_6c = 2; questions.q_6d = 3;
    questions.q_6e = 2; questions.q_6nc = null;
    /* Section 7 */
    questions.q_7a = 2; questions.q_7b = 3; questions.q_7c1 = 2; questions.q_7c = 3; questions.q_7d = 2;
    questions.q_7e = 3; questions.q_7f = 2; questions.q_7g = 3; questions.q_7nc = null;
    /* Section 8 */
    questions.q_8a = 3; questions.q_8c = 2; questions.q_8d = 3; questions.q_8f = 2;
    questions.q_8g = 3; questions.q_8i = 2; questions.q_8nc = null;
  } else {
    /* Infant — developmental milestones (1=present, 2=absent) */
    /* Section 1 */
    questions.q_1b = 2; questions.q_1c = 1; questions.q_1e = 2; questions.q_1f = 1;
    questions.q_1g = 2; questions.q_1nc = null;
    /* Section 2 */
    questions.q_2a = 1; questions.q_2b = 2; questions.q_2c = 1; questions.q_2d = 2;
    questions.q_2e = 1; questions.q_2f = 2; questions.q_2g = 1; questions.q_2h = 2;
    questions.q_2i = 1; questions.q_2j = 2; questions.q_2k = 1; questions.q_2l = 2;
    questions.q_2m = 1; questions.q_2n = 2; questions.q_2nc = null;
    /* Section 3 */
    questions.q_3a = 1; questions.q_3b = 2; questions.q_3c = 1; questions.q_3d = 2;
    questions.q_3e = 1; questions.q_3f = 2; questions.q_3g = 1; questions.q_3h = 2;
    questions.q_3i = 1; questions.q_3j = 2; questions.q_3k = 1; questions.q_3l = 2;
    questions.q_3m = 1; questions.q_3n = 2; questions.q_3o = 1; questions.q_3nc = null;
    /* Section 4 */
    questions.q_4a = 1; questions.q_4b = 2; questions.q_4c = 1; questions.q_4d = 2;
    questions.q_4e = 1; questions.q_4f = 2; questions.q_4g = 1; questions.q_4h = 2;
    questions.q_4i = 1; questions.q_4j = 2; questions.q_4k = 1; questions.q_4l = 2;
    questions.q_4m = 1; questions.q_4n = 2; questions.q_4o = 1; questions.q_4nc = null;
    /* Section 5 */
    questions.q_5a = 1; questions.q_5b = 2; questions.q_5c = 1; questions.q_5d = 2;
    questions.q_5e = 1; questions.q_5f = 2; questions.q_5g = 1; questions.q_5h = 2;
    questions.q_5i = 1; questions.q_5j = 2; questions.q_5k = 1; questions.q_5l = 2;
    questions.q_5m = 1; questions.q_5n = 2; questions.q_5o = 1; questions.q_5nc = null;
  }

  return questions;
}
