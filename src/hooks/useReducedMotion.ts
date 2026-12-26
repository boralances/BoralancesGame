'use client';

import { useSyncExternalStore } from 'react';
import { useGameStore, useHydrated } from '@/store/useGameStore';

const QUERY = '(prefers-reduced-motion: reduce)';
const subscribe = (notify: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};

/** True when either the player's setting or the operating system asks for less motion. */
export function useReducedMotion(): boolean {
  const hydrated = useHydrated();
  const setting = useGameStore((s) => s.reducedMotion);
  const system = useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
  return system || (hydrated && setting);
}
