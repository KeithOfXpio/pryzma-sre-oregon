'use client';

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
}

export default function PageHeader({
  title,
  subtitle,
  icon,
  actions,
  backHref = '/',
  backLabel = 'Dashboard',
}: PageHeaderProps) {
  const { brandColor } = useRole();

  return (
    <div className="bg-white rounded-lg shadow-md mb-6">
      <div className="flex">
        {/* Brand color bar */}
        <div className="w-1 flex-shrink-0" style={{ backgroundColor: brandColor }} />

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
