'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ListChecks, X } from 'lucide-react';
import { KeyCraftEmblem } from '@/components/brand/KeyCraftEmblem';
import { DailyQuests } from '@/components/home/DailyQuests';
import { MobileNavTrigger } from '@/components/layout/MobileNavDrawer';
import { StudioStats } from '@/components/layout/StudioStats';
import { IconButton } from '@/components/ui/IconButton';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { computeAccuracy, computeAvgReactionMs, useGameStore } from '@/store/useGameStore';

/** Phone and tablet top bar. Courses, destinations and preferences live in the navigation drawer. */
export function TopHud() {
  const detectOsOnce = useGameStore((s) => s.detectOsOnce);
  const [open, setOpen] = useState(false);

  useEffect(() => detectOsOnce(), [detectOsOnce]);

  return (
    <header className="sticky top-0 z-40 border-b border-line-subtle bg-surface-1">
      <div className="ui-page flex h-15 max-w-none items-center gap-3 py-0">
        <MobileNavTrigger />
        <Link href="/" className="flex shrink-0 items-center gap-2 rounded-lg text-[15px] font-extrabold tracking-tight text-ink">
          <KeyCraftEmblem size={30} />
          <span className="sr-only sm:not-sr-only">KeyCraft Studio</span>
        </Link>
        <StudioStats className="ml-auto gap-2.5 sm:gap-4" />
        <IconButton label="Daily quests and practice stats" side="end" outline aria-haspopup="dialog" onClick={() => setOpen(true)} className="size-10">
          <ListChecks />
        </IconButton>
      </div>
      {open && <StatsPopover onClose={() => setOpen(false)} />}
    </header>
  );
}

function StatsPopover({ onClose }: { onClose: () => void }) {
  const ref = useDialogFocus<HTMLDivElement>(true, onClose);
  const s = useGameStore();
  const avgMs = computeAvgReactionMs(s.reactionTimesMs);
  const stats = [
    ['Accuracy', `${computeAccuracy(s.correctAttempts, s.totalAttempts)}%`],
    ['Average reaction', avgMs ? `${avgMs} ms` : 'No data yet'],
    ['Best combo', `${s.maxCombo}x`],
    ['Total XP', s.xp.toLocaleString('en-US')],
  ];
  return (
    <>
      <div className="fixed inset-0 h-dvh bg-black/60" aria-hidden="true" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Today in the studio"
        tabIndex={-1}
        className="ui-floating absolute right-3 top-16 max-h-[calc(100dvh-5rem)] w-[min(360px,calc(100vw-24px))] space-y-5 overflow-y-auto bg-surface-3 p-5"
      >
        <IconButton label="Close" side="left" onClick={onClose} className="absolute right-3 top-3">
          <X />
        </IconButton>
        <DailyQuests />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-ink-2">{label}</dt>
              <dd className="font-bold tabular-nums text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}
