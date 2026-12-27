'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { buttonClass, type ButtonSize, type ButtonVariant } from './Button';

interface PopoverProps {
  /** Names the trigger and the panel. */
  label: string;
  icon?: ReactNode;
  /** Visible text on the trigger. Without it the trigger is an icon button with a tooltip. */
  text?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  width?: number;
  className?: string;
  children: ReactNode | ((close: () => void) => ReactNode);
}

const GAP = 8;

/** A floating panel. It is drawn in the body, so a scrolling toolbar cannot clip it, and takes the trigger's --accent along. */
export function Popover({ label, icon, text, variant = 'secondary', size = 'md', width = 260, className = '', children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ left: number; top: number; maxHeight: number; accent: string } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open) return setPlace(null);
    const update = () => {
      const from = trigger.current?.getBoundingClientRect();
      const height = panel.current?.scrollHeight ?? 0;
      if (!from) return;
      const below = window.innerHeight - from.bottom - GAP * 2;
      const above = from.top - GAP * 2;
      const up = below < height && above > below;
      const maxHeight = Math.max(120, up ? above : below);
      setPlace({
        accent: getComputedStyle(trigger.current!).getPropertyValue('--accent'),
        left: Math.max(GAP, Math.min(from.right - width, window.innerWidth - width - GAP)),
        top: up ? from.top - GAP - Math.min(height, maxHeight) : from.bottom + GAP,
        maxHeight,
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, width]);

  const shown = open && place !== null;
  useEffect(() => {
    if (!shown) return;
    panel.current?.querySelector<HTMLElement>('button:not(:disabled),input,select,a[href]')?.focus();
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [shown]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={text ? undefined : label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-tip={text ? undefined : label}
        data-side={text ? undefined : 'end'}
        onClick={() => setOpen(!open)}
        className={text ? buttonClass(variant, size, className) : `ui-icon-btn ${className}`}
      >
        {icon}
        {text}
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="dialog"
            aria-label={label}
            // Studio shortcuts listen on the window: typing in a panel must not reach them.
            onKeyDown={(e) => e.stopPropagation()}
            className="ui-floating fixed z-[80] overflow-y-auto p-3"
            style={{ '--accent': place?.accent, width, maxWidth: 'calc(100vw - 16px)', left: place?.left ?? 0, top: place?.top ?? 0, maxHeight: place?.maxHeight, visibility: place ? 'visible' : 'hidden' } as CSSProperties}
          >
            {typeof children === 'function' ? children(close) : children}
          </div>,
          document.body
        )}
    </>
  );
}
