import { StudioIcon, StudioText } from '@/components/icons/StudioIcons';

interface PaceRaceProps {
  /** Percent of the page typed, and where the target speed would be by now. */
  progress: number;
  ghost: number;
  targetWpm: number;
  mascot: string;
}

export function PaceRace({ progress, ghost, targetWpm, mascot }: PaceRaceProps) {
  const marker = 'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-base leading-none transition-[left] duration-200';
  const at = (percent: number) => ({ left: `${Math.max(1, Math.min(99, percent))}%` });
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-[13px] font-semibold">
        <span className="text-ink-2">Your target · <span className="ui-num">{targetWpm}</span> WPM</span>
        <span className={progress >= ghost ? 'text-ok' : 'text-warn'}>{progress >= ghost ? 'On pace' : 'A little behind pace'}</span>
      </div>
      <div className="relative py-2">
        <div className="ui-meter"><span style={{ width: `${progress}%` }} /></div>
        <span className={`${marker} opacity-80`} style={at(ghost)} title="Target speed"><StudioIcon name="👻" /></span>
        <span className={marker} style={at(progress)} title="You"><StudioText text={mascot} /></span>
      </div>
    </div>
  );
}
