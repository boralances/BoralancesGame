'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLabels } from '@/lib/i18n';
import { BookOpen, Box, BriefcaseBusiness, Cpu, Trophy } from 'lucide-react';

const TABS = [
  { href: '/', label: 'Learn', Icon: BookOpen },
  { href: '/world3d', label: '3D Quest', Icon: Box },
  { href: '/jobs', label: 'Jobs', Icon: BriefcaseBusiness },
  { href: '/compute-it', label: 'CPU', Icon: Cpu },
  { href: '/portfolio', label: 'Portfolio', Icon: Trophy },
];
const HUBS = new Set([...TABS.map((tab) => tab.href), '/capstone', '/shop']);

/** Thumb navigation on hub pages. Workspaces hide it with `data-workspace` on their root. */
export function MobileBottomDock() {
  const pathname = usePathname();
  const { t } = useLabels();
  if (!HUBS.has(pathname)) return null;
  return (
    <>
      <div aria-hidden="true" className="kc-dock-space lg:hidden" />
      <nav aria-label={t('Quick navigation')} className="kc-dock lg:hidden fixed bottom-0 inset-x-0 z-50 grid grid-cols-5 bg-[#0f1625] border-t border-white/15">
        {TABS.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? 'page' : undefined}
            className="flex flex-col items-center justify-center gap-0.5 min-h-14 text-[11px] font-semibold text-slate-300 aria-[current=page]:text-[#74f6cc]"
          >
            <Icon className="w-5 h-5" />
            {t(label)}
          </Link>
        ))}
      </nav>
    </>
  );
}
