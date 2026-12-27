'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Box, Code2, Flame, Gem, Menu, Music, PenTool, Volume2, VolumeX, Workflow, X, Zap } from 'lucide-react';
import { useGameStore, useHydrated, type TrackId } from '@/store/useGameStore';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { StylizedMascot } from '@/components/brand/StylizedMascot';
import { COURSE_LABELS, isActivePath, studioNavigation } from '@/data/navigation';
import { useLabels } from '@/lib/i18n';
import { getStudioRank } from '@/data/ranks';

const OPEN_EVENT = 'open-studio-nav';

export function MobileNavTrigger() {
  const { t } = useLabels();
  return (
    <button
      type="button"
      aria-label={t('Open studio navigation')}
      aria-haspopup="dialog"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      className="lg:hidden shrink-0 size-10 rounded-xl bg-cyan-300 text-slate-950 flex items-center justify-center"
    >
      <Menu className="w-5 h-5" />
    </button>
  );
}

const TRACK_ICONS: Record<TrackId, React.ReactNode> = {
  blender: <Box className="w-4 h-4 text-orange-400" />,
  blueprints: <Workflow className="w-4 h-4 text-sky-400" />,
  coding: <Code2 className="w-4 h-4 text-emerald-400" />,
  writing: <PenTool className="w-4 h-4 text-pink-400" />,
};

export function MobileNavDrawer() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  // A drawer left open while the window grows would trap focus behind the desktop sidebar.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1024px)');
    const close = () => wide.matches && setOpen(false);
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);

  return open ? <Drawer pathname={pathname} onClose={() => setOpen(false)} /> : null;
}

function Drawer({ pathname, onClose }: { pathname: string; onClose: () => void }) {
  const router = useRouter();
  const { t } = useLabels();
  const hydrated = useHydrated();
  const s = useGameStore();
  const ref = useDialogFocus<HTMLDivElement>(true, onClose);
  const rank = getStudioRank(s.xp);
  const order = s.learningOrder.filter((track) => s.enabledTracks.includes(track));
  const mac = s.osMode === 'mac';

  return (
    <div className="fixed inset-0 z-[80] lg:hidden">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={t('Studio navigation')}
        className="kc-drawer absolute inset-y-0 left-0 w-[min(88vw,340px)] overflow-y-auto overscroll-contain bg-[#0f1625] border-r border-white/15 p-4 space-y-5"
      >
        <div className="flex items-center gap-3">
          <StylizedMascot skin={s.mascotSkin} size="md" />
          <div className="min-w-0 flex-1">
            <div className="font-extrabold text-white truncate">{s.avatarName}</div>
            <div className="text-xs text-slate-300">{rank.title}</div>
          </div>
          <button type="button" aria-label={t('Close navigation')} onClick={onClose} className="studio-tool size-10 flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-bold">
          <span className="flex items-center gap-1 text-orange-300" title="Day streak">
            <Flame className="w-4 h-4" /> {s.streak}
          </span>
          <span className="flex items-center gap-1 text-amber-200" title="Total XP">
            <Zap className="w-4 h-4" /> {s.xp.toLocaleString('en-US')}
          </span>
          <span className="flex items-center gap-1 text-cyan-300" title="Gems">
            <Gem className="w-4 h-4" /> {s.gems}
          </span>
          {hydrated && <HeartsPill compact />}
        </div>

        <section aria-label={t('Courses')} className="grid grid-cols-2 gap-2">
          {order.map((track) => (
            <button
              key={track}
              type="button"
              aria-pressed={s.activeTrack === track}
              onClick={() => {
                s.setActiveTrack(track);
                onClose();
                if (pathname !== '/') router.push('/');
              }}
              className="flex items-center gap-2 min-h-11 px-3 rounded-xl border border-white/10 text-[13px] font-semibold text-slate-200 aria-pressed:bg-[#223247] aria-pressed:border-cyan-300/40"
            >
              {TRACK_ICONS[track]} {t(COURSE_LABELS[track])}
            </button>
          ))}
        </section>

        <nav aria-label={t('Studio navigation')} className="space-y-4">
          {studioNavigation(s.activeTrack).map(({ group, items }) => (
            <div key={group}>
              <h2 className="px-1 pb-1 text-xs font-bold text-slate-400">{t(group)}</h2>
              {items.map((item) => {
                const active = isActivePath(item.id, pathname);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={onClose}
                    className="flex items-center gap-3 min-h-11 px-3 rounded-xl text-sm font-semibold text-slate-200 aria-[current=page]:bg-[#173337] aria-[current=page]:text-[#9df3d9]"
                  >
                    {item.icon} {t(item.label)}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <section aria-label={t('Preferences')} className="grid grid-cols-3 gap-2 pt-4 border-t border-white/10 text-xs font-semibold">
          <button type="button" className="studio-tool min-h-11" onClick={() => s.setOsMode(mac ? 'windows' : 'mac')}>
            {t('Keys')}: {mac ? '⌘' : 'Ctrl'}
          </button>
          <button type="button" className="studio-tool min-h-11 flex items-center justify-center gap-1.5" aria-pressed={s.soundEnabled} onClick={s.toggleSound}>
            {s.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />} {t('Sound')}
          </button>
          <button type="button" className="studio-tool min-h-11 flex items-center justify-center gap-1.5" aria-pressed={s.ambientSynthEnabled} onClick={s.toggleAmbientSynth}>
            <Music className="w-4 h-4" /> {t('Focus')}
          </button>
        </section>
      </div>
    </div>
  );
}
