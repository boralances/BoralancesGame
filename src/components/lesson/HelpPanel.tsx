'use client';

import React, { useState } from 'react';
import { ChevronDown, Crosshair, ListTree, RotateCcw, Undo2, WandSparkles, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { useLabels } from '@/lib/i18n';
import { lessonCues } from '@/data/lessons/coachSteps';
import type { LessonChallenge } from '@/data/lessons/types';
import { useReportReader } from './liveFeed';
import { KeyCombo } from './KeyCombo';
import { SpecView } from './SpecView';
import { Spotlight } from './Spotlight';

interface HelpPanelProps {
  challenge: LessonChallenge;
  keys: string[];
  /** Control to point at when the live coach has no opinion, as in single-shortcut drills. */
  fallbackTarget: string;
  /** What "Do the next step" did on this step, newest last. */
  log: string[];
  busy: boolean;
  /** True once help has changed this step's work. */
  helped: boolean;
  bonusAtStake: boolean;
  timed: boolean;
  onNextStep: () => void;
  onUndo?: () => void;
  onRestart?: () => void;
  onClose: () => void;
}

export function HelpPanel({
  challenge, keys, fallbackTarget, log, busy, helped, bonusAtStake, timed, onNextStep, onUndo, onRestart, onClose,
}: HelpPanelProps) {
  const { t } = useLabels();
  const [open, setOpen] = useState<'where' | 'spec' | null>('where');
  const cues = lessonCues(challenge);
  const advice = useReportReader(challenge.track)?.(challenge, cues);
  const target = advice?.target || fallbackTarget;
  const toggle = (tier: 'where' | 'spec') => setOpen(open === tier ? null : tier);
  return (
    <aside className="help-panel" aria-label={t('Help')}>
      <div className="help-head">
        <h3 className="ui-title">{t('Help')}</h3>
        {timed && <Badge tone="warn">{t('Timer paused')}</Badge>}
        <IconButton label={t('Close help')} side="left" onClick={onClose}><X aria-hidden /></IconButton>
      </div>

      <section>
        <button type="button" className="help-tier" aria-expanded={open === 'where'} onClick={() => toggle('where')}>
          <Crosshair aria-hidden /> 1. {t('Show me where')} <ChevronDown aria-hidden />
        </button>
        {open === 'where' && (
          <div className="help-body">
            <p>{advice?.note ?? challenge.hint}</p>
            {advice && advice.note !== challenge.hint && <p>{t('Hint')}: {challenge.hint}</p>}
            {keys.length > 0 && <p>{t('Keys')}: <KeyCombo keys={keys} /></p>}
            {target && <Spotlight target={target} />}
          </div>
        )}
      </section>

      <section>
        <button type="button" className="help-tier" aria-expanded={open === 'spec'} onClick={() => toggle('spec')}>
          <ListTree aria-hidden /> 2. {t('Show me the plan')} <ChevronDown aria-hidden />
        </button>
        {open === 'spec' && <div className="help-body"><SpecView challenge={challenge} /></div>}
      </section>

      <section>
        <Button size="lg" className="mt-3 w-full px-3 text-sm" icon={<WandSparkles aria-hidden />} disabled={busy} onClick={onNextStep}>
          3. {t('Do the next step for me')}
        </Button>
        <div className="help-body pt-2">
          <p className="text-[13px]">
            {helped ? 'This step now earns half XP.' : 'Free to use. The step it changes earns half XP.'}
            {bonusAtStake && (helped ? ' This run no longer earns the studio bonus. You can earn it on a later run.' : ' It also gives up the studio bonus for this run.')}
          </p>
          <ol className="help-log" aria-live="polite">{log.map((line, i) => <li key={i}>{line}</li>)}</ol>
          <div className="flex flex-wrap gap-2">
            {onUndo && <Button size="sm" icon={<Undo2 aria-hidden />} onClick={onUndo}>{t('Undo that step')}</Button>}
            {onRestart && <Button size="sm" icon={<RotateCcw aria-hidden />} onClick={onRestart}>{t('Restart this step')}</Button>}
          </div>
        </div>
      </section>
    </aside>
  );
}
