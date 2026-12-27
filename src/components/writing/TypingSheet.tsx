'use client';

import React from 'react';
import { Delete, Hand } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { useLabels } from '@/lib/i18n';

interface TypingSheetProps {
  text: string;
  typed: string;
  large: boolean;
  code: boolean;
  paused: boolean;
  /** A long run without mistakes. */
  steady: boolean;
  backspace: boolean;
  retry: boolean;
  onBackspace: () => void;
  onRetry: () => void;
}

export function TypingSheet({ text, typed, large, code, paused, steady, backspace, retry, onBackspace, onRetry }: TypingSheetProps) {
  const { t } = useLabels();
  return (
    <section className="typing-sheet ui-card space-y-5 px-4 pb-6 pt-3 sm:px-7 sm:pb-8 sm:pt-4" data-steady={steady}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="ui-micro">{typed.length} / {text.length} {t('characters')}</span>
        <div className="-mx-2 flex flex-wrap items-center gap-1 sm:ml-0">
          <Button variant="ghost" size="sm" className="max-sm:min-h-10" icon={<Delete aria-hidden="true" />} aria-pressed={backspace} onClick={(e) => { blurOnClick(e); onBackspace(); }}>
            {t('Backspace')} · {t(backspace ? 'On' : 'Off')}
          </Button>
          <Button variant="ghost" size="sm" className="max-sm:min-h-10" icon={<Hand aria-hidden="true" />} aria-pressed={retry} onClick={(e) => { blurOnClick(e); onRetry(); }}>
            {t('Retry mistakes')} · {t(retry ? 'On' : 'Off')}
          </Button>
        </div>
      </div>
      <div className="typing-tape" data-large={large} data-code={code || undefined} data-paused={paused}>
        {text.split('').map((ch, i) => {
          const cls = i < typed.length ? (typed[i] === ch ? 'typed-ok' : 'typed-miss') : i === typed.length ? 'typing-current' : 'waiting';
          if (ch === '\n') return <React.Fragment key={i}><span className={cls + ' typing-enter'}>↵</span>{'\n'}</React.Fragment>;
          return <span key={i} className={cls}>{ch === ' ' && i === typed.length ? '␣' : ch}</span>;
        })}
      </div>
    </section>
  );
}
