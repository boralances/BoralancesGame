'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const PADDING = 6;

/** Dims the page except for the named controls' box. It never catches a click, so the learner can act right away. */
export function Spotlight({ target }: { target: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const selector = target.split('|').map((t) => (t === 'pane' ? '.react-flow__pane' : `[data-guide="${CSS.escape(t)}"]`)).join(',');
    const place = () => {
      const ring = ref.current;
      if (!ring) return;
      const boxes = [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect()).filter((b) => b.width && b.height);
      ring.hidden = !boxes.length;
      if (!boxes.length) return;
      const left = Math.min(...boxes.map((b) => b.left)) - PADDING;
      const top = Math.min(...boxes.map((b) => b.top)) - PADDING;
      ring.style.left = `${left}px`;
      ring.style.top = `${top}px`;
      ring.style.width = `${Math.max(...boxes.map((b) => b.right)) + PADDING - left}px`;
      ring.style.height = `${Math.max(...boxes.map((b) => b.bottom)) + PADDING - top}px`;
    };
    place();
    // Menus open, nodes move and panels scroll without one shared event, so the ring follows on a slow clock.
    const id = setInterval(place, 120);
    return () => clearInterval(id);
  }, [target]);
  return createPortal(<div ref={ref} hidden aria-hidden className="help-spotlight" />, document.body);
}
