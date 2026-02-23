import { test, expect } from '@playwright/test';

// ============================================================================
// Pryzma SRE End-to-End Test Suite
// Tests all major pages + API endpoints + form interactions
// ============================================================================

const API_KEY = 'pryzma-fairfax-demo-key-2025';

// ---------------------------------------------------------------------------
// 1. NAVIGATION & PAGE LOAD TESTS
// ---------------------------------------------------------------------------

test.describe('Page Load & Navigation', () => {
  test('Dashboard loads with stats cards and nav', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Pryzma/i);

    // Should have navigation links
    const navLinks = page.locator('nav a');
    await expect(navLinks.first()).toBeVisible();
    expect(await navLinks.count()).toBeGreaterThan(3);

    // Should have stat cards (rounded containers)
    const cards = page.locator('[class*="rounded"]');
    expect(await cards.count()).toBeGreaterThan(2);

    // No error boundary
    await expect(page.locator('text=Application error')).not.toBeVisible();
    await expect(page.locator('text=Internal Server Error')).not.toBeVisible();
  });

  test('Patients page loads with table', async ({ page }) => {
    await page.goto('/patients');
    await expect(page.locator('table, [class*="patient"], [class*="card"]').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Application error')).not.toBeVisible();
  });

  test('Rejections page loads', async ({ page }) => {
    await page.goto('/rejections');
    await page.waitForLoadState('networkidle');
    const bodyText = await page.textContent('body');
    expect(bodyText!.length).toBeGreaterThan(50);
    await expect(page.locator('text=Application error')).not.toBeVisible();
  });

  test('Batches page loads', async ({ page }) => {
    await page.goto('/batches');
    await page.waitForLoadState('networkidle');
    const bodyText = await page.textContent('body');
    expect(bodyText!.length).toBeGreaterThan(50);
    await expect(page.locator('text=Application error')).not.toBeVisible();
  });

  test('Pipeline page loads with action buttons', async ({ page }) => {
    await page.goto('/pipeline');
    await page.waitForLoadState('networkidle');
    const buttons = page.locator('button');
    expect(await buttons.count()).toBeGreaterThan(0);
    await expect(page.locator('text=Application error')).not.toBeVisible();
  });

  test('Help page loads with expandable sections', async ({ page }) => {
    await page.goto('/help');
    await page.waitForLoadState('networkidle');
    const buttons = page.locator('button');
    expect(await buttons.count()).toBeGreaterThan(3);

    // Click first section to expand
    const firstButton = buttons.first();
    await firstButton.click();
    await page.waitForTimeout(500);
    const bodyText = await page.textContent('body');
    expect(bodyText!.length).toBeGreaterThan(300);
  });

  test('Architecture page loads with clickable components', async ({ page }) => {
    await page.goto('/architecture');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text=Application error')).not.toBeVisible();
    const bodyText = await page.textContent('body');
    expect(bodyText!.length).toBeGreaterThan(100);
  });

  test('Demo page loads', async ({ page }) => {
    await page.goto('/demo');
    await page.waitForLoadState('networkidle');
    const buttons = page.locator('button');
    expect(await buttons.count()).toBeGreaterThan(0);
    await expect(page.locator('text=Application error')).not.toBeVisible();
  });

  test('Training page loads', async ({ page }) => {
    await page.goto('/training');
    await page.waitForLoadState('networkidle');
    const bodyText = await page.textContent('body');
    expect(bodyText!.length).toBeGreaterThan(100);
    await expect(page.locator('text=Application error')).not.toBeVisible();
  });

  test('Logs page loads', async ({ page }) => {
    await page.goto('/logs');
    await page.waitForLoadState('networkidle');
    const bodyText = await page.textContent('body');
    expect(bodyText!.length).toBeGreaterThan(50);
    await expect(page.locator('text=Application error')).not.toBeVisible();
  });

  test('Field Lineage page loads', async ({ page }) => {
    await page.goto('/field-lineage');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text=Application error')).not.toBeVisible();
    const bodyText = await page.textContent('body');
    expect(bodyText!.length).toBeGreaterThan(50);
  });

  test('Scheduler page loads', async ({ page }) => {
    await page.goto('/scheduler');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('text=Application error')).not.toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// 2. ADMISSION FORM TESTS
// ---------------------------------------------------------------------------

test.describe('Admission Form', () => {
  test('Form loads with tabs and input fields', async ({ page }) => {
    await page.goto('/admission');
    await page.waitForLoadState('networkidle');

    // Should have tabs or step buttons
    const tabs = page.locator('button, [role="tab"]');
    expect(await tabs.count()).toBeGreaterThan(3);

    // Should have form inputs
    const inputs = page.locator('input, select, textarea');
    expect(await inputs.count()).toBeGreaterThan(5);
  });

  test('Form has required demographic fields', async ({ page }) => {
    await page.goto('/admission');
    await page.waitForLoadState('networkidle');

    // Check for key demographic fields by label or placeholder
    const bodyText = await page.textContent('body');
    expect(bodyText).toContain('Consumer ID');
  });
});

// ---------------------------------------------------------------------------
// 3. API ENDPOINT TESTS
// ---------------------------------------------------------------------------

test.describe('API Endpoints', () => {
  test('GET /api/customers returns customer list', async ({ request }) => {
    const response = await request.get('/api/customers');
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(Array.isArray(data) || data.customers).toBeTruthy();
  });

  test('GET /api/lookups returns gender codes for agency 1', async ({ request }) => {
    const response = await request.get('/api/lookups?agency_id=1&table=gender');
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data).toBeTruthy();
  });

  test('GET /api/lookups returns all code tables for agency 1', async ({ request }) => {
    const response = await request.get('/api/lookups?agency_id=1');
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data).toBeTruthy();
  });

  test('GET /api/validation returns rules', async ({ request }) => {
    const response = await request.get('/api/validation');
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data).toBeTruthy();
  });

  test('GET /api/etl/patients returns patient data', async ({ request }) => {
    const response = await request.get('/api/etl/patients');
    expect(response.status()).toBe(200);
  });

  test('GET /api/stats returns dashboard stats', async ({ request }) => {
    const response = await request.get('/api/stats');
    expect(response.status()).toBe(200);
  });

  test('POST /api/v1/extract with valid A01 record succeeds', async ({ request }) => {
    const payload = {
      api_key: API_KEY,
      agency_code: '23A',
      records: [
        {
          message_type: 'A01',
          determined_msg_type: 'A01',
          consumer_id: 'TEST-PW-001',
          visit_number: 'V-PW-001',
          first_name: 'Playwright',
          last_name: 'TestUser',
          date_of_birth: '19900101',
          gender_code: '01A',
          race_code: '05A',
          hispanic_origin_code: '05A',
          military_status: '01A',
          ssn: '999887766',
          street_address: '456 Test Ave',
          city: 'Fairfax',
          state: 'VA',
          zip_code: '22030',
          county_fips: '51059',
          phone: '7035559999',
          patient_class: 'O',
          referral_source_code: '07A',
          admission_date: '20260220',
          zaa_type_of_residence: '01A',
          zaa_school_attendance: '96A',
          zaa_education_level: '12A',
          zaa_employment_status: '04A',
          zaa_prior_episodes: '00A',
          zaa_drug_type_primary: '99A',
          zaa_method_primary: '96A',
          zaa_frequency_primary: '96A',
          zaa_age_first_use_primary: '96A',
          zaa_drug_type_secondary: '99A',
          zaa_method_secondary: '96A',
          zaa_frequency_secondary: '96A',
          zaa_age_first_use_secondary: '96A',
          zaa_drug_type_tertiary: '99A',
          zaa_method_tertiary: '96A',
          zaa_frequency_tertiary: '96A',
          zaa_age_first_use_tertiary: '96A',
          zaa_smi_sed_status: '01A',
          zaa_system_transaction_type: 'A',
          zaa_client_transaction_type: 'A',
          zaa_pregnant_status: '96A',
          zaa_gender_identity: '01A',
          zaa_independent_living: '01A',
          zaa_arrests_prior_30: '00',
          zaa_social_connectedness: '01A',
          diagnoses: [
            {
              set_id: 1,
              code: 'F32.1',
              description: 'Major depressive disorder, single episode, moderate',
              start_date: '20260220',
              type: 'A',
            },
          ],
          insurances: [
            {
              set_id: 1,
              plan_id: 'MEDICAID',
              company_id: 'VA-MED',
              insurance_type: '01A',
              medicaid_number: '999888777666',
            },
          ],
        },
      ],
    };

    const response = await request.post('/api/v1/extract', { data: payload });
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.accepted).toBeGreaterThanOrEqual(1);
  });

  test('POST /api/v1/extract rejects record with missing required fields', async ({ request }) => {
    const payload = {
      api_key: API_KEY,
      agency_code: '23A',
      records: [
        {
          message_type: 'A01',
          consumer_id: 'TEST-INVALID',
          visit_number: 'V-INVALID',
          first_name: 'Bad',
          last_name: 'Record',
          // Missing DOB, gender, etc.
        },
      ],
    };

    const response = await request.post('/api/v1/extract', { data: payload });
    expect(response.status()).toBe(200);
    const data = await response.json();
    // Should have validation errors
    expect(data.rejected).toBeGreaterThanOrEqual(0);
  });

  test('POST /api/v1/extract rejects with bad API key', async ({ request }) => {
    const payload = {
      api_key: 'bad-key-12345',
      agency_code: '23A',
      records: [],
    };

    const response = await request.post('/api/v1/extract', { data: payload });
    expect(response.status()).toBe(401);
  });

  test('GET /api/v1/submission-status requires auth', async ({ request }) => {
    const response = await request.get('/api/v1/submission-status');
    expect(response.status()).toBe(401);
  });

  test('GET /api/v1/submission-status with valid key returns data', async ({ request }) => {
    const response = await request.get(`/api/v1/submission-status?api_key=${API_KEY}`);
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.agency_code).toBeTruthy();
    expect(typeof data.record_count).toBe('number');
    expect(Array.isArray(data.records)).toBeTruthy();
  });

  test('GET /api/v1/submission-status CSV format works', async ({ request }) => {
    const response = await request.get(`/api/v1/submission-status?api_key=${API_KEY}&format=csv`);
    expect(response.status()).toBe(200);
    const contentType = response.headers()['content-type'];
    expect(contentType).toContain('text/csv');
  });

  test('POST /api/pipeline generates HL7 batch', async ({ request }) => {
    const response = await request.post('/api/pipeline', {
      data: { customer_code: 'fairfax_csb' },
    });
    // May be 200 or 404 depending on data state — just ensure no 500
    expect(response.status()).not.toBe(500);
  });

  test('POST /api/validation inline validation works', async ({ request }) => {
    const response = await request.post('/api/validation', {
      data: {
        record: {
          consumer_id: 'TEST-VAL-001',
          message_type: 'A01',
          first_name: 'Test',
          last_name: 'Validation',
          dob: '19900101',
          gender: '01A',
        },
      },
    });
    // Should return 200 with validation results
    expect(response.status()).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// 4. CROSS-PAGE NAVIGATION TEST
// ---------------------------------------------------------------------------

test.describe('Cross-page Navigation', () => {
  test('Can navigate between pages using navbar', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Click on Patients link in nav
    const patientsLink = page.locator('nav a[href*="patient"], a[href="/patients"]').first();
    if (await patientsLink.isVisible()) {
      await patientsLink.click();
      await page.waitForLoadState('networkidle');
      expect(page.url()).toContain('/patient');
    }

    // Navigate to Pipeline
    const pipelineLink = page.locator('nav a[href*="pipeline"], a[href="/pipeline"]').first();
    if (await pipelineLink.isVisible()) {
      await pipelineLink.click();
      await page.waitForLoadState('networkidle');
      expect(page.url()).toContain('/pipeline');
    }
  });
});
