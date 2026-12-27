import type { WorldAction } from '@/data/world3dLevels';
import { translateBlocks, type CodeLanguage } from '@/engines/world3d/blockProgram';
import { compileJavaScript, compilePython, type CompileResult } from '@/engines/world3d/commandCompiler';
import { CORE_COMMANDS, HELPER_COMMANDS } from '@/engines/world3d/commands';

/** What the quest editor knows about the hero language: checked programs, and the words it can suggest. */

export interface HeroCompile extends CompileResult {
  /** 1-based line of the error, when it is known. */
  errorLine?: number;
}

export function compileHero(code: string, language: CodeLanguage): HeroCompile {
  const problem = language === 'js' ? findSyntaxError(code) : null;
  const result = problem
    ? { actions: [], error: problem.line ? `Line ${problem.line}: ${problem.message}` : problem.message }
    : language === 'js'
      ? compileJavaScript(guardScript(code))
      : compilePython(code);
  const line = result.error?.match(/^Line (\d+):/);
  return line ? { ...result, errorLine: Number(line[1]) } : result;
}

const PARAMS = ['hero', 'move', 'turnLeft', 'turnRight', 'jump', 'collect'];
const CLOSERS: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
/** A program stops at 200 actions, so only a loop that commands nothing can pass this. */
const MAX_TURNS = 20000;

/** The same text with strings and comments blanked out, so brackets and keywords can be found safely. */
const mask = (code: string) =>
  code.replace(/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|`(?:\\[\s\S]|[^\\`])*`?|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g, (part) =>
    part.replace(/[^\n]/g, ' ')
  );

const syntaxMessage = (code: string): string | null => {
  try {
    new Function(...PARAMS, `"use strict";\n${code}`);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'JavaScript syntax error';
  }
};

interface Bracket {
  open: string;
  line: number;
}

/** Brackets still open at the end of the text, or the first one that closes nothing. */
function scanBrackets(code: string): { open: Bracket[]; stray: Bracket | null } {
  const open: Bracket[] = [];
  let line = 1;
  for (const char of mask(code)) {
    if (char === '\n') line++;
    else if (CLOSERS[char]) open.push({ open: char, line });
    else if (')]}'.includes(char) && CLOSERS[open.pop()?.open ?? ''] !== char) return { open, stray: { open: char, line } };
  }
  return { open, stray: null };
}

const closed = (code: string) => code + '\n' + scanBrackets(code).open.map((b) => CLOSERS[b.open]).reverse().join('');

/** Browsers give no line for a syntax error, so find the first line that cannot belong to a working program. */
export function findSyntaxError(code: string): { line?: number; message: string } | null {
  const message = syntaxMessage(code);
  if (!message) return null;
  const { open, stray } = scanBrackets(code);
  if (stray) return { line: stray.line, message: `This "${stray.open}" closes nothing.` };
  const last = open.at(-1);
  if (last) return { line: last.line, message: `This "${last.open}" is never closed.` };
  const lines = code.split('\n');
  if (lines.length > 400) return { message };
  let good = lines.length - 1;
  while (good > 0 && syntaxMessage(closed(lines.slice(0, good).join('\n')))) good--;
  while (good < lines.length - 1 && !lines[good].trim()) good++;
  return { line: good + 1, message };
}

/** Adds a turn limit to every loop and a line number to every error. Lines keep their numbers. */
export function guardScript(code: string): string {
  const text = mask(code);
  const edits: Array<[at: number, insert: string]> = [];
  for (const loop of text.matchAll(/(?<![.\w$])(for|while)\s*\(/g)) {
    const from = loop.index + loop[0].length;
    const line = text.slice(0, loop.index).split('\n').length;
    const stops: number[] = [];
    let depth = 1;
    let end = from;
    for (; end < text.length; end++) {
      if ('([{'.includes(text[end])) depth++;
      else if (')]}'.includes(text[end]) && --depth === 0) break;
      else if (text[end] === ';' && depth === 1) stops.push(end);
    }
    if (loop[1] === 'for' && stops.length !== 2) continue;
    const [start, stop] = loop[1] === 'for' ? [stops[0] + 1, stops[1]] : [from, end];
    if (text.slice(start, stop).trim()) edits.push([start, `$turn(${line})&&(`], [stop, ')']);
    else edits.push([start, `$turn(${line})`]);
  }
  const guarded = edits.sort((a, b) => b[0] - a[0]).reduce((out, [at, insert]) => out.slice(0, at) + insert + out.slice(at), code);
  return (
    `let $turns=0;const $turn=(line)=>{if(++$turns>${MAX_TURNS})throw Error("Line "+line+": This loop never ends.");return true};try{` +
    guarded +
    `\n}catch(e){const at=/(?:<anonymous>|> Function):(\\d+)/.exec(e.stack||"");throw at&&!/^Line /.test(e.message)?Error("Line "+(at[1]-3)+": "+e.message):e}`
  );
}

export interface HeroCommand {
  type: WorldAction;
  label: string;
  help: string;
  /** As the player types it after "hero." */
  name: string;
  signature: string;
  /** Monaco snippet text, without "hero." */
  insert: string;
}

/** Every command, spelled by the same translator that writes programs, so a suggestion always compiles. */
export function heroCommands(language: CodeLanguage): HeroCommand[] {
  return [...CORE_COMMANDS, ...HELPER_COMMANDS].map(({ type, label, help }) => {
    const name = translateBlocks([{ id: '', type }], language).match(/hero\.(\w+)/)![1];
    return type === 'move'
      ? { type, label, help: 'Walk forward. Put a number in the brackets to walk that many tiles, up to 30.', name, signature: `hero.${name}(tiles = 1)`, insert: `${name}(\${1:1})` }
      : { type, label, help, name, signature: `hero.${name}()`, insert: `${name}()` };
  });
}

export interface HeroSnippet {
  label: string;
  detail: string;
  help: string;
  insert: string;
}

export const HERO_SNIPPETS: Record<CodeLanguage, HeroSnippet[]> = {
  python: [
    { label: 'hero', detail: 'Your hero', help: 'Type a dot after it to see every command.', insert: 'hero' },
    { label: 'for', detail: 'Repeat commands', help: 'Runs the indented lines again and again.', insert: 'for ${1:i} in range(${2:4}):\n\thero.${3:move()}' },
  ],
  js: [
    { label: 'hero', detail: 'Your hero', help: 'Type a dot after it to see every command.', insert: 'hero' },
    { label: 'for', detail: 'Repeat commands', help: 'Runs the lines inside the braces again and again.', insert: 'for (let ${1:i} = 0; ${1:i} < ${2:4}; ${1:i}++) {\n\thero.${3:move()};\n}' },
  ],
};

/** The star rule of simulateRun, for a program that has not run yet. */
export const starsFor = (actions: number, par: number): 1 | 2 | 3 => (actions <= par + 1 ? 3 : actions <= par + 4 ? 2 : 1);

/** Where a command goes: on the cursor's own line when that is empty, otherwise on a new line below it. */
export function placeSnippet(line: string, snippet: string, language: CodeLanguage): { text: string; replaceLine: boolean } {
  const indent = line.match(/^\s*/)![0];
  const opens = language === 'python' ? /:\s*(#.*)?$/.test(line) : /\{\s*(\/\/.*)?$/.test(line);
  const pad = indent + (opens ? (language === 'python' ? '    ' : '  ') : '');
  const text = snippet.trimEnd().split('\n').map((row) => pad + row).join('\n');
  return line.trim() ? { text: '\n' + text, replaceLine: false } : { text, replaceLine: true };
}
