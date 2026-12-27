'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, Keyboard, Mouse } from 'lucide-react';
import { keyboardRows, type KeyDef } from './keyboardLayout';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { OVERDRIVE_COMBO, playKeyClick } from '@/lib/audio';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { LayoutSelect } from './LayoutSelect';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { TouchKeys } from './TouchKeys';
import { blurOnClick } from '@/hooks/useShortcutGuard';

/** Centre of each key in key units, for stereo placement and the light that spreads from a hit. */
function keyPositions(rows: KeyDef[][]): Map<string, { x: number; row: number; pan: number }> {
  const positions = new Map<string, { x: number; row: number; pan: number }>();
  rows.forEach((row, rowIdx) => {
    const total = row.reduce((sum, key) => sum + (key.width ?? 1), 0);
    let x = 0;
    for (const key of row) {
      const width = key.width ?? 1;
      const centre = x + width / 2;
      positions.set(key.code, { x: centre, row: rowIdx, pan: (centre / total) * 2 - 1 });
      x += width;
    }
  });
  return positions;
}
const HIT_COLORS: Record<string, string> = { vaporwave: '232,121,249', carbon: '251,146,60', mint: '52,211,153' };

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
  const savedLayout = useGameStore((s) => s.keyboardLayout);
  const switchProfile = useGameStore((s) => s.switchProfile);
  const overdrive = useGameStore((s) => s.combo >= OVERDRIVE_COMBO) && hydrated;

  const safeOsMode = hydrated ? osMode : 'windows';
  const safeKeyboardTheme = hydrated ? keyboardTheme : 'midnight';
  const safeSwitchProfile = hydrated ? switchProfile : 'thock';
  const safeCollapsed = hydrated ? collapsed : false;
  const layout = hydrated ? savedLayout : 'ansi';
  const rows = useMemo(() => keyboardRows(layout), [layout]);
  const positions = useMemo(() => keyPositions(rows), [rows]);

  const [pressedCodes, setPressedCodes] = useState<Set<string>>(() => new Set());
  const [shakingCode, setShakingCode] = useState<string | null>(null);

  useEffect(() => {
    if (!wrongKeyCode || wrongPulseId === 0) return;
    setShakingCode(wrongKeyCode);
    const timer = setTimeout(() => setShakingCode(null), 360);
    return () => clearTimeout(timer);
  }, [wrongKeyCode, wrongPulseId]);

  const reducedMotion = useReducedMotion();
  const deck = useRef<HTMLDivElement>(null);
  const held = useRef(new Set<string>());

  useEffect(() => {
    /** Light spreads outward from the key. Animated on the elements, so React does not re-render for it. */
    const spreadLight = (code: string) => {
      const from = positions.get(code);
      if (!from || reducedMotion || !deck.current) return;
      const color = HIT_COLORS[safeKeyboardTheme] ?? '56,189,248';
      deck.current.querySelectorAll<HTMLElement>('[data-code]').forEach((el) => {
        const at = positions.get(el.dataset.code ?? '');
        if (!at) return;
        const distance = Math.hypot(at.x - from.x, at.row - from.row);
        if (distance > 3.2) return;
        const strength = (1 - distance / 3.6).toFixed(2);
        el.animate(
          [{ boxShadow: `0 0 14px 2px rgba(${color},${strength})` }, { boxShadow: `0 0 0 0 rgba(${color},0)` }],
          { duration: 320, delay: distance * 34, easing: 'ease-out' }
        );
      });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (held.current.has(code)) return;
      held.current.add(code);
      const isMod = /Shift|Control|Alt|Meta/.test(code) || code === 'Space' || code === 'Enter' || code === 'Tab';
      playKeyClick(soundEnabled, isMod, safeSwitchProfile, positions.get(code)?.pan ?? 0);
      spreadLight(code);
      setPressedCodes(new Set(held.current));
    };

    const onKeyUp = (e: KeyboardEvent) => {
      // macOS sends no keyup for letters released while Command is held.
      if (e.code.startsWith('Meta')) held.current.clear();
      else if (!held.current.delete(e.code)) return;
      setPressedCodes(new Set(held.current));
    };

    const onBlur = () => {
      held.current.clear();
      setPressedCodes(new Set());
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [soundEnabled, safeSwitchProfile, safeKeyboardTheme, reducedMotion, positions]);

  const targetSet = new Set(targetCodes);
  const modifierSet = new Set(modifierCodes);

  return (
    <div className="w-full shrink-0 select-none border-t border-line-subtle bg-surface-1 px-3 py-2">
      <div className="mx-auto max-w-5xl">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-ink-2">
            <Keyboard className="size-4 text-ink-3" aria-hidden="true" />
            <span>Keyboard</span>
            <span className="ui-micro hidden sm:inline">{safeOsMode === 'mac' ? 'macOS' : 'Win / Linux'}</span>
            <LayoutSelect />
          </div>

          <div className="flex items-center gap-2">
            {overdrive && <span className="kc-overdrive-label">5x OVERDRIVE</span>}
            {mouseAction && <Badge tone="info" icon={<Mouse aria-hidden="true" />}>{mouseAction}</Badge>}
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={!safeCollapsed}
              className="aria-expanded:border-transparent aria-expanded:bg-transparent aria-expanded:text-ink-2 max-md:hidden"
              icon={safeCollapsed ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
              onClick={(e) => {
                blurOnClick(e);
                toggleKeyboard();
              }}
            >
              {safeCollapsed ? 'Show keys' : 'Hide keys'}
            </Button>
          </div>
        </div>

        <div className="md:hidden">
          <TouchKeys targetCodes={targetCodes} modifierCodes={modifierCodes} osMode={safeOsMode} />
        </div>
        <AnimatePresence initial={false}>
          {!safeCollapsed && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="hidden overflow-hidden md:block"
              aria-hidden="true"
            >
              <div data-overdrive={overdrive || undefined} data-skin={safeKeyboardTheme} className="kc-deck key-deck">
                <div ref={deck} className="flex flex-col gap-1">
                  {rows.map((row, rowIdx) => (
                    <div key={rowIdx} className="flex w-full gap-1">
                      {row.map((key) => {
                        const isPressed =
                          pressedCodes.has(key.code) ||
                          (key.code === 'Digit1' && pressedCodes.has('Numpad1')) ||
                          (key.code === 'Digit3' && pressedCodes.has('Numpad3')) ||
                          (key.code === 'Digit7' && pressedCodes.has('Numpad7'));
                        const isWrong = shakingCode === key.code;
                        const state = isWrong ? 'wrong'
                          : targetSet.has(key.code) ? 'target'
                          : modifierSet.has(key.code) ? 'modifier'
                          : isPressed ? 'pressed'
                          : undefined;
                        return (
                          <div
                            key={key.code}
                            data-code={key.code}
                            data-pressed={isPressed}
                            data-state={state}
                            style={{ flex: `${key.width ?? 1} 1 0` }}
                            className={`kc-key key-cap ${isWrong ? 'animate-micro-shake' : ''}`}
                          >
                            {safeOsMode === 'mac' && key.macLabel ? key.macLabel : key.winLabel}
                          </div>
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
