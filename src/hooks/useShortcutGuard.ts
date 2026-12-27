'use client';

import { useEffect } from 'react';
import type { TrackId } from '@/store/useGameStore';

/**
 * Prevents browser-hijacking shortcuts (bookmarks on Ctrl/Cmd+D, save on Ctrl/Cmd+S,
 * Tab focus escape in Blender, etc.) while NEVER blocking Monaco Editor's native
 * keybindings (attaches in bubble phase and never calls stopPropagation).
 */
export function useShortcutGuard(activeTrack: TrackId | null): void {
  useEffect(() => {
    if (!activeTrack) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isPlainInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') &&
        !target.closest('.monaco-editor');

      if (isPlainInput) return;

      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      // Browser-hijack protection (bubble phase: Monaco runs first, browser default is suppressed)
      if (mod && (key === 'd' || key === 's' || key === 'p' || key === '/')) {
        e.preventDefault();
        return;
      }

      if (activeTrack === 'writing' && mod && (key === 'b' || key === 'i' || key === 'k')) {
        e.preventDefault();
        return;
      }

      if (mod && e.shiftKey && (key === 'k' || key === 'l')) {
        e.preventDefault();
        return;
      }

      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        return;
      }

      // Tab switches modes in the Blender viewport, unless the keyboard is already walking the toolbars.
      if (activeTrack === 'blender' && e.key === 'Tab' && !(e.target instanceof Element && e.target.matches(':focus-visible'))) {
        e.preventDefault();
      }
    };

    // Bubble phase (false) so Monaco Editor handles its own shortcuts natively first
    window.addEventListener('keydown', handleKeyDown, false);
    return () => window.removeEventListener('keydown', handleKeyDown, false);
  }, [activeTrack]);
}

export function blurOnClick(e: React.MouseEvent<HTMLElement>): void {
  if (e.currentTarget && typeof e.currentTarget.blur === 'function') {
    e.currentTarget.blur();
  }
}
