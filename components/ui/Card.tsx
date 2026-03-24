'use client';

import { ReactNode } from 'react';

/* ═══════════════════════════════════════════════════════════
   Card — Simple panel wrapper

   Uses surface bg, border, rounded-lg, shadow-sm tokens.
   Optional title renders as a section header with bottom border.

   Usage:
     <Card title="Holding">
       <p className="text-2xl font-bold">12</p>
     </Card>
   ═══════════════════════════════════════════════════════════ */

export interface CardProps {
  title?: string;
  children: ReactNode;
  className?: string;
}

export default function Card({ title, children, className = '' }: CardProps) {
  return (
    <div
      className={[
        'bg-surface rounded-lg shadow-sm border border-border',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {title && (
        <div className="px-4 py-3 border-b border-border">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            {title}
          </h3>
        </div>
      )}
      <div className="px-4 py-3">{children}</div>
    </div>
  );
}
