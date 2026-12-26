'use client';

import React from 'react';

/** Fine noise over the gradients. Without it, 8-bit screens show visible colour bands. */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="180" height="180" filter="url(#n)"/></svg>'
)}")`;

export function AmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10"
      style={{
        backgroundImage:
          'radial-gradient(600px circle at 12% 10%, rgba(56,189,248,0.12), transparent 65%), radial-gradient(640px circle at 88% 28%, rgba(168,85,247,0.1), transparent 65%), radial-gradient(620px circle at 45% 92%, rgba(88,204,2,0.08), transparent 65%)',
      }}
    >
      <div className="absolute inset-0 bg-studio-grid opacity-40" />
      <div className="absolute inset-0" style={{ backgroundImage: GRAIN, opacity: 0.024 }} />
    </div>
  );
}
