import type { ComponentProps } from 'react';
import { ChevronDown, Search } from 'lucide-react';

interface SearchInputProps extends Omit<ComponentProps<'input'>, 'type'> {
  label: string;
}

export function SearchInput({ label, className = '', ...rest }: SearchInputProps) {
  return (
    <span className={`ui-field ${className}`}>
      <Search aria-hidden="true" />
      <input type="search" aria-label={label} className="ui-input" {...rest} />
    </span>
  );
}

interface SelectProps extends Omit<ComponentProps<'select'>, 'size'> {
  label: string;
  size?: 'sm' | 'md';
}

/** A native select under one skin, so the phone picker, typing to search and screen readers keep working. */
export function Select({ label, size = 'md', className = '', children, ...rest }: SelectProps) {
  return (
    <span className={`ui-select-wrap ${className}`} data-size={size}>
      <select aria-label={label} className="ui-select" {...rest}>
        {children}
      </select>
      <ChevronDown aria-hidden="true" />
    </span>
  );
}
