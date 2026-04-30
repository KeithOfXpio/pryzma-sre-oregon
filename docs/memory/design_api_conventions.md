---
name: API Route Conventions
description: Error response shapes, auth patterns, parameter parsing, graceful degradation — reference when building or modifying API routes
type: reference
---

## Route Structure

All API routes follow Next.js 14 App Router conventions:
- Files: `app/api/{domain}/route.ts` or `app/api/{domain}/[param]/route.ts`
- Exports: `async function GET(request: NextRequest)`, `POST`, `PUT`, `PATCH`, `DELETE`
- Uses `NextRequest` and `NextResponse` from `next/server`

### Domain Organization

| Domain | Routes | Purpose |
|--------|--------|---------|
| `/api/v1/*` | extract, health, status, submission-status | External EHR integration (versioned) |
| `/api/patients/*`, `/api/batches/*`, `/api/rejections/*` | CRUD | Core data |
| `/api/pending/*` | GET, PATCH | Hold queue (grouped patient data) |
| `/api/pipeline/*` | POST (main, preflight, vides, nak) | Submission pipeline |
| `/api/admin/*` | seed, run-migration | Admin utilities |
| `/api/sp/*` | save, run, feedback, status | NextGen staging simulation |
| `/api/ai/*` | analyze, batch-analyze | Claude AI integration |
| `/api/submission-types` | GET | Customer submission type configuration |
| `/api/lookups` | GET | Agency code table values |

## Error Response Conventions

**Note:** Response shapes are not fully standardized across all routes. Two patterns coexist:

### Pattern A (preferred, newer routes)
```typescript
// Success
NextResponse.json({ success: true, data: {...} })

// Error
NextResponse.json({ success: false, error: 'message' }, { status: 400 })
```

### Pattern B (older routes)
```typescript
// Success — data at top level
NextResponse.json({ groups: [...], total_groups: 5 })

// Error — error at top level
NextResponse.json({ error: 'message' }, { status: 500 })
```

### Status Code Usage
- `200` — success (also used for graceful degradation when DB unavailable)
- `400` — missing required params, invalid JSON, validation failure
- `401` — missing/invalid API key
- `404` — resource not found
- `500` — unhandled server error
- `503` — service unavailable (health check only)

### Graceful Degradation (DB Unavailable)
Some routes return **200 with empty data + flag** instead of 500 when the DB is down:
```typescript
if (isDbError) {
  return NextResponse.json(
    { db_unavailable: true, groups: [], total_groups: 0 },
    { status: 200 }
  );
}
```
**Why:** Prevents load balancer health check failures and allows the UI to show a "database unavailable" message instead of a crash.

## Authentication

**No middleware.ts** — auth is inline per route.

### EHR API Key Auth (`lib/ehr-auth.ts`)
- Used on `/api/v1/*` routes
- Checks `X-API-Key` header first, falls back to `api_key` in request body
- Returns `AuthResult { valid, agencyCode, apiKeyId, csbName, error }`
- Updates `last_used_at` on the key record (fire-and-forget)
- Scopes request to the agency associated with the key

### No Auth on Internal Routes
- `/api/patients`, `/api/batches`, `/api/pending`, etc. have **no authentication**
- These are internal routes called by the SRE UI (not exposed externally in production)

## Parameter Parsing Conventions

### Query Parameters
```typescript
const params = request.nextUrl.searchParams;
const status = params.get('status');                          // string | null
const limit = parseInt(params.get('limit') || '50', 10);     // with default
const offset = params.has('offset')
  ? parseInt(params.get('offset')!, 10)
  : 0;
```

### Request Body
```typescript
const data = await request.json();
if (!data.required_field) {
  return NextResponse.json({ error: 'field required' }, { status: 400 });
}
```
- Inline validation (no Zod schemas or middleware validators)
- `try/catch` around `request.json()` for malformed JSON

## Logging Convention

```typescript
console.error('GET /api/pending error:', error?.message || error);
```
- Route + method prefix in error logs
- Errors logged to console, not a structured logger
- Pipeline operations use `PipelineLogger` class (fire-and-forget DB writes)

## DB Error Detection Pattern

```typescript
const isDbError = error?.code === 'ECONNREFUSED' ||
                  error?.message?.includes('does not exist') ||
                  error?.code === '42P01';  // PG undefined table
```
Routes that detect DB errors can return graceful degradation instead of 500.
