'use client';

import {FingerCoach,type FingerCheck} from './FingerCoach';
import Sprout from '@/components/icons/Sprout';
import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Delete,
  Flame,
  Hand,
  Heart,
  RotateCcw,
  Skull,
  Speech,
  Star,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { getFingerForChar, getWritingChapter } from '@/data/writingCurriculum';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { playError, playKeyClick, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { FingerHandsGuide } from './FingerHandsGuide';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { OutOfHeartsModal } from '@/components/hearts/OutOfHeartsModal';

interface WritingChapterArenaProps {
  chapterId: string;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function WritingChapterArena({ chapterId }: WritingChapterArenaProps) {
  const data = useMemo(() => getWritingChapter(chapterId), [chapterId]);
  const hydrated = useHydrated();

  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const switchProfile = useGameStore((s) => s.switchProfile);
  const hearts = useGameStore((s) => s.hearts);
  const maxHearts = useGameStore((s) => s.maxHearts);
  const writingPageStars = useGameStore((s) => s.writingPageStars);
  const backspaceAllowed = useGameStore((s) => s.writingBackspaceAllowed);
  const stopOnError = useGameStore((s) => s.writingStopOnError);
  const toggleWritingBackspace = useGameStore((s) => s.toggleWritingBackspace);
  const toggleWritingStopOnError = useGameStore((s) => s.toggleWritingStopOnError);
  const recordWritingPageResult = useGameStore((s) => s.recordWritingPageResult);
  const recordBossDefeat = useGameStore((s) => s.recordBossDefeat);
  const recordMistake = useGameStore((s) => s.recordMistake);
  const zenMode = useGameStore((s) => s.zenMode);
  const mascotSkin = useGameStore((s) => s.mascotSkin);

  const safeSound = hydrated ? soundEnabled : true;
  const safeSwitch = hydrated ? switchProfile : 'thock';
  const safeHearts = hydrated ? hearts : 5;
  const safeZen = hydrated ? zenMode : false;
  const safeStars = hydrated ? writingPageStars ?? {} : {};
  const safeBackspace = hydrated ? backspaceAllowed : false;
  const safeStopOnError = hydrated ? stopOnError : false;
  const safeMascot = hydrated ? mascotSkin || '🦉' : '🦉';

  const [pageIdx, setPageIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [correctHits, setCorrectHits] = useState(0);
  const [errorHits, setErrorHits] = useState(0);
  const [shieldErrors, setShieldErrors] = useState(0);
  const [heartLostToast, setHeartLostToast] = useState(false);
  const [keyStreak, setKeyStreak] = useState(0);
  const delayedPress=useRef<((e:KeyboardEvent)=>void)|null>(null);
  const fingerCheck=useRef<FingerCheck|null>(null);
  const [large, setLarge] = useState(false);
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [misses, setMisses] = useState<Record<string, number>>({});
  const [bestRun, setBestRun] = useState(0);
  const [review, setReview] = useState<number | null>(null);
  const [again, setAgain] = useState(false);
  const weakKeys = Object.keys(misses).sort((a,b)=>misses[b]-misses[a]).slice(0,5);
  const drill = [...weakKeys, ...weakKeys.slice().reverse(), ...weakKeys];
  const [quiet,setQuiet]=useState(false);
  const [race,setRace]=useState(false);
  const [lastWasError, setLastWasError] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [ghostPct, setGhostPct] = useState(0);
  const [running, setRunning] = useState(false);
  const [pageDone, setPageDone] = useState<{
    stars: 1 | 2 | 3;
    wpm: number;
    accuracy: number;
    xp: number;
    beatGhost: boolean;
  } | null>(null);
  const [pressedCode, setPressedCode] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const startTimeRef = useRef<number | null>(null);

  const currentPage = data?.pages[pageIdx];
  const targetText = currentPage?.text ?? '';

  const resetPage = useCallback(() => {
    setPausedAt(null);
    setMisses({});
    setBestRun(0);
    setReview(null);
    setAgain(false);
    setTyped('');
    setCorrectHits(0);
    setErrorHits(0);
    setShieldErrors(0);
    setKeyStreak(0);
    setLastWasError(false);
    setElapsedSec(0);
    setGhostPct(0);
    setRunning(false);
    setPageDone(null);
    startTimeRef.current = null;
  }, []);

  useEffect(() => {
    if (!hydrated || !data) return;
    const saved = useGameStore.getState().writingPageStars;
    const firstOpen = data.pages.findIndex(p =>
      !(saved?.[data.chapter.id + ':p' + p.pageNumber] > 0));
    setPageIdx(Math.max(0, firstOpen));
    resetPage();
  }, [data, hydrated, resetPage]);

  useEffect(() => {
    resetPage();
  }, [pageIdx, resetPage]);

  useEffect(() => {
    const autoPause = () => {
      if (document.hidden && running && !pageDone) setPausedAt(t=>t ?? Date.now());
    };
    document.addEventListener('visibilitychange',autoPause);
    return () => document.removeEventListener('visibilitychange',autoPause);
  }, [running,pageDone]);

  function togglePause() {
    if (pausedAt && startTimeRef.current) startTimeRef.current += Date.now()-pausedAt;
    setPausedAt(pausedAt ? null : Date.now());
  }

  // Live timer + Ghost Pace Racer tick
  useEffect(() => {
    if (!running || pausedAt || pageDone || !currentPage) return;
    const targetCharsPerSec = (currentPage.targetWpm * 5) / 60;
    const id = setInterval(() => {
      if (startTimeRef.current) {
        const sec = (Date.now() - startTimeRef.current) / 1000;
        setElapsedSec(Math.floor(sec));
        const pct = Math.min(100, Math.round(((sec * targetCharsPerSec) / Math.max(1, targetText.length)) * 100));
        setGhostPct(pct);
      }
    }, 250);
    return () => clearInterval(id);
  }, [running, pausedAt, pageDone, currentPage, targetText.length]);

  const totalHits = correctHits + errorHits;
  const accuracy = totalHits > 0 ? Math.round((correctHits / totalHits) * 100) : 100;
  const elapsedMin = startTimeRef.current
    ? Math.max(0.02, ((pausedAt ?? Date.now()) - startTimeRef.current) / 60000)
    : 0;
  const wpm = elapsedMin > 0 && correctHits > 0 ? Math.round(correctHits / 5 / elapsedMin) : 0;
  const progressPct = Math.min(100, Math.round((typed.length / Math.max(1, targetText.length)) * 100));
  const isOnFire = keyStreak >= 12;

  const nextChar = typed.length < targetText.length ? targetText[typed.length] : null;
  const nextMapping = useMemo(
    () => (nextChar ? getFingerForChar(nextChar) : null),
    [nextChar]
  );

  const nextKey=nextChar===' '?'Space':nextChar;
  const coachTitle=pageDone? (pageDone.accuracy===100?'Every key was right.':'You finished the page.'):
    lastWasError&&safeStopOnError?'Take a breath and try that key again.':
    !running?'Start when you’re ready.':keyStreak>=12?'That’s a steady rhythm.':lastWasError?'Keep going at your own pace.':'One key at a time.';
  const speakTarget = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !targetText) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(targetText);
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  };

  // Physical keystroke handler
  useEffect(() => {
    if (!data || !currentPage) return;

    const finishPage = (finalCorrect: number, finalErrors: number) => {
      const finalElapsedMin = startTimeRef.current
        ? Math.max(0.02, (Date.now() - startTimeRef.current) / 60000)
        : 0.05;
      const finalWpm = Math.round(finalCorrect / 5 / finalElapsedMin);
      const finalAcc = Math.round((finalCorrect / Math.max(1, finalCorrect + finalErrors)) * 100);
      const stars: 1 | 2 | 3 = finalAcc >= 96 ? 3 : finalAcc >= 88 ? 2 : 1;
      const beatGhost = finalWpm >= currentPage.targetWpm;
      const xp = 15 + stars * 5 + (beatGhost ? 10 : 0);
      const pageKey = `${data.chapter.id}:p${currentPage.pageNumber}`;
      recordWritingPageResult(pageKey, stars, xp);
      if (data.chapter.isBoss && currentPage.pageNumber === 10) {
        recordBossDefeat(data.chapter.id, 100);
      }
      if (currentPage.pageNumber === 10) {
        playLessonComplete(safeSound);
      } else {
        playStepSuccess(safeSound, stars);
      }
      setRunning(false);
      setPageDone({ stars, wpm: finalWpm, accuracy: finalAcc, xp, beatGhost });
    };

    const handleKeyDown = (e: KeyboardEvent, delayed=false) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.isComposing) return;
      if (e.repeat && e.key.length===1) { e.preventDefault(); return; }
      if (target?.closest('button,a') && (e.key==='Enter' || e.key===' ')) return;
      if (pausedAt) return;
      if(!delayed && fingerCheck.current && e.key.length===1){
        e.preventDefault();
        setTimeout(()=>{if(fingerCheck.current)delayedPress.current?.(e)},105);
        return;
      }
      if (pageDone && review !== null && review < drill.length) {
        if (e.key.length !== 1) return;
        e.preventDefault();
        const verdict=fingerCheck.current?.(e.key,e.code,drill[review],true);
        const hit = e.key === drill[review] && (!verdict||verdict==='pass');
        setAgain(!hit);
        if (hit) setReview(review+1);
        return;
      }
      if (pageDone && e.key === 'Enter') {
        e.preventDefault();
        if (pageIdx < data.pages.length - 1) setPageIdx((i) => i + 1);
        return;
      }
      if (pageDone) return;
      if (!safeZen && safeHearts === 0) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        if (safeBackspace && typed.length > 0) {
          playKeyClick(safeSound, true, safeSwitch);
          setTyped((prev) => prev.slice(0, -1));
        }
        return;
      }

      if (e.key.length !== 1) return;
      e.preventDefault();

      setPressedCode(e.code);
      setTimeout(() => setPressedCode(null), 130);

      if (!startTimeRef.current) {
        startTimeRef.current = Date.now();
        setRunning(true);
      }

      const verdict=fingerCheck.current?.(e.key,e.code,targetText[typed.length]);
      if(verdict==='retry')return;
      const wrongFinger=verdict==='penalty'||verdict==='wrong';
      const expected = targetText[typed.length];
      if (e.key === expected && !wrongFinger) {
        playKeyClick(safeSound, e.key === ' ', safeSwitch);
        const nextTyped = typed + e.key;
        const nextCorrect = correctHits + 1;
        setTyped(nextTyped);
        setCorrectHits(nextCorrect);
        {
          setBestRun(best=>Math.max(best,keyStreak+1));
          setKeyStreak((s) => s + 1);
        }
        setLastWasError(false);
        if (nextTyped.length >= targetText.length) {
          finishPage(nextCorrect, errorHits);
        }
      } else {
        playError(safeSound);
        const nextErrors = errorHits + 1;
        setMisses(prev=>({...prev,[expected]:(prev[expected]??0)+1}));
        setErrorHits(nextErrors);
        setKeyStreak(0);
        setLastWasError(true);
        setErrorCode(e.code);
        setTimeout(() => setErrorCode(null), 320);

        if (verdict==='penalty') {
          recordMistake();
          setHeartLostToast(true);
          setTimeout(() => setHeartLostToast(false), 1800);
        } else if (e.key!==expected && !safeZen && safeHearts > 0) {
          const shieldLimit = data.chapter.isBoss ? 3 : 5;
          const nextShield = shieldErrors + 1;
          if (nextShield >= shieldLimit) {
            setShieldErrors(0);
            recordMistake();
            setHeartLostToast(true);
            setTimeout(() => setHeartLostToast(false), 1800);
          } else {
            setShieldErrors(nextShield);
          }
        }

        if (!wrongFinger && !safeStopOnError) {
          const nextTyped = typed + e.key;
          setTyped(nextTyped);
          if (nextTyped.length >= targetText.length) {
            finishPage(correctHits, nextErrors);
          }
        }
      }
    };

    delayedPress.current=e=>handleKeyDown(e,true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {delayedPress.current=null;window.removeEventListener('keydown', handleKeyDown)};
  }, [
    correctHits, pausedAt, review, misses, keyStreak,
    currentPage,
    data,
    errorHits,
    pageDone,
    pageIdx,
    recordBossDefeat,
    recordMistake,
    recordWritingPageResult,
    safeBackspace,
    safeHearts,
    safeSound,
    safeStopOnError,
    safeSwitch,
    safeZen,
    shieldErrors,
    targetText,
    typed,
  ]);

  if (!data || !currentPage) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#070a14] text-white">
        <p className="text-lg font-bold">Writing chapter not found</p>
        <Link href="/" className="duo-btn duo-btn-green px-4 py-2 text-sm">
          Back to Curriculum
        </Link>
      </div>
    );
  }

  let pagesCompletedInChapter = 0;
  for (let p = 1; p <= 10; p++) {
    if ((safeStars[`${data.chapter.id}:p${p}`] ?? 0) > 0) pagesCompletedInChapter++;
  }

  return (
    <div className="typing-room min-h-screen flex flex-col text-slate-100" data-quiet={quiet}>
      {/* Iconic Duolingo Top Lesson Header */}
      <header className="shrink-0 px-4 py-3 border-b border-white/10 bg-[#080c18]/90 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <Link
            href="/"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
            aria-label="Back to typing lessons" title="Back to typing lessons"
          >
            <X className="w-5 h-5" />
          </Link>

          <span className="typing-location">Typing · {pageIdx+1} of {data.pages.length}</span>
          <div className="flex-1 max-w-xl duo-progress-bar" role="progressbar" aria-label="Page progress" aria-valuenow={progressPct}>
            <div className="duo-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>

          <div className="flex items-center gap-2.5">
            {!quiet && keyStreak >= 3 && (
              <span className="px-2.5 py-1 rounded-xl bg-orange-500/25 border border-orange-400/50 text-orange-200 text-xs font-extrabold flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />
                {keyStreak}x
              </span>
            )}

            <span className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] font-mono font-bold text-slate-300">
              <StudioText text={String(safeZen
                ? '♾️ Zen'
                : `🛡️ ${(data.chapter.isBoss ? 3 : 5) - shieldErrors}/${data.chapter.isBoss ? 3 : 5}`)}/>
            </span>

            <HeartsPill compact />

            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                speakTarget();
              }}
              className="p-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-cyan-300 transition"
              title="Read Aloud"
            >
              <Speech className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                toggleSound();
              }}
              className="p-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white transition"
            >
              {!safeSound ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
            </button>
          </div>
        </div>
      </header>

      {/* Boss Raid HP Bar */}
      {data.chapter.isBoss && (
        <div className="shrink-0 px-4 py-2 bg-gradient-to-r from-rose-950/90 via-purple-950/90 to-rose-950/90 border-b border-rose-400/40">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-200">
              <Skull className="w-4 h-4 text-rose-400" />
              BOSS RAID: {data.chapter.bossName ?? 'The Phantom Typist'}
            </div>
            <div className="flex-1 max-w-sm flex items-center gap-2">
              <div className="flex-1 h-2.5 rounded-full bg-black/60 border border-rose-400/40 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-orange-400 transition-all"
                  style={{ width: `${Math.max(0, (10 - pagesCompletedInChapter) * 10)}%` }}
                />
              </div>
              <span className="text-[11px] font-mono font-bold text-rose-200">
                {Math.max(0, 10 - pagesCompletedInChapter)}/10 HP
              </span>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-4 space-y-3.5">
        <div className="practice-heading">
          <div><small>Part {data.part.partNumber} · Chapter {data.chapter.chapterNumber}</small><h1>{currentPage.title}</h1></div>
          <div className="practice-modes">
            <button aria-pressed={large} onClick={e=>{blurOnClick(e);setLarge(!large)}}>Large text</button>
            {running && <button aria-pressed={!!pausedAt} onClick={e=>{blurOnClick(e);togglePause()}}>{pausedAt?'Resume':'Pause'}</button>}
            <button aria-pressed={quiet} onClick={e=>{blurOnClick(e);setQuiet(v=>!v)}}>Quiet view</button>
            {!quiet&&<button aria-pressed={race} onClick={e=>{blurOnClick(e);setRace(v=>!v)}}>Pace race</button>}
            <button aria-label="Restart this page" title="Restart this page" onClick={e=>{blurOnClick(e);resetPage()}}><RotateCcw size={16}/></button>
          </div>
        </div>
        <FingerCoach page={chapterId+"-"+pageIdx} check={fingerCheck} zen={safeZen}/>
        <section className="practice-coach">
          <Sprout happy={!!pageDone||keyStreak>=12} mood={pausedAt?"sleep":pageDone?"party":lastWasError?"care":keyStreak>=12?"party":"idle"}/>
          <div className="coach-words">
            <h2>{pausedAt ? "Paused · Your time is on hold" : coachTitle}</h2>
            {pageDone?<p>{pageDone.accuracy}% accuracy · {pageDone.wpm} words per minute</p>:
              <p>{!running?'Rest your index fingers on F and J. ':''}{nextMapping?.label} <span aria-hidden="true">·</span> <kbd>{nextKey}</kbd></p>}
          </div>
          {!quiet&&<dl className="practice-stats">
            <div><dt>WPM</dt><dd>{totalHits?wpm:'–'}</dd></div>
            <div><dt>Accuracy</dt><dd>{totalHits?accuracy+'%':'–'}</dd></div>
            <div><dt>Streak</dt><dd>{keyStreak}</dd></div>
            <div><dt>Time</dt><dd>{formatTimer(elapsedSec)}</dd></div>
          </dl>}
        </section>
        {race&&!quiet&&<>
        <div className="duo-card px-4 py-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="font-bold text-slate-300">
              <StudioIcon name="⚡"/> Your target · {currentPage.targetWpm} WPM
            </span>
            <span className="text-emerald-300 font-bold">
              <StudioText text={String(progressPct >= ghostPct ? 'On pace' : 'A little behind pace')}/>
            </span>
          </div>
          <div className="relative h-4 rounded-full bg-slate-900/90 border border-white/10 overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#58CC02]/40 to-[#89e219]/60 transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
            <span
              className="absolute top-1/2 -translate-y-1/2 text-xs transition-all duration-200"
              style={{ left: `calc(${Math.min(95, ghostPct)}% - 6px)` }}
              title="Target WPM Ghost"
            >
              <StudioIcon name="👻"/>
            </span>
            <span
              className="absolute top-1/2 -translate-y-1/2 text-xs transition-all duration-150"
              style={{ left: `calc(${Math.min(95, progressPct)}% - 6px)` }}
              title="You"
            >
              <StudioText text={String(safeMascot)}/>
            </span>
          </div>
        </div>

        </>}
        {/* Character-Tape Typing Card (ON FIRE Aura at 12+ Combo!) */}
        <div
          className={`duo-card typing-sheet p-5 min-h-[128px] flex flex-col justify-center gap-3 transition-shadow ${
            isOnFire
              ? 'border-amber-400/80 shadow-[0_0_36px_rgba(251,191,36,0.35)]'
              : 'border-cyan-400/30'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-mono font-bold text-slate-400">
              {typed.length} of {targetText.length} characters
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  toggleWritingBackspace();
                }}
                className={`px-2.5 py-0.5 rounded-lg font-bold border flex items-center gap-1 transition ${
                  safeBackspace
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100'
                    : 'bg-white/5 border-white/10 text-slate-400'
                }`}
              >
                <Delete className="w-3 h-3" /> Backspace · {safeBackspace ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  toggleWritingStopOnError();
                }}
                className={`px-2.5 py-0.5 rounded-lg font-bold border flex items-center gap-1 transition ${
                  safeStopOnError
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-100'
                    : 'bg-white/5 border-white/10 text-slate-400'
                }`}
              >
                <Hand className="w-3 h-3" /> Retry mistakes · {safeStopOnError ? 'On' : 'Off'}
              </button>
            </div>
          </div>

          <progress aria-label="Page progress" className="w-full h-1.5 accent-teal-300" value={typed.length} max={Math.max(1,targetText.length)} />
          <div className="typing-tape font-mono select-none" data-large={large} data-paused={!!pausedAt}>
            {targetText.split('').map((ch, idx) => {
              let cls = 'waiting';
              if (idx < typed.length) {
                cls =
                  typed[idx] === ch
                    ? 'typed-ok'
                    : 'typed-miss';
              } else if (idx === typed.length) {
                cls =
                  'typing-current';
              }
              return (
                <span key={idx} className={cls}>
                  {ch === ' ' && idx === typed.length ? '␣' : ch}
                </span>
              );
            })}
          </div>
        </div>

        {/* 10-Page Selector Strip with Stars */}
        <div className="typing-pages flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous page" disabled={pageIdx === 0}
            onClick={(e) => {
              blurOnClick(e);
              setPageIdx((i) => Math.max(0, i - 1));
            }}
            className="p-2 rounded-xl bg-white/6 hover:bg-white/12 disabled:opacity-30 border border-white/10 text-slate-200"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          {data.pages.map((p, idx) => {
            const stars = safeStars[`${data.chapter.id}:p${p.pageNumber}`] ?? 0;
            const active = idx === pageIdx;
            return (
              <button
                key={p.pageNumber} aria-current={active?"step":undefined} aria-label={"Page "+p.pageNumber+", "+stars+" stars"}
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setPageIdx(idx);
                }}
                className={`min-w-[42px] px-2 py-1.5 rounded-xl border-2 border-b-4 text-center transition ${
                  active
                    ? 'bg-[#1CB0F6] border-[#0e6b99] text-slate-950 font-extrabold'
                    : stars > 0
                    ? 'bg-[#58CC02]/20 border-[#58CC02]/60 text-emerald-100 font-bold'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:text-white font-semibold'
                }`}
              >
                <div className="text-xs font-mono leading-none">{p.pageNumber}</div>
                <div className="text-[9px] leading-none mt-1 text-[#FFC800]">
                  {stars > 0 ? '★'.repeat(stars) : <Star className="w-2.5 h-2.5 mx-auto opacity-25" />}
                </div>
              </button>
            );
          })}
          <button
            type="button"
            aria-label="Next page" disabled={pageIdx >= data.pages.length - 1}
            onClick={(e) => {
              blurOnClick(e);
              setPageIdx((i) => Math.min(data.pages.length - 1, i + 1));
            }}
            className="p-2 rounded-xl bg-white/6 hover:bg-white/12 disabled:opacity-30 border border-white/10 text-slate-200"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Left & Right SVG Hands + Visual QWERTY Keyboard */}
        <FingerHandsGuide
          nextChar={nextChar}
          mapping={nextMapping}
          pressedCode={pressedCode}
          errorCode={errorCode}
        />
      </main>

      {/* Duolingo Celebratory Bottom Banner on Page Complete */}
      {pageDone && (
        <div className="sticky bottom-0 z-30 border-t-2 border-[#58CC02]/60 bg-[#0b2410]/95 backdrop-blur-xl px-4 py-3.5">
          <div className="typing-review max-w-5xl mx-auto">
            <strong>Best streak · {bestRun}</strong>
            {weakKeys.length>0 ? <>
              {review===null ? <>
                <span>Missed keys {weakKeys.map(k=><kbd key={k}>{k===' '?'Space':k} ×{misses[k]}</kbd>)}</span>
                <button onClick={e=>{blurOnClick(e);setReview(0)}}>Practice missed keys</button>
              </> : review===drill.length ? <span role="status">✓ All {drill.length} practice keys complete</span> :
                <><span role="status">{again?'Try again':'Type'} <kbd>{drill[review]===' '?'Space':drill[review]}</kbd> · {review}/{drill.length} · No hearts at risk</span>
                  <button onClick={e=>{blurOnClick(e);setReview(null);setAgain(false)}}>End practice</button></>}
            </> : <span>★ Perfect page</span>}
            <button onClick={e=>{blurOnClick(e);resetPage()}}>Replay page</button>
          </div>
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-9 h-9 text-[#58CC02]" />
              <div>
                <div className="text-base font-extrabold text-white flex items-center gap-2">
                  Page {currentPage.pageNumber} done
                  <span className="text-[#FFC800] tracking-widest">
                    <StudioText text={String('★'.repeat(pageDone.stars))}/>
                  </span>
                  {pageDone.beatGhost && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 text-[10px] font-mono text-amber-300 flex items-center gap-1">
                      <Zap className="w-3 h-3 fill-amber-300" /> Above target
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono text-emerald-200">
                  {pageDone.wpm} WPM • {pageDone.accuracy}% Accuracy • +{pageDone.xp} XP
                </div>
              </div>
            </div>

            {pageIdx < data.pages.length - 1 ? (
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setPageIdx((i) => i + 1);
                }}
                className="duo-btn duo-btn-green px-6 py-3 text-xs uppercase tracking-wider"
              >
                Continue (Enter) <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <Link href="/" className="duo-btn duo-btn-gold px-6 py-3 text-xs uppercase tracking-wider">
                {pagesCompletedInChapter===data.pages.length?'Chapter complete · Back to path':'Back to your path'}
              </Link>
            )}
          </div>
        </div>
      )}
      {heartLostToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-rose-600/95 border border-rose-300/60 text-white text-xs font-extrabold shadow-xl">
          <StudioIcon name="💔"/> One heart used. Slow down and follow the highlighted key.
        </div>
      )}

      <OutOfHeartsModal
        open={hydrated && !safeZen && safeHearts === 0}
        contextLabel="Writing"
      />
    </div>
  );
}
