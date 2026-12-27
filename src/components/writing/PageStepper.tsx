'use client';

import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { blurOnClick } from '@/hooks/useShortcutGuard';

interface PageStepperProps {
  chapterId: string;
  pages: { pageNumber: number }[];
  current: number;
  stars: Record<string, number>;
  onPick: (index: number) => void;
}

export function PageStepper({ chapterId, pages, current, stars, onPick }: PageStepperProps) {
  const go = (index: number) => (e: React.MouseEvent<HTMLElement>) => {
    blurOnClick(e);
    onPick(index);
  };
  return (
    <nav aria-label="Pages" className="typing-pages max-sm:w-full">
      <IconButton label="Previous page" className="max-sm:size-10" disabled={current === 0} onClick={go(current - 1)}><ArrowLeft aria-hidden="true" /></IconButton>
      <ol>
        {pages.map((page, i) => {
          const earned = stars[`${chapterId}:p${page.pageNumber}`] ?? 0;
          return (
            <li key={page.pageNumber}>
              <button type="button" className="typing-page" aria-current={i === current ? 'step' : undefined} aria-label={`Page ${page.pageNumber}, ${earned} stars`} onClick={go(i)}>
                {page.pageNumber}
                <i aria-hidden="true">{[1, 2, 3].map((n) => <span key={n} data-on={n <= earned} />)}</i>
              </button>
            </li>
          );
        })}
      </ol>
      <IconButton label="Next page" className="max-sm:size-10" disabled={current >= pages.length - 1} onClick={go(current + 1)}><ArrowRight aria-hidden="true" /></IconButton>
    </nav>
  );
}
