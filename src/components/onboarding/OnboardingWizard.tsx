'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Code2,
  Gamepad2,
  Keyboard,
  Sparkles,
} from 'lucide-react';
import {
  useGameStore,
  useHydrated,
  type CodingLanguage,
  type SkillLevel,
} from '@/store/useGameStore';
import { playLessonComplete, playWireSnap } from '@/lib/audio';
import { blurOnClick } from '@/hooks/useShortcutGuard';

const LEVELS: Array<{ id: SkillLevel; title: string; desc: string; badge: string }> = [
  {
    id: 'beginner',
    title: 'Beginner',
    desc: 'Start with Foundations, Learn-first guides, and step-by-step shortcuts.',
    badge: 'Guided Start',
  },
  {
    id: 'intermediate',
    title: 'Intermediate',
    desc: 'You know the basics and want speed, muscle memory, and real projects.',
    badge: 'Production Pace',
  },
  {
    id: 'advanced',
    title: 'Advanced / Pro',
    desc: 'Jump straight into Studio Pro builds, multi-cursor refactors & speedruns.',
    badge: 'Fast Track',
  },
];

const LANGUAGES: Array<{ id: CodingLanguage; name: string; tag: string; sample: string }> = [
  { id: 'python', name: 'Python', tag: 'AI • Scripting • Games', sample: 'def boost(v): return v * 2' },
  { id: 'go', name: 'Go', tag: 'Backend • Cloud • Speed', sample: 'fmt.Println("Ready!")' },
  { id: 'web', name: 'HTML / CSS / JS', tag: 'Web Apps • UI • Canvas', sample: '<button class="glass">Play</button>' },
  { id: 'cpp', name: 'C++', tag: 'Unreal Engine • Systems', sample: 'std::cout << "UE5 Ready";' },
];

export function OnboardingWizard() {
  const hydrated = useHydrated();
  const onboardingCompleted = useGameStore((s) => s.onboardingCompleted);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const completeOnboarding = useGameStore((s) => s.completeOnboarding);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [skillLevel, setSkillLevel] = useState<SkillLevel>('beginner');
  const [startWithWriting, setStartWithWriting] = useState<boolean>(true);
  const [primaryFocus, setPrimaryFocus] = useState<'game' | 'design' | 'code'>('game');
  const [codingLanguage, setCodingLanguage] = useState<CodingLanguage>('python');

  if (!hydrated || onboardingCompleted) return null;

  const finish = (
    focus: 'game' | 'design' | 'code',
    lang?: CodingLanguage
  ) => {
    playLessonComplete(soundEnabled);
    completeOnboarding({
      skillLevel,
      startWithWriting,
      primaryFocus: focus,
      codingLanguage: lang ?? codingLanguage,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060e]/85 backdrop-blur-xl p-4 overflow-y-auto">
      <div className="liquid-glass-strong max-w-2xl w-full rounded-3xl p-6 sm:p-8 border-cyan-400/35 shadow-[0_0_80px_rgba(56,189,248,0.2)] space-y-6">
        {/* Progress Dots */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-cyan-300">
            <Sparkles className="w-4 h-4" />
            <span>KeyCraft Studio Setup • Step {step} of {primaryFocus === 'code' || step === 4 ? 4 : 3}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4].map((n) => (
              <span
                key={n}
                className={`h-2 rounded-full transition-all ${
                  n === step
                    ? 'w-7 bg-cyan-400'
                    : n < step
                    ? 'w-2 bg-emerald-400'
                    : 'w-2 bg-white/15'
                }`}
              />
            ))}
          </div>
        </div>

        {/* STEP 1: Skill Level */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-2xl font-extrabold text-white tracking-tight">
                What&apos;s your current experience level?
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                We&apos;ll tailor your starting track, guides, and studio pace.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {LEVELS.map((lv) => (
                <button
                  key={lv.id}
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    playWireSnap(soundEnabled);
                    setSkillLevel(lv.id);
                  }}
                  className={`p-4 rounded-2xl border text-left transition ${
                    skillLevel === lv.id
                      ? 'bg-cyan-500/20 border-cyan-400 shadow-[0_0_20px_rgba(34,211,238,0.25)]'
                      : 'bg-white/5 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-mono font-bold text-cyan-200">
                    {lv.badge}
                  </span>
                  <div className="text-base font-extrabold text-white mt-2">{lv.title}</div>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">{lv.desc}</p>
                </button>
              ))}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setStep(2);
                }}
                className="duo-btn duo-btn-cyan px-6 py-3 text-sm"
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Start with Writing? */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-2xl font-extrabold text-white tracking-tight">
                Do you want to start with Fast Writing &amp; 10-Finger Typing?
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Master 10-finger speed with our 5-Part × 20-Chapter × 10-Page SVG Hand Academy first, or jump straight into your main studio tool.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  playWireSnap(soundEnabled);
                  setStartWithWriting(true);
                  setStep(3);
                }}
                className="p-5 rounded-2xl border bg-pink-500/15 border-pink-400/50 hover:bg-pink-500/25 text-left transition space-y-2"
              >
                <Keyboard className="w-7 h-7 text-pink-300" />
                <div className="text-base font-extrabold text-white">
                  Yes — Start with Writing First!
                </div>
                <p className="text-xs text-slate-300">
                  Puts the 10-Finger Writing Academy at #1 in your learning path.
                </p>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  playWireSnap(soundEnabled);
                  setStartWithWriting(false);
                  setStep(3);
                }}
                className="p-5 rounded-2xl border bg-white/5 border-white/15 hover:bg-white/10 text-left transition space-y-2"
              >
                <Sparkles className="w-7 h-7 text-cyan-300" />
                <div className="text-base font-extrabold text-white">
                  No — Jump to My Main Track
                </div>
                <p className="text-xs text-slate-300">
                  Start directly with Game Dev, 3D Design, or Coding.
                </p>
              </button>
            </div>
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setStep(1);
                }}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Main Focus (Game / Design / Coding) */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-2xl font-extrabold text-white tracking-tight">
                What do you want to learn?
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Pick your primary discipline — you can always switch or reorder tracks anytime.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setPrimaryFocus('game');
                  finish('game');
                }}
                className="p-5 rounded-2xl border bg-cyan-500/15 border-cyan-400/50 hover:bg-cyan-500/25 text-left transition space-y-2"
              >
                <Gamepad2 className="w-7 h-7 text-cyan-300" />
                <div className="text-base font-extrabold text-white">Game Dev</div>
                <div className="text-[11px] font-mono text-cyan-200">Unreal Engine 5 Blueprints</div>
                <p className="text-xs text-slate-300">300 levels + Build &amp; Test Labs.</p>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setPrimaryFocus('design');
                  finish('design');
                }}
                className="p-5 rounded-2xl border bg-orange-500/15 border-orange-400/50 hover:bg-orange-500/25 text-left transition space-y-2"
              >
                <Box className="w-7 h-7 text-orange-300" />
                <div className="text-base font-extrabold text-white">3D Designing</div>
                <div className="text-[11px] font-mono text-orange-200">Blender 4.x WebGL</div>
                <p className="text-xs text-slate-300">250 levels + Edit Mode Extrude.</p>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  playWireSnap(soundEnabled);
                  setPrimaryFocus('code');
                  setStep(4);
                }}
                className="p-5 rounded-2xl border bg-emerald-500/15 border-emerald-400/50 hover:bg-emerald-500/25 text-left transition space-y-2"
              >
                <Code2 className="w-7 h-7 text-emerald-300" />
                <div className="text-base font-extrabold text-white">Coding</div>
                <div className="text-[11px] font-mono text-emerald-200">Python • Go • Web • C++</div>
                <p className="text-xs text-slate-300">Choose your language next →</p>
              </button>
            </div>
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setStep(2);
                }}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Choose Coding Language */}
        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-2xl font-extrabold text-white tracking-tight">
                Choose your programming language
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Each language has 100 unique interactive levels plus full support in KeyCraft IDE.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    setCodingLanguage(lang.id);
                    finish('code', lang.id);
                  }}
                  className="p-4 rounded-2xl border bg-emerald-500/10 border-emerald-400/40 hover:bg-emerald-500/22 text-left transition space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-base font-extrabold text-white">{lang.name}</span>
                    <span className="text-[10px] font-mono text-emerald-200">{lang.tag}</span>
                  </div>
                  <code className="block px-2.5 py-1.5 rounded-lg bg-black/50 text-[11px] font-mono text-cyan-200 truncate">
                    {lang.sample}
                  </code>
                </button>
              ))}
            </div>
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setStep(3);
                }}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
