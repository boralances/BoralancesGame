'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Gem, Heart, Infinity as InfinityIcon, ShieldPlus, ShoppingBag, Snowflake, X, Zap } from 'lucide-react';
import { StudioText } from '@/components/icons/StudioIcons';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { IconButton } from '@/components/ui/IconButton';
import { StatusCard } from '@/components/ui/Status';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { playLessonComplete } from '@/lib/audio';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { HeartDrill } from './HeartDrill';
import { formatCountdown } from './OutOfHeartsModal';

const REFILL_COST = 40;
const BOOST_COST = 75;

export function HeartsPill({ compact = false }: { compact?: boolean }) {
  const hydrated = useHydrated();
  const hearts = useGameStore((s) => s.hearts);
  const maxHearts = useGameStore((s) => s.maxHearts);
  const zenMode = useGameStore((s) => s.zenMode);
  const [open, setOpen] = useState(false);

  const zen = hydrated && zenMode;
  const left = hydrated ? hearts : 5;
  const low = !zen && left <= 1;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          // A key press keeps the focus, so the dialog can give it back. A mouse click must not leave Space on this button.
          if (e.detail) blurOnClick(e);
          setOpen(true);
        }}
        aria-haspopup="dialog"
        title="Hearts and power-ups"
        className={`ui-btn gap-1.5 px-2 font-bold tabular-nums ${compact ? 'ui-btn-sm text-sm' : ''} ${low ? 'ui-btn-danger' : 'ui-btn-ghost text-ink'}`}
      >
        <Heart className="size-4 fill-current text-bad" aria-hidden />
        {zen ? '∞' : `${left}/${maxHearts}`}
      </button>
      {/* In the body, so a bar's stacking order or blur cannot trap it. */}
      {open && createPortal(<HeartsDialog onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function HeartsDialog({ onClose }: { onClose: () => void }) {
  const hearts = useGameStore((s) => s.hearts);
  const maxHearts = useGameStore((s) => s.maxHearts);
  const zen = useGameStore((s) => s.zenMode);
  const nextHeartAt = useGameStore((s) => s.nextHeartAt);
  const gems = useGameStore((s) => s.gems) ?? 150;
  const freezes = useGameStore((s) => s.streakFreezes) ?? 1;
  const lastFreezeSavedDate = useGameStore((s) => s.lastFreezeSavedDate);
  const xpBoostUntil = useGameStore((s) => s.xpBoostUntil) ?? 0;
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const buyShopItem = useGameStore((s) => s.buyShopItem);
  const toggleZenMode = useGameStore((s) => s.toggleZenMode);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [drill, setDrill] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const ref = useDialogFocus<HTMLDivElement>(true, onClose);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 2400);
    return () => clearTimeout(id);
  }, [note]);

  const buy = (item: 'xp_boost' | 'refill_hearts') => (e: React.MouseEvent<HTMLButtonElement>) => {
    blurOnClick(e);
    const res = buyShopItem(item);
    if (res.ok) playLessonComplete(soundEnabled);
    setNote({ text: res.message, ok: res.ok });
  };
  const boosted = xpBoostUntil > nowMs;
  const missing = !zen && hearts < maxHearts;

  return (
    <div className="fixed inset-0 z-[90] flex overflow-y-auto bg-black/70 p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Hearts and power-ups" className="ui-floating ui-modal m-auto w-full max-w-md space-y-5 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="ui-title">Hearts and power-ups</h2>
          <IconButton label="Close" side="left" onClick={onClose} className="-mr-2">
            <X />
          </IconButton>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <span className="flex gap-1.5" aria-hidden="true">
              {Array.from({ length: maxHearts }, (_, i) => (
                <Heart key={i} className={`size-6 ${zen || i < hearts ? 'fill-current text-bad' : 'text-ink-3'}`} />
              ))}
            </span>
            <span className="ui-num text-sm font-bold text-ink">{zen ? '∞' : `${hearts}/${maxHearts}`}</span>
          </div>
          <p className="ui-body">
            {zen ? 'Zen mode is on. Hearts never run out.' : missing ? (
              <>Next free heart in <span className="ui-num">{nextHeartAt ? formatCountdown(nextHeartAt, nowMs) : '05:00'}</span>.</>
            ) : 'Your hearts are full.'}
          </p>
        </div>

        {note && <StatusCard tone={note.ok ? 'ok' : 'warn'} role="status"><StudioText text={note.text} /></StatusCard>}

        {drill ? (
          <HeartDrill onEarned={() => { setDrill(false); setNote({ text: 'You earned 1 heart.', ok: true }); }} />
        ) : missing && (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="primary" className="min-h-10" icon={<ShieldPlus />} onClick={(e) => { blurOnClick(e); setDrill(true); }}>
              Practice for a heart
            </Button>
            <Button className="min-h-10" icon={<Gem className="text-info" />} disabled={gems < REFILL_COST} onClick={buy('refill_hearts')}>
              Refill for {REFILL_COST} gems
            </Button>
          </div>
        )}

        <dl className="divide-y divide-line-subtle border-y border-line-subtle text-sm">
          <div className="flex min-h-14 items-center gap-3 py-2">
            <Snowflake className="size-5 shrink-0 text-info" aria-hidden />
            <div className="min-w-0 flex-1">
              <dt className="font-semibold text-ink">Streak freezes</dt>
              <dd className="text-[13px] text-ink-2">{lastFreezeSavedDate ? `Saved your streak on ${lastFreezeSavedDate}` : 'Protects a missed day by itself'}</dd>
            </div>
            <span className="ui-num font-bold text-ink">{freezes} ready</span>
          </div>
          <div className="flex min-h-14 items-center gap-3 py-2">
            <Zap className="size-5 shrink-0 text-warn" aria-hidden />
            <div className="min-w-0 flex-1">
              <dt className="font-semibold text-ink">2x XP boost</dt>
              <dd className="text-[13px] text-ink-2">{boosted ? 'Active now' : 'Doubles your XP for 10 minutes'}</dd>
            </div>
            {boosted ? (
              <span className="ui-num font-bold text-ink">{formatCountdown(xpBoostUntil, nowMs)}</span>
            ) : (
              <Button size="sm" disabled={gems < BOOST_COST} onClick={buy('xp_boost')}>{BOOST_COST} gems</Button>
            )}
          </div>
        </dl>

        <div className="grid grid-cols-2 gap-2">
          <Button className="min-h-10" icon={<InfinityIcon />} aria-pressed={zen} onClick={(e) => { blurOnClick(e); toggleZenMode(); }}>
            Zen mode
          </Button>
          <ButtonLink href="/shop" className="min-h-10" icon={<ShoppingBag />} onClick={onClose}>Open shop</ButtonLink>
        </div>
      </div>
    </div>
  );
}
