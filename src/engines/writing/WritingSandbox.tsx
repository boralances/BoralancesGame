'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  CheckCircle2,
  Code,
  Gauge,
  Italic,
  PenTool,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  evaluateCriterion,
  type WritingChallengeConfig,
  type WritingState,
} from './types';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { playWireSnap } from '@/lib/audio';
import { useGameStore } from '@/store/useGameStore';

interface WritingSandboxProps {
  initialConfig?: WritingChallengeConfig;
  resetSignal?: number;
  onStateChange?: (state: WritingState) => void;
}

const DEFAULT_CONFIG: WritingChallengeConfig = {
  mode: 'compose',
  title: 'Free Writing & Copycraft Studio',
  genre: 'Creative & Tech Writing',
  starterText: '',
  prompt:
    'Practice crisp technical docs, game narrative dialogue, or Markdown formatting. Try Bold (Ctrl/⌘+B), Italic (Ctrl/⌘+I), or Inline Code (Ctrl/⌘+K).',
  criteria: [],
};

export default function WritingSandbox({
  initialConfig,
  resetSignal = 0,
  onStateChange,
}: WritingSandboxProps) {
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const config = initialConfig ?? DEFAULT_CONFIG;

  const [text, setText] = useState(config.starterText ?? '');
  const [submitted, setSubmitted] = useState(false);
  const startTimeRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;

  useEffect(() => {
    setText(config.starterText ?? '');
    setSubmitted(false);
    startTimeRef.current = null;
    setTimeout(() => textareaRef.current?.focus(), 40);
  }, [config.starterText, config.targetText, config.mode, resetSignal]);

  const metrics = useMemo(() => {
    const trimmed = text.trim();
    const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
    const elapsedMin = startTimeRef.current
      ? Math.max(0.02, (Date.now() - startTimeRef.current) / 60000)
      : 0;
    const wpm = elapsedMin > 0 && text.length > 0 ? Math.round(text.length / 5 / elapsedMin) : 0;

    let accuracy = 100;
    let typingComplete = false;
    let nextChar: string | null = null;

    if (config.mode === 'typing' && config.targetText) {
      const target = config.targetText;
      let matched = 0;
      for (let i = 0; i < text.length; i++) {
        if (text[i] === target[i]) matched++;
      }
      accuracy = text.length > 0 ? Math.round((matched / text.length) * 100) : 100;
      typingComplete = text === target;
      nextChar = text.length < target.length ? target[text.length] : null;
    }

    const criteriaList = config.criteria ?? [];
    const results = criteriaList.map((c) => ({
      criterion: c,
      met: evaluateCriterion(text, c),
    }));
    const criteriaMetCount = results.filter((r) => r.met).length;
    const allCriteriaMet = criteriaList.length > 0 && criteriaMetCount === criteriaList.length;

    return {
      wordCount,
      wpm,
      accuracy,
      typingComplete,
      results,
      criteriaMetCount,
      totalCriteria: criteriaList.length,
      allCriteriaMet,
      nextChar,
    };
  }, [config.criteria, config.mode, config.targetText, text]);

  const emitState = useCallback(
    (nextText: string, isSubmitted: boolean) => {
      if (!onStateChangeRef.current) return;
      const trimmed = nextText.trim();
      const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
      const elapsedMin = startTimeRef.current
        ? Math.max(0.02, (Date.now() - startTimeRef.current) / 60000)
        : 0.05;
      const wpm = nextText.length > 0 ? Math.round(nextText.length / 5 / elapsedMin) : 0;

      let accuracy = 100;
      let typingComplete = false;
      let nextChar: string | null = null;

      if (config.mode === 'typing' && config.targetText) {
        const target = config.targetText;
        let matched = 0;
        for (let i = 0; i < nextText.length; i++) {
          if (nextText[i] === target[i]) matched++;
        }
        accuracy = nextText.length > 0 ? Math.round((matched / nextText.length) * 100) : 100;
        typingComplete = nextText === target;
        nextChar = nextText.length < target.length ? target[nextText.length] : null;
      }

      const criteriaList = config.criteria ?? [];
      const metCount = criteriaList.filter((c) => evaluateCriterion(nextText, c)).length;
      const allCriteriaMet = criteriaList.length > 0 && metCount === criteriaList.length;

      queueMicrotask(() => {
        onStateChangeRef.current?.({
          text: nextText,
          wordCount,
          wpm,
          accuracy,
          typingComplete,
          criteriaMetCount: metCount,
          totalCriteria: criteriaList.length,
          allCriteriaMet,
          submitted: isSubmitted,
          nextChar,
        });
      });
    },
    [config.criteria, config.mode, config.targetText]
  );

  const handleChange = (val: string) => {
    if (startTimeRef.current === null && val.length > 0) {
      startTimeRef.current = Date.now();
    }
    setText(val);
    emitState(val, submitted);
  };

  const wrapSelection = useCallback(
    (prefix: string, suffix = prefix) => {
      const el = textareaRef.current;
      if (!el) return;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const selected = text.slice(start, end) || 'text';
      const next = text.slice(0, start) + prefix + selected + suffix + text.slice(end);
      playWireSnap(soundEnabled);
      setText(next);
      emitState(next, submitted);
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
      }, 0);
    },
    [emitState, soundEnabled, submitted, text]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (config.mode !== 'compose') return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === 'b') {
      e.preventDefault();
      wrapSelection('**');
    } else if (mod && key === 'i') {
      e.preventDefault();
      wrapSelection('*');
    } else if (mod && key === 'k') {
      e.preventDefault();
      wrapSelection('`');
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#0a0e1a] p-3 sm:p-5 overflow-y-auto">
      <div className="max-w-4xl w-full mx-auto flex-1 flex flex-col gap-3">
        {/* Writing Studio Header */}
        <div className="liquid-glass rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-pink-500/20 border border-pink-400/40 text-pink-200 text-xs font-extrabold flex items-center gap-1.5">
              <PenTool className="w-3.5 h-3.5" />
              {config.genre}
            </span>
            <span className="text-xs font-bold text-slate-200">{config.title}</span>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-cyan-200 flex items-center gap-1">
              <Gauge className="w-3.5 h-3.5" />
              {metrics.wpm} WPM
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-emerald-300">
              {config.mode === 'typing' ? `${metrics.accuracy}% Acc` : `${metrics.wordCount} words`}
            </span>
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setText(config.starterText ?? '');
                setSubmitted(false);
                startTimeRef.current = null;
                textareaRef.current?.focus();
              }}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 transition"
              title="Reset Draft"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mode 1: Real-Time Character-by-Character Typing Sprint */}
        {config.mode === 'typing' && config.targetText && (
          <div
            onClick={() => textareaRef.current?.focus()}
            className="liquid-glass-strong rounded-3xl p-5 sm:p-7 flex-1 flex flex-col justify-between gap-4 border-pink-400/30 cursor-text"
          >
            <div className="font-mono text-lg sm:text-2xl leading-relaxed tracking-wide break-words select-none">
              {config.targetText.split('').map((char, idx) => {
                let cls = 'text-slate-500';
                if (idx < text.length) {
                  cls =
                    text[idx] === char
                      ? 'text-emerald-300'
                      : 'text-rose-200 bg-rose-500/45 rounded px-0.5';
                } else if (idx === text.length) {
                  cls = 'text-cyan-100 bg-cyan-500/35 border-b-2 border-cyan-300 rounded-xs';
                }
                return (
                  <span key={idx} className={cls}>
                    {char}
                  </span>
                );
              })}
            </div>

            <div className="space-y-2">
              <textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => handleChange(e.target.value)}
                rows={2}
                spellCheck={false}
                placeholder="Start typing the exact phrase above..."
                className="w-full rounded-2xl bg-black/45 border border-white/15 px-4 py-3 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60 resize-none"
              />
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>
                  Progress: {Math.min(text.length, config.targetText.length)} /{' '}
                  {config.targetText.length} chars
                </span>
                <span className="text-cyan-300">
                  {metrics.nextChar
                    ? `Next key: "${metrics.nextChar === ' ' ? 'Space' : metrics.nextChar}"`
                    : 'Complete!'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Mode 2: Interactive Compose & Copycraft Studio */}
        {config.mode === 'compose' && (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-3 min-h-0">
            <div className="lg:col-span-2 liquid-glass-strong rounded-3xl p-4 flex flex-col gap-3 border-pink-400/25">
              {config.prompt && (
                <div className="text-xs text-slate-200 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-pink-300 shrink-0 mt-0.5" />
                  <span>{config.prompt}</span>
                </div>
              )}

              {/* Formatting Toolbar */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    wrapSelection('**');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-xs font-bold text-slate-200 border border-white/10 flex items-center gap-1 transition"
                >
                  <Bold className="w-3.5 h-3.5" /> Bold
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    wrapSelection('*');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-xs font-bold text-slate-200 border border-white/10 flex items-center gap-1 transition"
                >
                  <Italic className="w-3.5 h-3.5" /> Italic
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    wrapSelection('`');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-xs font-bold text-slate-200 border border-white/10 flex items-center gap-1 transition"
                >
                  <Code className="w-3.5 h-3.5" /> Code
                </button>
              </div>

              <textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => handleChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Write your response here..."
                className="flex-1 min-h-[120px] w-full rounded-2xl bg-black/45 border border-white/15 p-4 text-sm sm:text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-pink-400/60 resize-none leading-relaxed"
              />
            </div>

            {/* Live Criteria Checklist & Submit */}
            <div className="liquid-glass rounded-3xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-pink-300">
                  Craft Checklist ({metrics.criteriaMetCount}/{metrics.totalCriteria})
                </div>
                {metrics.results.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Free sandbox mode — write freely and experiment with Markdown shortcuts.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {metrics.results.map(({ criterion, met }) => (
                      <div
                        key={criterion.id}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-2 transition ${
                          met
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            met ? 'text-emerald-400' : 'text-slate-600'
                          }`}
                        />
                        <span>{criterion.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {metrics.totalCriteria > 0 && (
                <button
                  type="button"
                  disabled={!metrics.allCriteriaMet}
                  onClick={(e) => {
                    blurOnClick(e);
                    setSubmitted(true);
                    emitState(text, true);
                  }}
                  className={`duo-btn w-full py-2.5 text-xs ${
                    metrics.allCriteriaMet
                      ? 'duo-btn-pink'
                      : 'duo-btn-slate opacity-50 cursor-not-allowed'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  {metrics.allCriteriaMet ? 'Submit Writing' : 'Complete Checklist First'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
