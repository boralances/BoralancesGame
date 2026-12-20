'use client';

import React from 'react';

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
    </div>
  );
}
