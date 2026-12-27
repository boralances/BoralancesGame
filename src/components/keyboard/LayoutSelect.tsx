'use client';

import React from 'react';
import { useLabels } from '@/lib/i18n';
import { KEYBOARD_LAYOUT_IDS, KEYBOARD_LAYOUTS, type KeyboardLayoutId } from '@/lib/keyboardLayouts';
import { useGameStore, useHydrated } from '@/store/useGameStore';

/** The keyboard layout picker shown beside on-screen keyboards. */
export function LayoutSelect() {
  const { t } = useLabels();
  const saved = useGameStore((s) => s.keyboardLayout);
  const setLayout = useGameStore((s) => s.setKeyboardLayout);
  const layout = useHydrated() ? saved : 'ansi';
  return (
    <select
      aria-label={t('Keyboard layout')}
      value={layout}
      onChange={(e) => {
        setLayout(e.target.value as KeyboardLayoutId);
        // Keys typed next belong to the exercise, not to this list.
        e.target.blur();
      }}
      className="min-w-0 rounded-lg border border-white/20 bg-slate-900 px-2 py-1 text-xs text-slate-100"
    >
      {KEYBOARD_LAYOUT_IDS.map((id) => <option key={id} value={id}>{KEYBOARD_LAYOUTS[id].name}</option>)}
    </select>
  );
}
