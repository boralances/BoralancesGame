'use client';

import Sprout from '@/components/icons/Sprout';
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Lightbulb,
  Play,
  Skull,
  Sparkles,
  Square,
  Swords,
  Target,
} from 'lucide-react';
import type { Lesson } from '@/data/lessons/types';
import { getLessonBriefing } from '@/data/lessons/briefingHelper';
import { getTrackMeta } from '@/data/lessons';
import { formatShortcutTokens, type OsMode } from '@/lib/keymap';
import { playError, playWireSnap } from '@/lib/audio';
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

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-6 bg-[#070b16]">
      <div className="max-w-4xl mx-auto space-y-5 pb-8">
        {/* Boss Encounter Dramatic Banner */}
        {lesson.isBoss && lesson.bossMeta && (
          <div className="rounded-3xl p-5 bg-gradient-to-r from-rose-600/35 via-fuchsia-600/30 to-purple-700/35 border-2 border-rose-400/60 shadow-[0_0_40px_rgba(244,63,94,0.3)] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-b from-rose-500 to-purple-700 border-b-4 border-rose-950 flex items-center justify-center text-white shadow-lg">
                <Skull className="w-8 h-8" />
              </div>
              <div>
                <div className="text-xs font-mono font-extrabold uppercase tracking-wider text-rose-200 flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5" />
                  BOSS ENCOUNTER • {lesson.bossMeta.title}
                </div>
                <div className="text-xl font-extrabold text-white">{lesson.bossMeta.name}</div>
                <div className="text-xs text-rose-100/90 italic mt-0.5">
                  &ldquo;{lesson.bossMeta.taunt}&rdquo;
                </div>
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-2xl bg-black/40 border border-amber-400/50 text-xs font-mono font-extrabold text-amber-300">
              +{lesson.bossMeta.bonusXp} BONUS BOSS XP
            </div>
          </div>
        )}

        {/* Briefing Header Card */}
        <div className="welcome-brief liquid-glass-strong rounded-3xl p-6 border-white/15 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${track.badgeClass}`}
            >
              {track.shortName}
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-white/8 border border-white/12 text-slate-200">
              {lesson.tier ?? 'Foundations'}
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 flex items-center gap-1">
              <BookOpen className="w-3 h-3" />
              Before you start
            </span>
          </div>

          <div className="welcome-note"><Sprout size={58}/><div><h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            {briefing.headline}
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">{briefing.whyItMatters}</p></div></div>
          {mode && <ModeSwitch mode={mode} onChange={onMode} detailed />}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                playWireSnap(soundEnabled);
                onStartPractice();
              }}
              className={`duo-btn ${track.btnClass} px-6 py-3 text-sm`}
            >
              {startLabel}
              <ArrowRight className="w-4 h-4" aria-hidden />
            </button>
            <span className="hidden text-xs text-slate-300 sm:inline">or press <kbd className="rounded border border-white/25 px-1.5 py-0.5 font-mono">Enter</kbd></span>
          </div>

          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-100">
            <Lightbulb className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <span className="font-extrabold text-amber-200 mr-1.5">Studio Pro Tip:</span>
              {briefing.proTip}
            </div>
          </div>
        </div>

        {/* Core Techniques + Hands-On Mission Plan */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-3 liquid-glass rounded-3xl p-5 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Core Techniques You&apos;ll Use
            </div>
            <div className="space-y-2.5">
              {briefing.concepts.map((c, idx) => {
                const badges = c.shortcutTokens
                  ? formatShortcutTokens(c.shortcutTokens, osMode)
                  : [];
                return (
                  <div
                    key={idx}
                    className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-white">{c.label}</span>
                      {badges.length > 0 && (
                        <div className="flex items-center gap-1">
                          {badges.map((b, i) => (
                            <React.Fragment key={`${b}-${i}`}>
                              {i > 0 && (
                                <span className="text-slate-500 text-[10px] font-bold">+</span>
                              )}
                              <kbd className="px-2 py-0.5 rounded-md bg-black/50 border border-cyan-400/40 text-cyan-200 font-mono text-[11px] font-bold">
                                {b}
                              </kbd>
                            </React.Fragment>
                          ))}
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{c.explanation}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Hands-On Mission Plan with Interactive Step-by-Step Walkthrough */}
          <div className="lg:col-span-2 liquid-glass rounded-3xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5" />
                  Your plan · {briefing.stepsSummary.length} steps
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    if (!autoPlaying) setDemoStepIdx(0);
                    setAutoPlaying((v) => !v);
                  }}
                  className="duo-btn duo-btn-orange px-3 py-1.5 text-[11px] rounded-xl"
                >
                  {autoPlaying ? (
                    <>
                      <Square className="w-3 h-3 fill-current" /> Stop Demo
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" /> Watch Step-by-Step
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    setAutoPlaying(false);
                    setDemoStepIdx((prev) => (prev + 1) % briefing.stepsSummary.length);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-slate-200 transition"
                >
                  Next Step →
                </button>
              </div>

              <ol className="space-y-2">
                {briefing.stepsSummary.map((step, idx) => {
                  const active = idx === demoStepIdx;
                  return (
                    <li
                      key={idx}
                      onClick={() => {
                        setAutoPlaying(false);
                        setDemoStepIdx(idx);
                      }}
                      className={`cursor-pointer flex items-start gap-2.5 text-xs rounded-xl px-3 py-2 border transition ${
                        active
                          ? 'bg-cyan-500/20 border-cyan-400/60 text-white shadow-[0_0_14px_rgba(34,211,238,0.22)]'
                          : 'bg-white/5 border-white/8 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full font-mono text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-cyan-400 text-slate-950'
                            : 'bg-cyan-500/20 border border-cyan-400/40 text-cyan-200'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="leading-snug">{step}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </div>

        {/* Interactive 1-Question Knowledge Check */}
        <div className="liquid-glass-strong rounded-3xl p-5 border-white/15 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Want to try a warm-up?
            </span>
            {isQuizCorrect && (
              <span className="text-xs font-bold text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" /> Ready to Practice!
              </span>
            )}
          </div>
          <p className="text-sm font-bold text-white">{briefing.quiz.question}</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {briefing.quiz.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrect = idx === briefing.quiz.correctIndex;
              let cls = 'bg-white/5 border-white/12 text-slate-200 hover:bg-white/10';
              if (isSelected && isCorrect) {
                cls = 'bg-emerald-500/25 border-emerald-400 text-emerald-100';
              } else if (isSelected && !isCorrect) {
                cls = 'bg-amber-500/20 border-amber-400 text-amber-100';
              }
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    setSelectedOption(idx);
                    if (isCorrect) {
                      playWireSnap(soundEnabled);
                    } else {
                      playError(soundEnabled);
                    }
                  }}
                  className={`p-3 rounded-2xl border text-left text-xs font-semibold transition ${cls}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {selectedOption !== null && (
            <div
              className={`text-xs rounded-xl px-3.5 py-2 border ${
                isQuizCorrect
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
              }`}
            >
              {isQuizCorrect
                ? briefing.quiz.explanation
                : 'Not quite. Try another option, or go straight to practice.'}
            </div>
          )}
        </div>

        {/* Primary CTA to Enter Phase 2: Hands-On Practice */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              playWireSnap(soundEnabled);
              onStartPractice();
            }}
            className={`duo-btn ${track.btnClass} px-7 py-3.5 text-sm`}
          >
            {startLabel}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
