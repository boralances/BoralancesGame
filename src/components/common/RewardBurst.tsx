'use client';

import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const COLORS = ['var(--ok)', 'var(--accent)', 'var(--warn)', 'var(--bad)', 'var(--info)'];
const COUNT = 26;

/** Fixed angles and distances, so the server and the browser draw the same markup. */
const PIECES = Array.from({ length: COUNT }, (_, i) => {
  const angle = (i / COUNT) * Math.PI * 2 + (i % 3) * 0.16;
  const reach = 110 + ((i * 47) % 90);
  return {
    '--x': `${Math.round(Math.cos(angle) * reach)}px`,
    '--y': `${Math.round(Math.sin(angle) * reach)}px`,
    '--turn': `${((i * 83) % 540) - 270}deg`,
    background: COLORS[i % COLORS.length],
    animationDelay: `${(i % 5) * 18}ms`,
    borderRadius: i % 2 ? '50%' : '2px',
  } as React.CSSProperties;
});

/** One celebration. Mount it, or change its key, to play it. Place it inside a positioned parent. */
export function RewardBurst() {
  return (
    <span className="kc-burst" aria-hidden="true">
      {PIECES.map((style, i) => <i key={i} style={style} />)}
    </span>
  );
}

const COUNT_MS = 850;

/** Counts from zero to a reward. The full number is in the markup, so it is right without animation too. */
export function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion || to <= 0) return;
    const start = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
      el.textContent = String(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = String(to);
    };
  }, [to, reducedMotion]);
  return (
    <>
      <span ref={ref} aria-hidden="true" className="tabular-nums" suppressHydrationWarning>{to}</span>
      <span className="sr-only">{to}</span>
    </>
  );
}
