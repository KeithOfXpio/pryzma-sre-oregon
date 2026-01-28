# Pryzma State Reporting Engine (SRE)

**Virginia DBHDS ADT Submission System for Fairfax-Falls Church CSB (Agency Code: 23A)**

A production-ready state reporting solution that automates the generation, validation, and submission of HL7 v2.8 ADT messages to the Virginia Department of Behavioral Health and Developmental Services (DBHDS).

## System Overview

```
NextGen EHR → Pryzma SRE → Mirth Connect → DBHDS EDW
     │              │             │            │
   Source      Validate      Transmit     State System
    Data       Transform       SFTP
               Build HL7
```

### Key Features

- **70+ DBHDS Validation Rules** - Pre-submission validation catches errors before they reach the state
- **HL7 v2.8 Message Generation** - Compliant ADT messages (A01, A03, A05, A08)
- **AI-Powered Error Analysis** - Get NextGen fix instructions for any validation error
- **Real-time Pipeline Monitoring** - Track batch health, success rates, and trends
- **Spec Change Detection** - Monitor DBHDS documentation for updates

## Architecture

### Message Types

| Type | Description | Usage |
|------|-------------|-------|
| A01 | Admission | New service episode - creates record in state system |
| A03 | Discharge | End of service episode - closes state record |
| A05 | Pre-Admit | Pre-registration (optional) |
| A08 | Update | Modify existing patient/visit data |

### HL7 Segments

| Segment | Description | Key Fields |
|---------|-------------|------------|
| MSH | Message Header | Sending facility (23A), message type, control ID |
| EVN | Event Type | Event code, timestamps |
| PID | Patient ID | Consumer ID, name, DOB, gender, race, SSN, address |
| PV1 | Patient Visit | Visit number, admit/discharge dates, status |
| ZAA | Behavioral Health | 52 DBHDS-specific fields (substance use, assessments) |
| DG1 | Diagnosis | ICD-10 codes, diagnosis type |
| IN1 | Insurance | Payer information, Medicaid number |

### Database Schema

```sql
-- Core Tables
patients          -- PID segment data
patient_visits    -- PV1 segment data
zaa_segments      -- Behavioral health data (52 fields)
diagnoses         -- DG1 segment data
insurance         -- IN1 segment data

-- Processing Tables
batches           -- Batch submission tracking
hl7_messages      -- Generated HL7 content
validation_errors -- DBHDS rule violations

-- Rejection Management
rejection_queue   -- Pending fixes with AI instructions

-- AI Features
ai_audit_log      -- All AI interactions (advisory only)
ai_error_analyses -- Cached error analysis results
```

## Pages & Features

### Dashboard (`/`)
- System overview with key metrics
- Pipeline flow visualization
- AI Guide Mode (toggle on/off) - click any element for explanation
- Recent batch status

### Admission Form (`/admission`)
- CSB admission data entry
- Real-time field validation
- Maps to HL7 segments (PID, PV1, ZAA, DG1, IN1)

### Pipeline (`/pipeline`)
- Step-by-step processing view
- Run batches on demand
- Monitor each stage: Extract → Validate → Transform → Build HL7 → Transmit

### Batch History (`/batches`)
- View all submitted batches
- Download HL7 files
- Track ACK/NAK responses

### Rejection Queue (`/rejections`)
- Pending validation errors
- AI-generated fix instructions
- One-click corrections for common errors
- Links to patient records

### AI Monitor (`/ai-monitor`)
- Batch health metrics and trends
- Live error monitoring with auto-refresh
- Knowledge assistant for DBHDS questions
- Audit log (all AI actions are advisory-only)

### Spec Manager (`/spec-manager`)
- Track state agency specifications
- Monitor URLs for spec changes
- Manage stakeholder notifications
- Document version history

### Patient Detail (`/patients/[id]`)
- Full patient demographics (PID)
- Service episodes (PV1)
- Validation errors for this patient
- Link to NextGen for corrections

## Environment Variables

```env
# Database (Railway PostgreSQL - set automatically)
DATABASE_URL=postgresql://user:pass@host:5432/railway

# AI Features (optional)
ANTHROPIC_API_KEY=sk-ant-...
AI_ENABLED=true
AI_MODEL=claude-sonnet-4-20250514
AI_CACHE_TTL_HOURS=24

# Mirth Connect (production)
MIRTH_HOST=localhost
MIRTH_PORT=6661
MIRTH_ENABLED=false
```

## Getting Started

```bash
# Install dependencies
npm install

# Initialize database
npm run db:init

# Start development server
npm run dev

# Build for production
npm run build
npm start
```

Open [http://localhost:3000](http://localhost:3000) to access the application.

## DBHDS Compliance

This system implements the Virginia DBHDS EDW Interface Design specification v1.8, including:

- All required HL7 v2.8 segment structures
- DBHDS code table mappings (gender, race, drug type, etc.)
- Business rule validation (70+ rules)
- Proper message control ID tracking for ACK/NAK

## AI Features

The AI agent is **advisory only** - it never modifies data automatically. All fixes must be made in NextGen EHR.

AI capabilities:
- Analyze validation errors and explain root causes
- Generate step-by-step NextGen fix instructions
- Answer questions about DBHDS requirements
- Monitor batch health and detect trends

All AI interactions are logged in `ai_audit_log` for compliance.

## Deployment

Optimized for Railway deployment:
- PostgreSQL database (Railway addon)
- Environment-based configuration via DATABASE_URL
- Auto-initializes schema on first connection
- Health check endpoint at `/api/health`

## Support

- **Technical Issues**: Contact IT Director
- **DBHDS Questions**: Refer to EDW Interface Design document
- **AI Help**: Use the Knowledge Assistant in `/ai-monitor`

---

*Pryzma SRE - Making State Reporting Simple*
