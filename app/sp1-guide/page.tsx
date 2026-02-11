'use client';

import { useState } from "react";

const sections = [
  {
    id: "overview",
    title: "The Big Picture",
    icon: "\u{1F3D7}\uFE0F",
  },
  {
    id: "split",
    title: "Who Gets What Data",
    icon: "\u{1F500}",
  },
  {
    id: "sp1",
    title: "What SP1 Does",
    icon: "\u2699\uFE0F",
  },
  {
    id: "events",
    title: "The 5 Events",
    icon: "\u{1F3AF}",
  },
  {
    id: "flow",
    title: "Data Flow Timeline",
    icon: "\u23F1\uFE0F",
  },
  {
    id: "tables",
    title: "Keith's Tables",
    icon: "\u{1F5C4}\uFE0F",
  },
];

const eventData = [
  {
    type: "A01",
    name: "New Admission",
    color: "#22c55e",
    zaa21: "A (Add)",
    trigger: "Patient enrolled in reportable program + encounter locked/signed",
    guard: "No prior accepted A01 for this enrollment, nothing in flight",
    desc: "First time DBHDS hears about this patient+enrollment.",
  },
  {
    type: "A08",
    name: "Update",
    color: "#3b82f6",
    zaa21: "C (Change)",
    trigger: "Any data changed (demographics, dx, UDFs, insurance, procedures)",
    guard: "A01 must already be accepted (AA). Enrollment still open.",
    desc: "Full snapshot replacement \u2014 DBHDS overwrites their entire record with what you send.",
  },
  {
    type: "A03",
    name: "Discharge",
    color: "#f59e0b",
    zaa21: "C (Change)",
    trigger: "Enrollment close_date set + encounter locked",
    guard: "A01 must already be accepted (AA). No prior accepted A03.",
    desc: "Patient left the program. Can't send this until A01 was accepted.",
  },
  {
    type: "Retry",
    name: "Fix & Resend",
    color: "#a855f7",
    zaa21: "Same as rejected",
    trigger: "Staff fixed data in NextGen after DBHDS rejected (AR/AE)",
    guard: "modify_timestamp > last submitted_at",
    desc: "Re-extract using the SAME message type that was rejected.",
  },
  {
    type: "SKIP",
    name: "No-Op",
    color: "#6b7280",
    zaa21: "\u2014",
    trigger: "Encounter not locked, program not reportable, or already in flight",
    guard: "Don't extract. Leave it alone.",
    desc: "SP1 sees it but intentionally ignores it. Next run will re-evaluate.",
  },
];

const tableSchemas = [
  {
    name: "sre_staging",
    purpose: "SP1 writes here. Wrapper reads & POSTs to Pryzma.",
    key_columns: [
      { col: "determined_msg_type", note: "A01 / A08 / A03 \u2014 SP1 decides" },
      { col: "consumer_id", note: "Patient ID (max 10 chars)" },
      { col: "enrollment_id", note: "Maps to visit_number in API" },
      { col: "zaa_* (52 fields)", note: "All behavioral health UDF fields" },
      { col: "zbb_* (16 fields)", note: "Preadmission screening (optional)" },
      { col: "processing_status", note: "pending \u2192 picked_up \u2192 processed / error" },
    ],
  },
  {
    name: "sre_submission_status",
    purpose: "Wrapper writes here after polling Pryzma. SP1 reads on next run.",
    key_columns: [
      { col: "consumer_id + enrollment_id", note: "Compound key" },
      { col: "message_type", note: "A01 / A08 / A03" },
      { col: "ack_code", note: "AA=accepted, AE=warnings, AR=rejected, NULL=pending" },
      { col: "ack_text", note: "DBHDS rejection reason" },
      { col: "submitted_at", note: "When Pryzma sent to DBHDS" },
    ],
  },
  {
    name: "sp1_run_log",
    purpose: "Audit trail. Every SP1 execution logged here.",
    key_columns: [
      { col: "run_id", note: "GUID or timestamp-based" },
      { col: "a01/a03/a08_extracted", note: "Counts per message type" },
      { col: "skipped_*", note: "Why records were skipped" },
      { col: "status", note: "running \u2192 completed / failed" },
    ],
  },
  {
    name: "nextgen_to_dbhds_program_map",
    purpose: "Which NextGen programs report to DBHDS and what code they map to.",
    key_columns: [
      { col: "nextgen_program_id", note: "NextGen's internal ID" },
      { col: "dbhds_client_tran_type", note: "M, MHI, A, MAT, DAP, etc." },
      { col: "reportable", note: "BIT \u2014 is this program reportable?" },
    ],
  },
];

const thStyle: React.CSSProperties = {
  padding: "10px 14px",
  textAlign: "left" as const,
  fontSize: 11,
  fontWeight: 600,
  color: "#94a3b8",
  textTransform: "uppercase" as const,
  letterSpacing: 0.5,
};

const tdStyle: React.CSSProperties = {
  padding: "10px 14px",
  fontSize: 13,
  color: "#cbd5e1",
};

export default function SP1Explainer() {
  const [activeSection, setActiveSection] = useState("overview");
  const [expandedEvent, setExpandedEvent] = useState<string | null>(null);

  return (
    <div style={{
      fontFamily: "'IBM Plex Sans', 'SF Pro Text', -apple-system, sans-serif",
      background: "#0c0f1a",
      color: "#e2e8f0",
      minHeight: "100vh",
      padding: 0,
    }}>
      {/* Header */}
      <div style={{
        background: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%)",
        borderBottom: "1px solid #334155",
        padding: "28px 32px 20px",
      }}>
        <div style={{ maxWidth: 960, margin: "0 auto" }}>
          <div style={{ fontSize: 11, letterSpacing: 2.5, color: "#818cf8", textTransform: "uppercase" as const, marginBottom: 8, fontWeight: 600 }}>
            Pryzma SRE \u00D7 NextGen Integration
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, color: "#f1f5f9", lineHeight: 1.2 }}>
            Keith&apos;s SP1 Architecture Guide
          </h1>
          <p style={{ margin: "8px 0 0", fontSize: 14, color: "#94a3b8", lineHeight: 1.5 }}>
            What the API handles, what SP1 handles, and how they connect. CSB 23A &middot; Fairfax-Falls Church &middot; DBHDS V2.1
          </p>
        </div>
      </div>

      {/* Nav */}
      <div style={{
        background: "#111827",
        borderBottom: "1px solid #1e293b",
        padding: "0 32px",
        position: "sticky",
        top: 0,
        zIndex: 10,
      }}>
        <div style={{
          maxWidth: 960,
          margin: "0 auto",
          display: "flex",
          gap: 0,
          overflowX: "auto",
        }}>
          {sections.map((s) => (
            <button
              key={s.id}
              onClick={() => setActiveSection(s.id)}
              style={{
                background: "none",
                border: "none",
                borderBottom: activeSection === s.id ? "2px solid #818cf8" : "2px solid transparent",
                color: activeSection === s.id ? "#e2e8f0" : "#64748b",
                padding: "12px 16px",
                fontSize: 13,
                fontWeight: activeSection === s.id ? 600 : 400,
                cursor: "pointer",
                whiteSpace: "nowrap",
                transition: "all 0.15s",
              }}
            >
              <span style={{ marginRight: 6 }}>{s.icon}</span>
              {s.title}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "28px 32px 60px" }}>

        {/* OVERVIEW */}
        {activeSection === "overview" && (
          <div>
            <SectionHeader title="The Big Picture" subtitle="Pryzma is a hybrid system \u2014 two data paths merge into one HL7 message." />

            <CalloutBox color="#818cf8" title="The Core Idea">
              DBHDS requires a full HL7 v2.8 message with demographics, diagnoses, insurance, procedures, AND custom behavioral health fields (ZAA/ZBB). Pryzma pulls ~70% of that data directly from the NextGen Enterprise API. But the ZAA and ZBB fields live in NextGen UDF tables that the API doesn&apos;t expose. That&apos;s what SP1 extracts.
            </CalloutBox>

            <div style={{ marginTop: 24 }}>
              <FlowDiagram />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 24 }}>
              <InfoCard
                color="#22c55e"
                title="Pryzma Pulls via API"
                items={[
                  "Demographics (PID) \u2014 name, DOB, SSN, address, race, gender",
                  "Encounters (PV1) \u2014 visit data, admission dates",
                  "Diagnoses (DG1) \u2014 ICD-10 codes",
                  "Procedures (PR1) \u2014 CPT codes",
                  "Insurance (IN1) \u2014 payer info, eligibility",
                  "Social history, screening tools",
                ]}
              />
              <InfoCard
                color="#f59e0b"
                title="SP1 Extracts from UDFs"
                items={[
                  "ZAA fields (52) \u2014 behavioral health custom data",
                  "ZBB fields (16) \u2014 preadmission screening (optional)",
                  "Event type \u2014 A01, A08, or A03",
                  "ZAA.21 \u2014 system transaction type (A/C/D)",
                  "ZAA.22 \u2014 DBHDS program code (MHI, DAP, etc.)",
                  "Program enrollment mapping",
                ]}
              />
            </div>

            <CalloutBox color="#f59e0b" title="Key Point for Keith" style={{ marginTop: 20 }}>
              SP1 does NOT extract demographics, diagnoses, procedures, or insurance. Pryzma gets all of that from the Enterprise API. SP1&apos;s job is the custom UDF fields + deciding what kind of message to send.
            </CalloutBox>
          </div>
        )}

        {/* SPLIT */}
        {activeSection === "split" && (
          <div>
            <SectionHeader title="Who Gets What Data" subtitle="Every DBHDS segment has exactly one source of truth." />

            <div style={{
              background: "#1e293b",
              borderRadius: 10,
              overflow: "hidden",
              border: "1px solid #334155",
            }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#0f172a" }}>
                    <th style={thStyle}>HL7 Segment</th>
                    <th style={thStyle}>What It Contains</th>
                    <th style={thStyle}>Source</th>
                    <th style={thStyle}>How</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["MSH", "Message Header", "Pryzma", "Auto-generated during HL7 build"],
                    ["EVN", "Event Info", "Pryzma", "Timestamp + operator from API"],
                    ["PID", "Demographics", "Enterprise API", "GET /persons/{id}"],
                    ["PV1", "Visit/Enrollment", "Enterprise API", "GET /chart/encounters"],
                    ["DG1", "Diagnoses", "Enterprise API", "GET /chart/diagnoses"],
                    ["PR1", "Procedures", "Enterprise API", "GET /chart/procedures"],
                    ["IN1", "Insurance", "Enterprise API", "GET /persons/{id}/chart/insurances"],
                    ["ZAA", "Behavioral Health (52 fields)", "SP1 \u2192", "UDF tables \u2192 staging \u2192 wrapper \u2192 POST"],
                    ["ZBB", "Preadmission (16 fields)", "SP1 \u2192", "UDF tables \u2192 staging \u2192 wrapper \u2192 POST"],
                  ].map(([seg, what, source, how], i) => {
                    const isSP1 = source.includes("SP1");
                    const isAPI = source.includes("API");
                    return (
                      <tr key={i} style={{
                        borderTop: "1px solid #334155",
                        background: isSP1 ? "rgba(245, 158, 11, 0.06)" : "transparent",
                      }}>
                        <td style={{ ...tdStyle, fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600, color: isSP1 ? "#f59e0b" : isAPI ? "#22c55e" : "#818cf8" }}>{seg}</td>
                        <td style={tdStyle}>{what}</td>
                        <td style={tdStyle}>
                          <span style={{
                            display: "inline-block",
                            padding: "2px 8px",
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 600,
                            background: isSP1 ? "rgba(245,158,11,0.15)" : isAPI ? "rgba(34,197,94,0.15)" : "rgba(129,140,248,0.15)",
                            color: isSP1 ? "#f59e0b" : isAPI ? "#22c55e" : "#818cf8",
                          }}>
                            {source}
                          </span>
                        </td>
                        <td style={{ ...tdStyle, fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, color: "#94a3b8" }}>{how}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <CalloutBox color="#22c55e" title="The Merge" style={{ marginTop: 20 }}>
              When the wrapper POSTs SP1&apos;s ZAA/ZBB data to Pryzma, Pryzma looks up that consumer_id, pulls the latest demographics/dx/procedures/insurance from the Enterprise API, merges everything into one complete record, validates all 71 DBHDS rules, and builds the HL7 message. Keith never has to worry about PID, DG1, PR1, or IN1 segments.
            </CalloutBox>
          </div>
        )}

        {/* SP1 */}
        {activeSection === "sp1" && (
          <div>
            <SectionHeader title="What SP1 Does" subtitle="The stored procedure runs 2x/day on Fairfax's NextGen SQL Server." />

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {[
                {
                  step: 1,
                  title: "Read sre_submission_status",
                  detail: "Check what's already been submitted and what DBHDS said back. This is the feedback loop \u2014 the wrapper wrote ACK results here after polling Pryzma.",
                  code: `-- Get latest status per enrollment\n;WITH latest AS (\n  SELECT *, ROW_NUMBER() OVER (\n    PARTITION BY consumer_id, enrollment_id\n    ORDER BY submitted_at DESC\n  ) AS rn\n  FROM sre_submission_status\n)\nSELECT * FROM latest WHERE rn = 1`,
                },
                {
                  step: 2,
                  title: "Find reportable enrollments with changes",
                  detail: "Scan enrollment + encounter + UDF tables for records where: program is reportable, encounter is locked/signed, and something changed since last run.",
                  code: `WHERE enrollment.program_code IN (\n    SELECT nextgen_program_id \n    FROM nextgen_to_dbhds_program_map \n    WHERE reportable = 1\n  )\n  AND encounter.signoff_date IS NOT NULL\n  AND encounter.void_flag = 0\n  AND (modify_timestamp > @last_extract)`,
                },
                {
                  step: 3,
                  title: "Determine event type for each enrollment",
                  detail: "Cross-reference the submission status to decide: Is this a new A01? An update A08? A discharge A03? A retry? Or should we skip it?",
                  code: `-- No prior A01 accepted? \u2192 A01 (new admission)\n-- A01 accepted + enrollment closed? \u2192 A03 (discharge)\n-- A01 accepted + data changed + still open? \u2192 A08 (update)\n-- Prior rejection + data fixed? \u2192 Retry same type\n-- Encounter not locked / in flight? \u2192 SKIP`,
                },
                {
                  step: 4,
                  title: "Extract ZAA + ZBB fields from UDF tables",
                  detail: "Pull all 52 ZAA fields and 16 ZBB fields from NextGen's custom UDF tables. These are behavioral health and preadmission screening fields that the Enterprise API can't see.",
                  code: `-- Join UDF tables to get ZAA/ZBB values\nSELECT \n  udf_zaa.type_of_residence,    -- ZAA.1\n  udf_zaa.school_attendance,     -- ZAA.2\n  ... (52 ZAA fields total)\n  udf_zbb.screening_date,        -- ZBB.1\n  ... (16 ZBB fields total)\nFROM udf_behavioral_health udf_zaa\nLEFT JOIN udf_preadmission udf_zbb ...`,
                },
                {
                  step: 5,
                  title: "Set ZAA.21 + ZAA.22",
                  detail: "ZAA.21 = system transaction type (A/C/D) based on the event. ZAA.22 = DBHDS program code from the mapping table.",
                  code: `-- ZAA.21: 'A' for A01, 'C' for A08/A03, 'D' for void\n-- ZAA.22: Look up in nextgen_to_dbhds_program_map\nSET zaa_system_transaction_type = CASE\n  WHEN @msg_type = 'A01' THEN 'A'\n  WHEN @is_void = 1 THEN 'D'\n  ELSE 'C'\nEND`,
                },
                {
                  step: 6,
                  title: "Write to sre_staging",
                  detail: "Insert the extracted record into the local staging table with processing_status = 'pending'. The wrapper script picks it up from here.",
                  code: `INSERT INTO sre_staging (\n  extraction_run_id, determined_msg_type,\n  consumer_id, enrollment_id,\n  zaa_type_of_residence, zaa_school_attendance,\n  ... all ZAA/ZBB fields ...\n  processing_status\n) VALUES (\n  @run_id, @msg_type,\n  @consumer_id, @enrollment_id,\n  @val1, @val2, ... 'pending'\n)`,
                },
                {
                  step: 7,
                  title: "Log the run",
                  detail: "Write a summary to sp1_run_log: how many A01s, A08s, A03s extracted, how many skipped and why.",
                  code: `UPDATE sp1_run_log SET\n  completed_at = GETDATE(),\n  a01_extracted = @a01_count,\n  a08_extracted = @a08_count,\n  a03_extracted = @a03_count,\n  skipped_unlocked = @skip_unlocked,\n  skipped_in_flight = @skip_inflight,\n  status = 'completed'\nWHERE run_id = @run_id`,
                },
              ].map((s) => (
                <div key={s.step} style={{
                  background: "#1e293b",
                  borderRadius: 10,
                  border: "1px solid #334155",
                  padding: "18px 20px",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
                    <div style={{
                      width: 28, height: 28, borderRadius: "50%",
                      background: "linear-gradient(135deg, #818cf8, #6366f1)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 13, fontWeight: 700, color: "#fff", flexShrink: 0,
                    }}>{s.step}</div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: "#f1f5f9" }}>{s.title}</div>
                  </div>
                  <p style={{ margin: "0 0 12px 40px", fontSize: 13, color: "#94a3b8", lineHeight: 1.6 }}>{s.detail}</p>
                  <pre style={{
                    margin: "0 0 0 40px",
                    background: "#0f172a",
                    border: "1px solid #1e293b",
                    borderRadius: 6,
                    padding: "12px 14px",
                    fontSize: 11.5,
                    lineHeight: 1.5,
                    color: "#a5b4fc",
                    overflowX: "auto",
                    fontFamily: "'IBM Plex Mono', 'SF Mono', monospace",
                  }}>{s.code}</pre>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* EVENTS */}
        {activeSection === "events" && (
          <div>
            <SectionHeader title="The 5 Events SP1 Detects" subtitle="SP1 owns event detection because it has direct SQL access to enrollment status + submission history." />

            <CalloutBox color="#ef4444" title="\u26A0\uFE0F The #1 Rule">
              A01 MUST be accepted by DBHDS before you can send an A08 or A03. DBHDS uses Consumer ID + Enrollment ID to find the record &mdash; if they don&apos;t have it yet (no accepted A01), they&apos;ll reject everything else.
            </CalloutBox>

            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 20 }}>
              {eventData.map((evt) => (
                <div
                  key={evt.type}
                  onClick={() => setExpandedEvent(expandedEvent === evt.type ? null : evt.type)}
                  style={{
                    background: "#1e293b",
                    borderRadius: 10,
                    border: `1px solid ${expandedEvent === evt.type ? evt.color + "66" : "#334155"}`,
                    padding: "16px 20px",
                    cursor: "pointer",
                    transition: "border-color 0.15s",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: 14, fontWeight: 700,
                      color: evt.color,
                      background: evt.color + "18",
                      padding: "3px 10px",
                      borderRadius: 5,
                    }}>{evt.type}</span>
                    <span style={{ fontSize: 15, fontWeight: 600, color: "#f1f5f9" }}>{evt.name}</span>
                    <span style={{ marginLeft: "auto", fontSize: 12, color: "#64748b" }}>
                      ZAA.21 = {evt.zaa21}
                    </span>
                    <span style={{ fontSize: 12, color: "#475569" }}>{expandedEvent === evt.type ? "\u25B2" : "\u25BC"}</span>
                  </div>
                  {expandedEvent === evt.type && (
                    <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid #334155" }}>
                      <div style={{ fontSize: 13, color: "#cbd5e1", marginBottom: 10, lineHeight: 1.6 }}>{evt.desc}</div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                        <div>
                          <div style={{ fontSize: 11, color: "#64748b", textTransform: "uppercase" as const, letterSpacing: 1, marginBottom: 4 }}>Trigger</div>
                          <div style={{ fontSize: 12.5, color: "#94a3b8", lineHeight: 1.5 }}>{evt.trigger}</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 11, color: "#64748b", textTransform: "uppercase" as const, letterSpacing: 1, marginBottom: 4 }}>Guard Condition</div>
                          <div style={{ fontSize: 12.5, color: "#94a3b8", lineHeight: 1.5 }}>{evt.guard}</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{
              marginTop: 24,
              background: "#1e293b",
              borderRadius: 10,
              border: "1px solid #334155",
              padding: "18px 20px",
            }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: "#f1f5f9", marginBottom: 12 }}>Decision Matrix &mdash; What SP1 Does Based on Current Status</div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead>
                  <tr style={{ background: "#0f172a" }}>
                    <th style={thStyle}>Status in sre_submission_status</th>
                    <th style={thStyle}>What Happened</th>
                    <th style={thStyle}>SP1 Action</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["No row exists", "Brand new enrollment", "Extract as A01"],
                    ["A01, ack_code = NULL", "A01 sent, waiting", "SKIP \u2014 don't re-extract"],
                    ["A01, ack_code = AA", "A01 accepted \u2713", "Eligible for A08 or A03"],
                    ["A01, ack_code = AR", "A01 rejected \u2717", "Re-extract as A01 only if data fixed"],
                    ["A01, ack_code = AE", "Accepted w/ warnings", "Treat as accepted \u2192 eligible"],
                    ["A08, ack_code = AR", "Update rejected", "Re-extract as A08 if data fixed"],
                    ["A03, ack_code = AR", "Discharge rejected", "Re-extract as A03 if data fixed"],
                  ].map(([status, what, action], i) => (
                    <tr key={i} style={{ borderTop: "1px solid #334155" }}>
                      <td style={{ ...tdStyle, fontFamily: "'IBM Plex Mono', monospace", fontSize: 11.5, color: "#a5b4fc" }}>{status}</td>
                      <td style={tdStyle}>{what}</td>
                      <td style={{ ...tdStyle, fontWeight: 600, color: action.includes("SKIP") ? "#6b7280" : action.includes("A01") ? "#22c55e" : "#3b82f6" }}>{action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* FLOW */}
        {activeSection === "flow" && (
          <div>
            <SectionHeader title="Data Flow Timeline" subtitle="What happens in a single cycle (runs 2x/day at 10:30am and 2:30pm ET)." />

            <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
              {[
                { time: "10:30 AM", actor: "SP1", side: "NextGen", label: "SP1 runs on Fairfax SQL Server", detail: "Reads submission_status \u2192 scans enrollments \u2192 detects events \u2192 extracts ZAA/ZBB \u2192 writes to sre_staging", color: "#f59e0b" },
                { time: "10:31 AM", actor: "Wrapper", side: "NextGen", label: "Wrapper script runs immediately after", detail: "Checks SRE health \u2192 reads sre_staging \u2192 POSTs ZAA/ZBB + event type to Pryzma \u2192 logs preflight results", color: "#a855f7" },
                { time: "10:31 AM", actor: "Pryzma", side: "AWS", label: "Pryzma receives the POST", detail: "Looks up consumer_id \u2192 pulls demographics/dx/procedures/insurance from Enterprise API \u2192 merges with ZAA/ZBB \u2192 validates 71 rules \u2192 queues for submission", color: "#22c55e" },
                { time: "10:32 AM", actor: "Wrapper", side: "NextGen", label: "Wrapper polls for previous ACKs", detail: "GET /api/v1/status?since=<last_poll> \u2192 writes ACK results to local sre_submission_status \u2192 SP1 reads these next run", color: "#a855f7" },
                { time: "3:00 PM", actor: "Pryzma", side: "AWS", label: "Pryzma submits to DBHDS", detail: "Builds HL7 v2.8 messages \u2192 submits batch to DBHDS \u2192 processes ACK responses \u2192 status available via API", color: "#22c55e" },
                { time: "Next Run", actor: "SP1", side: "NextGen", label: "SP1 reads updated statuses", detail: "Checks sre_submission_status for new ACKs \u2192 knows which A01s were accepted \u2192 can now send A08s/A03s for those enrollments", color: "#f59e0b" },
              ].map((step, i) => (
                <div key={i} style={{ display: "flex", gap: 16, position: "relative" }}>
                  <div style={{ width: 80, textAlign: "right" as const, paddingTop: 16, fontSize: 11, color: "#64748b", fontFamily: "'IBM Plex Mono', monospace", flexShrink: 0 }}>
                    {step.time}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }}>
                    <div style={{
                      width: 12, height: 12, borderRadius: "50%",
                      background: step.color, marginTop: 18, zIndex: 1,
                      boxShadow: `0 0 8px ${step.color}44`,
                    }} />
                    {i < 5 && <div style={{ width: 2, flex: 1, background: "#334155" }} />}
                  </div>
                  <div style={{
                    flex: 1,
                    background: "#1e293b",
                    borderRadius: 8,
                    border: "1px solid #334155",
                    padding: "14px 16px",
                    margin: "8px 0",
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <span style={{
                        fontSize: 10, fontWeight: 700, textTransform: "uppercase" as const, letterSpacing: 1,
                        color: step.color, background: step.color + "18", padding: "1px 6px", borderRadius: 3,
                      }}>{step.actor}</span>
                      <span style={{ fontSize: 10, color: "#475569" }}>{step.side}</span>
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: "#f1f5f9", marginBottom: 4 }}>{step.label}</div>
                    <div style={{ fontSize: 12.5, color: "#94a3b8", lineHeight: 1.5 }}>{step.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TABLES */}
        {activeSection === "tables" && (
          <div>
            <SectionHeader title="Keith's Tables" subtitle="Four tables that live on Fairfax's NextGen SQL Server. Keith creates and maintains all of these." />

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {tableSchemas.map((t) => (
                <div key={t.name} style={{
                  background: "#1e293b",
                  borderRadius: 10,
                  border: "1px solid #334155",
                  overflow: "hidden",
                }}>
                  <div style={{
                    padding: "14px 20px",
                    borderBottom: "1px solid #334155",
                    display: "flex", alignItems: "center", gap: 12,
                  }}>
                    <span style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: 14, fontWeight: 700, color: "#818cf8",
                    }}>{t.name}</span>
                    <span style={{ fontSize: 12.5, color: "#94a3b8" }}>{t.purpose}</span>
                  </div>
                  <div style={{ padding: "4px 0" }}>
                    {t.key_columns.map((c, i) => (
                      <div key={i} style={{
                        display: "flex", alignItems: "center", gap: 12,
                        padding: "8px 20px",
                        borderTop: i > 0 ? "1px solid #1e293b" : "none",
                      }}>
                        <span style={{
                          fontFamily: "'IBM Plex Mono', monospace",
                          fontSize: 12, color: "#a5b4fc", minWidth: 220,
                        }}>{c.col}</span>
                        <span style={{ fontSize: 12.5, color: "#94a3b8" }}>{c.note}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <CalloutBox color="#818cf8" title="Compound Key \u2014 Everything Revolves Around This" style={{ marginTop: 20 }}>
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 13 }}>
                Consumer ID (PID.2.1) + Enrollment ID (PV1.19)
              </span>
              <br /><br />
              These two fields together uniquely identify a reporting episode. Every A01, A08, and A03 for the same enrollment must use the same values. One patient can have multiple concurrent enrollments (e.g., MH + SA), each with its own lifecycle.
            </CalloutBox>
          </div>
        )}
      </div>
    </div>
  );
}

/* Shared Components */

function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "#f1f5f9" }}>{title}</h2>
      {subtitle && <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "#94a3b8" }}>{subtitle}</p>}
    </div>
  );
}

function CalloutBox({ color, title, children, style = {} }: { color: string; title: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{
      background: color + "08",
      border: `1px solid ${color}33`,
      borderLeft: `3px solid ${color}`,
      borderRadius: "0 8px 8px 0",
      padding: "14px 18px",
      ...style,
    }}>
      <div style={{ fontSize: 12, fontWeight: 700, color, textTransform: "uppercase" as const, letterSpacing: 0.5, marginBottom: 6 }}>{title}</div>
      <div style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.6 }}>{children}</div>
    </div>
  );
}

function InfoCard({ color, title, items }: { color: string; title: string; items: string[] }) {
  return (
    <div style={{
      background: "#1e293b",
      borderRadius: 10,
      border: "1px solid #334155",
      padding: "16px 18px",
    }}>
      <div style={{ fontSize: 13, fontWeight: 700, color, marginBottom: 10 }}>{title}</div>
      {items.map((item, i) => (
        <div key={i} style={{
          fontSize: 12.5, color: "#94a3b8", lineHeight: 1.5,
          padding: "4px 0 4px 12px",
          borderLeft: `2px solid ${color}33`,
          marginBottom: 4,
        }}>{item}</div>
      ))}
    </div>
  );
}

function FlowDiagram() {
  const boxStyle = (bg: string, border: string): React.CSSProperties => ({
    background: bg, border: `1px solid ${border}`,
    borderRadius: 8, padding: "10px 14px", textAlign: "center" as const,
  });
  const arrowStyle: React.CSSProperties = { fontSize: 18, color: "#475569", textAlign: "center" as const, padding: "4px 0" };

  return (
    <div style={{
      background: "#0f172a",
      borderRadius: 10,
      border: "1px solid #1e293b",
      padding: "20px 24px",
    }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 40px 1fr 40px 1fr", alignItems: "center", gap: 8 }}>
        {/* Left: NextGen */}
        <div>
          <div style={boxStyle("rgba(34,197,94,0.08)", "#22c55e33")}>
            <div style={{ fontSize: 11, color: "#22c55e", fontWeight: 700, marginBottom: 2 }}>ENTERPRISE API</div>
            <div style={{ fontSize: 10.5, color: "#94a3b8" }}>Demographics, Dx, Procedures, Insurance</div>
          </div>
          <div style={{ height: 8 }} />
          <div style={boxStyle("rgba(245,158,11,0.08)", "#f59e0b33")}>
            <div style={{ fontSize: 11, color: "#f59e0b", fontWeight: 700, marginBottom: 2 }}>SP1 \u2192 WRAPPER</div>
            <div style={{ fontSize: 10.5, color: "#94a3b8" }}>ZAA/ZBB + Event Type</div>
          </div>
        </div>

        <div style={arrowStyle}>\u2192</div>

        {/* Center: Pryzma */}
        <div style={boxStyle("rgba(129,140,248,0.08)", "#818cf833")}>
          <div style={{ fontSize: 11, color: "#818cf8", fontWeight: 700, marginBottom: 4 }}>PRYZMA SRE</div>
          <div style={{ fontSize: 10.5, color: "#94a3b8", lineHeight: 1.5 }}>
            Merge \u2192 Validate (71 rules) \u2192 Build HL7 v2.8
          </div>
        </div>

        <div style={arrowStyle}>\u2192</div>

        {/* Right: DBHDS */}
        <div style={boxStyle("rgba(239,68,68,0.08)", "#ef444433")}>
          <div style={{ fontSize: 11, color: "#ef4444", fontWeight: 700, marginBottom: 2 }}>DBHDS</div>
          <div style={{ fontSize: 10.5, color: "#94a3b8" }}>Virginia State Reporting</div>
        </div>
      </div>
    </div>
  );
}
