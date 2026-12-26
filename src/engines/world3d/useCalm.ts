import { useSyncExternalStore } from 'react';
import { useGameStore } from '@/store/useGameStore';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

/** True when the player asked for less movement, in Settings or in the system. */
export function useCalm(): boolean {
  const chosen = useGameStore((s) => s.reducedMotion);
  const system = useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
  return chosen || system;
}
