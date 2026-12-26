'use client';

import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';

/**
 * Modal behaviour for a dialog: moves focus in, traps Tab, closes on Escape, locks page scroll,
 * keeps engine shortcuts from firing behind it, and gives focus back afterwards.
 */
export function useDialogFocus<T extends HTMLElement>(
  open: boolean,
  onClose: () => void
): RefObject<T | null> {
  const ref = useRef<T>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    const items = () =>
      Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
    (dialog.querySelector<HTMLElement>('[data-autofocus]') ?? items()[0] ?? dialog).focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close.current();
        return;
      }
      if (e.key === 'Tab') {
        const list = items();
        const first = list[0];
        const last = list[list.length - 1];
        const active = document.activeElement;
        const outside = !dialog.contains(active);
        if (!list.length) e.preventDefault();
        else if (e.shiftKey && (active === first || outside)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || outside)) {
          e.preventDefault();
          first.focus();
        }
        e.stopPropagation();
        return;
      }
      if (!dialog.contains(e.target as Node)) e.stopPropagation();
    };
    const contain = (e: KeyboardEvent) => e.stopPropagation();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown, true);
    dialog.addEventListener('keydown', contain);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKeyDown, true);
      dialog.removeEventListener('keydown', contain);
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  return ref;
}
