const puppeteer = require('puppeteer');

const BASE_URL = 'http://localhost:3000';
const errors = [];
let errorCount = 0;

// Helper to wait
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function logError(context, error, screenshot = null) {
  errorCount++;
  const errorObj = {
    id: errorCount,
    context,
    error: typeof error === 'string' ? error : error.message || String(error),
    timestamp: new Date().toISOString(),
    screenshot
  };
  errors.push(errorObj);
  console.log(`\n🔴 ERROR #${errorCount}: ${context}`);
  console.log(`   ${errorObj.error}`);
  if (screenshot) console.log(`   Screenshot: ${screenshot}`);
}

async function testPage(page, url, name) {
  console.log(`\n📄 Testing: ${name} (${url})`);

  const consoleErrors = [];
  const networkErrors = [];

  // Capture console errors
  const consoleHandler = msg => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  };
  page.on('console', consoleHandler);

  // Capture network errors
  const networkHandler = request => {
    networkErrors.push(`${request.url()} - ${request.failure()?.errorText}`);
  };
  page.on('requestfailed', networkHandler);

  try {
    const response = await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });

    if (!response.ok()) {
      await logError(`${name} - HTTP Error`, `Status ${response.status()}`);
    }

    // Wait for content to load
    await wait(2000);

    // Check for React hydration errors in page content
    const pageContent = await page.content();
    if (pageContent.includes('Hydration failed') || pageContent.includes('Text content does not match')) {
      await logError(`${name} - Hydration Error`, 'React hydration mismatch detected');
    }

    // Log console errors
    for (const err of consoleErrors) {
      if (err.includes('Error') || err.includes('failed') || err.includes('undefined') || err.includes('TypeError')) {
        await logError(`${name} - Console Error`, err);
      }
    }

    // Log network errors
    for (const err of networkErrors) {
      if (!err.includes('favicon')) {
        await logError(`${name} - Network Error`, err);
      }
    }

    page.off('console', consoleHandler);
    page.off('requestfailed', networkHandler);

    return true;
  } catch (err) {
    await logError(`${name} - Navigation Error`, err);
    page.off('console', consoleHandler);
    page.off('requestfailed', networkHandler);
    return false;
  }
}

async function clickAllButtons(page, pageName) {
  console.log(`   🖱️  Testing buttons on ${pageName}...`);

  try {
    const buttons = await page.$$('button');
    console.log(`   Found ${buttons.length} buttons`);

    for (let i = 0; i < Math.min(buttons.length, 10); i++) {
      try {
        const button = buttons[i];
        const buttonText = await page.evaluate(el => el.textContent?.trim() || el.className, button);
        const isDisabled = await page.evaluate(el => el.disabled, button);
        const isVisible = await page.evaluate(el => {
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        }, button);

        if (isDisabled) {
          console.log(`   ⏭️  Skipping disabled: "${buttonText.substring(0, 30)}"`);
          continue;
        }

        if (!isVisible) {
          console.log(`   ⏭️  Skipping hidden: "${buttonText.substring(0, 30)}"`);
          continue;
        }

        console.log(`   🔘 Clicking: "${buttonText.substring(0, 30)}"`);

        // Store current URL to detect navigation
        const currentUrl = page.url();

        // Click
        await button.click().catch(() => {});

        // Wait for any resulting network activity
        await wait(1500);

        // Check for error states after click
        const errorModal = await page.$('.error, [role="alert"], .toast-error');
        if (errorModal) {
          const errorText = await page.evaluate(el => el.textContent, errorModal);
          if (errorText && errorText.toLowerCase().includes('error')) {
            await logError(`${pageName} - Button Click Error`, `Button "${buttonText}" triggered: ${errorText}`);
          }
        }

        // If navigated away, go back
        if (page.url() !== currentUrl) {
          console.log(`   ↩️  Navigated to ${page.url()}, going back...`);
          await page.goBack({ waitUntil: 'networkidle2' }).catch(() => {});
          await wait(1000);
          break;
        }

      } catch (err) {
        console.log(`   ⚠️  Button interaction failed: ${err.message?.substring(0, 50)}`);
      }
    }
  } catch (err) {
    console.log(`   ⚠️  Button test failed: ${err.message}`);
  }
}

async function checkForBrokenElements(page, pageName) {
  console.log(`   🔍 Checking for broken elements on ${pageName}...`);

  try {
    // Check for broken images
    const images = await page.$$('img');
    for (const img of images) {
      const naturalWidth = await page.evaluate(el => el.naturalWidth, img);
      const src = await page.evaluate(el => el.src, img);
      if (naturalWidth === 0 && src) {
        await logError(`${pageName} - Broken Image`, `Image failed to load: ${src}`);
      }
    }

    // Check for empty required fields
    const requiredInputs = await page.$$('input[required], select[required], textarea[required]');
    console.log(`   Found ${requiredInputs.length} required inputs`);

    // Check for loading spinners stuck
    const spinners = await page.$$('.animate-spin');
    if (spinners.length > 0) {
      await wait(3000); // Give it more time
      const stillSpinning = await page.$$('.animate-spin');
      if (stillSpinning.length > 0) {
        console.log(`   ⚠️  Found ${stillSpinning.length} loading indicators still visible`);
      }
    }

    // Check for NaN or undefined in text content
    const bodyText = await page.evaluate(() => document.body.innerText);
    if (bodyText.includes('NaN')) {
      await logError(`${pageName} - Data Display Error`, `Found "NaN" displayed in page content`);
    }
    if (bodyText.includes('undefined') && !bodyText.includes('undefined;') && !bodyText.includes('=undefined')) {
      await logError(`${pageName} - Data Display Error`, `Found "undefined" displayed in page content`);
    }

    // Check for "Error" text in UI
    if (bodyText.toLowerCase().includes('error loading') || bodyText.toLowerCase().includes('failed to load')) {
      await logError(`${pageName} - Load Error`, 'Page shows error loading state');
    }

    // Check for empty sections that should have content
    if (bodyText.includes('No data') || bodyText.includes('Nothing to show')) {
      console.log(`   ℹ️  Page shows empty state`);
    }
  } catch (err) {
    console.log(`   ⚠️  Element check failed: ${err.message}`);
  }
}

async function testSchedulerFeatures(page) {
  console.log('\n🗓️  Testing Scheduler-specific features...');

  try {
    await page.goto(`${BASE_URL}/scheduler`, { waitUntil: 'networkidle2' });
    await wait(2000);

    // Test Refresh button
    const refreshBtn = await page.$('button');
    if (refreshBtn) {
      const btnText = await page.evaluate(el => el.textContent, refreshBtn);
      if (btnText.includes('Refresh')) {
        console.log('   Testing Refresh button...');
        await refreshBtn.click();
        await wait(2000);
      }
    }

    // Find all buttons and test workflow modes
    const allButtons = await page.$$('button');
    for (const btn of allButtons) {
      const text = await page.evaluate(el => el.textContent, btn);

      if (text.includes('Pre-flight Mode')) {
        console.log('   Testing Pre-flight Mode toggle...');
        await btn.click();
        await wait(2000);
      }

      if (text.includes('Production Mode')) {
        console.log('   Testing Production Mode toggle...');
        await btn.click();
        await wait(2000);
      }

      if (text.includes('Run Batch Now')) {
        console.log('   Testing Run Batch Now button...');
        await btn.click();
        await wait(3000);

        // Check for any error response
        const pageContent = await page.content();
        if (pageContent.toLowerCase().includes('error') && pageContent.includes('500')) {
          await logError('Scheduler - Run Batch', 'Run Batch Now returned server error');
        }
      }

      if (text.includes('Run Now') && !text.includes('Batch')) {
        console.log(`   Testing individual Run Now button...`);
        await btn.click();
        await wait(2000);
      }
    }

    // Check stats display
    const statsText = await page.evaluate(() => {
      const stats = document.querySelectorAll('[class*="text-3xl"], [class*="font-bold"]');
      return Array.from(stats).map(s => s.textContent).join(' ');
    });

    if (statsText.includes('NaN')) {
      await logError('Scheduler - Stats Display', 'Stats showing NaN');
    }
    if (statsText.includes('undefined')) {
      await logError('Scheduler - Stats Display', 'Stats showing undefined');
    }

  } catch (err) {
    await logError('Scheduler Features Test', err);
  }
}

async function testTrainingPages(page) {
  console.log('\n📚 Testing Training Pages...');

  const trainingPages = [
    '/training',
    '/training/getting-started',
    '/training/admissions',
    '/training/validation',
    '/training/preflight-clinician',
    '/training/preflight-supervisor',
    '/training/rejections',
    '/training/codes',
    '/training/reports'
  ];

  for (const path of trainingPages) {
    if (errorCount >= 10) {
      console.log('\n✅ Found 10 errors - stopping test');
      return;
    }

    await testPage(page, `${BASE_URL}${path}`, `Training: ${path}`);
    await checkForBrokenElements(page, `Training: ${path}`);

    // Click through any interactive elements
    await clickAllButtons(page, `Training: ${path}`);

    // Check for training-specific issues
    const content = await page.evaluate(() => document.body.innerText);

    // Check for placeholder/TODO content
    if (content.includes('TODO')) {
      await logError(`Training: ${path} - Incomplete Content`, 'Page contains TODO placeholder');
    }
    if (content.includes('Lorem ipsum')) {
      await logError(`Training: ${path} - Incomplete Content`, 'Page contains Lorem ipsum placeholder');
    }
    if (content.toLowerCase().includes('coming soon')) {
      await logError(`Training: ${path} - Incomplete Content`, 'Page shows "Coming soon" message');
    }
  }
}

async function testOtherPages(page) {
  console.log('\n📋 Testing Other Critical Pages...');

  const otherPages = [
    { path: '/pipeline', name: 'Pipeline' },
    { path: '/preflight', name: 'Preflight' },
    { path: '/batches', name: 'Batches' },
    { path: '/patients', name: 'Patients' },
    { path: '/rejections', name: 'Rejections' },
    { path: '/admission', name: 'Admission Form' },
    { path: '/logs', name: 'Logs' },
    { path: '/nextgen-sim', name: 'NextGen Simulator' }
  ];

  for (const { path, name } of otherPages) {
    if (errorCount >= 10) {
      console.log('\n✅ Found 10 errors - stopping test');
      return;
    }

    await testPage(page, `${BASE_URL}${path}`, name);
    await checkForBrokenElements(page, name);
    await clickAllButtons(page, name);
  }
}

async function main() {
  console.log('🚀 Starting Pryzma SRE UI Testing with Puppeteer');
  console.log('=' .repeat(60));
  console.log(`Target: ${BASE_URL}`);
  console.log(`Goal: Find 10 errors in Scheduler and Training pages`);
  console.log('=' .repeat(60));

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  // Global error handlers
  page.on('pageerror', error => {
    logError('Page JavaScript Error', error.message || error);
  });

  try {
    // Test Scheduler page thoroughly
    await testPage(page, `${BASE_URL}/scheduler`, 'Scheduler Page');
    await checkForBrokenElements(page, 'Scheduler Page');
    await testSchedulerFeatures(page);

    if (errorCount < 10) {
      // Test Training pages
      await testTrainingPages(page);
    }

    // If still need more errors, test other pages
    if (errorCount < 10) {
      await testOtherPages(page);
    }

  } catch (err) {
    await logError('Test Runner', err);
  } finally {
    await browser.close();
  }

  // Print summary
  console.log('\n' + '=' .repeat(60));
  console.log('📊 TEST SUMMARY');
  console.log('=' .repeat(60));
  console.log(`Total Errors Found: ${errors.length}`);
  console.log('\n📋 Error Details:');

  errors.forEach((err, i) => {
    console.log(`\n${i + 1}. [${err.context}]`);
    console.log(`   ${err.error}`);
  });

  // Write results to file
  const fs = require('fs');
  fs.writeFileSync('test_results.json', JSON.stringify({ errors, totalErrors: errors.length }, null, 2));
  console.log('\n✅ Results saved to test_results.json');
}

main().catch(console.error);
