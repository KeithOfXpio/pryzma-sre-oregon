# Mirth Connect Channel Configuration — Pryzma SRE Integration

**For:** Fairfax-Falls Church CSB / NextGen IT
**Version:** 1.0
**Date:** March 21, 2026

---

## Overview

Two Mirth channels connect NextGen EHR to the Pryzma State Reporting Engine:

1. **Outbound Channel** — Reads patient records from NextGen staging table, POSTs to Pryzma extract API
2. **Inbound Channel** — Polls Pryzma feedback API for NAKs/errors, writes to NextGen feedback table

---

## Channel 1: Outbound (NextGen → Pryzma)

### Source

| Setting | Value |
|---------|-------|
| Connector Type | Database Reader |
| Database | NextGen SQL Server |
| Table | `[dbo].[PryzmaStagingOutbound]` |
| Query | `SELECT * FROM PryzmaStagingOutbound WHERE processed = 0 ORDER BY created_at` |
| Poll Interval | 5 minutes |
| Post-Process | `UPDATE PryzmaStagingOutbound SET processed = 1, processed_at = GETDATE() WHERE id = ${id}` |

### Transformer

Convert the database row to Pryzma ExtractRecord JSON format:

```javascript
// Build the extract API payload
var record = {
    determined_msg_type: msg['determined_msg_type'],
    consumer_id: msg['consumer_id'],
    visit_number: msg['visit_number'],
    first_name: msg['first_name'],
    last_name: msg['last_name'],
    date_of_birth: msg['date_of_birth'],
    gender_code: msg['gender_code'],
    race_code: msg['race_code'],
    hispanic_origin_code: msg['hispanic_origin_code'],
    military_status: msg['military_status'],
    ssn: msg['ssn'],
    street_address: msg['street_address'],
    city: msg['city'],
    state: msg['state'],
    zip_code: msg['zip_code'],
    county_fips: msg['county_fips'],
    phone: msg['phone'],
    patient_class: msg['patient_class'],
    referral_source_code: msg['referral_source_code'],
    admission_date: msg['admission_date'],
    discharge_date: msg['discharge_date'],
    discharge_status: msg['discharge_status'],
    // ZAA fields
    zaa_type_of_residence: msg['zaa_type_of_residence'],
    zaa_school_attendance: msg['zaa_school_attendance'],
    zaa_education_level: msg['zaa_education_level'],
    zaa_employment_status: msg['zaa_employment_status'],
    zaa_prior_episodes: msg['zaa_prior_episodes'],
    zaa_drug_type_primary: msg['zaa_drug_type_primary'],
    zaa_method_primary: msg['zaa_method_primary'],
    zaa_frequency_primary: msg['zaa_frequency_primary'],
    zaa_age_first_use_primary: msg['zaa_age_first_use_primary'],
    zaa_drug_type_secondary: msg['zaa_drug_type_secondary'],
    zaa_method_secondary: msg['zaa_method_secondary'],
    zaa_frequency_secondary: msg['zaa_frequency_secondary'],
    zaa_age_first_use_secondary: msg['zaa_age_first_use_secondary'],
    zaa_drug_type_tertiary: msg['zaa_drug_type_tertiary'],
    zaa_method_tertiary: msg['zaa_method_tertiary'],
    zaa_frequency_tertiary: msg['zaa_frequency_tertiary'],
    zaa_age_first_use_tertiary: msg['zaa_age_first_use_tertiary'],
    zaa_arrests_prior_30: msg['zaa_arrests_prior_30'],
    zaa_social_connectedness: msg['zaa_social_connectedness'],
    zaa_smi_sed_status: msg['zaa_smi_sed_status'],
    zaa_system_transaction_type: msg['zaa_system_transaction_type'],
    zaa_client_transaction_type: msg['zaa_client_transaction_type'],
    zaa_discharge_client_tran_type: msg['zaa_discharge_client_tran_type'],
    zaa_pregnant_status: msg['zaa_pregnant_status'],
    zaa_gender_identity: msg['zaa_gender_identity'],
    // V2.2 expansion
    zaa_iv_drug_user: msg['zaa_iv_drug_user'],
    zaa_interim_services: msg['zaa_interim_services'],
    zaa_housing_stability: msg['zaa_housing_stability'],
    zaa_allowed_to_contact: msg['zaa_allowed_to_contact'],
    zaa_whodas_date: msg['zaa_whodas_date'],
    zaa_whodas_cognition: msg['zaa_whodas_cognition'],
};

// Parse JSON arrays for diagnoses, procedures, insurances
if (msg['diagnoses_json']) {
    record.diagnoses = JSON.parse(msg['diagnoses_json']);
}
if (msg['procedures_json']) {
    record.procedures = JSON.parse(msg['procedures_json']);
}
if (msg['insurances_json']) {
    record.insurances = JSON.parse(msg['insurances_json']);
}

// Build the full API payload
var payload = {
    agency_code: '23A',
    api_key: 'pryzma-fairfax-demo-key-2025',  // Replace with production key
    records: [record]
};

channelMap.put('payload', JSON.stringify(payload));
```

### Destination

| Setting | Value |
|---------|-------|
| Connector Type | HTTP Sender |
| Method | POST |
| URL | `https://pryzma-sre-demo-production.up.railway.app/api/v1/extract` |
| Content Type | `application/json` |
| Headers | `x-api-key: pryzma-fairfax-demo-key-2025` |
| Body | `${payload}` (from transformer) |
| Response Timeout | 30000 ms |

**Production URL:** Replace with AWS endpoint when migrated.

---

## Channel 2: Inbound (Pryzma → NextGen)

### Source

| Setting | Value |
|---------|-------|
| Connector Type | HTTP Reader (polling) |
| Method | GET |
| URL | `https://pryzma-sre-demo-production.up.railway.app/api/feedback?status=pending&limit=100` |
| Poll Interval | 10 minutes |
| Headers | None (no auth required for feedback endpoint) |

**Optimization:** Use `since` parameter to only fetch new records:
```
/api/feedback?status=pending&since=2026-03-21T00:00:00Z&limit=100
```
Track `since` value in a Mirth global map, updated after each successful poll.

### Transformer

Parse the JSON response and map to NextGen feedback table columns:

```javascript
var response = JSON.parse(msg);
if (response.success && response.feedback) {
    for each (var fb in response.feedback) {
        var row = {
            feedback_id: fb.feedback_id,
            consumer_id: fb.consumer_id,
            visit_number: fb.visit_number,
            patient_first_name: fb.patient_first_name,
            patient_last_name: fb.patient_last_name,
            message_type: fb.message_type,
            batch_id: fb.batch_id,
            error_source: fb.error_source,
            error_category: fb.error_category,
            error_code: fb.error_code,
            error_field: fb.error_field,
            error_segment: fb.error_segment,
            error_description: fb.error_description,
            current_value: fb.current_value,
            suggested_fix: fb.suggested_fix,
            severity: fb.severity,
            status: fb.status,
            priority: fb.priority,
            submission_status: fb.submission_status,
            pryzma_created_at: fb.created_at,
        };
        // Queue for destination INSERT
        channelMap.put('feedback_row', JSON.stringify(row));
    }
}
```

### Destination

| Setting | Value |
|---------|-------|
| Connector Type | Database Writer |
| Database | NextGen SQL Server |
| Statement | INSERT (see below) |

```sql
INSERT INTO [dbo].[PryzmaFeedbackInbound] (
    feedback_id, consumer_id, visit_number,
    patient_first_name, patient_last_name, message_type,
    batch_id, error_source, error_category, error_code,
    error_field, error_segment, error_description,
    current_value, suggested_fix, severity, status,
    priority, submission_status, pryzma_created_at
) VALUES (
    ${feedback_id}, ${consumer_id}, ${visit_number},
    ${patient_first_name}, ${patient_last_name}, ${message_type},
    ${batch_id}, ${error_source}, ${error_category}, ${error_code},
    ${error_field}, ${error_segment}, ${error_description},
    ${current_value}, ${suggested_fix}, ${severity}, ${status},
    ${priority}, ${submission_status}, ${pryzma_created_at}
)
```

---

## Scheduling (2x Daily Batch)

Mirth can trigger the Pryzma pipeline on schedule using the scheduler API:

### 11:00 AM EST — Preflight Run (validate only)
```
POST /api/scheduler
Content-Type: application/json

{"action": "run-preflight", "customer_id": 1}
```

### 3:00 PM EST — Production Run (submit to DBHDS)
```
POST /api/scheduler
Content-Type: application/json

{"action": "run-production", "customer_id": 1}
```

Configure these as Mirth channels with JavaScript Reader sources using cron expressions:
- Preflight: `0 0 11 * * ?` (11:00 AM daily)
- Production: `0 0 15 * * ?` (3:00 PM daily)

---

## API Reference

| Endpoint | Method | Purpose | Auth |
|----------|--------|---------|------|
| `/api/v1/extract` | POST | Ingest patient records | `x-api-key` header |
| `/api/feedback` | GET | Poll for NAKs/errors | None |
| `/api/scheduler` | POST | Trigger preflight/production run | None |
| `/api/pipeline` | GET | Check pipeline status | None |
| `/api/dbhds/test-connection` | GET | Verify DBHDS connectivity | None |

---

## Deployment Notes

- **Test:** `https://pryzma-sre-demo-production.up.railway.app`
- **Production:** AWS endpoint (TBD)
- API key will change for production — coordinate with Pryzma team
- Mirth must have outbound HTTPS access to the Pryzma endpoint
- Zscaler whitelisting may be required for the production AWS endpoint
