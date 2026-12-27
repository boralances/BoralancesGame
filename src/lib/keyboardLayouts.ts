/** Physical keyboard layouts: what is printed on each key and which key types a character. */
export type KeyboardLayoutId = 'ansi' | 'turkish-q' | 'iso';
export const KEYBOARD_LAYOUT_IDS: KeyboardLayoutId[] = ['ansi', 'turkish-q', 'iso'];

export interface CharKey {
  code: string;
  shift: boolean;
  altGr: boolean;
  /** The browser reports "Dead" for this key and waits for the next one. */
  dead: boolean;
}

/** Characters per key: plain, with Shift, with AltGr. */
type Legends = Record<string, string>;

const LETTERS: Legends = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz'].map((c) => ['Key' + c.toUpperCase(), c + c.toUpperCase()]));

const ANSI: Legends = {
  ...LETTERS,
  Backquote: '`~', Digit1: '1!', Digit2: '2@', Digit3: '3#', Digit4: '4$', Digit5: '5%', Digit6: '6^', Digit7: '7&',
  Digit8: '8*', Digit9: '9(', Digit0: '0)', Minus: '-_', Equal: '=+', BracketLeft: '[{', BracketRight: ']}', Backslash: '\\|',
  Semicolon: ';:', Quote: '\'"', Comma: ',<', Period: '.>', Slash: '/?', Space: ' ',
};

const TURKISH_Q: Legends = {
  ...LETTERS,
  Backquote: '"é<', Digit1: '1!>', Digit2: "2'£", Digit3: '3^#', Digit4: '4+$', Digit5: '5%½', Digit6: '6&', Digit7: '7/{',
  Digit8: '8([', Digit9: '9)]', Digit0: '0=}', Minus: '*?\\', Equal: '-_|', KeyQ: 'qQ@', KeyE: 'eE€', KeyT: 'tT₺', KeyI: 'ıI',
  BracketLeft: 'ğĞ¨', BracketRight: 'üÜ~', Semicolon: 'şŞ´', Quote: 'iİ', Backslash: ',;`',
  IntlBackslash: '<>|', Comma: 'öÖ', Period: 'çÇ', Slash: '.:', Space: ' ',
};

interface KeyboardLayout {
  name: string;
  /** Tall Enter and an extra key beside the left Shift. */
  iso: boolean;
  locale: string;
  legends: Legends;
  deadKeys: string;
}

export const KEYBOARD_LAYOUTS: Record<KeyboardLayoutId, KeyboardLayout> = {
  ansi: { name: 'US ANSI', iso: false, locale: 'en', legends: ANSI, deadKeys: '' },
  'turkish-q': { name: 'Turkish Q (Türkçe Q)', iso: true, locale: 'tr', legends: TURKISH_Q, deadKeys: '^¨~´`' },
  iso: { name: 'ISO International', iso: true, locale: 'en', legends: { ...ANSI, IntlBackslash: '\\|' }, deadKeys: '' },
};

/** Characters mapped to the key that needs the fewest modifiers. */
const CHAR_KEYS = Object.fromEntries(
  KEYBOARD_LAYOUT_IDS.map((id) => {
    const { legends, deadKeys } = KEYBOARD_LAYOUTS[id];
    const chars = new Map<string, CharKey>([['\n', { code: 'Enter', shift: false, altGr: false, dead: false }]]);
    for (const level of [0, 1, 2])
      for (const [code, legend] of Object.entries(legends)) {
        const char = [...legend][level];
        if (char && !chars.has(char)) chars.set(char, { code, shift: level === 1, altGr: level === 2, dead: deadKeys.includes(char) });
      }
    return [id, chars];
  })
) as Record<KeyboardLayoutId, Map<string, CharKey>>;

export function keyForChar(char: string, layout: KeyboardLayoutId = 'ansi'): CharKey | undefined {
  return CHAR_KEYS[layout].get(char);
}

/** The text printed on a key, or undefined for keys that do not type (Tab, Shift, arrows). */
export function keyLegend(code: string, layout: KeyboardLayoutId): { main: string; shift?: string; altGr?: string } | undefined {
  const { legends, locale } = KEYBOARD_LAYOUTS[layout];
  const legend = legends[code];
  if (!legend || code === 'Space') return undefined;
  const [plain, shift, altGr] = [...legend];
  const isLetter = plain.toLocaleUpperCase(locale) === shift;
  return { main: isLetter ? shift : plain, shift: isLetter ? undefined : shift, altGr };
}

type TextEvent = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'> & { getModifierState?: (key: string) => boolean };

/** True when a key press types a character. Windows reports AltGr as Ctrl+Alt, so those must not be read as shortcuts. */
export function isTextKey(e: TextEvent, osMode: 'windows' | 'mac' = 'windows'): boolean {
  if (e.metaKey || [...e.key].length !== 1) return false;
  if (!e.ctrlKey && !e.altKey) return true;
  if (e.getModifierState?.('AltGraph') || (e.ctrlKey && e.altKey)) return true;
  return osMode === 'mac' && e.altKey && !e.ctrlKey;
}

/** True when this physical press is the one that types `char`, whatever the browser called it. */
export function pressesChar(e: Pick<KeyboardEvent, 'code' | 'shiftKey' | 'altKey'> & Pick<TextEvent, 'getModifierState'>, char: string, layout: KeyboardLayoutId): boolean {
  const key = keyForChar(char, layout);
  return !!key && e.code === key.code && e.shiftKey === key.shift && (e.altKey || !!e.getModifierState?.('AltGraph')) === key.altGr;
}
