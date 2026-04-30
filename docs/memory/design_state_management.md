---
name: State Management & Data Fetching Patterns
description: React contexts (RoleContext, SubmissionTypeContext), client-side caching, data fetching conventions — reference when adding new pages or features
type: reference
---

## React Context Providers

Two contexts wrap the entire app at the root via `Providers` component in `app/layout.tsx`. No Redux, Zustand, or other state libraries.

### 1. RoleContext (`lib/role-context.tsx`)

**Purpose:** Multi-customer/agency switching. Every page that needs customer or agency info uses this.

**Provides via `useRole()` hook:**
```typescript
{
  viewMode: 'admin' | 'user',
  currentCustomer: Customer | null,
  availableCustomers: Customer[],
  customerId: number | null,
  agencyId: number | null,
  brandColor: string,            // from customer config_json.brand_color
  setCurrentCustomer: (c) => void,
  setViewMode: (m) => void,
}
```

**Behavior:**
- Fetches from `/api/customers` on mount
- Defaults to `fairfax_csb` customer if present, otherwise first customer
- Sets `--customer-color` CSS custom property on `document.documentElement` when brandColor changes
- Admin view sees all customers; user view sees assigned customer only

### 2. SubmissionTypeContext (`lib/submission-type-context.tsx`)

**Purpose:** ADT vs VIDES toggle. Controls which pipeline, API endpoints, and UI panels are active.

**Provides via `useSubmissionType()` hook:**
```typescript
{
  currentType: SubmissionType | null,
  availableTypes: SubmissionType[],
  typeCode: 'adt' | 'vides' | 'isp',
  isADT: boolean,
  isVIDES: boolean,
  setCurrentType: (t) => void,
}
```

**Behavior:**
- Fetches from `/api/submission-types?customer_id={id}` when customer changes
- Defaults to ADT if available, otherwise first type
- Fallback: if API fails or no types configured, synthesizes default ADT type with `builder_key: 'hl7_v28'`
- Pages like `/pending` and `/batches` conditionally render ADT or VIDES content based on `isADT`/`isVIDES`

**Database backing:** `customer_submission_types` table (migration 019) maps customers to their enabled submission types with `builder_key` for routing to the correct builder.

### Context Relationship

```
RoleContext → which customer (CSB) am I viewing?
  ↓
SubmissionTypeContext → which DBHDS submission path am I working in? (ADT, VIDES, ISP)
  ↓
Page renders accordingly
```

**Key distinctions:**
- **RoleContext** controls *visibility scope*. Xpio Health admins see all customers and can switch between them. Customer end users see only their own CSB's data and cannot switch.
- **SubmissionTypeContext** reflects DBHDS submission requirements, not customer preferences. All VA customers have the same submission types because DBHDS defines them for the state. The toggle selects which data path (ADT HL7, VIDES JSON, eventually ISP JSON) the user is working in.
- The `fairfax_csb` default is intentional — it becomes meaningful when multiple Virginia CSBs are onboarded, letting Xpio administrators switch between them.

### Customer Switching — DESIGN NOTE
When an Xpio administrator switches customers, there should be a **confirmation modal** that makes the change very obvious. End users never see this (they can't switch), but administrators need a clear indicator that the context is changing. This does not exist yet — future work item.

## Data Fetching Pattern

**Method:** Plain `fetch()` in `useEffect()` — no SWR, React Query, tRPC, or server components for data. This is intentional and should remain the pattern. It's the most vanilla approach (built-in browser API + built-in React, zero dependencies) and avoids compatibility surprises for AWS hosting. Do not introduce SWR, React Query, or similar libraries.

### Standard Pattern (with pagination)
```typescript
const [data, setData] = useState([]);
const [offset, setOffset] = useState(0);

useEffect(() => {
  let cancelled = false;
  const params = new URLSearchParams({
    limit: String(DEFAULT_LIMIT),
    offset: String(offset),
    sort_by: sort.sort_by,
    sort_dir: sort.sort_dir,
  });
  fetch(`/api/endpoint?${params}`)
    .then(res => res.json())
    .then(data => { if (!cancelled) setData(data); });
  return () => { cancelled = true; };
}, [offset, sort, filters]);
```

**Key conventions:**
- `cancelled` flag in cleanup to prevent state updates after unmount
- `URLSearchParams` for query string construction
- Pagination via `limit` + `offset` params
- Re-fetch triggered by dependency array changes (offset, sort, filters, customerId)

### Lookup Caching (`lib/hooks/use-lookups.ts`)

- `useLookup(tableName)` — fetches single code table
- `useLookups(tableNames[])` — batch fetch multiple tables
- **5-minute TTL** client-side cache per `agencyId:tableName` key
- `invalidateLookupCache()` for admin edits
- Calls `/api/lookups?agency_id=X&table=Y` (single) or `/api/lookups?agency_id=X` (all)

### Error Handling in Data Fetching

- Basic `try/catch` with `console.error()` — no user-facing error toasts from fetch failures
- Some pages set a local `error` state and render it inline
- DB-unavailable responses (from API returning `{ db_unavailable: true }`) handled gracefully with empty state UI

## No Global UI State

- Modal/drawer open states are **local** to each page component (`useState<boolean>`)
- No global notification/toast queue
- No routing state beyond URL
