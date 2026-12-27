'use client';

import React, { useState } from 'react';
import { Crosshair, ListTree, RotateCcw, Undo2, WandSparkles, X } from 'lucide-react';
import { useLabels } from '@/lib/i18n';
import { lessonCues } from '@/data/lessons/coachSteps';
import type { LessonChallenge } from '@/data/lessons/types';
import { useReportReader } from './liveFeed';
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
        <h3>{t('Help')}</h3>
        {timed && <span>{t('Timer paused')}</span>}
        <button type="button" onClick={onClose} aria-label={t('Close help')}><X size={16} aria-hidden /></button>
      </div>

      <section>
        <button type="button" className="help-tier" aria-expanded={open === 'where'} onClick={() => toggle('where')}>
          <Crosshair size={16} aria-hidden /> 1. {t('Show me where')}
        </button>
        {open === 'where' && (
          <div className="help-body">
            <p>{advice?.note ?? challenge.hint}</p>
            {advice && advice.note !== challenge.hint && <p className="help-hint">{t('Hint')}: {challenge.hint}</p>}
            {keys.length > 0 && <p>{t('Keys')}: {keys.map((k, i) => <React.Fragment key={i}>{i > 0 && ' + '}<kbd>{k}</kbd></React.Fragment>)}</p>}
            {target && <Spotlight target={target} />}
          </div>
        )}
      </section>

      <section>
        <button type="button" className="help-tier" aria-expanded={open === 'spec'} onClick={() => toggle('spec')}>
          <ListTree size={16} aria-hidden /> 2. {t('Show me the plan')}
        </button>
        {open === 'spec' && <div className="help-body"><SpecView challenge={challenge} /></div>}
      </section>

      <section>
        <button type="button" className="help-tier help-do" disabled={busy} onClick={onNextStep}>
          <WandSparkles size={16} aria-hidden /> 3. {t('Do the next step for me')}
        </button>
        <div className="help-body">
          <p className="help-cost">
            {helped ? 'This step now earns half XP.' : 'Free to use. The step it changes earns half XP.'}
            {bonusAtStake && (helped ? ' This run no longer earns the studio bonus. You can earn it on a later run.' : ' It also gives up the studio bonus for this run.')}
          </p>
          <ol className="help-log" aria-live="polite">{log.map((line, i) => <li key={i}>{line}</li>)}</ol>
          <div className="flex flex-wrap gap-2">
            {onUndo && <button type="button" className="studio-tool inline-flex items-center gap-1.5" onClick={onUndo}><Undo2 size={14} aria-hidden /> {t('Undo that step')}</button>}
            {onRestart && <button type="button" className="studio-tool inline-flex items-center gap-1.5" onClick={onRestart}><RotateCcw size={14} aria-hidden /> {t('Restart this step')}</button>}
          </div>
        </div>
      </section>
    </aside>
  );
}
