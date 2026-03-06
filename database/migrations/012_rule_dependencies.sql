-- Migration 012: Rule dependency + grouping columns (Keith Issue 3)
-- Adds cascade validation support: rule dependencies, error grouping, execution ordering

-- depends_on_rule: skip this rule if the named rule already failed
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'validation_rules' AND column_name = 'depends_on_rule') THEN
        ALTER TABLE validation_rules ADD COLUMN depends_on_rule TEXT;
    END IF;
END $$;

-- error_group: rules in the same group produce ONE summary error, not N individual errors
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'validation_rules' AND column_name = 'error_group') THEN
        ALTER TABLE validation_rules ADD COLUMN error_group TEXT;
    END IF;
END $$;

-- execution_order: explicit ordering within an agency's rule set
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'validation_rules' AND column_name = 'execution_order') THEN
        ALTER TABLE validation_rules ADD COLUMN execution_order INTEGER DEFAULT 100;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_validation_rules_exec_order ON validation_rules(agency_id, execution_order);

-- root_cause_message: if this rule fails, use this as the summary for the error_group
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'validation_rules' AND column_name = 'root_cause_message') THEN
        ALTER TABLE validation_rules ADD COLUMN root_cause_message TEXT;
    END IF;
END $$;
