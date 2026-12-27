import Link from 'next/link';
import { QuickJumpButton } from '@/components/common/QuickJumpButton';
import { studioNavigation } from '@/data/navigation';

const PICKS = ['home', 'world3d', 'capstone', 'jobs'];

export default function NotFound() {
  const cards = studioNavigation('blender').flatMap((g) => g.items).filter((item) => PICKS.includes(item.id));
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-7 px-5 py-12 text-center">
      <svg viewBox="0 0 240 130" className="w-full max-w-xs" role="img" aria-label="A keycap missing from a keyboard row">
        <path d="M10 112h220l-14 12H24Z" fill="var(--surface-2)" />
        {[0, 1, 3].map((slot) => (
          <g key={slot} transform={`translate(${18 + slot * 53} 58)`}>
            <path d="M0 12 24 0l24 12v28L24 54 0 40Z" fill="#134e4a" />
            <path d="M0 12 24 24v30L0 40Z" fill="#0f766e" />
            <path d="M0 12 24 0l24 12-24 12Z" fill="#5eead4" />
          </g>
        ))}
        <path d="M124 70l24-12 24 12v28l-24 14-24-14Z" fill="none" stroke="var(--border-strong)" strokeWidth="2" strokeDasharray="6 5" />
        <path d="M130 24l22-14 24 10-21 15Z" fill="#fdba74" />
        <path d="M130 24l25 11 2 26-24-13Z" fill="#c2410c" />
        <path d="M176 20l-21 15 2 26 21-17Z" fill="#7c2d12" />
      </svg>
      <div>
        <h1 className="ui-display">Page not found</h1>
        <p className="ui-body mt-2">The link may be old, or the address may have a typo.</p>
      </div>
      <QuickJumpButton />
      <nav aria-label="Suggested pages" className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map((item) => (
          <Link key={item.id} href={item.href} className="ui-card flex min-h-24 flex-col items-center justify-center gap-2 p-4 text-sm font-semibold text-ink">
            <span className="text-ink-3">{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>
    </main>
  );
}
