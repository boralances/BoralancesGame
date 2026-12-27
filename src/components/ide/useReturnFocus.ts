import { useEffect, useRef, type MouseEvent, type RefObject } from 'react';

/**
 * Keeps the workbench shortcuts alive: they only work while focus is inside it, and a clicked button would
 * answer Space and Enter instead of the editor. Returns a click handler that hands focus back to the editor, or
 * only to the workbench when something else is about to cover the editor or take focus.
 */
export function useReturnFocus(workbench: RefObject<HTMLElement | null>, editor: () => { focus(): void } | null | undefined, debugging: boolean) {
  const giveBack = (to: 'editor' | 'workbench' = 'editor') => {
    workbench.current?.focus({ preventScroll: true });
    // On a touch screen the editor would open the keyboard.
    if (to === 'editor' && !window.matchMedia('(pointer: coarse)').matches) editor()?.focus();
  };
  const latest = useRef(giveBack);
  latest.current = giveBack;
  const before = useRef(debugging);
  useEffect(() => {
    const ended = before.current && !debugging;
    before.current = debugging;
    // The button that ended the session is gone, and focus with it.
    if (ended && document.activeElement === document.body) latest.current();
  }, [debugging]);
  return (e: MouseEvent, to?: 'editor' | 'workbench') => {
    // A click made with the keyboard has no count. That person is moving through the buttons.
    if (e.detail) giveBack(to);
  };
}
