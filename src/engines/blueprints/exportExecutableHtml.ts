import type { BlueprintDocument } from './blueprintFile';
import { GraphIndex, INPUT_EVENTS, inputLabel, nodeData } from './documentParts';
import { arenaPreset, type ArenaId } from './pieArena';
import type { BlueprintNodeKind } from './types';
import { ARENA_SOURCE, VM_SOURCE, WORLD_SOURCE } from './vmSource';

/** JSON that is safe inside a script element, whatever text the player typed. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

const INPUT_LABELS: Record<string, string> = {
  input_jump: 'Jump',
  input_right: 'Right',
  input_back: 'Back',
  input_collect: 'Collect',
  input_lane: 'Lane',
  input_dash: 'Dash',
};

const STYLE = String.raw`
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#0b1020;color:#e6edf7;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}
body{display:flex;flex-direction:column;overflow:hidden}
header{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;background:#121a30;border-bottom:1px solid #2b3858}
h1{font-size:17px;margin:0;flex:1 1 120px;min-width:0;overflow-wrap:anywhere}
button,summary{font:inherit;font-weight:600;color:#e6edf7;background:#223052;border:1px solid #4a5d8a;border-radius:8px;min-height:44px;padding:8px 14px;cursor:pointer;touch-action:manipulation}
button:hover,summary:hover{background:#2d3f6b}
:focus-visible{outline:3px solid #ffd166;outline-offset:2px}
main{position:relative;flex:1;min-height:0}
canvas{position:absolute;inset:0;width:100%;height:100%;display:block;outline-offset:-4px;touch-action:none}
#messages{position:absolute;left:12px;top:12px;right:180px;margin:0;padding:0;list-style:none;pointer-events:none;color:#6be5ff;font-weight:700;text-shadow:0 1px 3px #000;overflow-wrap:anywhere}
#watch{position:absolute;right:12px;top:12px;width:156px;max-height:45%;overflow:auto;margin:0;padding:8px 10px;background:#0b1020d9;border:1px solid #3a4a72;border-radius:8px;font-size:13px}
#watch h2{font-size:13px;margin:0 0 4px}
#watch dl{margin:0}
#watch dt{color:#a9b8d8}
#watch dd{margin:0 0 4px;overflow-wrap:anywhere;font-family:ui-monospace,Consolas,monospace}
#error{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);width:min(420px,90%);padding:16px;background:#3d1220;border:2px solid #ff8096;border-radius:10px}
#state{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:26px;font-weight:800;text-shadow:0 2px 6px #000;pointer-events:none}
#bar{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 16px;padding:8px 14px;background:#0f1730;border-bottom:1px solid #2b3858;color:#ffe08a}
#hud{white-space:pre-wrap;color:#e6edf7;font:14px/1.5 ui-monospace,Consolas,monospace}
#result{position:absolute;left:50%;top:22%;transform:translateX(-50%);width:min(340px,86%);padding:14px;text-align:center;background:#121a30f2;border:2px solid #ffd166;border-radius:10px;font-size:18px}
#result button{margin-top:10px}
#touch{position:absolute;inset:auto 12px 12px;display:flex;flex-wrap:wrap;justify-content:center;gap:8px;pointer-events:none}
#touch button{pointer-events:auto;min-width:48px;min-height:48px;background:#223052d9;user-select:none;-webkit-user-select:none;touch-action:none}
kbd{margin-left:4px;color:#a9b8d8;font:13px ui-monospace,Consolas,monospace}
footer{max-height:46%;overflow:auto;padding:8px 14px;background:#121a30;border-top:1px solid #2b3858}
footer p{margin:0 0 8px;color:#c4d0ea}
summary{display:inline-block;list-style:none}
summary::-webkit-details-marker{display:none}
#graph{overflow:auto;margin-top:8px;border:1px solid #2b3858;border-radius:8px;background:#0b1020;max-height:300px}
#graph svg{display:block}
[hidden]{display:none!important}
`;

// Kept as text, like the VM: a function would come out of a bundler minified or tied to its helpers.
const GAME = String.raw`
const $ = (id) => document.getElementById(id);
const canvas = $('view');
const ctx = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const HALF = 50, held = new Set();
let world = new PieWorld(), arena = createArena(), camera = [0, 0], squash = 0, pulse = 0, paused = false, failed = false, time = 0, watchDirty = true, activeNode = '';
let messages = [];
const boxes = new Map();

const vm = createBlueprintVm(DATA.doc, {
  print: (text) => show(text),
  addImpulse(x, y, z) { world.addImpulse(x, y, z); pulse = 1; },
  setLocation(x, y, z) { world.setLocation(x, y, z); pulse = 1; },
  getLocation: () => world.location,
  onNode(id) { activeNode = id; },
  onWire() {},
  onVariable() { watchDirty = true; },
  onError(text) { failed = true; $('error-text').textContent = text; $('error').hidden = false; $('retry').focus(); },
  onAction(kind) { pulse = 1; if (!world.runCourseAction(kind)) show('Picked up a crystal'); },
  spawnPulse() { arena.spawnPulse(); },
});

// The same arena rules as Play in 3D.
function createArena() {
  return new PieArena(DATA.arena, world, {
    overlap: (tag) => vm.overlap(tag),
    note(note) {
      if (note === 'fell') show('You fell. Back to the start.');
      if (note === 'hit') show('A drone hit you.');
      if (note === 'won' || note === 'lost') showResult(note);
    },
  });
}
function showResult(outcome) {
  $('result-text').textContent = outcome === 'won' ? 'You won!' : 'No lives left.';
  $('result').hidden = false;
  if (outcome === 'lost') $('again').focus();
}

function show(text) {
  const last = messages[messages.length - 1];
  if (last && last.text === text) { last.count++; last.until = time + 4; last.dirty = true; return; }
  messages.push({ text, count: 1, until: time + 4, dirty: true, item: null });
  if (messages.length > 8) { const old = messages.shift(); if (old.item) old.item.remove(); }
}
function drawMessages() {
  messages = messages.filter((m) => { if (m.until > time) return true; if (m.item) m.item.remove(); return false; });
  for (const m of messages) {
    if (!m.dirty) continue;
    if (!m.item) { m.item = document.createElement('li'); $('messages').append(m.item); }
    m.item.textContent = m.count > 1 ? m.text + ' ×' + m.count : m.text;
    m.dirty = false;
  }
}
function drawWatch() {
  if (!watchDirty) return;
  watchDirty = false;
  const list = $('variables');
  list.textContent = '';
  for (const [name, value] of Object.entries(vm.variables)) {
    const term = document.createElement('dt'), detail = document.createElement('dd');
    term.textContent = name;
    detail.textContent = typeof value === 'string' ? JSON.stringify(value) : String(value);
    list.append(term, detail);
  }
}

function restart() {
  world = new PieWorld(calm.matches);
  arena = createArena();
  camera = [world.position[0], world.position[1]];
  messages.forEach((m) => m.item && m.item.remove());
  messages = [];
  held.clear();
  time = squash = pulse = 0;
  failed = false;
  watchDirty = true;
  $('error').hidden = true;
  $('result').hidden = true;
  setPaused(false);
  canvas.focus({ preventScroll: true });
  vm.beginPlay();
}
function setPaused(value) {
  paused = value;
  $('pause').textContent = value ? 'Resume' : 'Pause';
  $('state').hidden = !value;
}

/* The world is the one behind Play in 3D: X points away from the camera, Y right, Z up, in cm. */
function step(dt) {
  time += dt;
  arena.frame(vm, dt);
  if (failed) return;
  if (world.impact > 90) squash = Math.min(0.35, world.impact / 1800);
  world.impact = 0;
  squash *= Math.exp(-9 * dt);
  pulse = Math.max(0, pulse - dt * 2.5);
}

const PITCH = 0.5, SIN = Math.sin(PITCH), COS = Math.cos(PITCH), BACK = 760, UP = 470;
let width = 0, height = 0;
function project(x, y, z) {
  const dx = x - camera[0] + BACK, dy = y - camera[1], dz = z - UP;
  const depth = dx * COS - dz * SIN;
  if (depth < 40) return null;
  const scale = Math.min(width * 1.15, height * 1.25, 1100) / depth;
  return [width / 2 + dy * scale, height * 0.52 - (dx * SIN + dz * COS) * scale];
}
function polygon(points, fill, stroke) {
  const flat = points.map((p) => project(p[0], p[1], p[2]));
  if (flat.includes(null)) return;
  ctx.beginPath();
  flat.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}
function drawScene() {
  const ratio = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
  }
  width = w; height = h;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#16213f'); sky.addColorStop(1, '#0b1020');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  const size = 100, cx = Math.floor(camera[0] / size), cy = Math.floor(camera[1] / size);
  ctx.lineWidth = 1;
  for (let i = 14; i >= -9; i--) for (let j = -9; j <= 9; j++) {
    const x = (cx + i) * size, y = (cy + j) * size;
    const even = (((cx + i + cy + j) % 2) + 2) % 2 === 0;
    ctx.globalAlpha = Math.max(0.12, 1 - Math.max(0, i) / 15);
    const pit = arena.preset.pit;
    polygon([[x, y, 0], [x + size, y, 0], [x + size, y + size, 0], [x, y + size, 0]], pit ? (even ? '#4a1a2c' : '#3b1524') : even ? '#1d2a4d' : '#19243f', pit ? '#7a2c44' : '#34467a');
  }
  ctx.globalAlpha = 1;
  // Farthest first. A platform counts from its far edge, so whoever stands on it is drawn later.
  const items = [[world.position[0], drawActor]];
  for (const p of arena.platforms) items.push([p.position[0] + p.spec.size[0] / 2, () => drawPlatform(p)]);
  for (const c of arena.crystals) if (!c.gone) items.push([c.position[0], () => drawCrystal(c.position)]);
  for (const d of arena.drones) if (!d.gone) items.push([d.position[0], () => drawDrone(d.position)]);
  for (const p of arena.pulses) items.push([p.position[0], () => drawPulse(p.position)]);
  for (const b of arena.bursts) items.push([b.at[0], () => drawBurst(b)]);
  if (arena.goal) items.push([arena.goal.position[0] + 70, () => drawGoal(arena.goal.position)]);
  items.sort((a, b) => b[0] - a[0]);
  for (const item of items) { ctx.globalAlpha = 1; ctx.lineWidth = 2; item[1](); }
  ctx.globalAlpha = 1;
}
function circle(x, y, z, radius) {
  const ring = [];
  for (let i = 0; i < 24; i++) ring.push([x + Math.cos(i * Math.PI / 12) * radius, y + Math.sin(i * Math.PI / 12) * radius, z]);
  return ring;
}
// A disc that faces the camera, with its size in cm.
function disc(at, radius, fill) {
  const p = project(at[0], at[1], at[2]), edge = project(at[0], at[1] + radius, at[2]);
  if (!p || !edge) return;
  ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1, edge[0] - p[0]), 0, Math.PI * 2); ctx.fill();
}
function drawPlatform(p) {
  const [x, y, z] = p.position, a = x - p.spec.size[0] / 2, b = x + p.spec.size[0] / 2, c = y - p.spec.size[1] / 2, d = y + p.spec.size[1] / 2;
  polygon([[a, c, z - 24], [a, d, z - 24], [a, d, z], [a, c, z]], '#2b6f9e', '#8fe3ff');
  if (z < UP) polygon([[a, c, z], [b, c, z], [b, d, z], [a, d, z]], '#3f94c9', '#8fe3ff');
}
function drawGoal([x, y, z]) {
  const done = arena.crystals.every((c) => c.gone);
  polygon(circle(x, y, z + 1, 70), done ? '#3ddc8455' : '#ffd16633', done ? '#3ddc84' : '#ffd166');
  polygon(circle(x, y, z + 1, 40), '', done ? '#3ddc84' : '#ffd166');
}
function drawCrystal([x, y, z]) {
  polygon([[x, y, z + 28], [x, y + 18, z], [x, y, z - 28], [x, y - 18, z]], '#67e8f9', '#e0fbff');
  polygon([[x, y, z + 28], [x, y + 18, z], [x, y, z - 28]], '#22b8dd');
}
function drawDrone([x, y, z]) {
  polygon(circle(x, y, 2, 34), '#0005');
  disc([x, y, z], DRONE_RADIUS, '#a3203f');
  disc([x, y, z], DRONE_RADIUS * 0.72, '#3b0d1b');
  disc([x, y, z], DRONE_RADIUS * 0.34, '#ff6b81');
}
function drawPulse([x, y, z]) {
  ctx.globalAlpha = 0.25; disc([x, y, z], 34, '#6be5ff');
  ctx.globalAlpha = 0.55; disc([x - 30, y, z], 17, '#6be5ff'); disc([x, y, z], 20, '#6be5ff');
  ctx.globalAlpha = 1; disc([x, y, z], 10, '#ffffff');
}
function drawBurst(burst) {
  const life = 1 - burst.age / BURST_SECONDS, color = burst.kind === 'crystal' ? '#9ff3ff' : burst.kind === 'target' ? '#ffd166' : '#ff6b81';
  ctx.globalAlpha = Math.max(0, life);
  if (calm.matches) { disc(burst.at, 40, color); return; }
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6, far = (1 - life) * (110 + (i % 3) * 30);
    disc([burst.at[0], burst.at[1] + Math.cos(angle) * far, burst.at[2] + Math.sin(angle) * far], 9 * life, color);
  }
}
function drawActor() {
  const wide = HALF * (1 + squash), tall = HALF * (1 - squash), [x, y, low] = world.position, high = low + tall * 2, floor = world.floor;
  const ring = circle(x, y, floor + 1, HALF * Math.max(0.35, 1.2 - (low - floor) / 900));
  polygon(ring, '#0006');
  if (pulse > 0 && !calm.matches) {
    ctx.lineWidth = 3;
    polygon(ring.map((p) => [x + (p[0] - x) * (2.6 - pulse), y + (p[1] - y) * (2.6 - pulse), floor + 2]), '', 'rgba(107,229,255,' + pulse + ')');
  }
  const a = x - wide, b = x + wide, c = y - wide, d = y + wide;
  ctx.lineWidth = 2; ctx.lineJoin = 'round';
  if (d < camera[1]) polygon([[a, d, low], [b, d, low], [b, d, high], [a, d, high]], '#c26a1c', '#5b2c06');
  if (c > camera[1]) polygon([[a, c, low], [b, c, low], [b, c, high], [a, c, high]], '#c26a1c', '#5b2c06');
  if (high < UP) polygon([[a, c, high], [b, c, high], [b, d, high], [a, d, high]], '#ffc46b', '#5b2c06');
  polygon([[a, c, low], [a, d, low], [a, d, high], [a, c, high]], '#f08c2e', '#5b2c06');
  // The actor can leave the screen upwards; an arrow shows where it went.
  const top = project(x, y, low + HALF);
  if (top && top[1] < 0) {
    ctx.fillStyle = '#ffd166'; ctx.beginPath();
    ctx.moveTo(top[0], 60); ctx.lineTo(top[0] - 12, 80); ctx.lineTo(top[0] + 12, 80); ctx.fill();
  }
}

/* Input */
// A key does something only when the graph has the event for it.
const KEYS = { Space: 'input_jump', KeyA: 'input_back', ArrowLeft: 'input_back', KeyD: 'input_right', ArrowRight: 'input_right', KeyE: 'input_collect', KeyQ: 'input_lane', ShiftLeft: 'input_dash', ShiftRight: 'input_dash' };
const kinds = new Set(DATA.doc.nodes.map((node) => node.data.kind));
for (const code in KEYS) if (!kinds.has(KEYS[code])) delete KEYS[code];
function press(action) {
  if (paused || failed || arena.outcome === 'lost' || held.has(action)) return;
  held.add(action);
  vm.input(action, 'pressed');
}
function release(action) {
  if (held.delete(action) && !paused && !failed) vm.input(action, 'released');
}
const releaseAll = () => [...held].forEach(release);
addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const control = event.target.closest && event.target.closest('button,summary,#graph');
  if (event.code === 'KeyR' && !event.repeat) { restart(); return; }
  if (event.code === 'KeyP' && !event.repeat && !failed) { setPaused(!paused); return; }
  const action = KEYS[event.code];
  // Space presses a focused button and arrows scroll the graph view.
  if (!action || (control && (event.code === 'Space' || event.code.startsWith('Arrow')))) return;
  event.preventDefault();
  if (!event.repeat) press(action);
});
addEventListener('keyup', (event) => { if (KEYS[event.code]) release(KEYS[event.code]); });
addEventListener('blur', releaseAll);
for (const button of document.querySelectorAll('[data-action]')) {
  const action = button.dataset.action;
  button.addEventListener('pointerdown', (event) => { event.preventDefault(); button.setPointerCapture(event.pointerId); press(action); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => release(action));
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  // A click without a pointer comes from the keyboard or a screen reader.
  button.addEventListener('click', (event) => { if (event.detail === 0) { press(action); setTimeout(() => release(action), 150); } });
}
$('pause').addEventListener('click', () => { if (!failed) setPaused(!paused); });
$('restart').addEventListener('click', restart);
$('retry').addEventListener('click', restart);
$('again').addEventListener('click', restart);

/* Blueprint graph */
function drawGraph() {
  const svg = $('graph').querySelector('svg'), ns = svg.namespaceURI;
  const make = (name, attributes, parent) => {
    const element = document.createElementNS(ns, name);
    for (const key in attributes) element.setAttribute(key, attributes[key]);
    parent.append(element);
    return element;
  };
  const colors = { exec: '#ffffff', bool: '#ff7b7b', float: '#5fe08e', string: '#ff8ac6', vector: '#ffd84d' };
  const heads = { event: '#8f1d2c', function: '#1d4f8f', flow: '#4a5568', pure: '#22683f' };
  const row = 24, wide = 230, pins = new Map();
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  const grow = (x, y, w, h) => { left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x + w); bottom = Math.max(bottom, y + h); };
  const wires = make('g', { fill: 'none', 'stroke-width': 2.5 }, svg);
  const clip = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);
  for (const node of DATA.doc.nodes) {
    const x = node.position.x, y = node.position.y, group = make('g', {}, svg);
    const label = (text, lx, ly, extra) => { make('text', { x: lx, y: ly, fill: '#fff', 'font-size': 13, ...extra }, group).textContent = text; };
    if (node.type !== 'blueprintNode') {
      make('rect', { x, y, width: node.width, height: node.height, rx: 8, fill: '#22d3ee1a', stroke: '#7dd3fc' }, group);
      label(clip(node.data.title, 60), x + 10, y + 20, { 'font-weight': 700 });
      svg.prepend(group);
      grow(x, y, node.width, node.height);
      continue;
    }
    const data = node.data, rows = Math.max(data.inputs.length, data.outputs.length, 1), high = 30 + rows * row + 8;
    boxes.set(node.id, make('rect', { x, y, width: wide, height: high, rx: 8, fill: '#182238', stroke: '#4a5d8a', 'stroke-width': 2 }, group));
    make('rect', { x: x + 1, y: y + 1, width: wide - 2, height: 26, rx: 7, fill: heads[data.category] || heads.flow }, group);
    label(clip(data.title, 30), x + 10, y + 18, { 'font-weight': 700 });
    data.inputs.forEach((pin, i) => {
      const py = y + 42 + i * row, key = pin.id.split(':')[2];
      pins.set(node.id + ' ' + pin.id, [x, py]);
      make('circle', { cx: x, cy: py, r: 5, fill: colors[pin.type] }, group);
      const value = pin.type !== 'exec' && data.values[key] !== undefined ? ': ' + data.values[key] : '';
      label(clip(pin.label + value, data.outputs[i] ? 20 : 32), x + 12, py + 4);
    });
    data.outputs.forEach((pin, i) => {
      const py = y + 42 + i * row;
      pins.set(node.id + ' ' + pin.id, [x + wide, py]);
      make('circle', { cx: x + wide, cy: py, r: 5, fill: colors[pin.type] }, group);
      label(clip(pin.label, 14), x + wide - 12, py + 4, { 'text-anchor': 'end' });
    });
    grow(x, y, wide, high);
  }
  for (const edge of DATA.doc.edges) {
    const a = pins.get(edge.source + ' ' + edge.sourceHandle), b = pins.get(edge.target + ' ' + edge.targetHandle);
    if (!a || !b) continue;
    const bend = Math.max(40, Math.abs(b[0] - a[0]) / 2);
    make('path', { d: 'M' + a + 'C' + (a[0] + bend) + ',' + a[1] + ' ' + (b[0] - bend) + ',' + b[1] + ' ' + b, stroke: colors[edge.sourceHandle.split(':')[1]] || '#fff' }, wires);
  }
  if (left === Infinity) { left = top = 0; right = 300; bottom = 80; }
  const w = right - left + 40, h = bottom - top + 40;
  svg.setAttribute('viewBox', [left - 20, top - 20, w, h].join(' '));
  svg.setAttribute('width', Math.min(w, 4000));
  svg.setAttribute('height', Math.min(w, 4000) * h / w);
}
let lit = '';
function drawActive() {
  if (lit === activeNode || !$('inspect').open) return;
  const before = boxes.get(lit), now = boxes.get(activeNode);
  if (before) before.setAttribute('stroke', '#4a5d8a');
  if (now) now.setAttribute('stroke', '#ffd166');
  lit = activeNode;
}

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  // A long gap, such as a hidden tab, must not turn into one huge step.
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!paused && !failed && !document.hidden) step(dt);
  const ease = calm.matches ? 1 : 1 - Math.exp(-6 * dt);
  camera[0] += (world.position[0] - camera[0]) * ease;
  camera[1] += (world.position[1] - camera[1]) * ease;
  if (calm.matches) squash = 0;
  drawScene(); drawMessages(); drawWatch(); drawActive();
  if ($('hud').textContent !== arena.hud) $('hud').textContent = arena.hud;
}
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
$('watch').hidden = !Object.keys(vm.variables).length;
drawGraph();
restart();
requestAnimationFrame((now) => { last = now; requestAnimationFrame(frame); });
`;

/** The graph and its arena as one playable HTML file. It needs no network and no other file. */
export function exportGameHtml(doc: BlueprintDocument, title: string, arenaId: ArenaId = 'free'): string {
  const arena = arenaPreset(arenaId);
  const graph = new GraphIndex(doc);
  const label = (kind: string) => inputLabel(graph, kind as BlueprintNodeKind, INPUT_LABELS[kind]);
  const name = title.trim().slice(0, 80) || 'KeyCraft game';
  const nodes = doc.nodes.map((node) => {
    const position = { x: node.position.x, y: node.position.y };
    if (node.type === 'commentNode') {
      return {
        id: node.id,
        type: node.type,
        position,
        width: Number(node.width ?? node.style?.width ?? 320) || 320,
        height: Number(node.height ?? node.style?.height ?? 200) || 200,
        data: { title: String(node.data.title ?? '') },
      };
    }
    const { kind, title: heading, category, values, inputs, outputs } = nodeData(node);
    const pins = (list: typeof inputs) => list.map(({ id, label: text, type }) => ({ id, label: text, type }));
    return { id: node.id, type: node.type, position, data: { kind, title: heading, category, values, inputs: pins(inputs), outputs: pins(outputs) } };
  });
  const edges = doc.edges.map(({ id, source, sourceHandle, target, targetHandle }) => ({ id, source, sourceHandle, target, targetHandle }));
  const kinds = new Set(doc.nodes.map((node) => node.data.kind as BlueprintNodeKind));

  // Every key and button belongs to an input event of the graph, so nothing here moves the actor by itself.
  const inputs = Object.entries(INPUT_EVENTS).filter(([kind]) => kinds.has(kind as BlueprintNodeKind));
  const buttons = inputs
    .map(([kind, input]) => `<button type="button" data-action="${kind}">${label(kind)} <kbd>${input.label}</kbd></button>`)
    .join('');
  const help = inputs.length
    ? `Keys: ${inputs.map(([kind, input]) => `${input.label} (${label(kind)})`).join(', ')}. Pause: P. Restart: R.`
    : 'This graph has no input events, so no key controls the actor. Pause: P. Restart: R.';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">
<link rel="icon" href="data:,">
<title>${escapeHtml(name)}</title>
<style>${STYLE}</style>
</head>
<body>
<header><h1>${escapeHtml(name)}</h1><button id="pause" type="button">Pause</button><button id="restart" type="button">Restart</button></header>
<div id="bar"><span><strong>${arena.label}.</strong> ${arena.goalText}</span><span id="hud" aria-label="Score"></span></div>
<main>
<canvas id="view" tabindex="0" role="img" aria-label="Game arena. ${escapeHtml(help)}"></canvas>
<ul id="messages" role="log" aria-label="Print String messages"></ul>
<section id="watch" aria-label="Variables"><h2>Variables</h2><dl id="variables"></dl></section>
<div id="result" role="status" hidden><strong id="result-text"></strong><br><button id="again" type="button">Play again</button></div>
<div id="state" hidden>Paused</div>
<div id="error" role="alert" hidden><strong>The Blueprint stopped</strong><p id="error-text"></p><button id="retry" type="button">Restart</button></div>
${buttons ? `<div id="touch">${buttons}</div>` : ''}
</main>
<footer><p>${escapeHtml(help)}</p><details id="inspect"><summary>Inspect Blueprint graph</summary><div id="graph" tabindex="0" role="region" aria-label="Blueprint graph"><svg role="img" aria-label="The nodes and wires of this game"></svg></div></details></footer>
<script>
"use strict";
(() => {
const DATA = ${scriptJson({ doc: { nodes, edges, variables: doc.variables }, arena: arena.id })};
${VM_SOURCE}
${WORLD_SOURCE}
${ARENA_SOURCE}
${GAME}
})();
</script>
</body>
</html>
`;
}
