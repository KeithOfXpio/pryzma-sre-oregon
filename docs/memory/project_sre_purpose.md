---
name: SRE Purpose and Party Relationships
description: Foundational context — who builds/uses/receives, data flow direction, and why the SRE exists. Reference before any design decision.
type: project
---

## What the SRE Is

The SRE (State Reporting Engine) collects patient data from EHR systems, transforms it to state-mandated formats, and submits it to the state agency. It catches errors *before* submission so customers can correct them in their EHR, preventing rejections.

## The Parties

### Xpio Health (Builder/Administrator)
- Thad, Keith, and associated staff
- Built and administers the SRE
- System administrators who see all customers and all data
- **Mandates** what data elements customers must send, based on DBHDS specifications
- **Ensures** data is transformed to the correct format and delivered to DBHDS

### Customers (Virginia CSBs, e.g. Fairfax-Falls Church)
- Organizations whose patient data flows through the SRE
- Their staff use the SRE to review data quality, see validation errors, and correct issues in their EHR before submission
- End users see only their own customer's data (cannot switch customers)
- All Virginia CSB customers have the **same submission requirements** because DBHDS sets them for the entire state
- Currently NextGen EHR customers; CareLogic is a future possibility

### DBHDS (State Agency / Data Recipient)
- Virginia Department of Behavioral Health and Developmental Services
- **Never uses the SRE** — they only receive data
- **Defines** what data elements they want and **how** they want to receive them
- The submission format/method is entirely DBHDS's decision (HL7 ADT, VIDES JSON, eventually ISP JSON)
- No one other than DBHDS sets the method/path to receive data

## Data Flow Direction

```
Customer EHR (NextGen) → SRE → DBHDS
```

1. **Customer's EHR sends** required data elements to the SRE (what Xpio mandates based on DBHDS specs)
2. **SRE validates** — performs the same checks DBHDS would, catching errors before they're ever submitted
3. **SRE highlights errors** — gives customers tools to review and opportunity to correct in their EHR
4. **SRE transforms** — converts data to DBHDS-required formats (HL7 ADT, VIDES JSON, ISP JSON)
5. **SRE submits** — batches and releases data to DBHDS, either manually or via scheduled automation

## Why the SRE Exists

- **Pre-flight validation** prevents errors from ever reaching DBHDS
- **Data transformation** handles the complexity of converting EHR data to state-mandated formats
- **Customer self-service** — staff can review, understand, and fix data issues without Xpio intervention
- **Multi-format delivery** — one platform handles all DBHDS submission paths (ADT, VIDES, ISP)
- **Multi-customer** — serves multiple CSBs from a single platform

## Key Implications for Design

- Submission types (ADT, VIDES, ISP) are **DBHDS requirements**, not customer preferences. Every VA customer needs all of them.
- The SRE does not originate clinical data — that's the EHR's job. The SRE receives, validates, transforms, and delivers.
- Customer-facing features should focus on **data quality review and error correction**, not data entry.
- Admin features (Xpio) focus on **pipeline monitoring, configuration, and multi-customer oversight**.
