import { Check, Sparkles, Zap } from 'lucide-react';
import { StudioIcon } from '@/components/icons/StudioIcons';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';

const STRIPES = 'repeating-linear-gradient(115deg, var(--accent) 0 22px, var(--surface-3) 22px 44px, var(--ok) 44px 66px, var(--surface-1) 66px 88px)';

/** A picture of the interface, drawn with the real component styles so it follows every setting. */
export function ThemePreview({ avatar, name, theme }: { avatar: string; name: string; theme: string }) {
  return (
    <div role="img" aria-label={`Preview of ${theme}: buttons, badges, surfaces and a glass panel`} className="ui-well p-4 sm:p-5">
      <div aria-hidden="true" className="grid gap-4 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="ui-card p-5 space-y-4">
          <div className="flex items-center gap-3">
            <span className="ui-inset grid place-items-center size-11 shrink-0"><StudioIcon name={avatar} size={24} /></span>
            <div className="min-w-0 flex-1">
              <p className="ui-eyebrow">{theme}</p>
              <p className="ui-title truncate">{name}</p>
            </div>
          </div>
          <span className="ui-meter"><span style={{ width: '64%' }} /></span>
          <div className="flex flex-wrap gap-2">
            <Badge tone="accent" icon={<Sparkles />}>Accent</Badge>
            <Badge tone="ok" icon={<Check />}>Passed</Badge>
            <Badge tone="warn" icon={<Zap />}>125 XP</Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className={buttonClass('primary')}>Primary</span>
            <span className={buttonClass('secondary')}>Secondary</span>
            <span className={buttonClass('ghost')}>Ghost</span>
          </div>
        </div>
        <div className="grid min-h-44 place-items-center overflow-hidden rounded-card border border-line-subtle p-5" style={{ background: STRIPES }}>
          <div className="ui-floating w-full max-w-60 p-4">
            <p className="text-sm font-semibold text-ink">Glass panel</p>
            <p className="mt-1 text-[13px] leading-5 text-ink-2">Menus and dialogs use this surface.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
