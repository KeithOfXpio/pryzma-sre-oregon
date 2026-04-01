'use client';

import React, { ReactNode, useCallback, useEffect } from 'react';
import { useClickOutside } from '@/lib/hooks/use-click-outside';
import Button, { ButtonVariant } from './Button';

/* ═══════════════════════════════════════════════════════════
   InteractionModal — Centered modal shell for user interactions

   Provides the shared chrome (overlay, panel, header, footer)
   while leaving the body content to the caller via `children`.

   Use cases:
   - Confirm action:   pass a <p> asking for confirmation
   - Input value:      pass a labeled <input> the caller controls
   - Multi-field form: pass any form layout

   The caller owns all body state. `onConfirm` fires when the
   action button is clicked; the caller reads its own state.

   Usage (confirm):
     <InteractionModal open={show} onClose={close} onConfirm={doIt}
       title="Release Message" confirmLabel="Release" confirmVariant="success">
       <p>Release this message?</p>
     </InteractionModal>

   Usage (input):
     <InteractionModal open={show} onClose={close} onConfirm={submitValue}
       title="Apply Fix" confirmLabel="Apply" confirmVariant="success"
       confirmDisabled={!inputValue.trim()}>
       <label className="block text-sm font-medium mb-1">Corrected value</label>
       <input value={inputValue} onChange={e => setInputValue(e.target.value)}
         className="w-full border rounded px-3 py-2" autoFocus />
     </InteractionModal>
   ═══════════════════════════════════════════════════════════ */

export interface InteractionModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm?: () => void;         // Omit to hide the action button entirely
  title: string;
  children: ReactNode;
  icon?: ReactNode;               // Optional icon displayed left of title in header
  maxWidth?: string;              // Tailwind max-w class (default 'max-w-md')
  bodyClassName?: string;         // Override body wrapper classes (e.g., for scroll containers)
  confirmLabel?: string;
  confirmVariant?: ButtonVariant;
  confirmDisabled?: boolean;      // Disable the action button (e.g., empty input)
  confirmIcon?: ReactNode;        // Optional icon inside the action button
  cancelLabel?: string;           // Label for cancel button (default 'Cancel')
  showCancel?: boolean;           // Show cancel button in footer (default true)
  loading?: boolean;
  error?: string | null;
}

export default function InteractionModal({
  open,
  onClose,
  onConfirm,
  title,
  children,
  icon,
  maxWidth = 'max-w-md',
  bodyClassName,
  confirmLabel = 'Confirm',
  confirmVariant = 'primary',
  confirmDisabled = false,
  confirmIcon,
  cancelLabel = 'Cancel',
  showCancel = true,
  loading = false,
  error,
}: InteractionModalProps) {
  /* Close on outside click — only when open and not loading */
  const handleClose = useCallback(() => {
    if (!loading) onClose();
  }, [loading, onClose]);

  const panelRef = useClickOutside<HTMLDivElement>(handleClose);

  /* Close on Escape key */
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, loading, onClose]);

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
        aria-labelledby="interaction-modal-title"
        className={`bg-surface rounded-xl shadow-lg border border-border w-full ${maxWidth} mx-4`}
      >
        {/* Header — dark gradient */}
        <div className="bg-gradient-to-r from-gray-700 to-gray-800 px-5 py-4 rounded-t-xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            {icon && <span className="text-white">{icon}</span>}
            <h2
              id="interaction-modal-title"
              className="text-base font-semibold text-white"
            >
              {title}
            </h2>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="p-1 rounded-md text-white/70 hover:text-white transition-colors disabled:opacity-50"
            aria-label="Close"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body — caller-provided content */}
        <div className={bodyClassName ?? 'px-5 py-4 text-sm text-[var(--text-secondary)]'}>
          {children}

          {/* Error display */}
          {error && (
            <div className="mt-3 p-3 rounded-md bg-danger-surface border border-danger text-danger text-sm">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-border flex justify-end gap-2">
          {showCancel && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              disabled={loading}
            >
              {cancelLabel}
            </Button>
          )}
          {onConfirm && (
            <Button
              variant={confirmVariant}
              size="sm"
              onClick={onConfirm}
              loading={loading}
              disabled={confirmDisabled}
              icon={confirmIcon}
            >
              {confirmLabel}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Backward-compatible alias ── */
export type ConfirmDialogProps = InteractionModalProps;
export const ConfirmDialog = InteractionModal;
