'use client';

import React from 'react';
import { X } from 'lucide-react';
import { getLessonBriefing } from '@/data/lessons/briefingHelper';
import type { Lesson, LessonChallenge } from '@/data/lessons/types';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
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
    <div className="fixed inset-0 z-[60] bg-canvas/70" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="quick-ref-title" className="quick-ref">
        <div className="help-head">
          <h2 id="quick-ref-title" className="ui-title-lg">Quick reference</h2>
          {lesson.isBoss && <Badge tone="warn">Timer paused</Badge>}
          <IconButton label="Close quick reference" side="left" data-autofocus onClick={onClose}><X aria-hidden /></IconButton>
        </div>
        <section>
          <h3 className="ui-eyebrow">This step</h3>
          <p className="mb-1 font-semibold text-ink">{challenge.title}</p>
          <p className="whitespace-pre-line">{challenge.instruction}</p>
        </section>
        <section>
          <h3 className="ui-eyebrow">Techniques</h3>
          <dl>
            {concepts.map((c) => (
              <div key={c.label}>
                <dt>
                  {c.label}
                  {c.shortcutTokens && formatShortcutTokens(c.shortcutTokens, osMode).map((k, i) => <kbd key={i} className="ui-kbd">{k}</kbd>)}
                </dt>
                <dd>{c.explanation}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section><h3 className="ui-eyebrow">Tip</h3><p>{proTip}</p></section>
        {mode && (
          <section>
            <h3 className="ui-eyebrow">Lesson mode</h3>
            <p className="mb-3">Your place in each mode is kept while this lesson is open.</p>
            <ModeSwitch mode={mode} onChange={onMode} detailed />
          </section>
        )}
        <Button variant="primary" size="lg" className="w-full" onClick={onClose}>Back to practice</Button>
      </div>
    </div>
  );
}
