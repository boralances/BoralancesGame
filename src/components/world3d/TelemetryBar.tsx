import { StudioText } from '@/components/icons/StudioIcons';

interface TelemetryBarProps {
  tone: 'idle' | 'live' | 'warn' | 'bad';
  message: string;
  hint?: string;
  /** Short facts on the right, such as the frame and the gem count. */
  facts?: string[];
  /** Read out at once, for a crash. */
  urgent?: boolean;
}

/** One line under the 3D view: what the hero just did. Only a crash or a stop may use a second line, for its advice. */
export function TelemetryBar({ tone, message, hint, facts = [], urgent }: TelemetryBarProps) {
  return (
    <div role={urgent ? 'alert' : 'status'} data-tone={tone} className="quest-telemetry">
      <span aria-hidden="true" className="quest-signal" />
      <p className={`min-w-0 flex-1 ${hint ? '' : 'truncate'}`}>
        <strong className="font-semibold text-ink"><StudioText text={message} /></strong>
        {hint && <> {hint}</>}
      </p>
      {facts.map((fact) => <span key={fact} className="ui-micro shrink-0 whitespace-nowrap">{fact}</span>)}
    </div>
  );
}
