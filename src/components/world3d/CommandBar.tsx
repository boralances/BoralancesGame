'use client';

import React from 'react';
import { ChevronDown, Repeat, Wand2 } from 'lucide-react';
import type { WorldAction } from '@/data/world3dLevels';
import { CORE_COMMANDS, HELPER_COMMANDS, commandTone, findHelpers } from '@/engines/world3d/commands';

interface CommandBarProps {
  disabled?: boolean;
  helpersOpen: boolean;
  onHelpersOpen: (open: boolean) => void;
  search: string;
  onSearch: (text: string) => void;
  onAdd: (type: WorldAction) => void;
  /** Code modes offer a ready-made loop as well. */
  onAddLoop?: () => void;
}

/** The one place to add commands, in every mode: core moves up front, everything else in a drawer. */
export function CommandBar({ disabled, helpersOpen, onHelpersOpen, search, onSearch, onAdd, onAddLoop }: CommandBarProps) {
  const found = helpersOpen ? findHelpers(search) : [];
  return (
    <section aria-label="Commands" className="shrink-0 space-y-2">
      <div className="grid grid-cols-5 gap-1.5">
        {CORE_COMMANDS.map(({ type, label, help, icon: Icon }) => (
          <button
            key={type}
            type="button"
            data-guide={'cmd-' + type}
            title={help}
            disabled={disabled}
            onClick={() => onAdd(type)}
            className={`min-w-0 min-h-12 rounded-xl border px-1 py-1.5 text-[11px] sm:text-xs font-bold leading-tight flex flex-col items-center justify-center gap-1 transition disabled:opacity-50 ${commandTone(type)}`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <button
          type="button"
          data-guide="helpers"
          aria-expanded={helpersOpen}
          onClick={() => onHelpersOpen(!helpersOpen)}
          className="flex-1 min-h-9 rounded-xl border border-teal-300/30 bg-teal-950/40 px-3 text-xs font-bold text-teal-100 flex items-center gap-2 hover:bg-teal-900/50"
        >
          <Wand2 className="w-3.5 h-3.5" aria-hidden="true" /> Smart helpers
          <span className="font-mono font-normal text-teal-200">{HELPER_COMMANDS.length}</span>
          <ChevronDown className={`ml-auto w-4 h-4 transition-transform ${helpersOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {onAddLoop && (
          <button type="button" disabled={disabled} onClick={onAddLoop} className="studio-tool flex items-center gap-1.5 disabled:opacity-50">
            <Repeat className="w-3.5 h-3.5" aria-hidden="true" /> Add loop
          </button>
        )}
      </div>
      {helpersOpen && (
        <div className="rounded-xl border border-teal-300/25 bg-slate-950/50 p-2 space-y-2">
          <input
            type="search"
            data-guide="filter"
            aria-label="Search smart helpers"
            placeholder="Search helpers"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-400"
          />
          {found.length ? (
            <ul className="grid sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto">
              {found.map(({ type, label, help }) => (
                <li key={type}>
                  <button
                    type="button"
                    data-guide={'cmd-' + type}
                    disabled={disabled}
                    onClick={() => onAdd(type)}
                    className="w-full h-full rounded-lg bg-slate-900 px-2.5 py-2 text-left text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                  >
                    <strong className="block text-cyan-200">{label}</strong>
                    {help}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-1 py-2 text-xs text-slate-300">No helper matches that search.</p>
          )}
        </div>
      )}
    </section>
  );
}
