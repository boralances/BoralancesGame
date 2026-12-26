'use client';

import React from 'react';
import { usePathname } from 'next/navigation';

/** Fine noise over the gradients. Without it, 8-bit screens show visible colour bands. */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="180" height="180" filter="url(#n)"/></svg>'
)}")`;

const COURSES: [string, RegExp][] = [
  ['blender', /^\/(lesson|sandbox)\/blender/],
  ['blueprints', /^\/(lesson\/bp-|sandbox\/blueprints)/],
  ['coding', /^\/(lesson\/code-|sandbox\/coding|ide)/],
  ['world3d', /^\/world3d/],
];

/** Three soft lights. The theme picks their colours, and a course page tints the first one with its own. */
export function AmbientBackdrop() {
  const path = usePathname() ?? '/';
  const course = COURSES.find(([, match]) => match.test(path))?.[0];
  return (
    <div aria-hidden="true" data-course={course} className="kc-aurora pointer-events-none fixed inset-0 -z-10">
      <i /><i /><i />
      <div className="absolute inset-0 bg-studio-grid opacity-40" />
      <div className="absolute inset-0" style={{ backgroundImage: GRAIN, opacity: 0.024 }} />
    </div>
  );
}
