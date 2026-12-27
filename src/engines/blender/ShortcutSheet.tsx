'use client';

import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { formatShortcutTokens, type OsMode } from '@/lib/keymap';

/** Each row is [action, ...alternatives]; an alternative is a list of keys pressed together. */
type Row = [action: string, ...combos: string[][]];

/** Every entry mirrors a branch of handleKeyDown in BlenderSandbox or a viewport mouse control. */
const COLUMNS: Array<{ title: string; rows: Row[] }> = [
  {
    title: 'Transforms',
    rows: [
      ['Move', ['G']],
      ['Rotate', ['R']],
      ['Scale', ['S']],
      ['Lock axis while transforming', ['X'], ['Y'], ['Z']],
      ['Exact value while transforming', ['0-9']],
      ['Snap while moving the pointer', ['Hold Ctrl']],
      ['Confirm', ['Enter'], ['Click']],
      ['Cancel', ['Esc'], ['RightClick']],
      ['Clear move of selected', ['Alt', 'G']],
      ['Clear rotation of selected', ['Alt', 'R']],
      ['Clear scale of selected', ['Alt', 'S']],
      ['Move selected to world origin', ['Shift', 'S']],
    ],
  },
  {
    title: 'Edit & mesh',
    rows: [
      ['Object / Edit mode', ['Tab']],
      ['Extrude face (Edit mode)', ['E']],
      ['Inset face (Edit mode)', ['I']],
      ['Add mesh', ['Shift', 'A']],
      ['Duplicate and move', ['Shift', 'D']],
      ['Delete', ['X'], ['Delete']],
      ['Hide selected', ['H']],
      ['Show all', ['Alt', 'H']],
      ['Add to selection', ['Shift', 'Click']],
      ['Undo', ['Mod', 'Z']],
      ['Redo', ['Mod', 'Shift', 'Z'], ['Mod', 'Y']],
    ],
  },
  {
    title: 'Animation (free sandbox)',
    rows: [
      ['Insert keyframe (Object mode)', ['I']],
      ['Delete keyframe', ['Alt', 'I']],
      ['Play / pause', ['Space']],
      ['Previous / next frame', ['←'], ['→']],
      ['Next / previous keyframe', ['↑'], ['↓']],
      ['Show timeline', ['Shift', 'F12']],
    ],
  },
  {
    title: 'Camera & shading',
    rows: [
      ['Front view', ['Numpad1']],
      ['Right view', ['Numpad3']],
      ['Top view', ['Numpad7']],
      ['Frame selection', ['F'], ['Num .']],
      ['Frame all', ['Home']],
      ['Orbit', ['Drag']],
      ['Pan', ['Right-drag']],
      ['Zoom', ['Wheel']],
      ['Shading menu', ['Z']],
      ['Toggle X-Ray', ['Alt', 'Z']],
      ['Render snapshot', ['F12']],
      ['This cheat-sheet', ['?']],
    ],
  },
];

export function ShortcutSheet({ osMode, onClose }: { osMode: OsMode; onClose: () => void }) {
  return (
    <section
      id="blender-shortcuts"
      aria-label="Blender keyboard shortcuts"
      className="liquid-glass-strong absolute left-1/2 top-1/2 z-40 max-h-[calc(100%-1rem)] w-[min(60rem,calc(100%-1rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl p-4 text-xs shadow-2xl"
    >
      <div className="mb-3 flex items-center gap-2">
        <Keyboard className="h-4 w-4 text-orange-300" aria-hidden />
        <h2 className="text-sm font-extrabold text-white">Blender shortcuts</h2>
        <button type="button" className="studio-tool ml-auto flex items-center gap-1.5" onClick={onClose}>
          <X className="h-3.5 w-3.5" aria-hidden />
          Close (Esc)
        </button>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-x-6 gap-y-4">
        {COLUMNS.map((column) => (
          <div key={column.title}>
            <h3 className="mb-1.5 border-b border-white/15 pb-1 font-bold text-orange-200">{column.title}</h3>
            <dl className="space-y-1">
              {column.rows.map(([action, ...combos]) => (
                <div key={action} className="flex items-center justify-between gap-3">
                  <dt className="text-slate-200">{action}</dt>
                  <dd className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                    {combos.map((combo, index) => (
                      <React.Fragment key={combo.join('+')}>
                        {index > 0 && <span className="text-slate-400">/</span>}
                        <kbd className="whitespace-nowrap rounded bg-white/10 px-1.5 py-0.5 font-mono text-slate-100">
                          {formatShortcutTokens(combo, osMode).join(' + ')}
                        </kbd>
                      </React.Fragment>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
