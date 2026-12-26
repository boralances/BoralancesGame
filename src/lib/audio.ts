'use client';

let audioCtx: AudioContext | null = null;
let masterVolume = 1;

export function setMasterVolume(vol: number): void {
  masterVolume = Math.max(0, Math.min(1, vol));
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

let clickNoise: AudioBuffer | null = null;

/** One 12 ms noise tail, shared by every key click so typing allocates no sample data. */
function clickNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (clickNoise?.sampleRate === ctx.sampleRate) return clickNoise;
  const size = Math.floor(ctx.sampleRate * 0.012);
  clickNoise = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = clickNoise.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (size * 0.28));
  return clickNoise;
}

const PENTATONIC = [0, 2, 4, 7, 9];

/** C-major pentatonic step for a combo: each hit climbs one note, up to two octaves. */
export function comboFrequency(combo: number): number {
  const step = Math.max(0, Math.min(Math.floor(combo) - 1, 10));
  const semitones = PENTATONIC[step % 5] + 12 * Math.floor(step / 5);
  return 523.25 * Math.pow(2, semitones / 12);
}

/** `pan` runs from -1 (left edge of the keyboard) to 1 (right edge). */
export function playKeyClick(
  soundEnabled: boolean,
  isModifier = false,
  profile: 'thock' | 'clicky' | 'linear' = 'thock',
  pan = 0
): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Repeated identical clicks sound mechanical in the wrong way, so each one varies by up to 2.5%.
  const jitter = 1 + (Math.random() - 0.5) * 0.05;
  const panner = ctx.createStereoPanner?.();
  if (panner) {
    panner.pan.value = Math.max(-1, Math.min(1, pan)) * 0.6;
    panner.connect(ctx.destination);
  }
  const output: AudioNode = panner ?? ctx.destination;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = profile === 'clicky' ? 'square' : 'triangle';

  const startFreq =
    profile === 'clicky'
      ? isModifier
        ? 440
        : 640
      : profile === 'linear'
      ? isModifier
        ? 135
        : 170
      : isModifier
      ? 180
      : 250;
  const endFreq = profile === 'clicky' ? 220 : profile === 'linear' ? 65 : isModifier ? 70 : 95;
  const peakGain = (profile === 'linear' ? 0.055 : profile === 'clicky' ? 0.08 : 0.09) * masterVolume;

  osc.frequency.setValueAtTime(startFreq * jitter, now);
  osc.frequency.exponentialRampToValueAtTime(endFreq * jitter, now + 0.03);

  gain.gain.setValueAtTime(Math.max(0.0001, peakGain), now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);

  osc.connect(gain);
  gain.connect(output);
  osc.start(now);
  osc.stop(now + 0.04);

  const noise = ctx.createBufferSource();
  noise.buffer = clickNoiseBuffer(ctx);
  noise.playbackRate.value = jitter;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value =
    profile === 'clicky' ? 4600 : profile === 'linear' ? 1200 : isModifier ? 1800 : 2800;
  filter.Q.value = profile === 'clicky' ? 2.4 : 1.6;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime((profile === 'linear' ? 0.025 : 0.06) * masterVolume, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.012);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(output);
  noise.start(now);
}

export function playWireSnap(soundEnabled: boolean): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(420, now);
  osc.frequency.exponentialRampToValueAtTime(880, now + 0.065);

  gain.gain.setValueAtTime(Math.max(0.0001, 0.11 * masterVolume), now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.08);
}

export function playMenuOpen(soundEnabled: boolean): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(680, now + 0.045);

  gain.gain.setValueAtTime(Math.max(0.0001, 0.07 * masterVolume), now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.055);
}

export function playStepSuccess(soundEnabled: boolean, combo = 1): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const root = comboFrequency(combo);
  const notes = [root, root * 1.5];

  notes.forEach((freq, idx) => {
    const start = now + idx * 0.075;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(Math.max(0.0001, 0.14 * masterVolume), start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.24);
  });
}

export function playLessonComplete(soundEnabled: boolean): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5];

  notes.forEach((freq, idx) => {
    const start = now + idx * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(Math.max(0.0001, 0.15 * masterVolume), start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.38);
  });
}

export function playError(soundEnabled: boolean): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [165, 120].forEach((freq, idx) => {
    const start = now + idx * 0.075;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, start);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;

    gain.gain.setValueAtTime(Math.max(0.0001, 0.09 * masterVolume), start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.11);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.12);
  });
}

export function playSecretUnlock(soundEnabled: boolean): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [392.0, 493.88, 587.33, 739.99, 987.77, 1174.66];
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.08;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.14 * masterVolume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.5);
  });
}

let synthInterval: ReturnType<typeof setInterval> | null = null;
let synthChordIdx = 0;

const LOFI_CHORDS: number[][] = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [220.0, 261.63, 329.63, 392.0],  // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 349.23], // G7
];

function playSoftChord() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const chord = LOFI_CHORDS[synthChordIdx % LOFI_CHORDS.length];
  synthChordIdx += 1;
  const now = ctx.currentTime;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 650;
  filter.connect(ctx.destination);

  chord.forEach((freq) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.022 * masterVolume, now + 0.8);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 3.4);
    osc.connect(gain);
    gain.connect(filter);
    osc.start(now);
    osc.stop(now + 3.5);
  });
}

export function setAmbientSynthPlaying(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  if (!enabled) {
    if (synthInterval) {
      clearInterval(synthInterval);
      synthInterval = null;
    }
    return;
  }
  if (synthInterval) return;
  playSoftChord();
  synthInterval = setInterval(playSoftChord, 3200);
}
