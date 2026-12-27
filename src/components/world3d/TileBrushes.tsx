'use client';

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCw } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { isStartTile, START_TILES } from '@/data/customQuest';
import type { Direction } from '@/data/world3dLevels';
import { FACING_NAMES } from '@/engines/world3d/questInfo';
import { TileArt } from './TileArt';

/** Stands for the Start tile in whichever direction the hero faces. */
export const START_BRUSH = 'start';

const GROUPS = [
  { title: 'Route', brushes: [{ tile: START_BRUSH, label: 'Start' }, { tile: 'G', label: 'Goal' }, { tile: '*', label: 'Gem' }] },
  { title: 'Ground', brushes: [{ tile: '.', label: 'Floor' }, { tile: 'W', label: 'Wall' }, { tile: ' ', label: 'Empty' }] },
  { title: 'Hazards', brushes: [{ tile: '~', label: 'Water' }, { tile: '_', label: 'Gap' }] },
  { title: 'Links', brushes: [{ tile: 'S', label: 'Switch' }, { tile: 'B', label: 'Bridge' }, { tile: 'A', label: 'Warp in' }, { tile: 'E', label: 'Warp out' }] },
];

export function tileName(tile: string): string {
  if (isStartTile(tile)) return 'Start';
  if (tile === 'P') return 'Path';
  return GROUPS.flatMap((g) => g.brushes).find((b) => b.tile === tile)?.label ?? 'Floor';
}

interface TileBrushesProps {
  brush: string;
  facing: Direction;
  onBrush: (tile: string) => void;
}

export function TileBrushes({ brush, facing, onBrush }: TileBrushesProps) {
  return (
    <div className="quest-brushes">
      {GROUPS.map(({ title, brushes }) => (
        <div key={title} role="group" aria-label={title}>
          <p className="ui-eyebrow mb-1.5">{title}</p>
          <div className="quest-brush-row">
            {brushes.map(({ tile, label }) => (
              <button key={tile} type="button" aria-pressed={tile === brush} onClick={() => onBrush(tile)} className="quest-brush">
                <TileArt tile={tile === START_BRUSH ? START_TILES[facing] : tile} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const ARROWS = [ArrowUp, ArrowRight, ArrowDown, ArrowLeft];

export function FacingControl({ facing, onChange }: { facing: Direction; onChange: (dir: Direction) => void }) {
  return (
    <div role="group" aria-label="Hero starts facing" className="flex items-center gap-1">
      <span className="mr-1 text-[13px] text-ink-2">Hero faces</span>
      {ARROWS.map((Icon, dir) => (
        <IconButton key={dir} label={FACING_NAMES[dir]} aria-pressed={facing === dir} onClick={() => onChange(dir as Direction)}>
          <Icon aria-hidden="true" />
        </IconButton>
      ))}
      <IconButton label="Turn right" onClick={() => onChange(((facing + 1) % 4) as Direction)}>
        <RotateCw aria-hidden="true" />
      </IconButton>
    </div>
  );
}
