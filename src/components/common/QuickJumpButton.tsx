'use client';

import { Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function QuickJumpButton() {
  return (
    <Button variant="primary" size="lg" icon={<Search />} onClick={() => window.dispatchEvent(new Event('open-command-palette'))}>
      Search the studio
      <kbd className="font-mono text-xs">Ctrl+K</kbd>
    </Button>
  );
}
