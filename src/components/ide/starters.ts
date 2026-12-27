import type { CodingLanguage } from '@/store/useGameStore';
import type { Workspace } from './workspace';

export const STARTER_PROJECTS: Workspace = {
  web: [
    {
      name: 'index.html',
      monacoLang: 'html',
      content: `<div class="card">
  <h1>KeyCraft Web IDE</h1>
  <p>Edit HTML, CSS, and JS — click Run to preview live!</p>
  <button id="boostBtn">Boost XP (+25)</button>
  <div id="score">XP: 0</div>
</div>`,
    },
    {
      name: 'style.css',
      monacoLang: 'css',
      content: `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at top, #162447, #070a14);
  font-family: system-ui, sans-serif;
  color: #f8fafc;
}
.card {
  padding: 28px 34px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(56, 189, 248, 0.4);
  text-align: center;
  backdrop-filter: blur(14px);
}
button {
  margin-top: 12px;
  padding: 10px 20px;
  border-radius: 12px;
  border: none;
  background: linear-gradient(180deg, #38bdf8, #0284c7);
  color: #041927;
  font-weight: 800;
  cursor: pointer;
}
#score {
  margin-top: 14px;
  font-weight: 700;
  color: #34d399;
}`,
    },
    {
      name: 'app.js',
      monacoLang: 'javascript',
      content: `let xp = 0;
const btn = document.getElementById('boostBtn');
const score = document.getElementById('score');

btn.addEventListener('click', () => {
  xp += 25;
  score.textContent = 'XP: ' + xp;
});
console.log('Web App Initialized!');`,
    },
  ],
  python: [
    {
      name: 'main.py',
      monacoLang: 'python',
      content: `# KeyCraft Python IDE
hero = "Nova"
power = 45
bonus = power * 2

print(f"Hero {hero} ready with {bonus} power!")
for wave in range(1, 4):
    print(f"Clearing wave {wave}...")`,
    },
  ],
  go: [
    {
      name: 'main.go',
      monacoLang: 'go',
      content: `package main

import "fmt"

func main() {
    studio := "KeyCraft Go IDE"
    workers := 4
    fmt.Println("Booting", studio)
    fmt.Println("Active workers:", workers)
}`,
    },
  ],
  cpp: [
    {
      name: 'HeroActor.cpp',
      monacoLang: 'cpp',
      content: `#include <iostream>

int main() {
    int health = 100;
    int shield = 50;
    int total = health + shield;
    std::cout << "Hero Total Defense: " << total << std::endl;
    return 0;
}`,
    },
  ],
};

export const LANGUAGES: { id: CodingLanguage; label: string; engine: string; fileHint: string }[] = [
  { id: 'web', label: 'HTML / CSS / JS', engine: 'Web workspace', fileHint: 'menu.js' },
  { id: 'python', label: 'Python', engine: 'MicroPython, WebAssembly', fileHint: 'helpers.py' },
  { id: 'go', label: 'Go', engine: 'Yaegi, WebAssembly', fileHint: 'extra.go' },
  { id: 'cpp', label: 'C++', engine: 'JSCPP, C++ subset', fileHint: 'extra.cpp' },
];

/** Code that waits for standard input, so an empty input box can be pointed out before the run. */
export const READS_INPUT: Partial<Record<CodingLanguage, RegExp>> = {
  python: /\binput\s*\(|sys\.stdin/,
  go: /\bfmt\.F?[Ss]can|os\.Stdin/,
  cpp: /\bcin\b/,
};

/** `?lang=python` on this page, in the offline file's hash, or on the site page that frames this one. */
export function requestedLanguage(): CodingLanguage | undefined {
  const queries = [window.location.search, window.location.hash.split('?')[1]];
  try {
    if (window.parent !== window) queries.push(window.parent.location.search);
  } catch {
    // Framed by another site, which has nothing to ask for.
  }
  const wanted = queries.map((query) => new URLSearchParams(query).get('lang')?.toLowerCase()).find(Boolean);
  if (wanted === 'html' || wanted === 'css' || wanted === 'javascript') return 'web';
  return LANGUAGES.find((language) => language.id === wanted)?.id;
}
