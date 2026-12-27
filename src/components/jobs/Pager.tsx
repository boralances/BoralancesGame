import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface PagerProps {
  label: string;
  /** Zero-based. */
  page: number;
  pages: number;
  onPage: (page: number) => void;
  className?: string;
}

export function Pager({ label, page, pages, onPage, className = '' }: PagerProps) {
  if (pages < 2) return null;
  return (
    <nav aria-label={label} className={`flex items-center justify-center gap-3 ${className}`}>
      <Button className="max-sm:min-h-10" icon={<ChevronLeft />} disabled={!page} onClick={() => onPage(page - 1)}>Previous</Button>
      <span className="ui-micro min-w-16 text-center" aria-live="polite">{page + 1} / {pages}</span>
      <Button className="max-sm:min-h-10" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>Next <ChevronRight /></Button>
    </nav>
  );
}
