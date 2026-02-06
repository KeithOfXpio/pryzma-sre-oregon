-- Migration 004: Add V2.1 ZBB Preadmission Screening columns to zaa_segments
-- These fields are NEW in DBHDS Interface Design V2.1

-- ZBB-1: Screening Status (P=Pending, C=Complete)
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_screening_status TEXT;

-- ZBB-2: Screening Date
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_screening_date DATE;

-- ZBB-3: Screening Location
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_screening_location TEXT;

-- ZBB-4: Screener Name (XCN format)
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_screener_name TEXT;

-- ZBB-5: Screener Credentials
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_screener_credentials TEXT;

-- ZBB-6: Presenting Problem / Chief Complaint
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_presenting_problem TEXT;

-- ZBB-7: Mental Health History
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_mental_health_history TEXT;

-- ZBB-8: Substance Use History
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_substance_use_history TEXT;

-- ZBB-9: Medical Conditions
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_medical_conditions TEXT;

-- ZBB-10: Current Medications
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_current_medications TEXT;

-- ZBB-11: Risk Assessment
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_risk_assessment TEXT;

-- ZBB-12: Risk Factors
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_risk_factors TEXT;

-- ZBB-13: Protective Factors
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_protective_factors TEXT;

-- ZBB-14: Recommended Level of Care
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_recommended_level TEXT;

-- ZBB-15: Recommended Services
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_recommended_services TEXT;

-- ZBB-16: Disposition (D=Discharged, A=Admitted, R=Referred)
ALTER TABLE zaa_segments ADD COLUMN IF NOT EXISTS zbb_disposition TEXT;

-- Index for filtering by screening status
CREATE INDEX IF NOT EXISTS idx_zaa_zbb_screening_status ON zaa_segments(zbb_screening_status);
