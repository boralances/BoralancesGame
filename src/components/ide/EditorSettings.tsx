import { useRef, type CSSProperties, type ReactNode } from 'react';
import { AArrowDown, AArrowUp, Check, Settings2 } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { Popover } from '@/components/ui/Popover';

export interface EditorPrefs {
  fontSize: number;
  minimap: boolean;
  wrap: boolean;
  lineNumbers: boolean;
}
export const MIN_FONT = 11;
export const MAX_FONT = 24;

/** The Monaco options behind the settings. */
export const prefOptions = ({ fontSize, minimap, wrap, lineNumbers }: EditorPrefs) => ({
  fontSize,
  lineHeight: Math.round(fontSize * 1.6),
  minimap: { enabled: minimap },
  wordWrap: wrap ? ('on' as const) : ('off' as const),
  lineNumbers: lineNumbers ? ('on' as const) : ('off' as const),
});

export function SettingRow({ label, note, checked, disabled, onChange }: { label: string; note?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-10 w-full items-center gap-3 rounded-control px-2 text-left text-sm font-medium text-ink hover:bg-surface-2 disabled:opacity-50"
    >
      <span className="min-w-0 flex-1">
        {label}
        {note && <span className="block text-xs font-normal text-ink-3">{note}</span>}
      </span>
      <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-md border ${checked ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong bg-well'}`}>
        {checked && <Check className="size-3.5" strokeWidth={3} />}
      </span>
    </button>
  );
}

interface EditorSettingsProps {
  prefs: EditorPrefs;
  minFont?: number;
  maxFont?: number;
  onChange: (change: Partial<EditorPrefs>) => void;
  children?: ReactNode;
}

export function EditorSettings({ prefs, minFont = MIN_FONT, maxFont = MAX_FONT, onChange, children }: EditorSettingsProps) {
  const { fontSize, minimap, wrap, lineNumbers } = prefs;
  const place = useRef<HTMLSpanElement>(null);
  return (
    <span ref={place} className="inline-flex">
    <Popover label="Editor settings" icon={<Settings2 aria-hidden="true" />} width={272}>
      {/* The panel is drawn in the body, outside the course colour and, in the one-file IDE, outside the studio font. */}
      {() => <div className="font-sans" style={{ '--accent': place.current && getComputedStyle(place.current).getPropertyValue('--accent') } as CSSProperties}>
        <div className="flex items-center justify-between gap-3 px-2 pb-1">
          <span className="text-sm font-medium text-ink">Font size</span>
          <span className="flex items-center gap-1">
            <IconButton label="Decrease font size" outline side="top" disabled={fontSize <= minFont} onClick={() => onChange({ fontSize: fontSize - 1 })}>
              <AArrowDown aria-hidden="true" />
            </IconButton>
            <output aria-label="Font size" className="ui-num w-12 text-center text-[13px] text-ink">{fontSize}px</output>
            <IconButton label="Increase font size" outline side="end" disabled={fontSize >= maxFont} onClick={() => onChange({ fontSize: fontSize + 1 })}>
              <AArrowUp aria-hidden="true" />
            </IconButton>
          </span>
        </div>
        <SettingRow label="Minimap" checked={minimap} onChange={(on) => onChange({ minimap: on })} />
        <SettingRow label="Word wrap" checked={wrap} onChange={(on) => onChange({ wrap: on })} />
        <SettingRow label="Line numbers" checked={lineNumbers} onChange={(on) => onChange({ lineNumbers: on })} />
        {children}
        <p className="px-2 pt-2 text-xs text-ink-3">
          <kbd>Ctrl+M</kbd> (<kbd>Ctrl+Shift+M</kbd> on a Mac): Tab moves focus instead of indenting. Press it again to switch back.
        </p>
      </div>}
    </Popover>
    </span>
  );
}
