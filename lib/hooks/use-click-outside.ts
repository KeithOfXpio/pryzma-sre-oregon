import { useEffect, useRef, RefObject } from 'react';

/* ═══════════════════════════════════════════════════════════
   useClickOutside — Closes dropdowns, menus, drawers, modals
   when the user clicks or focuses outside the referenced element.

   Usage:
     const ref = useClickOutside<HTMLDivElement>(() => setOpen(false));
     return <div ref={ref}>...</div>;

   Or with an existing ref:
     const ref = useRef<HTMLDivElement>(null);
     useClickOutside(() => setOpen(false), ref);

   Handles:
     - Mouse clicks (mousedown — fires before blur, avoids race conditions)
     - Touch events (touchstart — mobile)
     - Escape key (keydown)
   ═══════════════════════════════════════════════════════════ */

export function useClickOutside<T extends HTMLElement = HTMLElement>(
  handler: () => void,
  externalRef?: RefObject<T | null>
): RefObject<T | null> {
  const internalRef = useRef<T | null>(null);
  const ref = externalRef || internalRef;

  useEffect(() => {
    function onMouseDown(event: MouseEvent) {
      const el = ref.current;
      if (!el || el.contains(event.target as Node)) return;
      handler();
    }

    function onTouchStart(event: TouchEvent) {
      const el = ref.current;
      if (!el || el.contains(event.target as Node)) return;
      handler();
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        handler();
      }
    }

    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('touchstart', onTouchStart);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [handler, ref]);

  return ref;
}
