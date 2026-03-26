# Pryzma SRE — Implementation Guide (March 26, 2026 Session)

## Purpose
This document covers the patterns, components, and conventions established in the March 26 session. Use it as a reference when building new pages or modifying existing ones to maintain consistency.

---

## 1. Layout Architecture: Fixed Header/Footer

### What Changed
`app/layout.tsx` was restructured so the NavBar and FooterBar are always visible:

```tsx
<div className="flex flex-col h-screen overflow-hidden">
  <div className="shrink-0"><NavBar /></div>
  <main className="flex-1 overflow-y-auto">{children}</main>
  <div className="shrink-0"><FooterBar /></div>
</div>
```

### Why
The previous `min-h-screen` approach let the entire page scroll, pushing the footer below the viewport on long pages and scrolling the nav off-screen. The new pattern constrains the viewport and makes `<main>` the only scrollable region.

### Rules
- **Never add `overflow-hidden` to `<main>`** — it's the scroll container.
- **Never add `min-h-screen` or `h-screen` to individual pages** — the layout handles this.
- Pages should start with a container like `<div className="max-w-7xl mx-auto px-4 py-8">`.
- The footer's `mt-8` was removed since it's pinned — don't re-add spacing margins to fixed elements.

---

## 2. NavBar Dropdowns: The Overlay Pattern

### Component: `NavDropdown`
Located in `components/NavBar.tsx` (internal component, not exported separately).

```tsx
<NavDropdown label="Admin" icon={<Cog6ToothIcon />}>
  <NavDropdownItem href="/architecture">System Architecture</NavDropdownItem>
  <NavDropdownItem href="/api-docs">API Reference</NavDropdownItem>
</NavDropdown>
```

### How It Works
When a dropdown opens, it renders:
1. A **transparent overlay** (`fixed inset-0 z-[90]`) covering the entire viewport
2. The **dropdown menu** (`absolute z-[100]`) on top of the overlay

Clicking the overlay closes the dropdown. Clicking a menu item navigates normally.

### Why Not Simple z-index?
The nav buttons are sibling `<div className="relative">` elements in a flex row. When a dropdown extends beyond its parent button (which it always does — `w-48` dropdown vs ~100px button), the adjacent siblings' stacking contexts overlap the dropdown. Even `z-50` on the parent div doesn't fix it because flex siblings at the same DOM level compete for paint order.

The overlay pattern sidesteps this entirely — the overlay and menu use `position: fixed/absolute` with z-indices (90/100) that are above everything else in the page.

### Adding a New Dropdown
```tsx
<NavDropdown label="Reports" icon={<ChartBarIcon className="w-4 h-4" />}>
  <NavDropdownItem href="/reports/monthly">Monthly Summary</NavDropdownItem>
  <NavDropdownItem href="/reports/annual">Annual Report</NavDropdownItem>
</NavDropdown>
```

### Adding a New Item to an Existing Dropdown
Find the `NavDropdown` in NavBar.tsx and add a `NavDropdownItem`:
```tsx
<NavDropdownItem href="/new-page">New Page Label</NavDropdownItem>
```

---

## 3. PageHeader Component

### File: `components/PageHeader.tsx`

### Usage
```tsx
import PageHeader from '@/components/PageHeader';
import { ClockIcon } from '@heroicons/react/24/outline';

<PageHeader
  icon={<ClockIcon className="w-5 h-5" />}
  title="Pending Messages"
  subtitle="HL7 messages held 5 days before submission to Virginia DBHDS"
  actions={
    <>
      <button className="...">Hold Duration</button>
      <Link href="/" className="...">Back to Dashboard</Link>
    </>
  }
/>
```

### Props
| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `icon` | `ReactNode` | Yes | Heroicon element (24px outline style) |
| `title` | `string` | Yes | Page title |
| `subtitle` | `string` | No | Descriptive subtitle |
| `actions` | `ReactNode` | No | Right-aligned buttons/links |

### Design
- White card with brand-color left accent bar (1px wide, sourced from `useRole().brandColor`)
- `mb-6` bottom margin for spacing from page content
- No `overflow-hidden` (this was intentionally removed to avoid clipping dropdowns in the actions slot)

### Convention
All Operations pages (Pipeline, Pre-flight, Pending, Batches, Scheduler, Mirth) use PageHeader. Any new operational page should too.

---

## 4. Heroicons Convention

### Rule
All icons in the NavBar and PageHeader use **@heroicons/react** — never inline SVG paths.

### Import Pattern
```tsx
// Outline style (24px, used in nav and headers)
import { ClockIcon, Cog6ToothIcon } from '@heroicons/react/24/outline';

// Solid style (20px, used in badges/indicators)
import { CheckIcon } from '@heroicons/react/20/solid';
```

### Why
- Consistent visual style across the app
- Tree-shaking eliminates unused icons from the bundle
- Named imports make code reviews easier ("what icon is this?")
- Heroicons renders as `<svg>` in the browser — this is expected and correct

### Icon Sizing
- NavBar buttons: `w-4 h-4`
- PageHeader icon: `w-5 h-5`
- Stat card icons: `w-6 h-6`

---

## 5. ADT Message Type Color System

### Design Tokens (globals.css)
```css
--adt-admit:          #059669;   /* emerald-600 — A01 */
--adt-update:         #2563eb;   /* blue-600 — A08 */
--adt-discharge:      #0891b2;   /* cyan-600 — A03 */
--adt-preadmit:       #7c3aed;   /* violet-600 — A05 */
```

Each has `-light` (100 shade) and `-surface` (50 shade) variants.

### Tailwind Config (tailwind.config.ts)
```ts
'adt-admit':     { DEFAULT: "var(--adt-admit)", light: "...", surface: "..." },
'adt-update':    { DEFAULT: "var(--adt-update)", light: "...", surface: "..." },
// etc.
```

### Usage in Components
```tsx
// Tailwind classes
<span className="text-adt-admit">Admission</span>
<div className="bg-adt-update-surface">...</div>

// Dynamic via helper (Pending page)
const color = adtColor(record.message_type); // returns { text, bg, surface, label }
<span className={color.text}>{color.label}</span>
```

### Adding a New Message Type
1. Add `--adt-<name>`, `--adt-<name>-light`, `--adt-<name>-surface` in `globals.css`
2. Add `'adt-<name>'` entry in `tailwind.config.ts` colors
3. Add entry in `ADT_COLORS` map in `app/pending/page.tsx`
4. Optionally add to Dashboard stat cards in `app/page.tsx`

### Where Used
- **Dashboard** (`app/page.tsx`) — stat card icon backgrounds (`bg-adt-admit`, etc.)
- **Pending page** (`app/pending/page.tsx`) — group header labels, expanded row type text, drawer header

---

## 6. Document Gate Pattern

### How It Works
The `document_gate` field displayed in the Pending page UI is **not a database column**. It is computed in the API route (`app/api/pending/route.ts`) from two real columns:

```
document_locked_at (timestamp) is set    → 'present'      → green "Present" badge
document_required (bool) is true         → 'pending'      → red "Not Present" badge
document_required is false               → 'not_required'  → green "Present" badge
```

### UI Logic (app/pending/page.tsx)
```tsx
{record.document_gate === 'locked' || record.document_gate === 'present' || record.document_gate === 'not_required' ? (
  <StatusBadge status="passed" size="sm" label="Present" />
) : (
  <StatusBadge status="failed" size="sm" label="Not Present" />
)}
```

### Rationale
- "Not required" counts as "Present" because there's no blocking condition
- Always shows a badge (never empty/invisible) so staff can scan the column at a glance
- Uses standard success/danger colors for instant visual parsing

---

## 7. StatusBadge Component

### File: `components/ui/StatusBadge.tsx`

Maps status strings to semantic color badges. Supports all hold, validation, and document gate states.

```tsx
<StatusBadge status="holding" />        // amber "Holding"
<StatusBadge status="passed" />         // green "Passed"
<StatusBadge status="failed" />         // red "Failed"
<StatusBadge status="passed" label="Present" size="sm" />  // green with custom label
```

### Adding a New Status
Add to `statusStyles` (colors) and `statusLabels` (display text) in the component file.

---

## 8. Pending Page Architecture

### Data Flow
```
submission_hold_queue (DB)
    → GET /api/pending (route.ts)
        → maps patient_name, message_type_label, validation_status, document_gate
    → PendingPage (page.tsx)
        → groups by (consumer_id, record_date)
        → renders group headers with patient context
        → expanded rows with Msg ID + Type labels
        → detail drawer on click
```

### Hold Duration Modal
- Slider: 0–7 days
- 0 days shows amber warning ("no records will be held")
- Dynamic subtitle in PageHeader: "HL7 messages held X days before submission to {agency}"
- Currently client-side state only — save button closes modal but does not persist to DB yet

### Validation Errors in Drawer
When `validation_status === 'failed'`, an orange card appears at the top of the drawer showing all errors. This is intentionally the most prominent section — staff need to know what to fix.

Errors come from `validation_errors_json` (JSONB in submission_hold_queue), which is a snapshot taken at hold entry time.

### Seed Data Distribution
The `/api/admin/seed` endpoint creates 20 hold queue records with this mix:
- **40%** — document required + locked (Doc Gate: Present)
- **30%** — document required, not locked (Doc Gate: Not Present, status: awaiting_document)
- **20%** — document not required (Doc Gate: Present)
- **10%** — flagged for review

~40% of records have validation errors with realistic field/rule messages.

---

## 9. Brand Color System

### How It Works
Each customer has a `brand_color` in their `config_json` column:
- Fairfax CSB: `#173b52` (dark blue-gray)
- Assets Inc.: `#7a00df` (purple)

### Access
```tsx
const { brandColor } = useRole();
```

### Usage
- **Dashboard hero gradient:** `linear-gradient(to right, color-mix(in srgb, ${brandColor} 75%, white), ${brandColor})`
- **PageHeader accent bar:** `style={{ backgroundColor: brandColor }}`
- **NavBar customer button:** uses brand color background

### CSS Custom Property
`role-context.tsx` sets `--brand-color` on `document.documentElement` when the customer changes, so CSS can reference it too.

---

## 10. Dev Workflow

### Repository Locations
| Path | Purpose |
|------|---------|
| `C:\Users\keith\OneDrive\...\pryzma-sre-demo\.claude\worktrees\dazzling-cori` | Claude worktree (edits happen here) |
| `C:\Users\keith\GitHub\pryzma-sre-demo` | Dev server location (off OneDrive) |

### Why Two Locations?
OneDrive syncs thousands of small `.next` cache files during compilation, causing filesystem contention that hangs the Next.js dev server. The working copy at `C:\Users\keith\GitHub\` is outside OneDrive.

### Sync Workflow
After editing in the worktree:
```bash
cp worktree/app/page.tsx  keith-clone/app/page.tsx
```
HMR picks up the change automatically on the dev server.

### Git Workflow
1. Commit and push from worktree (`claude/dazzling-cori` branch)
2. Merge to master from the main repo directory
3. Push master to GitHub (auto-deploys to Railway)

---

## 11. API Reference Page Updates

### EHR Integration Section
Added to `/api-docs` under a new "EHR Integration" tab with full documentation for:

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/v1/extract` | POST | Receive patient records from NextGen |
| `/api/v1/submission-status` | GET | Delta status query (since timestamp) |
| `/api/v1/status/:consumerId/:visitNumber` | GET | Per-record status lookup |
| `/api/v1/health` | GET | API connectivity check |

Each includes request/response JSON examples, authentication details (X-API-Key header), and error code tables. This documentation directly supports the NextGen stored procedure (`usp_pryzma_dbhds_extract_push` / `usp_pryzma_results_query`) that will call these endpoints.

---

## 12. Checklist: Adding a New Operations Page

1. Create `app/new-page/page.tsx` with `'use client'`
2. Import `PageHeader` and a heroicon
3. Use `useRole()` for customer/agency context
4. Add PageHeader with icon, title, subtitle, and actions
5. Add a `NavDropdownItem` in the Operations dropdown in `NavBar.tsx`
6. Use semantic color tokens from `globals.css` (not raw Tailwind colors)
7. Use `StatusBadge` for any status display
8. Use ADT color tokens if showing message type information
9. Test with both Fairfax and Assets customers (brand colors differ)
