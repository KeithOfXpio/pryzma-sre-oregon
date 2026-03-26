# DBHDS Test API — Integration Test Results

**Date:** 2026-03-20
**Environment:** Test (`biapit.dbhds.virginia.gov`)
**Credentials:** NextGen EHR test account (valid 3/20 – 6/18/2026)

---

## Connection Test

| Step | Result | Latency |
|------|--------|---------|
| Auth token exchange | PASS | ~1-3.5s |
| idToken received | PASS | 1103 chars |
| Submit endpoint reachable | PASS | — |

## UAT Message Submissions

| # | Control ID | Type | Result | Notes |
|---|-----------|------|--------|-------|
| 1 | PRYZMA_UAT_A01 | A01 Admission | **AA (Accepted)** | Clean accept |
| 2 | PRYZMA_UAT_A08 | A08 Update | **AA (Accepted)** | Clean accept |
| 3 | PRYZMA_UAT_A03_V3 | A03 Discharge | **AA (Accepted)** | Required PV1.36 + ZAA.23 |

## Errors Encountered and Resolved

| Error | Field | Root Cause | Fix |
|-------|-------|-----------|-----|
| Missing required segments | All | `\r` segment separator | Changed to `\n` |
| Embedded carriage return | All | `\r` in content | Changed to `\n` |
| Hispanic Origin missing | PID.22 | Field not positioned | Counted PID fields correctly |
| Military Status missing | PID.27 | Field not positioned | Counted PID fields correctly |
| Invalid SSN | PID.19 | 123456789 blocked | Used valid test SSN |
| SSN cannot start with 900-999 | PID.19 | 987654321 blocked | Used 555xxxxxx |
| Invalid SMI/SED | ZAA.20 | 02A/03A requires age <18 | Used 01A (SMI adult) |
| Discharge disposition missing | PV1.36 | Required for A03 | Added 01A |
| Invalid discharge txn type | ZAA.23 | 01A not in lkpDischargeClientTranType | Used 96A (N/A) |
| Invalid Refresh Token | Auth | Trailing `\` stripped | Added ensureTrailingBackslash() |

## Key Integration Findings

1. **Segment separator:** DBHDS API expects `\n` not `\r`. The HL7 spec says `\r` but DBHDS's pre-ingestion validation treats `\r` as embedded carriage return (Rule 7).

2. **Cognito JWE tokens:** End with `\` which env var stores strip. Auto-appended in code.

3. **Batch submission:** Multiple messages separated by `\n` between last segment of message N and MSH of message N+1. All messages in a batch validated atomically.

4. **Real-time ACKs:** Received inline for 3-message batch in ~2 seconds.

5. **Code table values:** DBHDS validates against their lookup tables server-side. Our code tables must match exactly.
