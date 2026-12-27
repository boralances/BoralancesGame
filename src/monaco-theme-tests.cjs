/** The offline token rules behind the KeyCraft Studio Pro editor theme. */
const { run } = require('./test-loader.cjs');
const assert = require('node:assert/strict');
const { tidyCode } = require('./components/ide/tidyCode');
const { encodeTokens, namedTokens, TOKEN_TYPES } = require('./components/ide/semanticTokens');

/** Every use of a word with its colour name, in reading order. */
const uses = (language, source, word) =>
  namedTokens(language, source).map((t) => [source.substr(t.start, t.length), t.type]).filter(([text]) => text === word).map(([, type]) => type);
const check = (language, source, wanted) => {
  for (const [word, types] of Object.entries(wanted)) assert.deepEqual(uses(language, source, word), [types].flat(), `${language}: ${word}`);
};

const JS = `import { sum } from 'lib';
// function hidden(comment) {}
const MAX_SPEED = 9, name = "function text(a)";
class Rocket extends Vehicle {
  constructor(fuel) { super(fuel); this.fuel = fuel; }
  burn(rate) { return this.fuel - rate; }
}
function launch(rocket, { height, wind: gust }, ...rest) {
  if (rocket.fuel > MAX_SPEED) return Math.max(height, gust);
  return rest.map((item) => item * 2).filter(x => x > 1);
}
const scale = (value, by = 2) => value * by
const value = scale(3);
const config = { speed: 4, run: launch };
const text = \`fuel \${launch(value)} function no() {}\`;
const pattern = /class Foo(bar)/g;
new Rocket(true);`;

const TS = `interface Player { name: string; score?: number }
type Rank = 'gold' | 'none';
export const best = (players: Player[], limit: number): Player | null => {
  let top: Player | null = null;
  for (const player of players) top = player;
  return limit > 0 ? top : null;
};
async function load(id: string): Promise<void> { await fetch(id); }`;

const PYTHON = `import math
LIMIT = 10
@cached
def area(width, height=2, *sizes):
    """def inside(text): pass"""
    if width is None:
        return None
    total = sum(width for size in sizes)
    return total + len(sizes) * height  # def comment(x)

class Shape(Base):
    def __init__(self, side: int):
        self.side = side
        print(self.side, sep="")

width = 3
double = lambda n: n * 2
max = area(width, height=4)`;

const GO = `package main
import (
  "fmt"
  "net/http"
)
type Server struct {
  Port int
}
func (s *Server) Start(host string, retries int) (n int, err error) {
  if retries > 0 { fmt.Println(host, s.Port) }
  return retries, nil
}
func main() {
  app := &Server{Port: 80}
  var client http.Client
  app.Start("func no(a int) {}", 3)
  host := 1
}`;

const CPP = `#include <iostream>
#define SIZE 4
using namespace std;
class Hero : public Actor {
  int health;
};
int add(int a, const string& label, int list[]) {
  // int ghost(int b) {}
  for (int i = 0; i < a; i++) total += list[i];
  return a == nullptr ? MAX_HP : label.size();
}
int main() { Hero* hero = new Hero(); std::cout << add(2, "int x(int y) {", list); int a = 1; hero->jump(); }`;

function checkNames() {
  check('javascript', JS, {
    hidden: [], no: [], Foo: [], MAX_SPEED: ['constant', 'constant'], Rocket: ['class', 'class'], Vehicle: 'class',
    fuel: ['parameter', 'parameter', 'property', 'parameter', 'property', 'property'], burn: 'function', rate: ['parameter', 'parameter'],
    launch: ['function', 'function'], rocket: ['parameter', 'parameter'], height: ['parameter', 'parameter'], wind: 'property', gust: ['parameter', 'parameter'],
    rest: ['parameter', 'parameter'], map: 'function', item: ['parameter', 'parameter'], x: ['parameter', 'parameter'], scale: ['function', 'function'],
    value: ['parameter', 'parameter'], by: ['parameter', 'parameter'], speed: 'property', Math: 'class', max: 'function',
    if: 'keyword.control', return: ['keyword.control', 'keyword.control', 'keyword.control'], const: Array(6).fill("storage"), true: 'constant', this: ['variable.language', 'variable.language'],
  });
  check('typescript', TS, {
    Player: Array(4).fill('class'), name: 'property', score: 'property', Rank: 'class', type: 'storage', best: 'function', players: ['parameter', 'parameter'],
    limit: ['parameter', 'parameter'], string: ['type', 'type'], number: ['type', 'type'], null: Array(4).fill('constant'), of: 'keyword.control', load: 'function', id: ['parameter', 'parameter'], async: 'storage',
  });
  check('python', PYTHON, {
    inside: [], comment: [], LIMIT: 'constant', area: ['function', 'function'], width: ['parameter', 'parameter', 'parameter', 'variable', 'variable'],
    height: ['parameter', 'parameter', 'parameter'], sizes: ['parameter', 'parameter', 'parameter'], None: ['constant', 'constant'], def: ['storage', 'storage'],
    Shape: 'class', Base: 'class', self: Array(3).fill('variable.language'), side: ['parameter', 'property', 'parameter', 'property'], int: 'type', print: 'function', sep: 'parameter',
    n: ['parameter', 'parameter'], max: 'variable', cached: 'function', return: ['keyword.control', 'keyword.control'],
  });
  check('go', GO, {
    no: [], Server: ['class', 'class', 'class'], Port: ['property', 'property', 'property'], Start: ['function', 'function'], s: ['parameter', 'parameter'], host: ['parameter', 'parameter'],
    retries: Array(3).fill('parameter'), err: 'parameter', fmt: 'namespace', Println: 'function', http: 'namespace', Client: 'class', nil: 'constant', func: ['storage', 'storage'], string: 'type',
  });
  check('cpp', CPP, {
    SIZE: [], ghost: [], y: [], Hero: ['class', 'class', 'class'], Actor: 'class', add: ['function', 'function'], a: ['parameter', 'parameter', 'parameter'], label: ['parameter', 'parameter'],
    list: ['parameter', 'parameter'], nullptr: 'constant', MAX_HP: 'constant', size: 'function', std: ['namespace', 'namespace'], jump: 'function', int: Array(7).fill('type'), for: 'keyword.control',
  });
  check('css', '/* var(--no) */ .card:hover { --gap: 4px; width: calc(100% - var(--gap)); content: "url(x)" }', { '--gap': ['variable', 'variable'], '--no': [], calc: 'function', var: 'function', url: [] });
  const page = '<!-- <script>function no(){}</script> --><h1 class="A">return</h1>\n<style>a{color:rgb(1,2,3)}</style>\n<script type="module">\nfunction go(speed) { return speed }\n</script>';
  check('html', page, { no: [], A: [], rgb: 'function', go: 'function', speed: ['parameter', 'parameter'], return: 'keyword.control' });
  assert.deepEqual(namedTokens('plaintext', JS), []);
  console.log('Functions, parameters, classes, constants and control words are found in 7 languages');
}

/** Broken code is the normal state of an editor. */
function checkBrokenCode() {
  for (const [language, source] of Object.entries({ javascript: JS, typescript: TS, python: PYTHON, go: GO, cpp: CPP, html: `<script>${JS}`, css: 'a{b:c(' }))
    for (let end = 0; end <= source.length; end++) {
      const part = source.slice(0, end);
      let last = 0;
      for (const { start, length } of namedTokens(language, part)) {
        assert(start >= last && length > 0 && start + length <= part.length, `${language}: a token outside the text`);
        last = start + length;
      }
    }
  for (const odd of ['`${', '`${`${`', '}}}', ')=>{', '((((', '/*', '"""', '\\', '#\\\n', '<script', 'a => b => c =>', 'lambda', 'def f(', 'func (', '/[/'])
    for (const language of ['javascript', 'typescript', 'python', 'go', 'cpp', 'css', 'html']) namedTokens(language, odd);
  console.log('Every unfinished version of the samples is read without a fault');
}

function checkEncoding() {
  const source = 'let a = 1;\r\n\r\n  if (a) go(MAX, 2);\n';
  const data = [...encodeTokens(source, namedTokens('javascript', source))];
  const kind = (name) => TOKEN_TYPES.indexOf(name);
  assert.deepEqual(data, [0, 0, 3, kind('storage'), 0, 2, 2, 2, kind('keyword.control'), 0, 0, 7, 2, kind('function'), 0, 0, 3, 3, kind('constant'), 0]);
  console.log('Positions are encoded line by line');
}

function checkSpeed() {
  for (const [language, sample] of Object.entries({ javascript: JS, typescript: TS, python: PYTHON, go: GO, cpp: CPP })) {
    const long = Array(Math.ceil(5000 / sample.split('\n').length)).fill(sample).join('\n');
    encodeTokens(long, namedTokens(language, long));
    const start = performance.now();
    const tokens = namedTokens(language, long);
    encodeTokens(long, tokens);
    const time = performance.now() - start;
    assert(tokens.length > 5000 && time < 250, `${language}: ${Math.round(time)} ms for 5000 lines`);
    console.log(`${language}: 5000 lines in ${Math.round(time)} ms`);
  }
}

/** Format respaces the fixed code around a job's answer. The client's checks must still accept it. */
function checkFormattedJobs() {
  const { tickets } = require('./data/jobs');
  for (const { answer, challenge } of tickets) {
    const { code, language, test } = challenge.initialFile;
    const passed = (text) => test(text).filter((row) => row.value === row.expected).length;
    const solved = code.replace('TODO', answer);
    const total = test(solved).length;
    assert.equal(passed(solved), total, challenge.id);
    if (language !== 'html') assert.equal(passed(tidyCode(language, solved, 4)), total, `${challenge.id} after Format`);
    if (language === 'typescript' || language === 'javascript') assert.equal(passed(solved.replace('(a', '( a').replace(/,b/, ', b').replace('  return', '    return')), total);
    assert.equal(passed(solved.replace('solve', 'solved')), language === 'html' ? total : 0, `${challenge.id} with another name`);
  }
  console.log('Formatted job answers still pass the client checks');
}

/** The Format button where Monaco has no formatter of its own. */
function checkTidy() {
  const tidy = (language, unit, source, wanted) => {
    assert.equal(tidyCode(language, source, unit), wanted);
    assert.equal(tidyCode(language, wanted, unit), wanted, 'a second time changes nothing');
  };
  tidy('go', 4, 'func main() {\nfor i := 0; i < 3; i++ {\n   go(i)   \n      }\nswitch x {\ncase 1:\nfoo()\n}\n}', 'func main() {\n    for i := 0; i < 3; i++ {\n        go(i)\n    }\n    switch x {\n    case 1:\n        foo()\n    }\n}\n');
  tidy('cpp', 4, 'class A {\npublic:\nint a;\n};\n/* x\n   y */\nf({\n1\n});', 'class A {\npublic:\n    int a;\n};\n/* x\n   y */\nf({\n    1\n});\n');
  tidy('cpp', 4, 'int f(int a,\nint b) {\nif (a)\nreturn 0;\nelse\ng();\nstd::cout << a\n<< b;\nreturn 1;\n}', 'int f(int a,\n    int b) {\n    if (a)\n        return 0;\n    else\n        g();\n    std::cout << a\n        << b;\n    return 1;\n}\n');
  tidy('javascript', 2, 'const a = `x\n  y   \n`;\nswitch (a) {\ncase 1:\nif (b) {\nc();\n}\ndefault:\nd();\n}', 'const a = `x\n  y   \n`;\nswitch (a) {\n  case 1:\n    if (b) {\n      c();\n    }\n  default:\n    d();\n}\n');
  tidy('python', 4, 'def f():   \n  return 1  \n\n\n', 'def f():\n  return 1\n');
  console.log('Format keeps strings and comments and sets the indentation');
}

run(async () => {
  checkTidy();
  checkFormattedJobs();
  checkNames();
  checkBrokenCode();
  checkEncoding();
  checkSpeed();
});
