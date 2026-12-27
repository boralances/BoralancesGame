'use client';

import { ArrowDown, ArrowUp } from 'lucide-react';
import { Panel } from '@/components/portfolio/Panel';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { getTrackMeta } from '@/data/lessons';
import type { TrackId } from '@/store/useGameStore';
import { useProfile } from './controls';

const PRESETS: { name: string; detail: string; order: TrackId[] }[] = [
  { name: 'Game developer', detail: 'Blender, UE5, VS Code, writing', order: ['blender', 'blueprints', 'coding', 'writing'] },
  { name: 'Indie storyteller', detail: 'Writing, Blender, UE5, VS Code', order: ['writing', 'blender', 'blueprints', 'coding'] },
  { name: 'Software engineer', detail: 'VS Code, writing, UE5, Blender', order: ['coding', 'writing', 'blueprints', 'blender'] },
  { name: '3D and world artist', detail: 'Blender, writing, UE5, VS Code', order: ['blender', 'writing', 'blueprints', 'coding'] },
];

export function PathTab() {
  const s = useProfile();
  const active = PRESETS.find(({ order }) => order.every((id, i) => s.learningOrder[i] === id && s.enabledTracks.includes(id)));

  return (
    <div className="grid gap-4 lg:grid-cols-12 items-start">
      <Panel title="Course order" description="Courses follow this order on your dashboard. At least one course stays in your path." className="lg:col-span-8">
        <ol className="divide-y divide-line-subtle -my-2">
          {s.learningOrder.map((id, i) => {
            const meta = getTrackMeta(id);
            const enabled = s.enabledTracks.includes(id);
            return (
              <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
                <span className="ui-inset ui-num grid size-9 shrink-0 place-items-center text-sm font-semibold text-ink-2">{i + 1}</span>
                <div className="min-w-0 flex-1 basis-56">
                  <h3 className={`text-[15px] font-bold ${enabled ? 'text-ink' : 'text-ink-3'}`}>{meta.name}</h3>
                  <p className="text-[13px] leading-5 text-ink-3">{meta.tagline}</p>
                </div>
                <div className="flex items-center gap-2">
                  <IconButton outline label={`Move ${meta.name} up`} side="top" className="max-sm:size-10" disabled={i === 0} onClick={() => s.moveTrackOrder(id, 'up')}><ArrowUp /></IconButton>
                  <IconButton outline label={`Move ${meta.name} down`} side="top" className="max-sm:size-10" disabled={i === s.learningOrder.length - 1} onClick={() => s.moveTrackOrder(id, 'down')}><ArrowDown /></IconButton>
                  <Button className="w-24 max-sm:min-h-10" aria-pressed={enabled} disabled={enabled && s.enabledTracks.length === 1} onClick={() => s.toggleTrackEnabled(id)}>
                    {enabled ? 'In my path' : 'Paused'}
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      </Panel>
      <Panel title="Presets" description="Set the order in one click and switch every course on." className="lg:col-span-4">
        <div role="group" aria-label="Presets" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {PRESETS.map((preset) => (
            <button key={preset.name} type="button" aria-pressed={preset === active} onClick={() => s.applyRoadmapPreset(preset.order, preset.order)} className="ui-card !rounded-control px-4 py-3 text-left">
              <span className="block text-sm font-semibold text-ink">{preset.name}</span>
              <span className="mt-0.5 block text-[13px] text-ink-3">{preset.detail}</span>
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );
}
