import type { ComponentProps } from 'react';

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'aria-label'> {
  /** Read by screen readers and shown as the tooltip. */
  label: string;
  /** Adds the shortcut to the tooltip only. */
  shortcut?: string;
  side?: 'top' | 'right' | 'bottom' | 'left' | 'end';
  outline?: boolean;
}

/** 34×34. Inside a scrolling or clipped container the tooltip is cut off, so pick a `side` that has room. */
export function IconButton({ label, shortcut, side = 'bottom', outline, className = '', type = 'button', children, ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      data-tip={shortcut ? `${label} (${shortcut})` : label}
      data-side={side}
      className={`ui-icon-btn ${outline ? 'ui-icon-btn-outline' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
