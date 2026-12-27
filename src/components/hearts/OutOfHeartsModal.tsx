'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Gem, Heart, Infinity as InfinityIcon, ShieldPlus, Timer } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { StatusCard } from '@/components/ui/Status';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { playLessonComplete } from '@/lib/audio';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { HeartDrill } from './HeartDrill';

const REFILL_COST = 40;

export function formatCountdown(targetMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  const m = Math.floor(diffSec / 60);
  const s = diffSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface OutOfHeartsModalProps {
  open: boolean;
  contextLabel?: string;
  onRecovered?: () => void;
  onExitHref?: string;
}

export function OutOfHeartsModal({ open, ...rest }: OutOfHeartsModalProps) {
  const hydrated = useHydrated();
  return open && hydrated ? createPortal(<OutOfHearts {...rest} />, document.body) : null;
}

const stayOpen = () => {};

function OutOfHearts({ contextLabel = 'Practice', onRecovered, onExitHref = '/' }: Omit<OutOfHeartsModalProps, 'open'>) {
  const gems = useGameStore((s) => s.gems) ?? 150;
  const nextHeartAt = useGameStore((s) => s.nextHeartAt);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const buyShopItem = useGameStore((s) => s.buyShopItem);
  const toggleZenMode = useGameStore((s) => s.toggleZenMode);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [drill, setDrill] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Without a heart there is nothing to go back to, so Escape does not close this one.
  const ref = useDialogFocus<HTMLDivElement>(true, stayOpen);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="fixed inset-0 z-[90] flex overflow-y-auto bg-black/75 p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="out-of-hearts" className="ui-floating ui-modal m-auto w-full max-w-md space-y-5 p-6 text-center">
        <div>
          <Heart className="mx-auto size-10 text-bad" aria-hidden />
          {/* Focus starts here: a learner who is still typing must not press a button by accident. */}
          <h2 id="out-of-hearts" data-autofocus tabIndex={-1} style={{ outline: 'none' }} className="ui-title-lg mt-3">Out of hearts</h2>
          <p className="ui-body mt-1">You ran out of hearts in {contextLabel}. Get one back to keep going.</p>
          <Badge className="mt-3" icon={<Timer aria-hidden />}>
            Next free heart in <span className="ui-num">{nextHeartAt ? formatCountdown(nextHeartAt, nowMs) : '05:00'}</span>
          </Badge>
        </div>

        {problem && <StatusCard tone="warn" role="alert" className="text-left">{problem}</StatusCard>}

        {drill ? (
          <HeartDrill onEarned={() => { setDrill(false); onRecovered?.(); }} />
        ) : (
          <div className="space-y-2">
            <Button variant="primary" size="lg" className="w-full" icon={<ShieldPlus />} onClick={(e) => { blurOnClick(e); setDrill(true); }}>
              Practice for a free heart
            </Button>
            <Button
              size="lg"
              className="w-full"
              icon={<Gem className="text-info" />}
              disabled={gems < REFILL_COST}
              onClick={(e) => {
                blurOnClick(e);
                const res = buyShopItem('refill_hearts');
                if (!res.ok) return setProblem(res.message);
                playLessonComplete(soundEnabled);
                onRecovered?.();
              }}
            >
              Refill all hearts for {REFILL_COST} gems
            </Button>
            <p className="pt-0.5 text-[13px] text-ink-2">You have <span className="tabular-nums">{gems}</span> gems.</p>
            <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
              <Button
                variant="ghost"
                className="min-h-10"
                icon={<InfinityIcon />}
                onClick={(e) => {
                  blurOnClick(e);
                  toggleZenMode();
                  onRecovered?.();
                }}
              >
                Use zen mode
              </Button>
              <ButtonLink variant="ghost" className="min-h-10" href={onExitHref}>Return home</ButtonLink>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
