'use client';

import { usePathname } from 'next/navigation';
import NavBar from './NavBar';
import FooterBar from './FooterBar';

/**
 * Wraps children with the Pryzma NavBar and footer, EXCEPT on
 * /nextgen-sim which has its own blue NextGen header.
 */
export default function LayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isSimulator = pathname.startsWith('/nextgen-sim');

  if (isSimulator) {
    // Render ONLY the page content — no Pryzma chrome
    return <main className="min-h-screen">{children}</main>;
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Navigation Header — always visible, never collapses */}
      <div className="shrink-0">
        <NavBar />
      </div>

      {/* Main Content — only scrollable area */}
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>

      {/* Footer — always visible, never collapses */}
      <div className="shrink-0">
        <FooterBar />
      </div>
    </div>
  );
}
