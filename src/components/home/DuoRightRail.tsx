'use client';

import React, { useEffect } from 'react';
import { Code2, Sliders } from 'lucide-react';
import { StylizedMascot, useMascotMood } from '@/components/brand/StylizedMascot';
import { StudioIcon } from '@/components/icons/StudioIcons';
import { SoundToggle, StudioStats } from '@/components/layout/StudioStats';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Meter } from '@/components/ui/Progress';
import { getStudioRank } from '@/data/ranks';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { getTodayIso, useGameStore, useHydrated } from '@/store/useGameStore';
import { DailyQuests } from './DailyQuests';

export function DuoRightRail() {
  const hydrated = useHydrated();
  const savedXp = useGameStore((s) => s.xp);
  const defeatedBossIds = useGameStore((s) => s.defeatedBossIds);
  const osMode = useGameStore((s) => s.osMode);
  const setOsMode = useGameStore((s) => s.setOsMode);
  const detectOsOnce = useGameStore((s) => s.detectOsOnce);
  const avatarIcon = useGameStore((s) => s.avatarIcon);
  const avatarName = useGameStore((s) => s.avatarName);
  const mascotSkin = useGameStore((s) => s.mascotSkin);
  const hearts = useGameStore((s) => s.hearts);
  const xpBoostUntil = useGameStore((s) => s.xpBoostUntil);
  const practicedOn = useGameStore((s) => s.dailyActivityDate);

  useEffect(() => {
    detectOsOnce();
  }, [detectOsOnce]);

  const xp = hydrated ? savedXp : 0;
  const boosted = hydrated && (xpBoostUntil ?? 0) > Date.now();
  const mac = hydrated && osMode === 'mac';
  const bosses = hydrated ? (defeatedBossIds ?? []).length : 0;
  const now = new Date();
  const practisedToday = hydrated && practicedOn === getTodayIso(now);
  const mood = !hydrated ? 'calm' : hearts <= 1 ? 'worried' : practisedToday ? 'happy' : now.getHours() < 6 ? 'sleepy' : 'calm';
  const liveMood = useMascotMood(mood);
  const rank = getStudioRank(xp);

  return (
    <aside aria-label="Your progress" className="sticky top-0 hidden h-dvh w-80 shrink-0 flex-col overflow-y-auto border-l border-line-subtle bg-surface-1 xl:flex">
      <div className="flex h-15 flex-none items-center border-b border-line-subtle px-5">
        <StudioStats showFreezes className="w-full justify-between" />
      </div>

      <section aria-label="Studio rank" className="space-y-4 border-b border-line-subtle p-5">
        <div className="flex items-center gap-3">
          <StylizedMascot skin={hydrated ? mascotSkin || '🦉' : '🦉'} size="md" floating mood={hydrated ? liveMood : 'calm'} />
          <div className="min-w-0">
            <h2 className="ui-title truncate">{rank.title}</h2>
            <p className="flex items-center gap-1.5 text-sm text-ink-2">
              <StudioIcon name={hydrated ? avatarIcon : 'bolt'} /> <span className="truncate">{hydrated ? avatarName : 'Creator'}</span>
            </p>
          </div>
        </div>
        <div className="space-y-2">
          <Meter label="XP to the next rank" value={Math.min(xp, rank.nextXp)} max={rank.nextXp} />
          <p className="ui-micro flex items-center justify-between gap-2">
            <span>Tier {rank.level}</span>
            {boosted && <Badge tone="warn" title="Double XP is running">2x XP</Badge>}
            <span>{xp.toLocaleString('en-US')} / {rank.nextXp.toLocaleString('en-US')} XP</span>
          </p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[13px] text-ink-2">
            <StudioIcon name="sword" /> <span className="tabular-nums">{bosses}</span> {bosses === 1 ? 'boss' : 'bosses'} beaten
          </p>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              title="Switch between Ctrl and ⌘ shortcuts"
              onClick={(e) => {
                blurOnClick(e);
                setOsMode(mac ? 'windows' : 'mac');
              }}
            >
              {mac ? '⌘ Mac' : 'Ctrl'}
            </Button>
            <SoundToggle />
          </div>
        </div>
      </section>

      <div className="border-b border-line-subtle p-5">
        <DailyQuests />
      </div>

      <div className="grid gap-2 p-5">
        <ButtonLink href="/ide" icon={<Code2 />}>Open KeyCraft IDE</ButtonLink>
        <ButtonLink href="/customize" variant="ghost" icon={<Sliders />}>Customize Studio</ButtonLink>
      </div>
    </aside>
  );
}
