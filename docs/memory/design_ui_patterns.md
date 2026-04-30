---
name: UI Design Patterns & Conventions
description: Component library, styling system, color tokens, layout conventions, z-index layering — reference when building or modifying any UI
type: reference
---

## Component Library

All UI components are **custom-built with Tailwind** — no shadcn, MUI, Headless UI, or other UI library. Components live in `/components/ui/` and are re-exported from `/components/ui/index.ts`.

### Shared Components

| Component | File | Purpose |
|-----------|------|---------|
| `Button` | `components/ui/Button.tsx` | 6 variants (primary/success/danger/warning/neutral/ghost/outline), 3 sizes (sm/md/lg) |
| `Card` | `components/ui/Card.tsx` | Panel wrapper with optional title |
| `StatusBadge` | `components/ui/StatusBadge.tsx` | Pill badge with auto-labeled states (holding/passed/failed/awaiting_document, etc.) |
| `InteractionModal` | `components/ui/InteractionModal.tsx` | Centered modal — confirmations, input forms. Escape/outside-click close. Error display in body. |
| `Drawer` | `components/ui/Drawer.tsx` | Right-slide panel for detail views (width: md/lg). Escape/outside-click close. Prevents body scroll. |
| `Pagination` | `components/ui/Pagination.tsx` | Offset-based (First/Prev/Next/Last). Shows "X–Y of Z". |
| `SearchInput` | `components/ui/SearchInput.tsx` | Multi-token AND matching with clear button |
| `AlertBanner` | `components/ui/AlertBanner.tsx` | Dismissible inline notification (warning/info/danger). Optional action slot. |
| `PageHeader` | `components/ui/PageHeader.tsx` | Page title bar with brand color accent, icon, subtitle, back-link, and actions slot |

### Component Conventions

- **No toast library** — notifications are inline `AlertBanner` components at page top, not floating toasts
- **Modals** — Collect specific data and **block** the user from proceeding until addressed (even if dismissed). Modals are NOT for reviewing information — they demand a decision or input.
- **Drawers** — For reviewing a specific data element group (e.g., an HL7 message, a patient record). Include action buttons so the user can act on that group of data directly from the drawer.
- **Icons** — Lucide React (`lucide-react`) is the primary icon library; `@heroicons/react` also installed
- **No HOC/render-prop patterns** — components use `children` and named slots (e.g., `actions` prop on PageHeader)
- **Local state for UI** — modal/drawer open state is local to each page, not in context

## Layout Structure

```
RootLayout (app/layout.tsx)
  └─ Providers (RoleProvider + SubmissionTypeProvider)
     └─ LayoutShell (components/LayoutShell.tsx)
        ├─ NavBar (global navigation, dark blue gradient)
        ├─ main (flex-1, overflow-y-auto) ← page children
        └─ FooterBar (version/agency info)
```

- All pages are **client components** (`'use client'`) except root layout
- `/nextgen-sim` route bypasses LayoutShell chrome entirely (has its own blue NextGen header)

### NavBar Design

- **Menu buttons with dropdown menus** — NavBar contains button groups that open dropdown menus (a common control pattern). Each `NavDropdown` manages its own open/close state with a full-viewport overlay for stacking context.
- **Color intent:** NavBar colors should correspond to the centrally defined semantic colors for SRE functions (errors, warnings, admin, etc.). The NavBar itself should be stable once set.
- **Dropdown menu item colors — DESIGN NOTE:** Currently some dropdown menu items have individual colors, but this is busy/distracting and doesn't convey functional meaning. Future cleanup: dropdown items should NOT have per-item colors. Keep colors at the NavBar button/category level to indicate function, not inside the dropdown lists.

## Styling System

### Approach
- **Tailwind CSS v3.4.1** with CSS custom properties (design tokens) in `globals.css`
- **No CSS modules, styled-components, or CSS-in-JS**
- Tailwind config (`tailwind.config.ts`) maps CSS vars to Tailwind utility classes
- **Light theme only** — no dark mode, no `prefers-color-scheme`, no theme switcher

### Color Token System (globals.css)

**Semantic tokens:**
- Surface: `--surface` (white), background: `--background` (gray-50)
- Text hierarchy: `--text-primary` (gray-900), `--text-secondary` (gray-500), `--text-muted`
- Borders: `--border-color` (gray-200)

**Action tokens:**
- `--primary` (blue), `--success` (green), `--danger` (red), `--warning` (amber), `--info` (sky), `--accent` (purple)

**ADT message type colors** (used on pending/batches pages):
- `--adt-admit` (A01, emerald)
- `--adt-update` (A08, blue)
- `--adt-discharge` (A03, cyan)
- `--adt-preadmit` (A05, violet)

**Brand color per customer:**
- `--customer-color` set dynamically from `RoleContext.brandColor`
- Sourced from `currentCustomer.config_json.brand_color`, defaults to `#1E40AF` (blue-600)
- Applied via inline `style={{ borderColor: brandColor }}` on PageHeader left border

### Tailwind Safelist
Dynamic classes that can't be detected by Tailwind's scanner are safelisted in `tailwind.config.ts` — includes NavBar dropdown menu colors (orange/amber/blue/purple/indigo).

## Z-Index Layering

| Layer | z-index | Component |
|-------|---------|-----------|
| Overlay backdrop | z-40 | Drawer, InteractionModal |
| Panel / Modal | z-50 | Drawer panel, Modal dialog |
| NavBar dropdown | Full-viewport overlay to manage stacking context |

## Table/List Patterns

### Server-Side Grouping (Pending Page)
- API returns pre-grouped rows (one per patient) with aggregate stats
- Individual messages fetched on demand when group is expanded
- Keeps initial load fast

### Sortable Column Headers
- Click to sort; Shift+click for secondary (tiebreaker) sort
- Visual indicators: ▲/▼ arrow on active column, "2" badge on secondary

### Row Expansion + Detail Drawer
- Click patient group → expand inline to show child messages
- Click individual message → Drawer slides in from right

### Left-Border Status Indicators
- 4px left border with color coding: green (ok), blue (ready), amber (warnings), red (errors)
- Applied to both group rows and child message rows
- Tinted background for expanded detail area

## Form Patterns

### Admission Form (app/admission/page.tsx) — LIKELY TO BE DISCARDED
- **8-tab layout** (Patient, Visit, Substance Primary, Substance 2nd/3rd, Clinical, Assessments, Diagnosis, Insurance)
- **Plain React state** — `useState<FormData>` with `handleChange(field, value)` pattern
- **No react-hook-form or zod** — these are in package.json but unused anywhere in the codebase (kept for future form work)
- Dynamic array fields for diagnoses and insurances (add/remove buttons)
- Code table dropdowns loaded via `useLookups()` hook
- **Design note:** Admissions come from the EHR (NextGen), not the SRE. Adding admissions is a clinical function, not a data management function. This page may be removed in the future since the SRE's role is to receive, validate, and submit — not to originate clinical data.

### Code Table Dropdowns
- All use `useLookup(tableName)` which calls `/api/lookups?agency_id=X&table=Y`
- 5-minute client-side TTL cache per agency ID
- Values are coded (e.g., "01A" = Male), not plain text
