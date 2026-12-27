'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { SplitHandle } from '@/components/ui/SplitHandle';

const MIN = 400;
const usual = () => Math.max(MIN, Math.min(640, Math.round(window.innerWidth * 0.4)));

/** Width of the panel beside the 3D view on a wide screen. Until it is dragged, the stylesheet decides. */
export function usePanelWidth() {
  const [width, setWidth] = useState<number | null>(null);
  return { width, setWidth, style: (width ? { '--panel': `${width}px` } : undefined) as CSSProperties | undefined };
}

export function PanelSplit({ width, onChange }: { width: number | null; onChange: (width: number) => void }) {
  const [screen, setScreen] = useState({ usual: 576, max: 900 });
  useEffect(() => {
    const measure = () => setScreen({ usual: usual(), max: Math.max(MIN, Math.round(window.innerWidth * 0.62)) });
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return (
    <div className="quest-split">
      <SplitHandle label="Resize the panel" value={Math.min(width ?? screen.usual, screen.max)} min={MIN} max={screen.max} initial={screen.usual} onChange={onChange} />
    </div>
  );
}
