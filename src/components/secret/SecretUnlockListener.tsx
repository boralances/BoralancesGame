'use client';

import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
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
    <div role="status" className="ui-floating fixed inset-x-4 bottom-20 z-[60] mx-auto flex max-w-md items-center gap-3 p-4 lg:bottom-6">
      <KeyRound className="size-5 shrink-0 text-accent-text" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-ink">Secret vault unlocked</p>
        <p className="text-[13px] leading-snug text-ink-2">Part 9, with 100 hidden pages, is now open in Typing.</p>
      </div>
      <Button
        onClick={() => {
          setActiveTrack('writing');
          setBanner(false);
        }}
      >
        Open
      </Button>
      <IconButton label="Close" side="top" onClick={() => setBanner(false)}>
        <X />
      </IconButton>
    </div>
  );
}
