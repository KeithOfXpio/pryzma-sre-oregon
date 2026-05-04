// POST /api/admin/seed
// Seeds Oregon ROADS code tables, validation rules, and test data
// Idempotent — safe to run multiple times

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function POST() {
  try {
    const results: string[] = [];

    // ============================================
    // 0. Run pending migrations (idempotent)
    // ============================================

    await query(`ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS submission_status VARCHAR(20) DEFAULT 'pending'`);
    await query(`ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS last_submitted_at TIMESTAMPTZ`);
    await query(`ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS last_batch_id INTEGER`);
    await query(`ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS last_submission_result TEXT`);
    await query(`ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS data_hash VARCHAR(64)`);
    await query(`ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS last_submitted_hash VARCHAR(64)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_client_profiles_submission_status ON client_profiles(submission_status)`);
    // Widen rendering_provider_id to fit 10-digit NPI (was VARCHAR(9), too narrow by one)
    await query(`ALTER TABLE behavioral_health_data ALTER COLUMN rendering_provider_id TYPE VARCHAR(20)`);
    await query(`ALTER TABLE non_medicaid_services ALTER COLUMN rendering_provider_id TYPE VARCHAR(20)`);
    // External-system identity tracking. EHRs (AMD, NextGen, ...) own their own
    // patient IDs; we need to detect merges/splits without trusting any single
    // ID as stable. Store the EHR's IDs alongside our own client_profile row so
    // mismatches can be flagged.
    await query(`ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS external_ids JSONB DEFAULT '{}'::jsonb`);
    // EDI Spec v1.52 p.17: an error-free STATUS transaction must be received
    // before ROADS will accept an NMS record for that client. We track when a
    // client first received an OHA acceptance — once set, NMS submissions are
    // unblocked for the lifetime of that client's enrollment.
    await query(`ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS nms_eligible_at TIMESTAMPTZ`);
    // Track which NMS records have been included in a SERVICE batch so the
    // pipeline doesn't resubmit them. Spec p.15: NMS Transaction IDs are
    // globally unique, so resubmission would be both illegal and detectable.
    await query(`
      CREATE TABLE IF NOT EXISTS nms_batch_items (
        id SERIAL PRIMARY KEY,
        batch_id INTEGER REFERENCES batches(id) ON DELETE CASCADE,
        nms_id INTEGER REFERENCES non_medicaid_services(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (batch_id, nms_id)
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_nms_batch_items_nms ON nms_batch_items(nms_id)`);
    // intake_errors: Pryzma-side errors caught BEFORE ROADS submission
    await query(`
      CREATE TABLE IF NOT EXISTS intake_errors (
        id SERIAL PRIMARY KEY,
        client_profile_id INTEGER REFERENCES client_profiles(id) ON DELETE SET NULL,
        facility_id VARCHAR(15),
        segment VARCHAR(5),
        field_name VARCHAR(100),
        error_message TEXT NOT NULL,
        source VARCHAR(20) NOT NULL DEFAULT 'validation',
        resolved BOOLEAN NOT NULL DEFAULT false,
        resolved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_intake_errors_unresolved ON intake_errors(resolved, created_at DESC)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_intake_errors_client ON intake_errors(client_profile_id)`);
    results.push('Migrations: submission tracking columns verified, rendering_provider_id widened, intake_errors table created');

    // Deduplicate validation_rules (multiple seed runs created dupes)
    await query(`
      DELETE FROM validation_rules a USING validation_rules b
      WHERE a.id > b.id
        AND a.segment = b.segment
        AND a.field_name = b.field_name
        AND a.rule_type = b.rule_type
    `);
    // Add unique constraint to prevent future dupes
    await query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_validation_rules_unique
      ON validation_rules (segment, field_name, rule_type)
    `);
    results.push('Validation rules: deduplicated and unique constraint added');

    // ============================================
    // 1. Seed Code Tables
    // ============================================

    const codeTables = [
      {
        table_name: 'gender_identity',
        segment: 'CPD',
        field_number: 19,
        description: 'Gender Identity (CPD field 19)',
        values: [
          { code: '01', description: 'Man' },
          { code: '02', description: 'Woman' },
          { code: '03', description: 'Non-Binary' },
          { code: '04', description: 'Transgender Man' },
          { code: '05', description: 'Transgender Woman' },
          { code: '06', description: 'Two-Spirit' },
          { code: '07', description: 'Another Gender Identity' },
          { code: '97', description: 'Unknown' },
          { code: '98', description: 'Choose Not to Answer' },
        ],
      },
      {
        table_name: 'client_tx_status',
        segment: 'CPD',
        field_number: 27,
        description: 'Client Treatment Status (CPD field 27)',
        values: [
          { code: '01', description: 'Active/Received Tx in Past 90 Days' },
          { code: '02', description: 'Missing/No Shows 30 Days or More' },
          { code: '03', description: 'Tx Completed' },
          { code: '04', description: 'Assessment' },
          { code: '05', description: 'Left Against Professional Advice' },
          { code: '06', description: 'Service Discontinued by Facility' },
          { code: '07', description: 'Transferred to Another Program or Facility' },
          { code: '08', description: 'Incarcerated' },
          { code: '09', description: 'Aged Out' },
          { code: '10', description: 'Death' },
          { code: '11', description: 'Involuntary Services' },
          { code: '12', description: 'Mobile Crisis' },
          { code: '13', description: 'Stabilization Services' },
          { code: '14', description: 'BHRN Active' },
          { code: '15', description: 'BHRN Discharged' },
          { code: '16', description: 'BHRN Screening Services' },
        ],
      },
      {
        table_name: 'county',
        segment: 'CPD',
        field_number: 17,
        description: 'Oregon County Code (CPD fields 17, 18)',
        values: [
          { code: '01', description: 'Baker' }, { code: '03', description: 'Benton' },
          { code: '05', description: 'Clackamas' }, { code: '07', description: 'Clatsop' },
          { code: '09', description: 'Columbia' }, { code: '11', description: 'Coos' },
          { code: '13', description: 'Crook' }, { code: '15', description: 'Curry' },
          { code: '17', description: 'Deschutes' }, { code: '19', description: 'Douglas' },
          { code: '21', description: 'Gilliam' }, { code: '23', description: 'Grant' },
          { code: '25', description: 'Harney' }, { code: '27', description: 'Hood River' },
          { code: '29', description: 'Jackson' }, { code: '31', description: 'Jefferson' },
          { code: '33', description: 'Josephine' }, { code: '35', description: 'Klamath' },
          { code: '37', description: 'Lake' }, { code: '39', description: 'Lane' },
          { code: '41', description: 'Lincoln' }, { code: '43', description: 'Linn' },
          { code: '45', description: 'Malheur' }, { code: '47', description: 'Marion' },
          { code: '49', description: 'Morrow' }, { code: '51', description: 'Multnomah' },
          { code: '53', description: 'Polk' }, { code: '55', description: 'Sherman' },
          { code: '57', description: 'Tillamook' }, { code: '59', description: 'Umatilla' },
          { code: '61', description: 'Union' }, { code: '63', description: 'Wallowa' },
          { code: '65', description: 'Wasco' }, { code: '67', description: 'Washington' },
          { code: '69', description: 'Wheeler' }, { code: '71', description: 'Yamhill' },
        ],
      },
      {
        table_name: 'marital_status',
        segment: 'CPD',
        field_number: 21,
        description: 'Marital Status (CPD field 21)',
        values: [
          { code: 'Never Married', description: 'Never Married' },
          { code: 'Now Married', description: 'Now Married' },
          { code: 'Separated', description: 'Separated' },
          { code: 'Divorced', description: 'Divorced' },
          { code: 'Widowed', description: 'Widowed' },
          { code: 'Unknown', description: 'Unknown' },
        ],
      },
      {
        table_name: 'primary_race_ethnicity',
        segment: 'CPD',
        field_number: 22,
        description: 'Primary Race/Ethnicity (CPD field 22)',
        values: [
          { code: '04', description: 'Black or African American' },
          { code: '05', description: 'American Indian or Alaska Native' },
          { code: '06', description: 'Asian' },
          { code: '11', description: 'Hispanic or Latino/a/x' },
          { code: '31', description: 'Middle Eastern or North African' },
          { code: '38', description: 'Native Hawaiian' },
          { code: '39', description: 'Pacific Islander' },
          { code: '47', description: 'White' },
          { code: '96', description: 'Another Race or Ethnicity' },
          { code: '97', description: 'Unknown' },
          { code: '98', description: 'Choose Not to Answer' },
        ],
      },
      {
        table_name: 'living_arrangement',
        segment: 'CPD',
        field_number: 29,
        description: 'Living Arrangement (CPD field 29, revised v1.37)',
        values: [
          { code: '01', description: 'Transient/Homeless' },
          { code: '02', description: 'Foster Home' },
          { code: '03', description: 'Residential Facility' },
          { code: '04', description: 'Jail' },
          { code: '05', description: 'Prison' },
          { code: '06', description: 'Room and board' },
          { code: '07', description: 'Supported Housing' },
          { code: '08', description: 'Supportive Housing (scattered site)' },
          { code: '09', description: 'Supportive Housing (congregate site)' },
          { code: '10', description: 'Alcohol and Drug Free Housing' },
          { code: '11', description: 'Oxford Home' },
          { code: '13', description: 'Private Residence (at home)' },
          { code: '14', description: 'Private Residence (with relative)' },
          { code: '15', description: 'Private Residence (with non-relative)' },
          { code: '16', description: 'Residential Facility (SUD)' },
          { code: '17', description: 'Residential Facility (BRS)' },
          { code: '18', description: 'Residential Facility (CSEC)' },
          { code: '19', description: 'Residential Facility (PRTS)' },
          { code: '20', description: 'Residential Facility (SCIP/SAIP)' },
          { code: '21', description: 'Residential Facility (SRTF for YAT)' },
          { code: '22', description: 'Residential Facility (RTH for YAT)' },
          { code: '23', description: 'Secure Residential (SRTF Adult)' },
          { code: '24', description: 'Residential Sub-Acute Care Facility' },
          { code: '25', description: 'DHS Temporary Lodging/Shelter' },
          { code: '26', description: 'Assisted Living Facility' },
          { code: '27', description: 'Adoptive Family' },
          { code: '28', description: 'Not Listed' },
          { code: '29', description: 'Client Unable to Answer' },
          { code: '30', description: 'Client Declined to Answer' },
          { code: '31', description: 'Did Not Ask' },
          { code: '32', description: 'BHRN-Funded Housing' },
          { code: '33', description: 'Private Residence with BHRN Rental Assistance' },
          { code: '99', description: 'Unknown' },
        ],
      },
      {
        table_name: 'competitive_employment',
        segment: 'CPD',
        field_number: 28,
        description: 'Competitive Employment (CPD field 28)',
        values: [
          { code: '01', description: 'Full time' },
          { code: '02', description: 'Part Time' },
          { code: '03', description: 'Unemployed' },
          { code: '04', description: 'Homemaker' },
          { code: '05', description: 'Student' },
          { code: '06', description: 'Retired' },
          { code: '07', description: 'Disabled (unable to work for physical or psychological reasons)' },
          { code: '08', description: 'Hospital Patient or Resident of Other Institutions' },
          { code: '09', description: 'Other Reported Classification (e.g. volunteers)' },
          { code: '10', description: 'Sheltered/Non-Competitive Labor' },
          { code: '11', description: 'Not in labor force' },
          { code: '99', description: 'Unknown' },
        ],
      },
      {
        table_name: 'substance',
        segment: 'ADD',
        field_number: 2,
        description: 'Substance Problem (ADD field 2.01, EDI v2 4-digit SUDS codes)',
        values: [
          { code: '0201', description: 'Alcohol' },
          { code: '0301', description: 'Crack' },
          { code: '0302', description: 'Other Cocaine' },
          { code: '0401', description: 'Marijuana/Hashish, THC and any other cannabis sativa' },
          { code: '0501', description: 'Heroin' },
          { code: '0601', description: 'Non-Prescription Methadone' },
          { code: '0701', description: 'Codeine' },
          { code: '0702', description: 'Propoxyphene (Darvon)' },
          { code: '0703', description: 'Oxycodone (Oxycontin)' },
          { code: '0704', description: 'Meperidine (Demerol)' },
          { code: '0705', description: 'Hydromorphone (Dilaudid)' },
          { code: '0706', description: 'Butorphanol, morphine, opium, other narcotic analgesics' },
          { code: '0707', description: 'Pentazocine (Talwin)' },
          { code: '0708', description: 'Hydrocodone (Vicodin)' },
          { code: '0709', description: 'Tramadol (Ultram)' },
          { code: '0710', description: 'Buprenorphine (Subutex, Suboxone)' },
          { code: '0799', description: 'Fentanyl' },
          { code: '0801', description: 'PCP' },
          { code: '0901', description: 'LSD' },
          { code: '0902', description: 'DMT, mescaline, peyote, psilocybin, STP, other hallucinogens' },
          { code: '1001', description: 'Methamphetamine/Speed' },
          { code: '1101', description: 'Amphetamine' },
          { code: '1103', description: 'MDMA (Ecstasy)' },
          { code: '1109', description: 'Bath Salts, phenmetrazine, and other amines' },
          { code: '1201', description: 'Other Stimulants' },
          { code: '1202', description: 'Methylphenidate (Ritalin)' },
          { code: '1301', description: 'Alprazolam (Xanax)' },
          { code: '1302', description: 'Chlordiazepoxide (Librium)' },
          { code: '1303', description: 'Clorazepate (Tranzene)' },
          { code: '1304', description: 'Diazepam (Valium)' },
          { code: '1305', description: 'Flurazepam (Dalmane)' },
          { code: '1306', description: 'Lorazepam (Ativan)' },
          { code: '1307', description: 'Triazolam (Halcion)' },
          { code: '1308', description: 'Halazepam, oxazepam, other Benzodiazepines' },
          { code: '1309', description: 'Flunitrazepam (Rohypnol)' },
          { code: '1310', description: 'Clonazepam (Klonopin, Rivotril)' },
          { code: '1401', description: 'Meprobamate (Miltown)' },
          { code: '1403', description: 'Other non-benzodiazepine tranquilizers' },
          { code: '1501', description: 'Phenobarbital' },
          { code: '1502', description: 'Secobarbital/Amobarbital (Tuinal)' },
          { code: '1503', description: 'Secobarbital (Seconal)' },
          { code: '1509', description: 'Amobarbital, pentobarbital, other barbiturate sedatives' },
          { code: '1601', description: 'Ethchlorvynol (Placidyl)' },
          { code: '1602', description: 'Glutethimide (Doriden)' },
          { code: '1603', description: 'Methaqualone (Quaalude)' },
          { code: '1604', description: 'Chloral hydrate, other Non-Barbiturate Sedatives/hypnotics' },
          { code: '1701', description: 'Aerosols' },
          { code: '1702', description: 'Nitrites' },
          { code: '1703', description: 'Gasoline, glue, other inappropriately inhaled products' },
          { code: '1704', description: 'Solvents (paint thinner and other solvents)' },
          { code: '1705', description: 'Anesthetics (chloroform, ether, nitrous oxide)' },
          { code: '1801', description: 'Diphenhydramine' },
          { code: '1809', description: 'Other antihistamines, aspirin, DXM, Ephedrine, sleep aids, other OTC' },
          { code: '2001', description: 'Diphenylhydantoin/Phenytoin (Dilantin)' },
          { code: '2002', description: 'Synthetic Cannabinoid "Spice", Carisoprodol, other drugs' },
          { code: '2003', description: 'GHB/GBL (gamma-hydroxybutyrate)' },
          { code: '2004', description: 'Ketamine (Special K)' },
          { code: '9997', description: 'Unknown' },
          { code: '9998', description: 'Not collected' },
        ],
      },
      {
        table_name: 'primary_health_insurance',
        segment: 'BHD',
        field_number: 15,
        description: 'Primary Health Insurance (BHD field 15, MCD field 5, SSI field 7, BRN field 17)',
        values: [
          { code: '1', description: 'Private Insurance/Managed Care Organization' },
          { code: '2', description: 'Medicare' },
          { code: '3', description: 'Medicaid/OHP' },
          { code: '4', description: 'Other (e.g., TRICARE - VA, CHAMPUS)' },
          { code: '5', description: 'None' },
          { code: '6', description: 'Blue Cross/Blue Shield' },
          { code: '7', description: 'Health Maintenance Organization (HMO)' },
          { code: '9', description: 'Unknown' },
        ],
      },
      {
        table_name: 'veteran',
        segment: 'CPD',
        field_number: 26,
        description: 'Veteran Status (CPD field 26)',
        values: [
          { code: 'Yes', description: 'Yes' },
          { code: 'No', description: 'No' },
        ],
      },
      {
        table_name: 'tobacco_use',
        segment: 'BHD',
        field_number: 17,
        description: 'Tobacco Use (BHD field 17)',
        values: [
          { code: 'Yes', description: 'Yes' },
          { code: 'No', description: 'No' },
          { code: 'UNK', description: 'Unknown' },
        ],
      },
      {
        table_name: 'addiction_loc',
        segment: 'ADD',
        field_number: 3,
        description: 'Addiction Assessed/Current LOC (ADD fields 3, 4; ASAM 3rd + 4th Edition, v1.38)',
        values: [
          { code: '01', description: 'ASAM 3rd: Level 0.5 Early Intervention' },
          { code: '02', description: 'ASAM 3rd: OTS Opioid Treatment Services' },
          { code: '03', description: 'ASAM 3rd: Level 1 Outpatient Services' },
          { code: '04', description: 'ASAM 3rd: Level 2.1 Intensive Outpatient Services' },
          { code: '05', description: 'ASAM 3rd: Level 2.5 Day Treatment Outpatient Services' },
          { code: '06', description: 'ASAM 3rd: Level 3.1 Clinically Managed Low-Intensity Residential' },
          { code: '07', description: 'ASAM 3rd: Level 3.3 Population-Specific High-Intensity Residential' },
          { code: '08', description: 'ASAM 3rd: Level 3.5 High-Intensity Residential' },
          { code: '09', description: 'ASAM 3rd: Level 3.7 Medically Monitored Intensive Inpatient' },
          { code: '10', description: 'ASAM 3rd: Level 4 Medically Managed Intensive Inpatient' },
          { code: '11', description: 'ASAM 3rd: Level 1-WM Ambulatory WM without Monitoring' },
          { code: '12', description: 'ASAM 3rd: Level 2-WM Ambulatory WM with Monitoring' },
          { code: '14', description: 'ASAM 3rd: Level 4-WM Medically Managed Intensive Inpatient WM' },
          { code: '15', description: 'ASAM 3rd: Level 3.2-WM Clinically Managed Residential WM' },
          { code: '16', description: 'ASAM 3rd: Level 3.7-WM Medically Monitored Inpatient WM' },
          { code: '17', description: 'ASAM 4th: Level 1.0 Long-Term Remission Monitoring' },
          { code: '18', description: 'ASAM 4th: Level 1.5 Outpatient Therapy' },
          { code: '19', description: 'ASAM 4th: Level 1.7 Medically Managed Outpatient' },
          { code: '20', description: 'ASAM 4th: Level 2.1 Intensive Outpatient (IOP)' },
          { code: '21', description: 'ASAM 4th: Level 2.5 High-Intensity Outpatient (HIOP)' },
          { code: '22', description: 'ASAM 4th: Level 2.7 Medically Managed Intensive Outpatient' },
          { code: '23', description: 'ASAM 4th: Level 3.1 Clinically Managed Low-Intensity Residential' },
          { code: '24', description: 'ASAM 4th: Level 3.5 Clinically Managed Medium to High-Intensity Residential' },
          { code: '25', description: 'ASAM 4th: Level 3.7 Medically Managed Residential' },
          { code: '26', description: 'ASAM 4th: Level 4.0 Medically Managed Inpatient' },
        ],
      },
      {
        table_name: 'enrolled_in_stabilization',
        segment: 'MOB',
        field_number: 25,
        description: 'Was the Individual Enrolled in Stabilization Services? (MOB field 25, updated v1.39)',
        values: [
          { code: '01', description: 'Yes' },
          { code: '02', description: 'No, did not meet criteria' },
          { code: '03', description: 'No, already receiving BH care' },
          { code: '04', description: 'Referred but family declined' },
          { code: '99', description: 'Unknown' },
        ],
      },
    ];

    for (const table of codeTables) {
      // Upsert code table
      const tableResult = await query(`
        INSERT INTO code_tables (table_name, segment, field_number, description)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (table_name) DO UPDATE SET
          segment = EXCLUDED.segment,
          field_number = EXCLUDED.field_number,
          description = EXCLUDED.description
        RETURNING id
      `, [table.table_name, table.segment, table.field_number, table.description]);

      const tableId = tableResult.rows[0].id;

      // Upsert code values
      for (const val of table.values) {
        await query(`
          INSERT INTO code_values (code_table_id, code, description, display_text)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT (code_table_id, code) DO UPDATE SET
            description = EXCLUDED.description,
            display_text = EXCLUDED.display_text
        `, [tableId, val.code, val.description, val.description]);
      }

      results.push(`Code table: ${table.table_name} (${table.values.length} values)`);
    }

    // ============================================
    // 2. Seed Validation Rules (CPD segment)
    // ============================================

    const validationRules = [
      { segment: 'CPD', field_number: 2, field_name: 'facility_id', rule_type: 'required', severity: 'error', description: 'Facility ID is required', error_message_template: 'Facility ID (9-digit MMIS) is required' },
      { segment: 'CPD', field_number: 4, field_name: 'transaction_id', rule_type: 'required', severity: 'error', description: 'Status Transaction ID is required', error_message_template: 'Transaction ID must be 1-50 characters and unique within batch' },
      { segment: 'CPD', field_number: 7, field_name: 'last_name', rule_type: 'required', severity: 'error', description: 'Last Name is required', error_message_template: 'Last Name is required' },
      { segment: 'CPD', field_number: 8, field_name: 'first_name', rule_type: 'required', severity: 'error', description: 'First Name is required', error_message_template: 'First Name is required' },
      { segment: 'CPD', field_number: 13, field_name: 'date_of_birth', rule_type: 'date', severity: 'error', description: 'Date of Birth must be valid CCYYMMDD', error_message_template: 'Date of Birth must be valid CCYYMMDD and not in the future' },
      { segment: 'CPD', field_number: 13, field_name: 'date_of_birth', rule_type: 'required', severity: 'error', description: 'Date of Birth is required', error_message_template: 'Date of Birth is required' },
      { segment: 'CPD', field_number: 14, field_name: 'ssn', rule_type: 'format', severity: 'warning', description: 'SSN must be 9 digits', error_message_template: 'SSN must be 9 digits without dashes', validation_regex: '^\\d{9}$' },
      { segment: 'CPD', field_number: 15, field_name: 'client_id', rule_type: 'required', severity: 'error', description: 'Client ID is required', error_message_template: 'Client ID is required and must be unique per facility' },
      { segment: 'CPD', field_number: 17, field_name: 'county_of_residence', rule_type: 'code_table', severity: 'error', description: 'County of Residence must be valid OR county code', error_message_template: 'County of Residence must be a valid Oregon county code', code_table_name: 'county' },
      { segment: 'CPD', field_number: 17, field_name: 'county_of_residence', rule_type: 'required', severity: 'error', description: 'County of Residence is required', error_message_template: 'County of Residence is required' },
      { segment: 'CPD', field_number: 18, field_name: 'county_of_responsibility', rule_type: 'required', severity: 'error', description: 'County of Responsibility is required', error_message_template: 'County of Responsibility is required' },
      { segment: 'CPD', field_number: 18, field_name: 'county_of_responsibility', rule_type: 'code_table', severity: 'error', description: 'County of Responsibility must be valid OR county code', error_message_template: 'County of Responsibility must be a valid Oregon county code', code_table_name: 'county' },
      { segment: 'CPD', field_number: 19, field_name: 'gender_identity', rule_type: 'code_table', severity: 'error', description: 'Gender Identity must be valid code', error_message_template: 'Gender Identity must be a valid code', code_table_name: 'gender_identity' },
      { segment: 'CPD', field_number: 19, field_name: 'gender_identity', rule_type: 'required', severity: 'error', description: 'Gender Identity is required', error_message_template: 'Gender Identity is required' },
      { segment: 'CPD', field_number: 21, field_name: 'marital_status', rule_type: 'required', severity: 'error', description: 'Marital Status is required', error_message_template: 'Marital Status is required for behavioral health / SUD treatment types' },
      { segment: 'CPD', field_number: 21, field_name: 'marital_status', rule_type: 'code_table', severity: 'error', description: 'Marital Status must be valid value', error_message_template: 'Marital Status must be one of: Never Married, Now Married, Separated, Divorced, Widowed, Unknown', code_table_name: 'marital_status' },
      { segment: 'CPD', field_number: 22, field_name: 'primary_race_ethnicity', rule_type: 'required', severity: 'error', description: 'Primary Race/Ethnicity is required', error_message_template: 'Primary Race/Ethnicity is required' },
      { segment: 'CPD', field_number: 22, field_name: 'primary_race_ethnicity', rule_type: 'code_table', severity: 'error', description: 'Primary Race/Ethnicity must be valid code', error_message_template: 'Primary Race/Ethnicity must be a valid code', code_table_name: 'primary_race_ethnicity' },
      { segment: 'CPD', field_number: 27, field_name: 'client_tx_status', rule_type: 'code_table', severity: 'error', description: 'Client Tx Status must be valid', error_message_template: 'Client Tx Status must be a valid code (01-11)', code_table_name: 'client_tx_status' },
      { segment: 'CPD', field_number: 27, field_name: 'client_tx_status', rule_type: 'required', severity: 'error', description: 'Client Tx Status is required', error_message_template: 'Client Tx Status is required' },
      { segment: 'CPD', field_number: 26, field_name: 'veteran', rule_type: 'required', severity: 'error', description: 'Veteran status is required (CPD field 26)', error_message_template: 'Veteran status is required — capture in EHR intake form' },
      { segment: 'CPD', field_number: 28, field_name: 'competitive_employment', rule_type: 'required', severity: 'error', description: 'Competitive Employment is required (CPD field 28)', error_message_template: 'Competitive Employment is required — capture in EHR intake form' },
      { segment: 'CPD', field_number: 28, field_name: 'competitive_employment', rule_type: 'code_table', severity: 'error', description: 'Competitive Employment must be valid code', error_message_template: 'Competitive Employment must be a valid code from the competitive_employment table', code_table_name: 'competitive_employment' },
      { segment: 'CPD', field_number: 29, field_name: 'living_arrangement', rule_type: 'required', severity: 'error', description: 'Living Arrangement is required (CPD field 29)', error_message_template: 'Living Arrangement is required — capture in EHR intake form' },
      { segment: 'CPD', field_number: 29, field_name: 'living_arrangement', rule_type: 'code_table', severity: 'error', description: 'Living Arrangement must be valid code (v1.37)', error_message_template: 'Living Arrangement must be a valid code from the living_arrangement table', code_table_name: 'living_arrangement' },
      { segment: 'CPD', field_number: 31, field_name: 'assessment_screening_date', rule_type: 'conditional', severity: 'error', description: 'Assessment/Screening Date required when Client Tx Status is 04=Assessment or 16=BHRN Screening (v1.37)', error_message_template: 'Assessment/Screening Date is required when Client Tx Status is 04 or 16' },
      { segment: 'CPD', field_number: 33, field_name: 'screening_time', rule_type: 'conditional', severity: 'error', description: 'Screening Time required when Client Tx Status is 16=BHRN Screening Services (v1.37)', error_message_template: 'Screening Time (HHMM) is required when Client Tx Status is 16' },
      { segment: 'BHD', field_number: 6, field_name: 'bh_date_of_admission', rule_type: 'required', severity: 'error', description: 'BH Date of Admission is required', error_message_template: 'BH Date of Admission is required' },
      { segment: 'BHD', field_number: 6, field_name: 'bh_date_of_admission', rule_type: 'date', severity: 'error', description: 'BH Date of Admission must be valid', error_message_template: 'BH Date of Admission must be valid CCYYMMDD' },
      { segment: 'BHD', field_number: 15, field_name: 'primary_insurance', rule_type: 'required', severity: 'error', description: 'Primary Health Insurance is required (BHD field 15)', error_message_template: 'Primary Health Insurance is required' },
      { segment: 'BHD', field_number: 15, field_name: 'primary_insurance', rule_type: 'code_table', severity: 'error', description: 'Primary Health Insurance must be valid code', error_message_template: 'Primary Health Insurance must be a valid insurance code', code_table_name: 'primary_health_insurance' },
      { segment: 'BHD', field_number: 17, field_name: 'tobacco_use', rule_type: 'required', severity: 'error', description: 'Tobacco Use is required (BHD field 17)', error_message_template: 'Tobacco Use is required' },
      { segment: 'BHD', field_number: 17, field_name: 'tobacco_use', rule_type: 'code_table', severity: 'error', description: 'Tobacco Use must be valid value', error_message_template: 'Tobacco Use must be Yes, No, or UNK', code_table_name: 'tobacco_use' },
      { segment: 'BHD', field_number: 18, field_name: 'pregnant', rule_type: 'conditional', severity: 'error', description: 'Pregnant required when Gender Identity is female (02)', error_message_template: 'Pregnant is required when Gender Identity is female (02)' },
      { segment: 'BHD', field_number: 30, field_name: 'treatment_service_setting', rule_type: 'required', severity: 'error', description: 'Treatment Service Setting is required (BHD field 30)', error_message_template: 'Treatment Service Setting is required' },
      { segment: 'BHD', field_number: 33, field_name: 'rendering_provider_id', rule_type: 'required', severity: 'error', description: 'Rendering Provider ID is required (BHD field 33)', error_message_template: 'Rendering Provider ID is required' },
      { segment: 'BHD', field_number: 33, field_name: 'rendering_provider_id', rule_type: 'format', severity: 'error', description: 'Rendering Provider ID must be 9 digits per spec', error_message_template: 'Rendering Provider ID must be exactly 9 digits', validation_regex: '^\\d{9}$' },
      { segment: 'BHD', field_number: 24, field_name: 'diagnosis', rule_type: 'required', severity: 'error', description: 'Diagnosis is required for BHD', error_message_template: 'At least one ICD-10 diagnosis is required' },
      { segment: 'BHD', field_number: 27, field_name: 'last_seen_date', rule_type: 'conditional', severity: 'error', description: 'Client Last Contact Date BH required when Discharge Date provided (v1.38)', error_message_template: 'Client Last Contact Date BH is required when BH Discharge Date is provided' },
      { segment: 'BHD', field_number: 28, field_name: 'substance_use_reported', rule_type: 'format', severity: 'error', description: 'Substance Use Reported must be Yes, No, or UNK (v1.31)', error_message_template: 'Substance Use Reported must be Yes, No, or UNK', validation_regex: '^(Yes|No|UNK)$' },
      { segment: 'ADD', field_number: 3, field_name: 'addiction_assessed_loc', rule_type: 'code_table', severity: 'error', description: 'Addiction Assessed LOC must be valid ASAM code (3rd or 4th edition, v1.38)', error_message_template: 'Addiction Assessed LOC must be a valid ASAM level of care code', code_table_name: 'addiction_loc' },
      { segment: 'ADD', field_number: 4, field_name: 'addiction_current_loc', rule_type: 'code_table', severity: 'error', description: 'Addiction Current LOC must be valid ASAM code (3rd or 4th edition, v1.38)', error_message_template: 'Addiction Current LOC must be a valid ASAM level of care code', code_table_name: 'addiction_loc' },
    ];

    // Hook conditional JSON onto the rule definitions that need it. Done here
    // (vs inline) so the rule list above stays one-line-per-rule and readable.
    const conditionMap: Record<string, Record<string, unknown>> = {
      'BHD-18-pregnant-conditional': { when_field: 'gender_identity', when_value: '02', then_required: true },
      'CPD-31-assessment_screening_date-conditional': { when_field: 'client_tx_status', when_value: ['04', '16'], then_required: true },
      'CPD-33-screening_time-conditional': { when_field: 'client_tx_status', when_value: '16', then_required: true },
      'BHD-27-last_seen_date-conditional': { when_field: 'bh_discharge_date', when_value: '*', then_required: true },
    };

    for (const rule of validationRules) {
      const conditionKey = `${rule.segment}-${rule.field_number}-${rule.field_name}-${rule.rule_type}`;
      const conditionJson = rule.rule_type === 'conditional' ? conditionMap[conditionKey] : null;
      await query(`
        INSERT INTO validation_rules (segment, field_number, field_name, rule_type, severity, description, error_message_template, validation_regex, code_table_name, condition_json)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT DO NOTHING
      `, [
        rule.segment, rule.field_number, rule.field_name, rule.rule_type,
        rule.severity, rule.description, rule.error_message_template,
        (rule as any).validation_regex || null, (rule as any).code_table_name || null,
        conditionJson ? JSON.stringify(conditionJson) : null,
      ]);
    }
    results.push(`Validation rules: ${validationRules.length} rules`);

    // ============================================
    // 3. Seed Test Provider
    // ============================================

    await query(`
      INSERT INTO providers (facility_id, agency_name, contact_name, contact_phone, ehr_system, certification_status)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (facility_id) DO UPDATE SET
        agency_name = EXCLUDED.agency_name,
        contact_name = EXCLUDED.contact_name,
        updated_at = NOW()
    `, ['500703921', 'Test Oregon BH Provider', 'Peter Pan', '5039455960', 'CareLogic', 'pending']);
    results.push('Test provider: 500703921 (Test Oregon BH Provider)');

    // ============================================
    // 4. Seed Test API Key
    // ============================================

    await query(`
      INSERT INTO ehr_api_keys (api_key, provider_id, facility_id, ehr_system)
      VALUES ($1, (SELECT id FROM providers WHERE facility_id = '500703921'), $2, $3)
      ON CONFLICT (api_key) DO NOTHING
    `, ['or-roads-test-key-001', '500703921', 'CareLogic']);
    results.push('Test API key: or-roads-test-key-001');

    await query(`
      INSERT INTO ehr_api_keys (api_key, provider_id, facility_id, ehr_system)
      VALUES ($1, (SELECT id FROM providers WHERE facility_id = '500703921'), $2, $3)
      ON CONFLICT (api_key) DO NOTHING
    `, ['or-roads-amd-key-001', '500703921', 'AdvancedMD']);
    results.push('Test API key: or-roads-amd-key-001 (AdvancedMD)');

    // ============================================
    // 5. Seed Test Client (matches spec example)
    // ============================================

    await query(`
      INSERT INTO client_profiles (
        provider_id, facility_id, client_id, last_name, first_name, middle_name,
        last_name_at_birth, suffix, aliases, date_of_birth, ssn,
        client_medicaid_id, county_of_residence, county_of_responsibility,
        gender_identity, gender_identity_specified, marital_status,
        primary_race_ethnicity, veteran, client_tx_status,
        competitive_employment, living_arrangement, assessment_screening_date,
        zip_code_of_residence, treatment_type
      ) VALUES (
        (SELECT id FROM providers WHERE facility_id = '500703921'),
        '500703921', 'B1A87RI0QATIWQVO7NJ8', 'Smith', 'John', 'William',
        'Smith', '03', $1, '19950131', '860952788',
        '0810003K', '67', '51',
        '01', 'Male', 'Never Married',
        '47', 'No', '04',
        '01', '13', '20250413',
        '97007', 'behavioral_health'
      )
      ON CONFLICT (facility_id, client_id) DO UPDATE SET
        last_name = EXCLUDED.last_name,
        first_name = EXCLUDED.first_name,
        updated_at = NOW()
    `, [JSON.stringify([
      { alias_type: '05', first_name: 'Gabriel', middle_name: '', last_name: '' },
      { alias_type: '03', first_name: '', middle_name: '', last_name: 'Miller' },
    ])]);
    results.push('Test client: John William Smith (B1A87RI0QATIWQVO7NJ8)');

    return NextResponse.json({
      status: 'success',
      message: 'Oregon ROADS seed data loaded',
      results,
    });

  } catch (error) {
    console.error('Seed error:', error);
    return NextResponse.json(
      { error: 'Seed failed', detail: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
