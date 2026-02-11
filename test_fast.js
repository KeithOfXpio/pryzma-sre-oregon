const puppeteer = require('puppeteer');

const BASE_URL = 'http://localhost:3000';
const errors = [];
let errorCount = 0;

function logError(context, error) {
  errorCount++;
  errors.push({ id: errorCount, context, error: String(error).substring(0, 200) });
  console.log(`🔴 ERROR #${errorCount}: ${context} - ${String(error).substring(0, 100)}`);
}

async function quickTest(page, url, name) {
  console.log(`📄 ${name}`);
  const consoleErrors = [];
  const listener = msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); };
  page.on('console', listener);

  try {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
    if (!response.ok()) logError(`${name} - HTTP`, `Status ${response.status()}`);

    await new Promise(r => setTimeout(r, 1500));

    // Check console errors
    for (const err of consoleErrors) {
      if (err.includes('500') || err.includes('Error') || err.includes('failed')) {
        logError(`${name} - Console`, err);
      }
    }

    // Check page content
    const text = await page.evaluate(() => document.body?.innerText || '');
    if (text.includes('NaN')) logError(`${name} - Content`, 'NaN displayed');
    if (/\bundefined\b/.test(text)) logError(`${name} - Content`, 'undefined displayed');
    if (text.toLowerCase().includes('error loading')) logError(`${name} - Content`, 'Error loading state');
    if (text.includes('TODO')) logError(`${name} - Content`, 'TODO placeholder found');

    // Check for broken images
    const brokenImages = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('img'))
        .filter(img => img.naturalWidth === 0 && img.src)
        .map(img => img.src);
    });
    for (const src of brokenImages) {
      logError(`${name} - Image`, `Broken: ${src}`);
    }

  } catch (err) {
    logError(`${name} - Navigation`, err.message);
  }
  page.off('console', listener);
}

async function testButtons(page, name) {
  try {
    const buttons = await page.$$('button');
    console.log(`   🔘 Testing ${buttons.length} buttons on ${name}`);

    for (let i = 0; i < Math.min(buttons.length, 5); i++) {
      try {
        const btn = buttons[i];
        const disabled = await page.evaluate(el => el.disabled, btn);
        if (disabled) continue;

        const text = await page.evaluate(el => el.textContent?.trim()?.substring(0, 20), btn);
        console.log(`      Clicking: ${text}`);

        await btn.click().catch(() => {});
        await new Promise(r => setTimeout(r, 800));

        // Check for error modal
        const errorText = await page.evaluate(() => {
          const alert = document.querySelector('[role="alert"], .error, .toast-error');
          return alert?.textContent || '';
        });
        if (errorText.toLowerCase().includes('error')) {
          logError(`${name} - Button`, `"${text}" triggered: ${errorText.substring(0, 50)}`);
        }
      } catch { /* Ignore click errors */ }
    }
  } catch { /* Ignore button test errors */ }
}

async function main() {
  console.log('🚀 Fast Pryzma UI Test - Finding 10 Errors\n');

  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);

  page.on('pageerror', err => logError('JS Error', err.message));

  const pages = [
    '/scheduler',
    '/training',
    '/training/getting-started',
    '/training/admissions',
    '/training/validation',
    '/training/preflight-clinician',
    '/training/preflight-supervisor',
    '/training/rejections',
    '/training/codes',
    '/training/reports',
    '/pipeline',
    '/preflight',
    '/batches',
    '/patients',
    '/rejections',
    '/admission',
    '/logs',
    '/nextgen-sim',
    '/api-docs',
    '/mirth'
  ];

  for (const path of pages) {
    if (errorCount >= 10) break;
    await quickTest(page, `${BASE_URL}${path}`, path);
    if (errorCount >= 10) break;
    await testButtons(page, path);
  }

  await browser.close();

  console.log('\n' + '='.repeat(50));
  console.log(`📊 FOUND ${errors.length} ERRORS:`);
  console.log('='.repeat(50));
  errors.forEach((e, i) => console.log(`${i+1}. [${e.context}] ${e.error}`));

  require('fs').writeFileSync('test_results.json', JSON.stringify({ errors, total: errors.length }, null, 2));
}

main().catch(console.error);
