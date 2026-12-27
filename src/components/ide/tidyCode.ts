import type * as MonacoTypes from 'monaco-editor';
import { CODES, lex, type Lexeme } from './semanticTokens';

const OPEN = '([{';
const CLOSE = ')]}';

/** An open bracket, with what was going on around it when it opened. */
interface Frame {
  at: number;
  /** Indentation of the line that opened it. */
  level: number;
  line: number;
  /** The word before a round bracket, such as `if`. */
  word: string;
  outer: Flow;
}
/** C++ statements that go on below without a brace. */
interface Flow {
  /** Level of the statement that comes next, after a header like `if (a)` or `else`. */
  body: number | null;
  /** Level of such a statement while it is not finished yet. */
  within: number | null;
  /** Levels of finished `if` parts that an `else` can belong to, innermost last. */
  ifs: number[];
}
const CALM: Flow = { body: null, within: null, ifs: [] };
const widthOf = (line: string) => line.length - line.trimStart().length;

/**
 * Trims line ends and, in languages with braces, sets the indentation from the brackets.
 * It never touches what is inside a string or a block comment.
 */
export function tidyCode(language: string, source: string, unit: number): string {
  const code = CODES[language];
  const lexemes = code ? lex(source, code) : [];
  const braces = code !== undefined && code !== 'python';
  const lines = source.split('\n');
  const strings = lexemes.filter(({ kind, at, end }) => kind === 'text' && source.slice(at, end).includes('\n'));
  let start = 0;
  let next = 0;
  const depths: Frame[] = [];
  let flow: Flow = { ...CALM, ifs: [] };
  /** How far the current statement stood from the left before. */
  let from = 0;
  /** The open brackets in which a JavaScript `case` came by. What follows it stands one level deeper. */
  const cases = new Set<number>();
  const out = lines.map((line, row) => {
    const end = start + line.length;
    const inString = strings.some((s) => s.at < start && s.end > start);
    const cut = strings.some((s) => s.at <= end && s.end > end);
    const here: Lexeme[] = [];
    while (next < lexemes.length && lexemes[next].at <= end) here.push(lexemes[next++]);
    start = end + 1;
    const text = cut ? line : line.trimEnd();
    const before = next > here.length ? lexemes[next - here.length - 1] : undefined;
    let closing = 0;
    while (here[closing]?.kind === 'mark' && CLOSE.includes(here[closing].text)) closing++;
    const home = closing ? (depths.at(-closing)?.level ?? 0) : depths.length ? depths.at(-1)!.level + 1 : 0;
    const label = /^\s*(case\b.*|default\s*|public|private|protected)\s*:/.test(text) && code !== 'css';
    const script = code === 'js' || code === 'ts';
    const inCase = !closing && !label && cases.has(depths.length);
    if (label && script) cases.add(depths.length);
    const head = here[0]?.kind === 'text' ? '' : (here[0]?.text ?? '');
    const shift = code === 'cpp' && (head === '<' || head === '>') && here[1]?.text === head && here[1].at === here[0].end;
    const goesOn = !closing && here[0]?.kind === 'mark' && (shift || ['.', '?.', '?', ':', '&&', '|', '&', '+'].includes(head));
    const statement = code === 'cpp' && !closing && source[depths.at(-1)?.at ?? -1] !== '(';
    const opensBody = flow.body !== null;
    let base = home;
    if (statement && flow.body !== null) base = head === '{' ? flow.body - 1 : flow.body;
    else if (statement && flow.within !== null) base = flow.within;
    else if (statement && here.length) {
      if (head === 'else') base = flow.ifs.pop() ?? home;
      else if (!goesOn) flow.ifs = [];
    }
    if (statement && here.length) {
      if (flow.body !== null) flow.within = head === '{' ? null : flow.body;
      flow.body = null;
    }
    const level = Math.max(0, base + (goesOn || inCase ? 1 : 0) - (label && (code === 'cpp' || code === 'go') ? 1 : 0));
    /** A wrapped line whose place the brackets do not explain keeps the extra indentation it had. */
    const wrapped = statement && !opensBody && !goesOn && head !== '{' && before && !(before.kind === 'mark' && ';{}:,'.includes(before.text));
    const extra = wrapped ? Math.max(0, widthOf(line) - from) : 0;
    if (!wrapped && !goesOn) from = widthOf(line);
    /** Where a block that opens on this line belongs: next to the line on which its header began. */
    let owner = code === 'cpp' && head === ':' ? level - 1 : level;
    here.forEach(({ kind, text: mark, at }, i) => {
      const last = i === here.length - 1;
      if (kind === 'word' && (mark === 'else' || mark === 'do')) {
        if (mark === 'else' && i) flow.ifs.pop();
        if (last && code === 'cpp') flow.body = owner + 1;
      }
      if (kind !== 'mark') return;
      if (OPEN.includes(mark)) {
        const word = here[i - 1]?.text === 'constexpr' ? 'if' : (here[i - 1]?.text ?? '');
        depths.push({ at, level: mark === '{' ? owner : level, line: row, word: mark === '(' ? word : '', outer: flow });
        flow = { ...CALM, ifs: [] };
      } else if (CLOSE.includes(mark)) {
        cases.delete(depths.length);
        const frame = depths.pop();
        if (!frame) return;
        flow = frame.outer;
        if (frame.line !== row) owner = frame.level;
        if (code !== 'cpp') return;
        if (frame.word === 'if') flow.ifs.push(frame.level);
        if (last && ['if', 'for', 'while'].includes(frame.word)) flow.body = frame.level + 1;
      }
    });
    if (here.length && here.at(-1)!.kind === 'mark' && ';}'.includes(here.at(-1)!.text)) flow.within = null;
    const known = here.length > 0 || /^\s*(\/\/|\/\*)/.test(text);
    if (!braces || inString || !known || !text.trim()) return text;
    return ' '.repeat(level * unit + extra) + text.trimStart();
  });
  return out.join('\n').replace(/\s*$/, '\n');
}

/** Monaco formats what its language services know. The rest gets our own tidy-up, as one undoable edit. */
export function formatEditor(editor: MonacoTypes.editor.IStandaloneCodeEditor): void {
  const action = editor.getAction('editor.action.formatDocument');
  if (action?.isSupported()) return void action.run();
  const model = editor.getModel();
  if (!model) return;
  const before = model.getValue();
  const after = tidyCode(model.getLanguageId(), before.replace(/\r/g, ''), model.getOptions().tabSize);
  if (after === before) return;
  const at = editor.getPosition();
  editor.pushUndoStop();
  editor.executeEdits('format', [{ range: model.getFullModelRange(), text: after }]);
  editor.pushUndoStop();
  if (at) editor.setPosition(at);
}
