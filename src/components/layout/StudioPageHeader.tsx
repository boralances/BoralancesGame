'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight, Search } from 'lucide-react';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { KeyCraftEmblem } from '@/components/brand/KeyCraftEmblem';
import { MobileNavTrigger } from './MobileNavDrawer';
import { SoundToggle, StudioStats } from './StudioStats';

interface StudioPageHeaderProps {
  trackBadge?: string;
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  actions?: ReactNode;
}

/** The 60px bar and title block of every hub page. The content goes in a `.ui-page` container below. */
export function StudioPageHeader({ trackBadge, title, subtitle, backHref = '/', backLabel = 'Studio', actions }: StudioPageHeaderProps) {
  const hydrated = useHydrated();
  const osMode = useGameStore((s) => s.osMode);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line-subtle bg-surface-1">
        <div className="ui-page flex h-15 items-center gap-3 py-0">
          <MobileNavTrigger />
          <Link href="/" aria-label="KeyCraft Studio dashboard" className="shrink-0 rounded-lg">
            <KeyCraftEmblem size={30} />
          </Link>
          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm text-ink-2 sm:flex">
            <Link href={backHref} className="rounded-md hover:text-ink">{backLabel}</Link>
            <ChevronRight className="size-3.5 shrink-0 text-ink-3" aria-hidden />
            <span aria-current="page" className="truncate font-semibold text-ink">{title}</span>
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              aria-label="Quick jump"
              onClick={() => window.dispatchEvent(new Event('open-command-palette'))}
              className="ui-btn ui-btn-secondary max-md:size-10 max-md:p-0"
            >
              <Search aria-hidden />
              <span className="hidden md:inline">Quick jump</span>
              <kbd className="ui-kbd hidden md:inline">{hydrated && osMode === 'mac' ? '⌘K' : 'Ctrl+K'}</kbd>
            </button>
            <StudioStats className="gap-2.5 sm:gap-4" />
            <SoundToggle className="hidden sm:inline-grid" />
          </div>
        </div>
      </header>
      <div className="ui-page flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-0 sm:pt-8">
        <div className="min-w-0 max-w-2xl">
          {trackBadge && <p className="ui-eyebrow mb-1.5">{trackBadge}</p>}
          <h1 className="ui-display break-words">{title}</h1>
          {subtitle && <p className="ui-body mt-1.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </>
  );
}
