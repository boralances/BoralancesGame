'use client';

import React from 'react';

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

export type MascotMood = 'calm' | 'happy' | 'worried' | 'sleepy';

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
      className={`kc-mascot relative shrink-0 ${dim} bg-gradient-to-br ${meta.gradient} border-2 ${meta.ring} ${meta.glow} flex items-center justify-center overflow-hidden ${
        floating ? 'animate-float-slow' : ''
      }`}
    >
      {/* Top glossy sheen */}
      <div className="pointer-events-none absolute inset-x-1 top-0.5 h-1/3 rounded-full bg-white/25 blur-[2px]" />

      {meta.id === '🦉' && (
        <svg viewBox="0 0 48 48" className="kc-face w-[78%] h-[78%] drop-shadow">
          {/* Ear tufts */}
          <polygon points="10,16 16,6 20,16" fill="#14532d" />
          <polygon points="38,16 32,6 28,16" fill="#14532d" />
          {/* Head */}
          <ellipse cx="24" cy="26" rx="15" ry="14" fill="#22c55e" />
          <ellipse cx="24" cy="30" rx="10" ry="8" fill="#dcfce7" />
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
          <polygon points="21,26 27,26 24,31" fill="#facc15" />
        </svg>
      )}

      {meta.id === '🤖' && (
        <svg viewBox="0 0 48 48" className="kc-face w-[78%] h-[78%] drop-shadow">
          <line x1="24" y1="6" x2="24" y2="14" stroke="#bae6fd" strokeWidth="2.5" />
          <circle cx="24" cy="6" r="3" fill="#facc15" />
          <rect x="10" y="14" width="28" height="22" rx="7" fill="#e0f2fe" />
          <rect x="14" y="19" width="20" height="9" rx="4" fill="#0f172a" />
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
          <polygon points="14,16 9,6 19,13" fill="#fde047" />
          <polygon points="34,16 39,6 29,13" fill="#fde047" />
          {/* Dragon Head */}
          <polygon points="12,18 24,11 36,18 33,35 24,40 15,35" fill="#dc2626" />
          <polygon points="18,28 24,25 30,28 24,37" fill="#fb923c" />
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
          <polygon points="14,20 15,11 21,17" fill="#f8fafc" />
          <polygon points="34,20 33,11 27,17" fill="#f8fafc" />
          {/* Cat Head */}
          <circle cx="24" cy="25" r="10" fill="#ffffff" />
          {/* Neon Visor */}
          <rect x="16" y="21" width="16" height="6" rx="3" fill="#0f172a" />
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
          <polygon points="24,5 12,24 36,24" fill="#312e81" />
          <ellipse cx="24" cy="24" rx="17" ry="4" fill="#4f46e5" />
          <rect x="16" y="19" width="16" height="3" rx="1.5" fill="#facc15" />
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
  );
}
