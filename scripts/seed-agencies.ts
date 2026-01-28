// Seed multiple state agencies into the spec manager (PostgreSQL Version)
import { Pool } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error('DATABASE_URL environment variable is required');
  process.exit(1);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

// State agencies with their reporting requirements
const agencies = [
  {
    code: 'DBHDS',
    name: 'Virginia DBHDS',
    full_name: 'Department of Behavioral Health and Developmental Services',
    state_code: 'VA',
    agency_type: 'behavioral_health',
    website_url: 'https://dbhds.virginia.gov',
    spec_url: 'https://dbhds.virginia.gov/developmental-services/provider-development/electronic-health-record-ehr/',
    hl7_version: '2.8',
    message_types: JSON.stringify(['ADT^A01', 'ADT^A03', 'ADT^A08']),
    active: true,
  },
  {
    code: 'OHA-ROADS',
    name: 'Oregon OHA ROADS',
    full_name: 'Oregon Health Authority - ROADS (Recovery-Oriented Addiction Data System)',
    state_code: 'OR',
    agency_type: 'behavioral_health',
    website_url: 'https://www.oregon.gov/oha',
    spec_url: null,
    hl7_version: '2.5.1',
    message_types: JSON.stringify(['ADT^A01', 'ADT^A03', 'ADT^A04', 'ADT^A08']),
    active: true,
  },
  {
    code: 'IOWA-CDR',
    name: 'Iowa Central Data Repository',
    full_name: 'Iowa Department of Public Health - Central Data Repository',
    state_code: 'IA',
    agency_type: 'behavioral_health',
    website_url: 'https://hhs.iowa.gov',
    spec_url: null,
    hl7_version: '2.5.1',
    message_types: JSON.stringify(['ADT^A01', 'ADT^A03', 'ADT^A08']),
    active: true,
  },
  {
    code: 'AKAIMS',
    name: 'Alaska AKAIMS',
    full_name: 'Alaska Automated Information Management System',
    state_code: 'AK',
    agency_type: 'behavioral_health',
    website_url: 'https://dhss.alaska.gov/dbh',
    spec_url: null,
    hl7_version: '2.5.1',
    message_types: JSON.stringify(['ADT^A01', 'ADT^A03']),
    active: true,
  },
  {
    code: 'TEDS',
    name: 'Federal TEDS',
    full_name: 'Treatment Episode Data Set (SAMHSA)',
    state_code: 'US',
    agency_type: 'federal',
    website_url: 'https://www.samhsa.gov/data/data-we-collect/teds-treatment-episode-data-set',
    spec_url: 'https://www.samhsa.gov/data/sites/default/files/reports/rpt35314/2020_TEDS_Specifications.pdf',
    hl7_version: null,
    message_types: JSON.stringify(['TEDS-A', 'TEDS-D']),
    active: true,
  },
  {
    code: 'DARTS',
    name: 'Texas DARTS',
    full_name: 'Texas Department of State Health Services - DARTS SUD Reporting',
    state_code: 'TX',
    agency_type: 'behavioral_health',
    website_url: 'https://www.dshs.texas.gov',
    spec_url: null,
    hl7_version: '2.5.1',
    message_types: JSON.stringify(['ADT^A01', 'ADT^A03', 'ADT^A08']),
    active: true,
  },
];

async function seedAgencies() {
  let inserted = 0;
  let updated = 0;

  for (const agency of agencies) {
    // Check if agency exists
    const existingResult = await pool.query(
      'SELECT id FROM state_agencies WHERE code = $1',
      [agency.code]
    );
    const existing = existingResult.rows[0];

    if (existing) {
      // Update existing
      await pool.query(`
        UPDATE state_agencies SET
          name = $1, full_name = $2, state_code = $3, agency_type = $4,
          website_url = $5, spec_url = $6, hl7_version = $7, message_types = $8, active = $9, updated_at = NOW()
        WHERE code = $10
      `, [
        agency.name, agency.full_name, agency.state_code, agency.agency_type,
        agency.website_url, agency.spec_url, agency.hl7_version, agency.message_types, agency.active,
        agency.code
      ]);
      updated++;
    } else {
      // Insert new
      await pool.query(`
        INSERT INTO state_agencies (
          code, name, full_name, state_code, agency_type,
          website_url, spec_url, hl7_version, message_types, active
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `, [
        agency.code, agency.name, agency.full_name, agency.state_code, agency.agency_type,
        agency.website_url, agency.spec_url, agency.hl7_version, agency.message_types, agency.active
      ]);
      inserted++;
    }
  }

  // Add sample documents for each agency
  const docs = [
    { agency_code: 'DBHDS', title: 'DBHDS EDW Modernization CSB EHR Interface Design', version: '1.8', doc_type: 'specification' },
    { agency_code: 'OHA-ROADS', title: 'OHA ROADS EDI Data Dictionary and Business Rules', version: '1.36', doc_type: 'specification' },
    { agency_code: 'IOWA-CDR', title: 'Iowa Central Data Repository Requirements', version: '2020', doc_type: 'specification' },
    { agency_code: 'AKAIMS', title: 'AKAIMS Minimal Data Set Guide', version: '2018', doc_type: 'specification' },
    { agency_code: 'TEDS', title: 'TEDS Coding Instructions', version: '2020', doc_type: 'implementation_guide' },
    { agency_code: 'DARTS', title: 'DARTS Manual FY2023 SUD', version: 'FY2023', doc_type: 'specification' },
  ];

  let docsInserted = 0;
  for (const doc of docs) {
    // Get agency ID
    const agencyResult = await pool.query(
      'SELECT id FROM state_agencies WHERE code = $1',
      [doc.agency_code]
    );
    const agencyId = agencyResult.rows[0]?.id;

    if (agencyId) {
      // Check if document exists
      const existingDoc = await pool.query(
        'SELECT id FROM spec_documents WHERE agency_id = $1 AND title = $2 AND version = $3',
        [agencyId, doc.title, doc.version]
      );

      if (existingDoc.rows.length === 0) {
        await pool.query(`
          INSERT INTO spec_documents (agency_id, document_type, title, version, status)
          VALUES ($1, $2, $3, $4, 'active')
        `, [agencyId, doc.doc_type, doc.title, doc.version]);
        docsInserted++;
      }
    }
  }

  console.log(`✅ Agencies: ${inserted} inserted, ${updated} updated`);
  console.log(`✅ Documents: ${docsInserted} linked`);
  console.log('');
  console.log('States now in Spec Manager:');
  agencies.forEach(a => console.log(`   - ${a.state_code}: ${a.name}`));
  console.log('');
  console.log('View at: https://pryzma-sre-demo-production.up.railway.app/spec-manager/agencies');

  await pool.end();
}

seedAgencies().catch(err => {
  console.error('Error seeding agencies:', err);
  process.exit(1);
});
