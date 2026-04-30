---
name: Database Access Patterns
description: Query object pattern, connection pool, caching strategy (5-min TTL), transactions, fire-and-forget logging — reference when adding queries or new tables
type: reference
---

## Connection Pool

**File:** `lib/db.ts` (~89KB — this is a large file containing all query objects)

```typescript
const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: sslConfig,          // conditional for prod vs Railway
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});
```

- Singleton pattern via `getPool()` with lazy initialization
- `ensureInitialized()` marks schema ready (no auto-migration at runtime)
- `isDatabaseAvailable()` for health checks
- Graceful behavior when `DATABASE_URL` is missing

## Core DB Functions

```typescript
query<T>(sql, params[]): Promise<T[]>        // Multiple rows
queryOne<T>(sql, params[]): Promise<T | null> // Single row or null
execute(sql, params[]): Promise<QueryResult>  // INSERT/UPDATE/DELETE
runTransaction<T>(fn): Promise<T>             // Auto COMMIT/ROLLBACK
```

- **PostgreSQL positional parameters:** `$1, $2, ...` (not named parameters)
- `runTransaction` wraps in BEGIN/COMMIT with automatic ROLLBACK on error

## Query Object Pattern

Every domain has a `const xyzQueries` object exported from `lib/db.ts`:

```typescript
export const patientQueries = {
  async getAll(): Promise<Patient[]>,
  async getById(id: number): Promise<Patient | null>,
  async insert(data: PatientInsertData): Promise<{ id: number }>,
  async update(data: PatientUpdateData): Promise<void>,
  async delete(id: number): Promise<void>,
};
```

### Key Query Objects

| Object | Domain |
|--------|--------|
| `patientQueries` | patients, demographics, NextGen UUIDs |
| `visitQueries` | patient visits, admission/discharge |
| `zaaQueries` | behavioral health segment (60+ fields) |
| `diagnosisQueries` | ICD-10 codes per visit |
| `insuranceQueries` | coverage per patient |
| `batchQueries` | submission batch tracking (with pagination) |
| `hl7MessageQueries` | generated HL7 messages |
| `hl7AckQueries` | acknowledgments from DBHDS |
| `rejectionQueueQueries` | error queue (fix, dismiss, assign) |
| `validationRuleQueries` | business rules (DB-driven) |
| `codeTableQueries` | lookup codes/code sets |
| `pipelineLogQueries` | audit trail |
| `aiAuditLogQueries` | Claude API usage tracking |
| `customerQueries` | customer config, agency lookups |
| `ehrApiKeyQueries` | API key validation |
| `fieldMetadataQueries` | field catalog, EHR/agency mappings |
| `submissionTypeQueries` | customer submission types (ADT/VIDES) |

**Convention:** All DB access goes through these objects. Never write raw SQL in API route files.

## Caching Strategy

**Universal pattern:** In-memory Maps with 5-minute TTL and manual invalidation.

Used in three places:
1. **`lib/db-lookups.ts`** — code table values per agency
2. **`lib/field-metadata.ts`** — EHR/agency field mappings
3. **`lib/validation-engine-db.ts`** — validation rules per agency

```typescript
const cache = new Map<string, { data: T, timestamp: number }>();
const TTL = 5 * 60 * 1000; // 5 minutes

function getCached(key: string): T | null {
  const entry = cache.get(key);
  if (entry && Date.now() - entry.timestamp < TTL) return entry.data;
  return null;
}
```

Each module exposes:
- `invalidateCache(agencyId?)` — clear specific or all entries
- `getCacheStats()` — hit/miss counts for monitoring

## Fire-and-Forget Pattern

Non-critical DB writes (telemetry, last-used timestamps) use `.catch(() => {})`:

```typescript
ehrApiKeyQueries.updateLastUsed(key.id).catch(() => {});
```

**Pipeline logging** (`lib/pipeline-logger.ts`) uses this extensively:
- Class-based logger with `run_id`, `batch_id`, `phase` tracking
- Methods: `start()`, `phaseStart()`, `info()`, `warn()`, `error()`, `fatal()`, `complete()`
- Writes to `pipeline_logs` table with console fallback
- Tracks `phase`, `event_type`, `duration_ms`, `error_code`, `error_stack`

## Type Guards for DB Results

Routes that query the DB sometimes use type guards to validate shape:

```typescript
function isValidRejectionArray(data: unknown): data is Rejection[] {
  if (!Array.isArray(data)) return false;
  return data.length === 0 || ('id' in data[0] && 'status' in data[0]);
}
```

## Migration Numbering

Migrations live in `database/migrations/`. Numbering has gaps and sub-versions:

```
001, 002, 003, 003_v21, 004, 006, 007, 008, 009, 010,
011, 012, 013, 013_v22, 015, 016, 017, 018, 019
```

**Notable:** No migration 005 or 014 exist. CLAUDE.md references `005_metadata_architecture.sql` but this file was never created (field_catalog setup may be in 003 or via seed). This is a known discrepancy.
