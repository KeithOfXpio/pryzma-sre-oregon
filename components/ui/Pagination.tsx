'use client';

import Button from './Button';

/* ═══════════════════════════════════════════════════════════
   Pagination — Simple offset-based page navigation

   Shows "Showing X-Y of Z" text and Prev/Next buttons.

   Usage:
     <Pagination total={120} limit={25} offset={0} onChange={setOffset} />
   ═══════════════════════════════════════════════════════════ */

export interface PaginationProps {
  total: number;
  limit: number;
  offset: number;
  onChange: (newOffset: number) => void;
}

export default function Pagination({ total, limit, offset, onChange }: PaginationProps) {
  if (total === 0) return null;

  const start = offset + 1;
  const end = Math.min(offset + limit, total);
  const currentPage = Math.floor(offset / limit) + 1;
  const totalPages = Math.ceil(total / limit);
  const hasPrev = offset > 0;
  const hasNext = offset + limit < total;

  return (
    <div className="flex items-center justify-between py-3 text-sm">
      {/* Range indicator */}
      <span className="text-[var(--text-secondary)]">
        Showing {start}&ndash;{end} of {total}
      </span>

      {/* Page controls */}
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={!hasPrev}
          onClick={() => onChange(Math.max(0, offset - limit))}
        >
          Previous
        </Button>

        <span className="text-[var(--text-secondary)] text-xs px-2">
          Page {currentPage} of {totalPages}
        </span>

        <Button
          variant="outline"
          size="sm"
          disabled={!hasNext}
          onClick={() => onChange(offset + limit)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
