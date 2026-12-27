'use client';

import React from 'react';
import { keyboardRows } from '@/components/keyboard/keyboardLayout';
import type { KeyboardLayoutId } from '@/lib/keyboardLayouts';
import type { FingerId, FingerMapping } from '@/data/writingCurriculum';

interface FingerHandsGuideProps {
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
  const fillFor = (f: FingerId) => (isActive(f) ? 'var(--accent)' : 'var(--surface-3)');
  const strokeFor = (f: FingerId) => (isActive(f) ? 'var(--accent)' : 'var(--border-strong)');

  const pinky: FingerId = side === 'left' ? 'left-pinky' : 'right-pinky';
  const ring: FingerId = side === 'left' ? 'left-ring' : 'right-ring';
  const middle: FingerId = side === 'left' ? 'left-middle' : 'right-middle';
  const index: FingerId = side === 'left' ? 'left-index' : 'right-index';

  return (
    <svg
      viewBox="0 0 130 140"
      className={`w-28 h-32 shrink-0 select-none ${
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
        fill="var(--surface-2)"
        stroke="var(--border-default)"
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
      {isActive(pinky) && <circle cx="30" cy="42" r="5" fill="var(--accent-ink)" />}
      {isActive(ring) && <circle cx="50.5" cy="26" r="5" fill="var(--accent-ink)" />}
      {isActive(middle) && <circle cx="71.5" cy="20" r="5" fill="var(--accent-ink)" />}
      {isActive(index) && <circle cx="92.5" cy="30" r="5" fill="var(--accent-ink)" />}
      {isActive('thumb') && <circle cx="111" cy="82" r="5" fill="var(--accent-ink)" />}
    </svg>
  );
}

export function FingerHandsGuide({
  mapping,
  pressedCode,
  errorCode,
  layout,
}: FingerHandsGuideProps) {
  // Show rows 1..5 (number row through spacebar) for clean touch-typing focus
  const rows = keyboardRows(layout).slice(1);
  const targetCode = mapping?.keyCode ?? null;
  const needsShift = Boolean(mapping?.needsShift);
  const needsAltGr = Boolean(mapping?.needsAltGr);

  return (
    <div className="ui-card flex items-center justify-center gap-6 p-2.5 sm:p-4">
      <div className="hidden lg:block">
        <HandSvg side="left" activeFinger={mapping?.finger ?? null} />
      </div>
      <div className="min-w-0 max-w-3xl flex-1 space-y-1">
        {rows.map((row, rIdx) => (
          <div key={rIdx} className="flex w-full gap-0.5 sm:gap-1">
            {row.map((key) => {
              const isShiftTarget =
                (needsShift && (key.code === 'ShiftLeft' || key.code === 'ShiftRight')) ||
                (needsAltGr && key.code === 'AltRight');
              const isErr = key.code === errorCode;
              const state = isErr ? 'wrong'
                : key.code === targetCode ? 'target'
                : isShiftTarget ? 'modifier'
                : key.code === pressedCode ? 'pressed'
                : undefined;
              return (
                <div
                  key={key.code}
                  data-state={state}
                  style={{ flex: `${key.width ?? 1} 1 0` }}
                  className={`key-cap transition-colors sm:h-10 ${isErr ? 'animate-micro-shake' : ''}`}
                >
                  {key.code === 'AltRight' && layout === 'turkish-q' ? 'AltGr' : key.winLabel}
                  {key.shiftLabel && <span className="key-legend left-1 top-1 hidden md:block">{key.shiftLabel}</span>}
                  {key.altGrLabel && <span className="key-legend bottom-1 right-1 hidden md:block">{key.altGrLabel}</span>}
                  {(key.code === 'KeyF' || key.code === 'KeyJ') && <span className="absolute bottom-1 h-0.5 w-2.5 rounded-full bg-current opacity-70" />}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="hidden lg:block">
        <HandSvg side="right" activeFinger={mapping?.finger ?? null} />
      </div>
    </div>
  );
}
