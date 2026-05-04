// Certification phase state machine for OHA ROADS providers.
//
// Per EDI Spec v1.52 Appendix B (p.67-68), every provider goes through:
//   1. STATUS cert pass 1 — submit + OHA approves
//   2. STATUS cert pass 2 — submit + OHA approves
//   3. NMS cert pass 1   — submit + OHA approves
//   4. NMS cert pass 2   — submit + OHA approves
//   5. Production
//
// Pryzma encodes the current phase in providers.certification_status so the
// pipeline + results-upload routes can do the right thing automatically:
//   - During cert phases: filenames get CERT prefix, file_type must match phase
//   - On cert acceptance: phase auto-advances
//   - Production: CERT prefix stripped, NMS allowed
//
// The /certification page reads this same state to render its progress UI.

export type CertStatus =
  | 'pending'                  // initial — no OHA contact yet
  | 'registration'             // registered with OHA
  | 'credentials'              // received P#, UPN, SFTP password
  | 'sftp'                     // SFTP connectivity confirmed
  | 'status_cert_1'            // first STATUS cert approved
  | 'status_cert_2'            // second STATUS cert approved (STATUS fully certified)
  | 'nms_cert_1'               // first NMS cert approved
  | 'nms_cert_2'               // second NMS cert approved (fully certified)
  | 'certified';               // alias for nms_cert_2 — eligible for production

export type FileType = 'STATUS' | 'SERVICE';

/** Ordered phases — index() acts as completion progress. */
export const CERT_PHASES: CertStatus[] = [
  'pending', 'registration', 'credentials', 'sftp',
  'status_cert_1', 'status_cert_2',
  'nms_cert_1', 'nms_cert_2',
  'certified',
];

/**
 * Decide whether the *next* file the provider sends should be a cert file or
 * a production file. The operator's `is_certification` request is overridden
 * if it conflicts with the provider's actual phase.
 *
 * Returns:
 *   { isCertification, certPass } — pass is 1 or 2 during cert; null in production
 *   or { error } — phase forbids this file_type entirely (e.g. NMS before STATUS done)
 */
export function decideFileMode(
  status: CertStatus | string,
  fileType: FileType,
): { isCertification: boolean; certPass: 1 | 2 | null; reason?: string } | { error: string; reason: string } {
  const s = (status || 'pending') as CertStatus;

  if (fileType === 'STATUS') {
    // Pre-STATUS-cert phases: next STATUS is cert
    if (['pending', 'registration', 'credentials', 'sftp'].includes(s)) {
      return { isCertification: true, certPass: 1, reason: 'STATUS cert pass 1 (initial)' };
    }
    if (s === 'status_cert_1') {
      return { isCertification: true, certPass: 2, reason: 'STATUS cert pass 2 (after pass 1 approval)' };
    }
    // status_cert_2 / nms_cert_1 / nms_cert_2 / certified — STATUS is now production
    return { isCertification: false, certPass: null, reason: 'STATUS production (provider STATUS-certified)' };
  }

  // SERVICE (NMS)
  if (['pending', 'registration', 'credentials', 'sftp', 'status_cert_1'].includes(s)) {
    return {
      error: 'nms_blocked_pre_status_cert',
      reason: `NMS submission blocked: STATUS not yet certified (current phase: ${s}). Per EDI Spec v1.52 p.17, an error-free STATUS transaction must be received before NMS is accepted.`,
    };
  }
  if (s === 'status_cert_2') {
    return { isCertification: true, certPass: 1, reason: 'NMS cert pass 1 (after STATUS cert complete)' };
  }
  if (s === 'nms_cert_1') {
    return { isCertification: true, certPass: 2, reason: 'NMS cert pass 2 (after pass 1 approval)' };
  }
  // nms_cert_2 / certified
  return { isCertification: false, certPass: null, reason: 'NMS production (provider fully certified)' };
}

/**
 * After OHA accepts a cert file, advance the provider's phase. Only call this
 * when the batch was definitely a cert file (is_certification=true) and OHA
 * fully accepted it (no rejected transactions).
 */
export function nextPhaseAfterCertAcceptance(
  current: CertStatus | string,
  fileType: FileType,
): CertStatus | null {
  const s = (current || 'pending') as CertStatus;
  if (fileType === 'STATUS') {
    if (['pending', 'registration', 'credentials', 'sftp'].includes(s)) return 'status_cert_1';
    if (s === 'status_cert_1') return 'status_cert_2';
    return null;  // already past STATUS cert; nothing to advance
  }
  // SERVICE
  if (s === 'status_cert_2') return 'nms_cert_1';
  if (s === 'nms_cert_1') return 'nms_cert_2';
  return null;
}

/** True if provider is in any cert phase (not yet production). */
export function isInCertification(status: CertStatus | string): boolean {
  const s = (status || 'pending') as CertStatus;
  return s !== 'nms_cert_2' && s !== 'certified';
}

/** True if provider has completed STATUS cert (NMS submissions allowed). */
export function isStatusCertified(status: CertStatus | string): boolean {
  const s = (status || 'pending') as CertStatus;
  return ['status_cert_2', 'nms_cert_1', 'nms_cert_2', 'certified'].includes(s);
}
