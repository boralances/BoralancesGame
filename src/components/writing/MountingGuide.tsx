import React from 'react';

/**
 * How to place the phone. Inline styles with fallback colours, because the standalone phone page has no Tailwind and no tokens.
 */
const STEPS = [
  { title: 'Prop the phone above the keyboard', body: 'A lamp arm or a stack of books works. The camera looks straight down from about 40 cm.' },
  { title: 'Fit the whole keyboard', body: 'Number row at the top. Both hands and wrists stay in the picture.' },
  { title: 'Mark four keys', body: 'Tap Q, P, Z and the tenth key of the Z row in the video. The key outlines should sit on your keys.' },
];
const LINE = 'var(--ink-3, #94a3b8)';
const ACCENT = 'var(--accent, #5eead4)';
const KEY = 'var(--surface-3, #334155)';
const WELL = 'var(--surface-well, #0f172a)';
const MARK = 'var(--warn, #fbbf24)';
const line = { fill: 'none', stroke: LINE, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function Mount() {
  return <>
    <path {...line} d="M22 96V22q0-8 8-8h32" />
    <path {...line} d="M10 96h24" />
    <rect x="50" y="14" width="50" height="8" rx="3" fill={ACCENT} />
    <circle cx="75" cy="24" r="2.5" fill={WELL} stroke={ACCENT} />
    <path d="M75 27 42 84h66Z" fill={ACCENT} opacity=".16" />
    <rect x="42" y="84" width="66" height="10" rx="3" fill={KEY} stroke={LINE} />
    <path {...line} strokeDasharray="3 4" d="M116 24v58" />
    <text x="122" y="57" fill="var(--ink-2, #cbd5e1)" fontSize="11">40 cm</text>
  </>;
}

function Frame() {
  return <>
    <rect x="16" y="12" width="128" height="84" rx="10" fill={WELL} stroke={ACCENT} strokeWidth="2" />
    {[0, 1, 2, 3].map((row) => Array.from({ length: 10 - (row > 2 ? 1 : 0) }, (_, i) => (
      <rect key={`${row}-${i}`} x={30 + i * 10 + row * 2.5} y={24 + row * 11} width="8.5" height="9" rx="2" fill={KEY} />
    )))}
    <path d="M36 90q2-20 14-24l14-2q4 14-2 26ZM124 90q-2-20-14-24l-14-2q-4 14 2 26Z" fill="#f5c9a8" opacity=".85" />
  </>;
}

function Corners() {
  const marks = [['Q', 32, 28], ['P', 128, 28], ['Z', 40, 82], ['/', 136, 82]] as const;
  return <>
    <path d="M32 28h96l8 54H40Z" fill={MARK} opacity=".14" />
    <path d="M32 28h96l8 54H40Z" fill="none" stroke={MARK} strokeWidth="2" />
    {marks.map(([key, x, y]) => <g key={key}>
      <circle cx={x} cy={y} r="10" fill={MARK} />
      <text x={x} y={y + 4} textAnchor="middle" fill={WELL} fontSize="12" fontWeight="700">{key}</text>
    </g>)}
  </>;
}

export function MountingGuide({ t = (text) => text }: { t?: (text: string) => string }) {
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))' }}>
      {STEPS.map(({ title, body }, i) => (
        <li key={title} style={{ background: 'var(--surface-1, #132033)', border: '1px solid var(--border-subtle, #2c415c)', borderRadius: 16, padding: 16 }}>
          <svg viewBox="0 0 160 108" aria-hidden="true" style={{ display: 'block', width: '100%', maxWidth: 220, height: 'auto', margin: '0 auto 8px' }}>
            {[<Mount key="m" />, <Frame key="f" />, <Corners key="c" />][i]}
          </svg>
          <strong style={{ color: 'var(--ink, #f1f5f9)' }}>{i + 1}. {t(title)}</strong>
          <p style={{ margin: '4px 0 0', fontSize: 14, lineHeight: 1.5, color: 'var(--ink-2, #cbd5e1)' }}>{t(body)}</p>
        </li>
      ))}
    </ol>
  );
}
