'use client';

import React from 'react';

const COLORS = ['#58cc02', '#38bdf8', '#ffc800', '#ff86d0', '#a78bfa'];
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
