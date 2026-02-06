const puppeteer = require('puppeteer');

const BASE_URL = 'https://pryzma-sre-demo-production.up.railway.app';

// Color codes for terminal output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
};

function log(message, color = colors.reset) {
    console.log(`${color}${message}${colors.reset}`);
}

function logSection(title) {
    console.log('\n' + '='.repeat(80));
    log(title, colors.bright + colors.cyan);
    console.log('='.repeat(80));
}

function logSuccess(message) {
    log(`✓ ${message}`, colors.green);
}

function logError(message) {
    log(`✗ ${message}`, colors.red);
}

function logWarning(message) {
    log(`⚠ ${message}`, colors.yellow);
}

function logInfo(message) {
    log(`ℹ ${message}`, colors.blue);
}

async function testDashboard(page, results) {
    logSection('TEST 1: Main Dashboard (/)');

    try {
        await page.goto(BASE_URL, { waitUntil: 'networkidle2', timeout: 30000 });
        logSuccess('Dashboard loaded successfully');
        results.tests.push({ name: 'Dashboard Load', status: 'PASS' });

        // Check for DBHDS Requirements columns
        logInfo('Checking for DBHDS Requirements columns...');
        const dbhdsColumns = [
            'Complete Demographics',
            'Intake Assessment',
            'Quarterly Assessment',
            'Discharge Summary',
            'Service Notes'
        ];

        let foundColumns = 0;
        for (const column of dbhdsColumns) {
            const element = await page.evaluate((text) => {
                const elements = Array.from(document.querySelectorAll('*'));
                return elements.some(el => el.textContent.includes(text));
            }, column);

            if (element) {
                logSuccess(`Found column: ${column}`);
                foundColumns++;
            } else {
                logError(`Missing column: ${column}`);
                results.issues.push(`Missing DBHDS column: ${column}`);
            }
        }

        if (foundColumns === 5) {
            results.tests.push({ name: 'DBHDS Requirements Columns', status: 'PASS', details: '5/5 columns found' });
        } else {
            results.tests.push({ name: 'DBHDS Requirements Columns', status: 'FAIL', details: `${foundColumns}/5 columns found` });
        }

        // Check for stats cards with numbers
        logInfo('Checking for stats cards with numbers...');
        const statsCards = await page.evaluate(() => {
            const cards = Array.from(document.querySelectorAll('[class*="stat"], [class*="card"], [class*="metric"]'));
            const numbersFound = [];

            cards.forEach((card, index) => {
                const text = card.textContent;
                const hasNumber = /\d+/.test(text);
                if (hasNumber) {
                    numbersFound.push({
                        index,
                        text: text.substring(0, 100),
                        hasNumber
                    });
                }
            });

            return numbersFound;
        });

        if (statsCards.length > 0) {
            logSuccess(`Found ${statsCards.length} stats cards with numbers`);
            results.tests.push({ name: 'Stats Cards', status: 'PASS', details: `${statsCards.length} cards found` });
        } else {
            logWarning('No stats cards with numbers found');
            results.tests.push({ name: 'Stats Cards', status: 'WARN', details: 'No cards found' });
            results.issues.push('No stats cards with numbers found on dashboard');
        }

        // Take screenshot
        await page.screenshot({ path: 'screenshot_dashboard.png', fullPage: true });
        logInfo('Screenshot saved: screenshot_dashboard.png');

    } catch (error) {
        logError(`Dashboard test failed: ${error.message}`);
        results.tests.push({ name: 'Dashboard Load', status: 'FAIL', details: error.message });
        results.issues.push(`Dashboard error: ${error.message}`);
    }
}

async function testPage(page, path, pageName, results) {
    logSection(`TEST: ${pageName} (${path})`);

    try {
        const url = `${BASE_URL}${path}`;
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });

        // Wait a bit for any dynamic content
        await new Promise(resolve => setTimeout(resolve, 2000));

        const title = await page.title();
        logSuccess(`${pageName} loaded successfully`);
        logInfo(`Page title: ${title}`);

        // Check if page has content
        const bodyText = await page.evaluate(() => document.body.textContent);
        if (bodyText.length > 100) {
            logSuccess(`Page has content (${bodyText.length} characters)`);
            results.tests.push({ name: `${pageName} Load`, status: 'PASS' });
        } else {
            logWarning(`Page has minimal content (${bodyText.length} characters)`);
            results.tests.push({ name: `${pageName} Load`, status: 'WARN', details: 'Minimal content' });
        }

        // Take screenshot
        const screenshotName = `screenshot_${pageName.toLowerCase().replace(/\s/g, '_')}.png`;
        await page.screenshot({ path: screenshotName, fullPage: true });
        logInfo(`Screenshot saved: ${screenshotName}`);

    } catch (error) {
        logError(`${pageName} test failed: ${error.message}`);
        results.tests.push({ name: `${pageName} Load`, status: 'FAIL', details: error.message });
        results.issues.push(`${pageName} error: ${error.message}`);
    }
}

async function testAIGuideToggle(page, results) {
    logSection('TEST: AI Guide Mode Toggle');

    try {
        await page.goto(BASE_URL, { waitUntil: 'networkidle2', timeout: 30000 });

        // Look for AI Guide toggle
        const toggleFound = await page.evaluate(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            const aiButton = buttons.find(btn =>
                btn.textContent.toLowerCase().includes('ai') ||
                btn.textContent.toLowerCase().includes('guide') ||
                btn.getAttribute('aria-label')?.toLowerCase().includes('ai') ||
                btn.getAttribute('aria-label')?.toLowerCase().includes('guide')
            );

            if (aiButton) {
                return {
                    found: true,
                    text: aiButton.textContent,
                    ariaLabel: aiButton.getAttribute('aria-label')
                };
            }

            // Check for toggle switches
            const switches = Array.from(document.querySelectorAll('[role="switch"], input[type="checkbox"]'));
            const aiSwitch = switches.find(sw => {
                const parent = sw.parentElement;
                return parent && (
                    parent.textContent.toLowerCase().includes('ai') ||
                    parent.textContent.toLowerCase().includes('guide')
                );
            });

            if (aiSwitch) {
                return {
                    found: true,
                    text: aiSwitch.parentElement.textContent,
                    type: 'switch'
                };
            }

            return { found: false };
        });

        if (toggleFound.found) {
            logSuccess('AI Guide toggle found');
            logInfo(`Toggle text: ${toggleFound.text || toggleFound.ariaLabel}`);

            // Try to click it
            try {
                await page.evaluate(() => {
                    const buttons = Array.from(document.querySelectorAll('button'));
                    const aiButton = buttons.find(btn =>
                        btn.textContent.toLowerCase().includes('ai') ||
                        btn.textContent.toLowerCase().includes('guide')
                    );
                    if (aiButton) {
                        aiButton.click();
                    }
                });

                await new Promise(resolve => setTimeout(resolve, 1000));
                logSuccess('AI Guide toggle clicked successfully');

                // Take screenshot after toggle
                await page.screenshot({ path: 'screenshot_ai_guide_toggled.png', fullPage: true });
                logInfo('Screenshot saved: screenshot_ai_guide_toggled.png');

                results.tests.push({ name: 'AI Guide Toggle', status: 'PASS' });
            } catch (clickError) {
                logWarning(`Could not click AI Guide toggle: ${clickError.message}`);
                results.tests.push({ name: 'AI Guide Toggle', status: 'WARN', details: 'Found but could not click' });
            }
        } else {
            logWarning('AI Guide toggle not found');
            results.tests.push({ name: 'AI Guide Toggle', status: 'WARN', details: 'Toggle not found' });
            results.issues.push('AI Guide toggle not found on page');
        }

    } catch (error) {
        logError(`AI Guide toggle test failed: ${error.message}`);
        results.tests.push({ name: 'AI Guide Toggle', status: 'FAIL', details: error.message });
        results.issues.push(`AI Guide toggle error: ${error.message}`);
    }
}

async function checkForBrokenImages(page, results) {
    logSection('TEST: Broken Images Check');

    try {
        const brokenImages = await page.evaluate(() => {
            const images = Array.from(document.querySelectorAll('img'));
            return images
                .filter(img => !img.complete || img.naturalHeight === 0)
                .map(img => ({
                    src: img.src,
                    alt: img.alt
                }));
        });

        if (brokenImages.length === 0) {
            logSuccess('No broken images found');
            results.tests.push({ name: 'Broken Images', status: 'PASS' });
        } else {
            logError(`Found ${brokenImages.length} broken image(s)`);
            brokenImages.forEach(img => {
                logError(`  - ${img.src} (alt: ${img.alt})`);
                results.issues.push(`Broken image: ${img.src}`);
            });
            results.tests.push({ name: 'Broken Images', status: 'FAIL', details: `${brokenImages.length} broken images` });
        }
    } catch (error) {
        logError(`Broken images check failed: ${error.message}`);
        results.tests.push({ name: 'Broken Images', status: 'FAIL', details: error.message });
    }
}

async function checkConsoleErrors(page, results) {
    const consoleMessages = {
        errors: [],
        warnings: [],
        logs: []
    };

    page.on('console', msg => {
        const type = msg.type();
        const text = msg.text();

        if (type === 'error') {
            consoleMessages.errors.push(text);
        } else if (type === 'warning') {
            consoleMessages.warnings.push(text);
        } else if (type === 'log' || type === 'info') {
            consoleMessages.logs.push(text);
        }
    });

    return consoleMessages;
}

async function generateReport(results) {
    logSection('TEST RESULTS SUMMARY');

    const passed = results.tests.filter(t => t.status === 'PASS').length;
    const warned = results.tests.filter(t => t.status === 'WARN').length;
    const failed = results.tests.filter(t => t.status === 'FAIL').length;
    const total = results.tests.length;

    log(`\nTotal Tests: ${total}`, colors.bright);
    logSuccess(`Passed: ${passed}`);
    logWarning(`Warnings: ${warned}`);
    logError(`Failed: ${failed}`);

    console.log('\nDetailed Results:');
    results.tests.forEach(test => {
        const status = test.status === 'PASS' ? colors.green :
                      test.status === 'WARN' ? colors.yellow : colors.red;
        const details = test.details ? ` (${test.details})` : '';
        log(`  [${test.status}] ${test.name}${details}`, status);
    });

    if (results.consoleMessages.errors.length > 0) {
        logSection('CONSOLE ERRORS');
        results.consoleMessages.errors.forEach(err => {
            logError(err);
        });
    }

    if (results.consoleMessages.warnings.length > 0) {
        logSection('CONSOLE WARNINGS');
        results.consoleMessages.warnings.forEach(warn => {
            logWarning(warn);
        });
    }

    if (results.issues.length > 0) {
        logSection('ISSUES FOUND');
        results.issues.forEach((issue, index) => {
            logError(`${index + 1}. ${issue}`);
        });
    } else {
        logSection('NO ISSUES FOUND');
        logSuccess('All tests passed without issues!');
    }

    // Save results to JSON
    const reportData = {
        timestamp: new Date().toISOString(),
        baseUrl: BASE_URL,
        summary: {
            total,
            passed,
            warned,
            failed
        },
        tests: results.tests,
        consoleErrors: results.consoleMessages.errors,
        consoleWarnings: results.consoleMessages.warnings,
        issues: results.issues
    };

    const fs = require('fs');
    fs.writeFileSync('test_results_comprehensive.json', JSON.stringify(reportData, null, 2));
    logInfo('\nDetailed results saved to: test_results_comprehensive.json');
}

async function runTests() {
    log('\n' + '█'.repeat(80), colors.bright + colors.magenta);
    log('  PRYZMA SRE DEMO - COMPREHENSIVE UI TEST SUITE', colors.bright + colors.magenta);
    log('█'.repeat(80) + '\n', colors.bright + colors.magenta);

    logInfo(`Target URL: ${BASE_URL}`);
    logInfo(`Start Time: ${new Date().toLocaleString()}\n`);

    const results = {
        tests: [],
        issues: [],
        consoleMessages: { errors: [], warnings: [], logs: [] }
    };

    let browser;

    try {
        logInfo('Launching browser...');
        browser = await puppeteer.launch({
            headless: true,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-accelerated-2d-canvas',
                '--disable-gpu'
            ]
        });

        const page = await browser.newPage();
        await page.setViewport({ width: 1920, height: 1080 });

        // Setup console monitoring
        const consoleMessages = checkConsoleErrors(page, results);

        // Run all tests
        await testDashboard(page, results);
        await testPage(page, '/rejections', 'Rejections Page', results);
        await testPage(page, '/preflight', 'Preflight Page', results);
        await testPage(page, '/pipeline', 'Pipeline Page', results);
        await testPage(page, '/batches', 'Batches Page', results);
        await checkForBrokenImages(page, results);
        await testAIGuideToggle(page, results);

        // Capture console messages
        results.consoleMessages = await consoleMessages;

        if (results.consoleMessages.errors.length > 0) {
            results.tests.push({
                name: 'Console Errors',
                status: 'FAIL',
                details: `${results.consoleMessages.errors.length} error(s) found`
            });
            results.consoleMessages.errors.forEach(err => {
                results.issues.push(`Console error: ${err}`);
            });
        } else {
            results.tests.push({ name: 'Console Errors', status: 'PASS' });
        }

        // Generate report
        await generateReport(results);

    } catch (error) {
        logError(`\nFATAL ERROR: ${error.message}`);
        console.error(error);
        results.issues.push(`Fatal error: ${error.message}`);
    } finally {
        if (browser) {
            await browser.close();
            logInfo('\nBrowser closed');
        }
    }

    logInfo(`End Time: ${new Date().toLocaleString()}`);

    // Exit with appropriate code
    const hasFailed = results.tests.some(t => t.status === 'FAIL');
    process.exit(hasFailed ? 1 : 0);
}

// Run the tests
runTests().catch(console.error);
