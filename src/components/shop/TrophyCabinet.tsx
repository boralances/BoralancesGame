import { Check, Gem } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Meter } from '@/components/ui/Progress';
import { TROPHIES, TROPHY_GROUPS, trophyStatus, type Trophy } from '@/data/trophies';
import type { GameState } from '@/store/useGameStore';

interface TrophyCabinetProps {
  state: GameState;
  onClaim: (trophy: Trophy) => void;
}

export function TrophyCabinet({ state, onClaim }: TrophyCabinetProps) {
  const claimed = new Set(state.claimedAchievementIds);
  const nextClaim = TROPHIES.find((trophy) => !claimed.has(trophy.id) && trophyStatus(trophy, state).done);

  return (
    <div role="tabpanel" aria-label="Trophies" className="space-y-8">
      {TROPHY_GROUPS.map(({ name, trophies }) => (
        <section key={name} aria-label={name}>
          <h2 className="ui-title flex items-baseline justify-between gap-3">
            {name}
            <span className="ui-micro">{trophies.filter((t) => claimed.has(t.id)).length} of {trophies.length} claimed</span>
          </h2>
          <ul className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {trophies.map((trophy) => {
              const { progress, done } = trophyStatus(trophy, state);
              return (
                <li key={trophy.id} className="ui-card p-5 flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-bold text-ink">{trophy.title}</h3>
                      <p className="ui-body mt-0.5">{trophy.detail}</p>
                    </div>
                    {claimed.has(trophy.id) ? (
                      <Badge tone="ok" icon={<Check />}>Claimed</Badge>
                    ) : done ? (
                      <Button
                        variant={trophy === nextClaim ? 'primary' : 'secondary'}
                        className="max-sm:min-h-10"
                        icon={<Gem />}
                        aria-label={`Claim ${trophy.reward} gems for ${trophy.title}`}
                        onClick={() => onClaim(trophy)}
                      >
                        Claim {trophy.reward}
                      </Button>
                    ) : (
                      <Badge icon={<Gem />} title="Reward in gems">{trophy.reward}<span className="sr-only"> gems when finished</span></Badge>
                    )}
                  </div>
                  <div className="mt-auto flex items-center gap-3">
                    <Meter label={trophy.title} value={progress} max={trophy.target} tone={done ? 'ok' : 'accent'} />
                    <span className="ui-micro shrink-0">{progress} / {trophy.target}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
