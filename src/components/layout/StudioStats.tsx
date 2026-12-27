'use client';

import Link from 'next/link';
import { Flame, Gem, Snowflake, Volume2, VolumeX, Zap } from 'lucide-react';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { IconButton } from '@/components/ui/IconButton';
import { useGameStore, useHydrated } from '@/store/useGameStore';

const CHIP = 'inline-flex items-center gap-1.5 text-sm font-bold tabular-nums text-ink';

/** Streak, gems and hearts, the same in every bar. */
export function StudioStats({ showFreezes, showXp, className = '' }: { showFreezes?: boolean; showXp?: boolean; className?: string }) {
  const hydrated = useHydrated();
  const streak = useGameStore((s) => s.streak);
  const freezes = useGameStore((s) => s.streakFreezes);
  const xp = useGameStore((s) => s.xp);
  const gems = useGameStore((s) => s.gems);
  const armed = hydrated ? freezes ?? 1 : 1;
  return (
    <div className={`flex items-center ${className}`}>
      <span className={CHIP} title="Day streak">
        <Flame className="size-4 text-warn" aria-hidden /> {hydrated ? streak : 1}
        {showFreezes && armed > 0 && (
          <span className="inline-flex items-center gap-0.5 text-xs text-ink-2" title={`${armed} streak ${armed === 1 ? 'freeze' : 'freezes'} ready`}>
            <Snowflake className="size-3.5 text-info" aria-hidden /> {armed}
          </span>
        )}
      </span>
      {showXp && (
        <span className={CHIP} title="Total XP">
          <Zap className="size-4 text-accent" aria-hidden /> {(hydrated ? xp : 0).toLocaleString('en-US')}
        </span>
      )}
      <Link href="/shop" className={`${CHIP} min-h-10 hover:underline`} title="Gems">
        <Gem className="size-4 text-info" aria-hidden /> {hydrated ? gems ?? 150 : 150}
      </Link>
      <HeartsPill compact />
    </div>
  );
}

export function SoundToggle({ className = '' }: { className?: string }) {
  const hydrated = useHydrated();
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const on = hydrated ? soundEnabled : true;
  return (
    // Sound is on most of the time, so the pressed state stays quiet and the icon tells them apart.
    <IconButton label="Sound effects" side="end" aria-pressed={on} onClick={toggleSound} className={`border-transparent bg-transparent text-ink-2 hover:text-ink ${className}`}>
      {on ? <Volume2 /> : <VolumeX />}
    </IconButton>
  );
}
