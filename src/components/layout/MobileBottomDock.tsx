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
  const { t, language } = useLabels();
  if (!HUBS.has(pathname)) return null;
  return (
    <>
      <div aria-hidden="true" className="kc-dock-space lg:hidden" />
      <nav lang={language} aria-label={t('Quick navigation')} className="kc-dock fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 lg:hidden">
        {TABS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>
            <Icon className="size-5" aria-hidden />
            {t(label)}
          </Link>
        ))}
      </nav>
    </>
  );
}
