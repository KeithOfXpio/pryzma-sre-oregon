# Pryzma SRE Demo - Next.js Web App

Virginia DBHDS State Reporting Engine - Web UI for HL7 v2.8 ADT message generation.

**THIS IS THE ACTIVE PROJECT.** Ignore `../pryzma-sre-poc/` — that's a deprecated Python prototype.

---

## 🚀 COLD START INSTRUCTIONS

**Read this first. Do NOT load large files on startup.**

### Starting a New Session

1. **Read this CLAUDE.md** (you're doing it now ✓)
2. **Run:** `git status` to see current state
3. **Run:** `git log --oneline -5` to see recent commits
4. **Ask the user** what to work on, OR check `.claude/plans/` for active plan
5. **Read ONLY the file you need** for that specific task

### ⚠️ Context Management Rules

**DO NOT load on startup:**
- `docs/DBHDS_BUSINESS_RULES_V1.7.txt` (huge - 70+ rules)
- `docs/DBHDS_INTERFACE_DESIGN_V1.8.txt` (large - full spec)
- `lib/validation-engine.ts` (1200+ lines)
- `lib/lookups.ts` (600+ lines)
- Multiple files "to understand the project"
- Anything in `../pryzma-sre-poc/` (deprecated)

**DO this instead:**
- Read ONE file when you're about to edit it
- Trust that previous work is done (check git)
- Run `npm run build` to check for errors
- Reference docs ONLY when debugging a specific rule

### After Compaction

You lost context. Don't panic. Don't reload everything.

1. `git status` — what's uncommitted?
2. `git log --oneline -5` — what was just done?
3. Check `.claude/plans/` for active plan
4. Ask user: "What should I work on?"
5. Load ONLY what's needed for that task

---

## Source of Truth Documents

Virginia DBHDS official specs (in parent directory):
- `../CSB Data Business Rules V1.7.xlsx` — All validation rules
- `../DBHDS-EDW-Modernization-CSB-EHR-Interface-Design-v1.8.docx` — HL7 message spec

**DO NOT load these on startup.** Only reference when debugging a specific rule.

---

## Project Structure

```
pryzma-sre-demo/
├── app/                 # Next.js app router
│   ├── api/            # API routes
│   │   └── pipeline/   # Main processing endpoint
│   └── page.tsx        # Main UI
├── lib/
│   ├── validation-engine.ts  # DBHDS rules (DON'T load unless editing)
│   ├── lookups.ts            # Lookup codes (DON'T load unless editing)
│   ├── ack-parser.ts         # ACK/NAK response parsing
│   ├── types.ts              # TypeScript types
│   └── db.ts                 # Database connection
├── docs/
│   ├── DBHDS_BUSINESS_RULES_V1.7.txt    # Text extract of Excel rules
│   ├── DBHDS_INTERFACE_DESIGN_V1.8.txt  # Text extract of Word spec
│   └── SPEC_COMPLIANCE.md               # Compliance tracking
├── database/            # PostgreSQL schema
└── scripts/             # Utility scripts
```

## Verification Commands

**Build check:**
```bash
npm run build
```

**Dev server:**
```bash
npm run dev
```

**Type check only:**
```bash
npx tsc --noEmit
```

## Key Files (Load ONE at a time)

| File | Purpose | Lines |
|------|---------|-------|
| `lib/validation-engine.ts` | Business rules | ~1200 |
| `lib/lookups.ts` | Lookup codes | ~600 |
| `lib/ack-parser.ts` | ACK/NAK parsing | ~300 |
| `app/api/pipeline/route.ts` | Main API | ~500 |

## Workflow

1. Get task from user or plan
2. Read ONLY the file you're editing
3. Make changes
4. Run `npm run build`
5. Fix TypeScript errors if any
6. Commit when build passes

## Common Tasks

### Adding a validation rule
1. Find rule ID in `docs/DBHDS_BUSINESS_RULES_V1.7.txt`
2. Edit `lib/validation-engine.ts` (load only this file)
3. Run `npm run build`

### Adding a lookup code
1. Edit `lib/lookups.ts` (load only this file)
2. Run `npm run build`

### Fixing TypeScript errors
1. Run `npx tsc --noEmit` to see errors
2. Load ONLY the file with errors
3. Fix and re-run
