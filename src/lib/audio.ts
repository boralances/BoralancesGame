'use client';

/**
 * Every sound in the studio, made with Web Audio. There are no audio files.
 * All cues run through one compressor and one volume control, so overlapping sounds never clip.
 */

interface Studio {
  ctx: AudioContext;
  /** Cues connect here. */
  bus: AudioNode;
  volume: GainNode;
  /** One second each, made once and shared by every cue that needs noise. */
  white: AudioBuffer;
  pink: AudioBuffer;
}

let studio: Studio | null = null;
let masterVolume = 1;

export function setMasterVolume(vol: number): void {
  masterVolume = Math.max(0, Math.min(1, vol));
  studio?.volume.gain.setTargetAtTime(masterVolume, studio.ctx.currentTime, 0.015);
}

function bakeNoise(ctx: AudioContext, pink: boolean): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Paul Kellet's three-pole filter turns white noise into pink.
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    a = 0.99765 * a + white * 0.099046;
    b = 0.963 * b + white * 0.2965164;
    c = 0.57 * c + white * 1.0526913;
    data[i] = pink ? (a + b + c + white * 0.1848) * 0.2 : white;
  }
  return buffer;
}

function getStudio(): Studio | null {
  if (typeof window === 'undefined') return null;
  if (!studio) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();
    const bus = ctx.createDynamicsCompressor();
    bus.threshold.value = -14;
    bus.knee.value = 12;
    bus.ratio.value = 6;
    bus.attack.value = 0.002;
    bus.release.value = 0.12;
    const volume = ctx.createGain();
    volume.gain.value = masterVolume;
    bus.connect(volume);
    volume.connect(ctx.destination);
    studio = { ctx, bus, volume, white: bakeNoise(ctx, false), pink: bakeNoise(ctx, true) };
  }
  if (studio.ctx.state === 'suspended') studio.ctx.resume().catch(() => {});
  return studio;
}

/* ---------- Building blocks ---------- */

interface Tone {
  /** Hz. With `to`, the pitch slides there over the length of the tone. */
  from: number;
  to?: number;
  /** Seconds after the cue starts. */
  at?: number;
  length: number;
  gain: number;
  type?: OscillatorType;
  /** Seconds to reach full level. Zero starts at full level. */
  attack?: number;
  lowpass?: number;
}

interface Burst {
  at?: number;
  length: number;
  gain: number;
  /** Filter frequency in Hz, sliding to `to`. */
  from: number;
  to?: number;
  filter?: BiquadFilterType;
  q?: number;
  attack?: number;
  pink?: boolean;
}

function envelope(s: Studio, start: number, length: number, peak: number, attack: number, out: AudioNode): GainNode {
  const gain = s.ctx.createGain();
  if (attack > 0) {
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + attack);
  } else {
    gain.gain.setValueAtTime(peak, start);
  }
  gain.gain.exponentialRampToValueAtTime(0.0008, start + length);
  gain.connect(out);
  return gain;
}

function tone(s: Studio, { from, to, at = 0, length, gain, type = 'sine', attack = 0, lowpass }: Tone, out: AudioNode = s.bus) {
  const start = s.ctx.currentTime + at;
  let target: AudioNode = envelope(s, start, length, gain, attack, out);
  if (lowpass) {
    const filter = s.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    filter.connect(target);
    target = filter;
  }
  const osc = s.ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + length);
  osc.connect(target);
  osc.start(start);
  osc.stop(start + length + 0.01);
}

function burst(s: Studio, { at = 0, length, gain, from, to, filter = 'bandpass', q = 1, attack = 0, pink = false }: Burst, out: AudioNode = s.bus) {
  const start = s.ctx.currentTime + at;
  const shape = s.ctx.createBiquadFilter();
  shape.type = filter;
  shape.Q.value = q;
  shape.frequency.setValueAtTime(from, start);
  if (to) shape.frequency.exponentialRampToValueAtTime(to, start + length);
  shape.connect(envelope(s, start, length, gain, attack, out));
  const source = s.ctx.createBufferSource();
  source.buffer = pink ? s.pink : s.white;
  source.loop = true;
  source.connect(shape);
  // A random start point keeps repeated cues from sounding identical.
  source.start(start, Math.random() * 0.9);
  source.stop(start + length + 0.01);
}

const run = (notes: number[], step: number, note: Omit<Tone, 'from' | 'at'>): Tone[] =>
  notes.map((from, i) => ({ ...note, from, at: i * step }));

interface Cue {
  tones?: Tone[];
  bursts?: Burst[];
}

/** A cue that always sounds the same. `delay` is in seconds. */
const cue = ({ tones = [], bursts = [] }: Cue) => (soundEnabled: boolean, delay = 0): void => {
  if (!soundEnabled) return;
  const s = getStudio();
  if (!s) return;
  tones.forEach((t) => tone(s, { ...t, at: (t.at ?? 0) + delay }));
  bursts.forEach((b) => burst(s, { ...b, at: (b.at ?? 0) + delay }));
};

/* ---------- Keyboard ---------- */

type SwitchProfile = 'thock' | 'clicky' | 'linear';

const SWITCHES: Record<SwitchProfile, { type: OscillatorType; key: number; mod: number; end: number; modEnd: number; gain: number; noise: number; noiseGain: number; q: number }> = {
  thock: { type: 'triangle', key: 250, mod: 180, end: 95, modEnd: 70, gain: 0.09, noise: 2800, noiseGain: 0.06, q: 1.6 },
  clicky: { type: 'square', key: 640, mod: 440, end: 220, modEnd: 220, gain: 0.08, noise: 4600, noiseGain: 0.06, q: 2.4 },
  linear: { type: 'triangle', key: 170, mod: 135, end: 65, modEnd: 65, gain: 0.055, noise: 1200, noiseGain: 0.025, q: 1.6 },
};

/** `pan` runs from -1 (left edge of the keyboard) to 1 (right edge). `stabilized` is for wide keys, which ring lower and longer. */
export function playKeyClick(soundEnabled: boolean, stabilized = false, profile: SwitchProfile = 'thock', pan = 0): void {
  if (!soundEnabled) return;
  const s = getStudio();
  if (!s) return;
  const sw = SWITCHES[profile];
  // Repeated identical clicks sound mechanical in the wrong way, so each one varies by up to 2.5%.
  const jitter = 1 + (Math.random() - 0.5) * 0.05;
  let out: AudioNode = s.bus;
  const panner = s.ctx.createStereoPanner?.();
  if (panner) {
    panner.pan.value = Math.max(-1, Math.min(1, pan)) * 0.35;
    panner.connect(s.bus);
    out = panner;
  }
  tone(s, { type: sw.type, from: (stabilized ? sw.mod : sw.key) * jitter, to: (stabilized ? sw.modEnd : sw.end) * jitter, length: 0.036, gain: sw.gain }, out);
  burst(s, { from: (stabilized && profile === 'thock' ? 1800 : sw.noise) * jitter, q: sw.q, length: 0.012, gain: sw.noiseGain }, out);
  if (stabilized) {
    tone(s, { from: 88 * jitter, to: 62 * jitter, length: 0.085, gain: sw.gain * 0.55 }, out);
    // The stabilizer wire, just after the cap lands.
    burst(s, { at: 0.014, from: 3400 * jitter, q: 5, length: 0.02, gain: 0.02 }, out);
  }
}

/* ---------- Progress ---------- */

const PENTATONIC = [0, 2, 4, 7, 9];
/** Hits in a row that reach the 5x multiplier. */
export const OVERDRIVE_COMBO = 10;

/** C-major pentatonic step for a combo: each hit climbs one note, up to two octaves. */
export function comboFrequency(combo: number): number {
  const step = Math.max(0, Math.min(Math.floor(combo) - 1, 10));
  const semitones = PENTATONIC[step % 5] + 12 * Math.floor(step / 5);
  return 523.25 * Math.pow(2, semitones / 12);
}

export function playStepSuccess(soundEnabled: boolean, combo = 1): void {
  if (!soundEnabled) return;
  const s = getStudio();
  if (!s) return;
  const root = comboFrequency(combo);
  run([root, root * 1.5], 0.075, { type: 'triangle', length: 0.22, gain: 0.14 }).forEach((t) => tone(s, t));
  if (combo >= OVERDRIVE_COMBO)
    run([root * 2, root * 3, root * 4], 0.045, { length: 0.3, gain: 0.03, attack: 0.02 }).forEach((t) => tone(s, t));
}

export const playLessonComplete = cue({ tones: run([523.25, 659.25, 783.99, 1046.5], 0.09, { type: 'triangle', length: 0.36, gain: 0.15 }) });
export const playSecretUnlock = cue({ tones: run([392, 493.88, 587.33, 739.99, 987.77, 1174.66], 0.08, { length: 0.48, gain: 0.14 }) });
/** Two low, muffled thuds. */
export const playError = cue({ tones: run([165, 120], 0.075, { type: 'sawtooth', length: 0.11, gain: 0.09, lowpass: 420 }) });
/** The latch, the lid, then a fanfare. */
export const playChestClaim = cue({
  tones: [
    { from: 190, to: 90, length: 0.09, gain: 0.13, type: 'triangle' },
    ...run([523.25, 659.25, 783.99, 1046.5, 1318.51], 0.075, { type: 'triangle', length: 0.42, gain: 0.11 }).map((t) => ({ ...t, at: t.at! + 0.16 })),
    { from: 2093, at: 0.56, length: 0.6, gain: 0.03, attack: 0.03 },
  ],
  bursts: [
    { from: 2400, length: 0.03, gain: 0.09, q: 3 },
    { at: 0.05, from: 300, to: 1500, length: 0.2, gain: 0.05, attack: 0.08, pink: true },
  ],
});

/* ---------- General interface ---------- */

export const playWireSnap = cue({ tones: [{ from: 420, to: 880, length: 0.075, gain: 0.11 }] });
export const playMenuOpen = cue({ tones: [{ from: 520, to: 680, length: 0.05, gain: 0.07 }] });

/* ---------- Blender ---------- */

export const playGizmoGrab = cue({ tones: [{ from: 1250, to: 760, length: 0.022, gain: 0.05, type: 'triangle' }] });
export const playGridSnap = cue({
  tones: [{ from: 960, to: 1180, length: 0.03, gain: 0.06, type: 'triangle' }],
  bursts: [{ from: 3600, length: 0.01, gain: 0.045, q: 3 }],
});
/** A slide of air that ends on a small chime. */
export const playFaceSlide = cue({
  tones: [{ from: 783.99, at: 0.11, length: 0.22, gain: 0.06 }, { from: 1174.66, at: 0.13, length: 0.22, gain: 0.03 }],
  bursts: [{ from: 500, to: 2100, length: 0.15, gain: 0.07, attack: 0.03, q: 1.4, pink: true }],
});
export const playToggleLatch = cue({
  tones: [{ from: 340, length: 0.025, gain: 0.06, type: 'triangle' }, { from: 510, at: 0.045, length: 0.035, gain: 0.07, type: 'triangle' }],
  bursts: [{ from: 2600, length: 0.012, gain: 0.04, q: 2 }],
});
export const playPieWhoosh = cue({ bursts: [{ from: 420, to: 1700, length: 0.16, gain: 0.08, attack: 0.05, pink: true }] });
/** Two shutter curtains, then a chime. */
export const playCameraShutter = cue({
  tones: [{ from: 1318.51, at: 0.15, length: 0.4, gain: 0.05 }, { from: 1975.53, at: 0.19, length: 0.4, gain: 0.03 }],
  bursts: [{ from: 3200, length: 0.028, gain: 0.13, q: 0.8 }, { at: 0.075, from: 2100, length: 0.04, gain: 0.11, q: 0.8 }],
});

/* ---------- Blueprints and the 3D stages ---------- */

let lastPinTick = 0;
const pinTick = cue({ tones: [{ from: 1900, length: 0.012, gain: 0.018 }] });
/** Sweeping across a row of pins would otherwise rattle. */
export function playPinHover(soundEnabled: boolean): void {
  const now = Date.now();
  if (now - lastPinTick < 60) return;
  lastPinTick = now;
  pinTick(soundEnabled);
}
export const playCompileChime = cue({ tones: run([587.33, 880, 1174.66], 0.055, { length: 0.3, gain: 0.07 }) });
export const playHeroJump = cue({
  tones: [{ from: 210, to: 520, length: 0.19, gain: 0.07, type: 'triangle' }],
  bursts: [{ from: 500, to: 2300, length: 0.22, gain: 0.07, attack: 0.03, pink: true }],
});
export const playHeroLand = cue({
  tones: [{ from: 125, to: 58, length: 0.1, gain: 0.11 }],
  bursts: [{ from: 700, to: 260, length: 0.09, gain: 0.06, filter: 'lowpass', pink: true }],
});
export const playGemCollect = cue({ tones: run([1046.5, 1318.51, 1567.98, 2093], 0.042, { length: 0.22, gain: 0.065, type: 'triangle' }) });
/** A press, then a hum that rises with the bridge. */
export const playSwitchActivate = cue({
  tones: [
    { from: 240, to: 150, length: 0.06, gain: 0.1, type: 'triangle' },
    { from: 98, to: 196, at: 0.05, length: 0.65, gain: 0.09, attack: 0.2, type: 'sawtooth', lowpass: 620 },
    { from: 392, to: 784, at: 0.1, length: 0.6, gain: 0.03, attack: 0.2 },
  ],
});
export const playPortalWarp = cue({
  tones: [{ from: 880, to: 165, length: 0.24, gain: 0.06 }, { from: 165, to: 990, at: 0.2, length: 0.3, gain: 0.06, attack: 0.05 }],
  bursts: [{ from: 2600, to: 380, length: 0.45, gain: 0.05, attack: 0.08, q: 2.5, pink: true }],
});

/* ---------- Code ---------- */

export const playCompileStart = cue({ tones: [{ from: 660, length: 0.03, gain: 0.04, type: 'triangle' }] });
/** One rising note for each passing test, up to eight. All of them passing ends on a triad. */
export function playTestResults(soundEnabled: boolean, passed: number, total: number): void {
  if (!soundEnabled || total <= 0) return;
  const s = getStudio();
  if (!s) return;
  const pings = Math.min(passed, 8);
  run(Array.from({ length: pings }, (_, i) => comboFrequency(i + 1)), 0.06, { length: 0.12, gain: 0.06, type: 'triangle' }).forEach((t) => tone(s, t));
  const at = pings * 0.06;
  if (passed < total) tone(s, { from: 150, to: 95, at, length: 0.16, gain: 0.1, type: 'triangle', lowpass: 380 });
  else [523.25, 659.25, 783.99].forEach((from) => tone(s, { from, at: at + 0.04, length: 0.5, gain: 0.06, attack: 0.01, type: 'triangle' }));
}

/* ---------- Focus pad ---------- */

const CHORDS: number[][] = [
  [130.81, 196, 246.94, 329.63], // Cmaj7
  [110, 164.81, 196, 261.63], // Am7
  [87.31, 174.61, 220, 329.63], // Fmaj7
  [98, 146.83, 196, 246.94], // G
];
const CHORD_SECONDS = 6;
let pad: { gain: GainNode; timer: ReturnType<typeof setInterval> } | null = null;
let chordIndex = 0;

/** Two slightly detuned saws per note behind a filter that opens and closes with each chord. */
function playPadChord(out: AudioNode): void {
  const s = getStudio();
  if (!s) return;
  const now = s.ctx.currentTime;
  const end = now + CHORD_SECONDS + 2;
  const filter = s.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(260, now);
  filter.frequency.linearRampToValueAtTime(780, now + CHORD_SECONDS * 0.5);
  filter.frequency.linearRampToValueAtTime(260, end);
  const level = s.ctx.createGain();
  // Each chord fades in while the last one fades out.
  level.gain.setValueAtTime(0, now);
  level.gain.linearRampToValueAtTime(0.02, now + 2);
  level.gain.setValueAtTime(0.02, now + CHORD_SECONDS);
  level.gain.linearRampToValueAtTime(0, end);
  filter.connect(level);
  level.connect(out);
  for (const frequency of CHORDS[chordIndex++ % CHORDS.length])
    for (const detune of [-5, 5]) {
      const osc = s.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = frequency;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(now);
      osc.stop(end);
    }
}

export function setAmbientSynthPlaying(enabled: boolean): void {
  if (!enabled) {
    if (!pad || !studio) return;
    clearInterval(pad.timer);
    const { gain } = pad;
    gain.gain.setTargetAtTime(0, studio.ctx.currentTime, 0.2);
    setTimeout(() => gain.disconnect(), 1500);
    pad = null;
    return;
  }
  if (pad) return;
  const s = getStudio();
  if (!s) return;
  const gain = s.ctx.createGain();
  gain.connect(s.bus);
  playPadChord(gain);
  pad = { gain, timer: setInterval(() => playPadChord(gain), CHORD_SECONDS * 1000) };
}
