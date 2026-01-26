// Seed multiple state agencies into the spec manager
import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'database', 'pryzma-sre.db');
const db = new Database(DB_PATH);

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
    active: 1,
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
    active: 1,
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
    active: 1,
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
    active: 1,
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
    active: 1,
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
    active: 1,
  },
];

// Insert agencies
const insertAgency = db.prepare(`
  INSERT OR REPLACE INTO state_agencies (
    code, name, full_name, state_code, agency_type,
    website_url, spec_url, hl7_version, message_types, active
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

let inserted = 0;
let updated = 0;

for (const agency of agencies) {
  const existing = db.prepare('SELECT id FROM state_agencies WHERE code = ?').get(agency.code);

  insertAgency.run(
    agency.code,
    agency.name,
    agency.full_name,
    agency.state_code,
    agency.agency_type,
    agency.website_url,
    agency.spec_url,
    agency.hl7_version,
    agency.message_types,
    agency.active
  );

  if (existing) {
    updated++;
  } else {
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

const insertDoc = db.prepare(`
  INSERT OR IGNORE INTO spec_documents (
    agency_id, document_type, title, version, status
  ) SELECT id, ?, ?, ?, 'active' FROM state_agencies WHERE code = ?
`);

let docsInserted = 0;
for (const doc of docs) {
  const result = insertDoc.run(doc.doc_type, doc.title, doc.version, doc.agency_code);
  if (result.changes > 0) docsInserted++;
}

console.log(`✅ Agencies: ${inserted} inserted, ${updated} updated`);
console.log(`✅ Documents: ${docsInserted} linked`);
console.log('');
console.log('States now in Spec Manager:');
agencies.forEach(a => console.log(`   - ${a.state_code}: ${a.name}`));
console.log('');
console.log('View at: https://pryzma-sre-demo-production.up.railway.app/spec-manager/agencies');

db.close();
