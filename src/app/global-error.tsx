'use client';

import './globals.css';
import { CrashScreen } from '@/components/common/CrashScreen';

/** Replaces the root layout, so it brings its own document. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased">
        <title>KeyCraft Studio stopped working</title>
        <CrashScreen digest={error.digest} reset={reset} />
      </body>
    </html>
  );
}
