# ADR-002 — Layered Portability Architecture

| Field         | Value                           |
|---------------|---------------------------------|
| Status        | **Accepted**                    |
| Date          | 2026-05-04                      |
| Authors       | Keith Clark, Claude (Anthropic) |
| Supersedes    | —                               |
| Superseded by | —                               |

---

## 1. Context

### 1.1 The Product Model Requires Reusable Layers

The Pryzma SRE is intended as a **product**, not a consulting deliverable. Each SRE instance is scoped to a specific state + EHR vendor combination (e.g., Virginia + NextGen, Oregon + AdvancedMD). When a new customer arrives, the first question is: *what state and what EHR do they use?*

The answer to that question determines the starting point:

| New customer match | Starting point | Cost to build |
|--------------------|----------------|---------------|
| Same state + same EHR | Existing instance, add customer config | Days |
| Same state + different EHR | Reuse state layer, build EHR layer | Weeks |
| Different state + same EHR | Reuse EHR layer, build state layer | Weeks |
| Different state + different EHR | Reuse core only, build both layers | Months |

The current Virginia codebase contains all four reusable layers, but they are **not explicitly separated**. State-specific code (DBHDS segment builders, ACK parsing, DBHDS auth) and EHR-specific code (NextGen auth, NextGen field mapper) live alongside universal utilities in a flat `lib/` directory. This makes "lift the NextGen layer into a Washington SRE" a discovery exercise rather than a copy operation.

This ADR formally defines the layers, enforces their boundaries, and establishes Virginia as the **canonical skeleton** from which future SRE instances are generated.

### 1.2 Relationship to ADR-001

ADR-001 separated ADT and VIDES as distinct submission pipelines within the Virginia SRE. This ADR operates at a higher level — it separates *state-specific* and *EHR-specific* concerns from the universal core, making those layers portable across future SRE instances. The two ADRs are complementary: ADR-001 cleans up internal structure; ADR-002 makes the result generative.

---

## 2. Decision

**Reorganize `lib/` into four explicit layers with enforced import boundaries.** The layers are defined by what varies when you change a state, an EHR vendor, or a customer — and what does not.

---

## 3. The Four Layers

### Layer 1 — Universal Core

**What it is:** Everything that is true regardless of which state, which EHR, or which customer. No state-specific business rules. No EHR vendor specifics. No customer credentials.

**What belongs here:**
- UI components (`components/ui/`) — already separated, no change
- DB pool and query object patterns (`lib/db.ts`)
- Validation engine framework (`lib/validation-engine-db.ts`) — the rule executor, not the rules themselves
- Field metadata module (`lib/field-metadata.ts`)
- API key auth framework (`lib/ehr-auth.ts`)
- React contexts (`lib/role-context.tsx`, `lib/submission-type-context.tsx`)
- Pipeline logger (`lib/pipeline-logger.ts`)
- Email notifier (`lib/email-notifier.ts`)
- Fix file generator (`lib/fix-file-generator.ts`)
- Core TypeScript interfaces (`lib/types.ts`) — patient, visit, batch, validation result shapes
- `SubmissionBuilder` interface (`lib/submission/index.ts`) — the interface contract, not implementations
- Builder factory (`lib/submission/builder-factory.ts`) — factory wiring

**Import rule:** Layer 1 cannot import from Layers 2, 3, or 4.

### Layer 2 — State Layer

**What it is:** Everything specific to one state reporting agency — its submission format, segment definitions, field positions, validation rules, code tables, and transport mechanism.

**Directory:** `lib/agencies/{agency_code}/`

**Virginia's state layer:** `lib/agencies/dbhds/`

**What belongs here:**
- Submission builder implementation(s) — HL7 builder, VIDES builder, ISP builder
- DBHDS API client and auth (`dbhds-client.ts`, `dbhds-auth.ts`)
- ACK/NAK parser (`ack-parser.ts`)
- State-specific TypeScript types (ZAA segment shape, DBHDS-specific response types)

**What does NOT belong here:** Any reference to NextGen, AdvancedMD, or any EHR vendor. The state layer receives a normalized `RecordToValidate` (Layer 1 type) and produces a submission file. It does not know how that record arrived.

**Import rule:** Layer 2 can import from Layer 1. Layer 2 cannot import from Layer 3 (EHR layer) or Layer 4.

### Layer 3 — EHR Layer

**What it is:** Everything specific to one EHR vendor — auth protocol, API client, field names, data extraction path, push-back mechanism.

**Directory:** `lib/ehr/{vendor_name}/`

**Virginia's EHR layer:** `lib/ehr/nextgen/`

**What belongs here:**
- OAuth2 / auth client (`nextgen-auth.ts`)
- API client for push-back (`nextgen-client.ts`)
- Field mapper — maps EHR API fields → normalized `RecordToValidate` format

**The field mapper is the key artifact.** It is the contract between an EHR vendor's data shape and the normalized record format that the validation engine and state layer both consume. Every EHR layer must produce a valid `RecordToValidate` object. How it gets there is vendor-specific.

**What does NOT belong here:** Any reference to DBHDS, OHA ROADS, or any state agency. The EHR layer extracts and normalizes data. It does not know where that data is going.

**Import rule:** Layer 3 can import from Layer 1. Layer 3 cannot import from Layer 2 (state layer) or Layer 4.

### Layer 4 — Customer Configuration

**What it is:** Everything specific to one customer — credentials, agency reporting codes, SFTP endpoints, and any customer-specific EHR customizations (non-standard field mappings, custom code tables).

**Where it lives:** Environment variables (secrets), `customers` table (reporting codes, config JSON), `ehr_api_keys` table (API key → customer resolution). No Layer 4 code files exist in most cases — configuration is data.

**Exception:** If a customer has EHR customizations that alter the extraction path (e.g., a custom NextGen field added by their IT team), a customer-specific mapper override may live in `lib/customers/{customer_code}/mapper-overrides.ts`. This file extends, not replaces, the Layer 3 mapper.

**Import rule:** Layer 4 can import from Layers 1, 2, and 3.

---

## 4. The Normalized Record — The Cross-Layer Contract

The `RecordToValidate` type (defined in `lib/types.ts`, Layer 1) is the **contract between the EHR layer and the state layer**. It is the only thing that crosses the Layer 3 → Layer 2 boundary.

```
NextGen API payload
    ↓
lib/ehr/nextgen/mapper.ts        ← Layer 3: EHR-specific extraction
    ↓
RecordToValidate                 ← Layer 1: normalized, EHR-agnostic
    ↓
lib/validation-engine-db.ts      ← Layer 1: validate against DB rules
    ↓
lib/agencies/dbhds/hl7-builder.ts ← Layer 2: state-specific output
    ↓
HL7 v2.8 ADT file
```

This path must be respected. A state builder must never receive a raw NextGen API payload. An EHR mapper must never reference a DBHDS segment field.

---

## 5. Directory Structure After Reorganization

```
lib/
  ├── db.ts                        ← Layer 1 (unchanged)
  ├── types.ts                     ← Layer 1 (unchanged)
  ├── validation-engine-db.ts      ← Layer 1 (unchanged)
  ├── field-metadata.ts            ← Layer 1 (unchanged)
  ├── ehr-auth.ts                  ← Layer 1 (unchanged)
  ├── role-context.tsx             ← Layer 1 (unchanged)
  ├── submission-type-context.tsx  ← Layer 1 (unchanged)
  ├── pipeline-logger.ts           ← Layer 1 (unchanged)
  ├── email-notifier.ts            ← Layer 1 (unchanged)
  ├── fix-file-generator.ts        ← Layer 1 (unchanged)
  │
  ├── submission/
  │   ├── index.ts                 ← Layer 1: SubmissionBuilder interface
  │   ├── builder-factory.ts       ← Layer 1: factory wiring
  │   ├── hl7-builder.ts           ← MOVES → lib/agencies/dbhds/
  │   └── vides-builder.ts         ← MOVES → lib/agencies/dbhds/
  │
  ├── agencies/
  │   └── dbhds/                   ← Layer 2: Virginia/DBHDS state layer
  │       ├── hl7-builder.ts       ← from lib/submission/hl7-builder.ts
  │       ├── vides-builder.ts     ← from lib/submission/vides-builder.ts
  │       ├── dbhds-client.ts      ← from lib/dbhds-client.ts
  │       ├── dbhds-auth.ts        ← from lib/dbhds-auth.ts
  │       └── ack-parser.ts        ← from lib/ack-parser.ts
  │
  └── ehr/
      └── nextgen/                 ← Layer 3: NextGen EHR layer
          ├── auth.ts              ← from lib/nextgen-auth.ts
          ├── client.ts            ← from lib/nextgen-client.ts
          └── mapper.ts            ← extracted from app/api/v1/extract/route.ts
```

### Files moved — renaming table

| Previous path | New path | Layer |
|---|---|---|
| `lib/ack-parser.ts` | `lib/agencies/dbhds/ack-parser.ts` | 2 |
| `lib/nak-parser.ts` | `lib/agencies/dbhds/nak-parser.ts` | 2 |
| `lib/dbhds-auth.ts` | `lib/agencies/dbhds/dbhds-auth.ts` | 2 |
| `lib/dbhds-client.ts` | `lib/agencies/dbhds/dbhds-client.ts` | 2 |
| `lib/dbhds-pre-ingestion.ts` | `lib/agencies/dbhds/dbhds-pre-ingestion.ts` | 2 |
| `lib/sftp-client.ts` | `lib/agencies/dbhds/sftp-client.ts` | 2 |
| `lib/wams-client.ts` | `lib/agencies/dbhds/wams-client.ts` | 2 |
| `lib/submission/hl7-builder.ts` | `lib/agencies/dbhds/hl7-builder.ts` | 2 |
| `lib/submission/vides-builder.ts` | `lib/agencies/dbhds/vides-builder.ts` | 2 |
| `lib/submission/vides-types.ts` | `lib/agencies/dbhds/vides-types.ts` | 2 |
| `lib/vides/assessment-type.ts` | `lib/agencies/dbhds/vides/assessment-type.ts` | 2 |
| `lib/vides/questions.ts` | `lib/agencies/dbhds/vides/questions.ts` | 2 |
| `lib/vides/section-map.ts` | `lib/agencies/dbhds/vides/section-map.ts` | 2 |
| `lib/vides/validation.ts` | `lib/agencies/dbhds/vides/validation.ts` | 2 |
| `lib/ai/nak-analysis-example.ts` | `lib/agencies/dbhds/nak-analysis-example.ts` | 2 |
| `lib/nextgen-auth.ts` | `lib/ehr/nextgen/auth.ts` | 3 |
| `lib/nextgen-client.ts` | `lib/ehr/nextgen/client.ts` | 3 |

### Files created

| Path | Layer | Purpose |
|---|---|---|
| `lib/environment.ts` | 1 | Environment mode helpers extracted from `dbhds-client.ts` — `getEnvironmentMode`, `isProductionMode`, etc. |
| *(pending)* `lib/ehr/nextgen/mapper.ts` | 3 | NextGen field mapper — see §8 |

### `builder-factory.ts` import update

The factory wires Layer 1 to Layer 2. After the move, it imports from the new paths:

```typescript
// lib/submission/builder-factory.ts (Layer 1)
import { HL7Builder }   from '../agencies/dbhds/hl7-builder'
import { VidesBuilder } from '../agencies/dbhds/vides-builder'
```

This is the only place in Layer 1 that knows about Layer 2. If a second state is added, this file gains one import. The factory interface does not change.

---

## 6. Enforcement

### 6.1 ESLint Import Restrictions

Add the following to `.eslintrc.json` to enforce layer boundaries at lint time:

```json
{
  "rules": {
    "no-restricted-imports": ["error", {
      "patterns": [
        {
          "group": ["*/agencies/*"],
          "importNames": [],
          "message": "EHR layer (lib/ehr/) cannot import from state layer (lib/agencies/). Route all cross-layer data through RecordToValidate (Layer 1)."
        },
        {
          "group": ["*/ehr/*"],
          "importNames": [],
          "message": "State layer (lib/agencies/) cannot import from EHR layer (lib/ehr/). Route all cross-layer data through RecordToValidate (Layer 1)."
        }
      ]
    }]
  },
  "overrides": [
    {
      "files": ["lib/ehr/**/*.ts"],
      "rules": {
        "no-restricted-imports": ["error", {
          "patterns": [{
            "group": ["../agencies/*", "../../agencies/*"],
            "message": "EHR layer cannot import from state layer."
          }]
        }]
      }
    },
    {
      "files": ["lib/agencies/**/*.ts"],
      "rules": {
        "no-restricted-imports": ["error", {
          "patterns": [{
            "group": ["../ehr/*", "../../ehr/*"],
            "message": "State layer cannot import from EHR layer."
          }]
        }]
      }
    }
  ]
}
```

### 6.2 CLAUDE.md Enforcement

The following rules are added to CLAUDE.md Section 10 (Rules for Sub-Agents):

> **Layer boundary rule:** `lib/agencies/` cannot import from `lib/ehr/`. `lib/ehr/` cannot import from `lib/agencies/`. Both can import from `lib/` root (Layer 1). If you find yourself importing across this boundary, stop — route the data through `RecordToValidate` instead.

> **New file placement rule:** Before creating any file in `lib/`, identify which layer it belongs to. If it references DBHDS, OHA, or any other state agency → `lib/agencies/{code}/`. If it references NextGen, AdvancedMD, Epic, or any other EHR vendor → `lib/ehr/{vendor}/`. If it is genuinely universal → `lib/` root.

### 6.3 Code Review Checklist

Any PR that touches `lib/agencies/` or `lib/ehr/` must confirm:
- [ ] No cross-layer imports (agencies ↔ ehr)
- [ ] Data crossing the boundary is typed as `RecordToValidate` or a Layer 1 type
- [ ] New files are in the correct layer directory

---

## 7. Generating a New SRE Instance

When a new customer is onboarded, determine the starting point using this decision tree:

### Same state + same EHR (e.g., second NextGen+Virginia customer)

No new SRE instance required (Virginia model). Add a row to `customers`, add a row to `ehr_api_keys`. The existing layers serve the new customer. Cost: hours.

### Same state + different EHR (e.g., Virginia + Epic)

Fork the Virginia SRE. Remove `lib/ehr/nextgen/`. Build `lib/ehr/epic/` from scratch. `lib/agencies/dbhds/` is copied unchanged. `lib/submission/builder-factory.ts` is unchanged. Cost: weeks (EHR mapper + auth).

### Different state + same EHR (e.g., Washington + NextGen)

Fork the Virginia SRE. Remove `lib/agencies/dbhds/`. Build `lib/agencies/wdoh/` from scratch (state spec, segment builders, transport). `lib/ehr/nextgen/` is copied unchanged. Update `builder-factory.ts` to import from `lib/agencies/wdoh/`. Cost: weeks (state spec implementation).

### Different state + different EHR (e.g., Colorado + Netsmart)

Fork the Virginia SRE. Remove both `lib/agencies/dbhds/` and `lib/ehr/nextgen/`. Build both layers from scratch. Layer 1 (core, UI, DB patterns, validation framework) is the only reuse. Cost: months.

### What "fork" means

Fork = copy the repository. The new SRE is a standalone deployment, not a branch. After forking:
1. Delete the layers that don't apply (see above)
2. Update `CLAUDE.md` to reflect the new state + EHR
3. Update `builder-factory.ts` imports if the state layer changed
4. Build the new layers using the Oregon SRE or other instances as reference for domain patterns
5. Run `npm run build` before any other work

---

## 8. The `mapper.ts` Extraction (Most Important Migration Step)

The NextGen field mapper is currently embedded in `app/api/v1/extract/route.ts` as inline logic and a static fallback map. This is the most critical extraction because:

1. It is Layer 3 code living in a route handler (Layer 4 concern)
2. It is the primary artifact that changes when customer-specific NextGen customizations exist
3. It is what a Washington+NextGen SRE would copy directly

The extraction produces `lib/ehr/nextgen/mapper.ts` with:

```typescript
// lib/ehr/nextgen/mapper.ts
import type { RecordToValidate } from '../../types'

export function mapNextGenRecord(
  raw: NextGenExtractRecord,
  overrides?: Partial<NextGenFieldOverrides>
): RecordToValidate {
  // field mapping logic extracted from extract route
}
```

The extract route then becomes:
```typescript
import { mapNextGenRecord } from '../../../lib/ehr/nextgen/mapper'
// ...
const record = mapNextGenRecord(rawRecord, customerOverrides)
```

This is a pure refactor — no behavior change. The static fallback map in the route is removed once the mapper is in place and tested.

---

## 9. What This ADR Does Not Cover

- **Oregon SRE:** Oregon is a separate instance. This ADR describes the Virginia skeleton. Oregon should adopt a compatible layer structure in its own repo, but that is outside this document's scope.
- **Monorepo / shared packages:** This ADR uses directory structure and ESLint to enforce boundaries, not a monorepo `@pryzma/core` package. A future migration to a monorepo package structure is compatible with this ADR but is not required by it.
- **ISP (Individual Support Plans):** When ISP is implemented, its builder lives in `lib/agencies/dbhds/isp-builder.ts`. No structural change needed.
- **Customer-specific EHR overrides:** The `lib/customers/` directory is reserved for mapper overrides but is not populated until a customer with non-standard EHR configuration is onboarded.

---

## 10. Implementation Order

This reorganization is a pure refactor — no behavior changes. Run `npm run build` after each step.

1. Create `lib/agencies/dbhds/` and `lib/ehr/nextgen/` directories
2. Move `lib/dbhds-client.ts` → `lib/agencies/dbhds/dbhds-client.ts`; update all imports
3. Move `lib/dbhds-auth.ts` → `lib/agencies/dbhds/dbhds-auth.ts`; update all imports
4. Move `lib/ack-parser.ts` → `lib/agencies/dbhds/ack-parser.ts`; update all imports
5. Move `lib/submission/hl7-builder.ts` → `lib/agencies/dbhds/hl7-builder.ts`; update `builder-factory.ts` import
6. Move `lib/submission/vides-builder.ts` → `lib/agencies/dbhds/vides-builder.ts`; update `builder-factory.ts` import
7. Move `lib/nextgen-auth.ts` → `lib/ehr/nextgen/auth.ts`; update all imports
8. Move `lib/nextgen-client.ts` → `lib/ehr/nextgen/client.ts`; update all imports
9. Extract mapper from `app/api/v1/extract/route.ts` → `lib/ehr/nextgen/mapper.ts`; update extract route to call `mapNextGenRecord()`
10. Add ESLint rules from §6.1
11. Add CLAUDE.md rules from §6.2
12. Run `npm run build` — must be clean before this ADR is considered complete
