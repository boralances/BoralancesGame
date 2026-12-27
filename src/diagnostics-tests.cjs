/** Run errors, lab results and IDE files. Run by project-tests.cjs, which registers the TS loader. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Worker: Thread } = require('node:worker_threads');
const ts = require('typescript');

const transpile = (file) =>
  ts.transpileModule(fs.readFileSync(path.join(__dirname, file), 'utf8'), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;

/** codeRunner.ts as shipped, with worker threads standing in for Web Workers. */
function loadRunner() {
  function threadMain() {
    const { workerData, parentPort } = require('node:worker_threads');
    const ctx = require('node:vm').createContext({
      WorkerGlobalScope: class {}, URL, TextDecoder, TextEncoder, Blob, Response, atob, btoa, DecompressionStream, setTimeout, clearTimeout,
      crypto: require('node:crypto').webcrypto, performance, console: { log() {}, warn() {}, error() {} },
      location: new URL(workerData), postMessage: (data) => parentPort.postMessage(data),
    });
    const source = decodeURIComponent(workerData.slice(workerData.indexOf(',') + 1));
    require('node:vm').runInContext('globalThis.self=globalThis;' + source, ctx);
    parentPort.on('message', (data) => ctx.onmessage({ data }));
  }
  class Worker {
    constructor(url) {
      this.thread = new Thread(`(${threadMain})()`, { eval: true, workerData: url });
      this.thread.on('message', (data) => this.onmessage({ data }));
      this.thread.on('error', (error) => this.onerror({ message: error.message, preventDefault() {} }));
    }
    postMessage(data) { this.thread.postMessage(data); }
    terminate() { this.thread.terminate(); }
  }
  const assets = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/keycraft-runtimes.js'), 'utf8'), assets);
  const unpacks = { count: 0 };
  class CountedStream extends DecompressionStream {
    constructor(format) { super(format); unpacks.count++; }
  }
  const api = {};
  vm.runInNewContext(transpile('lib/codeRunner.ts'), {
    exports: api, Worker, Blob, Response, URL, atob, setTimeout, clearTimeout, DecompressionStream: CountedStream,
    window: { keycraftWorkers: assets.keycraftWorkers, location: { protocol: 'file:' } },
  });
  return { execute: api.execute, unpacks };
}

const go = (body, top = '') => `package main\nimport "fmt"\n${top}func main(){\n${body}\n}`;
const cpp = (body, top = '') => `#include <iostream>\nusing namespace std;\n${top}int main(){\n${body}\nreturn 0;\n}`;

/** [language, broken program, line, column, message, hint]. A null line means the engine names no usable place. */
const LIVE = [
  ['python', 'x = 1\nif x == 1\n    print(x)', 2, 1, /SyntaxError/, /missing colon/],
  ['python', 'x=1\n  y=2', 2, 3, /IndentationError/, /indented further/],
  ['python', 'def a(n):\n    return n/0\n\nprint(1)\nprint(a(3))', 2, 5, /ZeroDivisionError/, /divides by zero/],
  ['python', 'print((1,2)', 1, 1, /ends too early/, /bracket/],
  ['python', 'def f(): return f()\nf()', 1, 1, /^RuntimeError: maximum recursion/, /calling itself/],
  ['python', 'print("Error: 9:9 x")\ninput()', 2, 1, /EOFError/, /more input/],
  ['go', go(' fmt.Println(foo)'), 4, 14, /undefined: foo/, /spelling/],
  ['go', go(' fmt.Println("abc)'), 4, 14, /not terminated$/, /closing quote/],
  ['go', 'package main\nfunc main() {\n x := 1\n', 3, 2, /EOF|expected/, /closed/],
  // Yaegi says 4:2 here, the first statement of main, although line 5 fails.
  ['go', go(' z := 0\n fmt.Println(1/z)'), null, null, /divide by zero \(inside func main\)/, /divided by zero/],
  ['cpp', cpp(' int x = 5\n cout << x;'), 5, 2, /semicolon/, /semicolon/],
  ['cpp', '#include <iostream>\nint main(){\n  std::cout << 1 << std::endl << zz;\n}', 3, 34, /zz does not exist/, /spelling/],
  ['cpp', '#include <iostream>\n/* two\nlines */\nint main(){\n std::cout << b;\n}', 5, 15, /b does not exist/, /spelling/],
  ['cpp', '#include <iostream>\n#define N 100000\nint main(){\n int a = N + b;\n}', 4, 2, /b does not exist/, /spelling/],
  ['cpp', 'int main(){\n int a[2];\n a[5]=1;\n return 0;}', 3, 2, /out of bound/, /outside the array/],
  ['cpp', 'int main(){\n return 3;}', null, null, /Exit status 3/, /other than 0/],
  ['cpp', 'int f(){}', null, null, /main is not defined/, /int main/],
  ['javascript', 'const o=null;\nfunction f(){\n  return o.x;\n}\nf();', 3, 12, /reading 'x'/, /before the dot/],
  ['javascript', 'console.log(1)\n}\nconsole.log(2)', 2, 1, /Unexpected token '}'/, /no opening brace/],
  ['javascript', 'JSON.parse("{a")', 1, 6, /JSON/, /not valid JSON/],
  ['javascript', 'throw "text"', null, null, /^text$/, /^$/],
  ['typescript', 'interface A{\n  x:number;\n}\nconst a:number = ;', 4, 18, /Expression expected/, /missing/],
  // The type lines vanish before the program runs, so this needs the source map.
  ['typescript', 'type T=string;\nfunction f(a:number){\n  throw new Error("boom "+a);\n}\nf(2)', 3, 9, /boom 2/, /^$/],
];

/** Recorded in Chromium. Node has no string timers, so the browser's syntax positions cannot be produced here. */
const RECORDED = [
  ["SyntaxError: Unexpected token ';'\n    at program:2:11", 'let a=1;\nconst b = ;\n', 2, 11, 12],
  ["SyntaxError: Identifier 'a' has already been declared\n    at program:2:5", 'let a=1;\nlet a=2;', 2, 5, 6],
  ['SyntaxError: Unexpected end of input\n    at program:2:11', 'function f(){\n return 1;', 2, 10, 11],
];

async function errors({ execute }) {
  const { parseDiagnostics, explainError, splitRunError } = require('./lib/diagnostics');
  const check = async ([lang, code, line, column, message, hint]) => {
    const error = await execute(lang, code).then(() => assert.fail(lang + ' should fail: ' + code), (e) => e);
    const { report } = splitRunError(lang, error);
    const [found, ...more] = parseDiagnostics(lang, report, code);
    assert.equal(more.length, 0);
    assert.deepEqual([found?.line ?? null, found?.column ?? null], [line, column], `${lang}: ${code}\n${report}`);
    const words = found ?? explainError(lang, report);
    assert.match(words.message, message);
    assert.match(words.hint, hint);
    if (found) assert(found.endColumn > found.column && found.endColumn <= code.split('\n')[line - 1].length + 1);
  };
  for (let i = 0; i < LIVE.length; i += 4) await Promise.all(LIVE.slice(i, i + 4).map(check));

  for (const [text, code, line, column, endColumn] of RECORDED) {
    const [found] = parseDiagnostics('javascript', text, code);
    assert.deepEqual([found.line, found.column, found.endColumn], [line, column, endColumn]);
  }
  assert.deepEqual(parseDiagnostics('javascript', 'SyntaxError: Invalid or unexpected token', 'x'), []);
  assert.deepEqual(parseDiagnostics('go', 'Time limit reached (12 seconds).', 'x'), []);
  assert.match(explainError('go', 'Time limit reached (12 seconds).').hint, /never finished/);
  console.log(LIVE.length + RECORDED.length + ' engine errors located and explained');
}

/** The lab's own functions. RunLab.tsx itself needs a browser. */
function lab() {
  const source = transpile('engines/coding/RunLab.tsx');
  const cut = (from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
  return vm.runInNewContext(
    `${cut('function makeProgram(', 'function assess(')}\n${cut('function readResults(', 'const duration')}\n({ makeProgram, readResults })`
  );
}

async function results({ execute }) {
  const { parseDiagnostics, splitRunError } = require('./lib/diagnostics');
  const { makeProgram, readResults } = lab();
  const mark = 'kc12x34:';
  const cases = [{ label: 'twice(2)', expected: 4 }, { label: 'twice(5)', expected: 10 }];
  const calls = cases.map((c) => c.label);
  const run = async (lang, code) => readResults(await execute(lang, makeProgram(lang, code, calls, mark), '', undefined, mark), mark, cases);
  // Each program prints numbers of its own, one of them without a line break.
  const chatty = {
    python: 'def twice(n):\n    print(99)\n    print("7", end="")\n    return n * 2\nprint("start")',
    go: 'func twice(n int) int {\n fmt.Println(99)\n fmt.Print("7")\n return n*2 }',
    cpp: 'int twice(int n){ cout << 99 << endl; cout << 7; return n*2; }',
    javascript: 'function twice(n){ console.log(99); return n*2 }\nconsole.log("start")',
    typescript: 'function twice(n:number):number{ console.log(99); return n*2 }',
  };
  for (const [lang, code] of Object.entries(chatty)) {
    const { cases: rows, stdout } = await run(lang, code);
    assert.deepEqual(Array.from(rows, (r) => r.actual), ['4', '10'], lang);
    assert(rows.every((r) => Number.isFinite(r.ms) && r.ms >= 0), lang + ' times');
    assert.equal(stdout.match(/99/g).length, 2, lang + ' output');
    assert(!stdout.includes(mark));
  }
  // Printing the answers and leaving early must not pass.
  const cheat = await run('javascript', 'const twice=()=>0;\nconsole.log("4\\n10");\nreturn;');
  assert(cheat.cases.every((r) => r.actual === undefined));
  const forged = await run('python', 'def twice(n):\n    print("R0 4")\n    print(n * 2)\n    return 0');
  assert.deepEqual(Array.from(forged.cases, (r) => r.actual), ['0', '0']);
  // Results still arrive when the program prints more than the output limit.
  const loud = await run('javascript', 'const twice=(n)=>{console.log("x".repeat(70000));return n*2}');
  assert.deepEqual(Array.from(loud.cases, (r) => r.actual), ['4', '10']);

  const fail = async (lang, code) => {
    const error = await execute(lang, makeProgram(lang, code, calls, mark), '', undefined, mark).then(() => assert.fail(code), (e) => e);
    const { report, stdout } = splitRunError(lang, error);
    return { at: parseDiagnostics(lang, report, code, lang === 'go' || lang === 'cpp' ? 2 : 0), stdout };
  };
  assert.equal((await fail('cpp', 'int twice(int n){\n return n*m;\n}')).at[0].line, 2);
  assert.equal((await fail('go', 'func twice(n int) int {\n return n*m\n}')).at[0].line, 2);
  // The test call fails, not the learner's code, so nothing is underlined.
  assert.deepEqual((await fail('python', 'def other(n):\n    return n')).at, []);
  const half = await fail('python', 'def twice(n):\n    if n > 3:\n        return n/0\n    return n*2');
  assert.equal(half.at[0].line, 3);
  assert.deepEqual(Array.from(readResults(half.stdout, mark, cases).cases, (r) => r.actual), ['4', undefined]);
  console.log('Lab results stay apart from printed output in 5 languages');
}

async function runner({ execute, unpacks }) {
  const before = unpacks.count;
  assert.equal(await execute('python', 'print(input())', 'hello'), 'hello\n');
  assert.equal(await execute('python', 'print("a", end="")'), 'a');
  assert.equal(unpacks.count, before, 'a runtime is unpacked once per page');
  console.log('Runtimes are unpacked once and Python reads standard input');
}

function workspace() {
  const file = require.resolve('./components/ide/workspace');
  const hadWindow = 'window' in globalThis;
  const previous = globalThis.window;
  const saved = new Map();
  globalThis.window = { localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k) } };
  try {
    const ide = require(file);
    const starters = {
      web: [ide.makeFile('web', 'index.html', 'H'), ide.makeFile('web', 'app.js', 'J')],
      python: [ide.makeFile('python', 'main.py', 'P')],
      go: [ide.makeFile('go', 'main.go', 'G')],
      cpp: [ide.makeFile('cpp', 'HeroActor.cpp', 'C')],
    };
    const names = (files, lang) => files[lang].map((f) => f.name);

    // A save from the previous release has no format number and may miss files.
    saved.set(ide.WORKSPACE_KEY, JSON.stringify({ web: [{ name: 'app.js', content: 'mine' }], python: [{ name: 'main.py', content: 'old' }] }));
    let files = ide.loadWorkspace(starters);
    assert.deepEqual(files.web.map((f) => f.content), ['H', 'mine']);
    assert.equal(files.python[0].content, 'old');

    // New, renamed and deleted files survive a reload.
    files.web = [ide.makeFile('web', 'page.html', 'x')];
    files.python.push(ide.makeFile('python', 'extra.py', 'e'));
    assert(ide.saveWorkspace(files));
    files = ide.loadWorkspace(starters);
    assert.deepEqual(names(files, 'web'), ['page.html']);
    assert.deepEqual(names(files, 'python'), ['main.py', 'extra.py']);
    assert.equal(files.web[0].monacoLang, 'html');

    assert.equal(ide.completeName('python', ' tool '), 'tool.py');
    assert.equal(ide.nameProblem('python', 'tool.py', ['main.py']), null);
    for (const bad of ['', 'a b.py', '../x.py', 'main.PY', 'x.go', '.py']) assert(ide.nameProblem('python', bad, ['main.py']), bad);

    const hand = (value) => {
      saved.set(ide.HANDOFF_KEY, typeof value === 'string' ? value : JSON.stringify(value));
      const result = ide.takeHandoff();
      assert(!saved.has(ide.HANDOFF_KEY));
      return result;
    };
    for (const bad of ['{', 'null', { lang: 'rust', name: 'a', content: '' }, { lang: 'cpp', name: 'a.cpp' }, { lang: 'toString', content: '' }]) assert.equal(hand(bad), null);
    assert.equal(ide.takeHandoff(), null);
    assert.equal(hand({ lang: 'cpp', name: '../a/My Actor.h', content: 'q' }).name, 'My_Actor.h.cpp');
    const added = ide.addHandoff(files, hand({ lang: 'cpp', name: 'HeroActor.cpp', content: 'new' }));
    assert.deepEqual(added.files.cpp.map((f) => [f.name, f.content]), [['HeroActor.cpp', 'C'], ['HeroActor-2.cpp', 'new']]);
    assert.equal(added.index, 1);
    const again = ide.addHandoff(added.files, hand({ lang: 'cpp', name: 'HeroActor.cpp', content: 'new' }));
    assert.deepEqual([again.index, again.files.cpp.length], [1, 2]);
    assert.equal(ide.addHandoff(added.files, hand({ lang: 'cpp', name: 'HeroActor.cpp', content: 'other', reopen: true })).index, 0);
    const full = { ...files, cpp: Array.from({ length: ide.MAX_FILES }, (_, i) => ide.makeFile('cpp', `f${i}.cpp`)) };
    assert.equal(ide.addHandoff(full, hand({ lang: 'cpp', name: 'x.cpp', content: 'x' })).index, -1);
  } finally {
    if (hadWindow) globalThis.window = previous;
    else delete globalThis.window;
  }
  console.log('IDE files, old saves and handoff passed');
}

module.exports = async function diagnosticsTests() {
  const engine = loadRunner();
  workspace();
  await errors(engine);
  await results(engine);
  await runner(engine);
};

if (require.main === module) require('./test-loader.cjs').run(module.exports);
