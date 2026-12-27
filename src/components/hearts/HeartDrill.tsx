'use client';

import { useEffect, useRef, useState } from 'react';
import { playError, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { useGameStore } from '@/store/useGameStore';

const DRILL_KEYS = ['F', 'J', 'D', 'K', 'G', 'H', 'S', 'L'];
const DRILL_LENGTH = 3;

/** Three keys in order earn a heart. Mount it to start a round. */
export function HeartDrill({ onEarned }: { onEarned: () => void }) {
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const earnPracticeHeart = useGameStore((s) => s.earnPracticeHeart);
  const [keys] = useState(() => Array.from({ length: DRILL_LENGTH }, () => DRILL_KEYS[Math.floor(Math.random() * DRILL_KEYS.length)]));
  const [at, setAt] = useState(0);
  const [missed, setMissed] = useState(false);
  const done = useRef(onEarned);
  done.current = onEarned;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key.toUpperCase() !== keys[at]) {
        playError(soundEnabled);
        setMissed(true);
        return;
      }
      setMissed(false);
      playStepSuccess(soundEnabled, at + 1);
      setAt(at + 1);
      if (at + 1 < keys.length) return;
      earnPracticeHeart();
      playLessonComplete(soundEnabled);
      done.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [at, keys, soundEnabled, earnPracticeHeart]);

  return (
    <div role="status" className="ui-inset space-y-3 p-4 text-center">
      <p className="text-sm font-semibold text-ink">Press these keys in order to earn a heart</p>
      <div className="flex justify-center gap-2.5">
        {keys.map((key, i) => (
          <kbd key={i} className="drill-key" data-state={i < at ? 'done' : i === at ? 'now' : undefined}>
            {key}
          </kbd>
        ))}
      </div>
      <p className="text-[13px] text-ink-2">{missed ? `Not that one. Press ${keys[at]}.` : `Next key: ${keys[Math.min(at, keys.length - 1)]}`}</p>
    </div>
  );
}
