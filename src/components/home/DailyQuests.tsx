'use client';

import { useMemo, useState } from 'react';
import { Check, Gem } from 'lucide-react';
import { RewardBurst } from '@/components/common/RewardBurst';
import { Button } from '@/components/ui/Button';
import { Meter } from '@/components/ui/Progress';
import { DAILY_QUESTS, questStatus } from '@/data/dailyQuests';
import { playChestClaim } from '@/lib/audio';
import { getDailySnapshot, useGameStore, useHydrated } from '@/store/useGameStore';

export function DailyQuests() {
  const hydrated = useHydrated();
  const state = useGameStore();
  const [justClaimed, setJustClaimed] = useState('');
  const day = useMemo(() => getDailySnapshot(hydrated ? state : useGameStore.getInitialState()), [hydrated, state]);

  return (
    <section aria-label="Daily quests" className="space-y-5">
      <h2 className="text-base font-bold text-ink">Daily quests</h2>
      {DAILY_QUESTS.map((quest) => {
        const { target, progress, claimed, ready } = questStatus(quest, day);
        const reward = `+${quest.gems} gems${quest.xp ? ` and ${quest.xp} XP` : ''}`;
        return (
          <div key={quest.id} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2 text-sm font-semibold text-ink">
              {quest.title}
              <span className="ui-micro text-ink-2">{progress}/{target}</span>
            </div>
            <Meter label={quest.title} value={progress} max={target} tone={ready || claimed ? 'ok' : 'accent'} />
            {ready ? (
              <Button
                className="mt-1 w-full"
                icon={<Gem className="text-info" />}
                onClick={() => {
                  if (!state.claimDailyQuest(quest.id)) return;
                  playChestClaim(state.soundEnabled);
                  setJustClaimed(quest.id);
                }}
              >
                Claim chest {reward}
              </Button>
            ) : claimed ? (
              <p className="relative flex items-center gap-1.5 text-[13px] font-semibold text-ok">
                {justClaimed === quest.id && <RewardBurst />}
                <Check className="size-4" aria-hidden /> Claimed {reward}
              </p>
            ) : (
              <p className="text-[13px] leading-snug text-ink-2">{quest.detail}. {reward}.</p>
            )}
          </div>
        );
      })}
    </section>
  );
}
