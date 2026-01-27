'use client';

import { useState, useEffect } from 'react';

interface RejectionBadgeProps {
  className?: string;
}

export default function RejectionBadge({ className = '' }: RejectionBadgeProps) {
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchPendingCount() {
      try {
        const response = await fetch('/api/rejections/count');
        if (response.ok) {
          const data = await response.json();
          setPendingCount(data.pending || 0);
        }
      } catch (error) {
        console.error('Failed to fetch rejection count:', error);
      } finally {
        setLoading(false);
      }
    }

    fetchPendingCount();

    // Refresh count every 30 seconds
    const interval = setInterval(fetchPendingCount, 30000);
    return () => clearInterval(interval);
  }, []);

  if (loading || pendingCount === 0) {
    return null;
  }

  return (
    <span className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-xs font-bold bg-white text-red-600 rounded-full ${className}`}>
      {pendingCount > 99 ? '99+' : pendingCount}
    </span>
  );
}
