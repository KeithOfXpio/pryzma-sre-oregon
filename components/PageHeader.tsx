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

  /* When a mode-specific accentColor is passed the entire header gets that
   * background color (matching the NavBar submission-type button treatment).
   * Text and icons flip to white for contrast.  When no accentColor is
   * passed the header stays white with the brand-color left bar. */
  const colored = !!accentColor;

  return (
    <div
      className="rounded-lg shadow-md mb-6 overflow-hidden"
      style={colored ? { backgroundColor: barColor } : undefined}
    >
      <div className="flex">
        {/* Left accent bar — only shown on white (un-colored) headers */}
        {!colored && (
          <div className="w-1.5 flex-shrink-0 bg-white" style={{ backgroundColor: barColor }} />
        )}

        <div
          className={`flex-1 flex items-center justify-between px-5 py-4 ${colored ? '' : 'bg-white'}`}
        >
          {/* Left: icon + title block */}
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <div className={`flex-shrink-0 ${colored ? 'text-white/80' : 'text-[var(--text-secondary)]'}`}>
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h1 className={`text-xl font-semibold truncate ${colored ? 'text-white' : 'text-[var(--text-primary)]'}`}>
                {title}
              </h1>
              {subtitle && (
                <p className={`text-sm mt-0.5 truncate ${colored ? 'text-white/75' : 'text-[var(--text-secondary)]'}`}>
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {/* Right: back link + page actions */}
          <div className="flex items-center gap-2 flex-shrink-0 ml-4">
            <Link
              href={backHref}
              className={`inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded transition-colors ${
                colored
                  ? 'text-white/80 hover:text-white hover:bg-white/15'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-surface-muted'
              }`}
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
