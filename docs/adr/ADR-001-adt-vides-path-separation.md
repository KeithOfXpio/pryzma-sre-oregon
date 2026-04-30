# ADR-001 — ADT HL7 / VIDES Path Separation

| Field        | Value                                                |
|--------------|------------------------------------------------------|
| Status       | **Accepted**                                         |
| Date         | 2026-04-30                                           |
| Authors      | Keith Clark, Claude (Anthropic)                      |
| Supersedes   | —                                                    |
| Superseded by| —                                                    |

---

## 1. Context

The SRE currently serves two parallel, structurally distinct submission pipelines:

| Pipeline | Source → Destination          | Format             | State System |
|----------|-------------------------------|--------------------|--------------|
| ADT HL7  | SRE → DBHDS (Mirth TCP/IP)   | HL7 v2.8 ADT batch | DBHDS EDW    |
| VIDES    | NextGen → SRE → DBHDS (SFTP) | JSON per assessment| WaMS         |

These pipelines share only the `patients` table and common UI components. Every other concern — data models, validation rules, submission builders, hold queue semantics, batch tracking, preflight logic, API contracts, and acknowledgment flows — is distinct.

Despite this, the current codebase collapses both pipelines into single monolithic pages and API routes, differentiating with `if (isVIDES)` branches. This was not the intended design.

### Why this must be fixed now

1. **VIDES is end-to-end today.** NextGen → SRE → DBHDS SFTP is the only complete path. ADT has only SRE → DBHDS; NextGen's data transport to SRE for ADT is not yet designed by NextGen. Blending the two means any ADT work risks regressing working VIDES functionality.

2. **ADT HL7 is in flux.** NextGen has not confirmed the Mirth vs. new API transport for ADT inbound data. The ADT page structure may need to change once that decision lands. Keeping ADT and VIDES blended magnifies that risk.

3. **ISP is coming.** A third DBHDS submission type (Individual Support Plans) is on the roadmap. Adding a third pipeline to monolithic pages is not viable.

4. **The blending hides bugs.** Validation status values, the Document Gate concept, and ETL status cards all required `if (isVIDES)` guards that were wrong or missing. Separation eliminates this class of error by construction.

---

## 2. Decision

**Separate ADT HL7 and VIDES into distinct URL paths, pages, API routes, and library modules.** The URL encodes the mode. Context reads the URL. There is no global mode toggle that mutates state.

---

## 3. Architecture

### 3.1 URL Structure — Pages

Each functional area (`pipeline`, `preflight`, `pending`, `batches`) gets a subdirectory per submission type. The type name in the URL is the single source of truth for mode.

```
/app
  /pipeline
    /adt
      page.tsx          ← ADT HL7 pipeline page
    /vides
      page.tsx          ← VIDES pipeline page
  /preflight
    /adt
      page.tsx          ← ADT HL7 preflight page
    /vides
      page.tsx          ← VIDES preflight page
  /pending
    /adt
      page.tsx          ← ADT HL7 hold queue
    /vides
      page.tsx          ← VIDES assessment hold queue
  /batches
    /adt
      page.tsx          ← ADT HL7 batch history
    /vides
      page.tsx          ← VIDES batch history
  /admin
    /submission-status
      page.tsx          ← Cross-mode Agency Submission Status (shared, no mode)
```

**Old pages that will be removed once their replacements are live:**

| Old path                    | Replaced by                                 |
|-----------------------------|---------------------------------------------|
| `/app/pipeline/page.tsx`    | `/app/pipeline/adt/` + `/app/pipeline/vides/` |
| `/app/pending/page.tsx`     | `/app/pending/adt/` + `/app/pending/vides/`   |
| Inline preflight panel      | `/app/preflight/adt/` + `/app/preflight/vides/` |
| Inline batch panel          | `/app/batches/adt/` + `/app/batches/vides/`   |

### 3.2 URL Structure — API Routes

Type-specific routes move under `/api/adt/` and `/api/vides/`. Cross-cutting routes stay at root.

```
/api
  /adt
    /pipeline           ← from /api/pipeline
    /preflight          ← from /api/pipeline/preflight
    /pending            ← from /api/pending
    /pending/[id]       ← from /api/pending/[id]
    /batches            ← from /api/batches
    /batches/[id]       ← from /api/batches/[id]
    /nak                ← from /api/pipeline/nak
  /vides
    /pipeline           ← from /api/pipeline/vides
    /preflight          ← from /api/pipeline/preflight/vides
    /pending            ← from /api/pending/vides
    /sftp               ← from /api/wams/ (rename: wams is non-descriptive)
    /batches            ← from /api/batches/vides
    /batches/[id]       ← new
  /shared               ← cross-cutting, no mode
    (no routes yet — placeholder convention)
```

**Cross-cutting routes that stay at root (no change):**

```
/api/v1/extract             ← EHR intake (resolves mode from payload)
/api/stats                  ← dashboard stats (cross-mode)
/api/customers              ← customer config
/api/lookups                ← code tables
/api/validation             ← validation rules
/api/patients               ← patient CRUD
/api/etl/patients           ← patient list
/api/etl/status/vides       ← VIDES ETL counts (VIDES-specific but used by dashboard)
/api/submission-types       ← available types per customer
/api/field-lineage          ← field metadata
/api/ai/                    ← AI analysis
/api/ack/                   ← ACK/NAK file upload + process
/api/scheduler              ← schedule config
/api/logs                   ← pipeline logs
/api/admin/seed             ← data seeding
/api/sp/                    ← NextGen staging simulation
/api/dbhds/test-connection  ← connectivity check
```

### 3.3 Library Structure

```
/lib
  /adt                      ← ADT HL7-specific business logic
    (modules extracted from route handlers as ADT work matures)
  /vides                    ← VIDES-specific business logic
    (modules extracted from route handlers as VIDES work matures)
  /shared                   ← utilities that serve both modes
    (candidates: validation-engine-db.ts, field-metadata.ts, ehr-auth.ts)
  /submission               ← builders + factory (already well-separated internally)
    hl7-builder.ts
    vides-builder.ts
    builder-factory.ts    ← akaims_csv case removed (Phase 1)
    index.ts
```

`lib/submission/` is not restructured. The one change in Phase 1 is removal of `akaims-builder.ts` and its corresponding case in `builder-factory.ts` — see §4 Phase 1 and §7.

### 3.4 SubmissionTypeContext — Route Reader

`SubmissionTypeContext` is refactored from a *state holder* to a *route reader*.

**Before (state holder):**
```typescript
const [currentType, setCurrentType] = useState<SubmissionType | null>(null)
// consumers call setCurrentType() to switch modes
// isVIDES = currentType?.code === 'vides'
```

**After (route reader):**
```typescript
const pathname = usePathname()
const isVIDES = pathname.includes('/vides/')
const isADT   = pathname.includes('/adt/')
// setCurrentType() is removed entirely
// currentType is derived, not stored
```

The context retains:
- `availableTypes: SubmissionType[]` — fetched from `/api/submission-types`, drives NavBar link generation
- `isVIDES`, `isADT`, `currentType` — computed from URL
- `color` — from `customer_submission_types.color` (see §3.5), applied as PageHeader background

The context loses:
- `setCurrentType()` — eliminated; mode switching is navigation, not state mutation
- Sync logic between stored state and URL — no longer exists; URL is authoritative

### 3.5 Visual Mode Branding

Each submission type carries a brand color used as the `PageHeader` background across all pages in that mode.

**Database change — Migration 027:**
```sql
ALTER TABLE customer_submission_types
    ADD COLUMN color VARCHAR(7);

UPDATE customer_submission_types SET color = '#1e40af' WHERE submission_type_code = 'ADT_HL7';
UPDATE customer_submission_types SET color = '#065f46' WHERE submission_type_code = 'VIDES';
UPDATE customer_submission_types SET color = '#7c2d12' WHERE submission_type_code = 'ISP';
```

**PageHeader usage:**
```tsx
<PageHeader
  title="VIDES Pipeline"
  style={{ backgroundColor: color }}  // from SubmissionTypeContext
/>
```

### 3.6 Navigation

**Mode-specific NavBar links** (change with mode):
- Pipeline → `/pipeline/{mode}/`
- Pre-flight → `/preflight/{mode}/`
- Pending → `/pending/{mode}/`
- Batch History → `/batches/{mode}/`

Mode switching is a navigation action. The NavBar renders links to the current function in the other mode. Example: if on `/pipeline/vides/`, the mode switcher links to `/pipeline/adt/`. No `setCurrentType()` call.

**Mode-independent Admin menu** (unchanged by mode):
- Field Lineage
- API Reference
- Mirth Connect
- Agency Submission Status ← new (see §3.7)
- Scheduler
- Data Seed

### 3.7 Agency Submission Status Page

A new cross-mode admin overview page at `/admin/submission-status/`. Shows all submission types for all customers in a single view — batch counts, last run timestamps, error rates, SFTP status. Lives under the Admin menu. Does not change the current mode. Does not appear in mode-specific navigation.

---

## 4. Implementation Order

VIDES is implemented first because it is the only end-to-end path today. The pattern established by VIDES is then applied to ADT.

### Phase 1 — Foundation (no user-visible changes)
1. **Remove AKAIMS builder** — delete `lib/submission/akaims-builder.ts`; remove `akaims_csv` case from `builder-factory.ts`
2. **Remove AK seed data** — remove Assets Inc. customer, AKAIMS state agency, and all associated rows from `POST /api/admin/seed`; the SRE is a Virginia-NextGen instance and Alaska data has no place here
3. **Migration 027** — add `color` column to `customer_submission_types`; seed initial colors
4. **SubmissionTypeContext refactor** — route reader; remove `setCurrentType()`
5. **NavBar updates** — mode-specific links, mode switcher as navigation, Admin menu unchanged

### Phase 2 — VIDES pages
4. `/app/pipeline/vides/page.tsx` — extracted from monolithic `/app/pipeline/page.tsx`
5. `/app/preflight/vides/page.tsx` — extracted from inline preflight panel
6. `/app/pending/vides/page.tsx` — extracted from monolithic `/app/pending/page.tsx`
7. `/app/batches/vides/page.tsx` — new

### Phase 3 — VIDES API routes
8. `/api/vides/pipeline/route.ts` — from `/api/pipeline/vides`
9. `/api/vides/preflight/route.ts` — from `/api/pipeline/preflight/vides`
10. `/api/vides/pending/route.ts` — from `/api/pending/vides`
11. `/api/vides/sftp/route.ts` — from `/api/wams/` (rename)
12. `/api/vides/batches/route.ts` — new

### Phase 4 — VIDES library
13. Extract VIDES-specific logic from route handlers into `lib/vides/` modules as natural seams appear

### Phase 5 — ADT pages (after NextGen transport decision)
14. `/app/pipeline/adt/page.tsx` — extracted from monolithic `/app/pipeline/page.tsx` while it still exists
15. `/app/preflight/adt/page.tsx` — extracted from inline preflight panel
16. `/app/pending/adt/page.tsx` — extracted from monolithic `/app/pending/page.tsx` while it still exists
17. `/app/batches/adt/page.tsx` — new

### Phase 6 — ADT API routes
18. `/api/adt/pipeline/route.ts` — from `/api/pipeline`
19. `/api/adt/preflight/route.ts` — from `/api/pipeline/preflight`
20. `/api/adt/pending/route.ts` — from `/api/pending`
21. `/api/adt/nak/route.ts` — from `/api/pipeline/nak`
22. `/api/adt/batches/route.ts` — from `/api/batches`

### Phase 7 — Monolithic pages and old routes deleted
Both VIDES (Phases 2–4) and ADT (Phases 5–6) are fully extracted before anything is deleted.
The monolithic files serve as source material for both extractions — delete only after both are live.

23. Delete `/app/pipeline/page.tsx` — both paths now have dedicated pages
24. Delete `/app/pending/page.tsx` — both paths now have dedicated pages
25. Delete old API routes: `/api/pipeline`, `/api/pipeline/preflight`, `/api/pipeline/nak`,
    `/api/pending`, `/api/pending/[id]`, `/api/batches`, `/api/batches/[id]`
26. Delete old VIDES API routes: `/api/pipeline/vides`, `/api/pipeline/preflight/vides`,
    `/api/pending/vides`, `/api/wams/`, `/api/batches/vides`

### Phase 8 — Shared admin
27. `/app/admin/submission-status/page.tsx` — Agency Submission Status page

---

## 5. Files Created (net new)

| Path | Purpose |
|------|---------|
| `docs/adr/ADR-001-adt-vides-path-separation.md` | This document |
| `database/migrations/027_submission_type_color.sql` | Adds `color` to `customer_submission_types` |
| `app/pipeline/adt/page.tsx` | ADT HL7 pipeline page |
| `app/pipeline/vides/page.tsx` | VIDES pipeline page |
| `app/preflight/adt/page.tsx` | ADT HL7 preflight page |
| `app/preflight/vides/page.tsx` | VIDES preflight page |
| `app/pending/adt/page.tsx` | ADT HL7 hold queue |
| `app/pending/vides/page.tsx` | VIDES assessment hold queue |
| `app/batches/adt/page.tsx` | ADT HL7 batch history |
| `app/batches/vides/page.tsx` | VIDES batch history |
| `app/admin/submission-status/page.tsx` | Cross-mode Agency Submission Status |
| `app/api/adt/pipeline/route.ts` | ADT pipeline API |
| `app/api/adt/preflight/route.ts` | ADT preflight API |
| `app/api/adt/pending/route.ts` | ADT hold queue API |
| `app/api/adt/pending/[id]/route.ts` | ADT hold queue record API |
| `app/api/adt/nak/route.ts` | NAK processing API |
| `app/api/adt/batches/route.ts` | ADT batch list API |
| `app/api/adt/batches/[id]/route.ts` | ADT batch detail API |
| `app/api/vides/pipeline/route.ts` | VIDES pipeline API |
| `app/api/vides/preflight/route.ts` | VIDES preflight API |
| `app/api/vides/pending/route.ts` | VIDES hold queue API |
| `app/api/vides/sftp/route.ts` | VIDES SFTP transport API |
| `app/api/vides/batches/route.ts` | VIDES batch list API |
| `app/api/vides/batches/[id]/route.ts` | VIDES batch detail API |
| `lib/adt/` | ADT-specific logic (populated as ADT matures) |
| `lib/vides/` | VIDES-specific logic (populated as natural seams appear) |
| `lib/shared/` | Cross-mode utilities (populated as modules are identified) |

---

## 6. Files Modified (existing)

| Path | Change |
|------|--------|
| `lib/submission-type-context.tsx` | Refactor to route reader; remove `setCurrentType()`; add `color` from DB |
| `components/NavBar.tsx` | Mode-specific links; mode switcher as navigation; Admin menu unchanged |
| `components/ui/PageHeader.tsx` | Accept optional `color` prop for background |
| `app/pipeline/page.tsx` | Deleted in Phase 7 — serves as source for both VIDES (Phase 2) and ADT (Phase 5) extractions; untouched until both are live |
| `app/pending/page.tsx` | Deleted in Phase 7 — same rationale as pipeline page |

---

## 7. Files Deleted

| Path | When | Replacement |
|------|------|-------------|
| `lib/submission/akaims-builder.ts` | Phase 1 | Removed — not a real integration |
| `app/api/pipeline/vides/route.ts` | Phase 3 | `app/api/vides/pipeline/route.ts` |
| `app/api/pipeline/preflight/vides/route.ts` | Phase 3 | `app/api/vides/preflight/route.ts` |
| `app/api/pending/vides/route.ts` | Phase 3 | `app/api/vides/pending/route.ts` |
| `app/api/wams/` (entire directory) | Phase 3 | `app/api/vides/sftp/route.ts` |
| `app/api/batches/vides/route.ts` | Phase 3 | `app/api/vides/batches/route.ts` |
| `app/api/pipeline/route.ts` | Phase 7 | `app/api/adt/pipeline/route.ts` |
| `app/api/pipeline/preflight/route.ts` | Phase 7 | `app/api/adt/preflight/route.ts` |
| `app/api/pipeline/nak/route.ts` | Phase 7 | `app/api/adt/nak/route.ts` |
| `app/api/pending/route.ts` | Phase 7 | `app/api/adt/pending/route.ts` |
| `app/api/pending/[id]/route.ts` | Phase 7 | `app/api/adt/pending/[id]/route.ts` |
| `app/api/batches/route.ts` | Phase 7 | `app/api/adt/batches/route.ts` |
| `app/api/batches/[id]/route.ts` | Phase 7 | `app/api/adt/batches/[id]/route.ts` |

---

## 8. What This ADR Does Not Cover

- **ISP (Individual Support Plans):** Not yet designed. When ISP is added, it follows the same pattern: `/app/pipeline/isp/`, `/api/isp/`, `lib/isp/`. This ADR establishes that pattern.
- **NextGen → SRE ADT transport:** Pending NextGen's decision (Mirth vs. new APIs). Phase 6 does not begin until that decision is made.
- **AKAIMS builder:** Removed in Phase 1. The multi-agency architecture is demonstrated by the database schema, not by proof-of-concept builder code. This is a Virginia-NextGen SRE instance; Alaska/AKAIMS data and code have no place here.
- **Dashboard (`/app/page.tsx`):** Context-aware stat cards already work. Dashboard refactoring is deferred — the mode-color branding is the only dashboard change in scope here.
- **`lib/submission/` directory:** Explicitly excluded. No restructuring needed.

---

## 9. Constraints and Rules for Sub-Agents Implementing This ADR

1. **Read this ADR before writing a single line of code.** It is the implementation contract.

2. **VIDES before ADT.** Phases 1–5 must be complete and building cleanly before Phase 6 begins.

3. **No new `if (isVIDES)` branches.** If you find yourself writing `if (isVIDES)` in a new page or route, stop. The conditional belongs in the URL, not in an `if` statement.

4. **Nothing is deleted until both VIDES and ADT extractions are complete (Phase 7).** The monolithic pages are the source material for both paths. Deleting them before ADT pages are extracted means building ADT from scratch. Run `npm run build` after each phase. A failing build is a blocker.

5. **API consumers (pages) update their fetch URLs in the same commit as the new route.** Never leave a page pointing at a deleted route.

6. **`lib/submission/` is not restructured by this ADR.** The only permitted changes are: delete `akaims-builder.ts` and remove its `akaims_csv` case from `builder-factory.ts` (Phase 1). Do not reorganize anything else in this directory.

7. **`SubmissionTypeContext.setCurrentType()` is removed, not relocated.** If you need to switch modes, navigate. Do not reintroduce a setter.

8. **Migration 027 runs before any context or NavBar code ships.** The `color` column must exist before the context tries to read it.

9. **The `color` prop on PageHeader is optional.** Pages that don't yet carry a mode (Admin, Dashboard) render without a colored header. Do not force a color where the mode is ambiguous.

10. **All new SQL follows `docs/SQL_STANDARDS.md`.** No `--` line comments inside migration scripts (DBeaver compatibility). Meaningful table aliases. Full column qualification.
