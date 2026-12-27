'use client';

import { COURSE_LABELS, isActivePath, studioNavigation } from '@/data/navigation';
import { StudioText } from '@/components/icons/StudioIcons';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { Box, Code2, Music, PenTool, Search, Workflow } from 'lucide-react';
import { useGameStore, useHydrated, type TrackId } from '@/store/useGameStore';
import { TRACKS } from '@/data/lessons';
import { useLabels } from '@/lib/i18n';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { playSecretUnlock, setAmbientSynthPlaying } from '@/lib/audio';
import { StylizedMascot } from '@/components/brand/StylizedMascot';

const TRACK_ICONS: Record<TrackId, React.ReactNode> = {
  blender: <Box className="w-4 h-4 text-orange-400" />,
  blueprints: <Workflow className="w-4 h-4 text-sky-400" />,
  coding: <Code2 className="w-4 h-4 text-emerald-400" />,
  writing: <PenTool className="w-4 h-4 text-pink-400" />,
};

export function DuoSidebar() {
  const { t } = useLabels();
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
  const ambientSynthEnabled = useGameStore((s) => s.ambientSynthEnabled);
  const toggleAmbientSynth = useGameStore((s) => s.toggleAmbientSynth);

  const [owlClicks, setOwlClicks] = useState(0);
  const [owlToast, setOwlToast] = useState<string | null>(null);

  const safeTrack: TrackId = hydrated ? activeTrack : 'blender';
  const safeMascot = hydrated ? mascotSkin || '🦉' : '🦉';
  const safeAmbient = hydrated ? Boolean(ambientSynthEnabled) : false;

  useEffect(() => {
    setAmbientSynthPlaying(safeAmbient);
  }, [safeAmbient]);

  const handleMascotClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    blurOnClick(e);
    if (secretVaultUnlocked) {
      setOwlToast('Secret Vault is already open! 🗝️');
      setTimeout(() => setOwlToast(null), 2200);
      return;
    }
    const next = owlClicks + 1;
    setOwlClicks(next);
    if (next >= 5) {
      unlockSecretVault();
      playSecretUnlock(soundEnabled);
      setOwlToast('🗝️ SECRET SHADOW VAULT UNLOCKED! Check Writing → Part 9!');
      setTimeout(() => setOwlToast(null), 4000);
    } else {
      setOwlToast(`Hoot! (${next}/5 taps...)`);
      setTimeout(() => setOwlToast(null), 1400);
    }
  };
  const safeOrder: TrackId[] =
    hydrated && learningOrder?.length
      ? learningOrder
      : ['blender', 'blueprints', 'coding', 'writing'];
  const safeEnabled: TrackId[] =
    hydrated && enabledTracks?.length
      ? enabledTracks
      : ['blender', 'blueprints', 'coding', 'writing'];

  const orderedTracks = safeOrder
    .filter((id) => safeEnabled.includes(id))
    .map((id) => TRACKS.find((t) => t.id === id))
    .filter((t): t is (typeof TRACKS)[number] => Boolean(t));

  return (
    <aside className="kc-rail hidden lg:flex w-60 shrink-0 flex-col sticky top-0 h-screen border-r border-white/[0.08] bg-[#090d18]/95 px-4 py-5 justify-between">
      <div className="kc-rail-scroll">
        {/* Iconic Duolingo-Style Brand + Secret 5x Mascot Click */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 px-2 py-1">
            <button
              type="button"
              onClick={handleMascotClick}
              title="Tap me 5 times for a secret..."
              className="hover:scale-110 active:scale-95 transition-transform"
            >
              <StylizedMascot skin={safeMascot} size="sm" />
            </button>
            <Link href="/" className="group">
              <div className="text-lg font-extrabold tracking-tight text-white leading-none group-hover:brightness-110">
                KeyCraft
              </div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-slate-300 mt-0.5">
                {t('Studio')}
              </div>
            </Link>
          </div>
          {owlToast && (
            <div className="mx-1 px-2.5 py-1.5 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/50 text-[10px] font-bold text-fuchsia-200">
              <StudioText text={String(owlToast ?? "")}/>
            </div>
          )}
        </div>

        {/* Quick Command Palette Trigger */}
        <button
          type="button"
          onClick={(e) => {
            blurOnClick(e);
            window.dispatchEvent(new Event('open-command-palette'));
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-xs font-semibold text-slate-300 hover:text-white transition"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-sky-400" />
            {t('Quick jump')}
          </span>
          <kbd className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-mono text-slate-400">
            Ctrl+K
          </kbd>
        </button>

        {/* Ordered Courses Switcher */}
        <div className="kc-courses">
          <div className="px-2 text-[11px] font-mono font-extrabold uppercase tracking-wider text-slate-300">
            {t('Courses')}
          </div>
          <div className="space-y-1">
            {orderedTracks.map(({ id }) => {
              const active = safeTrack === id;
              return (
                <button
                  key={id} aria-pressed={active}
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    setActiveTrack(id);
                    if (pathname !== '/') router.push('/');
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold border transition ${
                    active
                      ? 'bg-white/[0.09] border-white/15 text-white'
                      : 'border-transparent text-slate-300 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {TRACK_ICONS[id]}
                    <span>{t(COURSE_LABELS[id])}</span>
                  </span>
                  {active&&<span className="kc-dot"/>}
                </button>
              );
            })}
          </div>
        </div>
        <nav aria-label={t('Studio navigation')}>
          {studioNavigation(safeTrack).map(({ group, items }, i) => (
            <details key={group} open={i < 2 || items.some((item) => isActivePath(item.id, pathname))}>
              <summary>{t(group)}</summary>
              {items.map((item) => {
                const active = isActivePath(item.id, pathname);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className="flex items-center gap-3 border border-transparent text-slate-300 hover:bg-white/[0.05] hover:text-white transition"
                  >
                    {item.icon}
                    <span>{t(item.label)}</span>
                  </Link>
                );
              })}
            </details>
          ))}
        </nav>


      </div>

      <div className="space-y-2 pt-2 border-t border-white/10">
        <button
          type="button"
          onClick={(e) => {
            blurOnClick(e);
            toggleAmbientSynth();
          }}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-extrabold border-2 transition ${
            safeAmbient
              ? 'bg-violet-500/20 border-violet-400/60 text-violet-200'
              : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
          }`}
        >
          <span className="flex items-center gap-2">
            <Music className="w-4 h-4 text-violet-300" />
            {t('Focus audio')}
          </span>
          <span className="text-[10px] font-mono uppercase">
            {t(safeAmbient ? 'ON' : 'OFF')}
          </span>
        </button>

      </div>
    </aside>
  );
}
