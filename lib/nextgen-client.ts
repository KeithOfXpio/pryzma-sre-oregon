// Pryzma SRE - NextGen API Client
// Pushes preflight error data to NextGen EHR for clinician worklist

// Configuration from environment
const NEXTGEN_API_URL = process.env.NEXTGEN_API_URL || '';
const NEXTGEN_API_KEY = process.env.NEXTGEN_API_KEY || '';
const NEXTGEN_API_TIMEOUT = parseInt(process.env.NEXTGEN_API_TIMEOUT || '30000', 10);
const NEXTGEN_ENABLED = process.env.NEXTGEN_PUSH_ENABLED === 'true';

export interface NextGenError {
  field: string;
  segment: string;
  currentValue: string | null;
  validValues: string[];
  message: string;
  ruleId: string;
  priority: 'FATAL' | 'WARNING';
}

export interface NextGenPatientErrors {
  consumerId: string;
  patientName: string;
  visitNumber: string;
  visitId: number;
  errors: NextGenError[];
}

export interface NextGenPushPayload {
  preflightId: string;
  timestamp: string;
  agencyCode: string;
  scheduledSubmission: string;
  totalErrors: number;
  fatalErrors: number;
  warnings: number;
  patients: NextGenPatientErrors[];
}

export interface NextGenPushResult {
  success: boolean;
  requestId?: string;
  acknowledged?: number;
  error?: string;
  httpStatus?: number;
}

/**
 * Check if NextGen API push is properly configured
 */
export function isNextGenConfigured(): boolean {
  return NEXTGEN_ENABLED && !!NEXTGEN_API_URL && !!NEXTGEN_API_KEY;
}

/**
 * Push preflight errors to NextGen API
 * This creates work items in the EHR's clinician worklist
 */
export async function pushErrorsToNextGen(payload: NextGenPushPayload): Promise<NextGenPushResult> {
  if (!isNextGenConfigured()) {
    return {
      success: false,
      error: 'NextGen API not configured. Set NEXTGEN_PUSH_ENABLED=true and configure NEXTGEN_API_URL and NEXTGEN_API_KEY.',
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), NEXTGEN_API_TIMEOUT);

    const response = await fetch(NEXTGEN_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${NEXTGEN_API_KEY}`,
        'X-Source': 'Pryzma-SRE',
        'X-Preflight-Id': payload.preflightId,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const responseData = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        success: false,
        httpStatus: response.status,
        error: responseData.error || responseData.message || `HTTP ${response.status}`,
      };
    }

    console.log(`NextGen API push successful: ${payload.patients.length} patients, ${payload.totalErrors} errors`);

    return {
      success: true,
      requestId: responseData.requestId || responseData.id,
      acknowledged: responseData.acknowledged || payload.patients.length,
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        success: false,
        error: `Request timed out after ${NEXTGEN_API_TIMEOUT}ms`,
      };
    }

    console.error('NextGen API push error:', error);
    return {
      success: false,
      error: String(error),
    };
  }
}

/**
 * Build NextGen payload from preflight error data
 */
export function buildNextGenPayload(
  preflightId: string,
  scheduledSubmission: string,
  errors: Array<{
    consumer_id: string;
    patient_name: string;
    visit_id: number;
    visit_number: string;
    error_code: string;
    error_field: string;
    error_segment: string;
    error_message: string;
    current_value: string | null;
    valid_values: string[];
    priority: 'FATAL' | 'WARNING';
  }>
): NextGenPushPayload {
  // Group errors by patient
  const patientMap = new Map<string, NextGenPatientErrors>();

  for (const error of errors) {
    const key = `${error.consumer_id}-${error.visit_id}`;

    if (!patientMap.has(key)) {
      patientMap.set(key, {
        consumerId: error.consumer_id,
        patientName: error.patient_name,
        visitNumber: error.visit_number,
        visitId: error.visit_id,
        errors: [],
      });
    }

    patientMap.get(key)!.errors.push({
      field: error.error_field,
      segment: error.error_segment,
      currentValue: error.current_value,
      validValues: error.valid_values,
      message: error.error_message,
      ruleId: error.error_code,
      priority: error.priority,
    });
  }

  const patients = Array.from(patientMap.values());
  const fatalErrors = errors.filter(e => e.priority === 'FATAL').length;
  const warnings = errors.filter(e => e.priority === 'WARNING').length;

  return {
    preflightId,
    timestamp: new Date().toISOString(),
    agencyCode: '23A', // Fairfax
    scheduledSubmission,
    totalErrors: errors.length,
    fatalErrors,
    warnings,
    patients,
  };
}

/**
 * Get status of a previous push request
 */
export async function getNextGenPushStatus(requestId: string): Promise<{
  success: boolean;
  status?: string;
  processed?: number;
  error?: string;
}> {
  if (!isNextGenConfigured()) {
    return {
      success: false,
      error: 'NextGen API not configured',
    };
  }

  try {
    const statusUrl = `${NEXTGEN_API_URL}/status/${requestId}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), NEXTGEN_API_TIMEOUT);

    const response = await fetch(statusUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${NEXTGEN_API_KEY}`,
        'X-Source': 'Pryzma-SRE',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const responseData = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        success: false,
        error: responseData.error || `HTTP ${response.status}`,
      };
    }

    return {
      success: true,
      status: responseData.status,
      processed: responseData.processed,
    };
  } catch (error) {
    return {
      success: false,
      error: String(error),
    };
  }
}

/**
 * Test NextGen API connection
 */
export async function testNextGenConnection(): Promise<{
  success: boolean;
  message: string;
}> {
  if (!isNextGenConfigured()) {
    return {
      success: false,
      message: 'NextGen API not configured. Set NEXTGEN_PUSH_ENABLED=true and configure NEXTGEN_API_URL and NEXTGEN_API_KEY.',
    };
  }

  try {
    // Try to hit a health/status endpoint
    const healthUrl = NEXTGEN_API_URL.replace(/\/errors?\/?$/, '/health');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(healthUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${NEXTGEN_API_KEY}`,
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      return {
        success: true,
        message: `Connected to NextGen API at ${NEXTGEN_API_URL}`,
      };
    } else {
      return {
        success: false,
        message: `NextGen API returned HTTP ${response.status}`,
      };
    }
  } catch (error) {
    return {
      success: false,
      message: `Connection failed: ${error}`,
    };
  }
}

/**
 * Cancel a preflight push (mark work items as cancelled)
 */
export async function cancelNextGenPush(preflightId: string): Promise<{
  success: boolean;
  cancelled?: number;
  error?: string;
}> {
  if (!isNextGenConfigured()) {
    return {
      success: false,
      error: 'NextGen API not configured',
    };
  }

  try {
    const cancelUrl = `${NEXTGEN_API_URL}/cancel`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), NEXTGEN_API_TIMEOUT);

    const response = await fetch(cancelUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${NEXTGEN_API_KEY}`,
        'X-Source': 'Pryzma-SRE',
      },
      body: JSON.stringify({ preflightId }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const responseData = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        success: false,
        error: responseData.error || `HTTP ${response.status}`,
      };
    }

    return {
      success: true,
      cancelled: responseData.cancelled || 0,
    };
  } catch (error) {
    return {
      success: false,
      error: String(error),
    };
  }
}
