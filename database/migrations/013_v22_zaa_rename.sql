-- Migration 013: V2.2 — Rename ZAA.54 from 'pamphlet' to 'interim_services'
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'zaa_segments' AND column_name = 'pamphlet') THEN
        ALTER TABLE zaa_segments RENAME COLUMN pamphlet TO interim_services;
    END IF;
END $$;
