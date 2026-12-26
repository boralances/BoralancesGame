'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Flame, Gem, ListChecks } from 'lucide-react';
import { computeAccuracy, computeAvgReactionMs, useGameStore, useHydrated } from '@/store/useGameStore';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { KeyCraftEmblem } from '@/components/brand/KeyCraftEmblem';
import { MobileNavTrigger } from '@/components/layout/MobileNavDrawer';
import { DailyQuests } from '@/components/home/DailyQuests';
import { useDialogFocus } from '@/hooks/useDialogFocus';

/** Phone and tablet top bar. Courses, destinations and preferences live in the navigation drawer. */
export function TopHud() {
  const hydrated = useHydrated();
  const streak = useGameStore((s) => s.streak);
  const gems = useGameStore((s) => s.gems);
  const detectOsOnce = useGameStore((s) => s.detectOsOnce);
  const [open, setOpen] = useState(false);

  useEffect(() => detectOsOnce(), [detectOsOnce]);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b111f]">
      <div className="h-14 px-4 flex items-center gap-3">
        <MobileNavTrigger />
        <Link href="/" className="flex items-center gap-2 text-sm font-extrabold text-white">
          <KeyCraftEmblem size={30} />
          <span className="hidden sm:inline">KeyCraft Studio</span>
        </Link>
        <div className="ml-auto flex items-center gap-3 text-sm font-bold">
          <span className="flex items-center gap-1 text-orange-300" title="Day streak">
            <Flame className="w-4 h-4" /> {hydrated ? streak : 1}
          </span>
          <Link href="/shop" className="flex items-center gap-1 text-cyan-300" title="Gems">
            <Gem className="w-4 h-4" /> {hydrated ? gems : 150}
          </Link>
          <HeartsPill compact />
          <button
            type="button"
            aria-label="Daily quests and practice stats"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className="size-10 rounded-xl border border-white/15 flex items-center justify-center text-slate-200"
          >
            <ListChecks className="w-5 h-5" />
          </button>
        </div>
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
        className="absolute right-3 top-16 w-[min(340px,calc(100vw-24px))] max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-2xl border border-white/15 bg-[#121b2c] p-4 space-y-5 shadow-2xl"
      >
        <DailyQuests />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 pt-4 border-t border-white/10">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-slate-400">{label}</dt>
              <dd className="font-bold text-white">{value}</dd>
            </div>
          ))}
        </dl>
        <button type="button" onClick={onClose} className="studio-tool w-full min-h-10">Close</button>
      </div>
    </>
  );
}
