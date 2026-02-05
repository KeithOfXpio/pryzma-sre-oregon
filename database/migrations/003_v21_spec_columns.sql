-- Migration 003: Add V2.1 spec change columns
-- Adds columns for tracking technical impact, implementation notes, and change categorization

-- Add technical_impact column (for describing technical/code impact)
ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS technical_impact TEXT;

-- Add implementation_notes column (for implementation guidance)
ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS implementation_notes TEXT;

-- Add change_category column (nextgen_required, engine_fixable, documentation_only)
ALTER TABLE spec_changes ADD COLUMN IF NOT EXISTS change_category TEXT;

-- Create index for filtering by change_category
CREATE INDEX IF NOT EXISTS idx_spec_changes_category ON spec_changes(change_category);
