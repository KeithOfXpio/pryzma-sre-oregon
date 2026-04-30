'use client';

/* PageHeader — shared header bar for all Operations / Admin pages.
 *
 * PURPOSE: Provides a consistent top-of-page layout across the app:
 * brand color accent bar (left edge), page icon, title, subtitle,
 * back-navigation link, and an optional actions slot (buttons, dropdowns).
 *
 * USAGE ON A NEW PAGE:
 *   import PageHeader from '@/components/PageHeader';
 *   <PageHeader
 *     icon={<ClockIcon className="w-7 h-7" />}
 *     title="Pending Messages"
 *     subtitle="Review and release held HL7 messages"
 *     actions={<Button>Run Pipeline</Button>}
 *     backHref="/"           // optional, defaults to Dashboard
 *     backLabel="Dashboard"  // optional
 *   />
 *
 * NOTE: The outer container intentionally has NO overflow-hidden.
 * An earlier version clipped overflow, which cut off dropdown menus
 * rendered inside the `actions` slot.  If you need to constrain
 * content width, apply overflow on an inner wrapper instead. */

import Link from 'next/link';
import { useRole } from '@/lib/role-context';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  /** Override the left accent bar color. Defaults to customer brandColor.
   *  Pass the submission-type color (from useSubmissionType().color) on
   *  mode-specific pages (VIDES, ADT, ISP) so the bar reflects the active mode. */
  accentColor?: string;
}

export default function PageHeader({
  title,
  subtitle,
  icon,
  actions,
  backHref = '/',
  backLabel = 'Dashboard',
  accentColor,
}: PageHeaderProps) {
  const { brandColor } = useRole();
  const barColor = accentColor ?? brandColor;

  return (
    <div className="bg-white rounded-lg shadow-md mb-6">
      <div className="flex">
        {/* Mode / brand accent bar */}
        <div className="w-1 flex-shrink-0" style={{ backgroundColor: barColor }} />

        <div className="flex-1 flex items-center justify-between px-5 py-4">
          {/* Left: icon + title block */}
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <div className="flex-shrink-0 text-[var(--text-secondary)]">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-xl font-semibold text-[var(--text-primary)] truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-sm text-[var(--text-secondary)] mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {/* Right: back link + page actions */}
          <div className="flex items-center gap-2 flex-shrink-0 ml-4">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-surface-muted rounded transition-colors"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              {backLabel}
            </Link>
            {actions}
          </div>
        </div>
      </div>
    </div>
  );
}
