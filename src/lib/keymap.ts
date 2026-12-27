export type OsMode = 'windows' | 'mac';

export function detectClientOs(): OsMode {
  if (typeof navigator === 'undefined') return 'windows';
  const platform = (navigator.platform || navigator.userAgent || '').toLowerCase();
  if (platform.includes('mac')) return 'mac';
  return 'windows';
}

export function formatShortcutTokens(tokens: string[], osMode: OsMode): string[] {
  return tokens.map((token) => {
    switch (token) {
      case 'Mod':
        return osMode === 'mac' ? '⌘' : 'Ctrl';
      case 'Alt':
        return osMode === 'mac' ? '⌥' : 'Alt';
      case 'Shift':
        return 'Shift';
      case 'Up':
        return '↑';
      case 'Down':
        return '↓';
      case 'Numpad1':
        return '1 (Num 1)';
      case 'Numpad3':
        return '3 (Num 3)';
      case 'Numpad7':
        return '7 (Num 7)';
      case 'Click':
        return 'Left Click';
      case 'RightClick':
        return 'Right Click';
      default:
        return token;
    }
  });
}

export interface KeyboardHighlightSpec {
  targetCodes: string[];
  modifierCodes: string[];
  mouseAction: string | null;
}

const TOKEN_TO_CODE: Record<string, string> = {
  Shift: 'ShiftLeft',
  Alt: 'AltLeft',
  Tab: 'Tab',
  Enter: 'Enter',
  Esc: 'Escape',
  Delete: 'Delete',
  Up: 'ArrowUp',
  Down: 'ArrowDown',
  '/': 'Slash',
  Space: 'Space',
  Numpad1: 'Digit1',
  Numpad3: 'Digit3',
  Numpad7: 'Digit7',
};

export function getHighlightKeyCodes(
  tokens: string[],
  osMode: OsMode,
  explicitMouseAction?: string | null
): KeyboardHighlightSpec {
  const targetCodes: string[] = [];
  const modifierCodes: string[] = [];
  let mouseAction: string | null = explicitMouseAction ?? null;

  for (const token of tokens) {
    if (token === 'Mod') {
      modifierCodes.push(osMode === 'mac' ? 'MetaLeft' : 'ControlLeft');
    } else if (token === 'Shift') {
      modifierCodes.push('ShiftLeft');
    } else if (token === 'Alt') {
      modifierCodes.push('AltLeft');
    } else if (token === 'Click') {
      if (!mouseAction) mouseAction = 'Left Click';
    } else if (token === 'RightClick') {
      if (!mouseAction) mouseAction = 'Right Click';
    } else if (TOKEN_TO_CODE[token]) {
      targetCodes.push(TOKEN_TO_CODE[token]);
    } else if (/^[A-Z]$/.test(token)) {
      targetCodes.push(`Key${token}`);
    } else if (/^F\d+$/.test(token)) {
      targetCodes.push(token);
    } else if (/^[0-9]$/.test(token)) {
      targetCodes.push(`Digit${token}`);
    }
  }

  return { targetCodes, modifierCodes, mouseAction };
}

export function isPrimaryMod(
  e: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey'>,
  osMode: OsMode
): boolean {
  if (osMode === 'mac') {
    return e.metaKey || e.ctrlKey;
  }
  return e.ctrlKey || e.metaKey;
}
