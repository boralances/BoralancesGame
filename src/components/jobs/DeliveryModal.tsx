'use client';

import { ArrowRight, Star, X } from 'lucide-react';
import { CountUp, RewardBurst } from '@/components/common/RewardBurst';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { IconButton } from '@/components/ui/IconButton';
import { Meter } from '@/components/ui/Progress';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { career, careerProgress, type board } from '@/data/jobs';
import { clientReview } from '@/data/clientReviews';

export interface Delivery {
  job: (typeof board)[number];
  xp: number;
  gems: number;
  /** Extra XP already included in `xp`. Zero when a hint was opened. */
  bonus: number;
  /** Contracts delivered in total, this one included. */
  count: number;
}

interface DeliveryModalProps {
  delivery: Delivery;
  onNext: (() => void) | null;
  onClose: () => void;
}

export function DeliveryModal({ delivery, onNext, onClose }: DeliveryModalProps) {
  const ref = useDialogFocus<HTMLDivElement>(true, onClose);
  const { job, xp, gems, bonus, count } = delivery;
  const rank = careerProgress(count);
  const promoted = career(count - 1) !== rank.title;

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-black/70 p-4">
      <RewardBurst />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="delivery-title" className="ui-floating ui-modal w-full max-w-lg p-6 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="delivery-title" className="ui-display">{promoted ? `Promoted to ${rank.title}` : 'Contract signed off'}</h2>
            <p className="ui-body mt-1">{job.title}</p>
          </div>
          <IconButton label="Close" side="end" onClick={onClose}><X /></IconButton>
        </div>

        <figure className="ui-well p-4">
          <div className="flex gap-1 text-warn" role="img" aria-label="5 out of 5 stars">
            {[1, 2, 3, 4, 5].map((i) => <Star key={i} className="size-4 fill-current" />)}
          </div>
          <blockquote className="mt-2 text-[15px] leading-6 text-ink">{clientReview(job.id, job.track)}</blockquote>
          <figcaption className="mt-2 text-[13px] text-ink-3">{job.client}, simulated client</figcaption>
        </figure>

        <dl className="divide-y divide-line-subtle text-sm">
          <div className="flex justify-between gap-4 pb-2.5">
            <dt className="text-ink-2">Contract fee</dt>
            <dd className="ui-num font-semibold text-ink"><CountUp to={xp - bonus} /> XP, <CountUp to={gems} /> gems</dd>
          </div>
          <div className="flex justify-between gap-4 pt-2.5">
            <dt className="text-ink-2">Clean delivery, no hint opened</dt>
            <dd className={bonus ? 'ui-num font-semibold text-ok' : 'text-ink-3'}>{bonus ? `+${bonus} XP` : 'Not this time'}</dd>
          </div>
        </dl>

        <div>
          <Meter label="Progress to next promotion" value={Math.round(rank.fraction * 100)} />
          <p className="mt-2 text-sm text-ink-2">
            {rank.next
              ? `${rank.remaining} ${rank.remaining === 1 ? 'contract' : 'contracts'} until ${rank.next}.`
              : 'You hold the top studio title.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 max-sm:flex-col">
          {onNext && <Button variant="primary" size="lg" data-autofocus onClick={onNext}>Next contract <ArrowRight /></Button>}
          <ButtonLink href="/portfolio" variant={onNext ? 'secondary' : 'primary'} size="lg">View in portfolio</ButtonLink>
        </div>
      </div>
    </div>
  );
}
