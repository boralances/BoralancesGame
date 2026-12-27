'use client';

import { ChevronDown, WandSparkles } from 'lucide-react';
import type { WorldAction } from '@/data/world3dLevels';
import { SearchInput } from '@/components/ui/Field';
import { CORE_COMMANDS, HELPER_COMMANDS, findHelpers } from '@/engines/world3d/commands';
import { CommandButton } from './CommandButton';

interface CommandBarProps {
  disabled?: boolean;
  helpersOpen: boolean;
  onHelpersOpen: (open: boolean) => void;
  search: string;
  onSearch: (text: string) => void;
  onAdd: (type: WorldAction) => void;
}

/** Every command: the core moves up front, the helpers in a drawer. */
export function CommandBar({ disabled, helpersOpen, onHelpersOpen, search, onSearch, onAdd }: CommandBarProps) {
  const found = helpersOpen ? findHelpers(search) : [];
  return (
    <section aria-label="Commands" className="shrink-0 space-y-2">
      <div className="quest-keys">
        {CORE_COMMANDS.map((command) => <CommandButton key={command.type} command={command} disabled={disabled} onAdd={onAdd} />)}
        <button type="button" data-guide="helpers" aria-expanded={helpersOpen} onClick={() => onHelpersOpen(!helpersOpen)} className="quest-command">
          <span className="quest-command-icon"><WandSparkles aria-hidden="true" /></span>
          <span className="flex-1 font-semibold leading-tight">Smart helpers</span>
          <span className="ui-num text-xs text-ink-2">{HELPER_COMMANDS.length}</span>
          <ChevronDown className={`size-4 text-ink-3 transition-transform ${helpersOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </div>
      {helpersOpen && (
        <div className="space-y-2 pt-1">
          <SearchInput label="Search smart helpers" data-guide="filter" placeholder="Search helpers" value={search} onChange={(e) => onSearch(e.target.value)} className="flex!" />
          {found.length ? (
            <div className="quest-keys">
              {found.map((command) => <CommandButton key={command.type} command={command} tip disabled={disabled} onAdd={onAdd} />)}
            </div>
          ) : (
            <p className="ui-body py-2">No helper matches that search.</p>
          )}
        </div>
      )}
    </section>
  );
}
