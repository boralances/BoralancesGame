import type { Runtime } from './codeRunner';

/** Lines and columns count from 1. `endColumn` is exclusive, as in Monaco. */
export interface Diagnostic {
  line: number;
  column: number;
  endColumn?: number;
  message: string;
  /** One plain sentence. Empty when there is nothing useful to add to the message. */
  hint: string;
}

export interface Explanation {
  message: string;
  hint: string;
}

/** A place as the engine printed it, before it is checked against the user's code. */
interface Place {
  line: number;
  column?: number;
  endColumn?: number;
}

interface Parsed {
  message: string;
  /** Innermost first. */
  places: Place[];
  /** The engine stopped while reading the code, so an error past the end means something is unclosed. */
  syntax: boolean;
}

const UNCLOSED = 'The code ends before a bracket, brace or quote is closed.';

/** First match wins, so specific wording comes before the general error type. */
const HINTS: Record<'any' | 'python' | 'go' | 'cpp' | 'js', [RegExp, string][]> = {
  any: [
    [/Time limit reached/, 'The program never finished, so look for a loop whose condition never becomes false.'],
    [/Maximum call stack|maximum recursion depth/i, 'A function keeps calling itself, so give it a case that returns without another call.'],
  ],
  python: [
    [/^IndentationError: unexpected indent/, 'This line is indented further than the block it belongs to.'],
    [/^IndentationError/, 'Lines in the same block need the same indentation.'],
    [/^SyntaxError: 'return' outside/, 'A return line only works inside a def block, so check its indentation.'],
    [/^SyntaxError/, 'Python could not read this line: check for a missing colon, bracket or quote here or just above, and indent the body of a block.'],
    [/^NameError/, 'This name has no value yet: check its spelling and that it is set before this line.'],
    [/^TypeError: unsupported types/, 'These two types cannot be combined, so convert one first with str(), int() or float().'],
    [/^TypeError: .*positional argument/, 'The call passes a different number of values than the function has parameters.'],
    [/^TypeError/, 'This value has the wrong type for what the line does with it.'],
    [/^ZeroDivisionError/, 'The line divides by zero, so check the divisor first.'],
    [/^IndexError/, 'The list or string is shorter than this index: the first item is 0 and the last is len - 1.'],
    [/^KeyError/, 'The dictionary has no entry with this key.'],
    [/^ValueError/, 'The type is right but the value cannot be used here, such as text that is not a number.'],
    [/^AttributeError/, 'This kind of value has no method or field with that name.'],
    [/^ImportError/, 'This Python runs in the browser and includes only a small set of modules.'],
    [/^AssertionError/, 'The condition after assert was false.'],
    [/^MemoryError/, 'The program asked for more memory than the browser runtime allows.'],
    [/^EOFError/, 'The program asked for more input than it was given.'],
  ],
  go: [
    [/string literal not terminated/, 'A text value is missing its closing quote.'],
    [/found 'EOF'/, UNCLOSED],
    [/expected declaration/, 'Only declarations can stand outside a function, so look for an extra closing brace above.'],
    [/undefined: fmt\b/, 'Start the file with package main and import "fmt" before using it.'],
    [/undefined:/, 'This name does not exist: check its spelling and that it is declared.'],
    [/has no symbol/, 'The package has no function with that name, and exported Go names start with a capital letter.'],
    [/no new variables/, 'The variable already exists, so assign to it with = instead of :=.'],
    [/not enough arguments|too many arguments/, 'The call passes a different number of values than the function has parameters.'],
    [/mismatched types|cannot (convert|use)/, 'The types do not match, and Go never converts them for you.'],
    [/unable to find source/, 'Only the Go standard library is available here.'],
    [/divide by zero/, 'The program divided by zero, so check the divisor first.'],
    [/out of range/, 'The index is outside the slice: the first item is 0 and the last is len - 1.'],
    [/nil map/, 'Create the map with make before writing to it.'],
    [/nil pointer/, 'The pointer does not point at a value yet.'],
    [/expected /, 'Go could not read this line: check for a missing brace, bracket or value here or just above.'],
  ],
  cpp: [
    [/but end of input found|end of the code/, UNCLOSED],
    [/type (string|vector|map|set|auto)\w* is not defined/, 'This browser C++ is a subset without that type, so use int, double, char and arrays.'],
    [/type .* is not defined/, 'This type is unknown: check its spelling and that it is declared above.'],
    [/variable (cout|cin|endl) does not exist/, 'Add #include <iostream> at the top, then write std:: before the name or add using namespace std;.'],
    [/variable .* does not exist/, 'This name does not exist here: check its spelling and that it is declared above.'],
    [/main is not defined/, 'A C++ program starts in int main(), so add that function.'],
    [/overflow of (-?Infinity|NaN)/, 'The line divides by zero, so check the divisor first.'],
    [/overflow of/, 'The result does not fit in this number type.'],
    [/index out of bound/, 'The index is outside the array: the first item is 0 and the last is size - 1.'],
    [/cannot find library/, 'Only a few standard headers such as iostream, cmath and iomanip are available here.'],
    [/no method .* accepts/, 'The call does not match the parameters of the function.'],
    [/cast failed/, 'This value cannot be stored in a variable of that type.'],
    [/dereference/, 'The pointer does not point at a value yet.'],
    [/Exit status/, 'main returned a number other than 0, which tells the system that the program failed.'],
    [/^Unexpected/, 'C++ could not read this line: check for a missing semicolon, bracket or quote here or just above.'],
  ],
  js: [
    [/end of input|^SyntaxError: Unterminated template/, UNCLOSED],
    [/Unexpected token '}'/, 'This closing brace has no opening brace, so delete it or add the missing one above.'],
    [/Invalid or unexpected token|Unterminated string/, 'A text value may be missing its closing quote, or there is a stray character.'],
    [/already been declared/, 'This name is declared twice in the same block, so rename one or assign without let or const.'],
    [/missing \) after argument/, 'The call is missing its closing bracket, or a comma between two values.'],
    [/^SyntaxError.*JSON/, 'The text given to JSON.parse is not valid JSON.'],
    [/^SyntaxError/, 'JavaScript could not read this line: check for a missing bracket, quote, comma or value here or just above.'],
    [/before initialization/, 'The line uses a let or const name before the line that declares it.'],
    [/^ReferenceError/, 'This name does not exist here: check its spelling, capital letters and that it is declared.'],
    [/Assignment to constant/, 'A const name cannot be reassigned, so declare it with let.'],
    [/of (undefined|null)\b/, 'The value before the dot is empty, so check where it is set.'],
    [/is not a function/, 'The value before the brackets is not a function: check its spelling.'],
    [/is not iterable/, 'This value cannot be looped over or spread.'],
    [/^RangeError/, 'A number is outside the range this operation accepts.'],
  ],
};

const family = (lang: Runtime) => (lang === 'typescript' || lang === 'javascript' ? 'js' : lang);

function hintFor(lang: Runtime, message: string): string {
  return [...HINTS.any, ...HINTS[family(lang)]].find(([pattern]) => pattern.test(message))?.[1] ?? '';
}

function parsePython(text: string): Parsed | undefined {
  const trace = text.slice(Math.max(0, text.lastIndexOf('Traceback (most recent call last):')));
  if (!trace.startsWith('Traceback')) return undefined;
  const frame = /^ {2}File "<stdin>", line (\d+)(, in .*)?$/gm;
  const frames = [...trace.matchAll(frame)];
  const reason = trace
    .split('\n')
    .slice(1)
    .filter((row) => row.trim() && row !== '…' && !/^ {2}File "|, line \d+, in \S+$/.test(row));
  const message = reason.join('\n').trim().replace(/:$/, '');
  return {
    message,
    places: frames.map((match) => ({ line: Number(match[1]) })).reverse(),
    // The parser prints no "in <module>" part because nothing has run yet.
    syntax: /^(SyntaxError|IndentationError)/.test(message) && !frames.at(-1)?.[2],
  };
}

function parseGo(text: string): Parsed | undefined {
  const last = [...text.matchAll(/^Error: (.*)$/gm)].at(-1);
  if (!last) return undefined;
  const reason = last[1].replace(/^panic: (?=\d+:\d+:)/, '');
  const place = /^(_\.go:)?(\d+):(\d+): (.*)$/.exec(reason);
  if (place) {
    const [, parser, line, column, message] = place;
    return {
      message: message.replace(/ \(and \d+ more errors?\)$/, ''),
      places: [{ line: Number(line), column: Number(column) }],
      syntax: Boolean(parser),
    };
  }
  // Yaegi gives a running panic the position of the first statement in the function, not of the
  // statement that failed. Only the function name can be trusted.
  const inside = /^\d+:\d+: panic: main\.(\w+)\(/m.exec(text)?.[1];
  return { message: reason + (inside ? ` (inside func ${inside})` : ''), places: [], syntax: false };
}

function parseCpp(text: string): Parsed | undefined {
  const failure = text.lastIndexOf('Parsing Failure:');
  if (failure >= 0) {
    const report = text.slice(failure);
    const place = /line (\d+) \(column (\d+)\)/.exec(report);
    const found = /but (.+) found\.\s*$/.exec(report)?.[1] ?? 'text';
    const semicolon = report.slice(0, report.lastIndexOf(' but ')).includes('";"');
    const message = found === 'end of input' ? 'Unexpected end of the code' : `Unexpected ${found === '"\\n"' ? 'end of line' : found}`;
    return {
      message: message + (semicolon && found !== 'end of input' ? ', a semicolon may be missing before it' : ''),
      places: place ? [{ line: Number(place[1]), column: Number(place[2]) }] : [],
      syntax: true,
    };
  }
  const last = [...text.matchAll(/^Error: (?:(\d+):(\d+)|<position unavailable>) (.*)$/gm)].at(-1);
  if (!last) return undefined;
  return {
    message: last[3].trim().replace(/^overflow of -?(Infinity|NaN)\(.*\)$/, (all) => `${all}: division by zero`),
    places: last[1] ? [{ line: Number(last[1]), column: Number(last[2]) }] : [],
    syntax: false,
  };
}

function parseScript(text: string): Parsed | undefined {
  const rows = text.trimEnd().split('\n');
  let first = rows.length;
  while (first > 0 && /^ {4}at |^…$/.test(rows[first - 1])) first--;
  let head = first - 1;
  while (head > 0 && !/^\w*(Error|Exception): |^\w*Error$/.test(rows[head])) head--;
  if (head < 0) return undefined;
  const places = rows.slice(first).flatMap((row) => {
    const at = /program:(\d+):(\d+)(?:-(\d+))?\)?$/.exec(row);
    return at ? [{ line: Number(at[1]), column: Number(at[2]), endColumn: at[3] ? Number(at[3]) : undefined }] : [];
  });
  const message = rows.slice(head, first).join('\n');
  // JSON.parse also throws a SyntaxError, but while the program runs: its frame is in brackets.
  return { message, places, syntax: /^ {4}at program:/.test(rows[first] ?? '') };
}

function parse(lang: Runtime, text: string): Parsed {
  const parsed =
    lang === 'python' ? parsePython(text) : lang === 'go' ? parseGo(text) : lang === 'cpp' ? parseCpp(text) : parseScript(text);
  return parsed ?? { message: text.trim().replace(/^(Error: )+/, ''), places: [], syntax: false };
}

/** What went wrong, for the error panel. Works for errors that have no position too. */
export function explainError(lang: Runtime, errorText: string): Explanation {
  const { message } = parse(lang, errorText);
  return { message, hint: hintFor(lang, message) };
}

/** From the first character of a line to its end, for engines that name only the line. */
function wholeLine(text: string) {
  const column = text.length - text.trimStart().length + 1;
  return { column, endColumn: Math.max(column + 1, text.trimEnd().length + 1) };
}

/**
 * Finds where an error is in the user's own code. `lineOffset` is the number of lines a harness put
 * above that code. The result is empty when the engine names no place inside it.
 */
export function parseDiagnostics(lang: Runtime, errorText: string, code: string, lineOffset = 0): Diagnostic[] {
  const { message, places, syntax } = parse(lang, errorText);
  const lines = code.split(/\r?\n/);
  const hint = hintFor(lang, message);

  for (const place of places) {
    const line = place.line - lineOffset;
    const text = lines[line - 1];
    if (text === undefined || line < 1) continue;
    // A blank line can only be where the parser ran out of code; the end of the code is shown instead.
    if (syntax && !text.trim() && !lines.slice(line - 1).some((row) => row.trim())) continue;
    return [{ line, ...range(lang, place, text, line, code), message, hint }];
  }

  const last = lines.findLastIndex((row) => row.trim());
  if (syntax && last >= 0 && places.some((place) => place.line - lineOffset > last + 1))
    return [{ line: last + 1, ...wholeLine(lines[last]), message: 'The code ends too early', hint: UNCLOSED }];
  return [];
}

function range(lang: Runtime, place: Place, text: string, line: number, code: string) {
  const { column, endColumn } = place;
  // Macros are expanded, and a Go file without a package line is wrapped, before columns are counted.
  const shifted =
    (lang === 'cpp' && [...code.matchAll(/^\s*#\s*define\s+(\w+)/gm)].some(([, name]) => text.includes(name))) ||
    (lang === 'go' && line === 1 && !/^\s*package\b/m.test(code));
  if (!column || shifted || column > text.length + 1) return wholeLine(text);
  // At the very end there is no character left to underline, so use the one before it.
  if (column > text.trimEnd().length) return { column: Math.max(1, text.trimEnd().length), endColumn: text.length + 1 };
  const word = /^(?:[\w$]+|.)/.exec(text.slice(column - 1))![0];
  return { column, endColumn: endColumn ?? column + word.length };
}

/**
 * Separates what the program printed from the engine's report. Yaegi writes the names of the crashed
 * functions into the output, so those lines move to the report.
 */
export function splitRunError(lang: Runtime, error: { message: string; stdout?: string }): { stdout: string; report: string } {
  const stdout = error.stdout ?? '';
  const report = error.message.slice(stdout.length).trimStart();
  if (lang !== 'go') return { stdout, report };
  const panics = stdout.match(/^\d+:\d+: panic: .*$/gm) ?? [];
  return { stdout: stdout.replace(/^\d+:\d+: panic: .*\n?/gm, ''), report: [...panics, report].join('\n') };
}
