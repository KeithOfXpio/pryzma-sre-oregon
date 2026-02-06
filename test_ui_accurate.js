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

        // Check for DBHDS Requirements section columns
        logInfo('Checking for DBHDS Requirements section columns...');
        const dbhdsColumns = [
            'Message Types',
            'HL7 Segments',
            'Validation',
            'ACK/NAK Responses',
            'Error Sources'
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

        // Check for stats cards with numbers - look for specific stat titles
        logInfo('Checking for stats cards with numbers...');
        const statsCards = await page.evaluate(() => {
            const statsData = [];
            const bodyText = document.body.textContent;

            // Look for specific stat patterns from the dashboard
            const statPatterns = [
                { pattern: /Total Patients.*?(\d+)/i, name: 'Total Patients' },
                { pattern: /Admissions.*?(\d+)/i, name: 'Admissions' },
                { pattern: /Discharges.*?(\d+)/i, name: 'Discharges' },
                { pattern: /Pending Records.*?(\d+)/i, name: 'Pending Records' },
                { pattern: /Pending Rejections.*?(\d+)/i, name: 'Pending Rejections' },
            ];

            statPatterns.forEach(stat => {
                const match = bodyText.match(stat.pattern);
                if (match) {
                    statsData.push({
                        value: match[1],
                        label: stat.name
                    });
                }
            });

            return statsData;
        });

        if (statsCards.length > 0) {
            logSuccess(`Found ${statsCards.length} stats cards with numbers`);
            statsCards.slice(0, 5).forEach(card => {
                logInfo(`  - ${card.label}: ${card.value}`);
            });
            results.tests.push({ name: 'Stats Cards', status: 'PASS', details: `${statsCards.length} cards found` });
        } else {
            logWarning('No stats cards with numbers found');
            results.tests.push({ name: 'Stats Cards', status: 'WARN', details: 'No cards found' });
            results.issues.push('No stats cards with numbers found on dashboard');
        }

        // Check for key dashboard elements
        logInfo('Checking for key dashboard elements...');
        const dashboardElements = await page.evaluate(() => {
            const elements = {
                totalPatients: false,
                admissions: false,
                discharges: false,
                pendingRecords: false,
                pendingRejections: false,
                pipeline: false,
                recentBatches: false,
                quickActions: false
            };

            const bodyText = document.body.textContent;

            elements.totalPatients = /Total Patients/i.test(bodyText);
            elements.admissions = /Admissions|A01/i.test(bodyText);
            elements.discharges = /Discharges|A03/i.test(bodyText);
            elements.pendingRecords = /Pending Records/i.test(bodyText);
            elements.pendingRejections = /Pending Rejections/i.test(bodyText);
            elements.pipeline = /State Reporting Pipeline/i.test(bodyText);
            elements.recentBatches = /Recent Batches/i.test(bodyText);
            elements.quickActions = /Quick Actions/i.test(bodyText);

            return elements;
        });

        let foundElements = 0;
        let totalElements = 0;
        for (const [key, found] of Object.entries(dashboardElements)) {
            totalElements++;
            if (found) {
                foundElements++;
                logSuccess(`Found: ${key.replace(/([A-Z])/g, ' $1').trim()}`);
            } else {
                logWarning(`Missing: ${key.replace(/([A-Z])/g, ' $1').trim()}`);
            }
        }

        results.tests.push({
            name: 'Dashboard Elements',
            status: foundElements >= totalElements * 0.8 ? 'PASS' : 'WARN',
            details: `${foundElements}/${totalElements} elements found`
        });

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

        // Check for page-specific content
        const pageContent = await page.evaluate(() => {
            const headings = Array.from(document.querySelectorAll('h1, h2, h3')).map(h => h.textContent.trim());
            const buttons = Array.from(document.querySelectorAll('button')).length;
            const links = Array.from(document.querySelectorAll('a')).length;
            const tables = Array.from(document.querySelectorAll('table')).length;

            return { headings, buttons, links, tables };
        });

        if (pageContent.headings.length > 0) {
            logInfo(`Page headings: ${pageContent.headings.join(', ')}`);
        }
        logInfo(`Interactive elements: ${pageContent.buttons} buttons, ${pageContent.links} links, ${pageContent.tables} tables`);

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
        const toggleInfo = await page.evaluate(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            const aiButton = buttons.find(btn =>
                btn.textContent.toLowerCase().includes('ai') &&
                btn.textContent.toLowerCase().includes('guide')
            );

            if (aiButton) {
                const initialState = aiButton.textContent;
                return {
                    found: true,
                    initialState: initialState,
                    classList: aiButton.className
                };
            }

            return { found: false };
        });

        if (toggleInfo.found) {
            logSuccess('AI Guide toggle found');
            logInfo(`Initial state: ${toggleInfo.initialState}`);

            // Click the toggle
            await page.evaluate(() => {
                const buttons = Array.from(document.querySelectorAll('button'));
                const aiButton = buttons.find(btn =>
                    btn.textContent.toLowerCase().includes('ai') &&
                    btn.textContent.toLowerCase().includes('guide')
                );
                if (aiButton) {
                    aiButton.click();
                }
            });

            await new Promise(resolve => setTimeout(resolve, 1000));

            // Check if state changed
            const newState = await page.evaluate(() => {
                const buttons = Array.from(document.querySelectorAll('button'));
                const aiButton = buttons.find(btn =>
                    btn.textContent.toLowerCase().includes('ai') &&
                    btn.textContent.toLowerCase().includes('guide')
                );
                return aiButton ? aiButton.textContent : null;
            });

            if (newState && newState !== toggleInfo.initialState) {
                logSuccess(`AI Guide toggle clicked successfully - state changed to: ${newState}`);
                results.tests.push({ name: 'AI Guide Toggle', status: 'PASS', details: `${toggleInfo.initialState} -> ${newState}` });
            } else {
                logWarning('AI Guide toggle clicked but state may not have changed');
                results.tests.push({ name: 'AI Guide Toggle', status: 'WARN', details: 'State change unclear' });
            }

            // Take screenshot after toggle
            await page.screenshot({ path: 'screenshot_ai_guide_toggled.png', fullPage: true });
            logInfo('Screenshot saved: screenshot_ai_guide_toggled.png');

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
        await page.goto(BASE_URL, { waitUntil: 'networkidle2', timeout: 30000 });

        const imageInfo = await page.evaluate(() => {
            const images = Array.from(document.querySelectorAll('img'));
            const broken = [];
            const loaded = [];

            images.forEach(img => {
                const info = {
                    src: img.src,
                    alt: img.alt || '(no alt text)',
                    naturalWidth: img.naturalWidth,
                    naturalHeight: img.naturalHeight,
                    complete: img.complete
                };

                if (!img.complete || img.naturalHeight === 0) {
                    broken.push(info);
                } else {
                    loaded.push(info);
                }
            });

            return { broken, loaded, total: images.length };
        });

        logInfo(`Total images: ${imageInfo.total}`);

        if (imageInfo.loaded.length > 0) {
            logSuccess(`${imageInfo.loaded.length} image(s) loaded successfully`);
        }

        if (imageInfo.broken.length === 0) {
            logSuccess('No broken images found');
            results.tests.push({ name: 'Broken Images', status: 'PASS' });
        } else {
            logError(`Found ${imageInfo.broken.length} broken image(s)`);
            imageInfo.broken.forEach(img => {
                logError(`  - ${img.src} (alt: ${img.alt})`);
                results.issues.push(`Broken image: ${img.src}`);
            });
            results.tests.push({ name: 'Broken Images', status: 'FAIL', details: `${imageInfo.broken.length} broken images` });
        }
    } catch (error) {
        logError(`Broken images check failed: ${error.message}`);
        results.tests.push({ name: 'Broken Images', status: 'FAIL', details: error.message });
    }
}

async function checkNavigationLinks(page, results) {
    logSection('TEST: Navigation Links');

    try {
        await page.goto(BASE_URL, { waitUntil: 'networkidle2', timeout: 30000 });

        const navLinks = await page.evaluate(() => {
            const links = Array.from(document.querySelectorAll('nav a, header a, [role="navigation"] a'));
            return links.map(link => ({
                text: link.textContent.trim(),
                href: link.href,
                ariaLabel: link.getAttribute('aria-label')
            })).filter(link => link.text || link.ariaLabel);
        });

        if (navLinks.length > 0) {
            logSuccess(`Found ${navLinks.length} navigation links`);
            navLinks.forEach(link => {
                logInfo(`  - ${link.text || link.ariaLabel}: ${link.href}`);
            });
            results.tests.push({ name: 'Navigation Links', status: 'PASS', details: `${navLinks.length} links found` });
        } else {
            logWarning('No navigation links found');
            results.tests.push({ name: 'Navigation Links', status: 'WARN', details: 'No links found' });
        }

    } catch (error) {
        logError(`Navigation links check failed: ${error.message}`);
        results.tests.push({ name: 'Navigation Links', status: 'FAIL', details: error.message });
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

    const passRate = ((passed / total) * 100).toFixed(1);
    if (passRate >= 90) {
        logSuccess(`Pass Rate: ${passRate}%`);
    } else if (passRate >= 70) {
        logWarning(`Pass Rate: ${passRate}%`);
    } else {
        logError(`Pass Rate: ${passRate}%`);
    }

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
        logSection('CONSOLE WARNINGS (first 10)');
        results.consoleMessages.warnings.slice(0, 10).forEach(warn => {
            logWarning(warn);
        });
        if (results.consoleMessages.warnings.length > 10) {
            logInfo(`... and ${results.consoleMessages.warnings.length - 10} more warnings`);
        }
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
            failed,
            passRate: `${passRate}%`
        },
        tests: results.tests,
        consoleErrors: results.consoleMessages.errors,
        consoleWarnings: results.consoleMessages.warnings.slice(0, 20),
        issues: results.issues
    };

    const fs = require('fs');
    fs.writeFileSync('test_results_accurate.json', JSON.stringify(reportData, null, 2));
    logInfo('\nDetailed results saved to: test_results_accurate.json');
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
        await checkNavigationLinks(page, results);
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
