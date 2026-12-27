'use client';

import React from 'react';
import { useLabels } from '@/lib/i18n';

export type LessonMode = 'guided' | 'studio';

const MODES: { id: LessonMode; label: string; note: string }[] = [
  { id: 'guided', label: 'Guided steps', note: 'Short steps with a prepared workspace. Start here.' },
  { id: 'studio', label: 'Studio build (+50% XP)', note: 'Three builds from an empty workspace. The bonus is paid once.' },
];

export function ModeSwitch({ mode, onChange, detailed, className = '' }: {
  mode: LessonMode;
  onChange: (mode: LessonMode) => void;
  detailed?: boolean;
  className?: string;
}) {
  const { t } = useLabels();
  return (
    <div role="group" aria-label="Lesson mode" className={`${detailed ? 'mode-cards' : 'ui-tabs'} ${className}`}>
      {MODES.map(({ id, label, note }) => (
        <button key={id} type="button" className={detailed ? undefined : 'ui-tab'} aria-pressed={mode === id} onClick={() => mode !== id && onChange(id)}>
          {detailed ? <><strong>{t(label)}</strong><span>{t(note)}</span></> : t(label)}
        </button>
      ))}
    </div>
  );
}
