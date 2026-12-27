import type { CodingEditorState, CodingInitialFile } from '@/engines/coding/types';
import type { Goal } from './assist';
import type { CodingChallenge } from './types';

export interface CodeRange {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}

/** `press` names the button that finishes the step, by its data-guide value. */
export interface CodeStep {
  message: string;
  code?: string;
  /** Line to show and place the cursor on, counted from 1. */
  line?: number;
  selections?: CodeRange[];
  press?: 'run';
}

const splitLines = (code: string) => code.replace(/\r/g, '').split('\n');
const indentOf = (line: string) => line.match(/^\s*/)![0];

/* ---------- Worked answers ---------- */

/** Spacing inside a line is style. Inside quotes it is part of the answer. */
const compact = (line: string) => (/["'`]/.test(line) ? line.trim() : line.replace(/\s+/g, ''));
const isComment = (line: string, language: string) =>
  language === 'python' ? /^\s*#/.test(line) : language === 'html' ? /^\s*(<!--.*-->|\/\*.*\*\/|\/\/.*)\s*$/.test(line) : /^\s*\/\/|^\s*\/\*.*\*\/\s*$/.test(line);

/** Turns a learner's line into a comment that is valid at its place in the file. */
function setAside(line: string, language: string, before: string[]): string {
  const text = line.trim();
  const pad = indentOf(line);
  if (language === 'python') return `${pad}# ${text}`;
  if (language !== 'html') return `${pad}// ${text}`;
  const source = before.join('\n');
  const inside = (tag: string) => source.lastIndexOf(`<${tag}`) > source.lastIndexOf(`</${tag}`);
  if (inside('script')) return `${pad}// ${text}`;
  if (inside('style')) return `${pad}/* ${text.replace(/\*\//g, '* /')} */`;
  return `${pad}<!-- ${text.replace(/--+>?/g, '-')} -->`;
}

function nextAnswerLine(f: CodingInitialFile, solution: string, code: string): CodeStep | null {
  const want = splitLines(solution);
  const have = code.trim() ? splitLines(code) : [];
  const python = f.language === 'python';
  let at = 0;
  const skip = () => {
    while (at < have.length && (!have[at].trim() || isComment(have[at], f.language))) at++;
  };
  const write = (lines: string[]) => lines.join('\n');
  for (let k = 0; k < want.length; k++) {
    if (!want[k].trim()) continue;
    skip();
    const line = have[at];
    if (line !== undefined && compact(line) === compact(want[k])) {
      if (python && indentOf(line) !== indentOf(want[k])) {
        have[at] = want[k];
        return { message: `Fixed the indentation of line ${at + 1}.`, code: write(have), line: at + 1 };
      }
      at++;
      continue;
    }
    // Pages are revealed a block at a time. One tag per press would take fifty presses.
    let end = k + 1;
    if (f.language === 'html') while (end < want.length && want[end].trim() && compact(want[end]) !== compact(line ?? '')) end++;
    const added = want.slice(k, end);
    const clash = line !== undefined && !want.slice(k).some((w) => w.trim() && compact(w) === compact(line));
    const old = clash ? [setAside(line, f.language, have.slice(0, at))] : [];
    have.splice(at, clash ? 1 : 0, ...old, ...added);
    const first = at + old.length + 1;
    const what = added.length > 1 ? `lines ${first} to ${first + added.length - 1}` : `line ${first}`;
    return {
      message: `Wrote ${what}: ${added[0].trim()}${added.length > 1 ? ' …' : ''}${clash ? ' Your line is kept above it as a comment.' : ''}`,
      code: write(have),
      line: first,
    };
  }
  skip();
  if (at >= have.length) return null;
  have[at] = setAside(have[at], f.language, have.slice(0, at));
  return { message: `Turned line ${at + 1} into a comment, because the answer ends before it.`, code: write(have), line: at + 1 };
}

/* ---------- Editor drills ---------- */

const wordAt = (line: string, column: number) =>
  [...line.matchAll(/[A-Za-z_]\w*/g)].find((m) => m.index <= column - 1 && column - 1 <= m.index + m[0].length)?.[0];

function occurrences(lines: string[], word: string): CodeRange[] {
  return lines.flatMap((line, i) =>
    [...line.matchAll(new RegExp(`\\b${word}\\b`, 'g'))].map((m) => ({
      startLine: i + 1, startColumn: m.index + 1, endLine: i + 1, endColumn: m.index + 1 + word.length,
    }))
  );
}

function drillState(code: string, selections: CodeRange[] = []): CodingEditorState {
  return { code, lines: splitLines(code), cursorLine: 1, cursorColumn: 1, selections: selections.map((s) => ({ ...s, text: '' })), lastShortcut: null };
}

function nextDrillStep(c: CodingChallenge, code: string, selected: number): CodeStep {
  const f = c.initialFile;
  const start = splitLines(f.code);
  const target = start[f.initialCursorLine - 1] ?? '';
  const lines = splitLines(code);
  const i = lines.findIndex((l) => l.trim() === target.trim());
  const solves = (next: string, selections?: CodeRange[]) => c.validate(drillState(next, selections));
  const reset: CodeStep = { message: 'Put the starting code back, because this drill needs it.', code: f.code, line: f.initialCursorLine };

  const word = c.shortcutTokens.join() === 'Mod,D' && wordAt(target, f.initialCursorColumn ?? 1);
  if (word) {
    const all = occurrences(lines, word);
    const count = all.findIndex((_, n) => solves(code, all.slice(0, n + 1))) + 1;
    if (count) return { message: `Selected ${count} copies of ${word} (Mod + D).`, selections: all.slice(0, count) };
    const rename = c.instruction.match(/type `(\w+)`/)?.[1];
    if (!rename || !all.length) return reset;
    if (selected < all.length) return { message: `Selected all ${all.length} copies of ${word} (Mod + D). Type ${rename} to replace them.`, selections: all };
    return { message: `Typed ${rename} over every ${word}.`, code: code.replace(new RegExp(`\\b${word}\\b`, 'g'), rename) };
  }
  if (i < 0) return reset;
  const edit = (from: number, remove: number, ...insert: string[]) => {
    const next = [...lines];
    next.splice(from, remove, ...insert);
    return next.join('\n');
  };
  const line = lines[i];
  const mark = f.language === 'python' ? '#' : '//';
  const options: CodeStep[] = [
    ...(i > 0 ? [{ message: `Moved line ${i + 1} up (Alt + Up).`, code: edit(i - 1, 2, line, lines[i - 1]), line: i }] : []),
    ...(i + 1 < lines.length ? [{ message: `Moved line ${i + 1} down (Alt + Down).`, code: edit(i, 2, lines[i + 1], line), line: i + 2 }] : []),
    { message: `Commented out line ${i + 1} (Mod + /).`, code: edit(i, 1, `${indentOf(line)}${mark} ${line.trim()}`), line: i + 1 },
    { message: `Turned line ${i + 1} back into code (Mod + /).`, code: edit(i, 1, line.replace(/(\/\/|#)\s?/, '')), line: i + 1 },
    { message: `Copied line ${i + 1} below itself (Shift + Alt + Down).`, code: edit(i, 0, line), line: i + 2 },
    { message: `Deleted line ${i + 1} (Mod + Shift + K).`, code: edit(i, 1), line: Math.max(1, i) },
  ];
  return options.find((o) => solves(o.code!)) ?? reset;
}

/* ---------- Entry points ---------- */

export function nextCodeStep(c: CodingChallenge, code: string, selected = 1): CodeStep {
  const f = c.initialFile;
  if (!c.solution) return nextDrillStep(c, code, selected);
  const run: CodeStep = { message: 'The code is complete. Ran the checks.', press: 'run' };
  if (!f.code) return nextAnswerLine(f, c.solution, code) ?? run;
  // Function labs start from a wrapper that has to stay as it is, so only the expression changes.
  if (code.replace(/\r/g, '').trimEnd() === c.solution.trimEnd()) return run;
  const answer = splitLines(c.solution)[1].trim();
  const old = splitLines(code).find((l) => l.trim().startsWith('return '))?.trim();
  return { message: `Wrote ${answer}${old && !old.includes('TODO') ? ` in place of ${old}` : ''}`, code: c.solution, line: 2 };
}

const PRINTS = /print\s*\(|console\.log\s*\(|cout\s*<<|printf\s*\(|fmt\.Print\w*\s*\(/;

export function codeGoals(c: CodingChallenge, state: CodingEditorState | undefined, passed: boolean): Goal[] {
  const f = c.initialFile;
  const raw = state?.code ?? f.code;
  const code = splitLines(raw).filter((l) => !isComment(l, f.language)).join('\n');
  const done = passed || (!!state && !f.runCases && f.output === undefined && f.site === undefined && c.validate(state));
  const goal = (label: string, ok: boolean): Goal => ({ label, done: done || ok });

  if (f.site !== undefined) {
    const ids = [...new Set([...c.instruction.matchAll(/#([a-z]\w*)/g)].map((m) => m[1]))];
    const tags = ['header', 'nav', 'main', 'footer'].filter((t) => new RegExp(`\\b${t}\\b`).test(c.instruction));
    const has = (t: string) => new RegExp(`<${t}\\b`, 'i').test(code);
    return [
      goal('Page title in an h1', has('h1')),
      ...(tags.length ? [goal(`Landmarks: ${tags.join(', ')}`, tags.every(has))] : []),
      ...(ids.length ? [goal(`IDs: ${ids.join(', ')}`, ids.every((id) => new RegExp(`id\\s*=\\s*["']?${id}\\b`).test(code)))] : []),
      goal('Styles in a style tag', /<style\b[^>]*>[^<]*\{/i.test(code)),
      ...(f.site >= 3 ? [goal('Adapts to narrow screens', /@media|auto-fit|auto-fill/.test(code))] : []),
      ...(f.site ? [goal('Behavior in a script tag', has('script'))] : []),
      { label: 'Website checks pass', done },
    ];
  }
  if (f.output !== undefined) {
    const main = f.language === 'go' ? /func\s+main\s*\(/ : f.language === 'cpp' ? /int\s+main\s*\(/ : null;
    return [
      ...(main ? [goal('A main function', main.test(code))] : []),
      goal('Prints to the console', PRINTS.test(code)),
      { label: `Output is ${f.output.split('\n').join(', ')}`, done },
    ];
  }
  const signature = c.instruction.split('\n')[0];
  const rows = f.test?.(raw);
  const right = rows?.filter((r) => r.value === r.expected).length ?? 0;
  const tests = f.runCases?.length ?? rows?.length ?? 0;
  if (!tests) return [{ label: c.title, done }];
  const checks = rows && f.code ? [] : [goal('Function signature', splitLines(code).some((l) => compact(l) === compact(signature)))];
  if (/Use if\b/.test(c.instruction)) checks.push(goal('A condition with if', /^\s*if\b/m.test(code)));
  if (/running total and a loop/.test(c.instruction)) checks.push(goal('A loop', /^\s*for\b/m.test(code)));
  checks.push(goal('Returns a value', /\breturn\s+(?!TODO)\S/.test(code)));
  if (rows) checks.push(goal(`Right for every sample input (${done ? tests : right} of ${tests})`, right === tests));
  return f.runCases ? [...checks, { label: `Run & Test: all ${tests} tests pass`, done }] : checks;
}

/** The shape of a working answer with the thinking left out. */
export function codePattern(c: CodingChallenge): string {
  const { code, language } = c.initialFile;
  if (!c.solution) return nextCodeStep(c, code).code ?? code;
  if (language === 'html')
    return c.solution
      .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_, open, css, close) => open + css.replace(/\{[^{}]*\}/g, '{ … }') + close)
      .replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (_, open, js, close) =>
        [open, ...splitLines(js).filter((l) => /addEventListener|\bon\w+\s*=|^\s*(const|let) \w+\s*=\s*document|function/.test(l)), '  // …', close].join('\n')
      );
  return splitLines(c.solution)
    .map((l) => l.replace(/\breturn\s+[^;]+/, 'return …').replace(/^(\s*(?:(?:const|let|int|double|float|auto|string)\s+)?\w+\s*(?::=|[-+*/]?=)\s*)[^;=].*?(;?)$/, '$1…$2'))
    .join('\n');
}
