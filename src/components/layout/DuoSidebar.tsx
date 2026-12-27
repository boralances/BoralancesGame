'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { Music, Search } from 'lucide-react';
import { StylizedMascot } from '@/components/brand/StylizedMascot';
import { COURSE_COLORS, CourseIcon } from '@/components/icons/CourseIcon';
import { StudioText } from '@/components/icons/StudioIcons';
import { COURSE_LABELS, isActivePath, studioNavigation } from '@/data/navigation';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { playSecretUnlock, setAmbientSynthPlaying } from '@/lib/audio';
import { useLabels } from '@/lib/i18n';
import { useGameStore, useHydrated, type TrackId } from '@/store/useGameStore';

const ALL_TRACKS: TrackId[] = ['blender', 'blueprints', 'coding', 'writing'];

export function DuoSidebar() {
  const { t, language } = useLabels();
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useHydrated();
  const activeTrack = useGameStore((s) => s.activeTrack);
  const setActiveTrack = useGameStore((s) => s.setActiveTrack);
  const learningOrder = useGameStore((s) => s.learningOrder);
  const enabledTracks = useGameStore((s) => s.enabledTracks);
  const mascotSkin = useGameStore((s) => s.mascotSkin);
  const secretVaultUnlocked = useGameStore((s) => s.secretVaultUnlocked);
  const unlockSecretVault = useGameStore((s) => s.unlockSecretVault);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const osMode = useGameStore((s) => s.osMode);
  const ambientSynthEnabled = useGameStore((s) => s.ambientSynthEnabled);
  const toggleAmbientSynth = useGameStore((s) => s.toggleAmbientSynth);

  const [mascotTaps, setMascotTaps] = useState(0);
  const [mascotNote, setMascotNote] = useState<string | null>(null);

  const track: TrackId = hydrated ? activeTrack : 'blender';
  const skin = hydrated ? mascotSkin || '🦉' : '🦉';
  const ambient = hydrated ? Boolean(ambientSynthEnabled) : false;
  const order = hydrated && learningOrder?.length ? learningOrder : ALL_TRACKS;
  const enabled = hydrated && enabledTracks?.length ? enabledTracks : ALL_TRACKS;

  useEffect(() => {
    setAmbientSynthPlaying(ambient);
  }, [ambient]);

  const say = (note: string, ms: number) => {
    setMascotNote(note);
    setTimeout(() => setMascotNote(null), ms);
  };
  const handleMascotClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    blurOnClick(e);
    if (secretVaultUnlocked) return say('The secret vault is already open. 🗝️', 2200);
    const taps = mascotTaps + 1;
    setMascotTaps(taps);
    if (taps < 5) return say(`Hoot. ${taps} of 5 taps.`, 1400);
    unlockSecretVault();
    playSecretUnlock(soundEnabled);
    say('🗝️ Secret vault unlocked. Look in Typing, part 9.', 4000);
  };

  return (
    <aside lang={language} className="kc-rail hidden lg:flex">
      <div className="flex h-15 flex-none items-center gap-3 border-b border-line-subtle px-4">
        <button type="button" onClick={handleMascotClick} title="Tap me 5 times for a secret..." className="rounded-control">
          <StylizedMascot skin={skin} size="xs" />
        </button>
        <Link href="/" className="rounded-md leading-tight">
          <span className="block text-base font-extrabold tracking-tight text-ink">KeyCraft</span>
          <span className="ui-eyebrow block">{t('Studio')}</span>
        </Link>
      </div>

      <div className="kc-rail-scroll">
        {mascotNote && (
          <p role="status" className="ui-status mb-3" data-tone="info">
            <span><StudioText text={mascotNote} /></span>
          </p>
        )}
        <button
          type="button"
          onClick={(e) => {
            blurOnClick(e);
            window.dispatchEvent(new Event('open-command-palette'));
          }}
          className="ui-btn ui-btn-secondary mb-4 w-full justify-start px-2.5"
        >
          <Search className="text-ink-3" aria-hidden />
          <span className="text-ink-2">{t('Quick jump')}</span>
          <kbd className="ui-kbd ml-auto">{hydrated && osMode === 'mac' ? '⌘K' : 'Ctrl+K'}</kbd>
        </button>

        <div role="group" aria-label={t('Courses')} className="mb-3 space-y-0.5 border-b border-line-subtle pb-3">
          <p className="ui-eyebrow px-2.5 pb-1.5">{t('Courses')}</p>
          {order.filter((id) => enabled.includes(id)).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={track === id}
              onClick={(e) => {
                blurOnClick(e);
                setActiveTrack(id);
                if (pathname !== '/') router.push('/');
              }}
              className="kc-nav-link"
              style={{ '--accent': COURSE_COLORS[id] } as React.CSSProperties}
            >
              <CourseIcon track={id} />
              {t(COURSE_LABELS[id])}
              {track === id && <span className="ml-auto size-1.5 rounded-full bg-accent" />}
            </button>
          ))}
        </div>

        <nav aria-label={t('Studio navigation')} className="space-y-2">
          {studioNavigation(track).map(({ group, items }, i) => (
            <details key={group} className="kc-nav-group" open={i < 2 || items.some((item) => isActivePath(item.id, pathname))}>
              <summary className="ui-eyebrow">{t(group)}</summary>
              <div className="space-y-0.5 pt-0.5">
                {items.map((item) => (
                  <Link key={item.id} href={item.href} aria-current={isActivePath(item.id, pathname) ? 'page' : undefined} className="kc-nav-link">
                    {item.icon}
                    {t(item.label)}
                  </Link>
                ))}
              </div>
            </details>
          ))}
        </nav>
      </div>

      <div className="flex-none border-t border-line-subtle p-3">
        <button
          type="button"
          aria-pressed={ambient}
          onClick={(e) => {
            blurOnClick(e);
            toggleAmbientSynth();
          }}
          className="ui-btn ui-btn-ghost w-full justify-start px-2.5"
        >
          <Music aria-hidden />
          {t('Focus audio')}
          <span className="ui-num ml-auto text-xs">{t(ambient ? 'On' : 'Off')}</span>
        </button>
      </div>
    </aside>
  );
}
