// ROADS Flat File Builder
// Generates asterisk-delimited, tilde-terminated flat files per OHA EDI v2 spec
//
// File format rules (from spec):
// - Each segment starts with a segment identifier and ends with ~\n
// - Elements delimited with * (asterisk)
// - Multiple values within an element separated with | (pipe)
// - Sub-elements separated with : (colon)
// - Trailer segment: no hard return after ~
// - File naming: STATUS|SERVICE + 15-digit facility ID + CCYYMMDD + HHMMSS

import {
  ROADSFileBuilder,
  ROADSTransaction,
  ROADSBuildConfig,
  ROADSFileResult,
} from '../../submission/index';
import { ROADSFileType } from '../../types';

/**
 * Formats a date as CCYYMMDD string.
 */
function formatDate(date: Date): string {
  const y = date.getFullYear().toString();
  const m = (date.getMonth() + 1).toString().padStart(2, '0');
  const d = date.getDate().toString().padStart(2, '0');
  return `${y}${m}${d}`;
}

/**
 * Formats time as HHMMSS string (military time, to the second).
 */
function formatTime(date: Date): string {
  const h = date.getHours().toString().padStart(2, '0');
  const m = date.getMinutes().toString().padStart(2, '0');
  const s = date.getSeconds().toString().padStart(2, '0');
  return `${h}${m}${s}`;
}

/**
 * Generates the ROADS file name per spec:
 *   TYPE + 15-digit facility ID (zero-padded) + CCYYMMDD + HHMMSS
 *   Certification files prefixed with "CERT"
 */
function generateFileName(
  fileType: ROADSFileType,
  facilityId: string,
  isCertification: boolean,
  now: Date
): string {
  const prefix = isCertification ? 'CERT' : '';
  const paddedId = facilityId.padStart(15, '0');
  const date = formatDate(now);
  const time = formatTime(now);
  return `${prefix}${fileType}${paddedId}${date}${time}`;
}

/**
 * Builds a ROADS HDR (Header) segment.
 *
 * HDR*STATUS*{batchNum}*{date}*{facilityId}*{roadsId}*{contact}*{phone}*{ediVersion}*~
 */
function buildHeaderSegment(
  fileType: ROADSFileType,
  batchNumber: string,
  config: ROADSBuildConfig,
  submissionDate: string
): string {
  const fields = [
    'HDR',
    fileType,
    batchNumber,
    submissionDate,
    config.facilityId || '',
    config.roadsId || '',
    config.contactName,
    config.contactPhone,
    config.ediVersion || '2',
    '',  // Trailing empty field before ~
  ];
  return fields.join('*') + '~';
}

/**
 * Builds a ROADS TRL (Trailer) segment.
 *
 * TRL*{batchNum}*{totalTransactions}*{totalRecords}*~
 *
 * NOTE: No hard return after the trailer's tilde (per spec).
 */
function buildTrailerSegment(
  batchNumber: string,
  totalTransactions: number,
  totalRecords: number
): string {
  const fields = [
    'TRL',
    batchNumber,
    totalTransactions.toString(),
    totalRecords.toString(),
    '',
  ];
  return fields.join('*') + '~';
}

/**
 * Generates a unique batch number (1-6 digits).
 * In production this should come from a sequence in the DB.
 */
let batchCounter = 0;
export function generateBatchNumber(): string {
  batchCounter++;
  return batchCounter.toString();
}

// ============================================
// STATUS File Builder
// ============================================

export class StatusFileBuilder implements ROADSFileBuilder {
  buildFile(
    transactions: ROADSTransaction[],
    config: ROADSBuildConfig
  ): ROADSFileResult {
    const now = new Date();
    const submissionDate = formatDate(now);
    const batchNumber = generateBatchNumber();

    // Count total records (segments) across all transactions
    const totalRecords = transactions.reduce(
      (sum, tx) => sum + tx.segments.length, 0
    );
    const totalTransactions = transactions.length;

    // Build the file content
    const lines: string[] = [];

    // 1. Header
    lines.push(buildHeaderSegment('STATUS', batchNumber, config, submissionDate));

    // 2. All transaction segments
    for (const tx of transactions) {
      for (const segment of tx.segments) {
        lines.push(segment);
      }
    }

    // 3. Trailer (no newline after)
    const trailer = buildTrailerSegment(batchNumber, totalTransactions, totalRecords);

    // Join: header + segments get \n after each, trailer has no trailing \n
    const content = lines.join('\n') + '\n' + trailer;

    const fileName = generateFileName('STATUS', config.facilityId, config.isCertification || false, now);

    return {
      content,
      fileName,
      fileType: 'STATUS',
      batchNumber,
      totalRecords,
      totalTransactions,
    };
  }
}

// ============================================
// SERVICE (NMS) File Builder
// ============================================

export class ServiceFileBuilder implements ROADSFileBuilder {
  buildFile(
    transactions: ROADSTransaction[],
    config: ROADSBuildConfig
  ): ROADSFileResult {
    const now = new Date();
    const submissionDate = formatDate(now);
    const batchNumber = generateBatchNumber();

    const totalRecords = transactions.reduce(
      (sum, tx) => sum + tx.segments.length, 0
    );
    const totalTransactions = transactions.length;

    const lines: string[] = [];

    // 1. Header (same structure, different file type)
    lines.push(buildHeaderSegment('SERVICE', batchNumber, config, submissionDate));

    // 2. NMS records
    for (const tx of transactions) {
      for (const segment of tx.segments) {
        lines.push(segment);
      }
    }

    // 3. Trailer
    const trailer = buildTrailerSegment(batchNumber, totalTransactions, totalRecords);
    const content = lines.join('\n') + '\n' + trailer;

    const fileName = generateFileName('SERVICE', config.facilityId, config.isCertification || false, now);

    return {
      content,
      fileName,
      fileType: 'SERVICE',
      batchNumber,
      totalRecords,
      totalTransactions,
    };
  }
}
