'use client';

import { KeyCraftEmblem } from '@/components/brand/KeyCraftEmblem';
import { Button, buttonClass } from '@/components/ui/Button';

/** Shared by error.tsx and global-error.tsx. Uses plain links: the router itself may have failed. */
export function CrashScreen({ digest, reset }: { digest?: string; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-canvas p-6 text-center">
      <KeyCraftEmblem size={64} />
      <div>
        <h1 className="ui-display">This page stopped working</h1>
        <p className="ui-body mt-2 max-w-md">
          Your progress is saved in this browser. Try the page again, or go back to the studio.
        </p>
        {digest && <p className="ui-micro mt-3">Error {digest}</p>}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="primary" size="lg" onClick={reset}>Try again</Button>
        <a href="/" className={buttonClass('secondary', 'lg')}>Back to studio</a>
      </div>
    </main>
  );
}
