'use client';

import { useMemo } from 'react';
import { Check, Gem } from 'lucide-react';
import { DAILY_QUESTS, questStatus } from '@/data/dailyQuests';
import { getDailySnapshot, useGameStore, useHydrated } from '@/store/useGameStore';
import { playLessonComplete } from '@/lib/audio';

export function DailyQuests() {
  const hydrated = useHydrated();
  const state = useGameStore();
  const day = useMemo(() => getDailySnapshot(hydrated ? state : useGameStore.getInitialState()), [hydrated, state]);

  return (
    <section aria-label="Daily quests" className="space-y-4">
      <h2 className="text-sm font-bold text-white">Daily quests</h2>
      {DAILY_QUESTS.map((quest) => {
        const { target, progress, claimed, ready } = questStatus(quest, day);
        const reward = `+${quest.gems} gems${quest.xp ? ` and ${quest.xp} XP` : ''}`;
        return (
          <div key={quest.id} className="space-y-1.5">
            <div className="flex justify-between gap-2 text-xs font-bold">
              <span className="text-slate-100">{quest.title}</span>
              <span className="font-mono text-slate-300">{progress}/{target}</span>
            </div>
            <div
              className="duo-progress-bar"
              style={{ height: 10 }}
              role="progressbar"
              aria-label={quest.title}
              aria-valuemin={0}
              aria-valuemax={target}
              aria-valuenow={progress}
            >
              <div className="duo-progress-fill" style={{ width: `${(100 * progress) / target}%` }} />
            </div>
            {ready ? (
              <button
                type="button"
                className="kc-claim duo-btn duo-btn-gold w-full py-2 text-xs"
                onClick={() => {
                  if (state.claimDailyQuest(quest.id)) playLessonComplete(state.soundEnabled);
                }}
              >
                <Gem className="w-4 h-4" /> Claim {reward}
              </button>
            ) : claimed ? (
              <p className="flex items-center gap-1 text-xs font-semibold text-emerald-300">
                <Check className="w-3.5 h-3.5" /> Claimed {reward}
              </p>
            ) : (
              <p className="text-xs text-slate-400">{quest.detail}. {reward}.</p>
            )}
          </div>
        );
      })}
    </section>
  );
}
