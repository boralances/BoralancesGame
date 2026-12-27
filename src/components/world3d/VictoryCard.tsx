'use client';

import type { ReactNode } from 'react';
import { ArrowRight, Gem, History, Star, Zap } from 'lucide-react';
import { CountUp, RewardBurst } from '@/components/common/RewardBurst';
import Sprout from '@/components/icons/Sprout';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { WORLD3D_TOTAL_LEVELS } from '@/data/world3dLevels';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { EXERCISES } from './exerciseInfo';
import type { Victory } from './useQuestRun';

interface VictoryCardProps {
  victory: Victory;
  levelNumber: number;
  boss: boolean;
  exercise: number;
  onClose: () => void;
  onReplay: () => void;
  onExercise: (index: number) => void;
}

export function VictoryCard({ victory, levelNumber, boss, exercise, onClose, onReplay, onExercise }: VictoryCardProps) {
  const dialog = useDialogFocus<HTMLDivElement>(true, onClose);
  const more = levelNumber < WORLD3D_TOTAL_LEVELS;
  const next = EXERCISES[exercise + 1];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Level cleared" tabIndex={-1} className="ui-floating ui-modal relative m-auto w-full max-w-md space-y-5 p-6 text-center sm:p-7">
        <div className="relative flex justify-center">
          <Sprout size={64} happy />
          <RewardBurst />
        </div>
        <div className="space-y-2">
          <h2 className="ui-display">{boss ? 'Boss defeated' : `Level ${levelNumber} cleared`}</h2>
          <p role="img" aria-label={`${victory.stars} of 3 stars`} className="flex justify-center gap-1.5">
            {[1, 2, 3].map((s) => <Star key={s} aria-hidden="true" className={`size-7 ${s <= victory.stars ? 'fill-current text-warn' : 'text-ink-3 opacity-45'}`} />)}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-3">
          <Reward name="XP earned" icon={<Zap className="size-4 text-warn" aria-hidden="true" />} amount={victory.earnedXp} />
          <Reward name="Gems earned" icon={<Gem className="size-4 text-info" aria-hidden="true" />} amount={victory.earnedGems} />
        </dl>
        <div className="grid gap-2">
          {more && (
            <ButtonLink variant="primary" size="lg" href={`/world3d/${levelNumber + 1}`}>
              Next level <ArrowRight aria-hidden="true" />
            </ButtonLink>
          )}
          {next && <Button size="lg" onClick={() => onExercise(exercise + 1)}>Try {next.title} on this map</Button>}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" size="lg" className="px-3" icon={<History aria-hidden="true" />} onClick={onReplay}>Replay this run</Button>
            <ButtonLink variant={more ? 'ghost' : 'primary'} size="lg" className="px-3" href="/world3d">All worlds</ButtonLink>
          </div>
        </div>
      </div>
    </div>
  );
}

function Reward({ name, icon, amount }: { name: string; icon: ReactNode; amount: number }) {
  return (
    <div className="ui-inset p-3">
      <dt className="ui-micro">{name}</dt>
      <dd className="ui-num mt-1 flex items-center justify-center gap-1.5 text-xl font-bold text-ink">{icon} +<CountUp to={amount} /></dd>
    </div>
  );
}
