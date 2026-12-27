import type { Snap, TraceStep } from '@/components/ide/traceTypes';

const withLine = (breakpoints: readonly number[], line: number) => [...breakpoints, line].sort((a, b) => a - b);

export const toggleBreakpoint = (breakpoints: readonly number[], line: number): number[] =>
  breakpoints.includes(line) ? breakpoints.filter((other) => other !== line) : withLine(breakpoints, line);

/** Index of the next step on a line with a breakpoint, or the last step when there is none. */
export function nextStop(steps: readonly TraceStep[], from: number, breakpoints: readonly number[]): number {
  for (let i = from + 1; i < steps.length; i++) if (steps[i].kind === 'line' && breakpoints.includes(steps[i].line)) return i;
  return Math.max(0, steps.length - 1);
}

/** Where a session opens: at the first breakpoint that is reached, otherwise at the first step. */
export function firstStop(steps: readonly TraceStep[], breakpoints: readonly number[]): number {
  const found = steps.findIndex((step) => step.kind === 'line' && breakpoints.includes(step.line));
  return Math.max(0, found);
}

/** Keeps breakpoints on their code while lines are added, removed or changed around them. */
export function moveBreakpoints(breakpoints: readonly number[], before: string, after: string): number[] {
  if (!breakpoints.length || before === after) return [...breakpoints];
  const old = before.split('\n');
  const now = after.split('\n');
  let top = 0;
  while (top < old.length && top < now.length && old[top] === now[top]) top++;
  let bottom = 0;
  while (bottom < old.length - top && bottom < now.length - top && old[old.length - 1 - bottom] === now[now.length - 1 - bottom]) bottom++;
  const oldEnd = old.length - bottom;
  const newEnd = now.length - bottom;
  const moved = breakpoints.flatMap((line) => {
    const index = line - 1;
    if (index < top) return [line];
    if (index >= oldEnd) return [line + now.length - old.length];
    // Inside the change: follow the same text if it is still there, otherwise stay on the edited line.
    const same = now.findIndex((text, i) => i >= top && i < newEnd && text.trim() !== '' && text.trim() === old[index].trim());
    if (same >= 0) return [same + 1];
    return index < newEnd ? [line] : [];
  });
  return [...new Set(moved)].sort((a, b) => a - b);
}

/** Names per scope whose value is new or different, compared with the last time the same call was stopped. */
export function changedNames(steps: readonly TraceStep[], index: number): Set<string> {
  const changed = new Set<string>();
  const step = steps[index];
  if (!step || index === 0) return changed;
  let sameCall = index - 1;
  while (sameCall >= 0 && steps[sameCall].frame !== step.frame) sameCall--;
  for (const [label, variables] of step.scopes) {
    const earlier = label === 'Local' ? steps[sameCall] : steps[index - 1];
    const old = new Map<string, Snap>(earlier?.scopes.find(([name]) => name === label)?.[1]);
    for (const [name, snap] of variables) {
      const was = old.get(name);
      if (label === 'Closure' && !was) continue;
      if (!was || JSON.stringify(was) !== JSON.stringify(snap)) changed.add(label + ' ' + name);
    }
  }
  return changed;
}

/** One line of text for a value, as the Variables panel shows it. */
export function snapText([kind, text, children, total = 0]: Snap): string {
  if (kind === 'string') return JSON.stringify(text);
  if (kind === 'function') return `function ${text}`.trimEnd();
  if (kind === 'class') return `class ${text}`;
  if (kind === 'module') return 'module';
  if (kind === 'circular' || kind === 'getter' || kind === 'empty') return `(${text})`;
  if (!children) return text;
  if (!total) return text.replace(/\(0\)$/, '') + (kind === 'list' ? ' []' : ' {}');
  const parts: string[] = [];
  let length = 0;
  for (const [key, item] of children) {
    const value = item[2]?.length ? item[1] : snapText(item);
    parts.push(kind === 'list' || kind === 'set' ? value : `${key}: ${value}`);
    length += parts.at(-1)!.length;
    if (length > 60) break;
  }
  const more = parts.length < total ? ', …' : '';
  if (!children.length) return text;
  const inside = parts.join(', ') + more;
  return kind === 'list' ? `${text} [${inside}]` : `${text} {${inside}}`;
}
