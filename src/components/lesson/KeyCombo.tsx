import React from 'react';

/** Keys pressed together. */
export function KeyCombo({ keys, className = '' }: { keys: string[]; className?: string }) {
  if (!keys.length) return null;
  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {keys.map((key, i) => (
        <React.Fragment key={`${key}-${i}`}>
          {i > 0 && <span className="text-xs text-ink-3">+</span>}
          <kbd className="ui-kbd">{key}</kbd>
        </React.Fragment>
      ))}
    </span>
  );
}
