'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Code2, Crown, Grid, Keyboard, KeyRound, Lock, Map as MapIcon, Skull, Star, Swords, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { IconButton } from '@/components/ui/IconButton';
import { Meter } from '@/components/ui/Progress';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { useLabels } from '@/lib/i18n';
import { CODE_FLOW, WRITING_PARTS, type WritingChapterMeta } from '@/data/writingCurriculum';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { blurOnClick } from '@/hooks/useShortcutGuard';

const TOTAL_CHAPTERS = WRITING_PARTS.filter((p) => !p.isSecret).reduce((sum, p) => sum + p.chapters.length, 0);
/** How far each stop on the path sits from the middle. */
const PATH_OFFSETS = ['-translate-x-12 sm:-translate-x-20', '-translate-x-4', 'translate-x-12 sm:translate-x-20', 'translate-x-4'];

export function WritingAcademyView() {
  const hydrated = useHydrated();
  const writingPageStars = useGameStore((s) => s.writingPageStars);
  const secretVaultUnlocked = useGameStore((s) => s.secretVaultUnlocked);
  const safeStars = hydrated ? writingPageStars ?? {} : {};
  const safeSecretUnlocked = hydrated ? Boolean(secretVaultUnlocked) : false;
  const [tab, setTab] = useState<'typing' | 'code'>('typing');
  const { t } = useLabels();
  const [selectedPartNum, setSelectedPartNum] = useState(1);
  const [viewMode, setViewMode] = useState<'path' | 'grid'>('path');
  const [showSecretClue, setShowSecretClue] = useState(false);

  const activePart =
    WRITING_PARTS.find((p) => p.partNumber === selectedPartNum) ?? WRITING_PARTS[0];

  const countPartPagesDone = (partNum: number) => {
    const part = WRITING_PARTS.find((p) => p.partNumber === partNum);
    if (!part) return 0;
    let done = 0;
    for (const ch of part.chapters) {
      for (let p = 1; p <= 10; p++) {
        if ((safeStars[`${ch.id}:p${p}`] ?? 0) > 0) done++;
      }
    }
    return done;
  };

  const getChapterStats = (chapterId: string) => {
    let pagesDone = 0;
    let totalStars = 0;
    for (let p = 1; p <= 10; p++) {
      const s = safeStars[`${chapterId}:p${p}`] ?? 0;
      if (s > 0) {
        pagesDone++;
        totalStars += s;
      }
    }
    return { pagesDone, totalStars };
  };

  const firstIncompleteCh =
    activePart.chapters.find((c) => getChapterStats(c.id).pagesDone < 10) ??
    activePart.chapters[0];

  const tabs = (
    <SegmentedTabs
      kind="filter"
      size="lg"
      label={t('Typing courses')}
      items={[
        { id: 'typing', label: t('Touch typing'), icon: <Keyboard aria-hidden="true" /> },
        { id: 'code', label: t('Developer Code Flow'), icon: <Code2 aria-hidden="true" /> },
      ]}
      value={tab}
      onChange={setTab}
    />
  );

  if (tab === 'code') {
    return (
      <div className="space-y-5 pb-12">
        {tabs}
        <div>
          <h2 className="ui-title-lg">{t('Developer Code Flow')}</h2>
          <p className="ui-body mt-1 max-w-[70ch]">{t('Type real programs, from one line to a whole function. Enter starts a new line and indentation is filled in for you.')}</p>
        </div>
        <ChapterGrid chapters={CODE_FLOW.chapters} stats={getChapterStats} />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {tabs}

      <section aria-label="Parts" className="space-y-3">
        <p className="ui-body">{WRITING_PARTS.filter((p) => !p.isSecret).length} parts, {TOTAL_CHAPTERS} chapters of 10 pages, and boss raids along the way.</p>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,150px),1fr))] gap-2">
          {WRITING_PARTS.map((part) => {
            const locked = Boolean(part.isSecret) && !safeSecretUnlocked;
            const donePages = countPartPagesDone(part.partNumber);
            const totalPages = part.chapters.length * 10;
            return (
              <button
                key={part.partNumber}
                type="button"
                aria-pressed={part.partNumber === selectedPartNum && !locked}
                onClick={(e) => {
                  blurOnClick(e);
                  if (locked) setShowSecretClue(true);
                  else setSelectedPartNum(part.partNumber);
                }}
                className="ui-card flex min-w-0 flex-col gap-2 p-3 text-left"
              >
                <span className="ui-eyebrow flex items-center justify-between gap-2">
                  <span>{part.isSecret ? 'Secret' : `Part ${part.partNumber}`}</span>
                  {locked ? <Lock className="size-3.5" aria-label="Locked" /> : <span className="ui-num font-medium normal-case tracking-normal">{donePages}/{totalPages}</span>}
                </span>
                <span className="flex-1 text-sm font-semibold leading-snug text-ink">
                  {locked ? 'Hidden chapters' : part.title.replace(/^Part \d+:\s*/, '')}
                </span>
                {!locked && <Meter label={`Part ${part.partNumber} pages done`} value={donePages} max={totalPages} />}
              </button>
            );
          })}
        </div>
      </section>

      {showSecretClue && !safeSecretUnlocked && <SecretClue onClose={() => setShowSecretClue(false)} />}

      <section className="ui-card ui-modal flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0 max-w-[62ch]">
          <p className="ui-eyebrow">{activePart.badge}</p>
          <h2 className="ui-title-lg mt-1">{activePart.title}</h2>
          <p className="ui-body mt-1">{activePart.subtitle}</p>
        </div>
        <ButtonLink href={`/writing/${firstIncompleteCh.id}`} size="lg" className="max-sm:w-full">
          Start chapter {firstIncompleteCh.chapterNumber} <ArrowRight aria-hidden="true" />
        </ButtonLink>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="ui-title">Chapters</h2>
        <SegmentedTabs
          kind="filter"
          label="Chapter view"
          items={[
            { id: 'path', label: 'Path', icon: <MapIcon aria-hidden="true" /> },
            { id: 'grid', label: 'Grid', icon: <Grid aria-hidden="true" /> },
          ]}
          value={viewMode}
          onChange={setViewMode}
        />
      </div>

      {viewMode === 'path' ? (
        <ol className="flex flex-col items-center gap-7 overflow-hidden py-2">
          {activePart.chapters.map((ch, idx) => {
            const { pagesDone, totalStars } = getChapterStats(ch.id);
            const done = pagesDone >= 10;
            const next = ch.id === firstIncompleteCh.id;
            const tone = done ? 'border-warn bg-warn-soft text-warn' : ch.isBoss ? 'border-bad bg-bad-soft text-bad' : next ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface-2 text-ink-2';
            return (
              <li key={ch.id} className={PATH_OFFSETS[idx % PATH_OFFSETS.length]}>
                <Link href={`/writing/${ch.id}`} className="group flex w-48 flex-col items-center gap-2 rounded-card p-1 text-center">
                  {ch.isBoss ? <Badge tone="bad" icon={<Swords aria-hidden="true" />}>Boss raid</Badge> : next && <Badge tone="accent">Start here</Badge>}
                  <span className={`grid size-16 place-items-center rounded-full border-2 transition-transform group-hover:scale-105 ${tone}`}>
                    {done ? (ch.isBoss ? <Crown className="size-6" aria-hidden="true" /> : <Check className="size-6" strokeWidth={3} aria-hidden="true" />)
                      : ch.isBoss ? <Skull className="size-6" aria-hidden="true" />
                      : <span className="ui-num text-lg font-bold">{ch.chapterNumber}</span>}
                  </span>
                  <span className="text-sm font-semibold leading-snug text-ink">{ch.title}</span>
                  <span className="ui-micro">{ch.focusKeys} · {pagesDone}/10 pages{totalStars > 0 && ` · ${totalStars} stars`}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      ) : (
        <ChapterGrid chapters={activePart.chapters} stats={getChapterStats} />
      )}
    </div>
  );
}

type Stats = (chapterId: string) => { pagesDone: number; totalStars: number };

function ChapterGrid({ chapters, stats }: { chapters: WritingChapterMeta[]; stats: Stats }) {
  const { t } = useLabels();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {chapters.map((ch) => {
        const { pagesDone, totalStars } = stats(ch.id);
        return (
          <Link key={ch.id} href={`/writing/${ch.id}`} className="ui-card flex flex-col gap-3 p-4">
            <span className="flex items-center justify-between gap-2">
              <span className="ui-eyebrow">Chapter {ch.chapterNumber}</span>
              {ch.isBoss && <Badge tone="bad" icon={<Swords aria-hidden="true" />}>Boss raid</Badge>}
            </span>
            <span className="flex-1">
              <span className="block text-base font-semibold leading-snug text-ink">{ch.title}</span>
              <span className="ui-micro mt-1 block">{ch.focusKeys} · {ch.targetWpm} WPM</span>
            </span>
            <span className="flex justify-between text-[13px] tabular-nums text-ink-2">
              <span>{pagesDone}/{ch.pageCount} {t('pages')}</span>
              <span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-warn text-warn" role="img" aria-label="Stars" /> {totalStars}/{ch.pageCount * 3}</span>
            </span>
            <Meter label={`${ch.title}: pages done`} value={pagesDone} max={ch.pageCount} />
          </Link>
        );
      })}
    </div>
  );
}

function SecretClue({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="secret-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="ui-floating ui-modal m-auto w-[calc(100vw-32px)] max-w-md p-0 text-ink backdrop:bg-black/60"
    >
      <div className="space-y-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="ui-eyebrow">Secret vault</p>
            <h2 id="secret-title" className="ui-title-lg mt-1">10 hidden chapters</h2>
          </div>
          <IconButton label="Close" side="end" onClick={onClose}><X aria-hidden="true" /></IconButton>
        </div>
        <p className="ui-body">Part 9 holds 10 shadow boss chapters with 100 pages. Any one of these opens it:</p>
        <ol className="ui-body divide-y divide-line-subtle">
          <li className="py-3"><strong className="text-ink">Tap the mascot 5 times.</strong> It is the icon at the top left of the sidebar.</li>
          <li className="py-3"><strong className="text-ink">Type a secret code.</strong> On the dashboard, type <kbd className="ui-kbd">secret</kbd> or press <kbd className="ui-kbd">↑ ↑ ↓ ↓ ← → ← →</kbd>.</li>
          <li className="flex items-center justify-between gap-3 py-3">
            <span><strong className="text-ink">Buy the skeleton key.</strong> It costs 100 gems in the shop.</span>
            <ButtonLink href="/shop" size="sm" icon={<KeyRound aria-hidden="true" />}>Shop</ButtonLink>
          </li>
        </ol>
      </div>
    </dialog>
  );
}
