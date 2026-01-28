# Pryzma SRE Demo - Handoff for Jeff

## Overview

This demo app (`pryzma-sre-demo`) contains two major features ready to be integrated into the main Pryzma platform:

1. **Spec Manager** - Multi-state reporting specification management with change detection
2. **Rejection Queue** - HL7 ACK/NAK error handling and remediation workflow

**Live Demo**: https://pryzma-sre-demo-production.up.railway.app/
**Source Code**: https://github.com/thaddickson/pryzma-sre-demo

---

## Getting Started with Claude Code

### 1. Install Claude Code
```bash
npm install -g @anthropic-ai/claude-code
```

### 2. Clone Both Repos
```bash
# Clone the demo (reference)
git clone https://github.com/thaddickson/pryzma-sre-demo.git

# Clone main Pryzma repo (target)
git clone <pryzma-main-repo-url>
```

### 3. Start Claude Code in Pryzma
```bash
cd /path/to/pryzma
claude
```

### 4. Suggested Prompts for Claude Code

**To replicate Spec Manager:**
```
Look at ../pryzma-sre-demo and replicate the Spec Manager feature into this codebase.
Key files to reference:
- app/spec-manager/** (all pages)
- app/api/spec-manager/** (all API routes)
- database/schema.sql (tables: state_agencies, spec_documents, spec_changes, etc.)
- lib/db.ts (database queries)

Adapt to our React/Tailwind/AWS RDS stack. Keep the same UI patterns and workflows.
```

**To replicate Rejection Queue:**
```
Look at ../pryzma-sre-demo and replicate the Rejection Queue feature.
Key files:
- app/rejections/** (pages)
- app/api/rejections/** (API routes)
- lib/validation-engine.ts
- database/schema.sql (tables: rejection_queue, hl7_messages, hl7_ack_responses)

This handles HL7 ACK/NAK errors from state agencies and provides a fix workflow.
```

---

## Feature 1: Spec Manager

### What It Does
- Manages reporting specifications for multiple state agencies (VA, OR, IA, AK, TX, Federal TEDS)
- Tracks specification documents and versions
- **Detects changes** between spec versions (code additions, deprecations, format changes, new requirements)
- Provides AI-generated analysis of change impact
- Tracks implementation status of changes

### Key Pages
| Route | Purpose |
|-------|---------|
| `/spec-manager` | Dashboard with stats |
| `/spec-manager/agencies` | List all state agencies |
| `/spec-manager/agencies/[id]` | Agency detail with docs, changes, code tables |
| `/spec-manager/documents` | All specification documents |
| `/spec-manager/documents/upload` | Upload new spec document |

### Database Tables
```sql
-- Core tables
state_agencies          -- VA DBHDS, OR ROADS, etc.
spec_documents          -- PDF/Word specs uploaded
spec_changes            -- Detected differences between versions
agency_code_tables      -- Gender codes, discharge codes, etc.
agency_code_values      -- Individual code values
agency_field_definitions -- Field requirements per agency
url_monitors            -- Watch agency websites for updates
```

### API Endpoints
```
GET    /api/spec-manager/agencies
GET    /api/spec-manager/agencies/[id]
PUT    /api/spec-manager/agencies/[id]
POST   /api/spec-manager/documents/upload
GET    /api/spec-manager/changes
PUT    /api/spec-manager/changes/[id]
```

---

## Feature 2: Rejection Queue

### What It Does
- Pre-validates HL7 messages BEFORE sending to state agencies
- Processes ACK/NAK responses from agencies
- Creates remediation queue for rejected records
- Provides **fix suggestions** with valid code options
- Tracks fix → retry → success workflow

### Key Pages
| Route | Purpose |
|-------|---------|
| `/rejections` | Rejection queue dashboard |
| `/rejections/[id]` | Single rejection detail with fix UI |

### Database Tables
```sql
hl7_messages           -- Individual HL7 messages sent
hl7_ack_responses      -- ACK/NAK from state agencies
rejection_queue        -- Records needing fixes
prevalidation_results  -- Pre-send validation results
```

### Rejection Queue Fields
```sql
rejection_queue:
  - error_source        -- 'prevalidation' or 'ack_response'
  - error_category      -- 'invalid_code', 'missing_field', 'format_error'
  - error_field         -- 'PID-8', 'ZAA-24', etc.
  - error_description   -- Human-readable description
  - current_value       -- What was submitted
  - valid_values_json   -- Array of valid options
  - suggested_fix       -- AI-suggested correction
  - fix_type            -- 'select_code', 'enter_value', 'lookup'
  - status              -- 'pending', 'in_progress', 'fixed', 'dismissed'
```

### Error Categories
| Category | Description |
|----------|-------------|
| `invalid_code` | Code not in allowed list (e.g., gender "M" instead of "01A") |
| `missing_field` | Required field empty |
| `format_error` | Wrong format (e.g., SSN with dashes) |
| `validation_rule` | Cross-field validation failed |
| `ack_rejection` | State agency returned error |

---

## Key Files to Copy/Adapt

### Frontend (React/Tailwind)
```
app/
├── spec-manager/
│   ├── page.tsx                    # Dashboard
│   ├── agencies/
│   │   ├── page.tsx                # Agency list
│   │   ├── [id]/page.tsx           # Agency detail
│   │   └── new/page.tsx            # Add agency
│   └── documents/
│       ├── page.tsx                # Document list
│       └── upload/page.tsx         # Upload form
├── rejections/
│   ├── page.tsx                    # Rejection queue
│   └── [id]/page.tsx               # Fix single rejection
```

### API Routes
```
app/api/
├── spec-manager/
│   ├── agencies/route.ts           # GET/POST agencies
│   ├── agencies/[agencyId]/route.ts
│   ├── documents/route.ts
│   ├── documents/upload/route.ts
│   └── changes/route.ts
├── rejections/
│   ├── route.ts                    # GET rejections
│   ├── [id]/route.ts               # GET/PUT single
│   ├── fix/route.ts                # Apply fix
│   └── retry/route.ts              # Retry after fix
```

### Core Logic
```
lib/
├── db.ts                           # Database connection + queries
├── validation-engine.ts            # Pre-validation rules
├── ack-parser.ts                   # Parse HL7 ACK/NAK
├── fix-suggestions.ts              # Generate fix recommendations
└── lookups.ts                      # Code table lookups
```

---

## Database

The demo now uses **PostgreSQL** (Railway addon). Same as Pryzma's AWS RDS target.

- **Connection**: Uses `pg` package with connection pooling
- **Schema**: `database/schema-postgres.sql`
- **Config**: Set via `DATABASE_URL` environment variable
- Auto-initializes schema on first connection

No migration needed - code is already PostgreSQL-compatible.

---

## UI Components Used

All components use Tailwind CSS with these patterns:
- Cards: `bg-white rounded-xl shadow-lg p-6`
- Buttons: `px-4 py-2 bg-purple-600 text-white font-bold rounded-lg`
- Tables: `border-2 border-gray-200` with hover states
- Status badges: Colored pills (`bg-green-100 text-green-800 rounded-full`)
- Icons: Lucide React (`lucide-react` package)

---

## State Agencies Currently Configured

| Code | Name | State | HL7 Version |
|------|------|-------|-------------|
| DBHDS | Virginia DBHDS | VA | 2.8 |
| OHA-ROADS | Oregon OHA ROADS | OR | 2.5.1 |
| IOWA-CDR | Iowa Central Data Repository | IA | 2.5.1 |
| AKAIMS | Alaska AKAIMS | AK | 2.5.1 |
| TEDS | Federal TEDS (SAMHSA) | US | N/A |
| DARTS | Texas DARTS | TX | 2.5.1 |

---

## Questions?

Contact Thad or review the live demo at:
https://pryzma-sre-demo-production.up.railway.app/

The code is fully functional - Claude Code can analyze it and adapt it to Pryzma's stack.
