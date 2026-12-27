import { useEffect, useRef, useState } from 'react';
import { MAX_FONT, MIN_FONT, type EditorPrefs } from './EditorSettings';

export const LAYOUT_KEY = 'keycraft-ide-layout-v1';
export type SidePanel = 'files' | 'examples' | 'debug' | 'git';
const SIDES: SidePanel[] = ['files', 'examples', 'debug', 'git'];

export interface Layout extends EditorPrefs {
  side: SidePanel | null;
  /** Size of the dock next to the editor, and below it on a narrow screen. Null until it is dragged. */
  width: number | null;
  height: number | null;
}
export const DEFAULTS: Layout = { side: 'files', width: null, height: null, fontSize: 14, minimap: false, wrap: true, lineNumbers: true };

/** Takes only what has the right shape, so an old or damaged entry cannot break the page. */
export function readLayout(text: string | null, defaults = DEFAULTS): Layout {
  let saved: Record<string, unknown> = {};
  try {
    const data: unknown = JSON.parse(text ?? 'null');
    if (data && typeof data === 'object') saved = data as Record<string, unknown>;
  } catch {
    return { ...defaults };
  }
  const size = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);
  const flag = (key: 'minimap' | 'wrap' | 'lineNumbers') => (typeof saved[key] === 'boolean' ? saved[key] : defaults[key]);
  return {
    side: saved.side === null ? null : (SIDES.find((id) => id === saved.side) ?? defaults.side),
    width: size(saved.width),
    height: size(saved.height),
    fontSize: Math.round(Math.max(MIN_FONT, Math.min(MAX_FONT, size(saved.fontSize) ?? defaults.fontSize))),
    minimap: flag('minimap'),
    wrap: flag('wrap'),
    lineNumbers: flag('lineNumbers'),
  };
}

const isPhone = () => window.innerWidth < 768;

export function useIdeLayout(key = LAYOUT_KEY, defaults = DEFAULTS) {
  const [layout, setLayout] = useState<Layout>(() => {
    let text: string | null = null;
    try {
      text = localStorage.getItem(key);
    } catch {
      // Blocked storage only means that the sizes start fresh.
    }
    const saved = readLayout(text, defaults);
    // On a phone the side panel covers the editor, so it never starts open.
    return isPhone() ? { ...saved, side: null } : saved;
  });
  const loaded = useRef(layout);
  useEffect(() => {
    if (loaded.current === layout) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify(layout));
      } catch {
        // The layout still works for this visit.
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [key, layout]);
  const change = (next: Partial<Layout>) => setLayout((old) => ({ ...old, ...next }));
  return [layout, change] as const;
}

/** Live size of an element. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}
