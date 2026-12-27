'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, Music, Volume2, VolumeX, X } from 'lucide-react';
import { StylizedMascot } from '@/components/brand/StylizedMascot';
import { COURSE_COLORS, CourseIcon } from '@/components/icons/CourseIcon';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { COURSE_LABELS, isActivePath, studioNavigation } from '@/data/navigation';
import { getStudioRank } from '@/data/ranks';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { useLabels } from '@/lib/i18n';
import { useGameStore } from '@/store/useGameStore';
import { StudioStats } from './StudioStats';

const OPEN_EVENT = 'open-studio-nav';

export function MobileNavTrigger() {
  const { t } = useLabels();
  return (
    <button
      type="button"
      aria-label={t('Open studio navigation')}
      aria-haspopup="dialog"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      className="ui-icon-btn ui-icon-btn-outline size-10 lg:hidden"
    >
      <Menu aria-hidden />
    </button>
  );
}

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
  const { t, language } = useLabels();
  const s = useGameStore();
  const ref = useDialogFocus<HTMLDivElement>(true, onClose);
  const order = s.learningOrder.filter((track) => s.enabledTracks.includes(track));
  const mac = s.osMode === 'mac';

  return (
    <div className="fixed inset-0 z-[80] lg:hidden">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        lang={language}
        role="dialog"
        aria-modal="true"
        aria-label={t('Studio navigation')}
        className="kc-drawer absolute inset-y-0 left-0 flex w-[min(88vw,340px)] flex-col border-r border-line bg-surface-1"
      >
        <div className="flex h-15 flex-none items-center gap-3 border-b border-line-subtle px-4">
          <StylizedMascot skin={s.mascotSkin} size="xs" />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate font-bold text-ink">{s.avatarName}</div>
            <div className="text-xs text-ink-3">{getStudioRank(s.xp).title}</div>
          </div>
          <IconButton label={t('Close navigation')} side="end" outline onClick={onClose} className="size-10">
            <X />
          </IconButton>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-4">
          <StudioStats showFreezes showXp className="flex-wrap justify-between gap-x-3" />

          <section aria-label={t('Courses')}>
            <h2 className="ui-eyebrow px-2.5 pb-1">{t('Courses')}</h2>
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
                className="kc-nav-link"
                data-size="touch"
                style={{ '--accent': COURSE_COLORS[track] } as React.CSSProperties}
              >
                <CourseIcon track={track} />
                {t(COURSE_LABELS[track])}
                {s.activeTrack === track && <span className="ml-auto size-1.5 rounded-full bg-accent" />}
              </button>
            ))}
          </section>

          <nav aria-label={t('Studio navigation')} className="space-y-4">
            {studioNavigation(s.activeTrack).map(({ group, items }) => (
              <div key={group}>
                <h2 className="ui-eyebrow px-2.5 pb-1">{t(group)}</h2>
                {items.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={isActivePath(item.id, pathname) ? 'page' : undefined}
                    onClick={onClose}
                    className="kc-nav-link"
                    data-size="touch"
                  >
                    {item.icon} {t(item.label)}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
        </div>

        <section aria-label={t('Preferences')} className="grid flex-none grid-cols-3 gap-2 border-t border-line-subtle p-3">
          <Button className="min-h-11 px-2 text-[13px]" onClick={() => s.setOsMode(mac ? 'windows' : 'mac')}>
            {t('Keys')}: {mac ? '⌘' : 'Ctrl'}
          </Button>
          <Button className="min-h-11 px-2 text-[13px]" aria-pressed={s.soundEnabled} onClick={s.toggleSound} icon={s.soundEnabled ? <Volume2 /> : <VolumeX />}>
            {t('Sound')}
          </Button>
          <Button className="min-h-11 px-2 text-[13px]" aria-pressed={s.ambientSynthEnabled} onClick={s.toggleAmbientSynth} icon={<Music />}>
            {t('Focus')}
          </Button>
        </section>
      </div>
    </div>
  );
}
