import { Gem, Star } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Meter } from '@/components/ui/Progress';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { EXERCISES } from './exerciseInfo';
import { starsFor } from './heroCode';

interface MissionCardProps {
  title: string;
  exercise: number;
  onExercise: (index: number) => void;
  disabled: boolean;
  /** Fewest actions per exercise, where it has been finished. */
  records: number[];
  actions: number;
  par: number;
  broken: boolean;
  gems: number;
  totalGems: number;
}

export function MissionCard({ title, exercise, onExercise, disabled, records, actions, par, broken, gems, totalGems }: MissionCardProps) {
  const best = records[exercise];
  const stars = broken || !actions ? 0 : starsFor(actions, par);
  return (
    <section aria-label="Mission" className="ui-card shrink-0 space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="ui-title min-w-0">{title}</h2>
        <Badge tone={gems === totalGems && totalGems > 0 ? 'ok' : 'neutral'} icon={<Gem aria-hidden="true" />} aria-label={`${gems} of ${totalGems} gems collected`}>
          <span className="ui-num">{gems}/{totalGems}</span>
        </Badge>
      </div>
      <SegmentedTabs
        label="Exercise"
        kind="filter"
        className="quest-exercises"
        stretch
        value={String(exercise)}
        onChange={(id) => onExercise(Number(id))}
        items={EXERCISES.map((e, i) => ({
          id: String(i),
          label: `${i + 1}. ${e.title}${records[i] ? ' ✓' : ''}`,
          disabled,
          title: records[i] ? `Best run: ${records[i]} actions` : 'No completed run yet',
        }))}
      />
      <p className="ui-body">{EXERCISES[exercise].goal(par)}</p>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="ui-micro text-ink-2">{broken ? 'Check the code' : `Actions: ${actions} / Par ${par}`}</span>
          {!!best && <span className="ui-micro">Best {best}</span>}
          <span role="img" aria-label={stars ? `On track for ${stars} of 3 stars` : 'No stars yet'} title="3 stars up to one action over par, 2 stars up to four over" className="ml-auto flex gap-0.5">
            {[1, 2, 3].map((s) => <Star key={s} aria-hidden="true" className={`size-4 ${s <= stars ? 'fill-current text-warn' : 'text-ink-3 opacity-45'}`} />)}
          </span>
        </div>
        <Meter label="Actions used of par" value={broken ? 0 : Math.min(actions, par)} max={par} tone={!actions ? 'accent' : stars === 3 ? 'ok' : 'warn'} />
      </div>
    </section>
  );
}
