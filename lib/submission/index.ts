// ROADS Submission Builder Interface
// Oregon OHA ROADS EDI v2 - Asterisk-delimited flat files

import { ROADSFileType, ROADSBatch } from '../types';

/**
 * Represents a single transaction in a ROADS file.
 * A STATUS transaction = CPD + optional segment(s) (BHD, ADD, MCD, MOB, INS, etc.)
 * A SERVICE transaction = NMS record
 */
export interface ROADSTransaction {
  segments: string[];  // Each segment is a fully-formatted line ending with ~
}

/**
 * Result of building a ROADS file.
 */
export interface ROADSFileResult {
  content: string;
  fileName: string;
  fileType: ROADSFileType;
  batchNumber: string;
  totalRecords: number;
  totalTransactions: number;
}

/**
 * Configuration for building a ROADS file.
 */
export interface ROADSBuildConfig {
  facilityId: string;
  roadsId?: string;
  contactName: string;
  contactPhone: string;
  ediVersion?: string;       // Default "2"
  isCertification?: boolean; // Prefix with CERT
}

/**
 * Interface for ROADS file builders.
 * STATUS and SERVICE files have different structures.
 */
export interface ROADSFileBuilder {
  buildFile(
    transactions: ROADSTransaction[],
    config: ROADSBuildConfig
  ): ROADSFileResult;
}
