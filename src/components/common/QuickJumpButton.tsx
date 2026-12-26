'use client';

import { Search } from 'lucide-react';

export function QuickJumpButton() {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event('open-command-palette'))} className="duo-btn duo-btn-cyan px-5 py-2.5 text-sm">
      <Search className="w-4 h-4" /> Search the studio
      <kbd className="font-mono text-xs">Ctrl+K</kbd>
    </button>
  );
}
