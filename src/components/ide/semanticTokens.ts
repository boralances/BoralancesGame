/**
 * Colours what Monaco's grammars leave plain: functions, parameters, classes, constants and control words.
 * It reads the text once with small per-language rules, so it needs no language service and works offline.
 */
export const TOKEN_TYPES = [
  'keyword.control', 'storage', 'function', 'class', 'type', 'parameter', 'property', 'variable', 'variable.language', 'constant', 'namespace',
] as const;
export type TokenType = (typeof TOKEN_TYPES)[number];
export interface NamedToken {
  start: number;
  length: number;
  type: TokenType;
}

type Kind = 'word' | 'mark' | 'number' | 'text';
export interface Lexeme {
  kind: Kind;
  /** The text itself. Strings keep only their first characters, because only Go import paths are read. */
  text: string;
  at: number;
  end: number;
  /** First on its line, with its column. */
  first: boolean;
  column: number;
}
export type Code = 'js' | 'ts' | 'python' | 'go' | 'cpp' | 'css';

const words = (list: string) => new Set(list.split(' '));
const NAME = '[A-Za-z_$\\u00a1-\\uffff][\\w$\\u00a1-\\uffff]*';
const QUOTED = `"(?:\\\\[^]|[^"\\\\\\n])*"?|'(?:\\\\[^]|[^'\\\\\\n])*'?`;
const SLASHES = '\\/\\/.*|\\/\\*[^]*?(?:\\*\\/|$)';
/** Groups: skipped text, string, number, name, mark. */
const scanner = (skip: string, string: string, marks: string, name = NAME) =>
  new RegExp(`(\\s+|${skip})|(${string})|(\\d[\\w.]*)|(${name})|(${marks}|[^])`, 'y');
const JS_SCAN = scanner(SLASHES, QUOTED, '=>|\\.{3}|\\?\\.');
const SCAN: Record<Code, RegExp> = {
  js: JS_SCAN,
  ts: JS_SCAN,
  python: scanner('#.*|\\\\\\n', `[rbfuRBFU]{0,2}(?:"""[^]*?(?:"""|$)|'''[^]*?(?:'''|$)|${QUOTED})`, '\\*\\*|->|[=!<>:]='),
  go: scanner(SLASHES, `${QUOTED}|\`[^\`]*\`?`, ':=|[=!<>]=|\\.{3}'),
  cpp: scanner(SLASHES, QUOTED, '::|->|[=!<>]='),
  css: scanner('\\/\\*[^]*?(?:\\*\\/|$)', QUOTED, '!important', '-{0,2}[A-Za-z_][\\w-]*'),
};
const REGEXP = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y;
const BEFORE_REGEXP = words('return typeof case in of delete void throw new else do await yield');
const TEMPLATE = /(?:\\[^]|\$(?!\{)|[^\\`$])*(`|\$\{|$)/y;

export function lex(source: string, code: Code, base = 0): Lexeme[] {
  const out: Lexeme[] = [];
  const scan = SCAN[code];
  const script = code === 'js' || code === 'ts';
  /** Open braces inside each `${`, innermost last. */
  const templates: number[] = [];
  let line = 0;
  let first = true;
  const push = (kind: Kind, text: string, at: number, end: number) => {
    out.push({ kind, text, at: at + base, end: end + base, first, column: at - line });
    first = false;
  };
  const template = (from: number) => {
    TEMPLATE.lastIndex = from;
    const found = TEMPLATE.exec(source)!;
    push('text', '`', from, TEMPLATE.lastIndex);
    if (found[1] === '${') {
      push('mark', '(', TEMPLATE.lastIndex - 1, TEMPLATE.lastIndex);
      templates.push(0);
    }
    return TEMPLATE.lastIndex;
  };
  for (let i = 0; i < source.length; ) {
    scan.lastIndex = i;
    const found = scan.exec(source)!;
    const [whole, skipped, text, number, name, mark] = found;
    const at = i;
    i += whole.length;
    if (skipped !== undefined) {
      const newline = whole.lastIndexOf('\n');
      // A Python line that ends with a backslash goes on below, so the next word does not start a statement.
      if (newline >= 0 && whole[0] !== '\\') {
        line = at + newline + 1;
        first = true;
      }
    } else if (text !== undefined) push('text', text.slice(0, 80), at, i);
    else if (number !== undefined) push('number', number, at, i);
    else if (name !== undefined) push('word', name, at, i);
    else if (code === 'cpp' && mark === '#') {
      do {
        const end = source.indexOf('\n', i);
        i = end < 0 ? source.length : end + 1;
      } while (i < source.length && source[i - 2] === '\\');
      line = i;
      first = true;
    } else if (script && mark === '`') i = template(i);
    else if (script && mark === '/') {
      const before = out.at(-1);
      const starts = !before || (before.kind === 'mark' ? !')]}'.includes(before.text) : before.kind === 'word' && BEFORE_REGEXP.has(before.text));
      REGEXP.lastIndex = at;
      const pattern = starts ? REGEXP.exec(source) : null;
      if (pattern) i = at + pattern[0].length;
      push(pattern ? 'text' : 'mark', '/', at, i);
    } else if (templates.length && mark === '}' && templates.at(-1) === 0) {
      templates.pop();
      push('mark', ')', at, i);
      i = template(i);
    } else {
      if (templates.length && mark === '{') templates[templates.length - 1]++;
      if (templates.length && mark === '}') templates[templates.length - 1]--;
      push('mark', mark, at, i);
    }
  }
  return out;
}

const CLOSES: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
const CAPITALS = /^_*[A-Z][A-Z\d_]*[A-Z\d_]$/;
const CAPITAL = /^_*[A-Z]/;

/** The lexemes with their bracket pairs and the names of open parameter lists. */
class Reader {
  /** Partner of every bracket, or -1. */
  readonly pair: Int32Array;
  /** The bracket each lexeme stands in, or -1. */
  readonly inside: Int32Array;
  readonly known = new Map<number, TokenType>();
  private scopes: { names: string[]; from: number; to: number; indent: number }[] = [];
  private readonly open = new Map<string, number>();

  constructor(readonly all: Lexeme[]) {
    this.pair = new Int32Array(all.length).fill(-1);
    this.inside = new Int32Array(all.length).fill(-1);
    const stack: number[] = [];
    all.forEach(({ kind, text }, i) => {
      if (kind === 'mark' && CLOSES[text]) {
        let at = stack.length - 1;
        while (at >= 0 && all[stack[at]].text !== CLOSES[text]) at--;
        if (at >= 0) {
          this.pair[i] = stack[at];
          this.pair[stack[at]] = i;
          stack.length = at;
        }
      }
      this.inside[i] = stack.at(-1) ?? -1;
      if (kind === 'mark' && '([{'.includes(text)) stack.push(i);
    });
  }
  text = (i: number) => (this.all[i]?.kind === 'text' ? '' : (this.all[i]?.text ?? ''));
  isWord = (i: number) => this.all[i]?.kind === 'word';
  end = (i: number) => (this.pair[i] >= 0 ? this.pair[i] : this.all.length);

  /** Names are parameters up to lexeme `to`, or until a line is indented no more than `indent`. */
  declare(at: number[], from: number, to: number, indent = -1) {
    for (const i of at) this.known.set(i, 'parameter');
    if (!at.length) return;
    const names = at.map((i) => this.all[i].text);
    this.scopes.push({ names, from, to, indent });
    for (const name of names) this.open.set(name, (this.open.get(name) ?? 0) + 1);
  }
  leave(i: number) {
    const { first, column } = this.all[i];
    this.scopes = this.scopes.filter(({ names, from, to, indent }) => {
      if (i <= to && !(indent >= 0 && i > from && first && this.inside[i] < 0 && column <= indent)) return true;
      for (const name of names) this.open.set(name, this.open.get(name)! - 1);
      return false;
    });
  }
  isParameter = (name: string) => (this.open.get(name) ?? 0) > 0;

  /** Last lexeme of an expression that starts at `i`: up to a comma, a closing bracket or a new statement. */
  expressionEnd(i: number): number {
    const home = this.inside[i];
    for (let at = i; at < this.all.length; at++) {
      if (this.inside[at] !== home) return at - 1;
      const { kind, text, first } = this.all[at];
      if (at > i && (text === ',' || text === ';' || CLOSES[text]) && kind === 'mark') return at - 1;
      if (at > i && first && kind === 'word' && (this.all[at - 1].kind !== 'mark' || CLOSES[this.all[at - 1].text])) return at - 1;
      if (kind === 'mark' && '([{'.includes(text)) at = this.end(at);
    }
    return this.all.length;
  }
  /** The comma-separated parts of a bracket, as index lists of what stands directly in it. */
  parts(open: number): number[][] {
    const list: number[][] = [[]];
    for (let i = open + 1; i < this.end(open); i++) {
      if (this.inside[i] === open && this.text(i) === ',') list.push([]);
      else if (this.inside[i] === open) list.at(-1)!.push(i);
    }
    return list.filter((part) => part.length);
  }
}

type Classify = (r: Reader, i: number, word: string, before: string, after: string) => TokenType | undefined;
interface Rules {
  word: Classify;
  /** Called on every "(", which may open a parameter list. */
  open?: (r: Reader, i: number) => void;
}

const JS_CONTROL = words('if else for while do switch case default break continue return throw try catch finally await yield import export');
const JS_STORAGE = words('const let var function class interface enum extends implements namespace');
const JS_CONSTANT = words('true false null undefined NaN Infinity');
const JS_KEYWORD = words('new typeof instanceof in delete void static public private protected readonly abstract declare constructor debugger with satisfies keyof');
const TS_TYPE = words('string number boolean any unknown never object symbol bigint');
const TAKES_CLASS = words('class interface enum extends implements new instanceof type');
const STATEMENT_HEAD = words('if for while switch catch with');

const script = (typed: boolean): Rules => {
  /** Return types right before an arrow, which look like a parameter without brackets. */
  const returned = new Set<number>();
  /** What follows a parameter list: the index of "=>" or "{", or -1 for a plain call. */
  const body = (r: Reader, close: number) => {
    let i = close + 1;
    if (typed && r.text(i) === ':') {
      for (const limit = i + 60; i < limit && i < r.all.length; i++) {
        const text = r.text(i);
        if (text === '=>' || (text === '{' && !':|&<,'.includes(r.text(i - 1)))) break;
        if (text === ';' || text === ',' || text === ')' || text === '=') return -1;
        if (r.pair[i] > i) i = r.pair[i];
      }
    }
    return ['=>', '{'].includes(r.text(i)) ? i : -1;
  };
  const scopeEnd = (r: Reader, at: number) => {
    const brace = r.text(at) === '{' ? at : r.text(at + 1) === '{' ? at + 1 : -1;
    return brace >= 0 ? r.end(brace) : r.expressionEnd(at + 1);
  };
  const names = (r: Reader, open: number): number[] =>
    r.parts(open).flatMap((part) => {
      let i = 0;
      while (typed && ['public', 'private', 'protected', 'readonly'].includes(r.text(part[i])) && r.isWord(part[i + 1])) i++;
      if (r.text(part[i]) === '...') i++;
      const at = part[i];
      if (at === undefined) return [];
      if (r.isWord(at)) return r.text(at) === 'this' ? [] : [at];
      if (r.text(at) !== '{' && r.text(at) !== '[') return [];
      return r.parts(at).flatMap((piece) => {
        const name = r.text(piece[0]) === '...' ? piece[1] : r.text(piece[1]) === ':' ? piece[2] : piece[0];
        return r.isWord(name) ? [name] : [];
      });
    });
  // Apart from `if (…) {` and its like, a bracket before "{" or "=>" holds parameters.
  const open: Rules['open'] = (r, i) => {
    const at = STATEMENT_HEAD.has(r.text(i - 1)) ? -1 : body(r, r.end(i));
    if (at < 0) return;
    r.declare(names(r, i), i, scopeEnd(r, at));
    if (r.text(r.end(i) + 1) === ':') returned.add(at - 1);
  };
  const word: Classify = (r, i, word, before, after) => {
    if (after === '=>' && !returned.has(i)) r.declare([i], i, scopeEnd(r, i + 1));
    if (r.known.has(i)) return r.known.get(i);
    const call = after === '(';
    const { first } = r.all[i];
    const inBraces = r.text(r.inside[i]) === '{';
    if (before === '.' || before === '?.') return call ? 'function' : CAPITALS.test(word) ? 'constant' : 'property';
    const key = after === ':' || (typed && after === '?' && r.text(i + 2) === ':');
    if (key && inBraces && word !== 'default' && before !== '?' && (first || '{,;'.includes(before))) return 'property';
    if (JS_CONTROL.has(word)) return 'keyword.control';
    if (JS_STORAGE.has(word)) return 'storage';
    if (JS_CONSTANT.has(word)) return 'constant';
    if (word === 'this' || word === 'super') return 'variable.language';
    if (JS_KEYWORD.has(word)) return undefined;
    if (word === 'async' && (call || r.isWord(i + 1))) return 'storage';
    if (word === 'type' && typed && r.isWord(i + 1) && (first || before === 'export')) return 'storage';
    if ((word === 'from' && r.all[i + 1]?.kind === 'text') || (word === 'of' && r.text(r.inside[i] - 1) === 'for')) return 'keyword.control';
    if (TAKES_CLASS.has(before)) return 'class';
    if (typed && TS_TYPE.has(word) && !call) return 'type';
    if (r.isParameter(word)) return 'parameter';
    if (call || before === 'function' || (before === '*' && r.text(i - 2) === 'function')) return 'function';
    const value = r.text(i + 2) === 'async' ? i + 3 : i + 2;
    if (after === '=' && (r.text(value) === 'function' || r.text(value + 1) === '=>' || (r.text(value) === '(' && body(r, r.end(value)) >= 0))) return 'function';
    if (CAPITALS.test(word)) return 'constant';
    return CAPITAL.test(word) ? 'class' : undefined;
  };
  return { word, open };
};

const PY_CONTROL = words('if elif else for while break continue return pass try except finally raise with yield import from as assert await');
const PY_STORAGE = words('def class lambda global nonlocal async');
const PY_KEYWORD = words('and or not is in del');
const PY_TYPE = words('int float str bool list dict set tuple bytes bytearray complex frozenset object type');
const python: Classify = (r, i, word, before, after) => {
  if (word === 'def' && r.text(i + 2) === '(') {
    const names = r.parts(i + 2).map(([at, next]) => (r.isWord(at) ? at : next)).filter((at) => r.isWord(at) && !['self', 'cls'].includes(r.text(at)));
    let head = i;
    while (head > 0 && !r.all[head].first) head--;
    r.declare(names, r.end(i + 2), r.all.length, r.all[head].column);
  } else if (word === 'lambda') {
    let colon = i + 1;
    while (colon < r.all.length && !(r.text(colon) === ':' && r.inside[colon] === r.inside[i])) colon++;
    const names: number[] = [];
    for (let at = i + 1; at < colon; at++) if (r.isWord(at) && ['lambda', ',', '*', '**'].includes(r.text(at - 1))) names.push(at);
    r.declare(names, i, r.expressionEnd(colon + 1));
  }
  if (r.known.has(i)) return r.known.get(i);
  const call = after === '(';
  if (before === '.') return call ? 'function' : CAPITALS.test(word) ? 'constant' : 'property';
  if (PY_CONTROL.has(word)) return 'keyword.control';
  if (PY_STORAGE.has(word)) return 'storage';
  if (PY_KEYWORD.has(word)) return undefined;
  if (word === 'True' || word === 'False' || word === 'None') return 'constant';
  if (word === 'self' || word === 'cls') return 'variable.language';
  if (before === 'class') return 'class';
  if (before === 'def' || (before === '@' && r.all[i - 1].first)) return 'function';
  if (after === '=' && r.text(r.inside[i]) === '(' && '(,'.includes(before)) return 'parameter';
  if (r.isParameter(word)) return 'parameter';
  if (PY_TYPE.has(word) && after !== '=') return 'type';
  if (CAPITALS.test(word)) return 'constant';
  if (CAPITAL.test(word)) return 'class';
  // The grammar paints every built-in name as a keyword, also when it is a plain variable.
  return call ? 'function' : 'variable';
};

const GO_CONTROL = words('if else for range return switch case default break continue go defer select fallthrough goto import package');
const GO_STORAGE = words('func var const type struct interface map chan');
const GO_TYPE = words('bool byte complex64 complex128 error float32 float64 int int8 int16 int32 int64 rune string uint uint8 uint16 uint32 uint64 uintptr any');
const GO_CONSTANT = words('true false nil iota');
const go = (all: Lexeme[]): Classify => {
  const types = new Set<string>();
  const packages = new Set<string>();
  let importing = false;
  all.forEach(({ kind, text, first }, i) => {
    if (kind === 'word') {
      importing = text === 'import' || (importing && !first);
      if (all[i - 1]?.text === 'type') types.add(text);
    } else if (importing && kind === 'text') packages.add(text.replace(/["`]/g, '').split('/').at(-1)!);
  });
  const names = (r: Reader, open: number) => {
    const parts = r.parts(open);
    // `(a, b int)` names values, `(int, error)` only lists types.
    const named = parts.some(([at, next]) => r.isWord(at) && next !== undefined && r.text(next) !== '.');
    return named ? parts.map(([at]) => at).filter(r.isWord) : [];
  };
  return (r, i, word, before, after) => {
    if (word === 'func') {
      const lists: number[] = [];
      let at = i + 1;
      while (at < r.all.length && (!r.all[at].first || r.inside[at] !== r.inside[i])) {
        const text = r.text(at);
        if (text === '{' && !['interface', 'struct'].includes(r.text(at - 1))) break;
        if (text === ',' || text === '=' || text === ';') break;
        if (text === '(') lists.push(at);
        at = r.pair[at] > at ? r.pair[at] + 1 : at + 1;
      }
      if (r.text(at) === '{') r.declare(lists.flatMap((open) => names(r, open)), i, r.end(at));
    }
    if (r.known.has(i)) return r.known.get(i);
    const call = after === '(';
    const home = r.inside[i];
    if (before === '.') return call ? 'function' : packages.has(r.text(i - 2)) && CAPITAL.test(word) ? 'class' : 'property';
    if (GO_CONTROL.has(word)) return 'keyword.control';
    if (GO_STORAGE.has(word)) return 'storage';
    if (GO_CONSTANT.has(word)) return 'constant';
    if (GO_TYPE.has(word)) return 'type';
    if (before === 'func' || (before === ')' && r.text(r.pair[i - 1] - 1) === 'func' && call)) return 'function';
    const starts = r.all[i].first || '{,;'.includes(before);
    if (r.text(home) === '{' && starts && (after === ':' || r.text(home - 1) === 'struct')) return 'property';
    if (types.has(word)) return 'class';
    if (after === '.' && packages.has(word)) return 'namespace';
    if (r.isParameter(word)) return 'parameter';
    return call ? 'function' : undefined;
  };
};

const CPP_CONTROL = words('if else for while do switch case default break continue return goto try catch throw');
const CPP_STORAGE = words('const static constexpr virtual override final public private protected class struct enum typedef typename template namespace using inline extern explicit friend mutable volatile operator');
const CPP_TYPE = words('int float double char bool void long short unsigned signed auto size_t wchar_t int8 int16 int32 int64 uint8 uint16 uint32 uint64');
const CPP_LIBRARY = words('string vector map set pair array queue stack list deque tuple unordered_map unordered_set ostream istream stringstream function');
const CPP_KEYWORD = words('new delete sizeof this and or not');
const UNREAL = /^[UAFTESI][A-Z][a-z]/;
const cpp: Classify = (r, i, word, before, after) => {
  const list = after === '(' && !CPP_CONTROL.has(word) ? i + 1 : after === ']' && r.text(i + 2) === '(' ? i + 2 : -1;
  if (list >= 0) {
    let at = r.end(list) + 1;
    while (['const', 'override', 'noexcept', 'mutable'].includes(r.text(at))) at++;
    if (r.text(at) === ':') while (at < r.all.length && r.text(at) !== '{' && r.text(at) !== ';') at++;
    const typed = CPP_TYPE.has(before) || CPP_LIBRARY.has(before) || CAPITAL.test(before) || '*&>'.includes(before || ' ');
    if (r.text(at) === '{' || (r.text(at) === ';' && typed && r.inside[i] < 0)) {
      const names = r.parts(list).flatMap((part) => {
        const stop = part.findIndex((n) => r.text(n) === '=' || r.text(n) === '[');
        const name = part.slice(0, stop < 0 ? undefined : stop).at(-1)!;
        return part.indexOf(name) > 0 && r.isWord(name) && r.text(name - 1) !== '::' && !CPP_TYPE.has(r.text(name)) ? [name] : [];
      });
      r.declare(names, list, r.text(at) === '{' ? r.end(at) : r.end(list));
    }
  }
  if (r.known.has(i)) return r.known.get(i);
  const call = after === '(';
  if (before === '.' || before === '->') return call ? 'function' : 'property';
  if (CPP_CONTROL.has(word)) return 'keyword.control';
  if (CPP_STORAGE.has(word)) return 'storage';
  if (CPP_TYPE.has(word)) return 'type';
  if (word === 'true' || word === 'false' || word === 'nullptr' || word === 'NULL') return 'constant';
  if (word === 'this') return 'variable.language';
  if (CPP_KEYWORD.has(word)) return undefined;
  if (['class', 'struct', 'enum', 'new', 'public'].includes(before)) return 'class';
  if (after === '::') return CAPITAL.test(word) ? 'class' : 'namespace';
  if (before === 'namespace') return 'namespace';
  if (r.isParameter(word)) return 'parameter';
  if (UNREAL.test(word) || (CPP_LIBRARY.has(word) && (before === '::' || r.isWord(i + 1) || after === '<'))) return 'class';
  if (call) return 'function';
  if (CAPITALS.test(word)) return 'constant';
  // Unreal names its variables with a capital too, so only a capital word in front of a name is a type.
  const pointer = (after === '*' || after === '&') && r.isWord(i + 2) && (r.all[i].first || '(,;{}<'.includes(before || ' ') || before === 'const');
  return CAPITAL.test(word) && (r.isWord(i + 1) || pointer || after === '<') ? 'class' : undefined;
};

const css: Classify = (_, __, word, ___, after) => (word.startsWith('--') ? 'variable' : after === '(' && word !== 'and' && word !== 'or' && word !== 'not' ? 'function' : undefined);

const RULES: Record<Code, (all: Lexeme[]) => Rules> = {
  js: () => script(false),
  ts: () => script(true),
  python: () => ({ word: python }),
  go: (all) => ({ word: go(all) }),
  cpp: () => ({ word: cpp }),
  css: () => ({ word: css }),
};

const EMBEDDED = /<!--[^]*?(?:-->|$)|<(script|style)\b[^>]*>([^]*?)(?:<\/\1\s*>|$)/gi;
export const CODES: Record<string, Code> = { javascript: 'js', typescript: 'ts', python: 'python', go: 'go', cpp: 'cpp', css: 'css' };
export const TOKEN_LANGUAGES = [...Object.keys(CODES), 'html'];

/** Every name that has a meaning the grammar does not show, in reading order. */
export function namedTokens(language: string, source: string, base = 0): NamedToken[] {
  if (language === 'html') {
    return [...source.matchAll(EMBEDDED)].flatMap(({ 0: whole, 1: tag, 2: inner, index }) =>
      inner ? namedTokens(tag.toLowerCase() === 'style' ? 'css' : 'javascript', inner, base + index + whole.indexOf('>') + 1) : []
    );
  }
  const code = CODES[language];
  if (!code) return [];
  const all = lex(source, code, base);
  const reader = new Reader(all);
  const { word, open } = RULES[code](all);
  const out: NamedToken[] = [];
  all.forEach(({ kind, text, at }, i) => {
    reader.leave(i);
    if (kind === 'mark' && text === '(') open?.(reader, i);
    if (kind !== 'word') return;
    const type = word(reader, i, text, reader.text(i - 1), reader.text(i + 1));
    if (type) out.push({ start: at, length: text.length, type });
  });
  return out;
}

/** Five numbers per token, each relative to the token before, as Monaco expects them. */
export function encodeTokens(source: string, tokens: NamedToken[]): Uint32Array {
  const data = new Uint32Array(tokens.length * 5);
  let line = 0;
  let lineStart = 0;
  let newline = source.indexOf('\n');
  let lastLine = 0;
  let lastColumn = 0;
  tokens.forEach(({ start, length, type }, i) => {
    while (newline >= 0 && newline < start) {
      line++;
      lineStart = newline + 1;
      newline = source.indexOf('\n', lineStart);
    }
    const column = start - lineStart;
    data.set([line - lastLine, line === lastLine ? column - lastColumn : column, length, TOKEN_TYPES.indexOf(type), 0], i * 5);
    lastLine = line;
    lastColumn = column;
  });
  return data;
}
