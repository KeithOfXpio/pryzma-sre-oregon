-- Migration 011: Users table + audit trail columns (Keith Issue 2)

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'viewer',
    customer_id INTEGER REFERENCES customers(id),
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_customer ON users(customer_id);
CREATE INDEX IF NOT EXISTS idx_users_active ON users(active) WHERE active = TRUE;

-- Add audit columns to batches
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'batches' AND column_name = 'initiated_by_user_id') THEN
        ALTER TABLE batches ADD COLUMN initiated_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'batches' AND column_name = 'trigger_type') THEN
        ALTER TABLE batches ADD COLUMN trigger_type TEXT DEFAULT 'manual';
    END IF;
END $$;

-- Add audit columns to preflight_batches
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'preflight_batches' AND column_name = 'initiated_by_user_id') THEN
        ALTER TABLE preflight_batches ADD COLUMN initiated_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;

-- Add audit column to hl7_ack_responses
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'hl7_ack_responses' AND column_name = 'processed_by_user_id') THEN
        ALTER TABLE hl7_ack_responses ADD COLUMN processed_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;

-- Add audit column to pipeline_logs
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pipeline_logs' AND column_name = 'user_id') THEN
        ALTER TABLE pipeline_logs ADD COLUMN user_id INTEGER REFERENCES users(id);
    END IF;
END $$;

-- Add FK alternatives for rejection_queue free-text "who" fields
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'rejection_queue' AND column_name = 'assigned_to_user_id') THEN
        ALTER TABLE rejection_queue ADD COLUMN assigned_to_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'rejection_queue' AND column_name = 'fixed_by_user_id') THEN
        ALTER TABLE rejection_queue ADD COLUMN fixed_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'rejection_queue' AND column_name = 'dismissed_by_user_id') THEN
        ALTER TABLE rejection_queue ADD COLUMN dismissed_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;

-- Same for preflight_error_status
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'preflight_error_status' AND column_name = 'fixed_by_user_id') THEN
        ALTER TABLE preflight_error_status ADD COLUMN fixed_by_user_id INTEGER REFERENCES users(id);
    END IF;
END $$;
