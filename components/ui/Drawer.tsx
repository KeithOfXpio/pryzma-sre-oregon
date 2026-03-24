'use client';

import React, { ReactNode, useCallback, useEffect } from 'react';
import { useClickOutside } from '@/lib/hooks/use-click-outside';

/* ═══════════════════════════════════════════════════════════
   Drawer — Right-side slide-out panel

   Used for message detail view. Slides in from the right
   with a transition. Closes on outside click or Escape.

   Usage:
     <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Message Detail">
       <MessageDetail record={selectedRecord} />
     </Drawer>
   ═══════════════════════════════════════════════════════════ */

export type DrawerWidth = 'md' | 'lg';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: DrawerWidth;
}

const widthClasses: Record<DrawerWidth, string> = {
  md: 'max-w-md',
  lg: 'max-w-lg',
};

export default function Drawer({
  open,
  onClose,
  title,
  children,
  width = 'lg',
}: DrawerProps) {
  const handleClose = useCallback(() => onClose(), [onClose]);
  const panelRef = useClickOutside<HTMLDivElement>(handleClose);

  /* Prevent body scroll while drawer is open */
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <>
      {/* Overlay backdrop — only visible when open */}
      <div
        className={[
          'fixed inset-0 z-40 bg-black/30 transition-opacity duration-200',
          open ? 'opacity-100' : 'opacity-0 pointer-events-none',
        ].join(' ')}
        aria-hidden="true"
      />

      {/* Slide-out panel */}
      <div
        ref={(open ? panelRef : undefined) as React.RefObject<HTMLDivElement> | undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        aria-hidden={!open}
        className={[
          'fixed top-0 right-0 z-50 h-full w-full bg-surface border-l border-border shadow-lg',
          'flex flex-col',
          'transition-transform duration-200 ease-in-out',
          widthClasses[width],
          open ? 'translate-x-0' : 'translate-x-full',
        ].join(' ')}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <h2
            id="drawer-title"
            className="text-base font-semibold text-[var(--text-primary)] truncate"
          >
            {title}
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-surface-muted transition-colors"
            aria-label="Close"
          >
            {/* X icon */}
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {children}
        </div>
      </div>
    </>
  );
}
