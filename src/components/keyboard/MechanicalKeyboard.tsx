'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, Keyboard, Mouse } from 'lucide-react';
import { KEYBOARD_ROWS_75 } from './keyboardLayout';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { playKeyClick } from '@/lib/audio';
import { blurOnClick } from '@/hooks/useShortcutGuard';

interface MechanicalKeyboardProps {
  targetCodes: string[];
  modifierCodes: string[];
  mouseAction?: string | null;
  wrongKeyCode?: string | null;
  wrongPulseId?: number;
}

export function MechanicalKeyboard({
  targetCodes,
  modifierCodes,
  mouseAction,
  wrongKeyCode,
  wrongPulseId = 0,
}: MechanicalKeyboardProps) {
  const hydrated = useHydrated();
  const osMode = useGameStore((s) => s.osMode);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const collapsed = useGameStore((s) => s.keyboardCollapsed);
  const toggleKeyboard = useGameStore((s) => s.toggleKeyboard);
  const keyboardTheme = useGameStore((s) => s.keyboardTheme);
  const switchProfile = useGameStore((s) => s.switchProfile);

  const safeOsMode = hydrated ? osMode : 'windows';
  const safeKeyboardTheme = hydrated ? keyboardTheme : 'midnight';
  const safeSwitchProfile = hydrated ? switchProfile : 'thock';
  const safeCollapsed = hydrated ? collapsed : false;

  const [pressedCodes, setPressedCodes] = useState<Set<string>>(() => new Set());
  const [shakingCode, setShakingCode] = useState<string | null>(null);

  useEffect(() => {
    if (!wrongKeyCode || wrongPulseId === 0) return;
    setShakingCode(wrongKeyCode);
    const timer = setTimeout(() => setShakingCode(null), 360);
    return () => clearTimeout(timer);
  }, [wrongKeyCode, wrongPulseId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      setPressedCodes((prev) => {
        if (prev.has(code)) return prev;
        const isMod =
          code.includes('Shift') ||
          code.includes('Control') ||
          code.includes('Alt') ||
          code.includes('Meta') ||
          code === 'Space' ||
          code === 'Enter' ||
          code === 'Tab';
        playKeyClick(soundEnabled, isMod, safeSwitchProfile);
        const next = new Set(prev);
        next.add(code);
        return next;
      });
    };

    const onKeyUp = (e: KeyboardEvent) => {
      setPressedCodes((prev) => {
        if (!prev.has(e.code)) return prev;
        const next = new Set(prev);
        next.delete(e.code);
        return next;
      });
    };

    const onBlur = () => setPressedCodes(new Set());

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [soundEnabled, safeSwitchProfile]);

  const targetSet = new Set(targetCodes);
  const modifierSet = new Set(modifierCodes);

  return (
    <div className="w-full shrink-0 border-t border-white/10 bg-[#080c18]/90 backdrop-blur-xl px-3 py-1.5 select-none">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-400">
            <Keyboard className="w-3.5 h-3.5 text-cyan-400" />
            <span>ANSI 75% Mechanical Deck</span>
            <span className="px-1.5 py-0.5 rounded bg-white/5 text-[10px] font-mono text-slate-300 border border-white/10">
              {safeOsMode === 'mac' ? 'macOS' : 'Win / Linux'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {mouseAction && (
              <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-[11px] font-semibold">
                <Mouse className="w-3 h-3 text-cyan-300" />
                <span>{mouseAction}</span>
              </div>
            )}
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                toggleKeyboard();
              }}
              className="flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition"
            >
              {safeCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Show Keys
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Hide Keys
                </>
              )}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {!safeCollapsed && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div
                className={`liquid-glass rounded-2xl p-2 border ${
                  safeKeyboardTheme === 'vaporwave'
                    ? 'bg-[#1a0b2e]/85 border-fuchsia-400/30'
                    : safeKeyboardTheme === 'carbon'
                    ? 'bg-[#151210]/90 border-orange-400/30'
                    : safeKeyboardTheme === 'mint'
                    ? 'bg-[#071a16]/90 border-emerald-400/30'
                    : 'bg-[#0d1324]/80 border-white/12'
                }`}
              >
                <div className="flex flex-col gap-1">
                  {KEYBOARD_ROWS_75.map((row, rowIdx) => (
                    <div key={rowIdx} className="flex gap-1 w-full">
                      {row.map((key) => {
                        const isPressed =
                          pressedCodes.has(key.code) ||
                          (key.code === 'Digit1' && pressedCodes.has('Numpad1')) ||
                          (key.code === 'Digit3' && pressedCodes.has('Numpad3')) ||
                          (key.code === 'Digit7' && pressedCodes.has('Numpad7'));
                        const isTarget = targetSet.has(key.code);
                        const isModTarget = modifierSet.has(key.code);
                        const isWrong = shakingCode === key.code;
                        const label =
                          safeOsMode === 'mac' && key.macLabel ? key.macLabel : key.winLabel;

                        let keyClasses =
                          safeKeyboardTheme === 'vaporwave'
                            ? 'bg-fuchsia-950/75 border-purple-950 text-fuchsia-100 border-t-fuchsia-300/20'
                            : safeKeyboardTheme === 'carbon'
                            ? 'bg-stone-800/90 border-stone-950 text-amber-100 border-t-orange-300/20'
                            : safeKeyboardTheme === 'mint'
                            ? 'bg-emerald-950/80 border-slate-950 text-emerald-100 border-t-emerald-300/20'
                            : 'bg-slate-800/90 border-slate-950 text-slate-200 border-t-white/15';
                        if (isWrong) {
                          keyClasses =
                            'bg-rose-500/80 border-rose-900 text-white shadow-[0_0_14px_rgba(244,63,94,0.85)] animate-micro-shake';
                        } else if (isTarget) {
                          keyClasses =
                            'bg-gradient-to-b from-cyan-400/90 to-emerald-500/90 border-emerald-900 text-slate-950 font-extrabold shadow-[0_0_16px_rgba(34,211,238,0.65)]';
                        } else if (isModTarget) {
                          keyClasses =
                            'bg-gradient-to-b from-amber-400/85 to-orange-500/85 border-orange-900 text-slate-950 font-extrabold shadow-[0_0_14px_rgba(251,191,36,0.55)]';
                        } else if (isPressed) {
                          keyClasses =
                            'bg-cyan-500/35 border-cyan-900 text-cyan-100 shadow-[0_0_12px_rgba(56,189,248,0.45)]';
                        }

                        return (
                          <motion.div
                            key={key.code}
                            style={{ flex: key.width ?? 1 }}
                            animate={{
                              y: isPressed ? 2.5 : 0,
                            }}
                            transition={{ type: 'spring', stiffness: 700, damping: 32 }}
                            className={`relative h-7 sm:h-8 rounded-md border border-b-[3px] flex items-center justify-center font-mono text-[10px] sm:text-[11px] leading-none transition-colors ${keyClasses}`}
                          >
                            {(isTarget || isModTarget) && !isPressed && (
                              <span
                                className={`pointer-events-none absolute inset-0 rounded-md ring-2 ${
                                  isTarget ? 'ring-cyan-300/75' : 'ring-amber-300/75'
                                } animate-pulse`}
                              />
                            )}
                            <span className="truncate px-0.5">{label}</span>
                          </motion.div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
