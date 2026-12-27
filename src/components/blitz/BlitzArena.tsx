'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Gem, Heart, Play, RotateCcw, Snowflake, Trophy } from 'lucide-react';
import { StudioIcon } from '@/components/icons/StudioIcons';
import { MechanicalKeyboard } from '@/components/keyboard/MechanicalKeyboard';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { StatStrip } from '@/components/practice/StatStrip';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Meter } from '@/components/ui/Progress';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { OutOfHeartsModal } from '@/components/hearts/OutOfHeartsModal';
import type { BlitzPrompt, BlitzTrack } from '@/data/blitzPrompts';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { playError, playLessonComplete, playStepSuccess } from '@/lib/audio';
import { formatShortcutTokens, getHighlightKeyCodes } from '@/lib/keymap';
import { keyForChar } from '@/lib/keyboardLayouts';
import {
  BLITZ_MODES, BLITZ_SECONDS, SURVIVAL_LIVES, blitzMultiplier, ghostScore, isModifierKey, matchesChord, promptKeys, promptPool,
  recordPace, shuffledPrompts, survivalLimitMs, type BlitzMode,
} from '@/lib/blitz';

const TRACK_COLORS: Record<BlitzTrack, string> = { Blender: '#fb923c', 'UE5 Blueprints': '#38bdf8', 'VS Code': '#34d399' };
const FREEZE_COST = 20;
const FREEZE_SECONDS = 15;
const MAX_FREEZES = 2;
const POINTS = 25;

interface Run {
  startedAt: number;
  /** End of the round, or of the current prompt in survival. */
  deadline: number;
  promptAt: number;
  deck: BlitzPrompt[];
  score: number;
  answered: number;
  reactionMs: number;
  pace: number[];
  finished: boolean;
}

interface Result {
  score: number;
  gems: number;
  avgMs: number;
  answered: number;
  best: boolean;
}

export function BlitzArena() {
  const hydrated = useHydrated();
  const s = useGameStore();
  const osMode = hydrated ? s.osMode : 'windows';
  const layout = hydrated ? s.keyboardLayout : 'ansi';
  const zen = hydrated && s.zenMode;
  const gems = hydrated ? s.gems : 150;

  const [mode, setMode] = useState<BlitzMode>('all');
  const [status, setStatus] = useState<'ready' | 'playing' | 'done'>('ready');
  const [prompt, setPrompt] = useState<BlitzPrompt | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [lives, setLives] = useState(SURVIVAL_LIVES);
  const [shield, setShield] = useState(3);
  const [freezes, setFreezes] = useState(0);
  const [clock, setClock] = useState({ leftMs: BLITZ_SECONDS * 1000, elapsedMs: 0, avgMs: 0 });
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; id: number } | null>(null);
  const [wrongKey, setWrongKey] = useState<{ code: string; id: number }>({ code: '', id: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const run = useRef<Run | null>(null);

  const survival = mode === 'survival';
  const record = hydrated ? s.blitzRuns[mode] : undefined;
  const best = record?.score ?? (mode === 'all' && hydrated ? s.blitzHighScore : 0);
  const outOfHearts = hydrated && status === 'playing' && !survival && !zen && s.hearts === 0;

  function start() {
    const now = performance.now();
    const deck = shuffledPrompts(mode, prompt?.id);
    const first = deck.shift()!;
    run.current = {
      startedAt: now, promptAt: now, deadline: now + (survival ? survivalLimitMs(0) : BLITZ_SECONDS * 1000),
      deck, score: 0, answered: 0, reactionMs: 0, pace: [], finished: false,
    };
    setPrompt(first);
    setScore(0);
    setCombo(0);
    setLives(SURVIVAL_LIVES);
    setShield(3);
    setFreezes(0);
    setFeedback(null);
    setResult(null);
    setClock({ leftMs: run.current.deadline - now, elapsedMs: 0, avgMs: 0 });
    setStatus('playing');
  }

  function finish() {
    const r = run.current;
    if (!r || r.finished) return;
    r.finished = true;
    recordPace(r.pace, performance.now() - r.startedAt + 1000, r.score);
    const avgMs = r.answered ? Math.round(r.reactionMs / r.answered) : 0;
    const earned = r.answered ? Math.max(5, Math.round(r.score / 40)) : 0;
    setResult({ score: r.score, gems: earned, avgMs, answered: r.answered, best: r.score > best });
    if (r.answered) s.recordBlitzScore(r.score, earned, mode, { score: r.score, avgMs, pace: r.pace });
    playLessonComplete(s.soundEnabled);
    setStatus('done');
  }

  function nextPrompt(now: number) {
    const r = run.current!;
    if (!r.deck.length) r.deck = shuffledPrompts(mode, prompt?.id);
    setPrompt(r.deck.shift()!);
    r.promptAt = now;
    if (survival) r.deadline = now + survivalLimitMs(r.answered);
  }

  function miss(now: number, code = '') {
    setCombo(0);
    setFeedback((f) => ({ kind: 'err', id: (f?.id ?? 0) + 1 }));
    if (code) setWrongKey((w) => ({ code, id: w.id + 1 }));
    playError(s.soundEnabled);
    if (survival) {
      setLives(lives - 1);
      if (lives <= 1) finish();
      else nextPrompt(now);
    } else if (!zen) {
      setShield(shield > 1 ? shield - 1 : 3);
      if (shield <= 1) s.recordMistake();
    }
  }

  // The listeners below are attached once per round and always call the newest version of these.
  const actions = useRef({ miss, finish, answer });
  actions.current = { miss, finish, answer };

  useEffect(() => {
    if (status !== 'playing') return;
    if (outOfHearts) {
      // The clock waits while the hearts dialog is open.
      const pausedAt = performance.now();
      return () => {
        const r = run.current;
        if (!r) return;
        const waited = performance.now() - pausedAt;
        r.startedAt += waited;
        r.deadline += waited;
        r.promptAt += waited;
      };
    }
    const timer = setInterval(() => {
      const r = run.current;
      if (!r || r.finished) return;
      const now = performance.now();
      const elapsedMs = now - r.startedAt;
      recordPace(r.pace, elapsedMs, r.score);
      setClock({ leftMs: Math.max(0, r.deadline - now), elapsedMs, avgMs: r.answered ? r.reactionMs / r.answered : 0 });
      if (now >= r.deadline) {
        if (survival) actions.current.miss(now);
        else actions.current.finish();
      }
    }, 100);
    const onKeyDown = (e: KeyboardEvent) => actions.current.answer(e);
    // Capture, and no further than this: Ctrl+K is an answer here, not the command palette.
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [status, outOfHearts, survival]);

  function answer(e: KeyboardEvent) {
    const r = run.current;
    if (!r || r.finished || !prompt || e.target instanceof HTMLSelectElement) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      finish();
      return;
    }
    const hit = matchesChord(e, promptKeys(prompt, osMode), osMode);
    // Reload stays available unless it is the answer (Ctrl+R is Loop Cut).
    if (!hit && (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r'))) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat || isModifierKey(e.key)) return;
    const now = performance.now();
    if (!hit) {
      miss(now, e.code);
      return;
    }
    const nextCombo = combo + 1;
    r.score += POINTS * blitzMultiplier(nextCombo);
    r.answered++;
    r.reactionMs += now - r.promptAt;
    setScore(r.score);
    setCombo(nextCombo);
    setFeedback((f) => ({ kind: 'ok', id: (f?.id ?? 0) + 1 }));
    playStepSuccess(s.soundEnabled, nextCombo);
    nextPrompt(now);
  }

  const keys = prompt ? promptKeys(prompt, osMode) : [];
  const highlight = getHighlightKeyCodes(keys, osMode);
  if (keys.at(-1) === '/' && layout !== 'ansi') {
    const slash = keyForChar('/', layout)!;
    highlight.targetCodes = [slash.code];
    if (slash.shift) highlight.modifierCodes.push('ShiftLeft');
  }
  const seconds = Math.ceil(clock.leftMs / 1000);
  const ghost = record && status === 'playing' ? ghostScore(record.pace, clock.elapsedMs) : 0;
  const barMax = Math.max(record?.score ?? 0, score, 1);
  const lead = Math.round(score - ghost);

  return (
    <>
      <StudioPageHeader
        trackBadge="Reflex practice"
        title={survival ? 'Blitz Survival' : 'Blitz 60s'}
        // A round needs the height: the prompt and the keys have to be on screen together.
        subtitle={status === 'playing' ? undefined : 'Press the real shortcut for each prompt, with its Ctrl, Shift and Alt keys. Combos multiply your score.'}
        actions={status !== 'playing' && <Badge tone="warn" className="min-h-8 px-3 text-[13px]" icon={<Trophy aria-hidden="true" />}>Best: {best}</Badge>}
      />
      <main className="ui-page space-y-5">
        {status !== 'playing' && (
          <SegmentedTabs
            kind="filter"
            size="lg"
            label="Prompt set"
            items={BLITZ_MODES.map((m) => ({
              id: m.id,
              label: <>{m.label} <span className="ui-num text-xs text-ink-3">{promptPool(m.id).length}</span></>,
            }))}
            value={mode}
            onChange={(id) => {
              (document.activeElement as HTMLElement | null)?.blur();
              setMode(id);
              setStatus('ready');
            }}
          />
        )}

        <StatStrip stats={[
          {
            label: survival ? 'Answer in' : 'Time',
            value: survival && status === 'playing' ? (clock.leftMs / 1000).toFixed(1) : status === 'playing' || !survival ? seconds : '–',
            unit: 's',
            alert: status === 'playing' && seconds <= (survival ? 2 : 10),
          },
          { label: 'Score', value: score },
          { label: 'Combo', value: combo, unit: `${blitzMultiplier(combo)}x` },
          { label: 'Avg reaction', value: status !== 'ready' && (result?.avgMs || clock.avgMs) ? Math.round(result?.avgMs ?? clock.avgMs) : '–', unit: 'ms' },
        ]} />

        {status !== 'ready' && (
          <section aria-label="Pace against your best run" className={`space-y-2 ${status === 'playing' ? 'max-sm:hidden' : ''}`}>
            <div className="flex flex-wrap justify-between gap-x-3 text-[13px] font-semibold">
              <span className="text-ink-2">Pace against your best run</span>
              <span className={`tabular-nums ${!record || lead >= 0 ? 'text-ok' : 'text-warn'}`}>
                {!record ? 'This run sets your first ghost' : lead >= 0 ? `${lead} ahead` : `${-lead} behind`}
              </span>
            </div>
            <Meter label="This run" value={score} max={barMax} />
            {record && <Meter label="Best run" value={Math.round(status === 'playing' ? ghost : record.score)} max={barMax} tone="warn" />}
          </section>
        )}

        <div
          key={feedback?.id ?? 0}
          className={`ui-card ui-modal flex flex-col items-center justify-center gap-4 p-6 text-center ${status === 'playing' ? 'min-h-60' : 'min-h-72 sm:p-8'} ${status === 'playing' && feedback ? 'blitz-' + feedback.kind : ''}`}
        >
          {status === 'ready' && (
            <>
              <StudioIcon name="bolt" size={48} />
              <div className="space-y-2">
                <h2 className="ui-display">{survival ? 'How long can you last?' : 'Ready for 60 seconds?'}</h2>
                <p className="ui-body mx-auto max-w-md">
                  {survival
                    ? 'You have three lives. Every correct answer leaves less time for the next one.'
                    : 'Press each shortcut as fast as you can. Four in a row starts the multiplier, up to 5x.'}
                </p>
              </div>
              <Button variant="primary" size="lg" className="min-w-36" icon={<Play className="fill-current" aria-hidden="true" />} onClick={(e) => { blurOnClick(e); start(); }}>Start</Button>
            </>
          )}

          {status === 'playing' && prompt && (
            <>
              <Badge style={{ '--accent': TRACK_COLORS[prompt.track] } as React.CSSProperties} tone="accent">{prompt.track}</Badge>
              <div aria-live="polite" className="text-balance text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{prompt.prompt}</div>
              <div className="flex flex-wrap items-center justify-center gap-1.5" data-testid="blitz-keys">
                {formatShortcutTokens(keys, osMode).map((k, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <span className="font-mono text-sm text-ink-3">+</span>}
                    <kbd className="ui-kbd px-3 py-1 text-base">{k}</kbd>
                  </React.Fragment>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
                <Badge className="min-h-[30px] px-3" icon={<Heart className="fill-bad text-bad" aria-hidden="true" />}>
                  {survival ? `Lives ${lives}/${SURVIVAL_LIVES}` : zen ? 'Zen: no hearts at risk' : `${shield} ${shield === 1 ? 'miss' : 'misses'} until a heart`}
                </Badge>
                {!survival && (
                  <Button
                    size="sm"
                    className="max-sm:min-h-10"
                    icon={<Snowflake aria-hidden="true" />}
                    disabled={freezes >= MAX_FREEZES || gems < FREEZE_COST}
                    onClick={(e) => {
                      blurOnClick(e);
                      if (!s.spendGems(FREEZE_COST)) return;
                      setFreezes(freezes + 1);
                      run.current!.deadline += FREEZE_SECONDS * 1000;
                      playStepSuccess(s.soundEnabled, 4);
                    }}
                  >
                    +{FREEZE_SECONDS}s for {FREEZE_COST} <Gem role="img" aria-label="gems" />
                  </Button>
                )}
                <span className="text-xs text-ink-3"><kbd className="ui-kbd">Esc</kbd> ends the round</span>
              </div>
            </>
          )}

          {status === 'done' && result && (
            <>
              <StudioIcon name="trophy" size={48} />
              <div className="space-y-1">
                <h2 className="ui-title-lg">{result.best ? 'New personal best' : survival ? 'Out of lives' : 'Time is up'}</h2>
                <p className="ui-num text-4xl font-bold text-ink">{result.score}<span className="ml-2 text-lg text-ink-2">points</span></p>
                <p className="ui-body tabular-nums">
                  {result.answered} {result.answered === 1 ? 'shortcut' : 'shortcuts'}{result.answered ? `, ${result.avgMs} ms on average` : ''}
                </p>
              </div>
              {result.gems > 0 && <Badge tone="info" icon={<Gem aria-hidden="true" />}>+{result.gems} gems</Badge>}
              <Button variant="primary" size="lg" icon={<RotateCcw aria-hidden="true" />} onClick={(e) => { blurOnClick(e); start(); }}>Play again</Button>
            </>
          )}
          <OutOfHeartsModal open={outOfHearts} contextLabel="60s Blitz" />
        </div>

        {status === 'playing' && (
          <div className="ui-card overflow-hidden">
            <MechanicalKeyboard
              targetCodes={highlight.targetCodes}
              modifierCodes={highlight.modifierCodes}
              wrongKeyCode={wrongKey.code}
              wrongPulseId={wrongKey.id}
            />
          </div>
        )}
      </main>
    </>
  );
}
