'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, RotateCcw } from 'lucide-react';
import Sprout from '@/components/icons/Sprout';
import { Button } from '@/components/ui/Button';
import type { Cue } from '@/data/lessons/coachSteps';
import type { LessonChallenge } from '@/data/lessons/types';
import { useLabels } from '@/lib/i18n';
import { useGuide, useReportReader } from './liveFeed';

interface StepCoachProps {
  challenge?: LessonChallenge;
  steps: Cue[];
  track: string;
  brief?: string;
  compact?: boolean;
}

const LABELS: Record<string, string> = { coding: 'Code', blender: 'Modeling', blueprints: 'Blueprint', quest: 'Quest' };

export function StepCoach({ steps, track, brief, compact = false, challenge }: StepCoachProps) {
  const { t } = useLabels();
  const live = useReportReader(track)?.(challenge, steps);
  const [page, turn] = useState<number | null>(null);
  const [hidden, tuck] = useState(false);
  const [all, show] = useState(false);
  const auto = live?.index;
  useEffect(() => {
    turn(null);
    show(false);
  }, [auto]);
  const follow = page === null && !!live && !all;
  // In a quest the coach scrolls with the commands, so revealing a target would push the instruction off screen.
  useGuide(follow && !hidden ? live.target : '', !!live?.wrong, track !== 'quest');
  const i = Math.min(page ?? auto ?? 0, steps.length - 1);
  if (i < 0) return null;
  const final = i === steps.length - 1;
  const name = t((LABELS[track] ?? 'Studio') + ' coach');
  const go = (next: number | null) => {
    show(false);
    turn(next);
  };
  return (
    <section aria-label={name} className={'step-coach' + (compact ? ' coach-narrow' : '')} data-track={track} data-folded={hidden}>
      <div className="coach-bar">
        <button type="button" className="coach-face" aria-label={t(hidden ? 'Show coach' : 'Hide coach')} aria-expanded={!hidden} onClick={() => tuck(!hidden)}>
          <Sprout size={hidden ? 26 : 36} happy={final && !live?.wrong} mood={live?.wrong ? 'care' : final ? 'party' : 'idle'} />
          {hidden ? <ChevronDown size={14} aria-hidden /> : <ChevronUp size={14} aria-hidden />}
        </button>
        <div className="coach-copy" aria-live="polite">
          <span className="coach-label">{name} · {i + 1}/{steps.length}</span>
          <strong className="coach-title">{all ? t('Full task') : steps[i].title}</strong>
          {!hidden && <div className="coach-task" data-fix={follow && live.wrong} key={String(all) + i}>{all ? brief : follow ? live.note : steps[i].body}</div>}
          {!hidden && follow && live.observation && <div className="coach-seen">{live.observation}</div>}
        </div>
        {!hidden && (
          <div className="coach-paging">
            {live && <Button size="sm" variant="ghost" title="Follow my work" aria-pressed={follow} onClick={() => go(null)}>{t(follow ? 'Live' : 'Follow')}</Button>}
            {brief && <Button size="sm" variant="ghost" aria-pressed={all} onClick={() => show(!all)}>{t(all ? 'Steps' : 'Task')}</Button>}
            <Button size="sm" variant="ghost" className="px-2" aria-label={t('Previous coach step')} disabled={!i} onClick={() => go(i - 1)}><ChevronLeft aria-hidden /></Button>
            <Button size="sm" aria-label={t(final ? 'Review coach steps' : 'Next coach step')} onClick={() => go(final ? 0 : i + 1)}>
              {final ? <><RotateCcw aria-hidden /> {t('Review')}</> : <>{t('Next')} <ChevronRight aria-hidden /></>}
            </Button>
          </div>
        )}
      </div>
      {!hidden && <div className="coach-meter"><div style={{ width: `${(100 * (i + 1)) / steps.length}%` }} /></div>}
    </section>
  );
}
