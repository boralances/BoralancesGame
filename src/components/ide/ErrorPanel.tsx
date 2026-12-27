import { CornerDownRight, OctagonX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatusCard } from '@/components/ui/Status';

export const CODE_CHANGED = 'The code changed since this run. Run again to see the line.';

interface ErrorPanelProps {
  message: string;
  hint: string;
  /** Absent when the engine did not say where the error is. */
  line?: number;
  column?: number;
  /** Shown before the line when the error may be in a tab that is not open. */
  fileName?: string;
  /** Why there is no line, when it is not simply missing from the engine's report. */
  noLine?: string;
  /** The untouched engine text, for anyone who wants all of it. */
  raw: string;
  onJump: () => void;
}

export function ErrorPanel({ message, hint, line, column, fileName, noLine, raw, onJump }: ErrorPanelProps) {
  return (
    <StatusCard role="alert" tone="bad" data-run-error="" icon={<OctagonX aria-hidden="true" />} className="font-sans">
      <p className="font-mono text-[13px] font-semibold break-words whitespace-pre-wrap text-ink">{message}</p>
      {hint && <p className="mt-1 text-ink-2">{hint}</p>}
      {line === undefined ? (
        <p className="mt-1 text-[13px] text-ink-3">{noLine ?? 'The engine gave no line number for this error.'}</p>
      ) : (
        <Button size="sm" className="mt-2 max-w-full" icon={<CornerDownRight aria-hidden="true" />} onClick={onJump}>
          <span className="truncate">
            Jump to {fileName && `${fileName} `}line <span className="ui-num">{column ? `${line}:${column}` : line}</span>
          </span>
        </Button>
      )}
      {raw.trim() !== message && (
        <details className="mt-2">
          <summary className="w-fit text-[13px] text-ink-2">Full error text</summary>
          <pre tabIndex={0} className="mt-1 max-h-40 overflow-auto text-xs break-words whitespace-pre-wrap text-ink-2">{raw.trim()}</pre>
        </details>
      )}
    </StatusCard>
  );
}
