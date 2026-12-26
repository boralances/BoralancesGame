'use client';

import { KeyCraftEmblem } from '@/components/brand/KeyCraftEmblem';

/** Shared by error.tsx and global-error.tsx. Uses plain links: the router itself may have failed. */
export function CrashScreen({ digest, reset }: { digest?: string; reset: () => void }) {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-5 p-6 text-center bg-[#070a14] text-slate-100">
      <KeyCraftEmblem size={64} />
      <div>
        <h1 className="text-2xl font-extrabold">This page stopped working</h1>
        <p className="mt-2 max-w-md text-sm text-slate-300">
          Your progress is saved in this browser. Try the page again, or go back to the studio.
        </p>
        {digest && <p className="mt-2 font-mono text-xs text-slate-400">Error {digest}</p>}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className="duo-btn duo-btn-cyan px-5 py-2.5 text-sm">Try again</button>
        <a href="/" className="duo-btn duo-btn-slate px-5 py-2.5 text-sm">Back to studio</a>
      </div>
    </main>
  );
}
