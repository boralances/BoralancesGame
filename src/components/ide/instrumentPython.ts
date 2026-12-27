export interface InstrumentedPython {
  code: string;
  /** Line of the original for each line of `code`. Both count from 1, so entry 0 is unused. */
  lines: number[];
  /** Names the program itself gives a value, in the order they appear. */
  names: string[];
  /** The name the recorder has in this program. */
  recorder: string;
}

type Kind = 'name' | 'number' | 'string' | 'op';
interface Token {
  kind: Kind;
  text: string;
  start: number;
  end: number;
  /** Open brackets around the token. An opening bracket counts as outside itself. */
  depth: number;
}
interface Logical {
  indent: number;
  tokens: Token[];
}
interface Statement {
  tokens: Token[];
  line: number;
  /** Set for statements that own a block. */
  head?: { keyword: string; colon: Token; body: Statement[] };
}
interface Scope {
  kind: 'module' | 'function' | 'class';
  names: string[];
  globals: string[];
  nonlocals: string[];
  parent?: Scope;
}

const BLOCKS = new Set(['if', 'elif', 'else', 'while', 'for', 'try', 'except', 'finally', 'with', 'def', 'class', 'async']);
const FOLLOWERS = new Set(['elif', 'else', 'except', 'finally']);
const OPERATORS = /^(?:\*\*=|\/\/=|>>=|<<=|\.\.\.|:=|==|!=|<=|>=|->|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|@=|\*\*|\/\/|<<|>>|[-+*/%@&|^~<>()[\]{},:.;=])/;
const NAME = /^[\p{L}_][\p{L}\p{N}_]*/u;
const STRING = /^(?:[rbfu]{0,2})(?:"""(?:\\[^]|[^\\])*?"""|'''(?:\\[^]|[^\\])*?'''|"(?:\\[^]|[^"\\\n])*"|'(?:\\[^]|[^'\\\n])*')/i;
const MAX_NAMES = 40;

/** Splits the program into logical lines, or returns null when the text is not Python it understands. */
function readLines(code: string): Logical[] | null {
  const lines: Logical[] = [];
  let at = 0;
  let depth = 0;
  let current: Logical | null = null;
  while (at < code.length) {
    if (!current) {
      const space = /^[ \t\f]*/.exec(code.slice(at, at + 400))![0];
      let indent = 0;
      for (const char of space) indent = char === '\t' ? indent - (indent % 8) + 8 : indent + 1;
      current = { indent, tokens: [] };
      at += space.length;
      continue;
    }
    const char = code[at];
    if (char === '\n') {
      at++;
      if (depth) continue;
      if (current.tokens.length) lines.push(current);
      current = null;
    } else if (char === ' ' || char === '\t' || char === '\r' || char === '\f') at++;
    else if (char === '#') while (at < code.length && code[at] !== '\n') at++;
    else if (char === '\\' && /^\\\r?\n/.test(code.slice(at, at + 3))) at = code.indexOf('\n', at) + 1;
    else {
      // Long enough for any name or number. Strings look at everything that is left.
      const near = code.slice(at, at + 300);
      let kind: Kind = 'op';
      let text = /^[rbfu]{0,2}["']/i.test(near) ? STRING.exec(code.slice(at))?.[0] : undefined;
      if (text) kind = 'string';
      else if ((text = NAME.exec(near)?.[0])) kind = 'name';
      else if ((text = /^(?:\d|\.\d)(?:[eE][-+]?\d|[\w.])*/.exec(near)?.[0])) kind = 'number';
      else text = OPERATORS.exec(near)?.[0];
      if (!text) return null;
      if (kind === 'op' && ')]}'.includes(text) && --depth < 0) return null;
      current.tokens.push({ kind, text, start: at, end: at + text.length, depth });
      if (kind === 'op' && '([{'.includes(text)) depth++;
      at += text.length;
    }
  }
  if (depth) return null;
  if (current?.tokens.length) lines.push(current);
  return lines;
}

const isOp = (token: Token | undefined, text: string) => token?.kind === 'op' && token.text === text;
const isWord = (token: Token | undefined, text: string) => token?.kind === 'name' && token.text === text;

/** The colon that ends the header of a block. Colons of lambdas do not count. */
function headerColon(tokens: Token[]): number {
  let lambdas = 0;
  for (const [i, token] of tokens.entries()) {
    if (token.depth) continue;
    if (isWord(token, 'lambda')) lambdas++;
    else if (isOp(token, ':') && lambdas-- === 0) return i;
  }
  return -1;
}

function splitSimple(tokens: Token[]): Token[][] {
  const parts: Token[][] = [[]];
  for (const token of tokens) {
    if (!token.depth && isOp(token, ';')) parts.push([]);
    else parts.at(-1)!.push(token);
  }
  return parts.filter((part) => part.length);
}

/** Names in an assignment target such as `a`, `(a, *b)` or `[a, b]`. `a.b` and `a[i]` give no name a value. */
function targetNames(tokens: Token[], into: string[]) {
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const before = tokens[i - 1];
    const isTail = before && (before.kind !== 'op' || ')]}'.includes(before.text));
    if (token.kind === 'op' && '(['.includes(token.text) && isTail) {
      // A call or an index: skip to the bracket that closes it.
      while (++i < tokens.length && tokens[i].depth > token.depth);
    } else if (token.kind === 'name' && !isOp(before, '.')) {
      const after = tokens[i + 1];
      if (!isOp(after, '.') && !isOp(after, '[') && !isOp(after, '(')) into.push(token.text);
    }
  }
}

function parameterNames(tokens: Token[], into: string[]) {
  const open = tokens.findIndex((token) => isOp(token, '('));
  let expects = true;
  for (const token of tokens.slice(open + 1)) {
    if (token.depth < 1) break;
    if (token.depth > 1) continue;
    if (isOp(token, ',')) expects = true;
    else if (token.kind === 'name' && expects) {
      into.push(token.text);
      expects = false;
    } else if (!isOp(token, '*') && !isOp(token, '**') && !isOp(token, ')')) expects = false;
  }
}

/** Adds the names one statement gives a value to, without looking into the block it owns. */
function assignedNames({ tokens, head }: Statement, scope: Scope) {
  const { names } = scope;
  const first = isWord(tokens[0], 'async') ? tokens[1] : tokens[0];
  const word = first?.kind === 'name' ? first.text : '';
  for (const [i, token] of tokens.entries()) if (isOp(token, ':=') && tokens[i - 1].kind === 'name') names.push(tokens[i - 1].text);
  if (word === 'global' || word === 'nonlocal') {
    const list = word === 'global' ? scope.globals : scope.nonlocals;
    for (const token of tokens.slice(1)) if (token.kind === 'name') list.push(token.text);
  } else if (word === 'import' || word === 'from') {
    const from = word === 'from' ? tokens.findIndex((token) => isWord(token, 'import')) : 0;
    let fresh = true;
    for (let i = from + 1; i < tokens.length; i++) {
      const token = tokens[i];
      if (isOp(token, ',')) fresh = true;
      else if (isWord(token, 'as')) {
        names.pop();
        names.push(tokens[++i].text);
      } else if (token.kind === 'name' && fresh) {
        names.push(token.text);
        fresh = false;
      }
    }
  } else if (head) {
    if (word === 'def' || word === 'class') names.push(tokens[tokens.indexOf(first) + 1].text);
    else if (word === 'for') {
      const from = tokens.indexOf(first) + 1;
      targetNames(tokens.slice(from, tokens.findIndex((token) => !token.depth && isWord(token, 'in'))), names);
    } else if (word === 'with' || word === 'except') {
      for (const [i, token] of tokens.entries()) {
        if (!isWord(token, 'as')) continue;
        let end = i + 1;
        while (end < tokens.length && !(tokens[end].depth === token.depth && (isOp(tokens[end], ',') || isOp(tokens[end], ':'))) && tokens[end].depth >= token.depth) end++;
        targetNames(tokens.slice(i + 1, end), names);
      }
    }
  } else {
    let end = tokens.findLastIndex((token) => !token.depth && isOp(token, '='));
    const change = tokens.findIndex((token) => !token.depth && token.kind === 'op' && /^[^=!<>:]+=$/.test(token.text));
    const note = tokens.findIndex((token) => !token.depth && isOp(token, ':'));
    if (end < 0) end = change;
    if (note >= 0 && word !== 'lambda') end = end < 0 ? note : Math.min(end, note);
    if (end < 0) return;
    let from = 0;
    for (let i = 0; i <= end; i++) {
      if (i < end && (tokens[i].depth || !isOp(tokens[i], '='))) continue;
      targetNames(tokens.slice(from, i), names);
      from = i + 1;
    }
  }
}

/**
 * Adds calls to the recorder in front of every statement of a Python program. The result has more lines than the
 * original, so `lines` leads back. Returns null when the program cannot be read, and then it runs unchanged.
 */
export function instrumentPython(source: string): InstrumentedPython | null {
  const code = source.replace(/\r\n?/g, '\n');
  const logical = readLines(code);
  if (!logical) return null;
  if (!logical.length) return { code: '\n', lines: [0, 1], names: [], recorder: '_kc' };

  let mark = '';
  while (code.includes('_kc' + mark)) mark += '_';
  const rec = '_kc' + mark;
  const own = rec + 'f';

  const starts = [0];
  for (let i = code.indexOf('\n'); i >= 0; i = code.indexOf('\n', i + 1)) starts.push(i + 1);
  const lineAt = (offset: number) => {
    let low = 0;
    let high = starts.length;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (starts[middle] <= offset) low = middle;
      else high = middle;
    }
    return low + 1;
  };

  let next = 0;
  /** Reads statements until the indentation goes back. Returns null when a block has no body. */
  function readBlock(indent: number): Statement[] | null {
    const list: Statement[] = [];
    while (next < logical!.length && logical![next].indent === indent) {
      const { tokens } = logical![next++];
      const line = lineAt(tokens[0].start);
      if (tokens[0].kind !== 'name' || !BLOCKS.has(tokens[0].text)) {
        for (const part of splitSimple(tokens)) list.push({ tokens: part, line: lineAt(part[0].start) });
        continue;
      }
      const at = headerColon(tokens);
      if (at < 0) return null;
      const keyword = tokens[0].text === 'async' ? tokens[1].text : tokens[0].text;
      let body: Statement[] | null;
      if (at < tokens.length - 1) body = splitSimple(tokens.slice(at + 1)).map((part) => ({ tokens: part, line: lineAt(part[0].start) }));
      else body = next < logical!.length && logical![next].indent > indent ? readBlock(logical![next].indent) : null;
      if (!body?.length) return null;
      list.push({ tokens: tokens.slice(0, at + 1), line, head: { keyword, colon: tokens[at], body } });
    }
    return next < logical!.length && logical![next].indent > indent ? null : list;
  }
  const program = readBlock(logical[0].indent);
  if (!program || next < logical.length) return null;

  const output: string[] = [];
  const lines = [0];
  function put(depth: number, text: string, line: number, fixed = false) {
    for (const [i, row] of text.split('\n').entries()) {
      // Later rows stand inside brackets or a string, where spaces may matter.
      output.push(i ? row : ' '.repeat(depth) + row);
      lines.push(fixed ? line : line + i);
    }
  }
  const textOf = (tokens: Token[]) => code.slice(tokens[0].start, tokens.at(-1)!.end);

  function collect(list: Statement[], scope: Scope) {
    for (const item of list) {
      assignedNames(item, scope);
      if (item.head && item.head.keyword !== 'def' && item.head.keyword !== 'class') collect(item.head.body, scope);
    }
  }
  const clean = (scope: Scope, without: string[] = []) =>
    [...new Set(scope.names)].filter((name) => !scope.globals.includes(name) && !scope.nonlocals.includes(name) && !without.includes(name));
  const readers = (names: string[]) => '(' + names.slice(0, MAX_NAMES).map((name) => `("${name}",lambda:${name}),`).join('') + ')';

  /** Names of the functions around this one that it does not have itself. */
  function around(scope: Scope): string[] {
    const found: string[] = [];
    const hidden = clean(scope).concat(scope.globals);
    for (let at = scope.parent; at; at = at.parent) {
      if (at.kind !== 'function') continue;
      found.push(...clean(at, [...hidden, ...found]));
      hidden.push(...at.globals);
    }
    return found;
  }

  const stop = (scope: Scope, line: number) =>
    scope.kind === 'class' ? `${rec}.c(${line},${own},locals())` : `${rec}.t(${line},${own})`;

  function writeFunction(statement: Statement, scope: Scope, depth: number) {
    const { tokens, head, line } = statement;
    const inside: Scope = { kind: 'function', names: [], globals: [], nonlocals: [], parent: scope };
    parameterNames(tokens, inside.names);
    collect(head!.body, inside);
    const name = tokens[tokens.findIndex((token) => isWord(token, 'def')) + 1].text;
    const owner = scope.kind === 'class' ? classNames.get(scope) + '.' : '';
    let body = head!.body;
    if (isDocstring(body[0])) {
      put(depth + 1, textOf(body[0].tokens), body[0].line);
      body = body.slice(1);
    }
    if (!body.length) return;
    put(depth + 1, `${own}=${rec}.f("${owner}${name}",${line},${readers(clean(inside))},${readers(around(inside))})`, line, true);
    put(depth + 1, 'try:', line);
    writeBlock(body, inside, depth + 2);
    const last = lines.at(-1)!;
    put(depth + 2, `${rec}.d(${own})`, last);
    put(depth + 1, 'finally:', last);
    put(depth + 2, `${rec}.x(${own})`, last);
  }
  const classNames = new Map<Scope, string>();
  const isDocstring = (statement: Statement) => !statement.head && statement.tokens.every((token) => token.kind === 'string');

  function writeBlock(list: Statement[], scope: Scope, depth: number) {
    let decorated = false;
    for (const statement of list) {
      const { tokens, head, line } = statement;
      const word = tokens[0].kind === 'name' ? tokens[0].text : '';
      const silent = FOLLOWERS.has(word) || ['while', 'try', 'global', 'nonlocal'].includes(word) || isDocstring(statement);
      if (!silent && !decorated) put(depth, stop(scope, line), line);
      // Nothing may stand between a decorator and the function it belongs to.
      decorated = isOp(tokens[0], '@');

      if (!head) {
        if (word === 'return' && scope.kind === 'function') {
          const value = tokens.length > 1 ? `${rec}.r(${own},(${textOf(tokens.slice(1))}))` : `${rec}.d(${own})`;
          put(depth, 'return ' + value, line);
        } else put(depth, textOf(tokens), line);
        continue;
      }

      const between = (from: number, to = tokens.length - 1) => code.slice(tokens[from].start, tokens[to - 1].end);
      if (word === 'while' || word === 'elif') put(depth, `${word} ${stop(scope, line)}or(${between(1)}):`, line);
      else if (word === 'for' && scope.kind !== 'class') {
        const at = tokens.findIndex((token) => !token.depth && isWord(token, 'in'));
        put(depth, `${between(0, at + 1)} ${rec}.i(${line},${own},(${between(at + 1)})):`, line);
      } else put(depth, textOf(tokens), line);

      if (head.keyword === 'def') writeFunction(statement, scope, depth);
      else if (head.keyword === 'class') {
        const inside: Scope = { kind: 'class', names: [], globals: [], nonlocals: [], parent: scope };
        classNames.set(inside, tokens[1].text);
        collect(head.body, inside);
        writeBlock(head.body, inside, depth + 1);
      } else writeBlock(head.body, scope, depth + 1);
    }
  }

  const module: Scope = { kind: 'module', names: [], globals: [], nonlocals: [] };
  collect(program, module);
  collectGlobals(program, module);
  put(0, `${own}=${rec}.main`, 1);
  writeBlock(program, module, 0);
  return { code: output.join('\n') + '\n', lines, names: [...new Set(module.names)], recorder: rec };
}

/** `global x` inside a function can create a name the program's own lines never mention. */
function collectGlobals(list: Statement[], module: Scope) {
  for (const { tokens, head } of list) {
    if (isWord(tokens[0], 'global')) for (const token of tokens.slice(1)) if (token.kind === 'name') module.names.push(token.text);
    if (head) collectGlobals(head.body, module);
  }
}
