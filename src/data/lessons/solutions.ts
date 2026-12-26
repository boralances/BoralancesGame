import type { CodingLanguage } from '@/store/useGameStore';

/**
 * Worked answers for the project path. The help panel reveals them one line at a time.
 * They are run against the real test cases by lesson-ux-tests.cjs.
 */

type Body = { python: string; go: string; cpp: string; web?: string };

/** The C++ and JavaScript answers differ only in declarations and whole-number division. */
const asScript = (cpp: string) =>
  cpp.replace(/\bint /g, 'let ').replace(/= a \/ 10;/g, '= Math.floor(a / 10);').replace('return a / b;', 'return Math.floor(a / b);');

const FUNCTIONS: Record<string, Body> = {
  refund: {"python":"return max(0,a*b-4)","go":"if a*b<4 {return 0};return a*b-4","cpp":"if(a*b<4)return 0; return a*b-4;"},
  overflowCount: {"python":"return max(0,a-b)","go":"if a<b {return 0};return a-b","cpp":"if(a<b)return 0; return a-b;"},
  batches: {"python":"return (a+b-1)//b if b else 0","go":"if b==0{return 0};return (a+b-1)/b","cpp":"if(!b)return 0; return (a+b-1)/b;","web":"return b ? Math.ceil(a/b) : 0;"},
  previousSlot: {"python":"return (b-a%b)%b if b else 0","go":"if b==0{return 0};return (b-a%b)%b","cpp":"if(!b)return 0; return (b-a%b)%b;"},
  backoff: {"python":"s=0\nd=1\nfor i in range(a):\n    d=min(d,b)\n    s+=d\n    d*=2\nreturn s","go":"s:=0;d:=1;for a>0 {if d>b{d=b};s+=d;d*=2;a--};return s","cpp":"int s=0; int d=1; while(a>0){if(d>b)d=b; s+=d; d*=2; a--;} return s;"},
  spikes: {"python":"return sum(1 for x in (a,b,4,9) if 4*x>a+b+13)","go":"s:=a+b+13;n:=0;for _,x:=range []int{a,b,4,9}{if 4*x>s{n++}};return n","cpp":"int s=a+b+13; int n=0; if(4*a>s)n++; if(4*b>s)n++; if(16>s)n++; if(36>s)n++; return n;"},
  digitSum: {"python":"return sum(int(x) for x in str(a)+str(b))%10","go":"s:=0;for a>0||b>0{s+=a%10+b%10;a/=10;b/=10};return s%10","cpp":"int s=0; while(a||b){s+=a%10+b%10;a/=10;b/=10;} return s%10;","web":"return [...String(a)+String(b)].reduce((n,x)=>n+Number(x),0)%10;"},
  storageCost: {"python":"return 2*min(a,b)+5*max(0,a-b)","go":"if a<=b{return 2*a};return 2*b+5*(a-b)","cpp":"if(a<=b)return 2*a; return 2*b+5*(a-b);"},
  syncTime: {"python":"if not a or not b:\n    return 0\nn=a\nwhile n%b:\n    n+=a\nreturn n","go":"if a==0||b==0{return 0};n:=a;for n%b!=0{n+=a};return n","cpp":"if(!a||!b)return 0; int n=a; while(n%b)n+=a; return n;"},
  rollouts: {"python":"x,y,z=1,1,1\nfor i in range(a):\n    x,y,z=y,z,x+z\nreturn x*b","go":"x,y,z:=1,1,1;for a>0{x,y,z=y,z,x+z;a--};return x*b","cpp":"int x=1; int y=1; int z=1; while(a>0){int t=x+z;x=y;y=z;z=t;a--;} return x*b;"},
  evictions: {"python":"return max(0,a-b) if b else 0","go":"if b==0 || a<=b {return 0}\nreturn a-b","cpp":"if(b==0 || a<=b) return 0;\nreturn a-b;"},
  shardLoad: {"python":"return (a+b-1)//b if b else 0","go":"if b==0 {return 0}\nreturn (a+b-1)/b","cpp":"if(b==0) return 0;\nreturn (a+b-1)/b;","web":"return b ? Math.ceil(a/b) : 0;"},
  runtimeTicks: {"python":"n=0\nwhile b and a>=(n+1)*b:\n    n+=1\n    a-=n*b\nreturn n","go":"n:=0\nfor b>0 && a>=(n+1)*b {n++;a-=n*b}\nreturn n","cpp":"int n=0;\nwhile(b>0 && a>=(n+1)*b){n++; a-=n*b;}\nreturn n;"},
  scaleSteps: {"python":"if b==0 and a>0:\n    return -1\nn=0\nwhile b<a:\n    n+=1\n    b*=2\nreturn n","go":"if b==0 && a>0 {return -1}\nn:=0\nfor b<a {n++;b*=2}\nreturn n","cpp":"if(b==0 && a>0)return -1;\nint n=0;\nwhile(b<a){n++;b*=2;}\nreturn n;"},
  frameAt: {"python":"if b==0:\n    return 0\nreturn b-abs(b-a%(2*b))","go":"if b==0 {return 0}\nx:=a%(2*b)\nif x>b {return 2*b-x}\nreturn x","cpp":"if(b==0) return 0;\nint x=a%(2*b);\nif(x>b)return 2*b-x;\nreturn x;"},
  packCount: {"python":"if b==0 or b==3:\n    return int(a%3==0)\nreturn sum(1 for x in range(0,a+1,b) if (a-x)%3==0)","go":"if b==0 || b==3 {b=a+1}\nn:=0\nfor i:=0;i<=a;i+=b {if (a-i)%3==0 {n++}}\nreturn n","cpp":"if(b==0 || b==3)b=a+1;\nint n=0;\nfor(int i=0;i<=a;i+=b){if((a-i)%3==0)n++;}\nreturn n;"},
  invoice: {
    python: 'if a > 0:\n    return a * b + 4\nreturn 0',
    go: 'if a > 0 {\n    return a*b + 4\n}\nreturn 0',
    cpp: 'if (a > 0) {\n    return a * b + 4;\n}\nreturn 0;',
  },
  heal: {
    python: 'total = a + b\nif total > 20:\n    return 20\nreturn total',
    go: 'total := a + b\nif total > 20 {\n    return 20\n}\nreturn total',
    cpp: 'int total = a + b;\nif (total > 20) {\n    return 20;\n}\nreturn total;',
  },
  crates: {
    python: 'if b == 0:\n    return 0\nreturn a // b',
    go: 'if b == 0 {\n    return 0\n}\nreturn a / b',
    cpp: 'if (b == 0) {\n    return 0;\n}\nreturn a / b;',
  },
  nextSlot: {
    python: 'if b == 0:\n    return 0\nreturn a % b',
    go: 'if b == 0 {\n    return 0\n}\nreturn a % b',
    cpp: 'if (b == 0) {\n    return 0;\n}\nreturn a % b;',
  },
  waves: {
    python: 'total = 0\nfor wave in range(1, a + 1):\n    total += wave * b\nreturn total',
    go: 'total := 0\nfor wave := 1; wave <= a; wave++ {\n    total += wave * b\n}\nreturn total',
    cpp: 'int total = 0;\nfor (int wave = 1; wave <= a; wave++) {\n    total += wave * b;\n}\nreturn total;',
  },
  filterSum: {
    python: 'total = 0\nfor value in [a, b, 4, 9]:\n    if value % 2 == 0:\n        total += value\nreturn total',
    go: 'total := 0\nfor _, value := range []int{a, b, 4, 9} {\n    if value%2 == 0 {\n        total += value\n    }\n}\nreturn total',
    cpp: 'int total = 4;\nif (a % 2 == 0) {\n    total += a;\n}\nif (b % 2 == 0) {\n    total += b;\n}\nreturn total;',
    web: 'let total = 0;\nfor (const value of [a, b, 4, 9]) {\n    if (value % 2 === 0) total += value;\n}\nreturn total;',
  },
  digits: {
    python: 'if b > 9:\n    return 0\nreturn str(a).count(str(b))',
    go: 'count := 0\nfor {\n    if a%10 == b {\n        count++\n    }\n    a = a / 10\n    if a == 0 {\n        break\n    }\n}\nreturn count',
    cpp: 'int count = 0;\nif (a == 0 && b == 0) {\n    count = 1;\n}\nwhile (a > 0) {\n    if (a % 10 == b) {\n        count += 1;\n    }\n    a = a / 10;\n}\nreturn count;',
  },
  defense: {
    python: 'gear = {"armor": a, "shield": b}\nscore = gear["armor"] * 2 + gear["shield"]\nreturn min(30, score)',
    go: 'gear := map[string]int{"armor": a, "shield": b}\nscore := gear["armor"]*2 + gear["shield"]\nif score > 30 {\n    return 30\n}\nreturn score',
    cpp: 'int score = a * 2 + b;\nif (score > 30) {\n    return 30;\n}\nreturn score;',
    web: 'const gear = { armor: a, shield: b };\nconst score = gear.armor * 2 + gear.shield;\nreturn Math.min(30, score);',
  },
  gcd: {
    python: 'while b != 0:\n    a, b = b, a % b\nreturn a',
    go: 'for b != 0 {\n    a, b = b, a%b\n}\nreturn a',
    cpp: 'while (b != 0) {\n    int rest = a % b;\n    a = b;\n    b = rest;\n}\nreturn a;',
  },
  paths: {
    python: 'here = 1\nnext_step = 1\nfor i in range(a):\n    here, next_step = next_step, here + next_step\nreturn here * b',
    go: 'here, next := 1, 1\nfor i := 0; i < a; i++ {\n    here, next = next, here+next\n}\nreturn here * b',
    cpp: 'int here = 1;\nint next = 1;\nfor (int i = 0; i < a; i++) {\n    int sum = here + next;\n    here = next;\n    next = sum;\n}\nreturn here * b;',
  },
  digitCount: {
    python: 'count = 0\nfor ch in text:\n    if "0" <= ch <= "9":\n        count += 1\nreturn count',
    go: "count := 0\nfor _, ch := range text {\n    if ch >= '0' && ch <= '9' {\n        count++\n    }\n}\nreturn count",
    cpp: 'int count = 0;\nfor (int i = 0; text[i] != 0; i++) {\n    if (text[i] >= 48 && text[i] <= 57) {\n        count += 1;\n    }\n}\nreturn count;',
    web: 'let count = 0;\nfor (const ch of text) {\n    if (ch >= "0" && ch <= "9") count += 1;\n}\nreturn count;',
  },
  words: {
    python: 'return len(text.split())',
    go: 'count := 0\ninside := false\nfor _, ch := range text {\n    if ch == 32 {\n        inside = false\n    } else if !inside {\n        inside = true\n        count++\n    }\n}\nreturn count',
    cpp: 'int count = 0;\nint inside = 0;\nfor (int i = 0; text[i] != 0; i++) {\n    if (text[i] == 32) {\n        inside = 0;\n    } else if (inside == 0) {\n        inside = 1;\n        count += 1;\n    }\n}\nreturn count;',
    web: 'const words = text.split(" ").filter(Boolean);\nreturn words.length;',
  },
  uniqueCount: {
    python: 'seen = set()\nfor ch in text:\n    seen.add(ch)\nreturn len(seen)',
    go: 'seen := map[rune]bool{}\nfor _, ch := range text {\n    seen[ch] = true\n}\nreturn len(seen)',
    cpp: 'int count = 0;\nfor (int i = 0; text[i] != 0; i++) {\n    int fresh = 1;\n    for (int j = 0; j < i; j++) {\n        if (text[j] == text[i]) {\n            fresh = 0;\n        }\n    }\n    count += fresh;\n}\nreturn count;',
    web: 'const seen = new Set();\nfor (const ch of text) seen.add(ch);\nreturn seen.size;',
  },
  longestRun: {
    python: 'best = 0\nrun = 0\nprevious = ""\nfor ch in text:\n    run = run + 1 if ch == previous else 1\n    best = max(best, run)\n    previous = ch\nreturn best',
    go: 'best := 0\nrun := 0\nfor i := 0; i < len(text); i++ {\n    if i > 0 && text[i] == text[i-1] {\n        run++\n    } else {\n        run = 1\n    }\n    if run > best {\n        best = run\n    }\n}\nreturn best',
    cpp: 'int best = 0;\nint run = 0;\nint previous = -1;\nfor (int i = 0; text[i] != 0; i++) {\n    if (text[i] == previous) {\n        run += 1;\n    } else {\n        run = 1;\n    }\n    previous = text[i];\n    if (run > best) {\n        best = run;\n    }\n}\nreturn best;',
    web: 'let best = 0;\nlet run = 0;\nlet previous = "";\nfor (const ch of text) {\n    run = ch === previous ? run + 1 : 1;\n    best = Math.max(best, run);\n    previous = ch;\n}\nreturn best;',
  },
  balanced: {
    python: 'depth = 0\nfor ch in text:\n    if ch == "(":\n        depth += 1\n    if ch == ")":\n        depth -= 1\n    if depth < 0:\n        return 0\nreturn 1 if depth == 0 else 0',
    go: 'depth := 0\nfor _, ch := range text {\n    if ch == 40 {\n        depth++\n    }\n    if ch == 41 {\n        depth--\n    }\n    if depth < 0 {\n        return 0\n    }\n}\nif depth == 0 {\n    return 1\n}\nreturn 0',
    cpp: 'int depth = 0;\nfor (int i = 0; text[i] != 0; i++) {\n    if (text[i] == 40) {\n        depth += 1;\n    }\n    if (text[i] == 41) {\n        depth -= 1;\n    }\n    if (depth < 0) {\n        return 0;\n    }\n}\nif (depth == 0) {\n    return 1;\n}\nreturn 0;',
    web: 'let depth = 0;\nfor (const ch of text) {\n    if (ch === "(") depth += 1;\n    if (ch === ")") depth -= 1;\n    if (depth < 0) return 0;\n}\nreturn depth === 0 ? 1 : 0;',
  },
};

export function functionSolution(lang: CodingLanguage, name: string, signature: string): string {
  const row = FUNCTIONS[name];
  const body = lang === 'web' ? row.web ?? asScript(row.cpp) : row[lang];
  const indented = body.split('\n').map((line) => '    ' + line).join('\n');
  return signature + '\n' + indented + (lang === 'python' ? '' : '\n}');
}

const goMain = (body: string, before = '') =>
  'package main\nimport "fmt"\n' + before + 'func main() {\n    ' + body.split('\n').join('\n    ') + '\n}';
const cppMain = (body: string, before = '') =>
  '#include <iostream>\nusing namespace std;\n' + before + 'int main() {\n    ' + body.split('\n').join('\n    ') + '\n    return 0;\n}';

const STARTS: Record<CodingLanguage, string[]> = {
  python: [
    'print("Ready to build")',
    'price = 12\nquantity = 7\nprint(price * quantity)',
    'score = 85\nif score >= 80:\n    print("Gold")\nelse:\n    print("Silver")',
    'for i in range(1, 5):\n    print(i * 3)',
    'values = [4, 7, 12, 3]\ntotal = 0\nfor value in values:\n    if value % 2 == 0:\n        total += value\nprint(total)',
    'def square(n):\n    return n * n\nprint(square(3) + square(4))',
  ],
  go: [
    goMain('fmt.Println("Ready to build")'),
    goMain('price := 12\nquantity := 7\nfmt.Println(price * quantity)'),
    goMain('score := 85\nif score >= 80 {\n    fmt.Println("Gold")\n} else {\n    fmt.Println("Silver")\n}'),
    goMain('for i := 1; i <= 4; i++ {\n    fmt.Println(i * 3)\n}'),
    goMain('values := []int{4, 7, 12, 3}\ntotal := 0\nfor _, value := range values {\n    if value%2 == 0 {\n        total += value\n    }\n}\nfmt.Println(total)'),
    goMain('fmt.Println(square(3) + square(4))', 'func square(n int) int {\n    return n * n\n}\n'),
  ],
  cpp: [
    cppMain('cout << "Ready to build" << endl;'),
    cppMain('int price = 12;\nint quantity = 7;\ncout << price * quantity << endl;'),
    cppMain('int score = 85;\nif (score >= 80) {\n    cout << "Gold" << endl;\n} else {\n    cout << "Silver" << endl;\n}'),
    cppMain('for (int i = 1; i <= 4; i++) {\n    cout << i * 3 << endl;\n}'),
    cppMain('int values[4] = {4, 7, 12, 3};\nint total = 0;\nfor (int i = 0; i < 4; i++) {\n    if (values[i] % 2 == 0) {\n        total += values[i];\n    }\n}\ncout << total << endl;'),
    cppMain('cout << square(3) + square(4) << endl;', 'int square(int n) {\n    return n * n;\n}\n'),
  ],
  web: [
    'console.log("Ready to build");',
    'const price = 12;\nconst quantity = 7;\nconsole.log(price * quantity);',
    'const score = 85;\nif (score >= 80) {\n    console.log("Gold");\n} else {\n    console.log("Silver");\n}',
    'for (let i = 1; i <= 4; i++) {\n    console.log(i * 3);\n}',
    'const values = [4, 7, 12, 3];\nlet total = 0;\nfor (const value of values) {\n    if (value % 2 === 0) total += value;\n}\nconsole.log(total);',
    'function square(n) {\n    return n * n;\n}\nconsole.log(square(3) + square(4));',
  ],
};

/** Library labs ask the learner to adapt a worked example. Each row lists what changes, in pairs. */
const ADAPTATIONS: Record<CodingLanguage, string[][]> = {
  python: [
    ['3, 4', '0, 12'], ['{"name":"Mira","level":4}', '{"xp":75}', 'row["name"]', 'row["xp"]'], ['item42', 'zone204'],
    ['[2, 3], [4, 5]', '[1, 2], [4, 8]'], [], ['2, 4, 6', '3, 6, 12'], ['3, 8', '7, 9', 'p.x +', 'p.x *'], ['<I', '<H'],
    ['Hi', 'AB'], ['Orbit', 'Studio', 'read(3)', 'read(4)'],
  ],
  go: [
    ['score', 'XP', ', 7', ', 48'], ['17.0 / 4', '29.0 / 6'], ['studio', 'nova'], ['42', '105', '+ 1', '+ 7'],
    ['8, 3, 5', '6, 9, 2, 1'], ['1, 3, 5', '8, 13, 21'], ['a:b:c', 'a/b/c/d', '":"', '"/"'], ['"Go"', '"Hi"'],
    ['car57', 'bot708'], ['art', 'maps', 'hero.obj', 'sky.json'],
  ],
  cpp: [
    ['3, 5, 7', '2, 5, 9', 'sum = 0', 'sum = 1', '+=', '*='], ['81', '169'], ['Studio', 'Blueprint'], ["'a'", "'q'"],
    ['score', 'level', '42', '17'], ['31', '51', '+ 2', '* 2'], ['setw(3) << 5', 'setw(4) << 7'], ['Ready', 'Online'],
  ],
  web: [
    ['4, 5, 8', '1, 3, 5, 6', '===0', '===1'], ['price":7', 'count":6', 'item.price * 3', 'item.count * item.count'],
    ['banana', 'studio'], ['AB-123', 'zone204'],
  ],
};

export function programSolution(lang: CodingLanguage, library: boolean, index: number, example: string): string {
  if (!library) return STARTS[lang][index];
  const edits = ADAPTATIONS[lang][index];
  let code = example;
  for (let i = 0; i < edits.length; i += 2) code = code.replace(edits[i], edits[i + 1]);
  return code;
}

const page = (title: string, style: string, body: string, script = '') =>
  `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
</head>
<body>

<style>
body { font-family: sans-serif; margin: 0 auto; max-width: 960px; padding: 20px; }
${style}
</style>

${body}
${script ? `\n<script>\n${script}\n</script>\n` : ''}
</body>
</html>`;

const GRID = '.cards { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }';

/** One complete page per website capstone. Blank lines separate the pieces the help panel reveals. */
export const SITE_SOLUTIONS: string[] = [
  page(
    'Mira Vale, 3D artist',
    '#work { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); }',
    `<header>
<nav><a href="#work">Work</a></nav>
</header>

<main>
<h1>Mira Vale</h1>
<section id="work">
<article><h2>Harbor crane</h2><p>Hard-surface model.</p></article>
<article><h2>Forest level</h2><p>Playable blockout.</p></article>
<article><h2>Signal drone</h2><p>Animated prop.</p></article>
</section>
</main>

<footer>Contact me for commissions.</footer>`
  ),
  page(
    'Ticket calculator',
    'button { padding: 8px 14px; }',
    `<main>
<h1>Ticket calculator</h1>
<label for="qty">Tickets</label>
<input id="qty" type="number" value="1">
<button id="buy">Work out total</button>
<p>Total: <output id="total">0</output></p>
</main>`,
    `document.querySelector('#buy').addEventListener('click', () => {
  const quantity = document.querySelector('#qty').valueAsNumber || 0;
  document.querySelector('#total').textContent = Math.max(0, quantity) * 12;
});`
  ),
  page(
    'Task board',
    'li { cursor: pointer; padding: 6px 0; }',
    `<main>
<h1>Task board</h1>
<label for="task">New task</label>
<input id="task">
<button id="add">Add</button>
<ul id="tasks"></ul>
</main>`,
    `document.querySelector('#add').addEventListener('click', () => {
  const field = document.querySelector('#task');
  const text = field.value.trim();
  if (!text) return;
  const item = document.createElement('li');
  item.textContent = text;
  item.addEventListener('click', () => item.remove());
  document.querySelector('#tasks').append(item);
  field.value = '';
});`
  ),
  page(
    'Studio store',
    GRID,
    `<header><strong>Studio store</strong></header>

<main>
<h1>Desk essentials</h1>
<div class="cards">
<article><h2>Tea</h2><p>4</p><button id="tea">Add tea</button></article>
<article><h2>Mug</h2><p>9</p><button id="mug">Add mug</button></article>
<article><h2>Bag</h2><p>18</p><button id="bag">Add bag</button></article>
</div>
<p>Total: <span id="total">0</span></p>
<button id="reset">Clear cart</button>
</main>

<footer>Free pickup at the studio.</footer>`,
    `let total = 0;
function show() {
  document.querySelector('#total').textContent = total;
}
for (const [id, price] of [['tea', 4], ['mug', 9], ['bag', 18]]) {
  document.querySelector('#' + id).addEventListener('click', () => { total += price; show(); });
}
document.querySelector('#reset').addEventListener('click', () => { total = 0; show(); });`
  ),
  page(
    'Recipe finder',
    GRID,
    `<header><strong>Recipe finder</strong></header>

<main>
<h1>What shall we cook?</h1>
<label for="search">Search recipes</label>
<input id="search">
<div class="cards">
<article><h2>Apple pie</h2></article>
<article><h2>Tomato soup</h2></article>
<article><h2>Apple tart</h2></article>
</div>
</main>

<footer>Three recipes for the weekend.</footer>`,
    `document.querySelector('#search').addEventListener('input', (event) => {
  const word = event.target.value.toLowerCase();
  document.querySelectorAll('article').forEach((card) => {
    card.hidden = !card.textContent.toLowerCase().includes(word);
  });
});`
  ),
  page(
    'Travel booking',
    '@media (min-width: 600px) { form { display: flex; gap: 16px; } }',
    `<header><strong>Coastline trips</strong></header>

<main>
<h1>Plan your stay</h1>
<section><h2>Black Sea coast</h2><p>Forests, cliffs and quiet harbors.</p></section>
<label for="nights">Nights</label>
<input id="nights" type="number" value="1">
<label for="guests">Guests</label>
<input id="guests" type="number" value="1">
<button id="quote">Get a price</button>
<p>Price: <span id="total"></span></p>
</main>

<footer>Prices are per guest, per night.</footer>`,
    `document.querySelector('#quote').addEventListener('click', () => {
  const nights = document.querySelector('#nights').valueAsNumber;
  const guests = document.querySelector('#guests').valueAsNumber;
  const valid = nights >= 1 && guests >= 1;
  document.querySelector('#total').textContent = valid ? nights * guests * 45 : 'Invalid';
});`
  ),
  page(
    'Photo gallery',
    '@media (max-width: 600px) { svg { width: 100%; } }',
    `<header><strong>Gallery</strong></header>

<main>
<h1>Three skies</h1>
<figure><svg viewBox="0 0 60 40" width="300"><rect width="60" height="40" fill="orange"/></svg><figcaption>Dawn</figcaption></figure>
<figure><svg viewBox="0 0 60 40" width="300"><rect width="60" height="40" fill="skyblue"/></svg><figcaption>Noon</figcaption></figure>
<figure><svg viewBox="0 0 60 40" width="300"><rect width="60" height="40" fill="navy"/></svg><figcaption>Night</figcaption></figure>
<button id="prev">Previous</button>
<button id="next">Next</button>
</main>

<footer>Drawn in SVG.</footer>`,
    `const figures = document.querySelectorAll('figure');
let index = 0;
function show(step) {
  index = (index + step + figures.length) % figures.length;
  figures.forEach((figure, i) => { figure.hidden = i !== index; });
}
document.querySelector('#prev').addEventListener('click', () => show(-1));
document.querySelector('#next').addEventListener('click', () => show(1));
show(0);`
  ),
  page(
    'Reading room',
    '@media (max-width: 600px) { button { width: 100%; } }',
    `<header><strong>Reading room</strong></header>

<main>
<h1>Questions</h1>
<button id="q1">When are you open?</button>
<p id="a1" hidden>Every day from nine to six.</p>
<button id="q2">Can I borrow books?</button>
<p id="a2" hidden>Yes, five at a time.</p>
<button id="q3">Is there a quiet room?</button>
<p id="a3" hidden>On the second floor.</p>
</main>

<footer>Ask at the desk for more.</footer>`,
    `let open = 0;
for (const n of [1, 2, 3]) {
  document.querySelector('#q' + n).addEventListener('click', () => {
    open = open === n ? 0 : n;
    for (const k of [1, 2, 3]) document.querySelector('#a' + k).hidden = k !== open;
  });
}`
  ),
];
