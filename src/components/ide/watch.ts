import type { Snap, TraceStep } from '@/components/ide/traceTypes';

/** A value being worked out: a plain value, or a recorded list or object. */
type Plain = string | number | boolean | null | undefined;
/** `shown` is the text the program itself has for a number; `float` marks Python numbers written with ".0". */
type Value = { plain: Plain; shown?: string; float?: boolean } | { snap: Snap };
export type WatchResult = { snap: Snap } | { problem: string };

const MAX_LENGTH = 200;
const MAX_NESTING = 40;
class Problem extends Error {}

const TOKEN = /\s*(?:(\d+(?:\.\d+)?(?:[eE][-+]?\d+)?|\.\d+)|([\p{L}_$][\p{L}\p{N}_$]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(===|!==|==|!=|<=|>=|&&|\|\||\*\*|\/\/|[-+*/%<>!().[\]]))/uy;
type Token = { kind: 'number' | 'name' | 'text' | 'sign'; text: string };

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  TOKEN.lastIndex = 0;
  const text = source.trimEnd();
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const found = TOKEN.exec(text);
    if (!found) throw new Problem(`"${text.slice(at).trim()[0]}" cannot be used in a watch.`);
    const [, number, name, quoted, sign] = found;
    if (number) tokens.push({ kind: 'number', text: number });
    else if (name) tokens.push({ kind: 'name', text: name });
    else if (quoted) tokens.push({ kind: 'text', text: quoted });
    else tokens.push({ kind: 'sign', text: sign });
  }
  return tokens;
}

const LEVELS = [['||', 'or'], ['&&', 'and'], ['===', '!==', '==', '!=', '<', '<=', '>', '>='], ['+', '-'], ['*', '/', '//', '%']];
const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r' };

function fromSnap(snap: Snap): Value {
  const [kind, text] = snap;
  if (kind === 'number') return { plain: text === 'inf' ? Infinity : text === '-inf' ? -Infinity : Number(text), shown: text, float: /[.en]/.test(text) };
  if (kind === 'boolean') return { plain: text.toLowerCase() === 'true' };
  if (kind === 'string') return { plain: text };
  if (kind === 'null') return { plain: null };
  if (kind === 'undefined') return { plain: undefined };
  return { snap };
}

function toSnap(value: Value, python: boolean): Snap {
  if ('snap' in value) return value.snap;
  const { plain, shown, float } = value;
  if (shown !== undefined) return ['number', shown];
  if (plain === null) return ['null', python ? 'None' : 'null'];
  if (plain === undefined) return ['undefined', 'undefined'];
  if (typeof plain === 'boolean') return ['boolean', python ? (plain ? 'True' : 'False') : String(plain)];
  if (typeof plain === 'string') return ['string', plain];
  return ['number', String(plain) + (python && float && Number.isInteger(plain) ? '.0' : '')];
}

const plainOf = (value: Value) => {
  if ('snap' in value) throw new Problem('Only numbers, text and true or false can be calculated with.');
  return value.plain;
};
const isTrue = (value: Value) => ('snap' in value ? value.snap[3] !== 0 || value.snap[0] === 'object' : Boolean(value.plain));

function calculate(sign: string, left: Value, right: Value, python: boolean): Value {
  const a = plainOf(left);
  const b = plainOf(right);
  const float = sign === '/' || [left, right].some((side) => 'plain' in side && side.float);
  if (sign === '==' && !python) return { plain: a == b };
  if (sign === '!=' && !python) return { plain: a != b };
  if (sign === '===' || sign === '==') return { plain: a === b };
  if (sign === '!==' || sign === '!=') return { plain: a !== b };
  const texts = typeof a === 'string' && typeof b === 'string';
  if (sign === '+' && (texts || (!python && (typeof a === 'string' || typeof b === 'string')))) return { plain: String(a) + String(b) };
  if (!texts && (typeof a === 'string' || typeof b === 'string' || a == null || b == null)) throw new Problem(`"${sign}" does not work with these values.`);
  if (sign === '<') return { plain: a! < b! };
  if (sign === '<=') return { plain: a! <= b! };
  if (sign === '>') return { plain: a! > b! };
  if (sign === '>=') return { plain: a! >= b! };
  const x = Number(a);
  const y = Number(b);
  if (texts) throw new Problem(`"${sign}" does not work with these values.`);
  if (python && y === 0 && ['/', '//', '%'].includes(sign)) throw new Problem('This divides by zero.');
  if (sign === '+') return { plain: x + y, float };
  if (sign === '-') return { plain: x - y, float };
  if (sign === '*') return { plain: x * y, float };
  if (sign === '/') return { plain: x / y, float };
  if (sign === '//') return { plain: Math.floor(x / y), float };
  // Python gives the remainder the sign of the divisor.
  if (sign === '%') return { plain: python ? x - y * Math.floor(x / y) : x % y, float };
  return { plain: x ** y, float };
}

function member(value: Value, key: string | number, python: boolean, dotted: boolean): Value {
  if (!('snap' in value)) {
    const { plain } = value;
    if (typeof plain === 'string') {
      if (key === 'length' && !python) return { plain: plain.length };
      if (typeof key === 'number' && !dotted) {
        const char = plain.at(python || key >= 0 ? key : plain.length);
        if (char === undefined && python) throw new Problem('The index is out of range.');
        return { plain: char };
      }
    }
    if (plain == null) throw new Problem(`There is nothing in ${toSnap(value, python)[1]} to read.`);
    throw new Problem(`This value has no "${key}".`);
  }
  const [kind, , children, total = 0] = value.snap;
  if (kind === 'list' && key === 'length' && !python) return { plain: total };
  if (kind === 'map' && key === 'size' && !python) return { plain: total };
  if (kind === 'set' && key === 'size' && !python) return { plain: total };
  const wanted =
    kind === 'list' && typeof key === 'number' ? [String(python && key < 0 ? key + total : key)]
    : kind === 'map' && python && typeof key === 'string' ? [`'${key}'`, `"${key}"`]
    : [String(key)];
  const found = children?.find(([name]) => wanted.includes(name));
  if (found) return fromSnap(found[1]);
  if ((children?.length ?? 0) < total) throw new Problem('This part was too large or too deep to record.');
  if (kind === 'list' && python) throw new Problem('The index is out of range.');
  if (python) throw new Problem(`There is no "${key}" here.`);
  return { plain: undefined };
}

/**
 * Works out a watch from the values recorded at one step. It reads names, `a.b`, `a[0]`, `len(a)`, arithmetic,
 * comparisons and and/or/not. Nothing is executed, so a watch cannot change or break the program.
 */
export function evaluateWatch(source: string, step: TraceStep, python: boolean): WatchResult {
  let at = 0;
  let nesting = 0;
  try {
    if (source.length > MAX_LENGTH) throw new Problem(`Use at most ${MAX_LENGTH} characters.`);
    const tokens = tokenize(source);
    if (!tokens.length) throw new Problem('Type a name such as total.');
    const is = (text: string) => tokens[at] !== undefined && tokens[at].kind !== 'text' && tokens[at].text === text;
    const take = (text: string) => {
      if (!is(text)) throw new Problem(tokens[at] ? `Expected "${text}" before "${tokens[at].text}".` : `Expected "${text}" at the end.`);
      at++;
    };

    const lookUp = (name: string): Value => {
      for (const [, variables] of step.scopes) {
        const found = variables.find(([own]) => own === name);
        if (found) return fromSnap(found[1]);
      }
      throw new Problem(`${name} has no value at this step.`);
    };

    const atom = (): Value => {
      const token = tokens[at++];
      if (!token) throw new Problem('The watch ends too early.');
      if (token.kind === 'number') return { plain: Number(token.text) };
      if (token.kind === 'text') return { plain: token.text.slice(1, -1).replace(/\\(.)/g, (_, char: string) => ESCAPES[char] ?? char) };
      if (token.kind === 'name') {
        if (token.text === (python ? 'True' : 'true')) return { plain: true };
        if (token.text === (python ? 'False' : 'false')) return { plain: false };
        if (token.text === (python ? 'None' : 'null')) return { plain: null };
        if (token.text === 'undefined' && !python) return { plain: undefined };
        if (python && token.text === 'len' && is('(')) {
          at++;
          const value = expression(0);
          take(')');
          if ('snap' in value && ['list', 'map', 'set'].includes(value.snap[0])) return { plain: value.snap[3] ?? 0 };
          if ('plain' in value && typeof value.plain === 'string') return { plain: value.plain.length };
          throw new Problem('This value has no length.');
        }
        if (is('(')) throw new Problem('A watch cannot call functions.');
        return lookUp(token.text);
      }
      if (token.text !== '(') throw new Problem(`"${token.text}" cannot stand here.`);
      const value = expression(0);
      take(')');
      return value;
    };

    const postfix = (): Value => {
      let value = atom();
      for (;;) {
        if (is('.')) {
          at++;
          const name = tokens[at++];
          if (name?.kind !== 'name') throw new Problem('Type a name after the dot.');
          if (is('(')) throw new Problem('A watch cannot call functions.');
          value = member(value, name.text, python, true);
        } else if (is('[')) {
          at++;
          const key = plainOf(expression(0));
          take(']');
          if (typeof key !== 'string' && typeof key !== 'number') throw new Problem('Use a number or text inside the brackets.');
          value = member(value, key, python, false);
        } else return value;
      }
    };

    const unary = (): Value => {
      if (++nesting > MAX_NESTING) throw new Problem('This watch is too deeply nested.');
      try {
        if (is('-') || is('+')) {
          const minus = tokens[at++].text === '-';
          const value = plainOf(unary());
          if (typeof value !== 'number') throw new Problem('Only a number can have a sign.');
          return { plain: minus ? -value : value, float: !Number.isInteger(value) };
        }
        if (is('!') && !python) {
          at++;
          return { plain: !isTrue(unary()) };
        }
        const base = postfix();
        if (!is('**')) return base;
        at++;
        return calculate('**', base, unary(), python);
      } finally {
        nesting--;
      }
    };

    const expression = (level: number): Value => {
      if (level === LEVELS.length) return unary();
      // Python's "not" binds more loosely than a comparison.
      if (level === 2 && python && is('not')) {
        if (++nesting > MAX_NESTING) throw new Problem('This watch is too deeply nested.');
        at++;
        const value = !isTrue(expression(2));
        nesting--;
        return { plain: value };
      }
      let left = expression(level + 1);
      let compared = false;
      while (tokens[at] && tokens[at].kind !== 'text' && LEVELS[level].includes(tokens[at].text)) {
        const sign = tokens[at++].text;
        if (level === 2 && python && compared) throw new Problem('Join two comparisons with "and".');
        compared = true;
        const right = expression(level + 1);
        if (level === 0) left = isTrue(left) ? left : right;
        else if (level === 1) left = isTrue(left) ? right : left;
        else left = calculate(sign, left, right, python);
      }
      return left;
    };

    const value = expression(0);
    if (at < tokens.length) throw new Problem(`"${tokens[at].text}" cannot stand here.`);
    return { snap: toSnap(value, python) };
  } catch (error) {
    if (error instanceof Problem) return { problem: error.message };
    throw error;
  }
}
