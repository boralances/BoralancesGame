import { KEYBOARD_LAYOUTS, keyLegend, type KeyboardLayoutId } from '@/lib/keyboardLayouts';

export interface KeyDef {
  code: string;
  winLabel: string;
  macLabel?: string;
  /** Second symbol, typed with Shift. Letters do not have one. */
  shiftLabel?: string;
  altGrLabel?: string;
  width?: number; // in u units (default 1)
  isModifier?: boolean;
}

const KEYBOARD_ROWS_75: KeyDef[][] = [
  // Row 0: Function row (compact 75%)
  [
    { code: 'Escape', winLabel: 'Esc', width: 1.1 },
    { code: 'F1', winLabel: 'F1' },
    { code: 'F2', winLabel: 'F2' },
    { code: 'F3', winLabel: 'F3' },
    { code: 'F4', winLabel: 'F4' },
    { code: 'F5', winLabel: 'F5' },
    { code: 'F6', winLabel: 'F6' },
    { code: 'F7', winLabel: 'F7' },
    { code: 'F8', winLabel: 'F8' },
    { code: 'F9', winLabel: 'F9' },
    { code: 'F10', winLabel: 'F10' },
    { code: 'F11', winLabel: 'F11' },
    { code: 'F12', winLabel: 'F12' },
    { code: 'Delete', winLabel: 'Del', width: 1.4 },
  ],
  // Row 1: Number row
  [
    { code: 'Backquote', winLabel: '`' },
    { code: 'Digit1', winLabel: '1' },
    { code: 'Digit2', winLabel: '2' },
    { code: 'Digit3', winLabel: '3' },
    { code: 'Digit4', winLabel: '4' },
    { code: 'Digit5', winLabel: '5' },
    { code: 'Digit6', winLabel: '6' },
    { code: 'Digit7', winLabel: '7' },
    { code: 'Digit8', winLabel: '8' },
    { code: 'Digit9', winLabel: '9' },
    { code: 'Digit0', winLabel: '0' },
    { code: 'Minus', winLabel: '-' },
    { code: 'Equal', winLabel: '=' },
    { code: 'Backspace', winLabel: '⌫', width: 1.75 },
  ],
  // Row 2: QWERTY
  [
    { code: 'Tab', winLabel: 'Tab', width: 1.45, isModifier: true },
    { code: 'KeyQ', winLabel: 'Q' },
    { code: 'KeyW', winLabel: 'W' },
    { code: 'KeyE', winLabel: 'E' },
    { code: 'KeyR', winLabel: 'R' },
    { code: 'KeyT', winLabel: 'T' },
    { code: 'KeyY', winLabel: 'Y' },
    { code: 'KeyU', winLabel: 'U' },
    { code: 'KeyI', winLabel: 'I' },
    { code: 'KeyO', winLabel: 'O' },
    { code: 'KeyP', winLabel: 'P' },
    { code: 'BracketLeft', winLabel: '[' },
    { code: 'BracketRight', winLabel: ']' },
    { code: 'Backslash', winLabel: '\\', width: 1.3 },
  ],
  // Row 3: ASDF
  [
    { code: 'CapsLock', winLabel: 'Caps', width: 1.7, isModifier: true },
    { code: 'KeyA', winLabel: 'A' },
    { code: 'KeyS', winLabel: 'S' },
    { code: 'KeyD', winLabel: 'D' },
    { code: 'KeyF', winLabel: 'F' },
    { code: 'KeyG', winLabel: 'G' },
    { code: 'KeyH', winLabel: 'H' },
    { code: 'KeyJ', winLabel: 'J' },
    { code: 'KeyK', winLabel: 'K' },
    { code: 'KeyL', winLabel: 'L' },
    { code: 'Semicolon', winLabel: ';' },
    { code: 'Quote', winLabel: "'" },
    { code: 'Enter', winLabel: 'Enter', width: 2.05, isModifier: true },
  ],
  // Row 4: ZXCV
  [
    { code: 'ShiftLeft', winLabel: 'Shift', width: 2.1, isModifier: true },
    { code: 'KeyZ', winLabel: 'Z' },
    { code: 'KeyX', winLabel: 'X' },
    { code: 'KeyC', winLabel: 'C' },
    { code: 'KeyV', winLabel: 'V' },
    { code: 'KeyB', winLabel: 'B' },
    { code: 'KeyN', winLabel: 'N' },
    { code: 'KeyM', winLabel: 'M' },
    { code: 'Comma', winLabel: ',' },
    { code: 'Period', winLabel: '.' },
    { code: 'Slash', winLabel: '/' },
    { code: 'ShiftRight', winLabel: 'Shift', width: 1.35, isModifier: true },
    { code: 'ArrowUp', winLabel: '↑' },
  ],
  // Row 5: Bottom Modifiers & Arrows
  [
    { code: 'ControlLeft', winLabel: 'Ctrl', macLabel: '⌃', width: 1.25, isModifier: true },
    { code: 'MetaLeft', winLabel: 'Win', macLabel: '⌘', width: 1.25, isModifier: true },
    { code: 'AltLeft', winLabel: 'Alt', macLabel: '⌥', width: 1.25, isModifier: true },
    { code: 'Space', winLabel: 'Space', width: 5.75, isModifier: true },
    { code: 'AltRight', winLabel: 'Alt', macLabel: '⌥', width: 1.15, isModifier: true },
    { code: 'ControlRight', winLabel: 'Ctrl', macLabel: '⌃', width: 1.1, isModifier: true },
    { code: 'ArrowLeft', winLabel: '←' },
    { code: 'ArrowDown', winLabel: '↓' },
    { code: 'ArrowRight', winLabel: '→' },
  ],
];

/** The 75% board drawn for a layout. ISO boards have a tall Enter and an extra key beside the left Shift. */
export function keyboardRows(layout: KeyboardLayoutId): KeyDef[][] {
  const { iso } = KEYBOARD_LAYOUTS[layout];
  return KEYBOARD_ROWS_75.map((row) =>
    row
      .flatMap((key): KeyDef[] => {
        if (!iso) return [key];
        if (key.code === 'Backslash') return [{ code: 'Enter', winLabel: 'Enter', width: 1.3, isModifier: true }];
        if (key.code === 'Enter') return [{ code: 'Backslash', winLabel: '' }, { ...key, winLabel: '↵', width: 1.05 }];
        if (key.code === 'ShiftLeft') return [{ ...key, width: 1.1 }, { code: 'IntlBackslash', winLabel: '' }];
        return [key];
      })
      .map((key) => {
        const legend = keyLegend(key.code, layout);
        return legend ? { ...key, winLabel: legend.main, shiftLabel: legend.shift, altGrLabel: legend.altGr } : key;
      })
  );
}
