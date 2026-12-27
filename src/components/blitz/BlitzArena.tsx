'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Flame, Gem, Heart, Play, RotateCcw, Snowflake, Timer, Trophy, Zap } from 'lucide-react';
import { StudioIcon } from '@/components/icons/StudioIcons';
import { MechanicalKeyboard } from '@/components/keyboard/MechanicalKeyboard';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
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

const TRACK_STYLE: Record<BlitzTrack, string> = {
  Blender: 'bg-orange-500/20 border-orange-400/40 text-orange-200',
  'UE5 Blueprints': 'bg-sky-500/20 border-sky-400/40 text-sky-200',
  'VS Code': 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200',
};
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
        subtitle="Press the real shortcut for each prompt, with its Ctrl, Shift and Alt keys. Combos multiply your score."
        actions={
          <div className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center gap-1.5">
            <Trophy className="w-4 h-4" /> Best: {best}
          </div>
        }
      />
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-5">
        <div role="group" aria-label="Prompt set" className="flex flex-wrap gap-2">
          {BLITZ_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className="studio-tool"
              aria-pressed={mode === m.id}
              disabled={status === 'playing'}
              onClick={(e) => {
                blurOnClick(e);
                setMode(m.id);
                setStatus('ready');
              }}
            >
              {m.label} <span className="text-slate-400">{promptPool(m.id).length}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label={survival ? 'Answer in' : 'Time'} icon={<Timer className="w-3.5 h-3.5 text-sky-400" />} alert={status === 'playing' && seconds <= (survival ? 2 : 10)}>
            {survival && status === 'playing' ? (clock.leftMs / 1000).toFixed(1) : status === 'playing' || !survival ? seconds : '–'}s
          </Stat>
          <Stat label="Score" icon={<Zap className="w-3.5 h-3.5 text-emerald-400" />}>{score}</Stat>
          <Stat label="Combo" icon={<Flame className="w-3.5 h-3.5 text-amber-400" />}>
            {combo} <span className="text-sm text-amber-300">{blitzMultiplier(combo)}x</span>
          </Stat>
          <Stat label="Avg reaction" icon={<Zap className="w-3.5 h-3.5 text-cyan-300" />}>
            {status !== 'ready' && (result?.avgMs || clock.avgMs) ? Math.round(result?.avgMs ?? clock.avgMs) : '–'} <span className="text-sm text-slate-300">ms</span>
          </Stat>
        </div>

        {status !== 'ready' && (
          <div className="duo-card px-4 py-3 space-y-2" aria-label="Pace against your best run">
            <div className="flex justify-between gap-3 text-xs font-bold">
              <span className="text-slate-200">Pace against your best run</span>
              <span className={!record || lead >= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                {!record ? 'This run sets your first ghost' : lead >= 0 ? `${lead} ahead` : `${-lead} behind`}
              </span>
            </div>
            <PaceBar value={score / barMax} className="bg-gradient-to-r from-[#58CC02] to-[#89e219]" />
            <PaceBar value={(status === 'playing' ? ghost : record?.score ?? 0) / barMax} className="bg-slate-400" />
          </div>
        )}

        <div
          key={feedback?.id ?? 0}
          className={`duo-card blitz-card p-6 sm:p-8 text-center ${status === 'playing' && feedback ? 'blitz-' + feedback.kind : ''}`}
        >
          {status === 'ready' && (
            <div className="space-y-4 py-4">
              <div className="text-5xl"><StudioIcon name="bolt" /></div>
              <h2 className="text-xl font-extrabold text-white">{survival ? 'How long can you last?' : 'Ready for 60 seconds?'}</h2>
              <p className="text-sm text-slate-300 max-w-md mx-auto">
                {survival
                  ? 'You have three lives. Every correct answer leaves less time for the next one.'
                  : 'Press each shortcut as fast as you can. Four in a row starts the multiplier, up to 5x.'}
              </p>
              <button type="button" onClick={(e) => { blurOnClick(e); start(); }} className="duo-btn-green px-8 py-3 text-sm inline-flex items-center gap-2">
                <Play className="w-4 h-4 fill-current" /> Start
              </button>
            </div>
          )}

          {status === 'playing' && prompt && (
            <div className="space-y-4">
              <div className={`inline-block px-3 py-1 rounded-full border text-xs font-extrabold ${TRACK_STYLE[prompt.track]}`}>{prompt.track}</div>
              <div aria-live="polite" className="text-2xl sm:text-3xl font-extrabold text-white text-balance">{prompt.prompt}</div>
              <div className="flex items-center justify-center gap-1.5 font-mono text-sm" data-testid="blitz-keys">
                {formatShortcutTokens(keys, osMode).map((k, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <span className="text-slate-400">+</span>}
                    <kbd className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 border-b-[3px] text-amber-200 font-bold">{k}</kbd>
                  </React.Fragment>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
                  {survival ? `Lives ${lives}/${SURVIVAL_LIVES}` : zen ? 'Zen: no hearts at risk' : `${shield} ${shield === 1 ? 'miss' : 'misses'} until a heart`}
                </span>
                {!survival && (
                  <button
                    type="button"
                    disabled={freezes >= MAX_FREEZES || gems < FREEZE_COST}
                    onClick={(e) => {
                      blurOnClick(e);
                      if (!s.spendGems(FREEZE_COST)) return;
                      setFreezes(freezes + 1);
                      run.current!.deadline += FREEZE_SECONDS * 1000;
                      playStepSuccess(s.soundEnabled, 4);
                    }}
                    className="studio-tool inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Snowflake className="w-3.5 h-3.5" /> +{FREEZE_SECONDS}s for {FREEZE_COST} <Gem className="w-3.5 h-3.5" />
                  </button>
                )}
                <span className="text-xs text-slate-400">Esc ends the round</span>
              </div>
            </div>
          )}

          {status === 'done' && result && (
            <div className="space-y-4 py-2">
              <div className="text-5xl"><StudioIcon name="trophy" /></div>
              <h2 className="text-2xl font-extrabold text-white">{result.best ? 'New personal best' : survival ? 'Out of lives' : 'Time is up'}</h2>
              <div className="text-4xl font-extrabold text-[#58CC02]">{result.score} points</div>
              <p className="text-sm text-slate-200">
                {result.answered} shortcuts{result.answered ? `, ${result.avgMs} ms on average` : ''}
              </p>
              {result.gems > 0 && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-sky-500/20 border border-sky-400/40 text-sky-200 text-sm font-extrabold">
                  <Gem className="w-4 h-4" /> +{result.gems} gems
                </div>
              )}
              <div>
                <button type="button" onClick={(e) => { blurOnClick(e); start(); }} className="duo-btn-gold px-6 py-2.5 text-sm inline-flex items-center gap-2">
                  <RotateCcw className="w-4 h-4" /> Play again
                </button>
              </div>
            </div>
          )}
          <OutOfHeartsModal open={outOfHearts} contextLabel="60s Blitz" />
        </div>

        {status === 'playing' && (
          <div className="rounded-2xl overflow-hidden border border-white/10">
            <MechanicalKeyboard
              targetCodes={highlight.targetCodes}
              modifierCodes={highlight.modifierCodes}
              wrongKeyCode={wrongKey.code}
              wrongPulseId={wrongKey.id}
            />
          </div>
        )}
      </div>
    </>
  );
}

function Stat({ label, icon, alert, children }: { label: string; icon: React.ReactNode; alert?: boolean; children: React.ReactNode }) {
  return (
    <div className="duo-card p-3 sm:p-4 text-center">
      <div className="text-xs text-slate-300 flex items-center justify-center gap-1">{icon} {label}</div>
      <div className={`text-2xl sm:text-3xl font-extrabold tabular-nums mt-1 ${alert ? 'text-rose-400' : 'text-white'}`}>{children}</div>
    </div>
  );
}

function PaceBar({ value, className }: { value: number; className: string }) {
  return (
    <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
      <div className={`h-full rounded-full transition-[width] duration-100 ease-linear ${className}`} style={{ width: `${Math.min(100, value * 100)}%` }} />
    </div>
  );
}
