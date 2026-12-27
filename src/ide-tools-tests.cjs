/** Step Debug against the real JavaScript, TypeScript and Python engines, and the virtual Git trainer. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { Worker: Thread } = require('node:worker_threads');

/** Worker threads stand in for Web Workers, so the shipped runner and the shipped engines are what is tested. */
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
class ThreadWorker {
  constructor(url) {
    this.thread = new Thread(`(${threadMain})()`, { eval: true, workerData: url });
    this.thread.on('message', (data) => this.onmessage({ data }));
    this.thread.on('error', (error) => this.onerror({ message: error.message, preventDefault() {} }));
  }
  postMessage(data) { this.thread.postMessage(data); }
  terminate() { ThreadWorker.closing = this.thread.terminate(); }
}

async function withEngines(work) {
  const before = { window: globalThis.window, Worker: globalThis.Worker };
  const assets = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/keycraft-runtimes.js'), 'utf8'), assets);
  globalThis.window = { keycraftWorkers: assets.keycraftWorkers, location: { protocol: 'file:' } };
  globalThis.Worker = ThreadWorker;
  try {
    await work();
  } finally {
    for (const [name, value] of Object.entries(before)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  }
}

/**
 * Runs jobs side by side, because most of the time is spent starting engines. Python has a lane of its own:
 * Node itself can crash when several threads load and free the same WebAssembly engine at once.
 */
async function inParallel(jobs) {
  const python = jobs.filter((job) => job.language === 'python');
  const script = jobs.filter((job) => job.language !== 'python');
  const lane = async (waiting, alone) => {
    while (waiting.length) {
      await waiting.shift().run();
      if (alone) await ThreadWorker.closing;
    }
  };
  await lane(python, true);
  await Promise.all(Array.from({ length: Math.max(2, Math.min(6, os.cpus().length - 1)) }, () => lane(script)));
}

/** Programs with the parts that are easy to break by inserting code. Each must behave the same with and without steps. */
const JAVASCRIPT = [
  // Statements without semicolons, and comments where text is inserted.
  'let a = 1\nlet b = a // one\n/* two */ if (b) a++ // three\nelse a--\nconsole.log(a, b)\nconst list = [3, 4]\n;[5, 6].forEach(n => list.push(n))\nconsole.log(list.join())',
  // Loops of every kind, labels, continue and break.
  'let out = ""\nouter: for (let i = 0; i < 4; i++) {\n  for (const j of [0, 1, 2]) {\n    if (j === 1) continue\n    if (i === 2) continue outer\n    if (i === 3) break outer\n    out += i + ":" + j + " "\n  }\n}\nfor (const k in { x: 1, y: 2 }) out += k\nlet n = 3\nwhile (n) n--\ndo n++; while (n < 5)\nfor (;;) if (n-- < 0) break\nconsole.log(out, n)',
  // Closures over loop variables keep their own value.
  'const fns = []\nfor (let i = 0; i < 3; i++) fns.push(() => i)\nfor (const v of "ab") fns.push(() => v)\nconsole.log(fns.map(f => f()).join())',
  // break has to close an iterator, and a destructuring head has to work.
  'function* count() { try { yield [1, 2]; yield [3, 4] } finally { console.log("closed") } }\nfor (const [p, q] of count()) { console.log(p + q); break }\nconst it = count(); console.log(it.next().value[0], it.return(9).value)',
  // Values before their declaration, default parameters, rest and nested patterns.
  'function f({ a = 2, ...rest } = {}, [b, [c]] = [1, [5]], ...more) { let d = a + b + c; return [d, rest, more] }\nconsole.log(JSON.stringify(f()), JSON.stringify(f({ a: 1, z: 3 }, [2, [3]], 4, 5)))\ntry { late } catch (e) { console.log(e.name) }\nlet late = 1',
  // Classes with getters that throw, private fields, static members and super.
  'class A { #x = 1; static made = 0; get bad() { throw Error("no") } add(n) { this.#x += n; return this } get x() { return this.#x } static { A.made = 7 } }\nclass B extends A { constructor() { super(); this.y = 2 } add(n) { return super.add(n * 2) } toString() { return "B" + this.x } }\nconst b = new B().add(3)\nconsole.log(`${b}`, A.made, b instanceof A, b.y)',
  // Order of asynchronous work.
  'const log = []\nconst wait = async (n) => { log.push("a" + n); await null; log.push("b" + n); return n }\nconst all = Promise.all([wait(1), wait(2)])\nlog.push("main")\nconst r = await all\nasync function* g() { yield 1; yield 2 }\nfor await (const v of g()) log.push(v)\nconsole.log(log.join(), r.length)',
  // finally, switch with shared scope, commas, arrows that return objects, nested arrows.
  'const kind = (v) => { switch (v) { case 1: { return "one" } case 2: let w = "two"; return w; default: return typeof v } }\nconst wrap = (v) => ({ v }), curry = a => b => a * b\nfunction last() { try { return "try" } finally { console.log("finally") } }\nconsole.log(kind(1), kind(2), kind("x"), wrap(3).v, curry(4)(5), last(), (1, 2))',
  // Hoisted functions, recursion, var, and names the recorder uses itself.
  'console.log(even(10))\nfunction even(n) { return n === 0 ? true : odd(n - 1) }\nfunction odd(n) { if (n === 0) return false; else return even(n - 1) }\nif (true) { var seen = 4; function inner() { return seen } console.log(inner()) }\nconst __kc = 5, __kf = 6; console.log(__kc + __kf, seen, typeof __kc_recorder1)',
  // Values that are awkward to show.
  'const big = Array.from({ length: 100000 }, (_, i) => i)\nconst loop = { big }; loop.self = loop\nconst odd = [new Map([["k", loop]]), new Set([1]), Symbol("s"), 10n ** 30n, -0, NaN, new Date(NaN), /x/g, Object.create(null), new Uint8Array(3), , () => 1]\nObject.defineProperty(loop, "trap", { enumerable: true, get() { console.log("getter ran"); return 1 } })\nconsole.log(big.length, odd.length)',
  // Showing a value must not run the program's own code: Proxy handlers, getters, toString.
  'const seen = new Proxy({ a: 1 }, { get(t, k) { console.log("get", String(k)); return t[k] }, ownKeys(t) { console.log("keys"); return Reflect.ownKeys(t) }, getPrototypeOf() { console.log("proto"); return null } })\nconst gone = Proxy.revocable([], {}); gone.revoke()\nconst odd = { get [Symbol.toStringTag]() { console.log("tag"); return "T" }, toString() { console.log("text"); return "" } }\nconst holder = { seen, odd }\nconsole.log(seen.a, typeof holder)',
  // Functions in every position.
  '"use strict"\nconst o = { m() { return this.v }, v: 3, get g() { return 1 }, set g(x) { this.v = x }, ["c" + 1]: function () { return arguments.length }, async a() { return await this.m() }, *gen() { const got = yield; yield got ?? "none" } }\no.g = 8\nconst up = async (x) => await o.a() + x\nfunction Old() { "use strict"; if (!new.target) return new Old(); this.k = () => this }\nconst made = Old()\nconst it = o.gen(); it.next()\nconsole.log(o.m(), o.c1(1, 2), await up(1), made.k() === made, it.next("in").value, `${[1, 2].map((x) => { return `<${x}>` }).join("")}`)\nblock: { if (o.v) break block; console.log("never") }\nif (o.v > 9) ; else if (o.v > 7) console.log("seven"); else console.log("less")\ndo o.v--; while (o.v > 6) console.log(o.v)\nclass P { static s = [1].map(x => x + 1); f = () => this.q; q = 2; static async *[Symbol.asyncIterator]() { yield 5; return 6 } }\nfor await (const v of P) console.log(v, new P().f(), P.s[0])',
  'return console.log("early")',
  'function noReturn() { return }\nconsole.log(noReturn(), (() => {})(), (function () { "use strict"; return this })())',
  'console.log(stdin.split("\\n").map(Number).reduce((a, b) => a + b, 0))',
  '',
  '// only a comment',
  // Programs that stop with an error.
  'const o = null\nfunction f() {\n  return o.x\n}\nf()',
  'const xs = [1]\nxs.forEach((x) => { if (x) throw new RangeError("bad " + x) })',
  'for (const v of 5) console.log(v)',
  'throw "text"',
  'await Promise.reject(new Error("late"))',
  'let a = 1; let b = 2; console.log(a); b = missing + a',
  'try { throw Error("first") } catch { throw Error("second") }',
];
const TYPESCRIPT = [
  'interface A { x: number }\ntype T<K> = K | null\nconst enum E { P = 3, Q }\nenum F { R = "r" }\nconst a = { x: E.Q } as A\nlet t: T<string> = <string>F.R\nfunction g<T extends A>(this: void, v: T, w?: number): v is T { return v.x > (w ?? 1) }\nconsole.log(a!.x, t, g(a))\nexport const done = 1\nexport default function () {}',
  'abstract class Base { constructor(protected readonly n: number) {} abstract size(): number; get twice() { return this.n * 2 } }\nclass Box extends Base { extra = 1; constructor(n: number, public tag = "t") { super(n); this.extra += n } size(): number { return this.n + this.extra } }\nconst box = new Box(4)\nconsole.log(box.size(), box.twice, box.tag, box.extra)',
  'function over(a: string): string\nfunction over(a: number): number\nfunction over(a: any) { return a }\ndeclare const missing: number\nnamespace N { export const v = 2; export function f() { return v } }\nlet u: number;\nu = N.f()\nconsole.log(over(1) + over("b"), u, [1, 2].map((x): number => x * u).join())',
  'type Hidden = {\n  a: string\n}\nfunction f(a: number): never {\n  throw new Error("boom " + a)\n}\nf(2)',
];
const PYTHON = [
  // One-line suites, semicolons, continuations, comments and strings that look like code.
  'x = 1; y = 2\nif x: x = 5; print(x)\nelif y: pass\nelse: print("no")\nz = (x +\n     y)  # comment: with colon\nw = x + \\\n    y\ntext = """\n  if a:\n# not a comment\n"""\nprint(z, w, len(text), "a;b:c#d", \'it\\\'s\')\nfor i in 1, 2: print(i, end=" ")\nwhile x > 3: x -= 1\nprint(x)',
  // else on loops and try, nested functions, nonlocal and global.
  'count = 0\ndef outer(n):\n    total = 0\n    def add(v):\n        nonlocal total\n        global count, made\n        total += v\n        count += 1\n        made = "yes"\n    for i in range(n):\n        add(i)\n    else:\n        add(100)\n    return total\nprint(outer(4), count, made)\ntry:\n    int("x")\nexcept (ValueError, TypeError) as e:\n    print(type(e).__name__)\nelse:\n    print("else")\nfinally:\n    print("finally")',
  // Comprehensions, lambdas, slices, unpacking, dictionaries in headers.
  'a, *b = [1, 2, 3]\n(c, [d, e]), f = (4, [5, 6]), 7\nlst = [0, 0]\nlst[a - 1], lst[1] = 8, 9\nsq = {k: v * v for k, v in zip("ab", (2, 3))}\nkey = lambda p, q=2: p[q - 2:]\nif {"a": 1}["a"] == 1 and (lambda: True)(): print(a, b, c, d, e, f, lst, sorted(sq.items()), key([1, 2]))\nprint(sorted([3, 1, 2], key=lambda v: -v)[::2])',
  // Classes, decorators, properties, class bodies with code, generators and with.
  'def twice(fn):\n    def run(*args, **more):\n        return fn(*args, **more) * 2\n    return run\n\nclass Shape:\n    """Doc"""\n    sides = 0\n    for sides in range(4): pass\n    names = ["a", "b"]\n    def __init__(self, n=1): self.n = n\n    @property\n    def area(self):\n        return self.n * self.sides\n    @staticmethod\n    @twice\n    def make(v):\n        return v\n    def __enter__(self):\n        print("in"); return self\n    def __exit__(self, *a):\n        print("out")\n    def __repr__(self):\n        print("REPR RAN")\n        return "Shape"\n\nclass Sub(Shape):\n    def __init__(self):\n        super().__init__(5)\ns = Sub()\nprint(s.area, Shape.make(3), Shape.sides)\nwith Shape(2) as t, Shape(3):\n    print(t.n)\ndef gen(n):\n    while n:\n        got = yield n\n        if got: print("got", got)\n        n -= 1\n    return\ng = gen(3)\nprint(next(g), g.send("hi"), list(g), sum(v for v in gen(4)))\nprint(s)',
  // Recursion, defaults, early return, a docstring as the only body, del, walrus, assert, conditional expression.
  'def fib(n, memo={}):\n    "docs"\n    if n in memo: return memo[n]\n    if n < 2: return n\n    memo[n] = fib(n - 1) + fib(n - 2)\n    return memo[n]\ndef nothing():\n    """only this"""\ndef noop(): pass\nprint(fib(12), nothing(), noop())\nq = 3\ndel q\ntry:\n    print(q)\nexcept NameError:\n    print("gone")\nif (m := 4) > 3: print(m)\nassert m == 4, "never"\nprint("big" if m > 3 else "small")\ndef pair(): return 1, 2\nprint(pair())',
  // Output without a line break, and unusual indentation.
  'print("a", end="")\nprint("b", end="")\nif True:\n\tprint("tab")\n\tif True:\n\t\t  print("deeper")\ndef f(\n    a,\n    b=(1,\n       2),\n):\n      # odd comment\n   \n      return (a,\n              b)\nprint(f(1))\nprint("ü", "çğş", "\\u2603")',
  'import math, json as j\nfrom math import (sqrt as root,\n    floor)\nprint(root(16), floor(2.5), j.loads("[1]"), math.pi > 3)',
  'n = input("name? ")\nprint("hi " + n)\nprint(int(input()) + 1)',
  '_kc = 4\n_kcf = 5\nprint(_kc + _kcf)',
  'loop = [1]\nloop.append(loop)\nd = {(1, 2): loop, None: 1.5, 3: {4}, "k": b"x"}\nbig = list(range(5000))\nprint(len(loop), len(d), len(big), 2 ** 100)',
  '# only a comment',
  '',
  // Programs that stop with an error.
  'def a(n):\n    return n / 0\n\nprint(1)\nprint(a(3))',
  'x = [1, 2]\nfor v in x:\n    print(v)\n    if v == 2:\n        x[9]',
  'class E(Exception): pass\ndef f():\n    try:\n        raise E("inner")\n    finally:\n        print("cleanup")\nf()',
  'for v in 5: print(v)',
  'raise SystemExit(3)',
  'x = 1\nif x == 1\n    print(x)',
  'print((1, 2)',
  'def f():\n    x = 1\n      y = 2',
  'print(input())',
];

async function programs() {
  const { execute } = require('./lib/codeRunner');
  const { splitRunError } = require('./lib/diagnostics');
  const { traceProgram } = require('./components/ide/trace');
  const { examples } = require('./data/runtimeExamples');
  const { tracks } = require('./data/lessons/studioProjects');
  const cases = [
    ...JAVASCRIPT.map((code) => ['javascript', code, '2\n3']),
    ...TYPESCRIPT.map((code) => ['typescript', code, '']),
    ...PYTHON.map((code, i) => ['python', code, i === PYTHON.length - 1 ? '' : 'Ada\n41']),
    ...examples.python.map((row) => ['python', row[2], '']),
    ...examples.web.map((row) => ['javascript', row[2], '']),
  ];
  for (const lesson of [...tracks.python, ...tracks.web]) {
    const { solution, initialFile } = lesson.challenges[0];
    const language = initialFile.language;
    if (!['python', 'javascript', 'typescript'].includes(language)) continue;
    // The call the lesson makes last is enough: the worked answer runs from top to bottom.
    const call = initialFile.runCases?.at(-1)?.label;
    const code = solution + (call ? (language === 'python' ? `\nprint(${call})` : `\nconsole.log(${call});`) : '');
    cases.push([language, code, initialFile.stdin ?? '']);
  }
  let limited = 0;
  const compare = async (language, code, stdin) => {
    const plain = await execute(language, code, stdin).then((text) => ({ text, report: '' }), (error) => {
      const { stdout, report } = splitRunError(language, error);
      return { text: stdout, report };
    });
    if (language === 'python') await ThreadWorker.closing;
    const trace = await traceProgram(language, code, { stdin });
    const about = `${language}\n${code}`;
    if (trace.ending === 'limit') {
      limited++;
      assert(plain.text.startsWith(trace.text), about);
      return;
    }
    assert.equal(trace.text, plain.text, about);
    assert.equal(trace.report, plain.report, about);
    assert.equal(trace.ending, plain.report ? 'error' : 'done', about);
    assert.equal(trace.whole, false, about);
    const count = code.split('\n').length;
    for (const step of trace.steps) assert(step.line >= 1 && step.line <= count && step.stack[0][1] === step.line, about);
    const last = trace.steps.at(-1);
    if (trace.ending === 'done') assert.equal(last.kind, 'end', about);
    // A program that cannot be read has no steps at all.
    else if (last) assert.equal(last.kind, 'error', about);
    if (last) assert.equal(last.out, trace.text.length, about);
  };
  await inParallel(cases.map(([language, code, stdin]) => ({ language, run: () => compare(language, code, stdin) })));
  assert(limited <= 4, `${limited} programs hit the step limit`);
  console.log(`${cases.length} programs print and fail the same with and without Step Debug`);
}

/** What a learner sees at the stops: lines, values, calls, output, errors and limits. */
async function steps() {
  const { traceProgram } = require('./components/ide/trace');
  const { changedNames, snapText } = require('./components/ide/debugSession');
  const { MAX_STEPS } = require('./components/ide/traceTypes');
  const { evaluateWatch } = require('./components/ide/watch');
  const names = (step, label) => Object.fromEntries((step.scopes.find(([name]) => name === label)?.[1] ?? []).map(([name, snap]) => [name, snapText(snap)]));
  const watch = (text, step, python) => {
    const result = evaluateWatch(text, step, python);
    return 'snap' in result ? snapText(result.snap) : 'problem: ' + result.problem;
  };

  const jobs = [
    ['typescript', async () => {
      const code = 'type Item = { price: number };\nfunction sum(list: Item[]): number {\n  let total = 0;\n  for (const item of list) total += item.price;\n  return total;\n}\nconst answer: number = sum([{ price: 2 }, { price: 5 }]);\nconsole.log(answer);\n';
      const { steps: made, text } = await traceProgram('typescript', code);
      const inside = made.find((step) => step.line === 5);
      assert.deepEqual(inside.stack, [['sum', 5], ['program', 7]]);
      assert.equal(names(inside, 'Local').total, '7');
      const print = made.find((step) => step.line === 8);
      assert.equal(names(print, 'Global').answer, '7');
      assert.equal(snapText(print.returned[1]), '7');
      assert(changedNames(made, made.indexOf(print)).has('Global answer'));
      assert.equal(text.slice(0, print.out), '');
      assert.equal(text.slice(0, made.at(-1).out), '7\n');
    }],
    ['python', async () => {
      const code = 'def add(a, b):\n    total = a + b\n    return total\n\nscores = [3, 5]\nresult = 0\nfor s in scores:\n    result = add(result, s)\n    print(result)\n';
      const { steps: made, text } = await traceProgram('python', code);
      const inside = made.filter((step) => step.line === 3);
      assert.equal(inside.length, 2);
      assert.deepEqual(inside[1].stack, [['add', 3], ['program', 8]]);
      assert.deepEqual(names(inside[1], 'Local'), { a: '3', b: '5', total: '8' });
      assert.notEqual(inside[0].frame, inside[1].frame);
      const print = made.findLast((step) => step.line === 9);
      assert.equal(text.slice(0, print.out), '3\n');
      assert.equal(watch('result * len(scores)', print, true), '16');
      assert.equal(watch('scores[-1] // 2', print, true), '2');
      assert.equal(watch('result > 5 and s == 5', print, true), 'True');
      assert.match(watch('nothing', print, true), /^problem: /);
      assert.match(watch('add(1, 2)', print, true), /^problem: /, 'a watch never runs code of the program');
    }],
    ['javascript', async () => {
      const { steps: made } = await traceProgram('javascript', 'const box = { items: [1, 2, 3], name: "tea" };\nlet n = 4;\nn++;\n');
      const last = made.at(-1);
      assert.equal(watch('box.items.length + n', last), '8');
      assert.equal(watch('box.items[1] === 2 && !false', last), 'true');
      assert.equal(watch('box["name"] + "!"', last), '"tea!"');
      for (const text of ['box.items.push(1)', 'n = 9', 'constructor.constructor', '(((', '', 'box.', '`${n}`', '('.repeat(100) + 'n'])
        assert.match(watch(text, last), /^problem: /, text);
      assert.match(watch('n'.repeat(500), last), /^problem: /);
    }],
    ['javascript', async () => {
      const { steps: made, ending, text } = await traceProgram('javascript', 'let i = 0;\nwhile (true) {\n  i++;\n  console.log(i);\n}');
      assert.equal(ending, 'limit');
      assert.equal(made.length, MAX_STEPS);
      assert(text.startsWith('1\n2\n'));
    }],
    ['python', async () => {
      const { steps: made, ending } = await traceProgram('python', 'i = 0\nwhile True:\n    i += 1\n');
      assert.equal(ending, 'limit');
      assert.equal(made.length, MAX_STEPS);
    }],
    ['javascript', async () => {
      const { steps: made, ending, report } = await traceProgram('javascript', 'const a = 1;\nconsole.log("before");\nnull.x;\nconsole.log("never");');
      assert.equal(ending, 'error');
      assert.match(report, /TypeError/);
      assert.deepEqual([made.at(-1).kind, made.at(-1).line], ['error', 3]);
      assert.equal(made.at(-2).line, 3);
    }],
    ['python', async () => {
      const { steps: made, ending, report } = await traceProgram('python', 'def f(n):\n    return 10 / n\nprint("a")\nf(0)\n');
      assert.equal(ending, 'error');
      assert.match(report, /ZeroDivisionError/);
      assert.deepEqual([made.at(-1).kind, made.at(-1).line], ['error', 2]);
    }],
    ['python', async () => {
      const { ending, report, text } = await traceProgram('python', 'name = input("Who? ")\n', { terminal: true });
      assert.equal(ending, 'error');
      assert.match(report, /EOFError: no more input\s*$/, 'the panel asks for the value');
      assert.equal(text, 'Who? ');
    }],
    ['javascript', async () => {
      // Snapshots stay small, never run the program's own code and survive a value that contains itself.
      const { steps: made, text } = await traceProgram('javascript', 'const big = Array(100000).fill(7);\nconst me = { get boom() { console.log("ran"); return 1; } };\nme.me = me;\nconst long = "x".repeat(1e6);\nconsole.log("end");');
      assert.equal(text, 'end\n');
      const last = made.at(-1);
      const size = JSON.stringify(last).length;
      assert(size < 50_000, `one step takes ${size} characters`);
      assert.equal(last.scopes[0][1].find(([name]) => name === 'big')[1][3], 100000);
    }],
    ['javascript', async () => {
      // A program that knows the message channel can only add steps that are well formed.
      const { steps: made } = await traceProgram('javascript', 'postMessage({ channel: "kc-note", data: { kind: "line", line: "x" } });\npostMessage({ channel: "kc-note", data: null });\nconsole.log(1);');
      for (const step of made) assert.equal(typeof step.line, 'number');
    }],
    ['javascript', async () => {
      const controller = new AbortController();
      const running = traceProgram('javascript', 'await new Promise(() => {});', { signal: controller.signal });
      setTimeout(() => controller.abort(), 300);
      await assert.rejects(running);
    }],
  ];
  await inParallel(jobs.map(([language, run]) => ({ language, run })));
  console.log('Step Debug shows the right lines, values, calls, output, errors and limits');
}

function breakpoints() {
  const { firstStop, moveBreakpoints, nextStop, toggleBreakpoint } = require('./components/ide/debugSession');
  assert.deepEqual(toggleBreakpoint([5, 9], 7), [5, 7, 9]);
  assert.deepEqual(toggleBreakpoint([5, 7, 9], 7), [5, 9]);
  const made = [1, 2, 3, 2, 3, 4].map((line) => ({ kind: 'line', line }));
  made.push({ kind: 'end', line: 2 });
  assert.equal(firstStop(made, []), 0);
  assert.equal(firstStop(made, [3]), 2);
  assert.equal(firstStop(made, [40]), 0);
  assert.equal(nextStop(made, 2, [3]), 4);
  assert.equal(nextStop(made, 4, [3]), 6, 'without another breakpoint it goes to the end');
  assert.equal(nextStop([], 0, [1]), 0);
  const text = 'a\nb\nc\nd';
  assert.deepEqual(moveBreakpoints([2, 4], text, 'a\nnew\nb\nc\nd'), [3, 5], 'line added above');
  assert.deepEqual(moveBreakpoints([3], text, 'b\nc\nd'), [2], 'line removed above');
  assert.deepEqual(moveBreakpoints([2], text, 'a\nb2\nc\nd'), [2], 'edit on the line');
  assert.deepEqual(moveBreakpoints([2], text, 'a\nc\nd'), [], 'the line itself removed');
  assert.deepEqual(moveBreakpoints([2], text, 'a\nc\nb\nd'), [3], 'line moved down');
  assert.deepEqual(moveBreakpoints([1, 4], text, ''), [1]);
  console.log('Breakpoints toggle, stop and follow edits');
}

const RULES = {
  maxFiles: 5,
  nameProblem: (name, others) => (!/^\w[\w.-]*\.txt$/.test(name) ? 'bad name' : others.includes(name) ? 'taken' : null),
};
/** A terminal in a few lines: `run` types a command and returns what it prints. */
function session(files) {
  const { emptyWorld, runLine } = require('./components/ide/virtualGit');
  const shell = {
    world: emptyWorld(Object.entries(files)),
    run(line, expected = true) {
      const result = runLine(shell.world, line, RULES, 0);
      const text = result.output.map((row) => row.text).join('\n');
      assert.equal(result.ok, expected, `${line}\n${text}`);
      shell.world = result.world;
      return text;
    },
    all: (...lines) => lines.map((line) => shell.run(line)),
    write: (name, text) => { shell.world = { ...shell.world, files: new Map(shell.world.files).set(name, text) }; },
    read: (name) => shell.world.files.get(name),
  };
  return shell;
}

function git() {
  const { completeLine, MAX_COMMITS, runLine } = require('./components/ide/virtualGit');
  const { sha1 } = require('./components/ide/sha1');
  const crypto = require('node:crypto');
  for (const length of [0, 1, 55, 56, 63, 64, 65, 1000]) {
    const text = 'ş'.repeat(length >> 1) + 'x'.repeat(length & 1);
    assert.equal(sha1(text), crypto.createHash('sha1').update(text).digest('hex'));
  }

  let shell = session({ 'a.txt': '1\n2\n3\n4\n5\n', 'b.txt': 'b\n' });
  assert.match(shell.run('git status', false), /^fatal: not a git repository/);
  shell.run('git init');
  assert.match(shell.run('git log', false), /does not have any commits yet/);
  assert.match(shell.run('git status -s'), /^\?\? a\.txt\n\?\? b\.txt$/);
  shell.run('git add a.txt');
  assert.equal(shell.run('git status -s'), 'A  a.txt\n?? b.txt');
  shell.run('git restore --staged a.txt');
  assert.equal(shell.run('git status -s'), '?? a.txt\n?? b.txt');
  assert.match(shell.run('git commit -m "Nothing"', false), /nothing added to commit but untracked files present/);
  shell.run('git add .');
  assert.match(shell.run('git commit -m "Say \\"hi\\""'), /^\[main \(root-commit\) [0-9a-f]{7}\] Say "hi"\n 2 files changed, 6 insertions\(\+\)/);
  assert.match(shell.run('git commit -m "Again"', false), /nothing to commit, working tree clean/);
  assert.match(shell.run('git commit -m', false), /requires a value/);

  // The staged version is separate from the file.
  shell.write('a.txt', '1\ntwo\n3\n4\n5\n');
  shell.run('git add a.txt');
  shell.write('a.txt', '1\ntwo\n3\n4\nfive\n');
  assert.equal(shell.run('git status -s'), 'MM a.txt');
  assert.match(shell.run('git diff --staged'), /-2\n\+two/);
  assert.equal(
    shell.run('git diff').split('\n').slice(2).join('\n'),
    '--- a/a.txt\n+++ b/a.txt\n@@ -2,4 +2,4 @@\n two\n 3\n 4\n-5\n+five'
  );
  shell.run('git commit -m "Two"');
  assert.equal(shell.run('git status -s'), ' M a.txt');
  shell.run('git restore a.txt');
  assert.equal(shell.read('a.txt'), '1\ntwo\n3\n4\n5\n');
  shell.run('undo');
  assert.equal(shell.read('a.txt'), '1\ntwo\n3\n4\nfive\n', 'a restored file can be brought back');
  shell.run('git commit -am "Five"');
  shell.run('rm b.txt');
  assert.equal(shell.run('git status -s'), ' D b.txt');
  shell.run('git restore b.txt');
  assert.equal(shell.run('git status -s'), '');

  // Branches
  shell.run('git switch -c idea');
  assert.match(shell.run('git branch'), /^\* idea\n {2}main$/);
  shell.write('a.txt', 'idea\n');
  shell.run('git commit -am "Idea"');
  shell.write('a.txt', 'unsaved\n');
  assert.match(shell.run('git switch main', false), /Your local changes to the following files would be overwritten by checkout:\n\ta\.txt/);
  assert.equal(shell.read('a.txt'), 'unsaved\n');
  shell.run('git restore .');
  shell.run('git switch main');
  assert.equal(shell.read('a.txt'), '1\ntwo\n3\n4\nfive\n');
  assert.match(shell.run('git branch -d idea', false), /not fully merged/);
  assert.match(shell.run('git branch -d main', false), /cannot delete branch/);
  assert.match(shell.run('git switch nowhere', false), /invalid reference/);
  assert.match(shell.run('git branch "bad name"', false), /not a valid branch name/);
  assert.match(shell.run('git merge idea'), /Fast-forward/);
  assert.match(shell.run('git merge idea'), /Already up to date/);
  assert.match(shell.run('git branch -d idea'), /Deleted branch idea/);

  // A new file that was never added is not overwritten either.
  shell.all('git switch -c extra', 'echo "from extra" > c.txt', 'git add .', 'git commit -m "Extra"', 'git switch main', 'echo "mine" > c.txt');
  assert.match(shell.run('git switch extra', false), /untracked working tree files would be overwritten/);
  assert.equal(shell.read('c.txt'), 'mine\n');
  shell.run('rm c.txt');

  // Old commits
  const first = shell.run('git log --oneline').split('\n').at(-1).slice(0, 7);
  assert.match(shell.run(`git checkout ${first}`), /detached HEAD/);
  assert.match(shell.run('git status'), new RegExp(`^HEAD detached at ${first}`));
  assert.equal(shell.read('a.txt'), '1\n2\n3\n4\n5\n');
  shell.run('git switch main');

  // Three-way merge, conflict, abort and solution
  shell = session({ 'a.txt': '1\n2\n3\n4\n5\n' });
  shell.all('git init', 'git add .', 'git commit -m "Base"', 'git switch -c top');
  shell.write('a.txt', 'one\n2\n3\n4\n5\n');
  shell.all('git commit -am "Top"', 'git switch main');
  shell.write('a.txt', '1\n2\n3\n4\nfive\n');
  shell.all('git commit -am "Bottom"');
  assert.match(shell.run('git merge top'), /Merge made by the 'ort' strategy/);
  assert.equal(shell.read('a.txt'), 'one\n2\n3\n4\nfive\n');
  assert.equal(
    shell.run('git log --oneline --graph').replace(/[0-9a-f]{7} (\(.*?\) )?/g, ''),
    "*   Merge branch 'top'\n|\\\n* | Bottom\n| * Top\n|/\n* Base"
  );
  shell.run('git switch -c left');
  shell.write('a.txt', 'left\n2\n3\n4\nfive\n');
  shell.all('git commit -am "Left"', 'git switch main');
  shell.write('a.txt', 'right\n2\n3\n4\nfive\n');
  shell.run('git commit -am "Right"');
  shell.run('echo "note" > n.txt');
  const before = shell.read('a.txt');
  assert.match(shell.run('git merge left', false), /CONFLICT \(content\): Merge conflict in a\.txt/);
  assert.equal(shell.read('a.txt'), '<<<<<<< HEAD\nright\n=======\nleft\n>>>>>>> left\n2\n3\n4\nfive\n');
  assert.match(shell.run('git status'), /You have unmerged paths[\s\S]*both modified:\s+a\.txt/);
  assert.match(shell.run('git commit -m "Too early"', false), /unmerged files/);
  assert.match(shell.run('git switch left', false), /while merging/);
  shell.run('git merge --abort');
  assert.equal(shell.read('a.txt'), before);
  assert.equal(shell.read('n.txt'), 'note\n', 'other files survive an abort');
  shell.run('git merge left', false);
  assert.match(shell.run('git add a.txt'), /still has conflict markers/);
  shell.write('a.txt', 'both\n2\n3\n4\nfive\n');
  shell.all('git add a.txt', 'git commit -m "Solved"');
  assert.equal(shell.world.repo.commits.at(-1).parents.length, 2);
  assert.equal(shell.run('git branch -d left').startsWith('Deleted branch left'), true);

  // The same work gives the same hashes, and history deleted by hand comes back.
  const twice = [0, 1].map(() => {
    const copy = session({ 'a.txt': 'x\n' });
    copy.all('git init', 'git add .', 'git commit -m "Same"');
    return copy.world.repo.commits[0].id;
  });
  assert.equal(twice[0], twice[1]);
  shell.run('rm -rf .git');
  assert.equal(shell.world.repo, null);
  shell.run('undo');
  assert.equal(shell.world.repo.commits.at(-1).message, 'Solved');

  // Help, typing mistakes and commands that are not here
  assert.match(shell.run('help'), /Nothing here touches your computer/);
  assert.match(shell.run('git comit -m "x"', false), /not a git command[\s\S]*commit/);
  assert.match(shell.run('sl', false), /command not found/);
  assert.match(shell.run('git push', false), /no server here/);
  assert.match(shell.run('curl http://example.com', false), /command not found/);
  assert.match(shell.run('echo "x" > "../up.txt"', false), /bad name/);
  assert.match(shell.run('cat a.txt | sort', false), /not supported/);
  assert.equal(completeLine(shell.world, 'git sw'), 'git switch ');
  assert.equal(completeLine(shell.world, 'cat a'), 'cat a.txt ');
  assert.equal(completeLine(shell.world, 'zzz'), null);

  // The last file, too many files, too long lines and strange names
  assert.match(session({ 'a.txt': '' }).run('rm a.txt', false), /no files at all/);
  const many = session({ 'a.txt': '', 'b.txt': '', 'c.txt': '', 'd.txt': '', 'e.txt': '' });
  assert.match(many.run('touch f.txt', false), /at most 5/);
  many.run('x'.repeat(3000), false);
  many.run('git init');
  for (const line of ['git __proto__', 'git constructor', 'constructor', 'git switch __proto__', 'git log constructor', 'git add toString', 'cat __proto__', '"', "'", '\\', '&&', '&& ls', 'ls &&', '>', '>>', 'echo >', 'git', 'git -m', 'git commit -m ""', 'git show ~', 'git show HEAD^^^^', 'git diff ..', 'git log -n', '\u0000', 'git branch -m', 'git branch -d', 'git merge', 'git checkout --'])
    assert.doesNotThrow(() => runLine(many.world, line, RULES, 0), line);

  // Random commands never throw, never lose a commit and never leave the files and the history out of step.
  const words = ['git', 'add', '.', 'a.txt', 'b.txt', 'commit', '-m', '"m"', '-am', 'switch', '-c', 'main', 'x', 'y', 'merge', '--abort', 'restore', '--staged', 'rm', 'branch', '-d', 'log', '--graph', 'diff', 'status', 'HEAD~1', 'checkout', 'undo', 'echo', '>', '>>', '&&'];
  const lines = ['git add .', 'git commit -m "m"', 'git switch x', 'git switch -c x', 'git switch main', 'git merge x', 'git merge main', 'echo "1" >> a.txt', 'echo "2" > a.txt', 'echo "3" > b.txt', 'git merge --abort', 'undo', 'git log --graph --oneline --all', 'git checkout HEAD~1'];
  let seed = 7;
  const random = (count) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return (seed >> 8) % count;
  };
  let wild = session({ 'a.txt': 'a\n', 'b.txt': 'b\n' }).world;
  wild = runLine(wild, 'git init', RULES, 0).world;
  for (let i = 0; i < 3000; i++) {
    const line = random(3) ? lines[random(lines.length)] : Array.from({ length: 1 + random(5) }, () => words[random(words.length)]).join(' ');
    const { world } = runLine(wild, line, RULES, 0);
    assert(world.files.size >= 1 && world.files.size <= RULES.maxFiles, line);
    const ids = new Set();
    for (const commit of world.repo.commits) {
      assert(commit.parents.every((parent) => ids.has(parent)), line);
      ids.add(commit.id);
    }
    assert(world.repo.commits.length >= wild.repo.commits.length, line);
    for (const id of world.repo.branches.values()) assert(ids.has(id), line);
    wild = world;
  }
  assert(wild.repo.commits.length > 20 && wild.repo.commits.length <= MAX_COMMITS);
  console.log('The virtual Git stages, commits, branches, merges and refuses like Git');
}

function graph() {
  const { graphRows } = require('./components/ide/virtualGit');
  const { startPractice } = require('./components/ide/gitMissions');
  const { repo } = startPractice('merge');
  const rows = graphRows(repo, [...repo.branches.values()], repo.branches.get('main'));
  assert.equal(rows.length, 3);
  assert.equal(new Set(rows.slice(0, 2).map((row) => row.lane)).size, 2, 'two open branches use two lanes');
  assert.equal(rows[2].lane, 0);
  const places = new Set(rows.map((row) => row.commit.id));
  for (const row of rows) for (const link of row.links) assert(places.has(link.to));

  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { CommitGraph } = require('./components/ide/CommitGraph');
  const html = renderToStaticMarkup(React.createElement(CommitGraph, { repo }));
  assert.equal(html.match(/<circle/g).length, 3);
  assert.match(html, /HEAD -&gt; main/);
  assert.match(html, /class="sr-only"/, 'the drawing has a text version');
  assert.match(renderToStaticMarkup(React.createElement(CommitGraph, { repo: null })), /git init/);
}

function missions() {
  const { MISSIONS, PRACTICE_RULES, startPractice } = require('./components/ide/gitMissions');
  const { runLine } = require('./components/ide/virtualGit');
  assert.equal(MISSIONS.length, 5);
  for (const mission of MISSIONS) {
    let world = startPractice(mission.id);
    assert(!mission.goals.every((goal) => goal.met(world)), mission.id);
    for (const step of mission.steps) {
      if (step.startsWith('Edit')) {
        const text = world.files.get('menu.txt').replace(/<<<<<<<.*\n(.*\n)=======\n.*\n>>>>>>>.*\n/, '$1');
        world = { ...world, files: new Map(world.files).set('menu.txt', text) };
        continue;
      }
      assert(!mission.goals.every((goal) => goal.met(world)) || /log|branch -d|cat/.test(step), `${mission.id} is done before ${step}`);
      const result = runLine(world, step, PRACTICE_RULES, 0);
      world = result.world;
    }
    for (const goal of mission.goals) assert(goal.met(world), `${mission.id}: ${goal.text}`);
  }
  // Doing the opposite does not count.
  const wrong = (id, ...lines) => {
    const world = lines.reduce((now, line) => runLine(now, line, PRACTICE_RULES, 0).world, startPractice(id));
    return MISSIONS.find((mission) => mission.id === id).goals.every((goal) => goal.met(world));
  };
  assert.equal(wrong('stage-and-diff', 'git add .', 'git commit -m "All"'), false);
  assert.equal(wrong('conflict', 'git merge sale', 'git add .', 'git commit -m "With markers"'), false);
  assert.equal(wrong('merge', 'git merge drinks'), false);
  assert.equal(startPractice('unknown'), null);
  console.log('All five Git missions can be solved, and wrong ways do not count');
}

function storage() {
  const { GIT_KEY, emptyGitSave, loadGit, saveGit } = require('./components/ide/gitStore');
  const { startPractice } = require('./components/ide/gitMissions');
  const { runLine } = require('./components/ide/virtualGit');
  const { PRACTICE_RULES } = require('./components/ide/gitMissions');
  const before = globalThis.window;
  const data = new Map();
  let full = false;
  globalThis.window = { localStorage: {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { if (full) throw Error('full'); data.set(key, value); },
  } };
  try {
    assert.deepEqual(loadGit(['web']), emptyGitSave());
    const conflict = runLine(startPractice('conflict'), 'git merge sale', PRACTICE_RULES, 5).world;
    const save = { repos: { python: startPractice('merge').repo }, practice: { id: 'conflict', world: { ...conflict, undo: null } }, done: ['merge'] };
    assert.equal(saveGit(save), true);
    assert.deepEqual(loadGit(['web', 'python']), save, 'a merge in progress survives a reload');
    const good = JSON.parse(data.get(GIT_KEY));
    const damaged = (change) => {
      const copy = structuredClone(good);
      change(copy);
      data.set(GIT_KEY, JSON.stringify(copy));
      return loadGit(['web', 'python']);
    };
    const repo = (change) => assert.deepEqual(damaged((copy) => change(copy.repos.python)).repos, {});
    repo((python) => { python.commits[1].parents = [python.commits[1].id]; });
    repo((python) => { python.commits[0].tree = [['../../x', 0]]; });
    repo((python) => { python.commits[0].tree = [['a.txt', 99]]; });
    repo((python) => { python.branches = [['main', 'f'.repeat(40)]]; });
    repo((python) => { python.branches = [['<b>', python.commits[0].id]]; });
    repo((python) => { python.head = {}; });
    repo((python) => { python.texts = { length: 1 }; });
    repo((python) => { python.commits = Array(5000).fill(python.commits[0]); });
    repo((python) => { python.merging = { commit: python.commits[0].id, message: 1 }; });
    assert.equal(damaged((copy) => { copy.practice.files = []; }).practice, null);
    assert.deepEqual(damaged((copy) => { copy.done = 'x'; }).done, []);
    assert.deepEqual(damaged((copy) => { copy.format = 9; }), emptyGitSave());
    for (const text of ['', '{', 'null', '[]', '5', '{"format":1,"repos":{"python":{"commits":null}},"practice":7,"done":[{}]}']) {
      data.set(GIT_KEY, text);
      assert.deepEqual(loadGit(['python']), emptyGitSave(), text);
    }
    full = true;
    assert.equal(saveGit(save), false);
  } finally {
    if (before === undefined) delete globalThis.window;
    else globalThis.window = before;
  }
  console.log('Git history is saved, and damaged or hostile saves are left out');
}

module.exports = async function ideToolsTests() {
  breakpoints();
  git();
  graph();
  missions();
  storage();
  await withEngines(async () => {
    await steps();
    await programs();
  });
};

if (require.main === module) require('./test-loader.cjs').run(module.exports);
