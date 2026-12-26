import type { WorldAction } from '@/data/world3dLevels';
import { compileBlocks, type BlockInstruction } from './commandCompiler';

export type CodeLanguage = 'python' | 'js';

interface Run {
  type: WorldAction;
  count: number;
}

/** Limits inside commandCompiler: move(n) stops at 30 and Python's range() at 50. */
const MAX_MOVE = 30;
const MAX_LOOP = 50;

/** Moves one item, keeping the order of the others. Out-of-range targets land on the nearest end. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length) return list;
  const target = Math.max(0, Math.min(list.length - 1, to));
  if (target === from) return list;
  const next = [...list];
  next.splice(target, 0, ...next.splice(from, 1));
  return next;
}

function toRuns(actions: WorldAction[]): Run[] {
  const runs: Run[] = [];
  for (const type of actions) {
    const last = runs.at(-1);
    if (last?.type === type && last.count < (type === 'move' ? MAX_MOVE : MAX_LOOP)) last.count++;
    else runs.push({ type, count: 1 });
  }
  return runs;
}

const sameRun = (a: Run, b: Run | undefined) => a.type === b?.type && a.count === b.count;

/** The repeated phrase starting at `start` that saves the most lines, if any does. */
function findPhrase(runs: Run[], start: number): { size: number; times: number } | null {
  let best: { size: number; times: number } | null = null;
  let bestSaving = 0;
  for (let size = 2; start + size * 2 <= runs.length; size++) {
    let end = start + size;
    while (end < runs.length && sameRun(runs[end - size], runs[end])) end++;
    const times = Math.min(MAX_LOOP, Math.floor((end - start) / size));
    const saving = size * times - (size + 1);
    if (times > 1 && saving > bestSaving) {
      best = { size, times };
      bestSaving = saving;
    }
  }
  return best;
}

const command = (type: WorldAction, language: CodeLanguage) =>
  language === 'python' ? type.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()) : type;

function writeRuns(runs: Run[], language: CodeLanguage, depth: number): string[] {
  const python = language === 'python';
  const pad = (python ? '    ' : '  ').repeat(depth);
  const loop = (times: number, body: string[]) => {
    const i = 'ijklmnop'[depth] ?? 'n' + depth;
    return python
      ? [`${pad}for ${i} in range(${times}):`, ...body]
      : [`${pad}for (let ${i} = 0; ${i} < ${times}; ${i}++) {`, ...body, `${pad}}`];
  };
  const call = (type: WorldAction, indent: string, argument = '') =>
    `${indent}hero.${command(type, language)}(${argument})${python ? '' : ';'}`;

  const lines: string[] = [];
  for (let i = 0; i < runs.length; ) {
    const phrase = findPhrase(runs, i);
    if (phrase) {
      lines.push(...loop(phrase.times, writeRuns(runs.slice(i, i + phrase.size), language, depth + 1)));
      i += phrase.size * phrase.times;
      continue;
    }
    const { type, count } = runs[i++];
    if (type === 'move') lines.push(call(type, pad, count > 1 ? String(count) : ''));
    else if (count === 1) lines.push(call(type, pad));
    else lines.push(...loop(count, [call(type, pad + (python ? '    ' : '  '))]));
  }
  return lines;
}

/** Writes a block program as Python or JavaScript that compiles to exactly the same actions. */
export function translateBlocks(blocks: BlockInstruction[], language: CodeLanguage): string {
  const { actions, error } = compileBlocks(blocks);
  if (error || !actions.length) return '';
  return writeRuns(toRuns(actions), language, 0).join('\n') + '\n';
}
