/** Line-based comparing and merging, with the output Git gives. Every line keeps its own line break. */

export const toLines = (text: string): string[] => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];

/** Past this many differences the rest counts as changed, which keeps two unrelated large files fast. */
const MAX_EDITS = 1000;

/** Pairs of equal lines [index in a, index in b], in order. Myers' algorithm. */
export function matchLines(a: string[], b: string[]): [number, number][] {
  let top = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  let endA = a.length;
  let endB = b.length;
  while (endA > top && endB > top && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const pairs: [number, number][] = [];
  for (let i = 0; i < top; i++) pairs.push([i, i]);

  const n = endA - top;
  const m = endB - top;
  const most = Math.min(n + m, MAX_EDITS);
  const size = 2 * most + 3;
  const middle = most + 1;
  let reach: Int32Array = new Int32Array(size);
  const history: Int32Array[] = [];
  search: for (let edits = 0; n && m && edits <= most; edits++) {
    history.push(reach.slice());
    for (let k = -edits; k <= edits; k += 2) {
      const down = k === -edits || (k !== edits && reach[middle + k - 1] < reach[middle + k + 1]);
      let x = down ? reach[middle + k + 1] : reach[middle + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[top + x] === b[top + y]) {
        x++;
        y++;
      }
      reach[middle + k] = x;
      if (x < n || y < m) continue;
      const found: [number, number][] = [];
      for (let step = edits; step >= 0; step--) {
        reach = history[step];
        const line = x - y;
        const fromAbove = line === -step || (line !== step && reach[middle + line - 1] < reach[middle + line + 1]);
        const before = fromAbove ? line + 1 : line - 1;
        const oldX = step ? reach[middle + before] : 0;
        const oldY = step ? oldX - before : 0;
        const startX = step ? (fromAbove ? oldX : oldX + 1) : 0;
        while (x > startX) found.push([top + --x, top + --y]);
        x = oldX;
        y = oldY;
      }
      pairs.push(...found.reverse());
      break search;
    }
  }
  for (let i = 0; i < a.length - endA; i++) pairs.push([endA + i, endB + i]);
  return pairs;
}

export interface DiffLine {
  sign: ' ' | '+' | '-';
  text: string;
}

/** The whole comparison, removed lines before added ones. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = toLines(before);
  const b = toLines(after);
  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  for (const [x, y] of [...matchLines(a, b), [a.length, b.length]]) {
    while (i < x) result.push({ sign: '-', text: a[i++] });
    while (j < y) result.push({ sign: '+', text: b[j++] });
    if (x < a.length) result.push({ sign: ' ', text: a[x] });
    i = x + 1;
    j = y + 1;
  }
  return result;
}

/** Hunks in unified form with three lines around each change. */
export function unifiedHunks(before: string, after: string): string[] {
  const lines = diffLines(before, after);
  const near = lines.map((_, i) => lines.slice(Math.max(0, i - 3), i + 4).some((line) => line.sign !== ' '));
  const output: string[] = [];
  let oldLine = 1;
  let newLine = 1;
  const range = (start: number, count: number) => (count === 1 ? String(start) : `${count ? start : start - 1},${count}`);
  for (let i = 0; i < lines.length; ) {
    if (!near[i]) {
      oldLine++;
      newLine++;
      i++;
      continue;
    }
    const rows: string[] = [];
    let removed = 0;
    let added = 0;
    for (; i < lines.length && near[i]; i++) {
      const { sign, text } = lines[i];
      if (sign !== '+') removed++;
      if (sign !== '-') added++;
      rows.push(sign + text.replace(/\n$/, ''));
      if (!text.endsWith('\n')) rows.push('\\ No newline at end of file');
    }
    output.push(`@@ -${range(oldLine, removed)} +${range(newLine, added)} @@`, ...rows);
    oldLine += removed;
    newLine += added;
  }
  return output;
}

export function countChanges(before: string, after: string): { added: number; removed: number } {
  const lines = diffLines(before, after);
  return { added: lines.filter((line) => line.sign === '+').length, removed: lines.filter((line) => line.sign === '-').length };
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((line, i) => line === b[i]);
const closed = (lines: string[]) => lines.map((line) => (line.endsWith('\n') ? line : line + '\n'));

/** Three-way merge. Parts that both sides changed in different ways are put between conflict markers. */
export function mergeText(base: string, ours: string, theirs: string, ourName: string, theirName: string): { text: string; conflicts: number } {
  const baseLines = toLines(base);
  const our = toLines(ours);
  const their = toLines(theirs);
  const inOurs = new Map(matchLines(baseLines, our));
  const inTheirs = new Map(matchLines(baseLines, their));
  const output: string[] = [];
  let conflicts = 0;
  let from = [0, 0, 0];

  const settle = (to: number[]) => {
    const old = baseLines.slice(from[0], to[0]);
    const mine = our.slice(from[1], to[1]);
    const other = their.slice(from[2], to[2]);
    if (same(mine, other) || same(other, old)) output.push(...mine);
    else if (same(mine, old)) output.push(...other);
    else {
      // Lines both sides agree on at the edges stay outside the markers.
      let start = 0;
      while (start < mine.length && start < other.length && mine[start] === other[start]) start++;
      let end = 0;
      while (end < mine.length - start && end < other.length - start && mine.at(-1 - end) === other.at(-1 - end)) end++;
      conflicts++;
      output.push(
        ...mine.slice(0, start),
        `<<<<<<< ${ourName}\n`,
        ...closed(mine.slice(start, mine.length - end)),
        '=======\n',
        ...closed(other.slice(start, other.length - end)),
        `>>>>>>> ${theirName}\n`,
        ...mine.slice(mine.length - end)
      );
    }
  };

  for (let i = 0; i < baseLines.length; i++) {
    const x = inOurs.get(i);
    const y = inTheirs.get(i);
    if (x === undefined || y === undefined) continue;
    settle([i, x, y]);
    output.push(baseLines[i]);
    from = [i + 1, x + 1, y + 1];
  }
  settle([baseLines.length, our.length, their.length]);
  return { text: output.join(''), conflicts };
}
