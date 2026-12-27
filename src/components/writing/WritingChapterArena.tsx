'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ALargeSmall, ArrowLeft, EyeOff, Flag, HeartCrack, Infinity as InfinityIcon, Pause, Play, RotateCcw, Shield, Skull, Speech, Volume2, VolumeX,
} from 'lucide-react';
import { COURSE_COLORS } from '@/components/icons/CourseIcon';
import Sprout from '@/components/icons/Sprout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { IconButton } from '@/components/ui/IconButton';
import { Meter } from '@/components/ui/Progress';
import { EmptyState, StatusCard } from '@/components/ui/Status';
import { getFingerForChar, getWritingChapter } from '@/data/writingCurriculum';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { playError, playKeyClick, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { useLabels } from '@/lib/i18n';
import { isTextKey, pressesChar } from '@/lib/keyboardLayouts';
import { buildDrill, eraseChar, paceSamples, typeChar, type KeyCounts, type PaceTotals } from '@/lib/typing';
import { LayoutSelect } from '@/components/keyboard/LayoutSelect';
import { FingerCoach, type FingerCheck } from './FingerCoach';
import { FingerHandsGuide } from './FingerHandsGuide';
import { FinishBar, type PageResult } from './FinishBar';
import { PageStepper } from './PageStepper';
import { PaceRace } from './PaceRace';
import { TypingReport } from './TypingReport';
import { TypingSheet } from './TypingSheet';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { OutOfHeartsModal } from '@/components/hearts/OutOfHeartsModal';

const DRILL_XP = 12;
const DRILL_GEMS = 2;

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
  const osMode = useGameStore((s) => s.osMode);
  const savedLayout = useGameStore((s) => s.keyboardLayout);
  const allHits = useGameStore((s) => s.typingHits);
  const allMisses = useGameStore((s) => s.typingMisses);
  const recordTypingKeys = useGameStore((s) => s.recordTypingKeys);
  const recordPractice = useGameStore((s) => s.recordPractice);
  const { t } = useLabels();

  const safeSound = hydrated ? soundEnabled : true;
  const safeSwitch = hydrated ? switchProfile : 'thock';
  const safeHearts = hydrated ? hearts : 5;
  const safeZen = hydrated ? zenMode : false;
  const safeStars = hydrated ? writingPageStars ?? {} : {};
  const safeBackspace = hydrated ? backspaceAllowed : false;
  const safeStopOnError = hydrated ? stopOnError : false;
  const layout = hydrated ? savedLayout : 'ansi';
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
  const [misses, setMisses] = useState<KeyCounts>({});
  const [hits, setHits] = useState<KeyCounts>({});
  const [pace, setPace] = useState<PaceTotals[]>([]);
  /** Text of a weakest-keys drill. It replaces the page until the learner returns. */
  const [drill, setDrill] = useState<string | null>(null);
  const totals = useRef<PaceTotals>({ correct: 0, errors: 0 });
  const afterDeadKey = useRef(false);
  const [bestRun, setBestRun] = useState(0);
  const [quiet,setQuiet]=useState(false);
  const [race,setRace]=useState(false);
  const [lastWasError, setLastWasError] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [ghostPct, setGhostPct] = useState(0);
  const [running, setRunning] = useState(false);
  const [pageDone, setPageDone] = useState<PageResult | null>(null);
  const [pressedCode, setPressedCode] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const startTimeRef = useRef<number | null>(null);

  const chapterPage = data?.pages[pageIdx];
  const currentPage = useMemo(
    () => (chapterPage && drill !== null ? { ...chapterPage, title: 'Weakest keys', text: drill } : chapterPage),
    [chapterPage, drill]
  );
  const isCode = Boolean(data?.part.isCode) && drill === null;
  const targetText = currentPage?.text ?? '';

  const resetPage = useCallback(() => {
    setPausedAt(null);
    setMisses({});
    setBestRun(0);
    setHits({});
    setPace([]);
    totals.current = { correct: 0, errors: 0 };
    afterDeadKey.current = false;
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

  function showDrill(text: string | null) {
    resetPage();
    setDrill(text);
  }

  useEffect(() => {
    setDrill(null);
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
        const now = { ...totals.current };
        setPace((all) => (all.length < Math.floor(sec) ? [...all, ...Array<PaceTotals>(Math.floor(sec) - all.length).fill(now)] : all));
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
    () => (nextChar ? getFingerForChar(nextChar, layout) : null),
    [nextChar, layout]
  );

  const nextKey=nextChar===' '?t('Space'):nextChar==='\n'?'Enter':nextChar;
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

  useEffect(() => {
    if (isCode && typed) document.querySelector('.typing-current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [isCode, typed]);

  // Physical keystroke handler
  useEffect(() => {
    if (!data || !currentPage) return;

    const finishPage = (finalCorrect: number, finalErrors: number, finalHits: KeyCounts, finalMisses: KeyCounts) => {
      setPace((all) => [...all, { correct: finalCorrect, errors: finalErrors }]);
      recordTypingKeys(finalHits, finalMisses);
      const finalElapsedMin = startTimeRef.current
        ? Math.max(0.02, (Date.now() - startTimeRef.current) / 60000)
        : 0.05;
      const finalWpm = Math.round(finalCorrect / 5 / finalElapsedMin);
      const finalAcc = Math.round((finalCorrect / Math.max(1, finalCorrect + finalErrors)) * 100);
      const stars: 1 | 2 | 3 = finalAcc >= 96 ? 3 : finalAcc >= 88 ? 2 : 1;
      const beatGhost = finalWpm >= currentPage.targetWpm;
      const xp = drill !== null ? DRILL_XP : 15 + stars * 5 + (beatGhost ? 10 : 0);
      if (drill !== null) {
        recordPractice(DRILL_XP, DRILL_GEMS);
        playStepSuccess(safeSound, stars);
        setRunning(false);
        setPageDone({ stars, seconds: finalElapsedMin * 60, wpm: finalWpm, accuracy: finalAcc, xp, beatGhost });
        return;
      }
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
      setPageDone({ stars, seconds: finalElapsedMin * 60, wpm: finalWpm, accuracy: finalAcc, xp, beatGhost });
    };

    const handleKeyDown = (e: KeyboardEvent, delayed=false) => {
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      if (e.isComposing) return;
      const expected = targetText[typed.length];
      // An accent key waits for the next key, so it is judged by its position on the chosen layout.
      const byPosition = (e.key === 'Dead' || afterDeadKey.current) && !!expected && pressesChar(e, expected, layout);
      const char = byPosition ? expected : e.key === 'Enter' && isCode ? '\n' : e.key;
      const isText = isTextKey(e, osMode) || (byPosition && !e.metaKey);
      if (!isText && (e.ctrlKey || e.metaKey || e.altKey)) return;
      if (e.repeat && e.key.length===1) { e.preventDefault(); return; }
      if (target?.closest('button,a') && (e.key==='Enter' || e.key===' ')) return;
      if (pausedAt) return;
      if(!delayed && !pageDone && fingerCheck.current && (e.key.length===1||char==='\n')){
        e.preventDefault();
        setTimeout(()=>{if(fingerCheck.current)delayedPress.current?.(e)},105);
        return;
      }
      if (pageDone && e.key === 'Enter') {
        e.preventDefault();
        if (drill !== null) showDrill(null);
        else if (pageIdx < data.pages.length - 1) setPageIdx((i) => i + 1);
        return;
      }
      if (pageDone) return;
      if (!safeZen && safeHearts === 0 && drill === null) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        if (safeBackspace && typed.length > 0) {
          playKeyClick(safeSound, true, safeSwitch);
          setTyped((prev) => eraseChar(targetText, prev));
        }
        return;
      }

      if (char.length !== 1) return;
      e.preventDefault();
      afterDeadKey.current = e.key === 'Dead';

      setPressedCode(e.code);
      setTimeout(() => setPressedCode(null), 130);

      if (!startTimeRef.current) {
        startTimeRef.current = Date.now();
        setRunning(true);
      }

      const verdict=fingerCheck.current?.(char,e.code,expected,drill!==null);
      if(verdict==='retry')return;
      const wrongFinger=verdict==='penalty'||verdict==='wrong';
      if (char === expected && !wrongFinger) {
        playKeyClick(safeSound, char === ' ' || char === '\n', safeSwitch);
        const nextTyped = typeChar(targetText, typed, char);
        const nextCorrect = correctHits + 1;
        const nextHits = { ...hits, [char]: (hits[char] ?? 0) + 1 };
        setHits(nextHits);
        totals.current = { correct: nextCorrect, errors: errorHits };
        setTyped(nextTyped);
        setCorrectHits(nextCorrect);
        {
          setBestRun(best=>Math.max(best,keyStreak+1));
          setKeyStreak((s) => s + 1);
        }
        setLastWasError(false);
        if (nextTyped.length >= targetText.length) {
          finishPage(nextCorrect, errorHits, nextHits, misses);
        }
      } else {
        playError(safeSound);
        const nextErrors = errorHits + 1;
        const nextMisses = { ...misses, [expected]: (misses[expected] ?? 0) + 1 };
        setMisses(nextMisses);
        totals.current = { correct: correctHits, errors: nextErrors };
        setErrorHits(nextErrors);
        setKeyStreak(0);
        setLastWasError(true);
        setErrorCode(e.code);
        setTimeout(() => setErrorCode(null), 320);

        if (verdict==='penalty') {
          recordMistake();
          setHeartLostToast(true);
          setTimeout(() => setHeartLostToast(false), 1800);
        } else if (char!==expected && drill === null && !safeZen && safeHearts > 0) {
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
          const nextTyped = typeChar(targetText, typed, char);
          setTyped(nextTyped);
          if (nextTyped.length >= targetText.length) {
            finishPage(correctHits, nextErrors, hits, nextMisses);
          }
        }
      }
    };

    delayedPress.current=e=>handleKeyDown(e,true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {delayedPress.current=null;window.removeEventListener('keydown', handleKeyDown)};
  }, [
    correctHits, pausedAt, misses, hits, keyStreak, drill, isCode, layout, osMode, recordTypingKeys, recordPractice,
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
      <main className="grid min-h-dvh place-items-center">
        <EmptyState title="Writing chapter not found" action={<ButtonLink href="/" variant="primary">Back to curriculum</ButtonLink>} />
      </main>
    );
  }

  const pagesCompletedInChapter = data.pages.filter((p) => (safeStars[`${data.chapter.id}:p${p.pageNumber}`] ?? 0) > 0).length;
  const shieldLimit = data.chapter.isBoss ? 3 : 5;
  const shieldLeft = shieldLimit - shieldErrors;
  const shieldHint = safeZen ? 'Zen mode: no hearts at risk' : `${shieldLeft} ${shieldLeft === 1 ? 'mistake' : 'mistakes'} until a heart is lost`;

  return (
    <div className="flex min-h-dvh flex-col" style={{ '--accent': COURSE_COLORS.writing } as React.CSSProperties} data-quiet={quiet}>
      <header className="ui-workbar sticky top-0 z-40">
        <Link href="/" className="ui-icon-btn" aria-label="Back to typing lessons" data-tip="Back to typing lessons" data-side="right">
          <ArrowLeft aria-hidden="true" />
        </Link>
        <span className="whitespace-nowrap text-sm font-semibold text-ink">
          <span className="max-sm:hidden">{t('Typing')} · </span><span className="tabular-nums">{pageIdx + 1} / {data.pages.length}</span>
        </span>
        <div className="mx-auto min-w-10 max-w-xl flex-1">
          <progress aria-label="Page progress" className="typing-progress" value={typed.length} max={Math.max(1, targetText.length)} />
        </div>
        <Badge title={shieldHint} aria-label={shieldHint} role="img" icon={safeZen ? <InfinityIcon aria-hidden="true" /> : <Shield aria-hidden="true" />}>
          {safeZen ? 'Zen' : `${shieldLeft}/${shieldLimit}`}
        </Badge>
        <HeartsPill compact />
        <IconButton label="Sound effects" side="end" className="border-transparent bg-transparent text-ink-2 hover:text-ink max-sm:hidden" aria-pressed={safeSound} onClick={(e) => { blurOnClick(e); toggleSound(); }}>
          {safeSound ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
        </IconButton>
      </header>

      {data.chapter.isBoss && (
        <div className="border-b border-line-subtle bg-bad-soft py-2">
          <div className="mx-auto flex max-w-5xl px-4 flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[13px] font-semibold text-ink">
            <span className="flex items-center gap-2"><Skull className="size-4 text-bad" aria-hidden="true" /> Boss raid: {data.chapter.bossName ?? 'The Phantom Typist'}</span>
            <span className="flex min-w-48 max-w-sm flex-1 items-center gap-3">
              <Meter label="Boss health" tone="bad" value={data.pages.length - pagesCompletedInChapter} max={data.pages.length} />
              <span className="ui-num whitespace-nowrap">{data.pages.length - pagesCompletedInChapter}/{data.pages.length} HP</span>
            </span>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="ui-eyebrow">{data.part.isCode ? `${data.part.title} · ${data.chapter.title}` : `Part ${data.part.partNumber} · Chapter ${data.chapter.chapterNumber}`}</p>
            <h1 className="ui-display mt-1">{currentPage.title}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 max-sm:-ml-2.5">
            <Tool label={t(pausedAt ? 'Resume' : 'Pause')} icon={pausedAt ? <Play /> : <Pause />} pressed={!!pausedAt} disabled={!running} onClick={togglePause} />
            <Tool label={t('Large text')} icon={<ALargeSmall />} pressed={large} onClick={() => setLarge(!large)} />
            <Tool label={t('Quiet view')} icon={<EyeOff />} pressed={quiet} onClick={() => setQuiet(!quiet)} />
            {!quiet && <Tool label={t('Pace race')} icon={<Flag />} pressed={race} onClick={() => setRace(!race)} />}
            <IconButton label="Read aloud" className="max-sm:size-10" onClick={(e) => { blurOnClick(e); speakTarget(); }}><Speech aria-hidden="true" /></IconButton>
            <IconButton label="Restart this page" side="end" className="max-sm:size-10" onClick={(e) => { blurOnClick(e); resetPage(); }}><RotateCcw aria-hidden="true" /></IconButton>
          </div>
        </div>

        <section className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Sprout size={52} happy={!!pageDone || keyStreak >= 12} mood={pausedAt ? 'sleep' : pageDone ? 'party' : lastWasError ? 'care' : keyStreak >= 12 ? 'party' : 'idle'} />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-ink">{t(pausedAt ? 'Paused · Your time is on hold' : coachTitle)}</h2>
            {pageDone ? <p className="ui-body">{t('Accuracy')} {pageDone.accuracy}% · {pageDone.wpm} {t('words per minute')}</p> :
              <p className="ui-body">{!running ? t('Rest your index fingers on F and J.') + ' ' : ''}{nextMapping && t(nextMapping.label)} <span aria-hidden="true">·</span> <kbd className="ui-kbd text-accent-text">{nextKey}</kbd></p>}
          </div>
          {!quiet && (
            <dl className="practice-stats">
              <div><dt>WPM</dt><dd>{pageDone ? pageDone.wpm : totalHits ? wpm : '–'}</dd></div>
              <div><dt>{t('Accuracy')}</dt><dd>{totalHits ? accuracy + '%' : '–'}</dd></div>
              <div><dt>{t('Streak')}</dt><dd>{keyStreak}</dd></div>
              <div><dt>{t('Time')}</dt><dd>{formatTimer(elapsedSec)}</dd></div>
            </dl>
          )}
        </section>

        {race && !quiet && <PaceRace progress={progressPct} ghost={ghostPct} targetWpm={currentPage.targetWpm} mascot={safeMascot} />}

        <TypingSheet
          text={targetText}
          typed={typed}
          large={large}
          code={isCode}
          paused={!!pausedAt}
          steady={isOnFire}
          backspace={safeBackspace}
          retry={safeStopOnError}
          onBackspace={toggleWritingBackspace}
          onRetry={toggleWritingStopOnError}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          {!quiet && <PageStepper chapterId={data.chapter.id} pages={data.pages} current={pageIdx} stars={safeStars} onPick={setPageIdx} />}
          {!pageDone && <div className="ml-auto"><LayoutSelect size="md" /></div>}
        </div>

        <FingerCoach page={chapterId + '-' + pageIdx} check={fingerCheck} zen={safeZen || drill !== null} layout={layout} />

        {pageDone ? <TypingReport
          samples={paceSamples(pace, pageDone.seconds)}
          targetWpm={currentPage.targetWpm}
          hits={hits}
          misses={misses}
          allHits={allHits}
          allMisses={allMisses}
          layout={layout}
          onDrill={weak=>showDrill(buildDrill(weak))}
        /> : <FingerHandsGuide layout={layout} mapping={nextMapping} pressedCode={pressedCode} errorCode={errorCode} />}
      </main>

      {pageDone && (
        <FinishBar
          title={drill !== null ? 'Drill done' : `Page ${currentPage.pageNumber} done`}
          result={pageDone}
          bestRun={bestRun}
          perfect={errorHits === 0}
          onReplay={resetPage}
        >
          {drill !== null ? (
            <Button variant="primary" size="lg" className="max-sm:flex-1" onClick={(e) => { blurOnClick(e); showDrill(null); }}>
              Back to page {currentPage.pageNumber} <EnterHint />
            </Button>
          ) : pageIdx < data.pages.length - 1 ? (
            <Button variant="primary" size="lg" className="max-sm:flex-1" onClick={(e) => { blurOnClick(e); setPageIdx((i) => i + 1); }}>
              Continue <EnterHint />
            </Button>
          ) : (
            <ButtonLink href="/" variant="primary" size="lg" className="max-sm:flex-1">
              {pagesCompletedInChapter === data.pages.length ? 'Chapter complete · Back to path' : 'Back to your path'}
            </ButtonLink>
          )}
        </FinishBar>
      )}

      {heartLostToast && (
        <StatusCard role="alert" tone="bad" icon={<HeartCrack aria-hidden="true" />} className="fixed left-1/2 top-16 z-50 w-max max-w-[calc(100vw-32px)] -translate-x-1/2 shadow-3">
          One heart used. Slow down and follow the highlighted key.
        </StatusCard>
      )}

      <OutOfHeartsModal
        open={hydrated && !safeZen && safeHearts === 0 && drill === null}
        contextLabel="Writing"
      />
    </div>
  );
}

function Tool({ label, icon, pressed, disabled, onClick }: { label: string; icon: ReactNode; pressed: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      icon={icon}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      className="max-sm:min-h-10 max-sm:min-w-10"
      onClick={(e) => { blurOnClick(e); onClick(); }}
    >
      <span className="max-sm:hidden">{label}</span>
    </Button>
  );
}

function EnterHint() {
  return <kbd className="rounded-md border border-current px-1.5 font-mono text-[11px] font-semibold opacity-75 max-sm:hidden">Enter</kbd>;
}
