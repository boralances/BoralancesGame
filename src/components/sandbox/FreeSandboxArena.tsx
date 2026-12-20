'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, FlaskConical, Volume2, VolumeX } from 'lucide-react';
import { getTrackMeta } from '@/data/lessons';
import { useGameStore, useHydrated, type TrackId } from '@/store/useGameStore';
import { blurOnClick, useShortcutGuard } from '@/hooks/useShortcutGuard';
import { SandboxHost } from '@/components/lesson/SandboxHost';
import { MechanicalKeyboard } from '@/components/keyboard/MechanicalKeyboard';

export function FreeSandboxArena({ track }: { track: TrackId }) {
  const [keyboard,setKeyboard]=useState(track!=='blender');
  const hydrated = useHydrated();
  const osMode = useGameStore((s) => s.osMode);
  const setOsMode = useGameStore((s) => s.setOsMode);
  const detectOsOnce = useGameStore((s) => s.detectOsOnce);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);

  const meta = getTrackMeta(track);

  useShortcutGuard(track);

  useEffect(() => {
    detectOsOnce();
  }, [detectOsOnce]);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#070a14]">
      <header className="shrink-0 h-13 px-4 border-b border-white/10 bg-[#080c18]/90 backdrop-blur-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="liquid-glass p-2 rounded-xl text-slate-300 hover:text-white transition"
            title="Back to Skill Tree"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold border ${meta.badgeClass}`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Free Sandbox
            </span>
            <span className="hidden sm:block text-sm font-extrabold text-white">{meta.name}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {track==='blender' && <button className="studio-tool" aria-pressed={keyboard} onClick={()=>setKeyboard(v=>!v)}>Keyboard</button>}
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              setOsMode(osMode === 'mac' ? 'windows' : 'mac');
            }}
            className="liquid-glass px-2.5 py-1 rounded-xl text-[11px] font-mono font-bold text-cyan-200 hover:bg-white/10 transition"
          >
            {hydrated && osMode === 'mac' ? '⌘ Mac' : 'Ctrl Win'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              toggleSound();
            }}
            className="liquid-glass p-1.5 rounded-xl text-slate-300 hover:text-white transition"
          >
            {hydrated && !soundEnabled ? (
              <VolumeX className="w-4 h-4 text-slate-500" />
            ) : (
              <Volume2 className="w-4 h-4 text-cyan-300" />
            )}
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0">
        <SandboxHost track={track} />
      </div>

      {(keyboard||track!=='blender') && <MechanicalKeyboard targetCodes={[]} modifierCodes={[]} />}
    </div>
  );
}
