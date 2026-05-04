'use client';

import { usePathname } from 'next/navigation';
import NavBar from './NavBar';

/**
 * Wraps children with the Pryzma NavBar and footer, EXCEPT on
 * /nextgen-sim which has its own blue NextGen header.
 */
export default function LayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isSimulator = pathname.startsWith('/nextgen-sim');

  if (isSimulator) {
    // Render ONLY the page content — no Pryzma chrome
    return <>{children}</>;
  }

  return (
    <>
      <NavBar />
      <main className="min-h-screen">{children}</main>
      <footer className="bg-gray-800 text-gray-400 text-xs py-4 text-center">
        <span className="text-gray-500">Pryzma State Reporting Engine</span> &mdash; Oregon ROADS EDI v2 | Delphi Cyber Pro
      </footer>
    </>
  );
}
