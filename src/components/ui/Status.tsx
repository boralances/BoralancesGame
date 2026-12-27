import type { ComponentProps, ReactNode } from 'react';
import type { Tone } from './Badge';

interface StatusCardProps extends ComponentProps<'div'> {
  tone?: Tone;
  icon?: ReactNode;
}

/** Give it role="status" or role="alert" when it appears in reply to an action. */
export function StatusCard({ tone = 'neutral', icon, className = '', children, ...rest }: StatusCardProps) {
  return (
    <div data-tone={tone} className={`ui-status ${className}`} {...rest}>
      {icon}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, children, action, className = '' }: EmptyStateProps) {
  return (
    <div className={`ui-empty ${className}`}>
      {icon}
      <strong>{title}</strong>
      {children && <p className="max-w-[46ch]">{children}</p>}
      {action && <div className="mt-3 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
