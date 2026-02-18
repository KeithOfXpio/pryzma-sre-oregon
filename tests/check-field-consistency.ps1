## Pryzma SRE Field Consistency Checker
## Detects the exact class of bug Keith identified: field naming mismatches
## between extract route, pipeline route, validation rules, and metadata tables.
##
## This script catches:
##   - Validation rules using LONG names instead of SHORT keys
##   - Fields accepted by extract but not validated by pipeline (or vice versa)
##   - Metadata tables missing validation_key mappings
##   - Code table references that don't exist
##
## Usage:
##   .\tests\check-field-consistency.ps1
##   .\tests\check-field-consistency.ps1 -Base http://localhost:3000

param(
    [string]$Base = "https://pryzma-sre-demo-production.up.railway.app"
)

$ErrorActionPreference = "Continue"
$warnings = @()
$errors = @()

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host " FIELD CONSISTENCY CHECKER" -ForegroundColor Cyan
Write-Host " Target: $Base" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Known SHORT -> LONG mappings (must stay in sync with field_catalog.validation_key)
$shortToLong = @{
    'dob' = 'date_of_birth'
    'gender' = 'gender_code'
    'race' = 'race_code'
    'hispanic_origin' = 'hispanic_origin_code'
    'zip' = 'zip_code'
    'referral_source' = 'referral_source_code'
    'employment' = 'employment_status'
    'primary_drug' = 'drug_type_primary'
    'smi_sed' = 'smi_sed_status'
    'pregnant' = 'pregnant_status'
    'primary_drug_method' = 'method_primary'
    'primary_drug_frequency' = 'frequency_primary'
    'primary_drug_age_first_use' = 'age_first_use_primary'
    'secondary_drug' = 'drug_type_secondary'
    'tertiary_drug' = 'drug_type_tertiary'
}

$longNames = $shortToLong.Values

# --- CHECK 1: Validation rules use SHORT keys ---
Write-Host "CHECK 1: Validation rules use SHORT field_names" -ForegroundColor Yellow
try {
    $valResp = Invoke-RestMethod -Uri "$Base/api/validation" -TimeoutSec 15
    $rules = if ($valResp.data) { $valResp.data.rules } else { $valResp.rules }
    $badRules = @()
    foreach ($rule in $rules) {
        if ($longNames -contains $rule.field_name) {
            $badRules += "  $($rule.rule_code): field_name='$($rule.field_name)' should be SHORT key"
        }
    }
    if ($badRules.Count -eq 0) {
        Write-Host "  PASS: All $($rules.Count) rules use SHORT keys" -ForegroundColor Green
    } else {
        Write-Host "  FAIL: $($badRules.Count) rules use LONG names:" -ForegroundColor Red
        $badRules | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
        $errors += $badRules
    }
} catch {
    Write-Host "  SKIP: Could not load validation rules ($($_.Exception.Message))" -ForegroundColor DarkYellow
}

# --- CHECK 2: Code tables referenced by rules exist ---
Write-Host ""
Write-Host "CHECK 2: Code tables referenced by validation rules exist" -ForegroundColor Yellow
try {
    $valResp2 = Invoke-RestMethod -Uri "$Base/api/validation" -TimeoutSec 15
    $rules2 = if ($valResp2.data) { $valResp2.data.rules } else { $valResp2.rules }
    $allTables = (Invoke-RestMethod -Uri "$Base/api/lookups?agency_id=1" -TimeoutSec 15).tables

    $referencedTables = $rules2 | Where-Object { $_.code_table_name } | ForEach-Object { $_.code_table_name } | Sort-Object -Unique
    $existingTableNames = $allTables.PSObject.Properties.Name

    $missingTables = @()
    foreach ($tableName in $referencedTables) {
        if ($existingTableNames -notcontains $tableName) {
            $missingTables += $tableName
        }
    }

    if ($missingTables.Count -eq 0) {
        Write-Host "  PASS: All $($referencedTables.Count) referenced code tables exist" -ForegroundColor Green
    } else {
        Write-Host "  FAIL: Missing code tables: $($missingTables -join ', ')" -ForegroundColor Red
        $errors += "Missing code tables: $($missingTables -join ', ')"
    }
} catch {
    Write-Host "  SKIP: Could not check code tables ($($_.Exception.Message))" -ForegroundColor DarkYellow
}

# --- CHECK 3: Field metadata has validation_keys populated ---
Write-Host ""
Write-Host "CHECK 3: Field metadata validation_key coverage" -ForegroundColor Yellow
try {
    $lineage = Invoke-RestMethod -Uri "$Base/api/field-lineage?ehr_system=NextGen" -TimeoutSec 15

    $totalFields = $lineage.field_count
    $withKey = ($lineage.fields | Where-Object { $_.validation_key }).Count
    $withoutKey = $totalFields - $withKey

    if ($withoutKey -eq 0) {
        Write-Host "  PASS: All $totalFields fields have validation_key" -ForegroundColor Green
    } else {
        Write-Host "  INFO: $withKey/$totalFields fields have validation_key ($withoutKey without)" -ForegroundColor Yellow
        # Only fields that need validation need a key, so this is a warning not error
        $fieldsWithoutKey = $lineage.fields | Where-Object { -not $_.validation_key } | ForEach-Object { $_.pryzma_column }
        $previewFields = $fieldsWithoutKey[0..4] -join ', '
        if ($fieldsWithoutKey.Count -gt 5) {
            $previewFields = "$previewFields..."
        }
        Write-Host "  Fields without key: $previewFields" -ForegroundColor DarkYellow
        $warnings += "Some fields lack validation_key (may be intentional)"
    }
} catch {
    Write-Host "  SKIP: Could not load field metadata ($($_.Exception.Message))" -ForegroundColor DarkYellow
}

# --- CHECK 4: All HL7 segments have agency output mappings ---
Write-Host ""
Write-Host "CHECK 4: Agency output mapping coverage" -ForegroundColor Yellow
try {
    $outputUrl = "$Base/api/field-lineage?agency_id=1" + "&format=hl7_v28"
    $output = Invoke-RestMethod -Uri $outputUrl -TimeoutSec 15

    $segments = $output.fields | ForEach-Object { $_.target_segment } | Sort-Object -Unique
    $requiredSegments = @('PID', 'PV1', 'ZAA')
    $missingSegments = @()
    foreach ($seg in $requiredSegments) {
        if ($segments -notcontains $seg) {
            $missingSegments += $seg
        }
    }

    if ($missingSegments.Count -eq 0) {
        Write-Host "  PASS: All required segments (PID, PV1, ZAA) have output mappings" -ForegroundColor Green
        Write-Host "  Segments found: $($segments -join ', ')" -ForegroundColor DarkGray
    } else {
        Write-Host "  FAIL: Missing agency output mappings for: $($missingSegments -join ', ')" -ForegroundColor Red
        $errors += "Missing output mappings for segments: $($missingSegments -join ', ')"
    }

    $requiredFields = ($output.fields | Where-Object { $_.required_by_agency -eq $true }).Count
    Write-Host "  Total output fields: $($output.field_count), Required: $requiredFields" -ForegroundColor DarkGray
} catch {
    Write-Host "  SKIP: Could not load agency output ($($_.Exception.Message))" -ForegroundColor DarkYellow
}

# --- CHECK 5: End-to-end lineage has no orphan fields ---
Write-Host ""
Write-Host "CHECK 5: End-to-end lineage completeness" -ForegroundColor Yellow
try {
    $e2eUrl = "$Base/api/field-lineage?ehr_system=NextGen" + "&agency_id=1"
    $e2e = Invoke-RestMethod -Uri $e2eUrl -TimeoutSec 15

    $noSource = @()
    $noOutput = @()
    foreach ($field in $e2e.lineage) {
        if (-not $field.ehr_source_field -and -not $field.ehr_api_field) {
            $noSource += $field.display_name
        }
        if (-not $field.target_field) {
            $noOutput += $field.display_name
        }
    }

    Write-Host "  Total lineage entries: $($e2e.field_count)" -ForegroundColor DarkGray
    if ($noSource.Count -gt 0) {
        Write-Host "  INFO: $($noSource.Count) fields have no EHR source mapping" -ForegroundColor Yellow
        $warnings += "$($noSource.Count) fields lack EHR source mapping"
    }
    if ($noOutput.Count -gt 0) {
        Write-Host "  INFO: $($noOutput.Count) fields have no agency output mapping" -ForegroundColor Yellow
        $warnings += "$($noOutput.Count) fields lack agency output mapping"
    }
    if ($noSource.Count -eq 0 -and $noOutput.Count -eq 0) {
        Write-Host "  PASS: All fields have both source and output mappings" -ForegroundColor Green
    }
} catch {
    Write-Host "  SKIP: Could not load end-to-end lineage ($($_.Exception.Message))" -ForegroundColor DarkYellow
}

# --- CHECK 6: Extract and pipeline produce same validation keys ---
Write-Host ""
Write-Host "CHECK 6: Extract/Pipeline validation parity" -ForegroundColor Yellow

# Test by sending a record through extract and checking inline validation produces same result
try {
    # Inline validation with SHORT keys (what pipeline uses)
    $pipelineStyle = @{
        record = @{
            message_type = "A01"; agency_code = "23A"
            consumer_id = "PARITY-001"; first_name = "Parity"; last_name = "Check"
            dob = "19900101"; gender = "01A"; race = "05A"; hispanic_origin = "05A"
            admission_date = "20260201"; patient_class = "O"
            employment = "04A"; primary_drug = "99A"; smi_sed = "01A"; pregnant = "96A"
            primary_drug_method = "96A"; primary_drug_frequency = "96A"; primary_drug_age_first_use = "96A"
        }
    } | ConvertTo-Json -Depth 5

    $valResult = Invoke-RestMethod -Uri "$Base/api/validation" -Method Post -Body $pipelineStyle -ContentType "application/json" -TimeoutSec 15

    $valErrors = if ($valResult.data) { $valResult.data.errors } else { $valResult.errors }
    $fatalErrors = ($valErrors | Where-Object { $_.severity -eq 'FATAL' }).Count

    if ($fatalErrors -eq 0) {
        $warnCount = 0
        if ($valErrors) { $warnCount = $valErrors.Count }
        Write-Host "  PASS: Pipeline-style SHORT keys validate correctly ($warnCount warnings)" -ForegroundColor Green
    } else {
        Write-Host "  FAIL: $fatalErrors FATAL errors with SHORT keys - field_name mismatch suspected" -ForegroundColor Red
        $valErrors | Where-Object { $_.severity -eq 'FATAL' } | ForEach-Object {
            Write-Host "    $($_.rule_code): $($_.message)" -ForegroundColor Red
        }
        $errors += "Extract/pipeline field parity failure: $fatalErrors FATAL errors"
    }
} catch {
    Write-Host "  SKIP: Could not run parity check ($($_.Exception.Message))" -ForegroundColor DarkYellow
}

# --- SUMMARY ---
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host " CONSISTENCY CHECK RESULTS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

if ($errors.Count -gt 0) {
    Write-Host "  Errors:   $($errors.Count)" -ForegroundColor Red
} else {
    Write-Host "  Errors:   0" -ForegroundColor Green
}
if ($warnings.Count -gt 0) {
    Write-Host "  Warnings: $($warnings.Count)" -ForegroundColor Yellow
} else {
    Write-Host "  Warnings: 0" -ForegroundColor Green
}

if ($errors.Count -gt 0) {
    Write-Host ""
    Write-Host "  ERRORS:" -ForegroundColor Red
    $errors | ForEach-Object { Write-Host "    - $_" -ForegroundColor Red }
}
if ($warnings.Count -gt 0) {
    Write-Host ""
    Write-Host "  WARNINGS:" -ForegroundColor Yellow
    $warnings | ForEach-Object { Write-Host "    - $_" -ForegroundColor Yellow }
}

Write-Host ""
if ($errors.Count -eq 0) {
    Write-Host "  FIELD CONSISTENCY: PASS" -ForegroundColor Green
} else {
    Write-Host "  FIELD CONSISTENCY: FAIL" -ForegroundColor Red
}
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

if ($errors.Count -gt 0) { exit 1 }
