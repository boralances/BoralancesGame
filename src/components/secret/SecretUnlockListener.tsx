'use client';

import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';
import { playSecretUnlock } from '@/lib/audio';

const KONAMI = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
];

export function SecretUnlockListener() {
  const secretVaultUnlocked = useGameStore((s) => s.secretVaultUnlocked);
  const unlockSecretVault = useGameStore((s) => s.unlockSecretVault);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const setActiveTrack = useGameStore((s) => s.setActiveTrack);

  const [banner, setBanner] = useState(false);
  const konamiBuf = useRef<string[]>([]);
  const textBuf = useRef<string>('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      konamiBuf.current = [...konamiBuf.current, e.key].slice(-KONAMI.length);
      if (e.key.length === 1) {
        textBuf.current = (textBuf.current + e.key.toLowerCase()).slice(-6);
      }

      const matchedKonami =
        konamiBuf.current.length === KONAMI.length &&
        KONAMI.every((k, i) => konamiBuf.current[i] === k);
      const matchedWord = textBuf.current === 'secret';

      if ((matchedKonami || matchedWord) && !secretVaultUnlocked) {
        unlockSecretVault();
        playSecretUnlock(soundEnabled);
        setBanner(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [secretVaultUnlocked, unlockSecretVault, soundEnabled]);

  if (!banner) return null;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92vw]">
      <div className="duo-card p-4 border-fuchsia-400 bg-gradient-to-r from-fuchsia-950/95 via-purple-950/95 to-indigo-950/95 shadow-[0_0_40px_rgba(217,70,239,0.5)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-fuchsia-500/30 border border-fuchsia-400/50 flex items-center justify-center text-xl">
            <StudioIcon name="🗝️"/>
          </div>
          <div>
            <div className="text-xs font-extrabold text-fuchsia-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              SECRET SHADOW VAULT UNLOCKED!
            </div>
            <div className="text-[11px] text-slate-200 mt-0.5">
              Part 9 (100 Hidden Shadow Pages) is now open in Writing!
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveTrack('writing');
              setBanner(false);
            }}
            className="px-3 py-1.5 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-white text-xs font-extrabold"
          >
            Open
          </button>
          <button
            type="button"
            onClick={() => setBanner(false)}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
