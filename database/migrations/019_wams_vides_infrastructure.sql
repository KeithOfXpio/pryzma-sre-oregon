-- Migration 019: WaMS VIDES Infrastructure
--
-- Adds database support for VIDES (Virginia Individual Developmental Disability
-- Eligibility Survey) submission to DBHDS via WaMS SFTP integration.
--
-- This migration:
--   1. Creates customer_submission_types table (ADT, VIDES, ISP per customer)
--   2. Adds wams_csb_code column to customers table
--   3. Adds wams_person_id column to patients table
--   4. Creates vides_adult_assessments table (~55 questions, age >= 18)
--   5. Creates vides_child_assessments table (~55 questions, age 3-17)
--   6. Creates vides_infant_assessments table (developmental milestones, age < 3)
--
-- ═══════════════════════════════════════════════════════════════════════════
-- WaMS Integration Reference
-- ═══════════════════════════════════════════════════════════════════════════
--
-- WaMS (Waiver Management System) is DBHDS's system for managing DD waiver
-- services. VIDES is a standardized assessment for DD eligibility.
--
-- Transport: SFTP file drop to DBHDS server
-- Format: JSON (one file per patient per assessment)
-- Frequency: Twice daily (noon and midnight)
-- Response: JSON response files in outbound SFTP folder
--
-- File naming: EHR_{CSBCode}_VIDES01_{FileID}_{RecordID}_{yyyymmdd}_{hhmmss}.json
-- Response:   WaMS_{CSBCode}_VIDES02_{FileID}_{RecordID}_{yyyymmdd}_{hhmmss}.json
--
-- Individual matching (WaMS-side): Medicaid+DOB+CSBCode → SSN+DOB+CSBCode → PersonID+DOB+CSBCode
--
-- Spec: WaMS EHR Integration Data Specifications for VIDES v1.1 (2023-05-22)
--
-- ═══════════════════════════════════════════════════════════════════════════


-- ───────────────────────────────────────────────────────────────────────────
-- Step 1: Customer Submission Types
-- ───────────────────────────────────────────────────────────────────────────
-- Declares which submission types are active per customer.
-- Drives the Submission Type toggle in the NavBar.

CREATE TABLE IF NOT EXISTS customer_submission_types (
  id              SERIAL PRIMARY KEY,
  customer_id     INT NOT NULL REFERENCES customers(id),
  submission_type VARCHAR(20) NOT NULL,  -- 'adt', 'vides', 'isp'
  display_name    VARCHAR(50) NOT NULL,  -- 'ADT HL7', 'VIDES Assessment', 'ISP'
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  builder_key     VARCHAR(50),           -- SubmissionBuilder key: 'hl7_v28', 'vides_json', 'isp_json'
  transport_type  VARCHAR(20),           -- 'direct_api', 'sftp', 'mirth'
  config_json     JSONB,                 -- Per-type config (validation rule set, etc.)
  sort_order      INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_customer_submission_type UNIQUE (customer_id, submission_type)
);

CREATE INDEX IF NOT EXISTS idx_cst_customer_id ON customer_submission_types(customer_id);
CREATE INDEX IF NOT EXISTS idx_cst_active ON customer_submission_types(active) WHERE active = TRUE;

COMMENT ON TABLE customer_submission_types IS 'Declares which submission types (ADT, VIDES, ISP) are active per customer. Drives the NavBar submission type toggle.';
COMMENT ON COLUMN customer_submission_types.submission_type IS 'Type code: adt, vides, isp';
COMMENT ON COLUMN customer_submission_types.builder_key IS 'Maps to SubmissionBuilder factory: hl7_v28, vides_json, isp_json';
COMMENT ON COLUMN customer_submission_types.transport_type IS 'Transport method: direct_api, sftp, mirth';


-- ───────────────────────────────────────────────────────────────────────────
-- Step 2: Add WaMS CSB Code to customers
-- ───────────────────────────────────────────────────────────────────────────
-- WaMS uses a 3-digit CSB code (e.g., "023" for Fairfax) which is different
-- from the agency_reporting_code used for ADT HL7 (e.g., "101A").

ALTER TABLE customers ADD COLUMN IF NOT EXISTS wams_csb_code VARCHAR(3);

COMMENT ON COLUMN customers.wams_csb_code IS 'WaMS 3-digit CSB code (e.g., 023 for Fairfax). Different from agency_reporting_code used for ADT.';


-- ───────────────────────────────────────────────────────────────────────────
-- Step 3: Add WaMS Person ID to patients
-- ───────────────────────────────────────────────────────────────────────────
-- WaMS returns a unique person identifier on successful VIDES import.
-- Initially null; populated when we parse a success response.
-- May need to be pushed back to NextGen for reference.

ALTER TABLE patients ADD COLUMN IF NOT EXISTS wams_person_id VARCHAR(15);

COMMENT ON COLUMN patients.wams_person_id IS 'WaMS-generated unique person identifier. Populated from successful VIDES response. Used for subsequent matching.';


-- ───────────────────────────────────────────────────────────────────────────
-- Step 4: VIDES Adult Assessments (age >= 18)
-- ───────────────────────────────────────────────────────────────────────────
-- 8 sections: Health Status, Communication, Task Learning Skills,
-- Personal/Self-Care, Motor Skills, Behavior, Community Living Skills,
-- Self Direction Skills.
-- All questions are "not null" for adults (no age-conditional logic).

CREATE TABLE IF NOT EXISTS vides_adult_assessments (
  id              SERIAL PRIMARY KEY,
  patient_id      INT NOT NULL REFERENCES patients(id),
  customer_id     INT NOT NULL REFERENCES customers(id),

  -- VIDES metadata
  version         VARCHAR(5) NOT NULL DEFAULT '1.1',
  action_type     VARCHAR(1) NOT NULL,             -- 'N' = New, 'U' = Update (mapped from ActionType)
  record_id       VARCHAR(50) NOT NULL,            -- Unique ID from EHR, stable through life of form
  csb_code        VARCHAR(3) NOT NULL,             -- 3-digit CSB code
  medicaid        VARCHAR(12),                     -- Medicaid number (12 digits)
  ssn             VARCHAR(9),                      -- Social Security Number (9 digits)
  wams_person_id  VARCHAR(15),                     -- WaMS person identifier

  -- Section 0: Intake Information
  q_0a            INT NOT NULL,                    -- Type: 1=Adult
  q_0b            VARCHAR(50),                     -- First Name
  q_0c            VARCHAR(50),                     -- Last Name
  q_0d            VARCHAR(50),                     -- Middle Name
  q_0e            VARCHAR(8) NOT NULL,             -- Date of Birth (yyyymmdd)
  q_0g            VARCHAR(8) NOT NULL,             -- Survey Date (yyyymmdd)
  q_0h            VARCHAR(100),                    -- Evaluator
  q_0i            VARCHAR(1) NOT NULL,             -- Face-to-face: 1=Yes, 0=No

  -- Section 1: Health Status (1=Rarely, 2=Sometimes, 3=Often, 4=Regularly)
  q_1a            INT NOT NULL,                    -- Medication administration
  q_1b            INT NOT NULL,                    -- Skilled nursing
  q_1c            INT NOT NULL,                    -- Seizure monitoring
  q_1d            INT NOT NULL,                    -- Learning prescribed regimen
  q_1e            INT NOT NULL,                    -- Chronic condition management
  q_1f            INT NOT NULL,                    -- OT/PT for ADL
  q_1g            INT NOT NULL,                    -- Choking/aspiration supports
  q_1h            INT NOT NULL,                    -- Adaptive equipment
  q_1i            INT NOT NULL,                    -- Nutritional concerns
  q_1nc           VARCHAR(3000),                   -- Notes/Comments

  -- Section 2: Communication (1=regularly, 2=often, 3=sometimes, 4=rarely)
  q_2a            INT NOT NULL,                    -- Share information
  q_2b            INT NOT NULL,                    -- Communicate wants/needs
  q_2c            INT NOT NULL,                    -- Simple words/phrases
  q_2d            INT NOT NULL,                    -- Ask for things by name
  q_2e            INT NOT NULL,                    -- Understand instructions
  q_2f            INT NOT NULL,                    -- Initiate conversation
  q_2g1           INT NOT NULL,                    -- Identify self, residence, others
  q_2nc           VARCHAR(3000),                   -- Notes/Comments

  -- Section 3: Task Learning Skills (1=regularly, 2=often, 3=sometimes, 4=rarely)
  q_3a            INT NOT NULL,                    -- Purposeful activities 5+ min
  q_3b            INT NOT NULL,                    -- Multi-step tasks
  q_3c            INT NOT NULL,                    -- Tell time / time intervals
  q_3d            INT NOT NULL,                    -- Count 10+ objects
  q_3e            INT NOT NULL,                    -- Single digit math
  q_3f            INT NOT NULL,                    -- Write/print 10 words
  q_3g            INT NOT NULL,                    -- Shapes, sizes, colors
  q_3h            INT NOT NULL,                    -- Recognize community items
  q_3i            INT NOT NULL,                    -- Numerical concepts
  q_3nc           VARCHAR(3000),                   -- Notes/Comments

  -- Section 4: Personal/Self-Care (1=No Assistance .. 5=Total Assistance)
  q_4a1           INT NOT NULL,                    -- Personal hygiene (adult version)
  q_4b            INT NOT NULL,                    -- Dining functions
  q_4c            INT NOT NULL,                    -- Bathing/showering
  q_4d            INT NOT NULL,                    -- Grooming tasks
  q_4nc           VARCHAR(3000),                   -- Notes/Comments

  -- Section 5: Motor Skills (1=No Assistance .. 5=Total Assistance)
  q_5a            INT NOT NULL,                    -- Move safely
  q_5b            INT NOT NULL,                    -- Get in/out of bed
  q_5c            INT NOT NULL,                    -- Turn/position in bed
  q_5d            INT NOT NULL,                    -- Fine motor/eye-hand
  q_5nc           VARCHAR(3000),                   -- Notes/Comments

  -- Section 6: Behavior (1=Rarely, 2=Sometimes, 3=Often, 4=Regularly)
  q_6a            INT NOT NULL,                    -- Self-harm
  q_6b            INT NOT NULL,                    -- Aggressive behavior
  q_6c            INT NOT NULL,                    -- Property destruction
  q_6d            INT NOT NULL,                    -- Socially inappropriate
  q_6e            INT NOT NULL,                    -- Inappropriate sexual behavior
  q_6nc           VARCHAR(3000),                   -- Notes/Comments

  -- Section 7: Community Living Skills (1=No Assistance .. 5=Total Assistance)
  q_7a            INT NOT NULL,                    -- Prepare simple foods
  q_7b            INT NOT NULL,                    -- Housecleaning/laundry
  q_7c            INT NOT NULL,                    -- Calculate coins/bills
  q_7d            INT NOT NULL,                    -- Use telephone
  q_7e            INT NOT NULL,                    -- Respond to danger
  q_7f            INT NOT NULL,                    -- Remain safely in community
  q_7g            INT NOT NULL,                    -- Make minor purchases
  q_7nc           VARCHAR(3000),                   -- Notes/Comments

  -- Section 8: Self Direction Skills (1=Yes, 2=No)
  q_8a            INT NOT NULL,                    -- Daily personal decisions
  q_8b            INT NOT NULL,                    -- Major life decisions
  q_8c            INT NOT NULL,                    -- Social skills
  q_8d            INT NOT NULL,                    -- Cope with fears/anxieties
  q_8e            INT NOT NULL,                    -- Manage finances
  q_8f            INT NOT NULL,                    -- Community activities
  q_8g            INT NOT NULL,                    -- Employee/student traits
  q_8h            INT NOT NULL,                    -- Vocational preference
  q_8i            INT NOT NULL,                    -- Protect self from exploitation
  q_8nc           VARCHAR(3000),                   -- Notes/Comments

  -- Submission tracking
  status          VARCHAR(20) NOT NULL DEFAULT 'pending',  -- pending, submitted, accepted, rejected
  batch_id        INT,                             -- FK to batches when submitted
  submitted_at    TIMESTAMPTZ,
  response_code   VARCHAR(10),                     -- WaMS return code (1001, 2001, etc.)
  response_message VARCHAR(200),                   -- WaMS return message
  response_at     TIMESTAMPTZ,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vides_adult_patient ON vides_adult_assessments(patient_id);
CREATE INDEX IF NOT EXISTS idx_vides_adult_customer ON vides_adult_assessments(customer_id);
CREATE INDEX IF NOT EXISTS idx_vides_adult_status ON vides_adult_assessments(status);
CREATE INDEX IF NOT EXISTS idx_vides_adult_record_id ON vides_adult_assessments(record_id);

COMMENT ON TABLE vides_adult_assessments IS 'VIDES Adult assessments (age >= 18). 8 sections, ~55 questions. FK to patients (same patients reported via ADT).';


-- ───────────────────────────────────────────────────────────────────────────
-- Step 5: VIDES Child Assessments (age 3-17)
-- ───────────────────────────────────────────────────────────────────────────
-- Same 8 sections as Adult, but many questions have age-conditional nullability.
-- Child-specific questions: 2g (age 3-4), 3c1 (age 6-9), 4a (age 3-5),
-- 7c1 (age 6-7). Age conditions enforced by validation engine, not DB.

CREATE TABLE IF NOT EXISTS vides_child_assessments (
  id              SERIAL PRIMARY KEY,
  patient_id      INT NOT NULL REFERENCES patients(id),
  customer_id     INT NOT NULL REFERENCES customers(id),

  -- VIDES metadata
  version         VARCHAR(5) NOT NULL DEFAULT '1.1',
  action_type     VARCHAR(1) NOT NULL,
  record_id       VARCHAR(50) NOT NULL,
  csb_code        VARCHAR(3) NOT NULL,
  medicaid        VARCHAR(12),
  ssn             VARCHAR(9),
  wams_person_id  VARCHAR(15),

  -- Section 0: Intake Information
  q_0a            INT NOT NULL,                    -- Type: 2=Child
  q_0b            VARCHAR(50),                     -- First Name
  q_0c            VARCHAR(50),                     -- Last Name
  q_0d            VARCHAR(50),                     -- Middle Name
  q_0e            VARCHAR(8) NOT NULL,             -- Date of Birth
  q_0g            VARCHAR(8) NOT NULL,             -- Survey Date
  q_0h            VARCHAR(100),                    -- Evaluator
  q_0i            VARCHAR(1) NOT NULL,             -- Face-to-face

  -- Section 1: Health Status (age-conditional: 1a>=8, 1d>=6, 1h>=6, 1i>=8)
  q_1a            INT,                             -- Medication (not null if age >= 8)
  q_1b            INT NOT NULL,                    -- Skilled nursing
  q_1c            INT NOT NULL,                    -- Seizure monitoring
  q_1d            INT,                             -- Learning regimen (not null if age >= 6)
  q_1e            INT NOT NULL,                    -- Chronic condition
  q_1f            INT NOT NULL,                    -- OT/PT
  q_1g            INT NOT NULL,                    -- Choking/aspiration
  q_1h            INT,                             -- Adaptive equipment (not null if age >= 6)
  q_1i            INT,                             -- Nutritional (not null if age >= 8)
  q_1nc           VARCHAR(3000),

  -- Section 2: Communication
  q_2a            INT NOT NULL,
  q_2b            INT NOT NULL,
  q_2c            INT NOT NULL,
  q_2d            INT NOT NULL,
  q_2e            INT NOT NULL,
  q_2f            INT NOT NULL,
  q_2g            INT,                             -- Identify self/others (not null if age 3-4)
  q_2g1           INT,                             -- Identify self/residence/others (not null if age >= 5)
  q_2nc           VARCHAR(3000),

  -- Section 3: Task Learning Skills (age-conditional)
  q_3a            INT NOT NULL,
  q_3b            INT,                             -- Multi-step (not null if age >= 10)
  q_3c1           INT,                             -- Tell time to hour (not null if age 6-9)
  q_3c            INT,                             -- Time intervals (not null if age >= 10)
  q_3d            INT NOT NULL,
  q_3e            INT,                             -- Math (not null if age >= 6)
  q_3f            INT,                             -- Write words (not null if age >= 6)
  q_3g            INT NOT NULL,
  q_3h            INT NOT NULL,
  q_3i            INT,                             -- Numerical concepts (not null if age >= 6)
  q_3nc           VARCHAR(3000),

  -- Section 4: Personal/Self-Care (age-conditional)
  q_4a            INT,                             -- Hygiene child (not null if age 3-5)
  q_4a1           INT,                             -- Hygiene extended (not null if age >= 6)
  q_4b            INT NOT NULL,
  q_4c            INT,                             -- Bathing (not null if age >= 6)
  q_4d            INT,                             -- Grooming (not null if age >= 6)
  q_4nc           VARCHAR(3000),

  -- Section 5: Motor Skills
  q_5a            INT NOT NULL,
  q_5b            INT NOT NULL,
  q_5c            INT NOT NULL,
  q_5d            INT,                             -- Fine motor (not null if age >= 6)
  q_5nc           VARCHAR(3000),

  -- Section 6: Behavior (age-conditional: 6c>=6, 6d>=6, 6e>=6)
  q_6a            INT NOT NULL,
  q_6b            INT NOT NULL,
  q_6c            INT,                             -- Property destruction (not null if age >= 6)
  q_6d            INT,                             -- Socially inappropriate (not null if age >= 6)
  q_6e            INT,                             -- Sexual behavior (not null if age >= 6)
  q_6nc           VARCHAR(3000),

  -- Section 7: Community Living Skills (age-conditional)
  q_7a            INT,                             -- Prepare foods (not null if age >= 6)
  q_7b            INT,                             -- Housecleaning (not null if age >= 8)
  q_7c1           INT,                             -- Identify coins (not null if age 6-7)
  q_7c            INT,                             -- Calculate coins/bills (not null if age >= 8)
  q_7d            INT,                             -- Telephone (not null if age >= 6)
  q_7e            INT,                             -- Respond to danger (not null if age >= 6)
  q_7f            INT,                             -- Remain safely (not null if age >= 8)
  q_7g            INT,                             -- Minor purchases (not null if age >= 8)
  q_7nc           VARCHAR(3000),

  -- Section 8: Self Direction Skills (age-conditional)
  q_8a            INT,                             -- Daily decisions (not null if age >= 12)
  q_8c            INT,                             -- Social skills (not null if age >= 10)
  q_8d            INT,                             -- Cope with fears (not null if age >= 12)
  q_8f            INT,                             -- Community activities (not null if age >= 10)
  q_8g            INT,                             -- Employee traits (not null if age >= 12)
  q_8i            INT,                             -- Protect self (not null if age >= 10)
  q_8nc           VARCHAR(3000),

  -- Submission tracking
  status          VARCHAR(20) NOT NULL DEFAULT 'pending',
  batch_id        INT,
  submitted_at    TIMESTAMPTZ,
  response_code   VARCHAR(10),
  response_message VARCHAR(200),
  response_at     TIMESTAMPTZ,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vides_child_patient ON vides_child_assessments(patient_id);
CREATE INDEX IF NOT EXISTS idx_vides_child_customer ON vides_child_assessments(customer_id);
CREATE INDEX IF NOT EXISTS idx_vides_child_status ON vides_child_assessments(status);
CREATE INDEX IF NOT EXISTS idx_vides_child_record_id ON vides_child_assessments(record_id);

COMMENT ON TABLE vides_child_assessments IS 'VIDES Child assessments (age 3-17). Age-conditional questions enforced by validation engine. Child-specific: 2g, 3c1, 4a, 7c1.';


-- ───────────────────────────────────────────────────────────────────────────
-- Step 6: VIDES Infant Assessments (age < 3)
-- ───────────────────────────────────────────────────────────────────────────
-- Fundamentally different questions — developmental milestones organized by
-- age brackets: 0-12mo, 12-18mo, 18-24mo, 24mo+.
-- Section names differ: Motor Skills replaces Personal/Self-Care,
-- Social/Emotional replaces Behavior.

CREATE TABLE IF NOT EXISTS vides_infant_assessments (
  id              SERIAL PRIMARY KEY,
  patient_id      INT NOT NULL REFERENCES patients(id),
  customer_id     INT NOT NULL REFERENCES customers(id),

  -- VIDES metadata
  version         VARCHAR(5) NOT NULL DEFAULT '1.1',
  action_type     VARCHAR(1) NOT NULL,
  record_id       VARCHAR(50) NOT NULL,
  csb_code        VARCHAR(3) NOT NULL,
  medicaid        VARCHAR(12),
  ssn             VARCHAR(9),
  wams_person_id  VARCHAR(15),

  -- Section 0: Intake Information
  q_0a            INT NOT NULL,                    -- Type: 3=Infant
  q_0b            VARCHAR(50),                     -- First Name
  q_0c            VARCHAR(50),                     -- Last Name
  q_0d            VARCHAR(50),                     -- Middle Name
  q_0e            VARCHAR(8) NOT NULL,             -- Date of Birth
  q_0g            VARCHAR(8) NOT NULL,             -- Survey Date
  q_0h            VARCHAR(100),                    -- Evaluator
  q_0i            VARCHAR(1) NOT NULL,             -- Face-to-face

  -- Section 1: Health Status (fewer questions for infants)
  q_1b            INT NOT NULL,                    -- Skilled nursing
  q_1c            INT NOT NULL,                    -- Seizure monitoring
  q_1e            INT NOT NULL,                    -- Chronic condition
  q_1f            INT NOT NULL,                    -- OT/PT
  q_1g            INT NOT NULL,                    -- Choking/aspiration
  q_1nc           VARCHAR(3000),

  -- Section 2: Communication (age-bracket milestones)
  q_2a            INT,                             -- Responds to sounds (0-12mo)
  q_2b            INT,                             -- Responds to name (0-12mo)
  q_2c            INT,                             -- Babbling vowels (0-12mo)
  q_2d            INT,                             -- Sounds for joy/displeasure (0-12mo)
  q_2e            INT,                             -- Simple spoken requests (12-18mo)
  q_2f            INT,                             -- Simple gestures (12-18mo)
  q_2g            INT,                             -- Says mama/dada (12-18mo)
  q_2h            INT,                             -- Says several words (18-24mo)
  q_2i            INT,                             -- Says/shakes no (18-24mo)
  q_2j            INT,                             -- Points for wants (18-24mo)
  q_2k            INT,                             -- Points to named things (24mo+)
  q_2l            INT,                             -- Knows names/body parts (24mo+)
  q_2m            INT,                             -- 2-4 word sentences (24mo+)
  q_2n            INT,                             -- Follows instructions (24mo+)
  q_2nc           VARCHAR(3000),

  -- Section 3: Task Learning Skills (age-bracket milestones)
  q_3a            INT,                             -- Looks at things nearby (0-12mo)
  q_3b            INT,                             -- Brings to mouth (0-12mo)
  q_3c            INT,                             -- Reaches for things (0-12mo)
  q_3d            INT,                             -- Finds hidden things (12-18mo)
  q_3e            INT,                             -- Looks at named picture (12-18mo)
  q_3f            INT,                             -- Drinks from cup (12-18mo)
  q_3g            INT,                             -- Follows simple directions (12-18mo)
  q_3h            INT,                             -- Knows ordinary things (18-24mo)
  q_3i            INT,                             -- Points for attention (18-24mo)
  q_3j            INT,                             -- Scribbles (18-24mo)
  q_3k            INT,                             -- Follow 1-step commands (18-24mo)
  q_3l            INT,                             -- Follow 2-step instructions (24mo+)
  q_3m            INT,                             -- Names items in book (24mo+)
  q_3n            INT,                             -- Builds towers 4+ blocks (24mo+)
  q_3o            INT,                             -- Finds hidden under covers (24mo+)
  q_3nc           VARCHAR(3000),

  -- Section 4: Motor Skills (age-bracket milestones)
  q_4a            INT,                             -- Rolls over (0-12mo)
  q_4b            INT,                             -- Sits without support (0-12mo)
  q_4c            INT,                             -- Supports weight standing (0-12mo)
  q_4d            INT,                             -- Rocks/crawls (0-12mo)
  q_4e            INT,                             -- Sits without help (12-18mo)
  q_4f            INT,                             -- Pulls up to stand (12-18mo)
  q_4g            INT,                             -- Walks holding furniture (12-18mo)
  q_4h            INT,                             -- Walks alone (18-24mo)
  q_4i            INT,                             -- Pulls toys walking (18-24mo)
  q_4j            INT,                             -- Helps undress (18-24mo)
  q_4k            INT,                             -- Eats with spoon (18-24mo)
  q_4l            INT,                             -- Stands on tiptoe (24mo+)
  q_4m            INT,                             -- Kicks a ball (24mo+)
  q_4n            INT,                             -- Walks stairs holding on (24mo+)
  q_4o            INT,                             -- Copies lines/circles (24mo+)
  q_4nc           VARCHAR(3000),

  -- Section 5: Social/Emotional (replaces Behavior for infants)
  q_5a            INT,                             -- Recognizes familiar faces (0-12mo)
  q_5b            INT,                             -- Plays with parents (0-12mo)
  q_5c            INT,                             -- Responds to emotions (0-12mo)
  q_5d            INT,                             -- Looks at self in mirror (0-12mo)
  q_5e            INT,                             -- Shy with strangers (12-18mo)
  q_5f            INT,                             -- Cries when caregiver leaves (12-18mo)
  q_5g            INT,                             -- Shows fear (12-18mo)
  q_5h            INT,                             -- Has favorites (12-18mo)
  q_5i            INT,                             -- Hands things as play (18-24mo)
  q_5j            INT,                             -- Affection to familiar people (18-24mo)
  q_5k            INT,                             -- Simple pretend play (18-24mo)
  q_5l            INT,                             -- Copies adults/children (24mo+)
  q_5m            INT,                             -- Excited with children (24mo+)
  q_5n            INT,                             -- Defiant behavior (24mo+)
  q_5o            INT,                             -- Plays beside/with children (24mo+)
  q_5nc           VARCHAR(3000),

  -- Submission tracking
  status          VARCHAR(20) NOT NULL DEFAULT 'pending',
  batch_id        INT,
  submitted_at    TIMESTAMPTZ,
  response_code   VARCHAR(10),
  response_message VARCHAR(200),
  response_at     TIMESTAMPTZ,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vides_infant_patient ON vides_infant_assessments(patient_id);
CREATE INDEX IF NOT EXISTS idx_vides_infant_customer ON vides_infant_assessments(customer_id);
CREATE INDEX IF NOT EXISTS idx_vides_infant_status ON vides_infant_assessments(status);
CREATE INDEX IF NOT EXISTS idx_vides_infant_record_id ON vides_infant_assessments(record_id);

COMMENT ON TABLE vides_infant_assessments IS 'VIDES Infant assessments (age < 3). Developmental milestones by age bracket. Different section names/questions than Adult/Child.';


-- ───────────────────────────────────────────────────────────────────────────
-- Step 7: Seed Fairfax with ADT + VIDES submission types
-- ───────────────────────────────────────────────────────────────────────────

INSERT INTO customer_submission_types (customer_id, submission_type, display_name, active, builder_key, transport_type, sort_order)
SELECT c.id, 'adt', 'ADT HL7', TRUE, 'hl7_v28', 'direct_api', 1
FROM customers c WHERE c.code = 'fairfax_csb'
ON CONFLICT ON CONSTRAINT uq_customer_submission_type DO NOTHING;

INSERT INTO customer_submission_types (customer_id, submission_type, display_name, active, builder_key, transport_type, sort_order)
SELECT c.id, 'vides', 'VIDES Assessment', TRUE, 'vides_json', 'sftp', 2
FROM customers c WHERE c.code = 'fairfax_csb'
ON CONFLICT ON CONSTRAINT uq_customer_submission_type DO NOTHING;

-- Set Fairfax WaMS CSB code
UPDATE customers SET wams_csb_code = '023' WHERE code = 'fairfax_csb' AND wams_csb_code IS NULL;
