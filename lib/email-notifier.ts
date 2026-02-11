// Pryzma SRE - Email Notifier
// Sends preflight summary notifications to clinicians and supervisors
// NOTE: Emails contain NO PHI - only summary counts and secure dashboard links
// Fix files with patient data are accessed via authenticated dashboard only

import nodemailer from 'nodemailer';

// Configuration from environment
const SMTP_CONFIG = {
  host: process.env.SMTP_HOST || 'smtp.example.com',
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASSWORD || '',
  },
};

const EMAIL_FROM = process.env.NOTIFICATION_FROM || 'pryzma@fairfaxcsb.gov';
const EMAIL_TO_SUPERVISORS = process.env.NOTIFICATION_TO_SUPERVISORS || '';
const EMAIL_TO_CLINICIANS = process.env.NOTIFICATION_TO_CLINICIANS || '';
const DASHBOARD_URL = process.env.DASHBOARD_URL || 'http://localhost:3000';

export interface EmailNotificationResult {
  success: boolean;
  messageId?: string;
  recipients: string[];
  error?: string;
}

export interface PreflightEmailData {
  preflightId: string;
  totalRecords: number;
  validRecords: number;
  errorRecords: number;
  fatalErrors: number;
  warnings: number;
  fixFilePath: string | null;
  scheduledSubmission: string;
}

/**
 * Create email transporter
 * In demo mode, uses ethereal.email for testing
 */
async function createTransporter(): Promise<nodemailer.Transporter> {
  // Check if we have real SMTP credentials
  if (SMTP_CONFIG.auth.user && SMTP_CONFIG.auth.pass) {
    return nodemailer.createTransport(SMTP_CONFIG);
  }

  // Demo mode: create ethereal test account
  console.log('No SMTP credentials configured. Using demo mode (ethereal.email).');
  const testAccount = await nodemailer.createTestAccount();
  return nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });
}

/**
 * Send preflight notification email with fix file attached
 */
export async function sendPreflightEmail(data: PreflightEmailData): Promise<EmailNotificationResult> {
  try {
    const transporter = await createTransporter();

    // Build recipient list
    const recipients: string[] = [];
    if (EMAIL_TO_SUPERVISORS) {
      recipients.push(...EMAIL_TO_SUPERVISORS.split(',').map(e => e.trim()));
    }
    if (EMAIL_TO_CLINICIANS) {
      recipients.push(...EMAIL_TO_CLINICIANS.split(',').map(e => e.trim()));
    }

    if (recipients.length === 0) {
      return {
        success: false,
        recipients: [],
        error: 'No email recipients configured',
      };
    }

    // Build email content
    const submissionTime = new Date(data.scheduledSubmission);
    const hoursRemaining = Math.max(0, Math.round((submissionTime.getTime() - Date.now()) / (1000 * 60 * 60)));

    const subject = data.errorRecords > 0
      ? `[ACTION REQUIRED] DBHDS Pre-Flight: ${data.fatalErrors} errors need correction before ${submissionTime.toLocaleTimeString()}`
      : `[INFO] DBHDS Pre-Flight Complete: All ${data.validRecords} records ready for submission`;

    const htmlContent = buildEmailHtml(data, hoursRemaining);
    const textContent = buildEmailText(data, hoursRemaining);

    // NOTE: No attachments - fix files contain PHI and must be accessed via secure dashboard
    // Send email with summary only (no PHI)
    const info = await transporter.sendMail({
      from: EMAIL_FROM,
      to: recipients.join(', '),
      subject,
      text: textContent,
      html: htmlContent,
    });

    // Log preview URL if using ethereal
    if (info.messageId && !SMTP_CONFIG.auth.user) {
      console.log('Preview URL:', nodemailer.getTestMessageUrl(info));
    }

    return {
      success: true,
      messageId: info.messageId,
      recipients,
    };
  } catch (error) {
    console.error('Email notification error:', error);
    return {
      success: false,
      recipients: [],
      error: String(error),
    };
  }
}

/**
 * Build HTML email content
 */
function buildEmailHtml(data: PreflightEmailData, hoursRemaining: number): string {
  const statusColor = data.fatalErrors > 0 ? '#dc3545' : '#28a745';
  const statusText = data.fatalErrors > 0 ? 'ACTION REQUIRED' : 'READY';

  return `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .header { background: ${statusColor}; color: white; padding: 20px; text-align: center; }
    .content { padding: 20px; }
    .stats { background: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0; }
    .stat-row { display: flex; justify-content: space-between; padding: 5px 0; border-bottom: 1px solid #dee2e6; }
    .stat-label { font-weight: bold; }
    .fatal { color: #dc3545; font-weight: bold; }
    .warning { color: #ffc107; }
    .success { color: #28a745; }
    .cta { text-align: center; margin: 30px 0; }
    .button { background: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; }
    .footer { background: #f8f9fa; padding: 15px; text-align: center; font-size: 12px; color: #666; }
    .deadline { background: #fff3cd; border: 1px solid #ffc107; padding: 15px; border-radius: 5px; margin: 20px 0; }
  </style>
</head>
<body>
  <div class="header">
    <h1>DBHDS Pre-Flight Validation</h1>
    <p style="font-size: 24px; margin: 0;">${statusText}</p>
  </div>

  <div class="content">
    <p>Pre-flight validation <strong>${data.preflightId}</strong> has completed.</p>

    ${data.fatalErrors > 0 ? `
    <div class="deadline">
      <strong>⏰ Deadline:</strong> Corrections must be made within <strong>${hoursRemaining} hours</strong> (by ${new Date(data.scheduledSubmission).toLocaleTimeString()}) to be included in today's DBHDS submission.
    </div>
    ` : ''}

    <div class="stats">
      <div class="stat-row">
        <span class="stat-label">Total Records Scanned:</span>
        <span>${data.totalRecords}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">Valid Records:</span>
        <span class="success">${data.validRecords}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">Records with Errors:</span>
        <span class="${data.errorRecords > 0 ? 'fatal' : ''}">${data.errorRecords}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">Fatal Errors (must fix):</span>
        <span class="fatal">${data.fatalErrors}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">Warnings (optional):</span>
        <span class="warning">${data.warnings}</span>
      </div>
    </div>

    ${data.fatalErrors > 0 ? `
    <h2>How to Fix Errors</h2>
    <ol>
      <li>Log in to the Pryzma dashboard using the link below</li>
      <li>Download the fix file from the Pre-flight page</li>
      <li>Review each error in the "Validation Errors" tab</li>
      <li>Enter corrected values in the green "Corrected Value" column</li>
      <li>Upload the corrected file via the dashboard</li>
    </ol>

    <p><strong>Note:</strong> Records with unfixed fatal errors will NOT be submitted today and will be held until the next business day.</p>
    <p style="font-size: 12px; color: #666;"><em>For security, fix files containing patient information are only available through the authenticated dashboard.</em></p>
    ` : `
    <p class="success">✅ All records passed validation and are ready for the 3pm DBHDS submission.</p>
    `}

    <div class="cta">
      <a href="${DASHBOARD_URL}/preflight?id=${data.preflightId}" class="button">
        View Dashboard
      </a>
    </div>
  </div>

  <div class="footer">
    <p>Pryzma State Reporting Engine - Fairfax CSB</p>
    <p>This is an automated notification. Do not reply to this email.</p>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Build plain text email content
 */
function buildEmailText(data: PreflightEmailData, hoursRemaining: number): string {
  const lines = [
    'DBHDS Pre-Flight Validation Report',
    '='.repeat(40),
    '',
    `Pre-flight ID: ${data.preflightId}`,
    `Status: ${data.fatalErrors > 0 ? 'ACTION REQUIRED' : 'READY'}`,
    '',
    'Statistics:',
    `-  Total Records: ${data.totalRecords}`,
    `-  Valid Records: ${data.validRecords}`,
    `-  Records with Errors: ${data.errorRecords}`,
    `-  Fatal Errors: ${data.fatalErrors}`,
    `-  Warnings: ${data.warnings}`,
    '',
  ];

  if (data.fatalErrors > 0) {
    lines.push(
      `DEADLINE: ${hoursRemaining} hours remaining (${new Date(data.scheduledSubmission).toLocaleString()})`,
      '',
      'How to Fix:',
      '1. Log in to the Pryzma dashboard using the link below',
      '2. Download the fix file from the Pre-flight page',
      '3. Review errors in the "Validation Errors" tab',
      '4. Enter corrections in the "Corrected Value" column',
      '5. Upload the corrected file via the dashboard',
      '',
      'Records with unfixed fatal errors will be held until the next day.',
      '',
      '(Fix files with patient info are only available via authenticated dashboard)',
    );
  } else {
    lines.push('All records passed validation and are ready for submission.');
  }

  lines.push(
    '',
    `Dashboard: ${DASHBOARD_URL}/preflight?id=${data.preflightId}`,
    '',
    '-'.repeat(40),
    'Pryzma State Reporting Engine - Fairfax CSB',
  );

  return lines.join('\n');
}

/**
 * Send a simple test email to verify configuration
 */
export async function sendTestEmail(to: string): Promise<EmailNotificationResult> {
  try {
    const transporter = await createTransporter();

    const info = await transporter.sendMail({
      from: EMAIL_FROM,
      to,
      subject: 'Pryzma SRE - Email Configuration Test',
      text: 'This is a test email from Pryzma SRE. If you received this, email notifications are configured correctly.',
      html: `
        <h1>Pryzma SRE Email Test</h1>
        <p>This is a test email from Pryzma State Reporting Engine.</p>
        <p>If you received this, email notifications are configured correctly.</p>
      `,
    });

    if (info.messageId && !SMTP_CONFIG.auth.user) {
      console.log('Preview URL:', nodemailer.getTestMessageUrl(info));
    }

    return {
      success: true,
      messageId: info.messageId,
      recipients: [to],
    };
  } catch (error) {
    return {
      success: false,
      recipients: [to],
      error: String(error),
    };
  }
}
