import type { ReactNode } from 'react';
import type { ButtonProps } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/Button';

interface ToolProps extends Omit<ButtonProps, 'size' | 'children'> {
  label: ReactNode;
  /** Shown on hover and focus. */
  tip?: string;
  /** The text goes away when the `@container` toolbar is narrower than this. */
  collapse?: 'md' | 'lg';
}

/** A toolbar button that shrinks to its icon in a narrow toolbar. Screen readers always get the text. */
export function Tool({ label, tip, icon, collapse = 'md', variant = 'ghost', className = '', type = 'button', ...rest }: ToolProps) {
  const [button, text] = collapse === 'md' ? ['@max-3xl:w-[34px] @max-3xl:px-0', '@max-3xl:sr-only'] : ['@max-5xl:w-[34px] @max-5xl:px-0', '@max-5xl:sr-only'];
  return (
    <button type={type} data-tip={tip} data-side="end" className={buttonClass(variant, 'sm', `relative min-h-[34px] ${button} ${className}`)} {...rest}>
      {icon}
      <span className={text}>{label}</span>
    </button>
  );
}
