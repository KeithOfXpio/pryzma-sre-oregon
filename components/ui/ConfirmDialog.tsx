'use client';

import React, { ReactNode, useCallback } from 'react';
import { useClickOutside } from '@/lib/hooks/use-click-outside';
import Button, { ButtonVariant } from './Button';

/* ═══════════════════════════════════════════════════════════
   ConfirmDialog — Centered modal for confirming actions

   Displays an overlay with a dialog box. Supports:
   - Custom confirm button variant and label
   - Loading state on confirm button
   - Error display (e.g., 409 Conflict lock messages)
   - Closes on outside click or Escape

   Usage:
     <ConfirmDialog
       open={showDialog}
       onClose={() => setShowDialog(false)}
       onConfirm={handleRelease}
       title="Release Message"
       confirmLabel="Release"
       confirmVariant="success"
       loading={releasing}
       error={conflictError}
     >
       <p>Release MSG-001 (A01 for Smith, John)?</p>
     </ConfirmDialog>
   ═══════════════════════════════════════════════════════════ */

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  confirmVariant?: ButtonVariant;
  loading?: boolean;
  error?: string | null;
}

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  children,
  confirmLabel = 'Confirm',
  confirmVariant = 'primary',
  loading = false,
  error,
}: ConfirmDialogProps) {
  /* Close on outside click — only when open */
  const handleClose = useCallback(() => {
    if (!loading) onClose();
  }, [loading, onClose]);

  const panelRef = useClickOutside<HTMLDivElement>(handleClose);

  if (!open) return null;

  return (
    /* Overlay */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      aria-hidden={!open}
    >
      {/* Dialog panel */}
      <div
        ref={panelRef as React.RefObject<HTMLDivElement>}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="bg-surface rounded-xl shadow-lg border border-border w-full max-w-md mx-4"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-border">
          <h2
            id="confirm-dialog-title"
            className="text-base font-semibold text-[var(--text-primary)]"
          >
            {title}
          </h2>
        </div>

        {/* Body */}
        <div className="px-5 py-4 text-sm text-[var(--text-secondary)]">
          {children}

          {/* 409 Conflict / error display */}
          {error && (
            <div className="mt-3 p-3 rounded-md bg-danger-surface border border-danger text-danger text-sm">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-border flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            variant={confirmVariant}
            size="sm"
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
