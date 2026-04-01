'use client';

import { ReactNode } from 'react';

/* ═══════════════════════════════════════════════════════════
   StatusBadge — Pill/badge for status display

   Maps hold_status, validation, and document gate values
   to the semantic color token system.

   Usage:
     <StatusBadge status="holding" />
     <StatusBadge status="passed" size="sm" />
   ═══════════════════════════════════════════════════════════ */

export type BadgeSize = 'sm' | 'md';

export interface StatusBadgeProps {
  status: string;
  size?: BadgeSize;
  label?: string;        // Override the auto-generated label
  icon?: ReactNode;      // Optional leading icon
  children?: ReactNode;  // Override content entirely
  fill?: boolean;        // Stretch to full width of container
}

/* ── Color mapping: status value → tailwind token classes ── */

interface BadgeStyle {
  bg: string;
  text: string;
  border: string;
}

const statusStyles: Record<string, BadgeStyle> = {
  // Hold statuses
  holding:            { bg: 'bg-warning-light',  text: 'text-warning',       border: 'border-warning' },
  awaiting_document:  { bg: 'bg-info-light',     text: 'text-info',          border: 'border-info' },
  flagged_for_review: { bg: 'bg-danger-light',   text: 'text-danger',        border: 'border-danger' },
  manually_released:  { bg: 'bg-success-light',  text: 'text-success',       border: 'border-success' },
  auto_released:      { bg: 'bg-success-light',  text: 'text-success',       border: 'border-success' },
  submitted:          { bg: 'bg-primary-light',  text: 'text-primary',       border: 'border-primary' },
  cancelled:          { bg: 'bg-surface-muted',  text: 'text-[var(--text-muted)]', border: 'border-border' },

  // Validation states
  passed:             { bg: 'bg-success-light',  text: 'text-success',       border: 'border-success' },
  failed:             { bg: 'bg-danger-light',   text: 'text-danger',        border: 'border-danger' },
  warnings:           { bg: 'bg-warning-light',  text: 'text-warning',       border: 'border-warning' },
  warning:            { bg: 'bg-warning-light',  text: 'text-warning',       border: 'border-warning' },

  // Rejection queue statuses
  in_progress:        { bg: 'bg-info-light',     text: 'text-info',          border: 'border-info' },
  fixed:              { bg: 'bg-success-light',  text: 'text-success',       border: 'border-success' },
  resubmitted:        { bg: 'bg-primary-light',  text: 'text-primary',       border: 'border-primary' },
  dismissed:          { bg: 'bg-surface-muted',  text: 'text-[var(--text-muted)]', border: 'border-border' },

  // Batch / pipeline statuses
  completed:          { bg: 'bg-success-light',  text: 'text-success',       border: 'border-success' },
  processing:         { bg: 'bg-warning-light',  text: 'text-warning',       border: 'border-warning' },
  active:             { bg: 'bg-info-light',     text: 'text-info',          border: 'border-info' },

  // ACK statuses
  accepted:           { bg: 'bg-success-light',  text: 'text-success',       border: 'border-success' },
  rejected:           { bg: 'bg-danger-light',   text: 'text-danger',        border: 'border-danger' },
  error:              { bg: 'bg-danger-light',   text: 'text-danger',        border: 'border-danger' },

  // Document gate states
  locked:             { bg: 'bg-success-light',  text: 'text-success',       border: 'border-success' },
  pending:            { bg: 'bg-warning-light',  text: 'text-warning',       border: 'border-warning' },
};

const defaultStyle: BadgeStyle = {
  bg: 'bg-surface-muted',
  text: 'text-[var(--text-secondary)]',
  border: 'border-border',
};

/* ── Human-readable labels ── */

const statusLabels: Record<string, string> = {
  holding:            'Holding',
  awaiting_document:  'Awaiting Document',
  flagged_for_review: 'Flagged',
  manually_released:  'Released',
  auto_released:      'Auto-Released',
  submitted:          'Submitted',
  cancelled:          'Cancelled',
  passed:             'Passed',
  failed:             'Failed',
  warnings:           'Warnings',
  warning:            'Warning',
  in_progress:        'In Progress',
  fixed:              'Fixed',
  resubmitted:        'Resubmitted',
  dismissed:          'Dismissed',
  completed:          'Completed',
  processing:         'Processing',
  active:             'Active',
  accepted:           'Accepted',
  rejected:           'Rejected',
  error:              'Error',
  locked:             'Locked',
  pending:            'Pending',
};

/* ── Size classes ── */

const sizeStyles: Record<BadgeSize, string> = {
  sm: 'px-1.5 py-0.5 text-[10px]',
  md: 'px-2 py-0.5 text-xs',
};

/* ── Component ── */

export default function StatusBadge({
  status,
  size = 'md',
  label,
  icon,
  children,
  fill = false,
}: StatusBadgeProps) {
  const style = statusStyles[status] || defaultStyle;
  const displayLabel = children ?? label ?? statusLabels[status] ?? status;

  return (
    <span
      className={[
        'inline-flex items-center justify-center gap-1 font-medium rounded-sm border whitespace-nowrap',
        style.bg,
        style.text,
        style.border,
        sizeStyles[size],
        fill ? 'w-full text-center' : '',
      ].join(' ')}
    >
      {icon}
      {displayLabel}
    </span>
  );
}
