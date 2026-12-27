import type { KeyboardEvent, ReactNode } from 'react';

export interface SegmentedItem<T extends string> {
  id: T;
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  title?: string;
  /** The id of the panel this tab shows. */
  controls?: string;
}

interface SegmentedTabsProps<T extends string> {
  label: string;
  items: SegmentedItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** `tabs` swaps a panel and moves with the arrow keys. `filter` is a set of pressed buttons. */
  kind?: 'tabs' | 'filter';
  size?: 'md' | 'lg';
  stretch?: boolean;
  className?: string;
}

export function SegmentedTabs<T extends string>({ label, items, value, onChange, kind = 'tabs', size = 'md', stretch, className = '' }: SegmentedTabsProps<T>) {
  const tabs = kind === 'tabs';

  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!tabs || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const open = items.filter((item) => !item.disabled);
    const at = open.findIndex((item) => item.id === value);
    const step = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: open.length - 1 }[e.key]!;
    const next = open[(step + open.length) % open.length];
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    onChange(next.id);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[items.indexOf(next)]?.focus();
  };

  return (
    <div role={tabs ? 'tablist' : 'group'} aria-label={label} data-size={size} data-stretch={stretch} onKeyDown={move} className={`ui-tabs ${className}`}>
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            className="ui-tab"
            disabled={item.disabled}
            title={item.title}
            onClick={() => onChange(item.id)}
            {...(tabs ? { role: 'tab', 'aria-selected': active, 'aria-controls': item.controls, tabIndex: active ? 0 : -1 } : { 'aria-pressed': active })}
          >
            {item.icon}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
