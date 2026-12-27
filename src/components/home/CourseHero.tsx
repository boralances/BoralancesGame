import { FlaskConical, Play } from 'lucide-react';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Meter } from '@/components/ui/Progress';

interface CourseHeroProps {
  name: string;
  tagline: string;
  /** What the main button opens. */
  next: string;
  done: number;
  total: number;
  unit: string;
  href: string;
  action: string;
  practice: { href: string; label: string };
}

/** The chosen course with the one main action of the dashboard. */
export function CourseHero({ name, tagline, next, done, total, unit, href, action, practice }: CourseHeroProps) {
  return (
    <section className="course-cover" aria-label={name}>
      <svg aria-hidden="true" viewBox="0 0 240 230">
        <g fill="none" stroke="currentColor" opacity=".28">
          <ellipse cx="120" cy="115" rx="118" ry="53" transform="rotate(-32 120 115)" />
          <circle cx="120" cy="115" r="100" strokeDasharray="2 6" />
        </g>
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(120 ${139 - i * 34})`} stroke="currentColor" strokeLinejoin="round">
            <path d="M-68 0 0 36 68 0V22L0 58 -68 22Z" fill="var(--surface-well)" />
            <path d="M-68 0 0 36V58L-68 22Z" fill="currentColor" opacity=".42" />
            <path d="M-68 0 0 -36 68 0 0 36Z" fill="currentColor" fillOpacity={i === 2 ? 0.95 : 0.3} />
          </g>
        ))}
      </svg>
      <div>
        <h2 className="ui-display">{name}</h2>
        <p className="ui-body mt-1.5 max-w-[56ch]">{tagline}</p>
        <div className="mt-5 flex max-w-md items-center gap-3">
          <Meter label="Course progress" value={done} max={total} />
          <span className="ui-micro shrink-0 text-ink-2">{done.toLocaleString('en-US')} / {total.toLocaleString('en-US')} {unit}</span>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <ButtonLink href={href} variant="primary" size="lg" className="max-sm:w-full" icon={<Play fill="currentColor" />}>{action}</ButtonLink>
          <ButtonLink href={practice.href} size="lg" variant="ghost" className="max-sm:w-full" icon={<FlaskConical />}>{practice.label}</ButtonLink>
        </div>
        <p className="mt-3 text-sm text-ink-2 max-sm:text-center">{next}</p>
      </div>
    </section>
  );
}
