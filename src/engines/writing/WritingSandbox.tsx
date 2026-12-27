'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bold, CheckCircle2, Circle, Code, Gauge, Italic, RotateCcw, Send } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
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
  title: 'Free writing',
  genre: 'Creative and technical writing',
  starterText: '',
  prompt:
    'Practice crisp technical docs, game narrative dialogue, or Markdown formatting. Try Bold (Ctrl/⌘+B), Italic (Ctrl/⌘+I), or Inline Code (Ctrl/⌘+K).',
  criteria: [],
};

const FORMATS = [
  { label: 'Bold', mark: '**', key: 'B', Icon: Bold },
  { label: 'Italic', mark: '*', key: 'I', Icon: Italic },
  { label: 'Code', mark: '`', key: 'K', Icon: Code },
];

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

  const reset = () => {
    setText(config.starterText ?? '');
    setSubmitted(false);
    startTimeRef.current = null;
    textareaRef.current?.focus();
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-canvas p-4 sm:p-6">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="ui-eyebrow">{config.genre}</p>
            <h2 className="ui-title mt-0.5">{config.title}</h2>
          </div>
          <div className="flex items-center gap-2">
            <Badge icon={<Gauge aria-hidden="true" />}>{metrics.wpm} WPM</Badge>
            <Badge>{config.mode === 'typing' ? `${metrics.accuracy}% accuracy` : `${metrics.wordCount} words`}</Badge>
            <IconButton label="Reset draft" side="end" outline onClick={reset}>
              <RotateCcw aria-hidden="true" />
            </IconButton>
          </div>
        </header>

        {config.mode === 'typing' && config.targetText && (
          <div onClick={() => textareaRef.current?.focus()} className="ui-card flex flex-1 cursor-text flex-col justify-between gap-6 p-5 sm:p-7">
            <div className="select-none break-words font-mono text-lg leading-relaxed sm:text-2xl">
              {config.targetText.split('').map((char, idx) => {
                let cls = 'text-ink-3';
                if (idx < text.length) cls = text[idx] === char ? 'text-ok' : 'rounded-sm bg-bad-soft text-bad underline';
                else if (idx === text.length) cls = 'rounded-sm bg-accent text-accent-ink';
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
                aria-label="Type the phrase"
                value={text}
                onChange={(e) => handleChange(e.target.value)}
                rows={2}
                spellCheck={false}
                placeholder="Type the phrase above"
                className="ui-input resize-none font-mono"
              />
              <div className="ui-micro flex items-center justify-between gap-3">
                <span>
                  {Math.min(text.length, config.targetText.length)} / {config.targetText.length} characters
                </span>
                <span className="text-accent-text">
                  {metrics.nextChar ? `Next key: ${metrics.nextChar === ' ' ? 'Space' : metrics.nextChar}` : 'Complete'}
                </span>
              </div>
            </div>
          </div>
        )}

        {config.mode === 'compose' && (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="ui-card flex flex-col gap-3 p-4 lg:col-span-2">
              {config.prompt && <p className="ui-body">{config.prompt}</p>}
              <div role="group" aria-label="Formatting" className="flex items-center gap-1">
                {FORMATS.map(({ label, mark, key, Icon }) => (
                  <Button
                    key={label}
                    variant="ghost"
                    size="sm"
                    title={`${label} (Ctrl/⌘ + ${key})`}
                    icon={<Icon aria-hidden="true" />}
                    onClick={(e) => {
                      blurOnClick(e);
                      wrapSelection(mark);
                    }}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <textarea
                ref={textareaRef}
                aria-label="Your writing"
                value={text}
                onChange={(e) => handleChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Write your response here"
                className="ui-input min-h-[160px] flex-1 resize-none leading-relaxed sm:text-base"
              />
            </div>

            <div className="ui-card flex flex-col justify-between gap-4 p-4">
              <div className="space-y-3">
                <h3 className="ui-eyebrow">
                  Checklist {metrics.totalCriteria > 0 && `${metrics.criteriaMetCount}/${metrics.totalCriteria}`}
                </h3>
                {metrics.results.length === 0 ? (
                  <p className="ui-body">Nothing to check here. Write freely and try the formatting shortcuts.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {metrics.results.map(({ criterion, met }) => (
                      <li key={criterion.id} className={`flex items-start gap-2 text-sm ${met ? 'text-ink' : 'text-ink-2'}`}>
                        {met ? <CheckCircle2 aria-label="Done" className="mt-0.5 size-4 shrink-0 text-ok" /> : <Circle aria-label="To do" className="mt-0.5 size-4 shrink-0 text-ink-3" />}
                        <span>{criterion.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {metrics.totalCriteria > 0 && (
                <Button
                  variant="primary"
                  className="w-full"
                  disabled={!metrics.allCriteriaMet}
                  icon={<Send aria-hidden="true" />}
                  onClick={(e) => {
                    blurOnClick(e);
                    setSubmitted(true);
                    emitState(text, true);
                  }}
                >
                  {metrics.allCriteriaMet ? 'Submit writing' : 'Finish the checklist first'}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
