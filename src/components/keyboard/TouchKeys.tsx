'use client';

import React from 'react';
import { formatShortcutTokens, type OsMode } from '@/lib/keymap';

/** Browsers still read keyCode in some editors, and a synthetic event leaves it at 0. */
const KEY_CODES: Record<string, number> = {
  Tab: 9, Enter: 13, Escape: 27, Space: 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46, Slash: 191,
};

function keyFor(code: string, shift: boolean): { key: string; keyCode: number } {
  if (code.startsWith('Key')) {
    const letter = code.slice(3);
    return { key: shift ? letter : letter.toLowerCase(), keyCode: letter.charCodeAt(0) };
  }
  if (code.startsWith('Digit')) return { key: code.slice(5), keyCode: code.charCodeAt(5) };
  if (/^F\d+$/.test(code)) return { key: code, keyCode: 111 + Number(code.slice(1)) };
  return { key: code === 'Space' ? ' ' : code === 'Slash' ? '/' : code, keyCode: KEY_CODES[code] ?? 0 };
}

/** Sends the same shortcut a physical keyboard would, to whatever has focus. */
export function pressShortcut(code: string, modifiers: string[]): void {
  const shiftKey = modifiers.includes('ShiftLeft');
  const { key, keyCode } = keyFor(code, shiftKey);
  const target = document.activeElement ?? document.body;
  for (const type of ['keydown', 'keyup'] as const) {
    const event = new KeyboardEvent(type, {
      code,
      key,
      shiftKey,
      ctrlKey: modifiers.includes('ControlLeft'),
      metaKey: modifiers.includes('MetaLeft'),
      altKey: modifiers.includes('AltLeft'),
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, 'keyCode', { value: keyCode });
    Object.defineProperty(event, 'which', { value: keyCode });
    target.dispatchEvent(event);
  }
}

const TOKENS: Record<string, string> = {
  ControlLeft: 'Mod', MetaLeft: 'Mod', AltLeft: 'Alt', ShiftLeft: 'Shift', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', Slash: '/',
};
const tokenFor = (code: string) => TOKENS[code] ?? code.replace(/^(Key|Digit)/, '');

interface TouchKeysProps {
  targetCodes: string[];
  modifierCodes: string[];
  osMode: OsMode;
}

/** The phone version of the keyboard: only the keys this step needs, large enough to tap. */
export function TouchKeys({ targetCodes, modifierCodes, osMode }: TouchKeysProps) {
  if (!targetCodes.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 py-1">
      <span className="text-xs text-slate-300">Tap to press</span>
      {targetCodes.map((code) => {
        const label = formatShortcutTokens([...modifierCodes.map(tokenFor), tokenFor(code)], osMode).join(' + ');
        return (
          <button
            key={code}
            type="button"
            // Keeps focus in the editor, which is where the shortcut has to arrive.
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              if (document.activeElement === e.currentTarget) e.currentTarget.blur();
              pressShortcut(code, modifierCodes);
            }}
            className="min-h-11 min-w-14 rounded-xl border border-b-4 border-cyan-900 bg-cyan-300 px-4 font-mono text-sm font-bold text-slate-950 active:translate-y-0.5 active:border-b-2"
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
