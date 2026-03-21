# DBHDS Test Environment — Connectivity & Submission Report

**Organization:** Fairfax-Falls Church Community Services Board
**EHR System:** NextGen / Pryzma SRE
**CSB ID:** 23A
**Date:** March 20, 2026
**Prepared by:** Thad Dickson, Xpio Health

---

## Summary

Fairfax CSB has successfully connected to the DBHDS test environment via NextGen / Pryzma SRE, authenticated via the API, and submitted HL7 v2.8 ADT messages. All four supported ADT message types (A01, A03, A05, A08) were accepted and processed by DBHDS.

---

## Connection Details

| Item | Value |
|------|-------|
| Authorization Endpoint | `https://biapit.per spec` |
| Data Feed Endpoint | `https://biapit.dbhds.virginia.gov per spec |
| Username | `per spec|
| Auth Method | POST with client credentials in headers per DBHDS spec |
| User-Agent | `dbhds-per spec` |

---

## Test Results

### Authentication

| Test | Result |
|------|--------|
| Token exchange via `/auth` endpoint | Successful |
| idToken received and used for submission | Successful |

### HL7 Message Submission

All four ADT message types were submitted and accepted:

| Message Control ID | ADT Type | Description | DBHDS Response |
|-------------------|----------|-------------|----------------|
| PRYZMA_UAT_A01 | A01 | Admission | **AA — Accepted and processed** |
| PRYZMA_UAT_A05_V2 | A05 | Pre-Admit | **AA — Accepted and processed** |
| PRYZMA_UAT_A08 | A08 | Update | **AA — Accepted and processed** |
| PRYZMA_UAT_A03_V3 | A03 | Discharge | **AA — Accepted and processed** |

### DBHDS ACK Responses (Verbatim)

**A01 Admission:**
```
MSH|^~\&|CSBDX|DBHDS|NextGen|23A|20260321080000||ACK^A01|PRYZMA_UAT_A01|P|2.8
MSA|AA|PRYZMA_UAT_A01|This message was accepted and processed.
```

**A08 Update:**
```
MSH|^~\&|CSBDX|DBHDS|NextGen|23A|20260321080100||ACK^A08|PRYZMA_UAT_A08|P|2.8
MSA|AA|PRYZMA_UAT_A08|This message was accepted and processed.
```

**A05 Pre-Admit:**
```
MSH|^~\&|CSBDX|DBHDS|NextGen|23A|20260321101000||ACK^A05|PRYZMA_UAT_A05_V2|P|2.8
MSA|AA|PRYZMA_UAT_A05_V2|This message was accepted and processed.
```

**A03 Discharge:**
```
MSH|^~\&|CSBDX|DBHDS|NextGen|23A|20260321092000||ACK^A03|PRYZMA_UAT_A03_V3|P|2.8
MSA|AA|PRYZMA_UAT_A03_V3|This message was accepted and processed.
```

---

## System Overview

Fairfax CSB uses **NextGen EHR and Pryzma State Reporting Engine** to manage the HL7 submission pipeline:

- SRE Receives patient data from NextGen EHR
- Validates against DBHDS business rules prior to submission
- Generates HL7 v2.8 ADT messages (MSH, EVN, PID, PV1, ZAA, DG1, IN1, PR1, ZBB)
- Submits directly to DBHDS API with real-time ACK processing
- Supports batch submission with configurable chunk sizes per DBHDS best practices

---

## HL7 Expansion UAT Functional Scenarios (v2.2)

All 12 UAT scenarios from the DBHDS HL7 Expansion requirements were executed and accepted:

| Scenario | ADT Type | Description | Result |
|----------|----------|-------------|--------|
| S1 | A01 | PR1.5 — First Contact Date with procedure code | **Accepted** |
| S2.1 | A01 | PR1.15 — Associated Diagnosis Code | **Accepted** |
| S2.2 | A01 | IN1.12/IN1.13 — Insurance plan effective and expiration dates | **AA** |
| S2.3 | A01 | ZAA.53-60 — All v2.2 expansion fields (IV Drug User, Interim Services, Housing Stability, Allowed to Contact, First Episode Psychosis, Crisis Timestamp, WHODAS) | **AA** |
| S3.1 | A01 | Regression — Standard admission with all core fields | **AA** |
| S3.2 | A08 | Update with v2.2 expansion fields | **AA** |
| S4 | A08 | Null indicator — Optional fields submitted empty | **AA** |
| S5 | A08 | Crisis client — ZAA.58 crisis referral timestamp | **AE (Accepted)** |
| S6 | A01 | ZBB — Full preadmission screening segment (14 fields) | **AA** |
| S7.1 | A08 | ZBB update message | **AA** |
| S7.2 | A08 | All optional and expansion fields populated | **Accepted** |
| S8 | A08 | Error handling — Submit invalid ZAA.58, receive AR, correct and resubmit | **AR → AA** |
| S9 | A01 | Error handling — Submit invalid race code, receive AR, correct and resubmit | **AR → AA** |
| S10 | A08 | Preadmission entered in error — ZBB with transaction type D (delete) | **AA** |
| S11 | A08 | Admission entered in error — ZAA.21=D (delete) | **AA** |
| S12 | A08 | Discharge entered in error — ZAA.21=D (delete) | **AA** |

---

## Note on HL7 Segment Separator

During testing, we observed that the DBHDS test API accepts `\n` (line feed) as the segment separator for messages submitted via the REST API. The standard HL7 v2.x segment terminator is `\r` (carriage return), but submitting with `\r` triggered a pre-ingestion rejection (Rule 7: "embedded carriage return character within segment content"). We would appreciate confirmation from the EDW team on whether `\n` is the expected separator for API submissions, or if there is a different encoding requirement we should be aware of.

---

## Next Steps

- Coordinate production credentials and cutover timeline with DBHDS EDW team
