/** Developer Code Flow: real programs that grow from one line to a whole function. Every page runs as it stands. */
export interface CodeCourse {
  id: string;
  language: string;
  focusKeys: string;
  /** Speed for the first page. Later pages ask for a little more. */
  targetWpm: number;
  pages: [title: string, code: string][];
}

export const CODE_COURSES: CodeCourse[] = [
  {
    id: 'code-python',
    language: 'Python',
    focusKeys: ': ( ) [ ]',
    targetWpm: 18,
    pages: [
      ['First output', `name = "Ada"
print("Hello", name)`],
      ['Counting loop', `total = 0
for n in range(1, 6):
    total += n
print(total)`],
      ['A function', `def area(width, height):
    return width * height

print(area(4, 7))`],
      ['Decisions', `def grade(score):
    if score >= 90:
        return "gold"
    elif score >= 70:
        return "silver"
    return "bronze"

print(grade(84))`],
      ['List building', `prices = [12, 30, 8, 45]
cheap = [p for p in prices if p < 20]
print(len(cheap), sum(cheap))`],
      ['Dictionary count', `text = "blender mesh"
counts = {}
for letter in text:
    counts[letter] = counts.get(letter, 0) + 1
print(counts["e"])`],
      ['A class', `class Counter:
    def __init__(self):
        self.value = 0

    def add(self, step=1):
        self.value += step
        return self.value

counter = Counter()
print(counter.add(), counter.add(4))`],
      ['Handling errors', `def to_number(text):
    try:
        return int(text)
    except ValueError:
        return None

for item in ["42", "x7", "-3"]:
    print(item, to_number(item))`],
      ['Binary search', `def find(items, target):
    low, high = 0, len(items) - 1
    while low <= high:
        middle = (low + high) // 2
        if items[middle] == target:
            return middle
        if items[middle] < target:
            low = middle + 1
        else:
            high = middle - 1
    return -1

print(find([2, 5, 9, 14, 20], 14))`],
      ['Grid paths', `def count_paths(grid):
    rows, cols = len(grid), len(grid[0])
    paths = [[0] * cols for _ in range(rows)]
    paths[0][0] = 1
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == "#":
                paths[r][c] = 0
                continue
            if r > 0:
                paths[r][c] += paths[r - 1][c]
            if c > 0:
                paths[r][c] += paths[r][c - 1]
    return paths[-1][-1]

print(count_paths(["...", ".#.", "..."]))`],
    ],
  },
  {
    id: 'code-typescript',
    language: 'TypeScript',
    focusKeys: '{ } => ;',
    targetWpm: 18,
    pages: [
      ['Typed values', `const player: string = "Ada";
let lives: number = 3;
console.log(player, lives);`],
      ['Arrow function', `const double = (n: number): number => n * 2;
console.log([1, 2, 3].map(double));`],
      ['An interface', `interface Point {
  x: number;
  y: number;
}

const origin: Point = { x: 0, y: 0 };
console.log(origin.x + origin.y);`],
      ['Union types', `type Mode = "edit" | "object";

function toggle(mode: Mode): Mode {
  return mode === "edit" ? "object" : "edit";
}

console.log(toggle("edit"));`],
      ['Filter and reduce', `const scores = [40, 85, 92, 67];
const passed = scores.filter((s) => s >= 60);
const sum = passed.reduce((a, b) => a + b, 0);
console.log(Math.round(sum / passed.length));`],
      ['Generics', `function last<T>(items: T[]): T | undefined {
  return items[items.length - 1];
}

console.log(last(["mesh", "light", "camera"]));
console.log(last<number>([]));`],
      ['A class', `class Wallet {
  private gems = 0;

  add(amount: number): void {
    if (amount > 0) this.gems += amount;
  }

  get balance(): number {
    return this.gems;
  }
}

const wallet = new Wallet();
wallet.add(25);
console.log(wallet.balance);`],
      ['Async work', `const wait = (ms: number) =>
  new Promise<void>((done) => setTimeout(done, ms));

async function load(names: string[]) {
  for (const name of names) {
    await wait(5);
    console.log(\`Loaded \${name}\`);
  }
}

await load(["mesh", "sound"]);`],
      ['Grouping data', `type Item = { kind: string; cost: number };

function totals(items: Item[]): Record<string, number> {
  const result: Record<string, number> = {};
  for (const { kind, cost } of items) {
    result[kind] = (result[kind] ?? 0) + cost;
  }
  return result;
}

console.log(totals([
  { kind: "tool", cost: 8 },
  { kind: "tool", cost: 5 },
  { kind: "skin", cost: 20 },
]));`],
      ['Event emitter', `type Listener<T> = (value: T) => void;

class Signal<T> {
  private listeners = new Set<Listener<T>>();

  on(listener: Listener<T>): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(value: T): void {
    this.listeners.forEach((run) => run(value));
  }
}

const score = new Signal<number>();
const stop = score.on((n) => console.log("Score:", n));
score.emit(10);
stop();
score.emit(20);`],
    ],
  },
  {
    id: 'code-go',
    language: 'Go',
    focusKeys: ':= { } ( )',
    targetWpm: 17,
    pages: [
      ['Hello, Go', `package main

import "fmt"

func main() {
    fmt.Println("Hello, Go")
}`],
      ['Short variables', `package main

import "fmt"

func main() {
    width, height := 6, 7
    fmt.Println(width * height)
}`],
      ['Loops', `package main

import "fmt"

func main() {
    sum := 0
    for i := 1; i <= 10; i++ {
        sum += i
    }
    fmt.Println(sum)
}`],
      ['Functions', `package main

import "fmt"

func clamp(n, low, high int) int {
    if n < low {
        return low
    }
    if n > high {
        return high
    }
    return n
}

func main() {
    fmt.Println(clamp(12, 0, 10))
}`],
      ['Slices', `package main

import "fmt"

func main() {
    tools := []string{"move", "rotate"}
    tools = append(tools, "scale")
    for i, tool := range tools {
        fmt.Println(i, tool)
    }
}`],
      ['Maps', `package main

import "fmt"

func main() {
    stock := map[string]int{"gem": 4}
    stock["key"]++
    if count, ok := stock["key"]; ok {
        fmt.Println("keys:", count)
    }
}`],
      ['Structs', `package main

import "fmt"

type Player struct {
    Name  string
    Lives int
}

func (p *Player) Hit() {
    if p.Lives > 0 {
        p.Lives--
    }
}

func main() {
    p := Player{Name: "Ada", Lives: 3}
    p.Hit()
    fmt.Println(p.Name, p.Lives)
}`],
      ['Errors', `package main

import (
    "errors"
    "fmt"
)

func divide(a, b float64) (float64, error) {
    if b == 0 {
        return 0, errors.New("division by zero")
    }
    return a / b, nil
}

func main() {
    if _, err := divide(4, 0); err != nil {
        fmt.Println(err)
    }
}`],
      ['Interfaces', `package main

import "fmt"

type Shape interface {
    Area() float64
}

type Box struct{ W, H float64 }

func (b Box) Area() float64 { return b.W * b.H }

func total(shapes []Shape) float64 {
    sum := 0.0
    for _, s := range shapes {
        sum += s.Area()
    }
    return sum
}

func main() {
    fmt.Println(total([]Shape{Box{2, 3}, Box{4, 5}}))
}`],
      ['Channels', `package main

import "fmt"

func square(in <-chan int, out chan<- int) {
    for n := range in {
        out <- n * n
    }
    close(out)
}

func main() {
    in, out := make(chan int), make(chan int)
    go square(in, out)
    go func() {
        for i := 1; i <= 4; i++ {
            in <- i
        }
        close(in)
    }()
    for result := range out {
        fmt.Println(result)
    }
}`],
    ],
  },
  {
    id: 'code-cpp',
    language: 'C++',
    focusKeys: '<< :: { } ;',
    targetWpm: 16,
    pages: [
      ['First program', `#include <iostream>

int main() {
    std::cout << "Hello, C++";
    return 0;
}`],
      ['Variables', `#include <iostream>

int main() {
    int width = 8;
    int height = 5;
    std::cout << width * height;
    return 0;
}`],
      ['For loop', `#include <iostream>

int main() {
    int sum = 0;
    for (int i = 1; i <= 10; i++) {
        sum += i;
    }
    std::cout << sum;
    return 0;
}`],
      ['Functions', `#include <iostream>

int larger(int a, int b) {
    if (a > b) {
        return a;
    }
    return b;
}

int main() {
    std::cout << larger(14, 9);
    return 0;
}`],
      ['Arrays', `#include <iostream>

int main() {
    int scores[4] = {40, 85, 92, 67};
    int best = scores[0];
    for (int i = 1; i < 4; i++) {
        if (scores[i] > best) {
            best = scores[i];
        }
    }
    std::cout << best;
    return 0;
}`],
      ['While loop', `#include <iostream>

int main() {
    int n = 27;
    int steps = 0;
    while (n != 1) {
        n = n % 2 == 0 ? n / 2 : 3 * n + 1;
        steps++;
    }
    std::cout << steps;
    return 0;
}`],
      ['Recursion', `#include <iostream>

int power(int base, int exponent) {
    if (exponent == 0) {
        return 1;
    }
    return base * power(base, exponent - 1);
}

int main() {
    std::cout << power(2, 10);
    return 0;
}`],
      ['Prime numbers', `#include <iostream>

bool isPrime(int n) {
    if (n < 2) {
        return false;
    }
    for (int d = 2; d * d <= n; d++) {
        if (n % d == 0) {
            return false;
        }
    }
    return true;
}

int main() {
    for (int i = 1; i <= 20; i++) {
        if (isPrime(i)) {
            std::cout << i << " ";
        }
    }
    return 0;
}`],
      ['Sorting', `#include <iostream>

int main() {
    int data[5] = {9, 4, 7, 1, 3};
    for (int i = 0; i < 5; i++) {
        for (int j = i + 1; j < 5; j++) {
            if (data[j] < data[i]) {
                int saved = data[i];
                data[i] = data[j];
                data[j] = saved;
            }
        }
    }
    for (int i = 0; i < 5; i++) {
        std::cout << data[i] << " ";
    }
    return 0;
}`],
      ['Greatest divisor', `#include <iostream>

int divisor(int a, int b) {
    while (b != 0) {
        int rest = a % b;
        a = b;
        b = rest;
    }
    return a;
}

int main() {
    int pairs[3][2] = {{12, 18}, {35, 14}, {81, 27}};
    for (int i = 0; i < 3; i++) {
        int a = pairs[i][0];
        int b = pairs[i][1];
        std::cout << a << " " << b << ": ";
        std::cout << divisor(a, b) << std::endl;
    }
    return 0;
}`],
    ],
  },
  {
    id: 'code-web',
    language: 'HTML / CSS',
    focusKeys: '< > / { } :',
    targetWpm: 17,
    pages: [
      ['Heading and text', `<h1>Studio</h1>
<p>Build, wire and code.</p>`],
      ['A link', `<nav>
  <a href="#work">Work</a>
  <a href="#contact">Contact</a>
</nav>`],
      ['A list', `<ul class="tools">
  <li>Move</li>
  <li>Rotate</li>
  <li>Scale</li>
</ul>`],
      ['First styles', `body {
  margin: 0;
  font-family: system-ui, sans-serif;
  color: #1f2937;
}`],
      ['A button', `.button {
  padding: 12px 20px;
  border: 0;
  border-radius: 10px;
  background: #0f766e;
  color: white;
}

.button:hover {
  background: #115e59;
}`],
      ['A form', `<form action="/join" method="post">
  <label for="email">Email</label>
  <input id="email" name="email" type="email" required>
  <button type="submit">Join</button>
</form>`],
      ['Flex layout', `.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.toolbar > :last-child {
  margin-left: auto;
}`],
      ['A card', `<article class="card">
  <img src="ship.png" alt="A small sailing ship">
  <h2>Harbor scene</h2>
  <p>Modeled in <strong>Blender</strong>.</p>
  <a class="button" href="/scenes/harbor">Open scene</a>
</article>`],
      ['Responsive grid', `.gallery {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1.5rem;
}

@media (max-width: 640px) {
  .gallery {
    gap: 0.75rem;
    padding-inline: 1rem;
  }
}`],
      ['A whole page', `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Portfolio</title>
    <style>
      main { max-width: 60ch; margin: 4rem auto; }
      h1 { color: #be185d; }
    </style>
  </head>
  <body>
    <main>
      <h1>My projects</h1>
      <ol>
        <li>Harbor scene</li>
        <li>Door puzzle</li>
      </ol>
    </main>
  </body>
</html>`],
    ],
  },
];
