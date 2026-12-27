'use client';

import React, { useId, useState } from 'react';
import { Bug, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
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
      className="work-panel bottom-16 left-14 max-h-[60%] w-72 max-w-[calc(100%-4.5rem)] space-y-2.5"
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') onClose();
      }}
    >
      <header className="work-panel-head">
        Variables
        <IconButton label="Close variables" side="left" onClick={onClose}><X aria-hidden /></IconButton>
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
            className="ui-input min-h-[34px] min-w-0 flex-1 px-2.5 text-[13px]"
          />
          <Select
            label="Variable type"
            size="sm"
            className="w-26"
            value={type}
            onChange={(event) => setType(event.target.value as VariableType)}
          >
            <option value="float">Float</option>
            <option value="bool">Boolean</option>
            <option value="string">String</option>
          </Select>
        </div>
        {error && (
          <p id={errorId} role="alert" className="text-bad">
            {error}
          </p>
        )}
        <Button type="submit" size="sm" icon={<Plus aria-hidden />}>Variable</Button>
      </form>
      {Object.entries(variables).map(([key, kind]) => (
        <div key={key} className="flex items-center gap-1.5">
          <span className="min-w-0 flex-1 truncate text-ink">
            {key} · <span className="text-ink-3">{kind}</span>
          </span>
          {[false, true].map((setter) => (
            <Button
              key={String(setter)}
              size="sm"
              data-guide={setter ? 'set_var' : 'get_var'}
              aria-label={`Add ${setter ? 'Set' : 'Get'} ${key} node`}
              onClick={() => onPlace(key, kind, setter)}
            >
              {setter ? 'Set' : 'Get'}
            </Button>
          ))}
        </div>
      ))}
      <div className="border-t border-line-subtle pt-2.5">
        <Button size="sm" icon={<Bug aria-hidden />} disabled={busy} onClick={onDebug}>Debug step by step</Button>
      </div>
    </section>
  );
}
