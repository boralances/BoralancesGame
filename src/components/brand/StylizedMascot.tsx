'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { getComboMultiplier, useGameStore } from '@/store/useGameStore';

export type HeroAvatarId = '🦉' | '🤖' | '🐉' | '🐱‍🚀' | '🧙‍♂️';

export interface HeroCharacterMeta {
  id: HeroAvatarId;
  name: string;
  title: string;
  gradient: string;
  ring: string;
  glow: string;
}

export const HERO_CHARACTERS: HeroCharacterMeta[] = [
  {
    id: '🦉',
    name: 'KeyOwl',
    title: 'Woodland Knight',
    gradient: 'from-[#58CC02] via-[#34d399] to-[#059669]',
    ring: 'border-[#89e219]/70',
    glow: 'shadow-[0_0_24px_rgba(88,204,2,0.45)]',
  },
  {
    id: '🤖',
    name: 'CyberBot X',
    title: 'Neon Mech',
    gradient: 'from-[#38bdf8] via-[#6366f1] to-[#1e1b4b]',
    ring: 'border-cyan-300/70',
    glow: 'shadow-[0_0_24px_rgba(56,189,248,0.5)]',
  },
  {
    id: '🐉',
    name: 'PolyDragon',
    title: 'Ember Drake',
    gradient: 'from-[#f97316] via-[#ef4444] to-[#7f1d1d]',
    ring: 'border-amber-300/70',
    glow: 'shadow-[0_0_24px_rgba(249,115,22,0.5)]',
  },
  {
    id: '🐱‍🚀',
    name: 'AstroCat',
    title: 'Star Voyager',
    gradient: 'from-[#f472b6] via-[#a855f7] to-[#312e81]',
    ring: 'border-pink-300/70',
    glow: 'shadow-[0_0_24px_rgba(236,72,153,0.48)]',
  },
  {
    id: '🧙‍♂️',
    name: 'Arcane Mage',
    title: 'Blueprint Sage',
    gradient: 'from-[#818cf8] via-[#7c3aed] to-[#1e1b4b]',
    ring: 'border-violet-300/70',
    glow: 'shadow-[0_0_24px_rgba(139,92,246,0.52)]',
  },
];

export function getHeroMeta(skin?: string): HeroCharacterMeta {
  return HERO_CHARACTERS.find((h) => h.id === skin) ?? HERO_CHARACTERS[0];
}

export type MascotMood = 'calm' | 'happy' | 'combo' | 'hurt' | 'worried' | 'sleepy';

const HURT_MS = 1400;

/** `base`, unless the learner has a combo going or has just lost a heart. */
export function useMascotMood(base: MascotMood = 'calm'): MascotMood {
  const hearts = useGameStore((s) => s.hearts);
  const onFire = useGameStore((s) => getComboMultiplier(s.combo) > 1);
  const before = useRef(hearts);
  const [hurt, setHurt] = useState(false);
  useEffect(() => {
    const lost = hearts < before.current;
    before.current = hearts;
    if (!lost) return;
    setHurt(true);
    const timer = setTimeout(() => setHurt(false), HURT_MS);
    return () => clearTimeout(timer);
  }, [hearts]);
  return hurt ? 'hurt' : onFire ? 'combo' : base;
}

/** Light, middle and shadow of each painted surface. */
const TONES = {
  leaf: ['#86efac', '#22c55e', '#15803d'],
  bark: ['#22c55e', '#14532d', '#052e16'],
  cream: ['#ffffff', '#dcfce7', '#a7d8b8'],
  shell: ['#ffffff', '#e0f2fe', '#8fb8d6'],
  screen: ['#334155', '#0f172a', '#020617'],
  scale: ['#f87171', '#dc2626', '#7f1d1d'],
  snout: ['#fdba74', '#fb923c', '#c2410c'],
  gold: ['#fef9c3', '#facc15', '#ca8a04'],
  fur: ['#ffffff', '#f8fafc', '#b9c3dc'],
  robe: ['#6366f1', '#312e81', '#1e1b4b'],
  brim: ['#a5b4fc', '#4f46e5', '#312e81'],
} as const;
type Tone = keyof typeof TONES;

interface StylizedMascotProps {
  mood?: MascotMood;
  skin?: string;
  size?: 'sm' | 'md' | 'lg';
  floating?: boolean;
}

export function StylizedMascot({
  skin = '🦉',
  size = 'md',
  floating = false,
  mood = 'calm',
}: StylizedMascotProps) {
  const meta = getHeroMeta(skin);
  const prefix = useId().replace(/[^a-zA-Z0-9]/g, '');
  const tone = (name: Tone) => `url(#${prefix}${name})`;
  const tile = useRef<HTMLDivElement>(null);
  /** Turns the badge towards the pointer and moves the highlight with it. */
  const tilt = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    const style = tile.current?.style;
    style?.setProperty('--tilt-x', `${((0.5 - y) * 34).toFixed(1)}deg`);
    style?.setProperty('--tilt-y', `${((x - 0.5) * 34).toFixed(1)}deg`);
    style?.setProperty('--sheen-x', `${(x * 100).toFixed(0)}%`);
    style?.setProperty('--sheen-y', `${(y * 100).toFixed(0)}%`);
  };
  const settle = () => ['--tilt-x', '--tilt-y', '--sheen-x', '--sheen-y'].forEach((name) => tile.current?.style.removeProperty(name));
  const dim =
    size === 'sm'
      ? 'w-10 h-10 rounded-2xl'
      : size === 'lg'
      ? 'w-16 h-16 rounded-3xl'
      : 'w-12 h-12 rounded-2xl';

  return (
    <div
      data-mood={mood}
      aria-hidden="true"
      onPointerMove={tilt}
      onPointerLeave={settle}
      className={`kc-mascot shrink-0 ${floating ? 'animate-float-slow' : ''}`}
    >
    <div ref={tile} className={`kc-mascot-tile relative ${dim} bg-gradient-to-br ${meta.gradient} border-2 ${meta.ring} ${meta.glow} flex items-center justify-center overflow-hidden`}>
      <svg width="0" height="0" className="absolute">
        <defs>
          {(Object.keys(TONES) as Tone[]).map((name) => (
            <linearGradient key={name} id={prefix + name} x1="0.2" y1="0" x2="0.7" y2="1">
              {TONES[name].map((color, i) => <stop key={i} offset={i / 2} stopColor={color} />)}
            </linearGradient>
          ))}
        </defs>
      </svg>
      <div className="kc-sheen pointer-events-none absolute inset-0 z-10" />

      {meta.id === '🦉' && (
        <svg viewBox="0 0 48 48" className="kc-face w-[78%] h-[78%] drop-shadow">
          {/* Ear tufts */}
          <polygon points="10,16 16,6 20,16" fill={tone('bark')} />
          <polygon points="38,16 32,6 28,16" fill={tone('bark')} />
          {/* Head */}
          <ellipse cx="24" cy="26" rx="15" ry="14" fill={tone('leaf')} />
          <ellipse cx="24" cy="30" rx="10" ry="8" fill={tone('cream')} />
          {/* Eyes */}
          <g className="kc-eyes">
          <circle cx="18" cy="23" r="5" fill="#ffffff" />
          <circle cx="30" cy="23" r="5" fill="#ffffff" />
          <circle cx="19" cy="23" r="2.5" fill="#0f172a" />
          <circle cx="29" cy="23" r="2.5" fill="#0f172a" />
          <circle cx="20" cy="22" r="0.9" fill="#ffffff" />
          <circle cx="30" cy="22" r="0.9" fill="#ffffff" />
          </g>
          {/* Beak */}
          <polygon points="21,26 27,26 24,31" fill={tone('gold')} />
        </svg>
      )}

      {meta.id === '🤖' && (
        <svg viewBox="0 0 48 48" className="kc-face w-[78%] h-[78%] drop-shadow">
          <line x1="24" y1="6" x2="24" y2="14" stroke="#bae6fd" strokeWidth="2.5" />
          <circle cx="24" cy="6" r="3" fill={tone('gold')} />
          <rect x="10" y="14" width="28" height="22" rx="7" fill={tone('shell')} />
          <rect x="14" y="19" width="20" height="9" rx="4" fill={tone('screen')} />
          <g className="kc-eyes">
          <circle cx="19.5" cy="23.5" r="2.4" fill="#22d3ee" />
          <circle cx="28.5" cy="23.5" r="2.4" fill="#22d3ee" />
          </g>
          <rect x="18" y="31" width="12" height="2.5" rx="1.2" fill="#38bdf8" />
        </svg>
      )}

      {meta.id === '🐉' && (
        <svg viewBox="0 0 48 48" className="kc-face w-[78%] h-[78%] drop-shadow">
          {/* Horns */}
          <polygon points="14,16 9,6 19,13" fill={tone('gold')} />
          <polygon points="34,16 39,6 29,13" fill={tone('gold')} />
          {/* Dragon Head */}
          <polygon points="12,18 24,11 36,18 33,35 24,40 15,35" fill={tone('scale')} />
          <polygon points="18,28 24,25 30,28 24,37" fill={tone('snout')} />
          {/* Glowing Eyes */}
          <g className="kc-eyes">
          <polygon points="15,21 21,23 16,25" fill="#fef08a" />
          <polygon points="33,21 27,23 32,25" fill="#fef08a" />
          </g>
        </svg>
      )}

      {meta.id === '🐱‍🚀' && (
        <svg viewBox="0 0 48 48" className="kc-face w-[80%] h-[80%] drop-shadow">
          {/* Glass Bubble Helmet */}
          <circle cx="24" cy="24" r="18" fill="rgba(255,255,255,0.2)" stroke="#f5d0fe" strokeWidth="2.2" />
          {/* Cat Ears */}
          <polygon points="14,20 15,11 21,17" fill={tone('fur')} />
          <polygon points="34,20 33,11 27,17" fill={tone('fur')} />
          {/* Cat Head */}
          <circle cx="24" cy="25" r="10" fill={tone('fur')} />
          {/* Neon Visor */}
          <rect x="16" y="21" width="16" height="6" rx="3" fill={tone('screen')} />
          <g className="kc-eyes">
          <circle cx="20" cy="24" r="1.8" fill="#f472b6" />
          <circle cx="28" cy="24" r="1.8" fill="#38bdf8" />
          </g>
          <polygon points="22.5,28 25.5,28 24,30" fill="#f472b6" />
        </svg>
      )}

      {meta.id === '🧙‍♂️' && (
        <svg viewBox="0 0 48 48" className="kc-face w-[80%] h-[80%] drop-shadow">
          {/* Wizard Hat */}
          <polygon points="24,5 12,24 36,24" fill={tone('robe')} />
          <ellipse cx="24" cy="24" rx="17" ry="4" fill={tone('brim')} />
          <rect x="16" y="19" width="16" height="3" rx="1.5" fill={tone('gold')} />
          {/* Glowing Face under brim */}
          <circle cx="24" cy="31" r="8" fill="#0f172a" />
          <g className="kc-eyes">
          <circle cx="21" cy="30" r="2" fill="#22d3ee" />
          <circle cx="27" cy="30" r="2" fill="#22d3ee" />
          </g>
          {/* Floating Spell Orb */}
          <circle cx="38" cy="14" r="3.5" fill="#38bdf8" />
        </svg>
      )}
    </div>
    </div>
  );
}
