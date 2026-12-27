'use client';

import { useState } from 'react';
import { Repeat } from 'lucide-react';
import type { WorldAction } from '@/data/world3dLevels';
import { Button } from '@/components/ui/Button';
import { CORE_COMMANDS, HELPER_COMMANDS, commandLabel } from '@/engines/world3d/commands';
import { CommandButton } from './CommandButton';

interface LevelCommandBarProps {
  disabled?: boolean;
  plan: WorldAction[];
  actions: WorldAction[];
  onAdd: (type: WorldAction) => void;
  onRepeat?: (type: WorldAction) => void;
}

const catalog = [...HELPER_COMMANDS.filter((c) => c.type === 'survey'), ...CORE_COMMANDS, ...HELPER_COMMANDS.filter((c) => c.type !== 'survey')];

/** The commands this level needs, and how often the program uses each one. */
export function LevelCommandBar({ disabled, plan, actions, onAdd, onRepeat }: LevelCommandBarProps) {
  const [tips, showTips] = useState(false);
  const needed = new Set(plan);
  const pair = plan.find((action, i) => action === plan[i + 1]);
  return (
    <section id="level-commands" tabIndex={-1} aria-label="Commands" className="shrink-0 space-y-2 outline-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="ui-eyebrow">Level commands</h3>
        <span className="flex gap-1">
          {pair && onRepeat && (
            <Button variant="ghost" size="sm" disabled={disabled} icon={<Repeat aria-hidden="true" />} onClick={() => onRepeat(pair)}>
              Insert {commandLabel(pair).toLowerCase()} twice
            </Button>
          )}
          <Button variant="ghost" size="sm" aria-pressed={tips} onClick={() => showTips(!tips)}>{tips ? 'Hide tips' : 'Show tips'}</Button>
        </span>
      </div>
      <div className="quest-keys">
        {catalog.filter((c) => needed.has(c.type)).map((command) => (
          <CommandButton key={command.type} command={command} tip={tips} used={actions.filter((a) => a === command.type).length} disabled={disabled} onAdd={onAdd} />
        ))}
      </div>
    </section>
  );
}
