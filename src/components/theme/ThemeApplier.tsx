'use client';

import { useEffect } from 'react';
import { useGameStore } from '@/store/useGameStore';
import { setMasterVolume } from '@/lib/audio';

export function ThemeApplier() {
  const themeId = useGameStore((s) => s.themeId);
  const accentColor = useGameStore((s) => s.accentColor);
  const glassBlurPx = useGameStore((s) => s.glassBlurPx);
  const glassOpacity = useGameStore((s) => s.glassOpacity);
  const reducedMotion = useGameStore((s) => s.reducedMotion);
  const audioVolume = useGameStore((s) => s.audioVolume);
  const tickHeartRegen = useGameStore((s) => s.tickHeartRegen);

  const ensureToday = useGameStore((s) => s.ensureToday);

  useEffect(() => {
    tickHeartRegen();
    ensureToday();
    const id = setInterval(() => {
      tickHeartRegen();
      ensureToday();
    }, 5000);
    return () => clearInterval(id);
  }, [tickHeartRegen, ensureToday]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = themeId || 'aurora';
    root.dataset.reducedMotion = reducedMotion ? 'true' : 'false';
    root.style.setProperty('--accent-custom', accentColor || '#38bdf8');
    root.style.setProperty('--glass-blur', `${glassBlurPx || 20}px`);
    root.style.setProperty('--glass-alpha', ((glassOpacity || 64) / 100).toFixed(2));
    setMasterVolume((audioVolume ?? 100) / 100);
  }, [themeId, accentColor, glassBlurPx, glassOpacity, reducedMotion, audioVolume]);

  return null;
}
