/* ============================================================================
   Migration 027: Add color column to customer_submission_types
   Date:   2026-04-30
   Author: Keith Clark

   Context:
     ADR-001 (ADT/VIDES path separation) introduces per-submission-type visual
     branding: each mode (ADT HL7, VIDES, ISP) carries a hex color applied as
     the PageHeader background across all pages in that mode.

     The color is stored here rather than hardcoded in the UI so that it can be
     adjusted per deployment without a code change. SubmissionTypeContext reads
     this column via the /api/submission-types endpoint.

   Color assignments (initial seed):
     ADT_HL7 : #1e40af  (Tailwind blue-800   — matches existing accent palette)
     VIDES   : #065f46  (Tailwind emerald-900 — teal/green for clinical data)
     ISP     : #7c2d12  (Tailwind orange-900  — warm amber for support plans)
   ============================================================================ */

ALTER TABLE customer_submission_types
    ADD COLUMN color VARCHAR(7);

UPDATE customer_submission_types SET color = '#1e40af' WHERE submission_type = 'adt';
UPDATE customer_submission_types SET color = '#065f46' WHERE submission_type = 'vides';
UPDATE customer_submission_types SET color = '#7c2d12' WHERE submission_type = 'isp';
