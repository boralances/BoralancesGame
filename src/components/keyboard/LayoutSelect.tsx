'use client';

import React from 'react';
import { Select } from '@/components/ui/Field';
import { useLabels } from '@/lib/i18n';
import { KEYBOARD_LAYOUT_IDS, KEYBOARD_LAYOUTS, type KeyboardLayoutId } from '@/lib/keyboardLayouts';
import { useGameStore, useHydrated } from '@/store/useGameStore';

/** The keyboard layout picker shown beside on-screen keyboards. */
export function LayoutSelect({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const { t } = useLabels();
  const saved = useGameStore((s) => s.keyboardLayout);
  const setLayout = useGameStore((s) => s.setKeyboardLayout);
  const layout = useHydrated() ? saved : 'ansi';
  return (
    <Select
      label={t('Keyboard layout')}
      size={size}
      value={layout}
      onChange={(e) => {
        setLayout(e.target.value as KeyboardLayoutId);
        // Keys typed next belong to the exercise, not to this list.
        e.target.blur();
      }}
    >
      {KEYBOARD_LAYOUT_IDS.map((id) => <option key={id} value={id}>{KEYBOARD_LAYOUTS[id].name}</option>)}
    </Select>
  );
}
