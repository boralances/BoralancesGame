'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight, Flame, Gem, Search, Volume2, VolumeX } from 'lucide-react';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { KeyCraftEmblem } from '@/components/brand/KeyCraftEmblem';
import { MobileNavTrigger } from './MobileNavDrawer';

interface StudioPageHeaderProps {
  trackBadge?: string;
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  actions?: ReactNode;
}

export function StudioPageHeader({ trackBadge, title, subtitle, backHref = '/', backLabel = 'Studio', actions }: StudioPageHeaderProps) {
  const hydrated = useHydrated();
  const streak = useGameStore((s) => s.streak);
  const gems = useGameStore((s) => s.gems);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const osMode = useGameStore((s) => s.osMode);
  const sound = hydrated ? soundEnabled : true;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b111f]">
        <div className="max-w-7xl mx-auto px-4 sm:px-5 h-14 flex items-center gap-3">
          <MobileNavTrigger />
          <Link href="/" aria-label="KeyCraft Studio dashboard" className="shrink-0">
            <KeyCraftEmblem size={32} />
          </Link>
          <nav aria-label="Breadcrumb" className="hidden sm:flex min-w-0 items-center gap-1.5 text-sm text-slate-300">
            <Link href={backHref} className="hover:text-white">{backLabel}</Link>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            <span aria-current="page" className="truncate font-semibold text-white">{title}</span>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <button
              type="button"
              aria-label="Quick jump"
              onClick={() => window.dispatchEvent(new Event('open-command-palette'))}
              className="studio-tool min-h-9 flex items-center gap-2"
            >
              <Search className="w-4 h-4" />
              <span className="hidden md:inline">Quick jump</span>
              <kbd className="hidden md:inline font-mono text-[11px] text-slate-400">{hydrated && osMode === 'mac' ? '⌘K' : 'Ctrl+K'}</kbd>
            </button>
            <span className="flex items-center gap-1 text-sm font-bold text-orange-300" title="Day streak">
              <Flame className="w-4 h-4" /> {hydrated ? streak : 1}
            </span>
            <Link href="/shop" className="flex items-center gap-1 text-sm font-bold text-cyan-300" title="Gems">
              <Gem className="w-4 h-4" /> {hydrated ? gems : 150}
            </Link>
            <HeartsPill compact />
            <button type="button" aria-label="Sound effects" aria-pressed={sound} onClick={toggleSound} className="hidden sm:flex size-9 items-center justify-center rounded-lg text-slate-200 hover:bg-white/10">
              {sound ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>
      <div className="max-w-7xl mx-auto px-4 sm:px-5 pt-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          {trackBadge && <p className="text-sm font-semibold text-teal-300">{trackBadge}</p>}
          <h1 className="text-3xl font-extrabold text-white break-words">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-slate-300">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </>
  );
}
