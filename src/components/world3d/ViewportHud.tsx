'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, Box, CloudMoon, Map as MapIcon, Moon, RotateCcw, Scan, Sun, SunDim, Video, Zap } from 'lucide-react';
import type { Direction, World3DLevel } from '@/data/world3dLevels';
import { Button } from '@/components/ui/Button';
import { Popover } from '@/components/ui/Popover';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { StudioIcon } from '@/components/icons/StudioIcons';
import { FACING_NAMES } from '@/engines/world3d/questInfo';
import { heading, sense } from '@/engines/world3d/skills';
import type { AtmosphereMood, CameraMode } from '@/engines/world3d/World3DViewport';
import { Minimap } from './Minimap';

export interface SceneLook {
  camera: CameraMode;
  mood: AtmosphereMood;
  skin: string;
}

const CAMERAS: Array<{ id: CameraMode; label: string; icon: ReactNode }> = [
  { id: 'iso', label: 'Iso', icon: <Box aria-hidden="true" /> },
  { id: 'follow', label: 'Follow', icon: <Video aria-hidden="true" /> },
  { id: 'top', label: 'Top', icon: <Scan aria-hidden="true" /> },
];
const MOODS: Array<{ id: AtmosphereMood; label: string; icon: ReactNode }> = [
  { id: 'sunny', label: 'Sunny', icon: <Sun aria-hidden="true" /> },
  { id: 'sunset', label: 'Sunset', icon: <SunDim aria-hidden="true" /> },
  { id: 'mystic', label: 'Mystic', icon: <Moon aria-hidden="true" /> },
  { id: 'neon', label: 'Cyber', icon: <Zap aria-hidden="true" /> },
];
const SKINS = [
  { id: '🦉', label: 'Owl' },
  { id: '🤖', label: 'Bot' },
  { id: '🐉', label: 'Dragon' },
  { id: '🐱‍🚀', label: 'Astro' },
  { id: '🧙‍♂️', label: 'Mage' },
];

interface ViewportHudProps {
  level: World3DLevel;
  x: number;
  z: number;
  dir: Direction;
  bridgeActive: boolean;
  collected: string[];
  trail: ReadonlySet<string>;
  /** The hero is reading the tiles around it. */
  looking: boolean;
  look: SceneLook;
  onLook: (change: Partial<SceneLook>) => void;
}

/** Everything drawn over the 3D view. It stays in the top corners, clear of the hero and of the scene's own tile note. */
export function ViewportHud({ level, x, z, dir, bridgeActive, collected, trail, looking, look, onLook }: ViewportHudProps) {
  const [mapOpen, setMapOpen] = useState(false);
  // Small screens start with the view clear.
  useEffect(() => setMapOpen(window.matchMedia('(min-width: 768px)').matches), []);

  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex items-start justify-between gap-2 *:pointer-events-auto">
      <div className="ui-floating overflow-hidden text-[13px]">
        <div className="flex items-center gap-2 pr-3">
          <button type="button" aria-label="Map" aria-expanded={mapOpen} aria-pressed={mapOpen} onClick={() => setMapOpen(!mapOpen)} className="ui-icon-btn rounded-none!">
            <MapIcon aria-hidden="true" />
          </button>
          <span className="flex items-center gap-1.5 whitespace-nowrap font-semibold text-ink">
            <span>Facing {FACING_NAMES[dir]}</span>
            <ArrowRight aria-hidden="true" className="size-3.5 text-accent-text transition-transform duration-200" style={{ transform: `rotate(${(dir - 1) * 90}deg)` }} />
          </span>
          <span className="ui-micro whitespace-nowrap max-sm:hidden" aria-label={`Column ${x}, row ${z}`}>{x}, {z}</span>
        </div>
        {mapOpen && <Minimap level={level} x={x} z={z} dir={dir} bridgeActive={bridgeActive} collected={collected} trail={trail} />}
        {looking && (
          <dl className="ui-micro grid grid-cols-2 gap-x-3 border-t border-line-subtle px-3 py-2">
            {['Ahead', 'Right', 'Behind', 'Left'].map((side, i) => {
              const view = sense(level, x, z, heading(dir, i), bridgeActive);
              return (
                <div key={side} className="flex justify-between gap-2">
                  <dt>{side}</dt>
                  <dd className={view.open ? 'text-ok' : 'text-warn'}>{view.tile}</dd>
                </div>
              );
            })}
          </dl>
        )}
      </div>

      <Popover
        label="View settings"
        text={<><span className="max-sm:hidden">{CAMERAS.find((c) => c.id === look.camera)!.label} · </span>{MOODS.find((m) => m.id === look.mood)!.label}</>}
        icon={<CloudMoon aria-hidden="true" />}
        width={320}
        className="quest-glass"
      >
        <div className="space-y-4">
          <Row title="Camera">
            <SegmentedTabs label="Camera" kind="filter" stretch items={CAMERAS} value={look.camera} onChange={(camera) => onLook({ camera })} />
          </Row>
          <Row title="Atmosphere">
            <SegmentedTabs label="Atmosphere" kind="filter" stretch className="quest-stacked" items={MOODS} value={look.mood} onChange={(mood) => onLook({ mood })} />
          </Row>
          <Row title="Hero">
            <SegmentedTabs
              label="Hero"
              kind="filter"
              stretch
              className="quest-stacked"
              items={SKINS.map((s) => ({ id: s.id, label: s.label, icon: <span aria-hidden="true"><StudioIcon name={s.id} size={20} /></span> }))}
              value={look.skin}
              onChange={(skin) => onLook({ skin })}
            />
          </Row>
          <Button variant="ghost" size="sm" className="w-full" icon={<RotateCcw aria-hidden="true" />} onClick={() => onLook({ camera: 'iso', mood: 'sunny' })}>Reset view</Button>
        </div>
      </Popover>
    </div>
  );
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="ui-eyebrow">{title}</p>
      {children}
    </div>
  );
}
