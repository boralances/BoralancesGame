import { useState, type Ref } from 'react';
import { Maximize, Monitor, RotateCw, Smartphone, Tablet, Terminal, TriangleAlert } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { useSize } from './useIdeLayout';

type Preset = 'fluid' | 'desktop' | 'tablet' | 'mobile';
const PRESETS: { id: Preset; label: string; width: number | null; Icon: typeof Monitor }[] = [
  { id: 'fluid', label: 'Fluid', width: null, Icon: Maximize },
  { id: 'desktop', label: 'Desktop 1024', width: 1024, Icon: Monitor },
  { id: 'tablet', label: 'Tablet 768', width: 768, Icon: Tablet },
  { id: 'mobile', label: 'Mobile 375', width: 375, Icon: Smartphone },
];

interface LivePreviewProps {
  /** Null before the first run. */
  preview: { html: string; start: number } | null;
  frame: Ref<HTMLIFrameElement>;
  page: string;
  logs: number;
  errors: number;
  onReload: () => void;
  onConsole: () => void;
}

/** The page of the last run in a small browser window. A preset wider than the pane is scaled down to fit. */
export function LivePreview({ preview, frame, page, logs, errors, onReload, onConsole }: LivePreviewProps) {
  const [preset, setPreset] = useState<Preset>('fluid');
  const [area, size] = useSize<HTMLDivElement>();
  const wanted = PRESETS.find((item) => item.id === preset)!.width;
  const width = wanted ?? size.width;
  const scale = width > size.width && size.width ? size.width / width : 1;
  const height = size.height / scale;
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-line-subtle bg-surface-1 px-2 py-1.5">
        <IconButton label="Reload Preview" side="right" disabled={!preview} onClick={onReload}><RotateCw aria-hidden="true" /></IconButton>
        <p className="ui-well flex min-h-[34px] min-w-0 flex-1 basis-24 @max-md:hidden items-center gap-2 px-3 font-mono text-xs text-ink-2">
          <span className="truncate">{page}</span>
          {preview && size.width > 0 && <span data-viewport className="ml-auto shrink-0 text-ink-3 tabular-nums">{Math.round(width)} × {Math.round(height)}{scale < 1 && ` at ${Math.round(scale * 100)}%`}</span>}
        </p>
        <SegmentedTabs
          kind="filter"
          className="@max-md:mr-auto"
          label="Viewport"
          value={preset}
          onChange={setPreset}
          items={PRESETS.map(({ id, label, Icon }) => ({ id, title: label, icon: <Icon aria-hidden="true" />, label: <span className="@max-2xl:sr-only">{label}</span> }))}
        />
        <button type="button" className="ui-badge min-h-[34px] hover:border-line-strong" data-tone={errors ? 'bad' : undefined} aria-label={`Open the console: ${count(logs, 'log')}, ${count(errors, 'error')}`} onClick={onConsole}>
          {errors ? <TriangleAlert aria-hidden="true" /> : <Terminal aria-hidden="true" />}
          {errors ? count(errors, 'error') : count(logs, 'log')}
          {errors > 0 && logs > 0 && <span className="@max-md:hidden">· {count(logs, 'log')}</span>}
        </button>
      </div>
      <div ref={area} className="min-h-0 flex-1 overflow-hidden bg-well">
        {preview ? (
          <div className="mx-auto h-full overflow-hidden" style={{ width: width * scale || '100%' }}>
            <iframe
              ref={frame}
              key={preview.start}
              title="KeyCraft Live Web Preview"
              sandbox="allow-scripts"
              srcDoc={preview.html}
              className="block origin-top-left border-0 bg-canvas"
              style={{ width: wanted ?? '100%', height: size.height ? height : '100%', transform: scale < 1 ? `scale(${scale})` : undefined }}
            />
          </div>
        ) : (
          <div className="ui-empty h-full overflow-auto">
            <Monitor aria-hidden="true" />
            <strong>Your preview will appear here</strong>
            <p>Run your project to see the page.</p>
          </div>
        )}
      </div>
    </div>
  );
}
