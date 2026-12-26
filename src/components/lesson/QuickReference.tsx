'use client';

import React from 'react';
import { X } from 'lucide-react';
import { getLessonBriefing } from '@/data/lessons/briefingHelper';
import type { Lesson, LessonChallenge } from '@/data/lessons/types';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { formatShortcutTokens, type OsMode } from '@/lib/keymap';
import { ModeSwitch, type LessonMode } from './ModeSwitch';

interface QuickReferenceProps {
  lesson: Lesson;
  challenge: LessonChallenge;
  osMode: OsMode;
  mode?: LessonMode;
  onMode: (mode: LessonMode) => void;
  onClose: () => void;
}

/** The briefing beside the workspace. The sandbox stays mounted behind it, so nothing is lost. */
export function QuickReference({ lesson, challenge, osMode, mode, onMode, onClose }: QuickReferenceProps) {
  const ref = useDialogFocus<HTMLDivElement>(true, onClose);
  const { concepts, proTip } = getLessonBriefing(lesson);
  return (
    <div className="quick-ref-veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="quick-ref-title" className="quick-ref">
        <div className="help-head">
          <h2 id="quick-ref-title">Quick reference</h2>
          {lesson.isBoss && <span>Timer paused</span>}
          <button type="button" data-autofocus onClick={onClose} aria-label="Close quick reference"><X size={18} aria-hidden /></button>
        </div>
        <section>
          <h3>This step: {challenge.title}</h3>
          <p className="whitespace-pre-line">{challenge.instruction}</p>
        </section>
        <section>
          <h3>Techniques</h3>
          <dl>
            {concepts.map((c) => (
              <div key={c.label}>
                <dt>
                  {c.label}
                  {c.shortcutTokens && formatShortcutTokens(c.shortcutTokens, osMode).map((k, i) => <kbd key={i}>{k}</kbd>)}
                </dt>
                <dd>{c.explanation}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section><h3>Tip</h3><p>{proTip}</p></section>
        {mode && (
          <section>
            <h3>Lesson mode</h3>
            <p>Your place in each mode is kept while this lesson is open.</p>
            <ModeSwitch mode={mode} onChange={onMode} detailed />
          </section>
        )}
        <button type="button" className="duo-btn duo-btn-emerald mt-2 w-full py-3 text-sm" onClick={onClose}>Back to practice</button>
      </div>
    </div>
  );
}
