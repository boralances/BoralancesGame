'use client';

import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Code2,
  Crown,
  Grid,
  Keyboard,
  KeyRound,
  Layers,
  Lock,
  Map,
  Skull,
  Sparkles,
  Star,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { useLabels } from '@/lib/i18n';
import { CODE_FLOW, WRITING_PARTS } from '@/data/writingCurriculum';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { blurOnClick } from '@/hooks/useShortcutGuard';

const PART_GRADIENTS = [
  'from-[#58CC02] to-[#46A302] border-[#2f6f00]',
  'from-[#1CB0F6] to-[#118fd1] border-[#0a6596]',
  'from-[#CE82FF] to-[#a55eea] border-[#6c34a6]',
  'from-[#FF9600] to-[#e07b00] border-[#a85c00]',
  'from-[#f472b6] to-[#db2777] border-[#9d174d]',
  'from-[#22d3ee] to-[#0284c7] border-[#075985]',
  'from-rose-500 to-purple-700 border-rose-950',
  'from-[#FFC800] to-[#e5a400] border-[#a87500]',
  'from-fuchsia-700 via-purple-800 to-rose-900 border-fuchsia-950',
];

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
  const bannerGrad = PART_GRADIENTS[(activePart.partNumber - 1) % PART_GRADIENTS.length];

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
    <div role="group" aria-label={t('Typing courses')} className="flex flex-wrap gap-2">
      <button type="button" className="studio-tool inline-flex items-center gap-2" aria-pressed={tab === 'typing'} onClick={(e) => { blurOnClick(e); setTab('typing'); }}>
        <Keyboard className="w-4 h-4" /> {t('Touch typing')}
      </button>
      <button type="button" className="studio-tool inline-flex items-center gap-2" aria-pressed={tab === 'code'} onClick={(e) => { blurOnClick(e); setTab('code'); }}>
        <Code2 className="w-4 h-4" /> {t('Developer Code Flow')}
      </button>
    </div>
  );

  if (tab === 'code') {
    return (
      <div className="space-y-5 pb-12">
        {tabs}
        <div>
          <h2 className="text-xl font-bold text-white">{t('Developer Code Flow')}</h2>
          <p className="text-sm text-slate-300 mt-1">{t('Type real programs, from one line to a whole function. Enter starts a new line and indentation is filled in for you.')}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {CODE_FLOW.chapters.map((ch) => {
            const { pagesDone, totalStars } = getChapterStats(ch.id);
            return (
              <Link key={ch.id} href={`/writing/${ch.id}`} className="duo-card p-4 space-y-3 hover:border-teal-300/60 transition">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-bold text-white">{ch.title}</span>
                  <code className="text-xs text-teal-200">{ch.focusKeys}</code>
                </div>
                <div className="flex justify-between text-sm text-slate-300">
                  <span>{pagesDone}/{ch.pageCount} {t('pages')}</span>
                  <span className="inline-flex items-center gap-1"><Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" /> {totalStars}/{ch.pageCount * 3}</span>
                </div>
                <div className="duo-progress-bar h-2"><div className="duo-progress-fill" style={{ width: `${(pagesDone / ch.pageCount) * 100}%` }} /></div>
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12">
      {tabs}
      {/* 8-Part Selector Bar + Winding Path / Grid Switcher */}
      <div className="duo-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase tracking-wider text-pink-300 flex items-center gap-1.5">
            <Layers className="w-4 h-4" />
            8-Part Fast Writing Progression (160 Chapters • 1,600 Pages + Boss Raids)
          </div>

          <div className="inline-flex p-0.5 rounded-xl bg-black/40 border border-white/10 text-[11px] font-extrabold">
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setViewMode('path');
              }}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition ${
                viewMode === 'path'
                  ? 'bg-[#58CC02] text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Map className="w-3 h-3" /> Winding Path
            </button>
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setViewMode('grid');
              }}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition ${
                viewMode === 'grid'
                  ? 'bg-[#1CB0F6] text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Grid className="w-3 h-3" /> Compact Grid
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {WRITING_PARTS.map((part) => {
            const isLockedSecret = Boolean(part.isSecret) && !safeSecretUnlocked;
            const active = part.partNumber === selectedPartNum && !isLockedSecret;
            const donePages = countPartPagesDone(part.partNumber);
            const totalPages = part.chapters.length * 10;
            return (
              <button
                key={part.partNumber}
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  if (isLockedSecret) {
                    setShowSecretClue(true);
                    return;
                  }
                  setSelectedPartNum(part.partNumber);
                }}
                className={`p-2.5 rounded-2xl border-2 border-b-4 text-left transition ${
                  isLockedSecret
                    ? 'bg-fuchsia-950/35 border-fuchsia-500/40 text-fuchsia-200 hover:bg-fuchsia-900/40'
                    : active
                    ? part.isSecret
                      ? 'bg-fuchsia-500/25 border-fuchsia-400 text-white shadow-[0_0_24px_rgba(217,70,239,0.4)]'
                      : 'bg-pink-500/25 border-pink-400 text-white shadow-[0_0_20px_rgba(244,114,182,0.3)]'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono font-extrabold text-pink-200">
                  <span className="flex items-center gap-1">
                    {isLockedSecret && <Lock className="w-3 h-3 text-fuchsia-300" />}
                    {part.isSecret ? (isLockedSecret ? '???' : 'SECRET') : `PART ${part.partNumber}`}
                  </span>
                  <span>
                    {isLockedSecret ? 'LOCKED' : `${donePages}/${totalPages}p`}
                  </span>
                </div>
                <div className="text-xs font-extrabold mt-0.5 line-clamp-1">
                  {isLockedSecret
                    ? '??? Secret Chapter ???'
                    : part.title.replace(/^Part \d+:\s*/, '')}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Secret Vault Clue Modal */}
      {showSecretClue && !safeSecretUnlocked && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="duo-card max-w-md w-full p-6 border-fuchsia-500/50 bg-[#120822]/95 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-fuchsia-300 font-extrabold text-sm">
                <Sparkles className="w-5 h-5" />
                SECRET SHADOW VAULT (100 HIDDEN PAGES)
              </div>
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setShowSecretClue(false);
                }}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Part 9 holds <strong>10 forbidden Shadow Boss Chapters</strong> (100 secret pages). Unlock it using any of these 3 secret methods:
            </p>
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <strong className="text-emerald-300">1. Tap the Mascot 5×</strong> — Click the Mascot icon in the top-left sidebar 5 times!
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <strong className="text-sky-300">2. Secret Cheat Code</strong> — Type <code className="px-1.5 py-0.5 rounded bg-black/50 text-fuchsia-300">secret</code> or press <code className="px-1.5 py-0.5 rounded bg-black/50 text-fuchsia-300">↑ ↑ ↓ ↓ ← → ← →</code> on Home!
              </div>
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                <div>
                  <strong className="text-amber-300">3. Skeleton Key</strong> — Buy it in the Gem Shop (100 <StudioIcon name="💎"/>).
                </div>
                <Link
                  href="/shop"
                  className="shrink-0 px-3 py-1.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-extrabold text-[11px] flex items-center gap-1"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Shop
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Chunky Duolingo Part Banner */}
      <div
        className={`rounded-3xl px-5 py-4 bg-gradient-to-r ${bannerGrad} border-b-[5px] shadow-xl flex flex-wrap items-center justify-between gap-3`}
      >
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-white/85 font-bold">
            {activePart.badge} • 20 Chapters × 10 Interactive Pages
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-white mt-0.5 drop-shadow-sm">
            {activePart.title}
          </h2>
          <p className="text-xs text-white/90 mt-0.5">{activePart.subtitle}</p>
        </div>

        <Link
          href={`/writing/${firstIncompleteCh.id}`}
          className="px-4 py-2.5 rounded-2xl bg-black/25 hover:bg-black/35 border-2 border-white/30 text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5 transition"
        >
          Start Ch {firstIncompleteCh.chapterNumber} <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* VIEW 1: ICONIC DUOLINGO WINDING PATH */}
      {viewMode === 'path' ? (
        <div className="relative py-4 space-y-6">
          {/* Floating Duo Mascot Cheer Buddy */}
          <div className="hidden md:flex items-center gap-3 sticky top-20 float-right mr-2 z-10 duo-card px-4 py-3 max-w-[210px] border-emerald-400/40">
            <span className="text-3xl animate-float-bounce"><StudioIcon name="🦉"/></span>
            <div className="text-[11px] font-bold text-slate-200 leading-snug">
              Anchor <span className="text-cyan-300 font-mono">F &amp; J</span> — earn 3 Gold Stars
              on every page!
            </div>
          </div>

          <div className="flex flex-col items-center space-y-7">
            {activePart.chapters.map((ch, idx) => {
              const { pagesDone, totalStars } = getChapterStats(ch.id);
              const isCompleted = pagesDone >= 10;
              const isRecommended = ch.id === firstIncompleteCh.id;
              const waveOffsets = [
                '-translate-x-12 sm:-translate-x-16',
                '-translate-x-4',
                'translate-x-12 sm:translate-x-16',
                'translate-x-4',
              ];
              const offsetClass = waveOffsets[idx % waveOffsets.length];

              return (
                <motion.div
                  key={ch.id}
                  whileHover={{ scale: 1.07 }}
                  whileTap={{ scale: 0.94 }}
                  className={`relative flex flex-col items-center ${offsetClass}`}
                >
                  {ch.isBoss ? (
                    <div className="mb-2 px-3 py-1 rounded-2xl bg-gradient-to-r from-rose-500 to-fuchsia-600 text-white text-[11px] font-extrabold uppercase tracking-wider shadow-[0_0_20px_rgba(244,63,94,0.6)] animate-float-bounce border-b-2 border-rose-900 flex items-center gap-1">
                      <Swords className="w-3.5 h-3.5" />
                      BOSS RAID
                    </div>
                  ) : (
                    isRecommended && (
                      <div className="mb-2 px-3.5 py-1.5 rounded-2xl bg-white text-slate-950 text-xs font-extrabold uppercase tracking-wider shadow-xl animate-float-bounce border-b-2 border-slate-300">
                        START
                      </div>
                    )
                  )}

                  <Link
                    href={`/writing/${ch.id}`}
                    className={`relative w-20 h-20 rounded-full bg-gradient-to-b ${
                      ch.isBoss
                        ? isCompleted
                          ? 'from-[#FFC800] to-[#E5A400] border-[#a87500] text-slate-950'
                          : 'from-rose-500 via-fuchsia-600 to-purple-700 border-rose-950 shadow-[0_0_30px_rgba(244,63,94,0.6)] text-white'
                        : isCompleted
                        ? 'from-[#FFC800] to-[#E5A400] border-[#a87500] text-slate-950'
                        : `${bannerGrad} text-white`
                    } border-b-[7px] flex flex-col items-center justify-center shadow-xl transition-transform`}
                  >
                    {(isRecommended || ch.isBoss) && (
                      <span
                        className={`pointer-events-none absolute -inset-2.5 rounded-full border-[3px] ${
                          ch.isBoss ? 'border-rose-400/75' : 'border-white/70'
                        } animate-halo-pulse`}
                      />
                    )}
                    {ch.isBoss ? (
                      <>
                        {isCompleted ? <Crown className="w-7 h-7 fill-current" /> : <Skull className="w-7 h-7" />}
                        <span className="text-[10px] font-mono font-extrabold mt-0.5">
                          CH {ch.chapterNumber}
                        </span>
                      </>
                    ) : isCompleted ? (
                      <Check className="w-8 h-8 stroke-[3.5]" />
                    ) : ch.chapterNumber % 5 === 0 ? (
                      <>
                        <Trophy className="w-6 h-6" />
                        <span className="text-[10px] font-mono font-extrabold mt-0.5">
                          CH {ch.chapterNumber}
                        </span>
                      </>
                    ) : (
                      <>
                        <Star className="w-6 h-6 fill-current" />
                        <span className="text-[10px] font-mono font-extrabold mt-0.5">
                          CH {ch.chapterNumber}
                        </span>
                      </>
                    )}
                  </Link>

                  <div className="mt-2 text-center max-w-[220px]">
                    <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                      {ch.title}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {ch.focusKeys} • {pagesDone}/10p • <StudioIcon name="★"/>{totalStars}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      ) : (
        /* VIEW 2: COMPACT 20-CHAPTER GRID */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {activePart.chapters.map((ch) => {
            const { pagesDone, totalStars } = getChapterStats(ch.id);
            const pct = Math.round((pagesDone / 10) * 100);
            return (
              <Link
                key={ch.id}
                href={`/writing/${ch.id}`}
                className="group duo-card p-4 hover:border-pink-400/55 transition flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-mono font-extrabold ${
                        ch.isBoss ? 'text-rose-300' : 'text-pink-300'
                      }`}
                    >
                      <StudioText text={ch.isBoss ? `⚔️ BOSS CH ${ch.chapterNumber}` : `CH ${ch.chapterNumber}`} />
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/8 border border-white/12 text-[10px] font-mono font-bold text-cyan-200">
                      {ch.focusKeys}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-white group-hover:text-pink-100 leading-snug">
                    {ch.title}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                    <Keyboard className="w-3 h-3 text-pink-400" />
                    10 Pages • {ch.targetWpm} WPM
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-300">{pagesDone}/10 pages</span>
                    <span className="text-amber-300 flex items-center gap-0.5">
                      <Star className="w-3 h-3 fill-amber-300" />
                      {totalStars}/30
                    </span>
                  </div>
                  <div className="duo-progress-bar h-2">
                    <div className="duo-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
