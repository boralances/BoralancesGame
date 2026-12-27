'use client';

import React from 'react';
import { keyboardRows } from '@/components/keyboard/keyboardLayout';
import type { KeyboardLayoutId } from '@/lib/keyboardLayouts';
import { useLabels } from '@/lib/i18n';
import type { FingerId, FingerMapping } from '@/data/writingCurriculum';

interface FingerHandsGuideProps {
  nextChar: string | null;
  mapping: FingerMapping | null;
  pressedCode: string | null;
  errorCode: string | null;
  layout: KeyboardLayoutId;
}

function HandSvg({
  side,
  activeFinger,
}: {
  side: 'left' | 'right';
  activeFinger: FingerId | null;
}) {
  const isActive = (f: FingerId) => activeFinger === f;
  const fillFor = (f: FingerId) => (isActive(f) ? '#38bdf8' : 'rgba(148, 163, 184, 0.28)');
  const strokeFor = (f: FingerId) => (isActive(f) ? '#7dd3fc' : 'rgba(255, 255, 255, 0.14)');

  const pinky: FingerId = side === 'left' ? 'left-pinky' : 'right-pinky';
  const ring: FingerId = side === 'left' ? 'left-ring' : 'right-ring';
  const middle: FingerId = side === 'left' ? 'left-middle' : 'right-middle';
  const index: FingerId = side === 'left' ? 'left-index' : 'right-index';

  return (
    <svg
      viewBox="0 0 130 140"
      className={`w-24 h-28 sm:w-28 sm:h-32 shrink-0 select-none ${
        side === 'right' ? 'scale-x-[-1]' : ''
      }`}
      aria-label={`${side} hand finger guide`}
    >
      {/* Palm */}
      <rect
        x="26"
        y="68"
        width="74"
        height="58"
        rx="24"
        fill="rgba(148, 163, 184, 0.22)"
        stroke="rgba(255, 255, 255, 0.12)"
        strokeWidth="1.5"
      />
      {/* Pinky */}
      <rect
        x="22"
        y="34"
        width="16"
        height="48"
        rx="8"
        fill={fillFor(pinky)}
        stroke={strokeFor(pinky)}
        strokeWidth="1.5"
      />
      {/* Ring */}
      <rect
        x="42"
        y="18"
        width="17"
        height="60"
        rx="8.5"
        fill={fillFor(ring)}
        stroke={strokeFor(ring)}
        strokeWidth="1.5"
      />
      {/* Middle */}
      <rect
        x="63"
        y="12"
        width="17"
        height="66"
        rx="8.5"
        fill={fillFor(middle)}
        stroke={strokeFor(middle)}
        strokeWidth="1.5"
      />
      {/* Index */}
      <rect
        x="84"
        y="22"
        width="17"
        height="58"
        rx="8.5"
        fill={fillFor(index)}
        stroke={strokeFor(index)}
        strokeWidth="1.5"
      />
      {/* Thumb */}
      <rect
        x="98"
        y="74"
        width="16"
        height="42"
        rx="8"
        transform="rotate(32 106 95)"
        fill={fillFor('thumb')}
        stroke={strokeFor('thumb')}
        strokeWidth="1.5"
      />
      {/* Fingertip pulse dot on active finger */}
      {isActive(pinky) && <circle cx="30" cy="42" r="5" fill="#e0f2fe" />}
      {isActive(ring) && <circle cx="50.5" cy="26" r="5" fill="#e0f2fe" />}
      {isActive(middle) && <circle cx="71.5" cy="20" r="5" fill="#e0f2fe" />}
      {isActive(index) && <circle cx="92.5" cy="30" r="5" fill="#e0f2fe" />}
      {isActive('thumb') && <circle cx="111" cy="82" r="5" fill="#e0f2fe" />}
    </svg>
  );
}

export function FingerHandsGuide({
  nextChar,
  mapping,
  pressedCode,
  errorCode,
  layout,
}: FingerHandsGuideProps) {
  const { t } = useLabels();
  // Show rows 1..5 (number row through spacebar) for clean touch-typing focus
  const rows = keyboardRows(layout).slice(1);
  const targetCode = mapping?.keyCode ?? null;
  const needsShift = Boolean(mapping?.needsShift);
  const needsAltGr = Boolean(mapping?.needsAltGr);

  return (
    <div className="liquid-glass rounded-3xl p-3 sm:p-4 space-y-2.5">
      <div className="flex items-center justify-center gap-3 sm:gap-5">
        {/* Left Hand SVG */}
        <div className="hidden md:flex flex-col items-center">
          <HandSvg side="left" activeFinger={mapping?.finger ?? null} />
        </div>

        {/* Visual Touch-Typing Keyboard */}
        <div className="flex-1 max-w-2xl space-y-1">
          {rows.map((row, rIdx) => (
            <div key={rIdx} className="flex gap-1 w-full">
              {row.map((key) => {
                const isTarget = key.code === targetCode;
                const isShiftTarget =
                  (needsShift && (key.code === 'ShiftLeft' || key.code === 'ShiftRight')) ||
                  (needsAltGr && key.code === 'AltRight');
                const isPressed = key.code === pressedCode;
                const isErr = key.code === errorCode;
                const isHomeAnchor = key.code === 'KeyF' || key.code === 'KeyJ';

                let cls = 'bg-slate-800/85 border-slate-950 text-slate-200';
                if (isErr) {
                  cls = 'bg-rose-500/85 border-rose-900 text-white animate-micro-shake';
                } else if (isTarget) {
                  cls =
                    'bg-gradient-to-b from-sky-400 to-cyan-500 border-cyan-900 text-slate-950 font-extrabold shadow-[0_0_16px_rgba(56,189,248,0.75)]';
                } else if (isShiftTarget) {
                  cls =
                    'bg-gradient-to-b from-amber-400 to-orange-500 border-orange-900 text-slate-950 font-extrabold';
                } else if (isPressed) {
                  cls = 'bg-cyan-500/35 border-cyan-900 text-cyan-100';
                }

                return (
                  <div
                    key={key.code}
                    style={{ flex: key.width ?? 1 }}
                    className={`relative h-8 sm:h-9 rounded-lg border border-b-[3px] flex items-center justify-center font-mono text-[11px] sm:text-xs transition-colors ${cls}`}
                  >
                    <span className="truncate px-0.5">{key.code === 'AltRight' && layout === 'turkish-q' ? 'AltGr' : key.winLabel}</span>
                    {key.shiftLabel && <span className="hidden sm:block absolute top-0.5 left-1 text-[8px] leading-none opacity-70">{key.shiftLabel}</span>}
                    {key.altGrLabel && <span className="hidden sm:block absolute bottom-0.5 right-1 text-[8px] leading-none opacity-70">{key.altGrLabel}</span>}
                    {isHomeAnchor && (
                      <span className="absolute bottom-1 w-2.5 h-[2px] rounded-full bg-current opacity-70" />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Right Hand SVG */}
        <div className="hidden md:flex flex-col items-center">
          <HandSvg side="right" activeFinger={mapping?.finger ?? null} />
        </div>
      </div>

      {/* Live Finger Caption */}
      <div className="text-center text-xs font-mono font-bold text-cyan-200">
        {nextChar && mapping ? (
          <span>
            <kbd className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-100 mr-2">
              {nextChar === ' ' ? t('Space') : nextChar === '\n' ? 'Enter' : nextChar}
            </kbd>
            → {t(mapping.label)}
          </span>
        ) : (
          <span className="text-emerald-300">{t('Page complete. Press Enter for the next page.')}</span>
        )}
      </div>
    </div>
  );
}
