import React from 'react';
import { CornerDownRight, TriangleAlert } from 'lucide-react';

export const CODE_CHANGED = 'The code changed since this run. Run again to see the line.';

interface ErrorPanelProps {
  message: string;
  hint: string;
  /** Absent when the engine did not say where the error is. */
  line?: number;
  /** Shown before the line when the error may be in a tab that is not open. */
  fileName?: string;
  /** Why there is no line, when it is not simply missing from the engine's report. */
  noLine?: string;
  /** The untouched engine text, for anyone who wants all of it. */
  raw: string;
  onJump: () => void;
}

export function ErrorPanel({ message, hint, line, fileName, noLine, raw, onJump }: ErrorPanelProps) {
  return (
    <section
      role="alert"
      data-run-error=""
      className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-100"
    >
      <div className="flex items-start gap-2">
        <TriangleAlert className="w-4 h-4 mt-0.5 shrink-0 text-rose-300" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-mono font-semibold whitespace-pre-wrap break-words">{message}</p>
          {hint && <p className="text-slate-200">{hint}</p>}
          {line === undefined && <p className="text-slate-300">{noLine ?? 'The engine gave no line number for this error.'}</p>}
          {raw.trim() !== message && (
            <details>
              <summary className="cursor-pointer text-slate-300">Full error text</summary>
              <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words text-slate-200">{raw.trim()}</pre>
            </details>
          )}
        </div>
        {line !== undefined && (
          <button type="button" className="studio-tool shrink-0 inline-flex items-center gap-1" onClick={onJump}>
            <CornerDownRight className="w-3.5 h-3.5" aria-hidden="true" />
            Jump to {fileName ? `${fileName} ` : ''}line {line}
          </button>
        )}
      </div>
    </section>
  );
}
