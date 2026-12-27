'use client';

import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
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
      ['Go to the toolbar / viewport', ['F6']],
      ['This cheat-sheet', ['?']],
    ],
  },
];

export function ShortcutSheet({ osMode, onClose }: { osMode: OsMode; onClose: () => void }) {
  return (
    <section
      id="blender-shortcuts"
      aria-label="Blender keyboard shortcuts"
      className="ui-floating ui-modal absolute left-1/2 top-1/2 z-40 max-h-[calc(100%-1rem)] w-[min(64rem,calc(100%-1rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto p-5 text-[13px]"
    >
      <div className="mb-4 flex items-center gap-2.5">
        <Keyboard className="size-5 text-ink-3" aria-hidden />
        <h2 className="ui-title">Blender shortcuts</h2>
        <Button size="sm" variant="ghost" className="ml-auto" icon={<X aria-hidden />} onClick={onClose}>
          Close (Esc)
        </Button>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-x-8 gap-y-6">
        {COLUMNS.map((column) => (
          <div key={column.title}>
            <h3 className="ui-eyebrow mb-1 border-b border-line-subtle pb-2">{column.title}</h3>
            <dl>
              {column.rows.map(([action, ...combos]) => (
                <div key={action} className="flex items-center justify-between gap-3 py-1">
                  <dt className="text-ink-2">{action}</dt>
                  <dd className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                    {combos.map((combo, index) => (
                      <React.Fragment key={combo.join('+')}>
                        {index > 0 && <span className="text-ink-3">/</span>}
                        <kbd className="ui-kbd">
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
