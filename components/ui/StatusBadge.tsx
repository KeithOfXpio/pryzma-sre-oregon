'use client';

import { ReactNode } from 'react';

/* ═══════════════════════════════════════════════════════════
   StatusBadge — Unified pill/badge for status display

   Used across Pending, Batches, and Spec Manager pages.
   Maps status values to semantic colors and human-readable labels.

   Usage:
     <StatusBadge status="holding" />
     <StatusBadge status="passed" size="sm" />
     <StatusBadge status="active" icon={<CheckCircle2 className="w-3 h-3" />} />
     <StatusBadge status="failed" fill />   ← fills parent column width

   `fill` makes the badge stretch to its container width with
   centered text — use this inside table/grid columns so every
   badge in the column is the same width.
   ═══════════════════════════════════════════════════════════ */

export type BadgeSize = 'sm' | 'md';

export interface StatusBadgeProps {
  status: string;
  size?: BadgeSize;
  label?: string;        // Override the auto-generated label
  icon?: ReactNode;      // Optional leading icon
  children?: ReactNode;  // Override content entirely
  fill?: boolean;        // Stretch to fill parent width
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
  warning:            { bg: 'bg-warning-light',  text: 'text-warning',       border: 'border-warning' },
  warnings:           { bg: 'bg-warning-light',  text: 'text-warning',       border: 'border-warning' },

  // Document gate states
  locked:             { bg: 'bg-success-light',  text: 'text-success',       border: 'border-success' },

  // Pipeline / batch statuses
  completed:          { bg: 'bg-success-light',  text: 'text-success',       border: 'border-success' },
  processing:         { bg: 'bg-warning-light',  text: 'text-warning',       border: 'border-warning' },
  pending:            { bg: 'bg-warning-light',  text: 'text-warning',       border: 'border-warning' },

  // Spec Manager statuses
  active:             { bg: 'bg-info-light',     text: 'text-info',          border: 'border-info' },
  analyzed:           { bg: 'bg-purple-100',     text: 'text-purple-800',    border: 'border-purple-300' },
  archived:           { bg: 'bg-surface-muted',  text: 'text-[var(--text-muted)]', border: 'border-border' },
  detected:           { bg: 'bg-purple-100',     text: 'text-purple-800',    border: 'border-purple-300' },
  reviewed:           { bg: 'bg-info-light',     text: 'text-info',          border: 'border-info' },
  implemented:        { bg: 'bg-success-light',  text: 'text-success',       border: 'border-success' },
  nextgen_flagged:    { bg: 'bg-orange-100',     text: 'text-orange-800',    border: 'border-orange-300' },
  dismissed:          { bg: 'bg-surface-muted',  text: 'text-[var(--text-muted)]', border: 'border-border' },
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
  warning:            'Warning',
  warnings:           'Warnings',
  locked:             'Locked',
  pending:            'Pending',
  completed:          'Completed',
  processing:         'Processing',
  active:             'Active',
  analyzed:           'Analyzed',
  archived:           'Archived',
  detected:           'New',
  reviewed:           'Reviewed',
  implemented:        'Implemented',
  nextgen_flagged:    'NextGen',
  dismissed:          'Dismissed',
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
