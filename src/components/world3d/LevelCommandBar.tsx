'use client';

import { useState } from 'react';
import { Compass, Footprints, RotateCcw, Sparkles } from 'lucide-react';
import type { WorldAction } from '@/data/world3dLevels';
import { CORE_COMMANDS, HELPER_COMMANDS, commandTone, commandLabel } from '@/engines/world3d/commands';

interface LevelCommandBarProps {
  disabled?: boolean;
  plan: WorldAction[];
  actions: WorldAction[];
  onAdd: (type: WorldAction) => void;
  onRepeat?: (type: WorldAction) => void;
}

const catalog = [...HELPER_COMMANDS.filter(c => c.type === 'survey'), ...CORE_COMMANDS, ...HELPER_COMMANDS.filter(c => c.type !== 'survey')];

export function LevelCommandBar({ disabled, plan, actions, onAdd, onRepeat }: LevelCommandBarProps) {
  const [tips, showTips] = useState(false);
  const needed = new Set(plan);
  const pair = plan.find((action, i) => action === plan[i+1]);
  return (
    <section id="level-commands" tabIndex={-1} aria-label="Commands" className="quest-commands shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h3 className="font-semibold">Level commands</h3>
        <button type="button" className="text-teal-200 px-2 py-1" aria-pressed={tips}
          onClick={() => showTips(!tips)}>{tips ? 'Hide tips' : 'Show tips'}</button>
      </div>
      <div className="quest-keys">
        {catalog.filter(c => needed.has(c.type)).map(({type,label,help}) => {
          const Icon = CORE_COMMANDS.find(c=>c.type===type)?.icon ??
            ({survey:Compass, traverse:Footprints, turnAround:RotateCcw} as Partial<Record<WorldAction, typeof Compass>>)[type] ?? Sparkles;
          const count = actions.filter(a => a === type).length;
          return (
            <button key={type} type="button" data-guide={'cmd-' + type} title={help}
              disabled={disabled} onClick={() => onAdd(type)}
              className={'rounded-xl border text-left disabled:opacity-50 ' + commandTone(type)}>
              <span className="flex items-center gap-2 font-semibold">
                <Icon size={17} className="shrink-0" aria-hidden/>
                {label}
                {count > 0 && <span className="ml-auto font-mono text-xs" aria-label={count+' in program'}>×{count}</span>}
              </span>
              {tips && <span className="block text-sm mt-1">{help}</span>}
            </button>
          );
        })}
      </div>
      {pair && onRepeat && <button type="button" disabled={disabled} className="mt-2 text-sky-200 py-1"
        onClick={()=>onRepeat(pair)}>+ Insert {commandLabel(pair).toLowerCase()} twice</button>}
    </section>
  );
}
