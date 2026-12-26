'use client';

import { Check, Gem } from 'lucide-react';
import { TROPHY_GROUPS, trophyStatus, type Trophy } from '@/data/trophies';
import { useGameStore, useHydrated } from '@/store/useGameStore';

export function TrophyCabinet({ onClaim }: { onClaim: (trophy: Trophy) => void }) {
  const hydrated = useHydrated();
  const live = useGameStore();
  const state = hydrated ? live : useGameStore.getInitialState();
  const claimed = new Set(state.claimedAchievementIds);

  return (
    <div className="space-y-8">
      {TROPHY_GROUPS.map(({ name, trophies }) => (
        <section key={name} aria-label={name} className="space-y-3">
          <h2 className="flex items-baseline justify-between gap-3 text-lg font-bold text-white">
            {name}
            <span className="text-sm font-semibold text-slate-300">
              {trophies.filter((t) => claimed.has(t.id)).length} of {trophies.length} claimed
            </span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {trophies.map((trophy) => {
              const { progress, done } = trophyStatus(trophy, state);
              const isClaimed = claimed.has(trophy.id);
              return (
                <div
                  key={trophy.id}
                  className={`duo-card p-4 flex items-center justify-between gap-4 ${isClaimed ? 'border-emerald-500/40 bg-emerald-500/10' : ''}`}
                >
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <h3 className="text-sm font-extrabold text-white">{trophy.title}</h3>
                    <p className="text-xs text-slate-300">{trophy.detail}</p>
                    <div
                      className="duo-progress-bar"
                      style={{ height: 8 }}
                      role="progressbar"
                      aria-label={trophy.title}
                      aria-valuemin={0}
                      aria-valuemax={trophy.target}
                      aria-valuenow={progress}
                    >
                      <div className="duo-progress-fill" style={{ width: `${(100 * progress) / trophy.target}%` }} />
                    </div>
                    <p className="text-xs font-mono text-slate-400">{progress} / {trophy.target}</p>
                  </div>
                  {isClaimed ? (
                    <span className="shrink-0 flex items-center gap-1 text-xs font-bold text-emerald-300">
                      <Check className="w-3.5 h-3.5" /> Claimed
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!done}
                      aria-label={`Claim ${trophy.reward} gems for ${trophy.title}`}
                      onClick={() => onClaim(trophy)}
                      className={`shrink-0 px-3.5 py-2 text-xs font-extrabold flex items-center gap-1 ${
                        done ? 'duo-btn duo-btn-gold' : 'rounded-xl bg-white/5 text-slate-300 cursor-not-allowed'
                      }`}
                    >
                      <Gem className="w-3.5 h-3.5" /> {done ? `Claim ${trophy.reward}` : trophy.reward}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
