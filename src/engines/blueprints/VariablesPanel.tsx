'use client';

import React, { useId, useState } from 'react';
import { Bug, Plus, X } from 'lucide-react';
import type { VariableType } from './wiring';

const NAME_PATTERN = /^[A-Za-z]\w{0,30}$/;

function nameProblem(name: string, variables: Record<string, VariableType>): string | null {
  if (!NAME_PATTERN.test(name)) return 'Start with a letter. Use up to 31 letters, digits or underscores.';
  if (Object.hasOwn(variables, name)) return `${name} already exists.`;
  return null;
}

export function VariablesPanel({ variables, busy, onAdd, onPlace, onDebug, onClose }: {
  variables: Record<string, VariableType>;
  busy: boolean;
  onAdd: (name: string, type: VariableType) => void;
  onPlace: (name: string, type: VariableType, setter: boolean) => void;
  onDebug: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<VariableType>('float');
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  return (
    <section
      id="blueprint-variables"
      aria-label="Variables and graph"
      className="absolute bottom-16 left-14 z-30 max-h-[60%] w-72 max-w-[calc(100%-4.5rem)] space-y-2 overflow-y-auto rounded-xl border border-slate-600 bg-slate-950 p-3 text-xs text-slate-100 shadow-xl"
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') onClose();
      }}
    >
      <header className="flex items-center justify-between font-bold">
        Variables
        <button type="button" aria-label="Close variables" onClick={onClose}>
          <X className="size-4" />
        </button>
      </header>
      <form
        className="space-y-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          const problem = nameProblem(name.trim(), variables);
          setError(problem);
          if (problem) return;
          onAdd(name.trim(), type);
          setName('');
        }}
      >
        <div className="flex gap-1.5">
          <input
            aria-label="Variable name"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            placeholder="Variable name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            className="min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-900 px-2 py-1.5 placeholder:text-slate-400"
          />
          <select
            aria-label="Variable type"
            className="rounded-lg border border-slate-600 bg-slate-800 px-1.5"
            value={type}
            onChange={(event) => setType(event.target.value as VariableType)}
          >
            <option value="float">Float</option>
            <option value="bool">Boolean</option>
            <option value="string">String</option>
          </select>
        </div>
        {error && (
          <p id={errorId} role="alert" className="text-rose-200">
            {error}
          </p>
        )}
        <button type="submit" className="studio-tool flex items-center gap-1">
          <Plus className="size-3.5" /> Variable
        </button>
      </form>
      {Object.entries(variables).map(([key, kind]) => (
        <div key={key} className="flex items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate">
            {key} · {kind}
          </span>
          {[false, true].map((setter) => (
            <button
              key={String(setter)}
              type="button"
              data-guide={setter ? 'set_var' : 'get_var'}
              aria-label={`Add ${setter ? 'Set' : 'Get'} ${key} node`}
              className="studio-tool !py-1"
              onClick={() => onPlace(key, kind, setter)}
            >
              {setter ? 'Set' : 'Get'}
            </button>
          ))}
        </div>
      ))}
      <button
        type="button"
        disabled={busy}
        className="studio-tool flex items-center gap-1.5 disabled:opacity-50"
        onClick={onDebug}
      >
        <Bug className="size-3.5" /> Debug step by step
      </button>
    </section>
  );
}
