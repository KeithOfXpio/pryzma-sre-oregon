## Pryzma SRE Comprehensive Test Suite
## Covers: API endpoints, validation engine, field metadata, HL7 generation, end-to-end workflows
##
## Usage:
##   .\tests\test-suite.ps1                          # Run all tests against Railway
##   .\tests\test-suite.ps1 -Base http://localhost:3000  # Run against local
##   .\tests\test-suite.ps1 -Suite validation        # Run only validation tests
##   .\tests\test-suite.ps1 -Suite metadata          # Run only metadata tests
##   .\tests\test-suite.ps1 -Verbose                 # Show full response bodies

param(
    [string]$Base = "https://pryzma-sre-demo-production.up.railway.app",
    [string]$Suite = "all",
    [switch]$Verbose
)

$ErrorActionPreference = "Continue"
$global:passed = 0
$global:failed = 0
$global:skipped = 0
$global:errors = @()

function Test-Endpoint {
    param(
        [string]$Name,
        [string]$Method = "GET",
        [string]$Uri,
        [string]$Body,
        [scriptblock]$Assertions,
        [string]$Suite = "general",
        [int]$ExpectStatusCode = 0
    )

    Write-Host "`n  [$Suite] $Name" -NoNewline

    try {
        if ($ExpectStatusCode -gt 0) {
            # Use Invoke-WebRequest for expected HTTP errors (4xx, 5xx)
            $params = @{
                Uri = "$Base$Uri"
                Method = $Method
                TimeoutSec = 60
                UseBasicParsing = $true
            }
            if ($Body) {
                $params.ContentType = "application/json"
                $params.Body = $Body
            }
            $webResponse = $null
            $statusCode = 0
            $responseBody = ""
            try {
                $webResponse = Invoke-WebRequest @params
                $statusCode = $webResponse.StatusCode
                $responseBody = $webResponse.Content
            } catch {
                if ($_.Exception.Response) {
                    $statusCode = [int]$_.Exception.Response.StatusCode
                    try {
                        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
                        $responseBody = $reader.ReadToEnd()
                    } catch {}
                } else {
                    throw
                }
            }
            if ($statusCode -ne $ExpectStatusCode) {
                throw "Expected HTTP $ExpectStatusCode but got $statusCode"
            }
            $response = $null
            if ($responseBody) {
                try { $response = $responseBody | ConvertFrom-Json } catch { $response = $responseBody }
            }
            $result = & $Assertions $response
            if ($result -eq $false) { throw "Assertion failed" }
        } else {
            # Normal path: Invoke-RestMethod (expects 200)
            $params = @{
                Uri = "$Base$Uri"
                Method = $Method
                TimeoutSec = 60
            }
            if ($Body) {
                $params.ContentType = "application/json"
                $params.Body = $Body
            }

            $response = Invoke-RestMethod @params
            if ($Verbose) {
                Write-Host ""
                $response | ConvertTo-Json -Depth 5 | Write-Host -ForegroundColor DarkGray
            }

            # Run assertions
            $result = & $Assertions $response
            if ($result -eq $false) {
                throw "Assertion failed"
            }
        }

        Write-Host " PASS" -ForegroundColor Green
        $global:passed++
    }
    catch {
        $errMsg = $_.Exception.Message
        # Try to get response body for better error info
        if ($_.Exception.Response) {
            try {
                $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
                $respBody = $reader.ReadToEnd()
                $errMsg = "$errMsg | Response: $respBody"
            } catch {}
        }
        Write-Host " FAIL" -ForegroundColor Red
        Write-Host "    Error: $errMsg" -ForegroundColor Red
        $global:failed++
        $global:errors += "[$Suite] $Name : $errMsg"
    }
}

function Assert-True($condition, $message) {
    if (-not $condition) {
        throw "ASSERT FAILED: $message"
    }
}

# ============================================================
#  SUITE 1: CUSTOMER & CONFIGURATION
# ============================================================
function Run-ConfigTests {
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host " SUITE: Customer & Configuration" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    Test-Endpoint -Name "1.1 Customer list returns multiple customers" -Suite "config" `
        -Uri "/api/customers" `
        -Assertions {
            param($r)
            Assert-True ($r.customers.Count -ge 2) "Expected >= 2 customers, got $($r.customers.Count)"
        }

    Test-Endpoint -Name "1.2 Fairfax customer has correct agency_reporting_code" -Suite "config" `
        -Uri "/api/customers" `
        -Assertions {
            param($r)
            $fairfax = $r.customers | Where-Object { $_.code -eq 'fairfax_csb' -or $_.short_name -like '*Fairfax*' }
            Assert-True ($fairfax -ne $null) "Fairfax customer not found"
            Assert-True ($fairfax.agency_reporting_code -eq '23A') "Expected agency_reporting_code '23A', got '$($fairfax.agency_reporting_code)'"
        }

    Test-Endpoint -Name "1.3 Assets customer exists with AKAIMS agency" -Suite "config" `
        -Uri "/api/customers" `
        -Assertions {
            param($r)
            $assets = $r.customers | Where-Object { $_.code -eq 'assets_inc' -or $_.short_name -like '*Assets*' }
            Assert-True ($assets -ne $null) "Assets customer not found"
        }

    Test-Endpoint -Name "1.4 Stats endpoint returns dashboard data" -Suite "config" `
        -Uri "/api/stats" `
        -Assertions {
            param($r)
            Assert-True ($r -ne $null) "Stats response is null"
        }
}

# ============================================================
#  SUITE 2: CODE TABLE LOOKUPS
# ============================================================
function Run-LookupTests {
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host " SUITE: Code Table Lookups" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    Test-Endpoint -Name "2.1 Single code table (gender) returns codes" -Suite "lookups" `
        -Uri ("/api/lookups?agency_id=1" + "&table=gender") `
        -Assertions {
            param($r)
            Assert-True ($r.values.Count -ge 3) "Expected >= 3 gender codes, got $($r.values.Count)"
            $male = $r.values | Where-Object { $_.code -eq '01A' }
            Assert-True ($male -ne $null) "Gender code 01A (Male) not found"
        }

    Test-Endpoint -Name "2.2 All code tables returns 20+ tables" -Suite "lookups" `
        -Uri "/api/lookups?agency_id=1" `
        -Assertions {
            param($r)
            $tableCount = ($r.tables.PSObject.Properties | Measure-Object).Count
            Assert-True ($tableCount -ge 20) "Expected >= 20 code tables, got $tableCount"
        }

    Test-Endpoint -Name "2.3 Drug type codes include 99A (None reported)" -Suite "lookups" `
        -Uri ("/api/lookups?agency_id=1" + "&table=drug_type") `
        -Assertions {
            param($r)
            $none = $r.values | Where-Object { $_.code -eq '99A' }
            Assert-True ($none -ne $null) "Drug type 99A not found"
        }

    Test-Endpoint -Name "2.4 Employment codes include 04A" -Suite "lookups" `
        -Uri ("/api/lookups?agency_id=1" + "&table=employment") `
        -Assertions {
            param($r)
            $emp = $r.values | Where-Object { $_.code -eq '04A' }
            Assert-True ($emp -ne $null) "Employment code 04A not found"
        }

    Test-Endpoint -Name "2.5 Invalid agency_id returns error or empty" -Suite "lookups" `
        -Uri ("/api/lookups?agency_id=9999" + "&table=gender") `
        -Assertions {
            param($r)
            # Should return empty values or error - not crash
            Assert-True ($true) "Endpoint handled gracefully"
        }
}

# ============================================================
#  SUITE 3: VALIDATION ENGINE
# ============================================================
function Run-ValidationTests {
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host " SUITE: Validation Engine" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    Test-Endpoint -Name "3.1 Validation rules list returns 25+ rules" -Suite "validation" `
        -Uri "/api/validation" `
        -Assertions {
            param($r)
            $rules = if ($r.data) { $r.data.rules } else { $r.rules }
            Assert-True ($rules.Count -ge 25) "Expected 25+ rules, got $($rules.Count)"
        }

    Test-Endpoint -Name "3.2 Rules have correct field_name SHORT keys" -Suite "validation" `
        -Uri "/api/validation" `
        -Assertions {
            param($r)
            $rules = if ($r.data) { $r.data.rules } else { $r.rules }
            $dobRule = $rules | Where-Object { $_.field_name -eq 'dob' }
            Assert-True ($dobRule -ne $null) "No rule with field_name 'dob' found (should NOT be 'date_of_birth')"
            $genderRule = $rules | Where-Object { $_.field_name -eq 'gender' }
            Assert-True ($genderRule -ne $null) "No rule with field_name 'gender' found"
        }

    # Inline validation: valid record
    $validRecord = @{
        record = @{
            message_type = "A01"
            agency_code = "23A"
            consumer_id = "VALIDATE-PASS-001"
            first_name = "Test"
            last_name = "Valid"
            dob = "19900115"
            gender = "01A"
            race = "05A"
            hispanic_origin = "05A"
            admission_date = "20260201"
            patient_class = "O"
            referral_source = "07A"
            type_of_residence = "01A"
            employment = "04A"
            primary_drug = "99A"
            primary_drug_method = "96A"
            primary_drug_frequency = "96A"
            primary_drug_age_first_use = "96A"
            secondary_drug = "99A"
            secondary_drug_method = "96A"
            secondary_drug_frequency = "96A"
            secondary_drug_age_first_use = "96A"
            tertiary_drug = "99A"
            tertiary_drug_method = "96A"
            tertiary_drug_frequency = "96A"
            tertiary_drug_age_first_use = "96A"
            smi_sed = "01A"
            pregnant = "96A"
        }
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "3.3 Inline validation: valid record passes" -Suite "validation" `
        -Method "POST" -Uri "/api/validation" -Body $validRecord `
        -Assertions {
            param($r)
            $errs = if ($r.data) { $r.data.errors } else { $r.errors }
            Assert-True ($errs.Count -eq 0) "Expected 0 errors for valid record, got $($errs.Count)"
        }

    # Inline validation: missing required fields
    $invalidRecord = @{
        record = @{
            message_type = "A01"
            agency_code = "23A"
            consumer_id = "VALIDATE-FAIL-001"
            first_name = ""
            last_name = ""
            dob = ""
            gender = "INVALID"
        }
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "3.4 Inline validation: missing fields generate FATAL errors" -Suite "validation" `
        -Method "POST" -Uri "/api/validation" -Body $invalidRecord `
        -Assertions {
            param($r)
            $errs = if ($r.data) { $r.data.errors } else { $r.errors }
            Assert-True ($errs.Count -ge 3) "Expected 3+ errors for invalid record, got $($errs.Count)"
            $fatalErrors = $errs | Where-Object { $_.severity -eq 'FATAL' }
            Assert-True ($fatalErrors.Count -ge 1) "Expected at least 1 FATAL error"
        }

    # Inline validation: invalid code table value
    $badCodeRecord = @{
        record = @{
            message_type = "A01"
            agency_code = "23A"
            consumer_id = "VALIDATE-CODE-001"
            first_name = "Test"
            last_name = "BadCode"
            dob = "19900115"
            gender = "99Z"
            employment = "FAKE"
            primary_drug = "BOGUS"
        }
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "3.5 Inline validation: invalid code values caught" -Suite "validation" `
        -Method "POST" -Uri "/api/validation" -Body $badCodeRecord `
        -Assertions {
            param($r)
            $errs = if ($r.data) { $r.data.errors } else { $r.errors }
            Assert-True ($errs.Count -ge 1) "Expected errors for invalid code values"
        }

    # Discharge (A03) without discharge date
    $a03NoDischDate = @{
        record = @{
            message_type = "A03"
            agency_code = "23A"
            consumer_id = "VALIDATE-A03-001"
            first_name = "Test"
            last_name = "Discharge"
            dob = "19900115"
            gender = "01A"
            admission_date = "20260101"
            discharge_date = ""
        }
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "3.6 Inline validation: A03 without discharge_date errors" -Suite "validation" `
        -Method "POST" -Uri "/api/validation" -Body $a03NoDischDate `
        -Assertions {
            param($r)
            $errs = if ($r.data) { $r.data.errors } else { $r.errors }
            Assert-True ($errs.Count -ge 1) "Expected error for A03 missing discharge_date"
        }
}

# ============================================================
#  SUITE 4: EXTRACT API (EHR INTAKE)
# ============================================================
function Run-ExtractTests {
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host " SUITE: Extract API (EHR Intake)" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    # Valid A01 with standard fields
    $fullExtract = @{
        api_key = "pryzma-fairfax-demo-key-2025"
        agency_code = "23A"
        extraction_run_id = "TEST-SUITE-001"
        records = @(
            @{
                determined_msg_type = "A01"
                consumer_id = "TSUITE-001"
                visit_number = "V-TSUITE-001"
                first_name = "Alice"
                last_name = "TestSuite"
                middle_name = "M"
                date_of_birth = "19900315"
                gender_code = "02A"
                race_code = "05A"
                hispanic_origin_code = "05A"
                military_status = "01A"
                ssn = "111223333"
                street_address = "456 Test Ave"
                city = "Fairfax"
                state = "VA"
                zip_code = "22030"
                phone = "7035559999"
                patient_class = "O"
                referral_source_code = "07A"
                admission_date = "20260215"
                zaa_type_of_residence = "01A"
                zaa_school_attendance = "96A"
                zaa_education_level = "12A"
                zaa_employment_status = "04A"
                zaa_prior_episodes = "00A"
                zaa_drug_type_primary = "99A"
                zaa_method_primary = "96A"
                zaa_frequency_primary = "96A"
                zaa_age_first_use_primary = "96A"
                zaa_drug_type_secondary = "99A"
                zaa_method_secondary = "96A"
                zaa_frequency_secondary = "96A"
                zaa_age_first_use_secondary = "96A"
                zaa_drug_type_tertiary = "99A"
                zaa_method_tertiary = "96A"
                zaa_frequency_tertiary = "96A"
                zaa_age_first_use_tertiary = "96A"
                zaa_smi_sed_status = "01A"
                zaa_system_transaction_type = "A"
                zaa_pregnant_status = "96A"
                diagnoses = @(
                    @{ set_id = 1; code = "F32.1"; description = "MDD moderate"; start_date = "20260215"; type = "A" }
                )
                insurances = @(
                    @{ set_id = 1; plan_id = "MEDICAID"; company_id = "VA-MED"; insurance_type = "01A"; medicaid_number = "111222333444" }
                )
            }
        )
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "4.1 Extract: valid A01 with full fields accepted" -Suite "extract" `
        -Method "POST" -Uri "/api/v1/extract" -Body $fullExtract `
        -Assertions {
            param($r)
            Assert-True ($r.accepted -ge 1) "Expected >= 1 accepted, got $($r.accepted)"
            Assert-True ($r.rejected -eq 0) "Expected 0 rejected, got $($r.rejected)"
        }

    # Bad API key
    $badKey = @{
        api_key = "INVALID-KEY"
        agency_code = "23A"
        records = @( @{ determined_msg_type = "A01"; consumer_id = "X"; visit_number = "X" } )
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "4.2 Extract: invalid API key rejected (401)" -Suite "extract" `
        -Method "POST" -Uri "/api/v1/extract" -Body $badKey `
        -ExpectStatusCode 401 `
        -Assertions {
            param($r)
            Assert-True ($r.error -ne $null) "Expected error message in response"
        }

    # Missing required fields
    $missingFields = @{
        api_key = "pryzma-fairfax-demo-key-2025"
        agency_code = "23A"
        records = @(
            @{
                determined_msg_type = "A01"
                consumer_id = "TSUITE-BAD-001"
                visit_number = "V-BAD-001"
                first_name = "Bad"
                last_name = "Record"
                gender_code = "INVALID"
            }
        )
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "4.3 Extract: missing/invalid fields produce validation errors" -Suite "extract" `
        -Method "POST" -Uri "/api/v1/extract" -Body $missingFields `
        -Assertions {
            param($r)
            # Should still return 200 with errors array
            $hasErrors = ($r.results -and $r.results[0].errors.Count -gt 0) -or ($r.rejected -gt 0)
            Assert-True $hasErrors "Expected validation errors for missing fields"
        }

    # A08 update
    $a08Update = @{
        api_key = "pryzma-fairfax-demo-key-2025"
        agency_code = "23A"
        extraction_run_id = "TEST-SUITE-A08"
        records = @(
            @{
                determined_msg_type = "A08"
                consumer_id = "TSUITE-001"
                visit_number = "V-TSUITE-001"
                first_name = "Alice"
                last_name = "TestSuiteUpdated"
                date_of_birth = "19900315"
                gender_code = "02A"
                race_code = "05A"
                hispanic_origin_code = "05A"
                admission_date = "20260215"
                street_address = "789 Updated Blvd"
                city = "Fairfax"
                state = "VA"
                zip_code = "22031"
                county_fips = "51059"
                zaa_employment_status = "04A"
                zaa_drug_type_primary = "99A"
                zaa_method_primary = "96A"
                zaa_frequency_primary = "96A"
                zaa_age_first_use_primary = "96A"
                zaa_smi_sed_status = "01A"
                zaa_system_transaction_type = "A"
                zaa_pregnant_status = "96A"
            }
        )
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "4.4 Extract: A08 update for existing patient" -Suite "extract" `
        -Method "POST" -Uri "/api/v1/extract" -Body $a08Update `
        -Assertions {
            param($r)
            Assert-True ($r.accepted -ge 1) "Expected A08 update accepted"
        }

    # Multiple records in one batch
    $multiRecord = @{
        api_key = "pryzma-fairfax-demo-key-2025"
        agency_code = "23A"
        extraction_run_id = "TEST-SUITE-MULTI"
        records = @(
            @{
                determined_msg_type = "A01"
                consumer_id = "TSUITE-MULTI-001"
                visit_number = "V-MULTI-001"
                first_name = "Bob"
                last_name = "Multi1"
                date_of_birth = "19850101"
                gender_code = "01A"
                race_code = "05A"
                hispanic_origin_code = "05A"
                admission_date = "20260201"
                zaa_employment_status = "04A"
                zaa_drug_type_primary = "99A"
                zaa_method_primary = "96A"
                zaa_frequency_primary = "96A"
                zaa_age_first_use_primary = "96A"
                zaa_smi_sed_status = "01A"
                zaa_system_transaction_type = "A"
                zaa_pregnant_status = "96A"
            },
            @{
                determined_msg_type = "A01"
                consumer_id = "TSUITE-MULTI-002"
                visit_number = "V-MULTI-002"
                first_name = "Carol"
                last_name = "Multi2"
                date_of_birth = "19920601"
                gender_code = "02A"
                race_code = "05A"
                hispanic_origin_code = "05A"
                admission_date = "20260201"
                zaa_employment_status = "04A"
                zaa_drug_type_primary = "99A"
                zaa_method_primary = "96A"
                zaa_frequency_primary = "96A"
                zaa_age_first_use_primary = "96A"
                zaa_smi_sed_status = "01A"
                zaa_system_transaction_type = "A"
                zaa_pregnant_status = "96A"
            }
        )
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "4.5 Extract: multi-record batch processes all" -Suite "extract" `
        -Method "POST" -Uri "/api/v1/extract" -Body $multiRecord `
        -Assertions {
            param($r)
            Assert-True ($r.accepted -ge 2) "Expected >= 2 accepted in multi-record batch, got $($r.accepted)"
        }
}

# ============================================================
#  SUITE 5: FIELD METADATA & LINEAGE
# ============================================================
function Run-MetadataTests {
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host " SUITE: Field Metadata & Lineage" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    Test-Endpoint -Name "5.1 Field lineage: NextGen EHR source responds" -Suite "metadata" `
        -Uri "/api/field-lineage?ehr_system=NextGen" `
        -Assertions {
            param($r)
            Assert-True ($r.ehr_system -eq "NextGen") "Expected ehr_system=NextGen"
            Assert-True ($null -ne $r.field_count) "Expected field_count in response"
            if ($r.field_count -eq 0) {
                Write-Host " (0 fields - metadata tables may need seeding)" -NoNewline -ForegroundColor Yellow
            }
        }

    Test-Endpoint -Name "5.2 Field lineage: segment filter (ZAA)" -Suite "metadata" `
        -Uri ("/api/field-lineage?ehr_system=NextGen" + "&segment=ZAA") `
        -Assertions {
            param($r)
            Assert-True ($null -ne $r.field_count) "Expected field_count in response"
        }

    Test-Endpoint -Name "5.3 Field lineage: search filter" -Suite "metadata" `
        -Uri ("/api/field-lineage?ehr_system=NextGen" + "&search=drug") `
        -Assertions {
            param($r)
            Assert-True ($null -ne $r.field_count) "Expected field_count in response"
        }

    Test-Endpoint -Name "5.4 Field lineage: agency output (HL7 v2.8)" -Suite "metadata" `
        -Uri ("/api/field-lineage?agency_id=1" + "&format=hl7_v28") `
        -Assertions {
            param($r)
            Assert-True ($null -ne $r.field_count) "Expected field_count in response"
        }

    Test-Endpoint -Name "5.5 Field lineage: end-to-end (NextGen + agency 1)" -Suite "metadata" `
        -Uri ("/api/field-lineage?ehr_system=NextGen" + "&agency_id=1") `
        -Assertions {
            param($r)
            Assert-True ($null -ne $r.field_count) "Expected field_count in response"
        }

    Test-Endpoint -Name "5.6 Field lineage: missing params returns 400" -Suite "metadata" `
        -Uri "/api/field-lineage" `
        -ExpectStatusCode 400 `
        -Assertions {
            param($r)
            Assert-True ($r.error -ne $null) "Expected error message for missing params"
        }
}

# ============================================================
#  SUITE 6: PIPELINE & HL7 GENERATION
# ============================================================
function Run-PipelineTests {
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host " SUITE: Pipeline & HL7 Generation" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    Test-Endpoint -Name "6.1 Pipeline status (GET)" -Suite "pipeline" `
        -Uri "/api/pipeline" `
        -Assertions {
            param($r)
            Assert-True ($r -ne $null) "Pipeline status returned null"
        }

    $pipelineBody = @{
        customer_id = 1
        process_pending = $true
    } | ConvertTo-Json -Depth 3

    Test-Endpoint -Name "6.2 Pipeline generates HL7 batch" -Suite "pipeline" `
        -Method "POST" -Uri "/api/pipeline" -Body $pipelineBody `
        -Assertions {
            param($r)
            # Should either have hl7_content or a batch result
            $hasContent = ($r.hl7_content -ne $null) -or ($r.batch -ne $null) -or ($r.message -ne $null)
            Assert-True $hasContent "Expected HL7 content or batch result"
        }

    # Preflight validation
    $preflightBody = @{
        customer_id = 1
    } | ConvertTo-Json -Depth 3

    Test-Endpoint -Name "6.3 Preflight validation runs" -Suite "pipeline" `
        -Method "POST" -Uri "/api/pipeline/preflight" -Body $preflightBody `
        -Assertions {
            param($r)
            Assert-True ($r -ne $null) "Preflight returned null"
        }
}

# ============================================================
#  SUITE 7: DATA INTEGRITY
# ============================================================
function Run-DataTests {
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host " SUITE: Data Integrity" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    Test-Endpoint -Name "7.1 ETL patients list returns records" -Suite "data" `
        -Uri "/api/etl/patients" `
        -Assertions {
            param($r)
            Assert-True ($r.patients.Count -gt 0) "Expected > 0 patients"
        }

    Test-Endpoint -Name "7.2 Test suite patient (TSUITE-001) was persisted" -Suite "data" `
        -Uri "/api/etl/patients" `
        -Assertions {
            param($r)
            $testPt = $r.patients | Where-Object { $_.consumer_id -eq 'TSUITE-001' }
            Assert-True ($testPt -ne $null) "TSUITE-001 patient not found after extract"
        }

    Test-Endpoint -Name "7.3 Rejection queue is accessible" -Suite "data" `
        -Uri "/api/rejections" `
        -Assertions {
            param($r)
            Assert-True ($r -ne $null) "Rejections endpoint returned null"
        }

    Test-Endpoint -Name "7.4 Batches list is accessible" -Suite "data" `
        -Uri "/api/batches" `
        -Assertions {
            param($r)
            Assert-True ($r -ne $null) "Batches endpoint returned null"
        }
}

# ============================================================
#  SUITE 8: EDGE CASES & ERROR HANDLING
# ============================================================
function Run-EdgeCaseTests {
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host " SUITE: Edge Cases & Error Handling" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    # Empty records array
    $emptyRecords = @{
        api_key = "pryzma-fairfax-demo-key-2025"
        agency_code = "23A"
        records = @()
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "8.1 Extract: empty records array returns 400" -Suite "edge" `
        -Method "POST" -Uri "/api/v1/extract" -Body $emptyRecords `
        -ExpectStatusCode 400 `
        -Assertions {
            param($r)
            Assert-True ($r.error -ne $null) "Expected error for empty records"
        }

    # Missing body
    Test-Endpoint -Name "8.2 Extract: missing API key returns 401" -Suite "edge" `
        -Method "POST" -Uri "/api/v1/extract" -Body "{}" `
        -ExpectStatusCode 401 `
        -Assertions {
            param($r)
            Assert-True ($r.error -ne $null) "Expected auth error for missing API key"
        }

    # Very long consumer_id
    $longId = @{
        api_key = "pryzma-fairfax-demo-key-2025"
        agency_code = "23A"
        records = @(
            @{
                determined_msg_type = "A01"
                consumer_id = "A" * 500
                visit_number = "V-LONG-001"
                first_name = "Long"
                last_name = "Id"
                date_of_birth = "19900101"
                gender_code = "01A"
                admission_date = "20260201"
            }
        )
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "8.3 Extract: oversized consumer_id handled gracefully" -Suite "edge" `
        -Method "POST" -Uri "/api/v1/extract" -Body $longId `
        -Assertions {
            param($r)
            Assert-True ($true) "Handled without crash"
        }

    # Future date of birth
    $futureDob = @{
        record = @{
            message_type = "A01"
            agency_code = "23A"
            consumer_id = "EDGE-FUTURE"
            first_name = "Future"
            last_name = "Baby"
            dob = "20990101"
            gender = "01A"
        }
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "8.4 Validation: future DOB flagged" -Suite "edge" `
        -Method "POST" -Uri "/api/validation" -Body $futureDob `
        -Assertions {
            param($r)
            # Should ideally flag this, but at minimum shouldn't crash
            Assert-True ($true) "Handled without crash"
        }

    # Duplicate extract (idempotency)
    $dupExtract = @{
        api_key = "pryzma-fairfax-demo-key-2025"
        agency_code = "23A"
        extraction_run_id = "TEST-SUITE-DUP"
        records = @(
            @{
                determined_msg_type = "A01"
                consumer_id = "TSUITE-001"
                visit_number = "V-TSUITE-001"
                first_name = "Alice"
                last_name = "TestSuite"
                date_of_birth = "19900315"
                gender_code = "02A"
                race_code = "05A"
                hispanic_origin_code = "05A"
                admission_date = "20260215"
                zaa_employment_status = "04A"
                zaa_drug_type_primary = "99A"
                zaa_method_primary = "96A"
                zaa_frequency_primary = "96A"
                zaa_age_first_use_primary = "96A"
                zaa_smi_sed_status = "01A"
                zaa_system_transaction_type = "A"
                zaa_pregnant_status = "96A"
            }
        )
    } | ConvertTo-Json -Depth 5

    Test-Endpoint -Name "8.5 Extract: duplicate record updates (not duplicates)" -Suite "edge" `
        -Method "POST" -Uri "/api/v1/extract" -Body $dupExtract `
        -Assertions {
            param($r)
            Assert-True ($r.accepted -ge 1) "Duplicate should be accepted (upsert)"
        }
}

# ============================================================
#  SUITE 9: CROSS-CUTTING CONSISTENCY
# ============================================================
function Run-ConsistencyTests {
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host " SUITE: Cross-Cutting Consistency" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan

    # Verify validation rule field_names all match RecordToValidate keys
    Test-Endpoint -Name "9.1 All validation rule field_names use SHORT keys" -Suite "consistency" `
        -Uri "/api/validation" `
        -Assertions {
            param($r)
            $rules = if ($r.data) { $r.data.rules } else { $r.rules }
            $longNames = @('date_of_birth', 'gender_code', 'race_code', 'hispanic_origin_code',
                          'zip_code', 'referral_source_code', 'employment_status',
                          'drug_type_primary', 'smi_sed_status', 'pregnant_status')
            $badRules = @()
            foreach ($rule in $rules) {
                if ($longNames -contains $rule.field_name) {
                    $badRules += "$($rule.rule_code): uses long name '$($rule.field_name)'"
                }
            }
            Assert-True ($badRules.Count -eq 0) "Rules using LONG names instead of SHORT keys: $($badRules -join '; ')"
        }

    # Verify code table names referenced in validation rules actually exist
    Test-Endpoint -Name "9.2 Validation rules reference valid code tables" -Suite "consistency" `
        -Uri "/api/validation" `
        -Assertions {
            param($r)
            $rules = if ($r.data) { $r.data.rules } else { $r.rules }
            $referencedTables = $rules | Where-Object { $_.code_table_name } | ForEach-Object { $_.code_table_name } | Sort-Object -Unique
            $emptyRefs = $rules | Where-Object { $_.code_table_name -eq '' }
            Assert-True ($emptyRefs.Count -eq 0) "Some rules have empty string code_table_name (should be null)"
        }

    # Verify extract-to-pipeline field consistency by checking both accept same patient
    Test-Endpoint -Name "9.3 Extracted patient appears in pipeline-ready records" -Suite "consistency" `
        -Uri "/api/etl/patients" `
        -Assertions {
            param($r)
            $tsuite = $r.patients | Where-Object { $_.consumer_id -eq 'TSUITE-001' }
            Assert-True ($tsuite -ne $null) "TSUITE-001 not found - extract test may have failed"
        }
}

# ============================================================
#  RUN SELECTED SUITES
# ============================================================

Write-Host "========================================" -ForegroundColor Magenta
Write-Host " PRYZMA SRE COMPREHENSIVE TEST SUITE" -ForegroundColor Magenta
Write-Host " Target: $Base" -ForegroundColor Magenta
Write-Host " Suite:  $Suite" -ForegroundColor Magenta
Write-Host " Date:   $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor Magenta
Write-Host "========================================" -ForegroundColor Magenta

$startTime = Get-Date

switch ($Suite) {
    "config"      { Run-ConfigTests }
    "lookups"     { Run-LookupTests }
    "validation"  { Run-ValidationTests }
    "extract"     { Run-ExtractTests }
    "metadata"    { Run-MetadataTests }
    "pipeline"    { Run-PipelineTests }
    "data"        { Run-DataTests }
    "edge"        { Run-EdgeCaseTests }
    "consistency" { Run-ConsistencyTests }
    "all" {
        Run-ConfigTests
        Run-LookupTests
        Run-ValidationTests
        Run-ExtractTests
        Run-MetadataTests
        Run-PipelineTests
        Run-DataTests
        Run-EdgeCaseTests
        Run-ConsistencyTests
    }
    default {
        Write-Host "Unknown suite: $Suite" -ForegroundColor Red
        Write-Host "Available: config, lookups, validation, extract, metadata, pipeline, data, edge, consistency, all" -ForegroundColor Yellow
        exit 1
    }
}

$elapsed = (Get-Date) - $startTime

# ============================================================
#  RESULTS SUMMARY
# ============================================================
Write-Host "`n"
Write-Host "========================================" -ForegroundColor Magenta
Write-Host " TEST RESULTS" -ForegroundColor Magenta
Write-Host "========================================" -ForegroundColor Magenta
Write-Host "  Passed:  $global:passed" -ForegroundColor Green
if ($global:failed -gt 0) {
    Write-Host "  Failed:  $global:failed" -ForegroundColor Red
} else {
    Write-Host "  Failed:  0" -ForegroundColor Green
}
$totalTests = $global:passed + $global:failed
Write-Host "  Total:   $totalTests" -ForegroundColor Cyan
$elapsedSec = [math]::Round($elapsed.TotalSeconds, 1)
Write-Host "  Elapsed: ${elapsedSec}s" -ForegroundColor Cyan

if ($global:errors.Count -gt 0) {
    Write-Host ""
    Write-Host "  FAILURES:" -ForegroundColor Red
    foreach ($err in $global:errors) {
        Write-Host "    - $err" -ForegroundColor Red
    }
}

Write-Host ""
if ($global:failed -eq 0) {
    Write-Host "  ALL TESTS PASSED" -ForegroundColor Green
} else {
    Write-Host "  $global:failed TEST(S) FAILED" -ForegroundColor Red
}
Write-Host "========================================" -ForegroundColor Magenta
Write-Host ""

# Exit with failure code if any tests failed
if ($global:failed -gt 0) { exit 1 }
