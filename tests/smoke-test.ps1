## Pryzma SRE Smoke Test
## Quick 5-test check to run after every deploy or code change
## Verifies the critical path: auth -> extract -> validate -> pipeline -> data
##
## Usage:
##   .\tests\smoke-test.ps1                              # Against Railway
##   .\tests\smoke-test.ps1 -Base http://localhost:3000   # Against local

param(
    [string]$Base = "https://pryzma-sre-demo-production.up.railway.app"
)

$ErrorActionPreference = "Continue"
$pass = 0
$fail = 0

function Smoke-Test {
    param([string]$Name, [scriptblock]$Test)
    Write-Host "  $Name" -NoNewline
    try {
        & $Test
        Write-Host " OK" -ForegroundColor Green
        $script:pass++
    } catch {
        Write-Host " FAIL: $($_.Exception.Message)" -ForegroundColor Red
        $script:fail++
    }
}

Write-Host ""
Write-Host "PRYZMA SMOKE TEST" -ForegroundColor Cyan
Write-Host "Target: $Base" -ForegroundColor Cyan
Write-Host ""

Smoke-Test "1. Customers API responds" {
    $r = Invoke-RestMethod -Uri "$Base/api/customers" -TimeoutSec 10
    if ($r.customers.Count -lt 1) { throw "No customers returned" }
}

Smoke-Test "2. Code tables load" {
    $url = "$Base/api/lookups?agency_id=1" + "&table=gender"
    $r = Invoke-RestMethod -Uri $url -TimeoutSec 10
    if ($r.values.Count -lt 2) { throw "Gender table has fewer than 2 codes" }
}

Smoke-Test "3. Validation rules load" {
    $r = Invoke-RestMethod -Uri "$Base/api/validation" -TimeoutSec 10
    $rules = if ($r.data) { $r.data.rules } else { $r.rules }
    if ($rules.Count -lt 20) { throw "Expected 20+ rules, got $($rules.Count)" }
}

Smoke-Test "4. Extract accepts valid record" {
    $body = @{
        api_key = "pryzma-fairfax-demo-key-2025"
        agency_code = "23A"
        records = @(@{
            determined_msg_type = "A01"
            consumer_id = "SMOKE-001"
            visit_number = "V-SMOKE-001"
            first_name = "Smoke"
            last_name = "Test"
            date_of_birth = "19900101"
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
        })
    } | ConvertTo-Json -Depth 5
    $r = Invoke-RestMethod -Uri "$Base/api/v1/extract" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 20
    if ($r.accepted -lt 1) { throw "Expected accepted 1+, got $($r.accepted)" }
}

Smoke-Test "5. Pipeline generates output" {
    $body = @{ customer_id = 1; process_pending = $true } | ConvertTo-Json
    $r = Invoke-RestMethod -Uri "$Base/api/pipeline" -Method Post -Body $body -ContentType "application/json" -TimeoutSec 60
    if ($null -eq $r) { throw "Pipeline returned null" }
}

Write-Host ""
if ($fail -eq 0) {
    Write-Host "Result: $pass passed, $fail failed" -ForegroundColor Green
} else {
    Write-Host "Result: $pass passed, $fail failed" -ForegroundColor Red
}
Write-Host ""
if ($fail -gt 0) { exit 1 }
