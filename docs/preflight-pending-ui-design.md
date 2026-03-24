# Pre-flight Pending Records Interface — Design Document

**Author:** Keith (Xpio Health)
**Date:** March 2026
**For:** Thad Dickson — UI design for Pryzma SRE

---

## 1. Core Concept

A single-page table view at `/pending` (or `/pipeline/pending`) showing all HL7 messages currently in the hold pool. The **atomic unit in every row is one HL7 message** — all segments (MSH, EVN, PID, PV1, ZAA, DG1, IN1) travel together. You don't release half a PID segment. The message goes or it doesn't.

### Who Uses This

This interface is for the **select few staff responsible for data transmission maintenance**: Data Quality Staff and IT/Admin. General CSB clinical staff do not have access to the SRE. Everyone who has access to this page has full view/release/extend/flag capability.

---

## 2. Default View

Messages grouped by **client per day**, collapsed by default — since that's how they'll be submitted to DBHDS. Expanding a client/day group shows the individual messages.

```
┌──────────────────────────────────────────────────────────┐
│  Filter: [Status ▼] [Date Range] [Message Type ▼]       │
│  "Describe what you're looking for..." (optional AI)     │
├──────────────────────────────────────────────────────────┤
│  ▶ Smith, John (CSB-2024-001) — Mar 12, 2026 — 3 msgs  │
│  ▼ Davis, Maria (CSB-2024-042) — Mar 12, 2026 — 2 msgs │
│  ┌────────────────────────────────────────────────────┐  │
│  │ MSG ID    │ Type │ Status  │ Hold Until │ Actions  │  │
│  │ CTL-00451 │ A01  │ Holding │ Mar 19     │ [≡]      │  │
│  │ CTL-00452 │ A08  │ Holding │ Mar 19     │ [≡]      │  │
│  └────────────────────────────────────────────────────┘  │
│  ▶ Thompson, R. (CSB-2024-108) — Mar 13, 2026 — 1 msg  │
│  ...                                                     │
│  Page 1 of 47  [< 1 2 3 ... 47 >]                       │
└──────────────────────────────────────────────────────────┘
```

---

## 3. Per-Message Actions

Each message row has an action menu (`[≡]`) with three operations:

### Release Now

- **What happens:** Sets `hold_status = 'manually_released'`, record becomes eligible for next submission cycle
- **Confirmation:** "Release CTL-00451 (A01 for Smith, John)? This message will be included in the next submission batch."

### Extend Hold

- **What happens:** Resets `hold_until = NOW() + N days`, user picks N. Timer restarts from now.
- **Confirmation:** "Extend hold by how many days? [2] [5] [7] [Custom]"

### Flag for Review

- **What happens:** Sets `hold_status = 'flagged_for_review'`, creates a manual rejection entry, routes to NextGen via ACK pathway. This is effectively a manually-set ACK AE/AR — we're saying there is something at issue with the record and we need someone in the NextGen application to correct it.
- **Confirmation:** "Flag CTL-00451 for review? This will hold the message and notify NextGen that a correction is needed. Reason: [text input]"

### Release All in Group

Available at the client/day group level. Releases all messages for that patient on that day. Same confirmation pattern: "Release all 3 messages for Smith, John (Mar 12, 2026)?"

---

## 4. Table Columns

| Column | Source | Notes |
|--------|--------|-------|
| Message Control ID | `hl7_messages.control_id` | The unique HL7 message identifier |
| Patient / Consumer ID | `patients.last_name, first_name` / `consumer_id` | Primary identifier for staff |
| Message Type | A01, A03, A08 | From the message |
| Service Date | `record_date` from hold queue | The date of service, used for grouping |
| Hold Status | `submission_hold_queue.hold_status` | Holding, Released, Flagged, Document Pending |
| Hold Until | `submission_hold_queue.hold_until` | Countdown/date display |
| Validation | Passed / Warnings / Failed | From `validation_passed` + `validation_errors_json` |
| Document Gate | Locked / Pending | From `patient_encounter_documents` — is a locked doc present? |
| Entered Hold | `entered_hold_at` | When the record entered the pool |

---

## 5. Filters

| Filter | Options |
|--------|---------|
| Status | All, Holding, Released, Flagged for Review, Document Pending |
| Date Range | Service date range (defaults to last 14 days) |
| Message Type | A01, A03, A05, A08, All |
| Hold Expiring | Expiring today, within 2 days, within 7 days |
| Validation | Passed, Has Warnings, Failed |
| Document Gate | Locked (ready), Pending (waiting) |

---

## 6. Detail Drawer

Clicking a message row opens a **right-side drawer** showing the full message content — all segments rendered in readable form (not raw HL7). Staff can see exactly what will be submitted without leaving the page.

The drawer should display:
- **MSH** — Sender, receiver, message type, timestamp
- **EVN** — Event type, recorded timestamp
- **PID** — Full demographics: name, DOB, gender, SSN (masked), address, consumer ID
- **PV1** — Visit class, admission/discharge dates, attending provider
- **ZAA** — All behavioral health fields (rendered with descriptions, not just codes)
- **DG1** — Diagnosis codes with descriptions (repeating)
- **IN1** — Insurance information (repeating)
- **Validation results** — Any warnings or issues from preflight
- **Document status** — Whether a locked encounter document exists

---

## 7. Role-Based Access

The SRE is a pipeline management system, not a broad-access clinical tool. Access is restricted to transmission-responsible staff.

| Role | Can View | Can Release | Can Extend | Can Flag |
|------|----------|-------------|------------|----------|
| Data Quality Staff | Yes | Yes | Yes | Yes |
| IT/Admin | Yes | Yes | Yes | Yes |
| Compliance | Read-only | No | No | No |

General CSB Staff are **not included**. They do not have access to the SRE interface.

---

## 8. AI Search (Optional — Thad's Discretion)

A natural language input above the filters. Staff types something like:
- "show admissions for Smith from last week that are still holding"
- "all flagged records expiring today"
- "A08 updates for March 12"

The system translates the query to filter parameters using Claude via the existing `/api/ai/analyze` pattern:
1. Send the user's query plus the available filter schema to Claude
2. Claude returns structured filter parameters (status, date range, message type, patient name, etc.)
3. Apply the parameters to the table query

**This is optional.** The traditional filters cover all functional needs. The AI search is a convenience for high-volume scenarios where navigating dropdowns is slower than describing what you're looking for. Thad should decide whether to include this based on development priority and cost considerations.

### Implementation Pattern

```typescript
// POST /api/ai/pending-search
// Request: { query: "show admissions for Smith from last week that are still holding" }
// Claude response → structured filters:
{
  "filters": {
    "patient_name": "Smith",
    "message_type": "A01",
    "date_range": { "start": "2026-03-16", "end": "2026-03-22" },
    "status": "holding"
  }
}
// Apply to the same query the traditional filters use
```

---

## 9. Connection to ACK Routing (Task 3)

The **Flag for Review** action on this interface is the entry point for manual rejections. When a data quality staff member flags a message:

1. Message status → `flagged_for_review` in the hold queue
2. A manual rejection entry is created in `rejection_queue` (similar structure to ACK AE/AR from DBHDS)
3. That rejection routes to NextGen via the **same pathway** as DBHDS rejections
4. The record stays held until the NextGen SP detects the flag, the clinician corrects the data, and the corrected record flows back through extraction

This means the ACK routing pipeline (separate design document) needs to handle **two sources of rejection**:
- DBHDS ACK AE/AR responses (automated)
- Manual flags from this UI (staff-initiated)

Same pipeline, two entry points. The `rejection_queue` table should include a `source` column distinguishing `'dbhds_ack'` from `'manual_flag'`.

---

## 10. Technical Implementation Notes

### API Endpoint

```
GET  /api/pending              — List pending messages with filters
POST /api/pending/:id/release  — Release a single message
POST /api/pending/:id/extend   — Extend hold duration
POST /api/pending/:id/flag     — Flag for review (creates manual rejection)
POST /api/pending/group/release — Release all messages in a client/day group
```

### Database Query (Core)

```sql
SELECT
    shq.id,
    shq.hold_status,
    shq.hold_until,
    shq.entered_hold_at,
    shq.record_date,
    shq.message_type,
    shq.validation_passed,
    shq.validation_errors_json,
    p.consumer_id,
    p.last_name,
    p.first_name,
    hm.control_id,
    CASE
        WHEN ped.document_status = 'locked' THEN 'locked'
        ELSE 'pending'
    END AS document_gate
FROM submission_hold_queue shq
JOIN patients p ON p.id = shq.patient_id
LEFT JOIN hl7_messages hm ON hm.visit_id = shq.visit_id
LEFT JOIN patient_encounter_documents ped
    ON ped.visit_id = shq.visit_id
    AND ped.document_status = 'locked'
WHERE shq.customer_id = $1
  AND shq.hold_status NOT IN ('submitted')
ORDER BY p.last_name, p.first_name, shq.record_date, shq.message_type;
```

### Page Route

New Next.js page at `app/pending/page.tsx` using the existing `useRole()` context for customer scoping and the standard SRE layout.

### Dependencies

This UI depends on tables defined in the **Fairfax CSB Pipeline Requirements** document:
- `submission_hold_queue` — core data source for the pending list
- `patient_encounter_documents` — document gate column
- `pipeline_locks` — UI should show a banner when a lock is active ("Pipeline submission in progress — actions temporarily disabled")
