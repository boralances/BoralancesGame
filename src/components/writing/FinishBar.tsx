'use client';

import type { ReactNode } from 'react';
import { CheckCircle2, RotateCcw, Star, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { blurOnClick } from '@/hooks/useShortcutGuard';

export interface PageResult {
  stars: 1 | 2 | 3;
  seconds: number;
  wpm: number;
  accuracy: number;
  xp: number;
  beatGhost: boolean;
}

interface FinishBarProps {
  title: string;
  result: PageResult;
  bestRun: number;
  perfect: boolean;
  onReplay: () => void;
  /** The way forward, the view's one primary button. */
  children: ReactNode;
}

export function FinishBar({ title, result, bestRun, perfect, onReplay, children }: FinishBarProps) {
  return (
    <div className="sticky bottom-0 z-30 border-t border-line bg-surface-2 py-3">
      <div className="mx-auto flex max-w-5xl px-4 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <CheckCircle2 className="size-7 shrink-0 text-ok" aria-hidden="true" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-base font-bold text-ink">{title}</strong>
              <span role="img" aria-label={`${result.stars} of 3 stars`} className="flex gap-0.5">
                {[1, 2, 3].map((n) => <Star key={n} className={`size-4 ${n <= result.stars ? 'fill-warn text-warn' : 'text-line-strong'}`} />)}
              </span>
              {perfect && <Badge tone="ok">Perfect page</Badge>}
              {result.beatGhost && <Badge tone="warn" icon={<Zap aria-hidden="true" />}>Above target</Badge>}
            </div>
            <p className="ui-micro mt-0.5">
              {result.wpm} WPM · {result.accuracy}% accuracy · Best streak {bestRun} · +{result.xp} XP
            </p>
          </div>
        </div>
        <div className="flex gap-2 max-sm:w-full">
          <Button size="lg" icon={<RotateCcw aria-hidden="true" />} onClick={(e) => { blurOnClick(e); onReplay(); }}>Replay page</Button>
          {children}
        </div>
      </div>
    </div>
  );
}
