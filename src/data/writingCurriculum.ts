export type FingerId =
  | 'left-pinky'
  | 'left-ring'
  | 'left-middle'
  | 'left-index'
  | 'thumb'
  | 'right-index'
  | 'right-middle'
  | 'right-ring'
  | 'right-pinky';

export interface FingerMapping {
  finger: FingerId;
  label: string;
  keyCode: string;
  needsShift: boolean;
}

const FINGER_LABELS: Record<FingerId, string> = {
  'left-pinky': 'Left Pinky',
  'left-ring': 'Left Ring Finger',
  'left-middle': 'Left Middle Finger',
  'left-index': 'Left Index Finger',
  thumb: 'Thumb (Spacebar)',
  'right-index': 'Right Index Finger',
  'right-middle': 'Right Middle Finger',
  'right-ring': 'Right Ring Finger',
  'right-pinky': 'Right Pinky',
};

const CHAR_MAP: Record<string, { finger: FingerId; keyCode: string; shift?: boolean }> = {
  ' ': { finger: 'thumb', keyCode: 'Space' },
  // Home Row
  a: { finger: 'left-pinky', keyCode: 'KeyA' },
  s: { finger: 'left-ring', keyCode: 'KeyS' },
  d: { finger: 'left-middle', keyCode: 'KeyD' },
  f: { finger: 'left-index', keyCode: 'KeyF' },
  g: { finger: 'left-index', keyCode: 'KeyG' },
  h: { finger: 'right-index', keyCode: 'KeyH' },
  j: { finger: 'right-index', keyCode: 'KeyJ' },
  k: { finger: 'right-middle', keyCode: 'KeyK' },
  l: { finger: 'right-ring', keyCode: 'KeyL' },
  ';': { finger: 'right-pinky', keyCode: 'Semicolon' },
  ':': { finger: 'right-pinky', keyCode: 'Semicolon', shift: true },
  "'": { finger: 'right-pinky', keyCode: 'Quote' },
  '"': { finger: 'right-pinky', keyCode: 'Quote', shift: true },
  // Top Row
  q: { finger: 'left-pinky', keyCode: 'KeyQ' },
  w: { finger: 'left-ring', keyCode: 'KeyW' },
  e: { finger: 'left-middle', keyCode: 'KeyE' },
  r: { finger: 'left-index', keyCode: 'KeyR' },
  t: { finger: 'left-index', keyCode: 'KeyT' },
  y: { finger: 'right-index', keyCode: 'KeyY' },
  u: { finger: 'right-index', keyCode: 'KeyU' },
  i: { finger: 'right-middle', keyCode: 'KeyI' },
  o: { finger: 'right-ring', keyCode: 'KeyO' },
  p: { finger: 'right-pinky', keyCode: 'KeyP' },
  '[': { finger: 'right-pinky', keyCode: 'BracketLeft' },
  '{': { finger: 'right-pinky', keyCode: 'BracketLeft', shift: true },
  ']': { finger: 'right-pinky', keyCode: 'BracketRight' },
  '}': { finger: 'right-pinky', keyCode: 'BracketRight', shift: true },
  // Bottom Row
  z: { finger: 'left-pinky', keyCode: 'KeyZ' },
  x: { finger: 'left-ring', keyCode: 'KeyX' },
  c: { finger: 'left-middle', keyCode: 'KeyC' },
  v: { finger: 'left-index', keyCode: 'KeyV' },
  b: { finger: 'left-index', keyCode: 'KeyB' },
  n: { finger: 'right-index', keyCode: 'KeyN' },
  m: { finger: 'right-index', keyCode: 'KeyM' },
  ',': { finger: 'right-middle', keyCode: 'Comma' },
  '<': { finger: 'right-middle', keyCode: 'Comma', shift: true },
  '.': { finger: 'right-ring', keyCode: 'Period' },
  '>': { finger: 'right-ring', keyCode: 'Period', shift: true },
  '/': { finger: 'right-pinky', keyCode: 'Slash' },
  '?': { finger: 'right-pinky', keyCode: 'Slash', shift: true },
  // Numbers & Symbols
  '`': { finger: 'left-pinky', keyCode: 'Backquote' },
  '1': { finger: 'left-pinky', keyCode: 'Digit1' },
  '!': { finger: 'left-pinky', keyCode: 'Digit1', shift: true },
  '2': { finger: 'left-ring', keyCode: 'Digit2' },
  '@': { finger: 'left-ring', keyCode: 'Digit2', shift: true },
  '3': { finger: 'left-middle', keyCode: 'Digit3' },
  '#': { finger: 'left-middle', keyCode: 'Digit3', shift: true },
  '4': { finger: 'left-index', keyCode: 'Digit4' },
  $: { finger: 'left-index', keyCode: 'Digit4', shift: true },
  '5': { finger: 'left-index', keyCode: 'Digit5' },
  '%': { finger: 'left-index', keyCode: 'Digit5', shift: true },
  '6': { finger: 'right-index', keyCode: 'Digit6' },
  '^': { finger: 'right-index', keyCode: 'Digit6', shift: true },
  '7': { finger: 'right-index', keyCode: 'Digit7' },
  '&': { finger: 'right-index', keyCode: 'Digit7', shift: true },
  '8': { finger: 'right-middle', keyCode: 'Digit8' },
  '*': { finger: 'right-middle', keyCode: 'Digit8', shift: true },
  '9': { finger: 'right-ring', keyCode: 'Digit9' },
  '(': { finger: 'right-ring', keyCode: 'Digit9', shift: true },
  '0': { finger: 'right-pinky', keyCode: 'Digit0' },
  ')': { finger: 'right-pinky', keyCode: 'Digit0', shift: true },
  '-': { finger: 'right-pinky', keyCode: 'Minus' },
  _: { finger: 'right-pinky', keyCode: 'Minus', shift: true },
  '=': { finger: 'right-pinky', keyCode: 'Equal' },
  '+': { finger: 'right-pinky', keyCode: 'Equal', shift: true },
};

export function getFingerForChar(char: string): FingerMapping {
  const isUpper = /^[A-Z]$/.test(char);
  const lower = char.toLowerCase();
  const entry = CHAR_MAP[char] ?? CHAR_MAP[lower];
  if (!entry) {
    return {
      finger: 'right-index',
      label: FINGER_LABELS['right-index'],
      keyCode: 'Space',
      needsShift: false,
    };
  }
  const needsShift = Boolean(isUpper || entry.shift);
  return {
    finger: entry.finger,
    label: needsShift ? `${FINGER_LABELS[entry.finger]} + Shift` : FINGER_LABELS[entry.finger],
    keyCode: entry.keyCode,
    needsShift,
  };
}

export interface WritingPage {
  pageNumber: number; // 1..10
  title: string;
  targetWpm: number;
  text: string;
}

export interface WritingChapterMeta {
  id: string;
  partNumber: number; // 1..8
  chapterNumber: number; // 1..20
  title: string;
  focusKeys: string;
  targetWpm: number;
  pageCount: number; // 10
  isBoss?: boolean;
  bossName?: string;
}

export interface WritingPart {
  partNumber: number;
  title: string;
  subtitle: string;
  badge: string;
  isSecret?: boolean;
  chapters: WritingChapterMeta[];
}

interface ChapterSeed {
  title: string;
  focusKeys: string;
  tokens: string[];
  targetWpm: number;
}

const PART_SEEDS: Array<{
  title: string;
  subtitle: string;
  badge: string;
  isSecret?: boolean;
  chapters: ChapterSeed[];
}> = [
  {
    title: 'Part 1: Home Row & 10-Finger Foundations',
    subtitle: 'Anchor your fingers on ASDF JKL; and build effortless zero-look rhythm.',
    badge: 'Foundations • 200 Pages',
    chapters: [
      { title: 'F & J Index Anchors', focusKeys: 'F • J', tokens: ['f', 'j', 'ff', 'jj', 'fj', 'jf', 'ffj', 'jjf'], targetWpm: 20 },
      { title: 'D & K Middle Fingers', focusKeys: 'D • K', tokens: ['d', 'k', 'dd', 'kk', 'dk', 'kd', 'fd', 'jk'], targetWpm: 22 },
      { title: 'F J D K Four-Finger Flow', focusKeys: 'F J D K', tokens: ['fj', 'dk', 'fd', 'jk', 'dfj', 'kjd', 'fdk', 'jdf'], targetWpm: 25 },
      { title: 'S & L Ring Fingers', focusKeys: 'S • L', tokens: ['s', 'l', 'ss', 'll', 'sl', 'ls', 'sd', 'lk'], targetWpm: 25 },
      { title: 'A & ; Pinky Anchors', focusKeys: 'A • ;', tokens: ['a', ';', 'aa', 'a;', 'as', 'la', 'sad', 'all'], targetWpm: 25 },
      { title: 'Full Home Row ASDF JKL;', focusKeys: 'ASDF JKL;', tokens: ['asdf', 'jkl;', 'sad', 'lad', 'ask', 'fall', 'flask', 'salad'], targetWpm: 28 },
      { title: 'G & H Inner Index Reach', focusKeys: 'G • H', tokens: ['fg', 'jh', 'gh', 'hg', 'glad', 'half', 'hall', 'gash'], targetWpm: 28 },
      { title: 'Home Row Real Words I', focusKeys: 'ASDFGHJKL', tokens: ['ask', 'all', 'dad', 'fall', 'flag', 'glad', 'half', 'dash'], targetWpm: 30 },
      { title: 'Home Row Real Words II', focusKeys: 'ASDFGHJKL', tokens: ['flash', 'glass', 'salad', 'shall', 'slash', 'flask', 'had', 'has'], targetWpm: 32 },
      { title: 'Hand Alternation Rhythm', focusKeys: 'L ↔ R', tokens: ['aj', 'sk', 'dl', 'fj', 'gh', 'al', 'dk', 'sj'], targetWpm: 34 },
      { title: 'Double Letter Control', focusKeys: 'FF DD SS LL', tokens: ['fall', 'all', 'hall', 'add', 'glass', 'lass', 'shall', 'off'], targetWpm: 35 },
      { title: 'Home Row Bigrams', focusKeys: 'AS DF JK LA', tokens: ['as', 'df', 'jk', 'la', 'sa', 'ha', 'ga', 'da'], targetWpm: 36 },
      { title: 'Home Row Trigrams', focusKeys: 'ASK ALL HAD', tokens: ['ask', 'all', 'had', 'has', 'sad', 'lad', 'fad', 'lag'], targetWpm: 38 },
      { title: 'Left Hand Endurance', focusKeys: 'A S D F G', tokens: ['as', 'sad', 'fad', 'gas', 'dad', 'add', 'gag', 'sag'], targetWpm: 38 },
      { title: 'Right Hand Endurance', focusKeys: 'H J K L ;', tokens: ['jk', 'kl', 'hj', 'lk', 'hl', 'jh', 'kj', 'll'], targetWpm: 38 },
      { title: 'Short Home Phrases', focusKeys: 'Phrases', tokens: ['a glad lad', 'ask dad', 'a glass flask', 'half a salad', 'a fast dash'], targetWpm: 40 },
      { title: 'Zero-Error Precision', focusKeys: '100% Acc', tokens: ['flask', 'salad', 'slash', 'shall', 'glass', 'flash', 'glad'], targetWpm: 40 },
      { title: 'Home Rhythm 35 WPM', focusKeys: '35 WPM', tokens: ['all lads ask dad', 'a flash of glass', 'dash past the hall'], targetWpm: 35 },
      { title: 'Home Speed 45 WPM', focusKeys: '45 WPM', tokens: ['glad lads shall ask', 'a half glass flask', 'fall as fast as ash'], targetWpm: 45 },
      { title: 'Part 1 Home Mastery', focusKeys: 'Mastery', tokens: ['asdf jkl;', 'glad flash glass', 'ask all lads half a salad'], targetWpm: 50 },
    ],
  },
  {
    title: 'Part 2: Top Row & Fluid Word Velocity',
    subtitle: 'Unlock QWERTYUIOP and transition smoothly into rapid real-word typing.',
    badge: 'Velocity • 200 Pages',
    chapters: [
      { title: 'E & I Middle Reach', focusKeys: 'E • I', tokens: ['de', 'ki', 'ed', 'ik', 'side', 'like', 'life', 'file'], targetWpm: 32 },
      { title: 'R & U Index Reach', focusKeys: 'R • U', tokens: ['fr', 'ju', 'rf', 'uj', 'fire', 'rule', 'user', 'sure'], targetWpm: 34 },
      { title: 'T & Y Inner Top Reach', focusKeys: 'T • Y', tokens: ['ft', 'jy', 'try', 'type', 'stay', 'style', 'fast', 'test'], targetWpm: 36 },
      { title: 'W & O Ring Reach', focusKeys: 'W • O', tokens: ['sw', 'lo', 'word', 'work', 'flow', 'glow', 'slow', 'show'], targetWpm: 36 },
      { title: 'Q & P Pinky Reach', focusKeys: 'Q • P', tokens: ['aq', ';p', 'play', 'ship', 'push', 'loop', 'quit', 'quip'], targetWpm: 38 },
      { title: 'Home + Top Words I', focusKeys: 'Core Words', tokens: ['fire', 'play', 'work', 'flow', 'fast', 'type', 'user', 'true'], targetWpm: 40 },
      { title: 'Home + Top Words II', focusKeys: 'Core Words', tokens: ['power', 'world', 'light', 'right', 'first', 'start', 'ready', 'focus'], targetWpm: 42 },
      { title: 'Action Verbs Sprint', focusKeys: 'Verbs', tokens: ['build', 'write', 'shift', 'scale', 'press', 'focus', 'craft', 'spark'], targetWpm: 44 },
      { title: 'Common Prefixes', focusKeys: 're- pre- pro-', tokens: ['reset', 'reply', 'press', 'pro', 'proof', 'replay', 'preheat', 'rewrite'], targetWpm: 45 },
      { title: 'Common Suffixes', focusKeys: '-er -ed -ly', tokens: ['faster', 'typed', 'cleanly', 'player', 'wired', 'safely', 'higher', 'purely'], targetWpm: 46 },
      { title: 'Tech Vocabulary I', focusKeys: 'Dev Words', tokens: ['query', 'route', 'state', 'props', 'style', 'pixel', 'layer', 'asset'], targetWpm: 48 },
      { title: 'Top Row Bigrams', focusKeys: 'ER TI OR OU', tokens: ['her', 'tier', 'for', 'our', 'port', 'sort', 'four', 'tour'], targetWpm: 48 },
      { title: 'Left Top Reach', focusKeys: 'Q W E R T', tokens: ['were', 'tree', 'west', 'rest', 'test', 'drew', 'fret', 'steer'], targetWpm: 48 },
      { title: 'Right Top Reach', focusKeys: 'Y U I O P', tokens: ['you', 'your', 'loop', 'pool', 'polo', 'ploy', 'pulp', 'oil'], targetWpm: 48 },
      { title: 'Fast Phrases I', focusKeys: 'Phrases', tokens: ['write fast', 'ship it', 'pure flow', 'press play', 'true focus'], targetWpm: 50 },
      { title: 'Fast Phrases II', focusKeys: 'Phrases', tokens: ['ready to work', 'type with flow', 'keep it sharp', 'stay light'], targetWpm: 52 },
      { title: 'Velocity 45 WPM', focusKeys: '45 WPM', tokens: ['type fast with pure flow and sharp focus'], targetWpm: 45 },
      { title: 'Velocity 55 WPM', focusKeys: '55 WPM', tokens: ['great creators ship clean work every single day'], targetWpm: 55 },
      { title: 'Velocity 65 WPM', focusKeys: '65 WPM', tokens: ['fluid top row reach turns ideas into rapid output'], targetWpm: 65 },
      { title: 'Part 2 Top Row Mastery', focusKeys: 'Mastery', tokens: ['write pure fluid prose with zero hesitation'], targetWpm: 65 },
    ],
  },
  {
    title: 'Part 3: Bottom Row, Capitals & Full Alphabet',
    subtitle: 'Master ZXCVBNM, opposite-hand Shift capitals, and natural sentence rhythm.',
    badge: 'Fluency • 200 Pages',
    chapters: [
      { title: 'V & M Index Bottom', focusKeys: 'V • M', tokens: ['fv', 'jm', 'move', 'make', 'save', 'view', 'time', 'frame'], targetWpm: 42 },
      { title: 'C & , Middle Bottom', focusKeys: 'C • ,', tokens: ['dc', 'k,', 'code,', 'clean,', 'click,', 'craft,', 'scene,', 'core,'], targetWpm: 44 },
      { title: 'X & . Ring Bottom', focusKeys: 'X • .', tokens: ['sx', 'l.', 'next.', 'text.', 'axis.', 'box.', 'pixel.', 'export.'], targetWpm: 44 },
      { title: 'Z & / Pinky Bottom', focusKeys: 'Z • /', tokens: ['az', ';/', 'zero', 'zoom', 'zone', 'size', 'a/b', 'c/d'], targetWpm: 45 },
      { title: 'B & N Inner Bottom', focusKeys: 'B • N', tokens: ['fb', 'jn', 'blend', 'node', 'branch', 'begin', 'button', 'neon'], targetWpm: 46 },
      { title: 'Full Bottom Row Flow', focusKeys: 'ZXCVBNM', tokens: ['canvas', 'vector', 'matrix', 'branch', 'export', 'zenith', 'combo'], targetWpm: 48 },
      { title: '26-Letter Alphabet Flow', focusKeys: 'A–Z', tokens: ['quick', 'brown', 'fox', 'jumps', 'over', 'lazy', 'dog', 'bright'], targetWpm: 50 },
      { title: 'Pangram Drills', focusKeys: 'Pangrams', tokens: ['the quick brown fox jumps over the lazy dog.'], targetWpm: 52 },
      { title: 'Left Shift Capitals', focusKeys: 'L-Shift', tokens: ['Jump', 'Node', 'Play', 'Mesh', 'Hero', 'Loop', 'Open', 'Unit'], targetWpm: 52 },
      { title: 'Right Shift Capitals', focusKeys: 'R-Shift', tokens: ['Asset', 'Blender', 'Code', 'Delay', 'Event', 'Frame', 'Grab', 'Scale'], targetWpm: 52 },
      { title: 'Proper Nouns & Titles', focusKeys: 'Capitals', tokens: ['Blender', 'Unreal Engine', 'TypeScript', 'KeyCraft Studio', 'React Flow'], targetWpm: 55 },
      { title: 'Dialogue & Quotes', focusKeys: '"Quotes"', tokens: ['"Ready?" she asked.', '"Launch now!"', '"Hold the line."'], targetWpm: 55 },
      { title: 'Periods & Commas', focusKeys: ', .', tokens: ['Clean, crisp, and fast.', 'Focus, breathe, and ship.'], targetWpm: 58 },
      { title: 'Questions & Exclamations', focusKeys: '? !', tokens: ['Ready to ship?', 'Combo x5!', 'Can you beat 70 WPM?'], targetWpm: 58 },
      { title: 'Natural Sentences I', focusKeys: 'Sentences', tokens: ['Every shortcut you master saves hours of creative energy.'], targetWpm: 60 },
      { title: 'Natural Sentences II', focusKeys: 'Sentences', tokens: ['Smooth rhythm and clean accuracy always beat frantic typing.'], targetWpm: 62 },
      { title: 'Fluency 60 WPM', focusKeys: '60 WPM', tokens: ['Build worlds in 3D, wire Blueprints, and ship clean code.'], targetWpm: 60 },
      { title: 'Fluency 70 WPM', focusKeys: '70 WPM', tokens: ['Zero-look touch typing unlocks pure creative flow state.'], targetWpm: 70 },
      { title: 'Fluency 80 WPM', focusKeys: '80 WPM', tokens: ['Master all twenty-six letters with effortless precision.'], targetWpm: 80 },
      { title: 'Part 3 Alphabet Mastery', focusKeys: 'Mastery', tokens: ['The quick brown fox jumps over the lazy dog at 80 WPM!'], targetWpm: 80 },
    ],
  },
  {
    title: 'Part 4: Numbers, Symbols & Developer Speed',
    subtitle: 'Conquer numbers, brackets, operators, TypeScript, Unreal C++, and Git CLI.',
    badge: 'Dev Speed • 200 Pages',
    chapters: [
      { title: 'Numbers 1–5', focusKeys: '1 2 3 4 5', tokens: ['12', '34', '45', '123', '234', '345', '15', '24'], targetWpm: 45 },
      { title: 'Numbers 6–0', focusKeys: '6 7 8 9 0', tokens: ['67', '89', '90', '678', '789', '890', '60', '70'], targetWpm: 45 },
      { title: 'Full Number Row', focusKeys: '0–9', tokens: ['100', '250', '404', '2026', '1080', '60fps', '3000'], targetWpm: 50 },
      { title: 'Parentheses ()', focusKeys: '( )', tokens: ['run()', 'init(1)', 'calc(x, y)', 'play()', 'clamp(0, 1)'], targetWpm: 52 },
      { title: 'Brackets & Braces [] {}', focusKeys: '[ ] { }', tokens: ['arr[0]', '{ ok: true }', 'items[i]', '{ x: 1, y: 2 }'], targetWpm: 52 },
      { title: 'Math & Logic Operators', focusKeys: '= + - * /', tokens: ['x = a + b', 'hp -= 25', 'vel = spd * dt', 'a === b'], targetWpm: 55 },
      { title: 'Arrows & Colons', focusKeys: '=> -> ::', tokens: ['(x) => x * 2', 'Actor->Tick()', 'Super::BeginPlay()'], targetWpm: 55 },
      { title: 'Strings & Backticks', focusKeys: '\' " `', tokens: ["'ready'", '"Hello UE5"', '`xp: ${xp}`'], targetWpm: 55 },
      { title: 'camelCase Identifiers', focusKeys: 'camelCase', tokens: ['playerSpeed', 'deltaTime', 'activeTrack', 'nextLesson'], targetWpm: 60 },
      { title: 'snake_case & CONSTANTS', focusKeys: 'UPPER_CASE', tokens: ['MAX_HEARTS', 'API_URL', 'spawn_mesh', 'node_id'], targetWpm: 60 },
      { title: 'TypeScript Functions', focusKeys: 'TS', tokens: ['export function boost(v: number): number { return v * 2; }'], targetWpm: 62 },
      { title: 'React JSX Snippets', focusKeys: 'JSX', tokens: ['<button onClick={onPlay} className="duo-btn">Play</button>'], targetWpm: 62 },
      { title: 'Unreal C++ Syntax', focusKeys: 'UE5 C++', tokens: ['UPROPERTY(EditAnywhere) float MaxHealth = 100.f;'], targetWpm: 62 },
      { title: 'Git & CLI Commands', focusKeys: 'Git CLI', tokens: ['git commit -m "feat: add 10-finger typing academy"'], targetWpm: 65 },
      { title: 'JSON & API Payloads', focusKeys: 'JSON', tokens: ['{"track":"writing","part":4,"wpm":75,"acc":99}'], targetWpm: 65 },
      { title: 'Markdown Formatting', focusKeys: '**bold** `code`', tokens: ['Use **Shift+A** to spawn `UV Sphere` in *Blender*.'], targetWpm: 68 },
      { title: 'Dev Speed 65 WPM', focusKeys: '65 WPM', tokens: ['const score = items.filter((i) => i.active).length;'], targetWpm: 65 },
      { title: 'Dev Speed 75 WPM', focusKeys: '75 WPM', tokens: ['if (state.compiled && logs.length > 0) return true;'], targetWpm: 75 },
      { title: 'Dev Speed 85 WPM', focusKeys: '85 WPM', tokens: ['npm run build && git push origin main'], targetWpm: 85 },
      { title: 'Part 4 Dev Syntax Mastery', focusKeys: 'Mastery', tokens: ['export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;'], targetWpm: 85 },
    ],
  },
  {
    title: 'Part 5: Real Writing, Copycraft & Grandmaster Sprints',
    subtitle: 'Write crisp docs, commits, game narrative, and microcopy at pro speed.',
    badge: 'Grandmaster • 200 Pages',
    chapters: [
      { title: 'Active Voice Craft', focusKeys: 'Active Voice', tokens: ['The engine renders reflections at sixty frames per second.'], targetWpm: 65 },
      { title: 'Concise Tech Docs', focusKeys: 'README', tokens: ['Run npm install, then launch localhost:3000 to start training.'], targetWpm: 68 },
      { title: 'Git Commit Messages', focusKeys: 'feat: / fix:', tokens: ['feat: add anatomical SVG finger guide to typing studio'], targetWpm: 68 },
      { title: 'Pull Request Summaries', focusKeys: 'PR Notes', tokens: ['Refactored Blueprint evaluator to stream live PIE output logs.'], targetWpm: 70 },
      { title: 'Game Opening Hooks', focusKeys: 'Narrative', tokens: ['Beneath the obsidian skyline, the last beacon flickered to life.'], targetWpm: 70 },
      { title: 'Boss Encounter Intros', focusKeys: 'Boss Lore', tokens: ['The Iron Warden steps from the fog, blade humming with static.'], targetWpm: 72 },
      { title: 'NPC Dialogue Voice', focusKeys: 'Dialogue', tokens: ['"Keep your eyes on the horizon, traveler. Storms move fast here."'], targetWpm: 72 },
      { title: 'Quest & Item Lore', focusKeys: 'Item Lore', tokens: ['Forged from starlight glass, this blade doubles combo speed.'], targetWpm: 74 },
      { title: 'UI Microcopy & Buttons', focusKeys: 'UX Copy', tokens: ['Start Hands-On Practice — learn the shortcut, then execute live.'], targetWpm: 74 },
      { title: 'Clear Bug Reports', focusKeys: 'QA Spec', tokens: ['Expected: Branch spawns at cursor. Actual: offset by viewport pan.'], targetWpm: 75 },
      { title: 'Architecture RFC Notes', focusKeys: 'RFC', tokens: ['Dynamic imports with ssr: false isolate WebGL and Monaco safely.'], targetWpm: 75 },
      { title: 'Steam Store Taglines', focusKeys: 'Copywriting', tokens: ['Master Blender, UE5, VS Code, and fast writing in real sandboxes.'], targetWpm: 78 },
      { title: 'Patch Notes & Changelogs', focusKeys: 'Changelog', tokens: ['v2.0: Added 5-part touch-typing academy with 1,000 progressive pages.'], targetWpm: 78 },
      { title: 'Tutorial UX Copy', focusKeys: 'Onboarding', tokens: ['Hold B and Left Click the grid to place a Branch node instantly.'], targetWpm: 80 },
      { title: 'Incident Postmortems', focusKeys: 'Postmortem', tokens: ['Root cause: function props crossed the RSC boundary on lesson load.'], targetWpm: 80 },
      { title: 'Editorial Polish', focusKeys: 'Editing', tokens: ['Cut filler words until every sentence lands with unmistakable clarity.'], targetWpm: 82 },
      { title: 'Pro Sprint 80 WPM', focusKeys: '80 WPM', tokens: ['Speed without accuracy creates rework; accuracy builds true velocity.'], targetWpm: 80 },
      { title: 'Pro Sprint 90 WPM', focusKeys: '90 WPM', tokens: ['Great software and unforgettable games are built one crisp keystroke at a time.'], targetWpm: 90 },
      { title: 'Pro Sprint 100 WPM', focusKeys: '100 WPM', tokens: ['Trust your muscle memory, relax your wrists, and let your fingers fly.'], targetWpm: 100 },
      { title: 'Grandmaster Capstone', focusKeys: 'Capstone', tokens: ['You have mastered all five parts, one hundred chapters, and one thousand pages!'], targetWpm: 105 },
    ],
  },
  {
    title: 'Part 6: Studio Grandmaster & Speed Championship',
    subtitle: 'Push past 100+ WPM with studio architecture docs, game scripts, and championship sprints.',
    badge: 'Championship • 200 Pages',
    chapters: Array.from({ length: 20 }, (_, idx) => ({
      title: `Championship Sprint #${idx + 1}`,
      focusKeys: `${90 + Math.floor(idx / 2) * 2} WPM`,
      tokens: [
        'Precision keystrokes, calm rhythm, and crystal clarity turn ideas into shipped worlds.',
        'Master Blender, Unreal Engine 5, VS Code, and fast touch-typing at championship velocity.',
      ],
      targetWpm: 90 + Math.floor(idx / 2) * 2,
    })),
  },
  {
    title: 'Part 7: Boss Typing Raids',
    subtitle: '20 Boss Raid chapters — defeat typing bosses across 200 high-intensity pages!',
    badge: 'Boss Raids • 200 Pages',
    chapters: Array.from({ length: 20 }, (_, idx) => ({
      title: `Boss Raid #${idx + 1}: The Phantom Typist`,
      focusKeys: `BOSS • ${85 + idx} WPM`,
      tokens: [
        'Defeat the Phantom Typist with zero typos and relentless home-row velocity!',
        'Every accurate keystroke deals critical damage to the Boss health bar!',
      ],
      targetWpm: 85 + idx,
    })),
  },
  {
    title: 'Part 8: Legend Speedrun Arena',
    subtitle: 'Ultimate 110+ WPM endurance trials for KeyCraft Studio Legends.',
    badge: 'Legend • 200 Pages',
    chapters: Array.from({ length: 20 }, (_, idx) => ({
      title: `Legend Trial #${idx + 1}`,
      focusKeys: `${100 + Math.floor(idx / 2) * 2} WPM`,
      tokens: [
        'Unstoppable speed, calm focus, and studio-grade accuracy define a true KeyCraft Legend.',
        'Ship worlds, wire Blueprints, write clean code, and type faster than thought.',
      ],
      targetWpm: 100 + Math.floor(idx / 2) * 2,
    })),
  },
  {
    title: 'Part 9: Secret Shadow Vault',
    subtitle: 'Forbidden nocturnal trials unlocked only by explorers who found the hidden key.',
    badge: 'Secret Vault • 100 Pages',
    isSecret: true,
    chapters: [
      { title: 'Shadow Cipher I: Obsidian Keys', focusKeys: 'Secret • 85 WPM', tokens: ['The hidden vault opens only for those who listen to the rhythm of the keys.'], targetWpm: 85 },
      { title: 'Shadow Cipher II: Phantom Flow', focusKeys: 'Secret • 90 WPM', tokens: ['Silent fingers glide across glowing keycaps in the midnight studio.'], targetWpm: 90 },
      { title: 'Shadow Cipher III: Neon Matrix', focusKeys: 'Secret • 95 WPM', tokens: ['const vault = unlock("konami", { stealth: true, speed: 99 });'], targetWpm: 95 },
      { title: 'Shadow Cipher IV: Glitch Protocol', focusKeys: 'Secret • 100 WPM', tokens: ['Reality bends when your muscle memory outruns conscious thought.'], targetWpm: 100 },
      { title: 'Shadow Cipher V: Void Blueprint', focusKeys: 'Secret • 105 WPM', tokens: ['Event ShadowPlay -> Branch(isMaster) -> PrintString("Vault Conquered!");'], targetWpm: 105 },
      { title: 'Shadow Cipher VI: Dark Mesh Extrude', focusKeys: 'Secret • 110 WPM', tokens: ['Shift+A spawns the monolith; G+Z lifts it into the astral grid.'], targetWpm: 110 },
      { title: 'Shadow Cipher VII: Hyper Combo', focusKeys: 'Secret • 115 WPM', tokens: ['Zero errors, infinite combo, pure crystalline focus under pressure.'], targetWpm: 115 },
      { title: 'Shadow Cipher VIII: Eclipse Sprint', focusKeys: 'Secret • 120 WPM', tokens: ['When the eclipse falls, only the fastest typists keep the streak alive.'], targetWpm: 120 },
      { title: 'Shadow Cipher IX: Astral Architect', focusKeys: 'Secret • 125 WPM', tokens: ['Architects of code and 3D worlds forge empires at light speed.'], targetWpm: 125 },
      { title: 'FINAL SHADOW BOSS: The Keymaster', focusKeys: 'BOSS • 130 WPM', tokens: ['You have mastered the Secret Shadow Vault. Claim the crown of the Keymaster!'], targetWpm: 130 },
    ],
  },
];

export const WRITING_PARTS: WritingPart[] = PART_SEEDS.map((part, pIdx) => ({
  partNumber: pIdx + 1,
  title: part.title,
  subtitle: part.subtitle,
  badge: part.badge,
  isSecret: part.isSecret,
  chapters: part.chapters.map((ch, cIdx) => {
    const isBoss = Boolean(part.isSecret) || pIdx === 6 || (cIdx + 1) % 10 === 0;
    return {
      id: `writing-p${pIdx + 1}-c${cIdx + 1}`,
      partNumber: pIdx + 1,
      chapterNumber: cIdx + 1,
      title: ch.title,
      focusKeys: ch.focusKeys,
      targetWpm: ch.targetWpm,
      pageCount: 10,
      isBoss,
      bossName: part.isSecret
        ? `Shadow Guardian #${cIdx + 1}`
        : isBoss
        ? `The Phantom Typist (P${pIdx + 1}-C${cIdx + 1})`
        : undefined,
    };
  }),
}));

export const ALL_WRITING_CHAPTERS: WritingChapterMeta[] = WRITING_PARTS.flatMap(
  (p) => p.chapters
);

const CHAPTER_LOOKUP = new Map<
  string,
  { part: WritingPart; chapter: WritingChapterMeta; seed: ChapterSeed }
>();

WRITING_PARTS.forEach((part, pIdx) => {
  part.chapters.forEach((chapter, cIdx) => {
    CHAPTER_LOOKUP.set(chapter.id, {
      part,
      chapter,
      seed: PART_SEEDS[pIdx].chapters[cIdx],
    });
  });
});

function buildDeterministicPageText(seed: ChapterSeed, pageNum: number): string {
  const tokens = seed.tokens;
  // If tokens are already full sentences (length > 22), cycle & pair cleanly
  if (tokens[0].length > 22) {
    const t1 = tokens[(pageNum - 1) % tokens.length];
    const t2 = tokens[pageNum % tokens.length];
    return pageNum >= 7 && t1 !== t2 ? `${t1} ${t2}` : t1;
  }

  // Otherwise build progressive rhythmic drill lines (10..18 tokens growing with pageNum)
  const count = 10 + Math.min(8, pageNum - 1);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const idx = (i * 3 + pageNum * 2 + (i % 2 === 0 ? 0 : 1)) % tokens.length;
    out.push(tokens[idx]);
  }
  return out.join(' ');
}

export function getWritingChapter(chapterId: string): {
  part: WritingPart;
  chapter: WritingChapterMeta;
  pages: WritingPage[];
} | null {
  const found = CHAPTER_LOOKUP.get(chapterId);
  if (!found) return null;

  const pages: WritingPage[] = Array.from({ length: 10 }, (_, idx) => {
    const pageNumber = idx + 1;
    const stageLabel =
      pageNumber <= 3
        ? 'Warm-Up Rhythm'
        : pageNumber <= 6
        ? 'Flow & Accuracy'
        : pageNumber <= 9
        ? 'Speed Builder'
        : 'Chapter Mastery Sprint';
    return {
      pageNumber,
      title: `Page ${pageNumber} — ${stageLabel}`,
      targetWpm: found.seed.targetWpm + Math.floor(idx / 3) * 3,
      text: buildDeterministicPageText(found.seed, pageNumber),
    };
  });

  return {
    part: found.part,
    chapter: found.chapter,
    pages,
  };
}
