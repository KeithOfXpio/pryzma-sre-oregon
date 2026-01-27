/**
 * Error Analyzer Service
 * Analyzes validation errors and generates fix instructions using Delphi AI
 */

import { getClaudeClient } from './claude-client';
import {
  ERROR_ANALYSIS_SYSTEM_PROMPT,
  ERROR_ANALYSIS_USER_PROMPT,
  fillPromptTemplate,
} from './prompts';
import { createHash } from 'crypto';

// =============================================================================
// Types
// =============================================================================

export interface ValidationError {
  id?: number;
  ruleId: string;
  segment: string;
  field: string;
  currentValue: string;
  errorMessage: string;
  severity: 'FATAL' | 'WARNING';
  patientName?: string;
  consumerId?: string;
  messageType?: string;
}

export interface NextGenInstructions {
  screen: string;
  field: string;
  currentValue: string;
  requiredFormat: string;
  steps: string[];
}

export interface ErrorAnalysis {
  errorId?: number;
  errorHash: string;
  rootCause: string;
  dbhdsRuleReference: string;
  validValues: string[];
  severity: 'critical' | 'high' | 'medium' | 'low';
  nextgenInstructions: NextGenInstructions;
  commonMistakes: string[];
  estimatedFixMinutes: number;
  preventionTip: string;
  cached: boolean;
  tokensUsed?: number;
}

// =============================================================================
// In-memory cache for error analyses (can be replaced with DB cache)
// =============================================================================

const analysisCache = new Map<string, { analysis: ErrorAnalysis; timestamp: number }>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function generateErrorHash(error: ValidationError): string {
  const hashInput = `${error.ruleId}|${error.segment}|${error.field}|${error.currentValue}`;
  return createHash('md5').update(hashInput).digest('hex');
}

function getCachedAnalysis(hash: string): ErrorAnalysis | null {
  const cached = analysisCache.get(hash);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return { ...cached.analysis, cached: true };
  }
  if (cached) {
    analysisCache.delete(hash); // Expired
  }
  return null;
}

function cacheAnalysis(hash: string, analysis: ErrorAnalysis): void {
  analysisCache.set(hash, { analysis, timestamp: Date.now() });
}

// =============================================================================
// Error Analyzer Service
// =============================================================================

export class ErrorAnalyzerService {
  private claude: ReturnType<typeof getClaudeClient> | null = null;

  /**
   * Get client lazily to avoid errors at service creation time
   */
  private getClient() {
    if (!this.claude) {
      this.claude = getClaudeClient();
    }
    return this.claude;
  }

  /**
   * Analyze a single validation error and get fix instructions
   */
  async analyzeError(error: ValidationError): Promise<ErrorAnalysis> {
    const errorHash = generateErrorHash(error);

    // Check cache first
    const cached = getCachedAnalysis(errorHash);
    if (cached) {
      return cached;
    }

    // Generate prompt
    const prompt = fillPromptTemplate(ERROR_ANALYSIS_USER_PROMPT, {
      ruleId: error.ruleId,
      segment: error.segment,
      field: error.field,
      currentValue: error.currentValue || '(empty)',
      errorMessage: error.errorMessage,
      severity: error.severity,
      patientName: error.patientName || 'Unknown',
      consumerId: error.consumerId || 'Unknown',
      messageType: error.messageType || 'Unknown',
    });

    try {
      const client = this.getClient();
      const response = await client.completeJson<Omit<ErrorAnalysis, 'errorId' | 'errorHash' | 'cached' | 'tokensUsed'>>(
        prompt,
        ERROR_ANALYSIS_SYSTEM_PROMPT
      );

      const analysis: ErrorAnalysis = {
        errorId: error.id,
        errorHash,
        ...response.data,
        cached: false,
        tokensUsed: response.tokens.input + response.tokens.output,
      };

      // Cache the result
      cacheAnalysis(errorHash, analysis);

      return analysis;
    } catch (err) {
      // Return a fallback analysis if AI fails
      console.error('Error analyzing error with AI:', err);
      return this.getFallbackAnalysis(error, errorHash);
    }
  }

  /**
   * Analyze multiple errors in a batch
   */
  async analyzeErrors(errors: ValidationError[]): Promise<ErrorAnalysis[]> {
    const results: ErrorAnalysis[] = [];

    for (const error of errors) {
      try {
        const analysis = await this.analyzeError(error);
        results.push(analysis);
      } catch (err) {
        console.error(`Failed to analyze error ${error.ruleId}:`, err);
        results.push(this.getFallbackAnalysis(error, generateErrorHash(error)));
      }
    }

    return results;
  }

  /**
   * Get a quick suggested fix without full AI analysis
   */
  async getQuickFix(errorCode: string, fieldValue: string): Promise<string> {
    // Common quick fixes based on error patterns
    const quickFixes: Record<string, string> = {
      'PID 0801': `Invalid gender code. Valid values are: 01A (Male), 02A (Female), 97A (Other), 98A (Unknown). Current value "${fieldValue}" is not valid.`,
      'PID 1001': `Invalid race code. See DBHDS code table for valid race codes (01A-08A, 97A, 98A).`,
      'ZAA 0601': `Invalid drug type code. See DBHDS code table for valid drug types (01A-20A, 96A).`,
      'PV1 3601': `Invalid discharge status. For A03 messages, use codes 01A-07A, 96A.`,
      'PID 1901': `SSN format error. SSN must be exactly 9 digits with no dashes or spaces.`,
      'PV1 4401': `Admission date required for this message type.`,
      'PV1 4501': `Discharge date required for A03 (discharge) messages.`,
    };

    return quickFixes[errorCode] || `Error ${errorCode}: Please review the DBHDS business rules for field requirements.`;
  }

  /**
   * Fallback analysis when AI is unavailable
   */
  private getFallbackAnalysis(error: ValidationError, errorHash: string): ErrorAnalysis {
    // Map common errors to predefined analyses
    const fallbackMap: Record<string, Partial<ErrorAnalysis>> = {
      'PID 0801': {
        rootCause: 'Gender code does not match DBHDS required format',
        dbhdsRuleReference: 'PID 0801 - Gender must be a valid DBHDS code',
        validValues: ['01A - Male', '02A - Female', '97A - Other', '98A - Unknown'],
        nextgenInstructions: {
          screen: 'Patient Demographics',
          field: 'Gender',
          currentValue: error.currentValue,
          requiredFormat: 'DBHDS Gender Code (01A, 02A, 97A, or 98A)',
          steps: [
            'Open Patient Demographics screen',
            'Locate the Gender field',
            'Change value to use DBHDS code format',
            'Valid codes: 01A (Male), 02A (Female), 97A (Other), 98A (Unknown)',
            'Save the record',
          ],
        },
        commonMistakes: [
          'Using "M" or "F" instead of DBHDS codes',
          'Using "Male" or "Female" text instead of codes',
        ],
        estimatedFixMinutes: 2,
        preventionTip: 'Ensure intake staff use the DBHDS code dropdown, not free text',
      },
    };

    const fallback = fallbackMap[error.ruleId] || {};

    return {
      errorId: error.id,
      errorHash,
      rootCause: fallback.rootCause || `Validation rule ${error.ruleId} failed for field ${error.field}`,
      dbhdsRuleReference: fallback.dbhdsRuleReference || error.ruleId,
      validValues: fallback.validValues || ['Refer to DBHDS documentation'],
      severity: error.severity === 'FATAL' ? 'high' : 'medium',
      nextgenInstructions: fallback.nextgenInstructions || {
        screen: 'Patient Record',
        field: error.field,
        currentValue: error.currentValue,
        requiredFormat: 'See DBHDS specification',
        steps: [
          `Open the patient record in NextGen`,
          `Locate the ${error.field} field`,
          `Update the value to meet DBHDS requirements`,
          'Save the record',
        ],
      },
      commonMistakes: fallback.commonMistakes || ['Incorrect format or invalid code'],
      estimatedFixMinutes: fallback.estimatedFixMinutes || 3,
      preventionTip: fallback.preventionTip || 'Review DBHDS code tables before data entry',
      cached: false,
      tokensUsed: 0,
    };
  }

  /**
   * Clear the analysis cache (useful for testing)
   */
  clearCache(): void {
    analysisCache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; hitRate: number } {
    return {
      size: analysisCache.size,
      hitRate: 0, // Would need to track hits/misses for real stat
    };
  }
}

// Export singleton instance
let analyzerInstance: ErrorAnalyzerService | null = null;

export function getErrorAnalyzer(): ErrorAnalyzerService {
  if (!analyzerInstance) {
    analyzerInstance = new ErrorAnalyzerService();
  }
  return analyzerInstance;
}
