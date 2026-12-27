'use client';

import React, { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Box, Code2, Gamepad2, Keyboard, MonitorPlay } from 'lucide-react';
import { KeyCraftEmblem } from '@/components/brand/KeyCraftEmblem';
import { COURSE_COLORS } from '@/components/icons/CourseIcon';
import { LanguageLogo } from '@/components/icons/LanguageLogo';
import { Button } from '@/components/ui/Button';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { playLessonComplete, playWireSnap } from '@/lib/audio';
import { useGameStore, useHydrated, type CodingLanguage, type SkillLevel } from '@/store/useGameStore';

type Focus = 'game' | 'design' | 'code';
type Step = 1 | 2 | 3 | 4;

const LEVELS: { id: SkillLevel; title: string; desc: string }[] = [
  { id: 'beginner', title: 'Beginner', desc: 'Start from the foundations, with guides and step-by-step shortcuts.' },
  { id: 'intermediate', title: 'Intermediate', desc: 'You know the basics and want speed, muscle memory and real projects.' },
  { id: 'advanced', title: 'Advanced', desc: 'Go straight to pro builds, multi-cursor refactors and speedruns.' },
];

const LANGUAGES: { id: CodingLanguage; name: string; tag: string; sample: string }[] = [
  { id: 'python', name: 'Python', tag: 'AI, scripting, games', sample: 'def boost(v): return v * 2' },
  { id: 'go', name: 'Go', tag: 'Backend, cloud, speed', sample: 'fmt.Println("Ready")' },
  { id: 'web', name: 'HTML / CSS / JS', tag: 'Web apps, UI, canvas', sample: '<button>Play</button>' },
  { id: 'cpp', name: 'C++', tag: 'Unreal Engine, systems', sample: 'std::cout << "UE5 ready";' },
];

const HEADINGS: Record<Step, [string, string]> = {
  1: ['What is your experience level?', 'It sets your first course, the guides and the pace.'],
  2: ['Start with ten-finger typing?', 'Build typing speed first, or go straight to your main tool.'],
  3: ['What do you want to learn?', 'You can switch or reorder courses at any time.'],
  4: ['Choose a programming language', 'Each language has its own lessons and runs in KeyCraft IDE.'],
};

/** One answer. The wizard's number keys press these in order. */
function Choice({ icon, title, note, accent, selected, onClick, children }: {
  icon?: ReactNode; title: string; note: string; accent?: string; selected?: boolean; onClick: () => void; children?: ReactNode;
}) {
  return (
    <button
      data-choice
      type="button"
      aria-pressed={selected}
      onClick={(e) => {
        blurOnClick(e);
        onClick();
      }}
      style={accent ? ({ '--accent': accent } as React.CSSProperties) : undefined}
      className="ui-card flex min-w-0 items-start gap-3 p-4 text-left sm:flex-col"
    >
      {icon && <span className="text-accent">{icon}</span>}
      <span className="min-w-0 max-w-full flex-1">
        <span className="block text-base font-bold text-ink">{title}</span>
        <span className="mt-1 block text-sm leading-normal text-ink-2">{note}</span>
        {children}
      </span>
    </button>
  );
}

export function OnboardingWizard() {
  const hydrated = useHydrated();
  const onboardingCompleted = useGameStore((s) => s.onboardingCompleted);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const completeOnboarding = useGameStore((s) => s.completeOnboarding);

  const [step, setStep] = useState<Step>(1);
  const [skillLevel, setSkillLevel] = useState<SkillLevel>('beginner');
  const [startWithWriting, setStartWithWriting] = useState(true);
  const [codingLanguage, setCodingLanguage] = useState<CodingLanguage>('python');

  const open = hydrated && !onboardingCompleted;
  const total = step === 4 ? 4 : 3;
  const dialog = useDialogFocus<HTMLDivElement>(open, () => {});

  // The number keys press the choice with that number, so mouse and keyboard run the same code.
  useEffect(() => {
    if (!open) return;
    dialog.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Tab' && e.shiftKey && document.activeElement === dialog.current) {
        e.preventDefault();
        dialog.current?.querySelector<HTMLElement>('[data-choice]')?.focus();
      }
      const choice = /^[1-4]$/.test(e.key)
        ? dialog.current?.querySelectorAll<HTMLButtonElement>('[data-choice]')[Number(e.key) - 1]
        : undefined;
      // Nothing behind the wizard may react to keys while it is open.
      e.stopPropagation();
      if (!choice) return;
      e.preventDefault();
      choice.click();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, step, dialog]);

  if (!open) return null;

  const finish = (primaryFocus: Focus, lang = codingLanguage) => {
    playLessonComplete(soundEnabled);
    completeOnboarding({ skillLevel, startWithWriting, primaryFocus, codingLanguage: lang });
  };
  const chooseStart = (withWriting: boolean) => {
    playWireSnap(soundEnabled);
    setStartWithWriting(withWriting);
    setStep(3);
  };
  const [title, text] = HEADINGS[step];

  return (
    <div className="fixed inset-0 z-[80] flex overflow-y-auto bg-black/70 p-4 backdrop-blur-sm">
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Set up KeyCraft Studio"
        tabIndex={-1}
        style={{ outline: 'none' }}
        className="ui-floating ui-modal m-auto w-full max-w-2xl p-5 sm:p-8"
      >
        <div className="flex items-center gap-3">
          <KeyCraftEmblem size={30} />
          <span className="ui-eyebrow">Step <span className="tabular-nums">{step} of {total}</span></span>
          <div className="ml-auto flex gap-1.5" aria-hidden="true">
            {Array.from({ length: total }, (_, i) => (
              <span key={i} className={`h-1.5 w-7 rounded-full ${i < step ? 'bg-accent' : 'bg-line'}`} />
            ))}
          </div>
        </div>

        <h2 className="ui-display mt-6">{title}</h2>
        <p className="ui-body mt-1.5">{text}</p>

        <div className={`mt-6 grid gap-3 ${step === 2 || step === 4 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
          {step === 1 && LEVELS.map((level) => (
            <Choice
              key={level.id}
              title={level.title}
              note={level.desc}
              selected={skillLevel === level.id}
              onClick={() => {
                playWireSnap(soundEnabled);
                setSkillLevel(level.id);
              }}
            />
          ))}
          {step === 2 && (
            <>
              <Choice icon={<Keyboard size={26} />} accent={COURSE_COLORS.writing} title="Yes, typing first" note="Puts the typing course at the top of your learning path." onClick={() => chooseStart(true)} />
              <Choice icon={<MonitorPlay size={26} />} title="No, my main course" note="Start with game development, 3D design or coding." onClick={() => chooseStart(false)} />
            </>
          )}
          {step === 3 && (
            <>
              <Choice icon={<Gamepad2 size={26} />} accent={COURSE_COLORS.blueprints} title="Game development" note="Wire game logic in Unreal Engine 5 Blueprints and test it live." onClick={() => finish('game')} />
              <Choice icon={<Box size={26} />} accent={COURSE_COLORS.blender} title="3D design" note="Model props in a Blender-style 3D viewport." onClick={() => finish('design')} />
              <Choice
                icon={<Code2 size={26} />}
                accent={COURSE_COLORS.coding}
                title="Coding"
                note="Python, Go, web or C++. You pick the language next."
                onClick={() => {
                  playWireSnap(soundEnabled);
                  setStep(4);
                }}
              />
            </>
          )}
          {step === 4 && LANGUAGES.map((lang) => (
            <Choice
              key={lang.id}
              icon={<LanguageLogo lang={lang.id} size={24} className="" />}
              title={lang.name}
              note={lang.tag}
              onClick={() => {
                setCodingLanguage(lang.id);
                finish('code', lang.id);
              }}
            >
              <code className="ui-well mt-3 block truncate px-2.5 py-1.5 font-mono text-xs text-ink-2">{lang.sample}</code>
            </Choice>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-5">
          {step > 1 ? (
            <Button className="min-h-10" icon={<ArrowLeft />} onClick={(e) => { blurOnClick(e); setStep((step - 1) as Step); }}>Back</Button>
          ) : (
            <Button variant="primary" className="order-last ml-auto min-h-10 max-sm:order-first max-sm:w-full" onClick={(e) => { blurOnClick(e); setStep(2); }}>
              Continue <ArrowRight />
            </Button>
          )}
          <p className="hidden text-[13px] text-ink-2 sm:block">
            Press <kbd className="ui-kbd">1</kbd> to <kbd className="ui-kbd">{step === 2 ? 2 : step === 4 ? 4 : 3}</kbd> to choose
          </p>
          <Button
            variant="ghost"
            className={`min-h-10 ${step === 1 ? 'max-sm:w-full' : 'ml-auto'}`}
            onClick={() => completeOnboarding({ skillLevel, startWithWriting: false, primaryFocus: 'game', codingLanguage })}
          >
            Skip and explore the studio
          </Button>
        </div>
      </div>
    </div>
  );
}
