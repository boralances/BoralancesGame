import type { Monaco } from '@monaco-editor/react';
import type * as MonacoTypes from 'monaco-editor';
import { encodeTokens, namedTokens, TOKEN_LANGUAGES, TOKEN_TYPES } from './semanticTokens';

/** One editor look for the VS Code sandbox, KeyCraft IDE, diffs and 3D Quest. */
export const STUDIO_THEME = 'keycraft-studio-pro';

export const STUDIO_FONT = "var(--jetbrains), 'JetBrains Mono', Consolas, ui-monospace, monospace";

const INK = {
  text: 'dbe4f3',
  comment: '8593ab',
  keyword: '9fb0ff',
  control: 'c9a2ff',
  storage: '7db6ff',
  type: '62d0df',
  class: '5fd9b4',
  function: 'f2d58c',
  variable: 'dbe4f3',
  parameter: 'f7b3c2',
  property: 'a9d3f8',
  string: 'a9db96',
  escape: 'e8cf74',
  regexp: 'f0a58b',
  number: 'f8ab78',
  constant: 'ffbd70',
  operator: '9fb0c9',
  tag: 'ff97a6',
};
const rule = (color: keyof typeof INK, ...tokens: string[]) => tokens.map((token) => ({ token, foreground: INK[color] }));

const RULES: MonacoTypes.editor.ITokenThemeRule[] = [
  ...rule('text', '', 'identifier', 'delimiter.bracket', 'delimiter.parenthesis', 'delimiter.curly', 'delimiter.square'),
  { token: 'comment', foreground: INK.comment, fontStyle: 'italic' },
  ...rule('keyword', 'keyword'),
  ...rule('control', 'keyword.control', 'keyword.directive', 'keyword.if', 'keyword.else', 'keyword.for', 'keyword.while', 'keyword.do', 'keyword.switch', 'keyword.case',
    'keyword.default', 'keyword.break', 'keyword.continue', 'keyword.return', 'keyword.range', 'keyword.defer', 'keyword.go', 'keyword.select', 'keyword.import', 'keyword.package'),
  ...rule('storage', 'storage', 'keyword.const', 'keyword.var', 'keyword.func', 'keyword.type', 'keyword.struct', 'keyword.class', 'keyword.interface', 'variable.language'),
  ...rule('type', 'type', 'namespace', 'keyword.int', 'keyword.string', 'keyword.bool', 'keyword.float', 'keyword.double', 'keyword.char', 'keyword.void'),
  ...rule('class', 'type.identifier', 'class'),
  ...rule('function', 'function'),
  ...rule('variable', 'variable', 'variable.css'),
  ...rule('parameter', 'parameter'),
  ...rule('property', 'property', 'attribute.name.css'),
  ...rule('string', 'string', 'attribute.value', 'string.include.identifier', 'string.escape.python'),
  ...rule('escape', 'string.escape'),
  ...rule('regexp', 'regexp'),
  ...rule('number', 'number', 'attribute.value.number', 'attribute.value.unit', 'attribute.value.hex'),
  ...rule('constant', 'constant', 'attribute.name', 'keyword.true', 'keyword.false', 'keyword.nil', 'keyword.nullptr'),
  ...rule('operator', 'operator', 'delimiter', 'delimiter.angle', 'delimiter.html', 'metatag', 'metatag.content'),
  ...rule('tag', 'tag', 'string.invalid'),
];

/** Lightens a dark accent until text and thin borders in it stand out from the editor. */
function readable(hex: string): string {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (let mix = 0; ; mix += 0.05) {
    const lifted = rgb.map((v) => v + (255 - v) * Math.min(1, mix));
    const light = lifted.reduce((sum, v, i) => sum + [0.2126, 0.7152, 0.0722][i] * (v / 255) ** 2.2, 0);
    if (light >= 0.36) return `#${lifted.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  }
}

/** Theme colours come from the page's own tokens, so the editor sits flush in all five themes. */
function chrome(): MonacoTypes.editor.IColors {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) => {
    const value = styles.getPropertyValue(name).trim();
    return /^#[\da-f]{6}$/i.test(value) ? value : fallback;
  };
  const well = token('--surface-well', '#0a0f1b');
  const raised = token('--surface-2', '#1a2336');
  const floating = token('--surface-3', '#1e293e');
  const accent = token('--accent-custom', token('--theme-accent', '#38bdf8'));
  const accentText = readable(accent);
  const [ink, ink2, ink3] = [token('--ink', '#f3f6fc'), token('--ink-2', '#c5d0e2'), token('--ink-3', '#a0aec4')];
  const [ok, bad, warn, info] = [token('--ok', '#4ade9d'), token('--bad', '#fb7f8e'), token('--warn', '#fbbf4d'), token('--info', '#7cc4ff')];
  const clear = '#00000000';
  return {
    'editor.background': well,
    'editor.foreground': `#${INK.text}`,
    'editorGutter.background': well,
    'editorLineNumber.foreground': '#6f7d95',
    'editorLineNumber.activeForeground': ink,
    'editorCursor.foreground': accentText,
    'editor.lineHighlightBackground': '#ffffff0a',
    'editor.lineHighlightBorder': clear,
    'editor.selectionBackground': `${accent}4d`,
    'editor.inactiveSelectionBackground': `${accent}2b`,
    'editor.selectionHighlightBackground': `${accent}24`,
    'editor.wordHighlightBackground': '#ffffff14',
    'editor.wordHighlightStrongBackground': '#ffffff1f',
    'editor.findMatchBackground': `${warn}80`,
    'editor.findMatchHighlightBackground': `${warn}38`,
    'editorBracketMatch.background': `${accent}2e`,
    'editorBracketMatch.border': `${accent}b3`,
    'editorIndentGuide.background1': '#ffffff14',
    'editorIndentGuide.activeBackground1': '#ffffff3d',
    'editorWhitespace.foreground': '#ffffff2e',
    'editorBracketHighlight.foreground1': '#e3c878',
    'editorBracketHighlight.foreground2': '#d2a3f5',
    'editorBracketHighlight.foreground3': '#7fc0f7',
    'editorBracketHighlight.foreground4': '#7fdcb8',
    'editorBracketHighlight.foreground5': '#f3a98a',
    'editorBracketHighlight.foreground6': '#f0a3c4',
    'editorBracketHighlight.unexpectedBracket.foreground': bad,
    'editorError.foreground': bad,
    'editorWarning.foreground': warn,
    'editorInfo.foreground': info,
    'editorWidget.background': floating,
    'editorWidget.foreground': ink,
    'editorWidget.border': '#ffffff29',
    'editorHoverWidget.background': floating,
    'editorHoverWidget.foreground': ink2,
    'editorHoverWidget.border': '#ffffff29',
    'editorSuggestWidget.background': floating,
    'editorSuggestWidget.foreground': ink2,
    'editorSuggestWidget.border': '#ffffff29',
    'editorSuggestWidget.selectedBackground': `${accent}38`,
    'editorSuggestWidget.selectedForeground': ink,
    'editorSuggestWidget.highlightForeground': accentText,
    'editorSuggestWidget.focusHighlightForeground': accentText,
    'input.background': well,
    'input.foreground': ink,
    'input.border': '#ffffff29',
    'input.placeholderForeground': ink3,
    'inputOption.activeBackground': `${accent}38`,
    'inputOption.activeBorder': accentText,
    'inputOption.activeForeground': ink,
    'list.hoverBackground': raised,
    'list.focusBackground': `${accent}38`,
    'focusBorder': accentText,
    'widget.shadow': '#00000099',
    'scrollbar.shadow': clear,
    'scrollbarSlider.background': '#94a3b83d',
    'scrollbarSlider.hoverBackground': '#94a3b866',
    'scrollbarSlider.activeBackground': '#94a3b88c',
    'minimap.background': well,
    'editorOverviewRuler.border': clear,
    'editorStickyScroll.background': well,
    'editorStickyScrollHover.background': raised,
    'diffEditor.insertedTextBackground': `${ok}33`,
    'diffEditor.insertedLineBackground': `${ok}17`,
    'diffEditor.removedTextBackground': `${bad}3d`,
    'diffEditor.removedLineBackground': `${bad}1a`,
    'diffEditorGutter.insertedLineBackground': `${ok}24`,
    'diffEditorGutter.removedLineBackground': `${bad}24`,
    'diffEditor.border': '#ffffff21',
    'diffEditor.diagonalFill': '#ffffff14',
    'diffEditor.unchangedRegionBackground': raised,
  };
}

/** Longer files keep the grammar's own colours. */
const MAX_LENGTH = 600_000;
const prepared = new WeakSet<object>();

function prepare(monaco: Monaco): void {
  monaco.languages.registerDocumentSemanticTokensProvider(TOKEN_LANGUAGES, {
    getLegend: () => ({ tokenTypes: [...TOKEN_TYPES], tokenModifiers: [] }),
    provideDocumentSemanticTokens: (model: MonacoTypes.editor.ITextModel) => {
      const source = model.getValue();
      return { data: source.length > MAX_LENGTH ? new Uint32Array() : encodeTokens(source, namedTokens(model.getLanguageId(), source)) };
    },
    releaseDocumentSemanticTokens: () => {},
  });
  new MutationObserver(() => paint(monaco)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });
  // Letters measured before the web font arrives would leave the cursor off its place.
  const family = getComputedStyle(document.documentElement).getPropertyValue('--jetbrains').trim();
  const loading = family ? Promise.all(['400', '700'].map((weight) => document.fonts.load(`${weight} 15px ${family}`))) : Promise.resolve();
  void loading.catch(() => {}).then(() => document.fonts.ready).then(() => monaco.editor.remeasureFonts());
}

let painted = '';
function paint(monaco: Monaco): void {
  const colors = chrome();
  const look = JSON.stringify(colors);
  if (look === painted) return;
  painted = look;
  monaco.editor.defineTheme(STUDIO_THEME, { base: 'vs-dark', inherit: true, rules: RULES, colors });
}

/** Pass as `beforeMount`. Defining the theme again is harmless. */
export function defineStudioTheme(monaco: Monaco): void {
  paint(monaco);
  if (prepared.has(monaco.editor)) return;
  prepared.add(monaco.editor);
  prepare(monaco);
}

/** Shared editor behaviour. Spread it first, then add what one editor needs. */
export const STUDIO_EDITOR_OPTIONS: MonacoTypes.editor.IStandaloneEditorConstructionOptions = {
  ariaLabel: 'Editor content. Press Ctrl+M, or Ctrl+Shift+M on a Mac, to let Tab move focus out of the editor.',
  fontFamily: STUDIO_FONT,
  automaticLayout: true,
  scrollBeyondLastLine: false,
  bracketPairColorization: { enabled: true },
  guides: { bracketPairs: 'active', indentation: true },
  'semanticHighlighting.enabled': true,
  renderLineHighlight: 'all',
  smoothScrolling: true,
  cursorBlinking: 'smooth',
  cursorSmoothCaretAnimation: 'on',
  padding: { top: 14, bottom: 14 },
  scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false },
  overviewRulerBorder: false,
};
