'use client';

import Sprout from '@/components/icons/Sprout';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Lightbulb, Play, Skull, Square } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StatusCard } from '@/components/ui/Status';
import type { Lesson } from '@/data/lessons/types';
import { getLessonBriefing } from '@/data/lessons/briefingHelper';
import { getTrackMeta } from '@/data/lessons';
import { formatShortcutTokens, type OsMode } from '@/lib/keymap';
import { playError, playWireSnap } from '@/lib/audio';
import { KeyCombo } from './KeyCombo';
import { ModeSwitch, type LessonMode } from './ModeSwitch';
import { blurOnClick } from '@/hooks/useShortcutGuard';

interface ConceptBriefingProps {
  lesson: Lesson;
  osMode: OsMode;
  soundEnabled: boolean;
  onStartPractice: () => void;
  /** Leave out for lessons that exist in one form only. */
  mode?: LessonMode;
  onMode: (mode: LessonMode) => void;
  /** Steps already finished, when the learner is coming back. */
  resumeAt?: number;
}

export function ConceptBriefing({
  lesson,
  osMode,
  soundEnabled,
  onStartPractice,
  mode,
  onMode,
  resumeAt = 0,
}: ConceptBriefingProps) {
  const start = useRef(onStartPractice);
  start.current = onStartPractice;
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.defaultPrevented) return;
      // A focused control keeps its own Enter.
      if ((e.target as HTMLElement | null)?.closest?.('a,button,input,select,textarea,summary,[role=dialog]')) return;
      e.preventDefault();
      start.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const startLabel = resumeAt ? `Resume at step ${resumeAt + 1}` : 'Start practicing';
  const briefing = getLessonBriefing(lesson);
  const track = getTrackMeta(lesson.track);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [demoStepIdx, setDemoStepIdx] = useState<number>(0);
  const [autoPlaying, setAutoPlaying] = useState<boolean>(false);

  useEffect(() => {
    if (!autoPlaying) return;
    const id = setInterval(() => {
      setDemoStepIdx((prev) => {
        if (prev + 1 >= briefing.stepsSummary.length) {
          setAutoPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1500);
    return () => clearInterval(id);
  }, [autoPlaying, briefing.stepsSummary.length]);

  const isQuizCorrect = selectedOption === briefing.quiz.correctIndex;
  const begin = () => {
    playWireSnap(soundEnabled);
    onStartPractice();
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        <div className="ui-card ui-modal p-5 sm:p-7">
          {lesson.isBoss && lesson.bossMeta && (
            <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line-subtle pb-5">
              <span className="grid size-11 shrink-0 place-items-center rounded-control bg-bad-soft text-bad">
                <Skull className="size-6" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="ui-eyebrow">Boss encounter · {lesson.bossMeta.title}</div>
                <div className="ui-title">{lesson.bossMeta.name}</div>
                <p className="ui-body italic">&ldquo;{lesson.bossMeta.taunt}&rdquo;</p>
              </div>
              <Badge tone="warn">+{lesson.bossMeta.bonusXp} bonus XP</Badge>
            </div>
          )}

          <div className="flex items-start gap-5">
            <span className="hidden shrink-0 pt-1 sm:block"><Sprout size={64} /></span>
            <div className="min-w-0">
              <div className="ui-eyebrow">
                <span className="text-accent-text">{track.shortName}</span> · {lesson.tier ?? 'Foundations'} · Before you start
              </div>
              <h1 className="ui-display mt-2">{briefing.headline}</h1>
              <p className="ui-body mt-2 max-w-[70ch]">{briefing.whyItMatters}</p>
            </div>
          </div>
          {mode && <ModeSwitch mode={mode} onChange={onMode} detailed className="mt-6" />}
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <Button variant="primary" size="lg" className="w-full sm:w-auto" onClick={begin}>
              {startLabel}
              <ArrowRight aria-hidden />
            </Button>
            <span className="hidden text-[13px] text-ink-3 sm:inline">or press <kbd className="ui-kbd">Enter</kbd></span>
          </div>
        </div>

        <p className="ui-body flex items-start gap-3 px-1 sm:px-7">
          <Lightbulb className="mt-0.5 size-[18px] shrink-0 text-warn" aria-hidden />
          <span className="max-w-[80ch]"><strong className="font-semibold text-ink">Tip.</strong> {briefing.proTip}</span>
        </p>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <section className="ui-card p-5 lg:col-span-3">
            <h2 className="ui-title">Techniques you will use</h2>
            <ul className="mt-2 divide-y divide-line-subtle">
              {briefing.concepts.map((c, idx) => (
                <li key={idx} className="py-3.5 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                    <h3 className="text-sm font-semibold text-ink">{c.label}</h3>
                    {c.shortcutTokens && <KeyCombo keys={formatShortcutTokens(c.shortcutTokens, osMode)} />}
                  </div>
                  <p className="ui-body mt-1">{c.explanation}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="ui-card p-5 lg:col-span-2">
            <h2 className="ui-title">Your plan · <span className="tabular-nums">{briefing.stepsSummary.length} steps</span></h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                icon={autoPlaying ? <Square aria-hidden /> : <Play aria-hidden />}
                onClick={(e) => {
                  blurOnClick(e);
                  if (!autoPlaying) setDemoStepIdx(0);
                  setAutoPlaying((v) => !v);
                }}
              >
                {autoPlaying ? 'Stop' : 'Walk through the plan'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={(e) => {
                  blurOnClick(e);
                  setAutoPlaying(false);
                  setDemoStepIdx((prev) => (prev + 1) % briefing.stepsSummary.length);
                }}
              >
                Next step
              </Button>
            </div>
            <ol className="mt-3 space-y-0.5">
              {briefing.stepsSummary.map((step, idx) => {
                const active = idx === demoStepIdx;
                return (
                  <li key={idx}>
                    <button
                      type="button"
                      aria-current={active ? 'step' : undefined}
                      onClick={() => {
                        setAutoPlaying(false);
                        setDemoStepIdx(idx);
                      }}
                      className={`flex w-full items-start gap-3 rounded-control px-2.5 py-2 text-left text-sm transition-colors ${active ? 'bg-accent-soft font-semibold text-ink' : 'text-ink-2 hover:bg-surface-2'}`}
                    >
                      <span className={`ui-num w-5 shrink-0 text-right text-xs leading-5 ${active ? 'text-accent-text' : 'text-ink-3'}`}>{idx + 1}</span>
                      <span className="min-w-0">{step}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        <section className="ui-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="ui-title">Quick warm-up</h2>
            {isQuizCorrect && <Badge tone="ok" icon={<CheckCircle2 aria-hidden />}>Ready to practice</Badge>}
          </div>
          <p className="mt-2 text-sm font-medium text-ink">{briefing.quiz.question}</p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {briefing.quiz.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrect = idx === briefing.quiz.correctIndex;
              const look = !isSelected
                ? 'border-line bg-surface-2 text-ink hover:border-line-strong'
                : isCorrect
                  ? 'border-ok bg-ok-soft text-ink'
                  : 'border-warn bg-warn-soft text-ink';
              return (
                <button
                  key={idx}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={(e) => {
                    blurOnClick(e);
                    setSelectedOption(idx);
                    if (isCorrect) playWireSnap(soundEnabled);
                    else playError(soundEnabled);
                  }}
                  className={`min-h-11 rounded-control border px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${look}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {selectedOption !== null && (
            <StatusCard role="status" tone={isQuizCorrect ? 'ok' : 'warn'} className="mt-3">
              {isQuizCorrect ? briefing.quiz.explanation : 'Not quite. Try another option, or go straight to practice.'}
            </StatusCard>
          )}
        </section>

        <div className="flex justify-end">
          <Button
            size="lg"
            className="w-full sm:w-auto"
            onClick={(e) => {
              blurOnClick(e);
              begin();
            }}
          >
            {startLabel}
            <ArrowRight aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
