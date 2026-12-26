'use client';

import Link from 'next/link';
import { ArrowRight, Star, X } from 'lucide-react';
import { CountUp, RewardBurst } from '@/components/common/RewardBurst';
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
    <div className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-black/75 p-4">
      <RewardBurst />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delivery-title"
        className="w-full max-w-lg rounded-2xl border border-teal-300/40 bg-[#101a2c] p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="delivery-title" className="text-2xl font-extrabold text-white">
              {promoted ? `Promoted to ${rank.title}` : 'Contract signed off'}
            </h2>
            <p className="mt-1 text-sm text-slate-300">{job.title}</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="studio-tool size-9 flex items-center justify-center shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <figure className="rounded-xl bg-slate-800/70 p-4">
          <div className="flex gap-1 text-amber-300" role="img" aria-label="5 out of 5 stars">
            {[1, 2, 3, 4, 5].map((i) => <Star key={i} className="w-5 h-5 fill-current" />)}
          </div>
          <blockquote className="mt-2 text-slate-100">{clientReview(job.id, job.track)}</blockquote>
          <figcaption className="mt-2 text-sm text-slate-400">{job.client}, simulated client</figcaption>
        </figure>

        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-300">Contract fee</dt>
            <dd className="font-bold text-white"><CountUp to={xp - bonus} /> XP and <CountUp to={gems} /> gems</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-300">Clean delivery, no hint opened</dt>
            <dd className={bonus ? 'font-bold text-emerald-300' : 'text-slate-400'}>{bonus ? `+${bonus} XP` : 'Not this time'}</dd>
          </div>
        </dl>

        <div>
          <div className="duo-progress-bar" style={{ height: 10 }} role="progressbar" aria-label="Progress to next promotion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(rank.fraction * 100)}>
            <div className="duo-progress-fill" style={{ width: `${rank.fraction * 100}%` }} />
          </div>
          <p className="mt-2 text-sm text-slate-300">
            {rank.next
              ? `${rank.remaining} ${rank.remaining === 1 ? 'contract' : 'contracts'} until ${rank.next}.`
              : 'You hold the top studio title.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {onNext && (
            <button type="button" data-autofocus onClick={onNext} className="duo-btn duo-btn-cyan px-5 py-2.5 text-sm">
              Next contract <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <Link href="/portfolio" className="duo-btn duo-btn-slate px-5 py-2.5 text-sm">View in portfolio</Link>
        </div>
      </div>
    </div>
  );
}
