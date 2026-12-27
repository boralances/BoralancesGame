import type { WorldAction } from '@/data/world3dLevels';
import type { Command } from '@/engines/world3d/commands';
import { commandIcon, commandVars } from './commandStyle';

interface CommandButtonProps {
  command: Command;
  /** Shows the help text under the name. */
  tip?: boolean;
  /** How often the program uses it. */
  used?: number;
  disabled?: boolean;
  onAdd: (type: WorldAction) => void;
}

export function CommandButton({ command: { type, label, help }, tip, used = 0, disabled, onAdd }: CommandButtonProps) {
  const Icon = commandIcon(type);
  return (
    <button type="button" data-guide={'cmd-' + type} title={help} disabled={disabled} onClick={() => onAdd(type)} className="quest-command" style={commandVars(type)}>
      <span className="quest-command-icon"><Icon aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-tight">{label}</span>
        {tip && <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">{help}</span>}
      </span>
      {used > 0 && <span className="ui-num text-xs text-ink-2" aria-label={used + ' in program'}>×{used}</span>}
    </button>
  );
}
