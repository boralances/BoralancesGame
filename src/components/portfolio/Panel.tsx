import type { ReactNode } from 'react';

interface PanelProps {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A titled card on a hub page. */
export function Panel({ title, description, action, className = '', children }: PanelProps) {
  return (
    <section className={`ui-card min-w-0 p-5 sm:p-6 flex flex-col gap-4 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="ui-title">{title}</h2>
          {description && <p className="ui-body mt-1 max-w-[70ch]">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
