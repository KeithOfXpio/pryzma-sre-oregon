'use client';

import { ReactNode, useState } from 'react';

/* ═══════════════════════════════════════════════════════════
   AlertBanner — Dismissible notification banner

   Renders at the top of a page section. Supports warning,
   info, and danger variants mapped to semantic color tokens.

   Usage:
     <AlertBanner variant="warning" message="Pipeline is locked by another user." />
     <AlertBanner variant="danger" message="Failed to load." dismissible={false} />
   ═══════════════════════════════════════════════════════════ */

export type AlertVariant = 'warning' | 'info' | 'danger';

export interface AlertBannerProps {
  variant: AlertVariant;
  message: string;
  dismissible?: boolean;
  onDismiss?: () => void;
  action?: ReactNode;  // Optional action button/link at the right
}

const variantStyles: Record<AlertVariant, { bg: string; border: string; text: string; icon: string }> = {
  warning: {
    bg: 'bg-warning-surface',
    border: 'border-warning',
    text: 'text-warning',
    icon: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z',
  },
  info: {
    bg: 'bg-info-surface',
    border: 'border-info',
    text: 'text-info',
    icon: 'M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0Zm-9-3.75h.008v.008H12V8.25Z',
  },
  danger: {
    bg: 'bg-danger-surface',
    border: 'border-danger',
    text: 'text-danger',
    icon: 'M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0Zm-9 3.75h.008v.008H12v-.008Z',
  },
};

export default function AlertBanner({
  variant,
  message,
  dismissible = true,
  onDismiss,
  action,
}: AlertBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  const style = variantStyles[variant];

  function handleDismiss() {
    setDismissed(true);
    onDismiss?.();
  }

  return (
    <div
      role="alert"
      className={[
        'flex items-start gap-3 rounded-lg border px-4 py-3 text-sm',
        style.bg,
        style.border,
        style.text,
      ].join(' ')}
    >
      {/* Icon */}
      <svg
        className="h-5 w-5 shrink-0 mt-0.5"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d={style.icon} />
      </svg>

      {/* Message */}
      <p className="flex-1">{message}</p>

      {/* Optional action slot */}
      {action && <div className="shrink-0">{action}</div>}

      {/* Dismiss button */}
      {dismissible && (
        <button
          onClick={handleDismiss}
          className="shrink-0 p-0.5 rounded hover:bg-black/10 transition-colors"
          aria-label="Dismiss"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}
