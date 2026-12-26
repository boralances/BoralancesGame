'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, Link2, Play, TriangleAlert } from 'lucide-react';
import { StudioIcon, StudioText } from '@/components/icons/StudioIcons';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import {
  decodeQuest,
  encodeQuest,
  previewQuest,
  questCodeFrom,
  questShareLink,
} from '@/data/customQuest';
import type { WorldAction } from '@/data/world3dLevels';
import { simulateRun } from '@/engines/world3d/commandCompiler';
import { skills, skillInfo } from '@/engines/world3d/skills';
import { SandboxErrorBoundary } from '@/components/common/SandboxErrorBoundary';
import { useGameStore, useHydrated } from '@/store/useGameStore';

const View = dynamic(
  () => import('@/engines/world3d/World3DViewport').then((m) => m.World3DViewport),
  { ssr: false }
);

const BRUSHES: Record<string, string> = {
  '@': 'Start',
  G: 'Goal',
  '.': 'Floor',
  W: 'Wall',
  _: 'Gap',
  '~': 'Water',
  '*': 'Gem',
  S: 'Switch',
  B: 'Bridge',
  A: 'Warp in',
  E: 'Warp out',
  ' ': 'Void',
};

const TILE_COLORS: Record<string, string> = {
  '.': '#334155',
  P: '#334155',
  ' ': '#040817',
  '~': '#0369a1',
  W: '#823455',
  G: '#047857',
  _: '#111827',
};

/** Tiles that may appear only once; painting one again moves it. */
const SINGLE_TILES = '@GAE';

const STARTER_MAP = [
  '.......',
  '..WW...',
  '.......',
  '@.*S.BG',
  '.......',
  '....~~.',
  '.......',
].join('');

const ACTIONS: WorldAction[] = [
  'move',
  'turnLeft',
  'turnRight',
  'jump',
  'collect',
  'safeMove',
  'jumpGap',
  'scan',
  ...skills.map((row) => row[0]),
];

const MAX_PROGRAM = 100;
const FRAME_MS = 370;

export default function Builder() {
  const hydrated = useHydrated();
  const saved = useGameStore((s) => s.savedMaps);
  const saveMap = useGameStore((s) => s.saveMap);

  const [map, setMap] = useState(STARTER_MAP);
  const [verifiedMap, setVerifiedMap] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [brush, setBrush] = useState('*');
  const [shareText, setShareText] = useState('');
  const [message, setMessage] = useState('');
  const [program, setProgram] = useState<WorldAction[]>([]);
  const [frame, setFrame] = useState(-1);
  const shareField = useRef<HTMLInputElement>(null);

  const { level, warning } = useMemo(() => previewQuest(map), [map]);
  const valid = warning === null;
  const verified = valid && verifiedMap === map;
  const sim = useMemo(() => (level ? simulateRun(level, program) : null), [level, program]);
  const shown = sim?.frames[Math.max(0, frame)];

  function openMap(cells: string, isVerified = false) {
    setMap(cells);
    setVerifiedMap(isVerified ? cells : null);
    setProgram([]);
    setFrame(-1);
  }

  // Open ?code= (shared link) or ?map= (saved level). Offline, the query sits inside the hash.
  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams(location.search || location.hash.split('?')[1]);
    const code = params.get('code');
    if (code !== null) {
      try {
        openMap(decodeQuest(code));
        setMessage('Shared level loaded.');
      } catch {
        setMessage('This share link is damaged or incomplete, so your current map was kept.');
      }
      return;
    }
    const key = params.get('map');
    const { savedMaps, verifiedMaps } = useGameStore.getState();
    if (!key || !Object.hasOwn(savedMaps, key)) return;
    if (!previewQuest(savedMaps[key]).level) {
      setMessage('This saved level is damaged and could not be opened.');
      return;
    }
    openMap(savedMaps[key], Object.hasOwn(verifiedMaps, key));
    setName(key);
  }, [hydrated]);

  useEffect(() => {
    if (!sim || frame < 0) return;
    if (frame >= sim.frames.length - 1) {
      if (valid && sim.won) setVerifiedMap(map);
      return;
    }
    const timer = setTimeout(() => setFrame(frame + 1), FRAME_MS);
    return () => clearTimeout(timer);
  }, [frame, sim, valid, map]);

  function paint(index: number) {
    if (map[index] === brush) return;
    const cells = [...map];
    if (SINGLE_TILES.includes(brush) && cells.includes(brush)) cells[cells.indexOf(brush)] = '.';
    cells[index] = brush;
    setMap(cells.join(''));
    setVerifiedMap(null);
    setFrame(-1);
    setMessage('');
    setShareText('');
  }

  async function copy(text: string, done: string) {
    setShareText(text);
    try {
      await navigator.clipboard.writeText(text);
      setMessage(done);
    } catch {
      setMessage('Copying is blocked here. The text is selected: press Ctrl+C or Cmd+C.');
      // Wait for the field to show the new text before selecting it.
      setTimeout(() => {
        shareField.current?.focus();
        shareField.current?.select();
      }, 0);
    }
  }

  function importShared() {
    try {
      openMap(decodeQuest(questCodeFrom(shareText)));
      setMessage('Level imported.');
    } catch {
      setMessage('That is not a valid level code or link, so your current map was kept.');
    }
  }

  function save() {
    saveMap(name.trim(), map, verified);
    setMessage('Saved in your portfolio.');
  }

  function editProgram(next: WorldAction[]) {
    setFrame(-1);
    setProgram(next);
  }

  return (
    <div className="min-h-screen">
      <StudioPageHeader
        trackBadge="Create"
        title="Level builder"
        backHref="/world3d"
        backLabel="3D Quest"
      />
      <main className="max-w-7xl mx-auto px-4 sm:px-5 py-6">
        <section className="grid lg:grid-cols-[360px_minmax(0,1fr)] gap-5">
          <div className="studio-panel bg-slate-900 p-4 space-y-4 min-w-0">
            <div className="flex flex-wrap gap-1">
              {Object.entries(BRUSHES).map(([tile, label]) => (
                <button
                  key={tile}
                  type="button"
                  className="studio-tool aria-pressed:text-cyan-300"
                  aria-pressed={tile === brush}
                  onClick={() => setBrush(tile)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {[...map].map((tile, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${BRUSHES[tile] ?? 'Path'} ${(i % 7) + 1},${Math.floor(i / 7) + 1}`}
                  onClick={() => paint(i)}
                  onPointerEnter={(e) => {
                    if (e.buttons === 1) paint(i);
                  }}
                  className="aspect-square rounded-md font-mono font-bold flex items-center justify-center"
                  style={{ background: TILE_COLORS[tile] ?? '#4338ca' }}
                >
                  {tile === '*' ? (
                    <StudioIcon name="gem" />
                  ) : tile === '@' ? (
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    tile
                  )}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-300">
              Paint by dragging. Place Start or Goal again to move it. Activate all switches to raise
              bridges.
            </p>

            <input
              ref={shareField}
              className="w-full bg-black/40 rounded p-2 font-mono"
              aria-label="Level code or share link"
              placeholder="Paste a level code or link"
              value={shareText}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setShareText(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!valid}
                className="studio-tool flex items-center gap-1.5 disabled:opacity-50"
                onClick={() =>
                  copy(questShareLink(encodeQuest(map), window.location), 'Share link copied.')
                }
              >
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" /> Copy share link
              </button>
              <button
                type="button"
                disabled={!valid}
                className="studio-tool disabled:opacity-50"
                onClick={() => copy(encodeQuest(map), 'Level code copied.')}
              >
                Copy code
              </button>
              <button
                type="button"
                disabled={!shareText.trim()}
                className="studio-tool disabled:opacity-50"
                onClick={importShared}
              >
                Import
              </button>
            </div>

            <div className="catalog-bar">
              <input
                placeholder="Level name"
                maxLength={48}
                aria-label="Level name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <button type="button" disabled={!valid || !name.trim()} onClick={save}>
                {hydrated && Object.hasOwn(saved, name.trim()) ? 'Update' : 'Save'}
              </button>
            </div>
            <Link
              className="text-sm text-cyan-300 inline-flex items-center gap-1"
              href="/portfolio"
            >
              View saved levels <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <p role="status" className="text-sm break-words">
              {message}
            </p>
          </div>

          <div className="studio-panel bg-slate-900 p-4 space-y-3 min-w-0">
            <div className="relative h-[45vh] rounded-xl overflow-hidden">
              {level && shown && (
                <SandboxErrorBoundary label="Level preview">
                <View
                  level={level}
                  heroX={shown.x}
                  heroZ={shown.z}
                  heroDir={shown.dir}
                  jumping={shown.jumping}
                  bridgeActive={shown.bridgeActive}
                  won={shown.status === 'win'}
                  collectedSig={shown.collectedKeys.join('|')}
                />
                </SandboxErrorBoundary>
              )}
              <div role="status" className="absolute inset-x-3 top-3 z-10 flex pointer-events-none">
                {warning && (
                  <span className="flex items-center gap-2 rounded-xl border border-amber-300/60 bg-slate-950/90 px-3 py-2 text-sm font-bold text-amber-100">
                    <TriangleAlert className="w-4 h-4 shrink-0" aria-hidden="true" /> {warning}
                  </span>
                )}
                {verified && (
                  <span className="flex items-center gap-1.5 rounded-xl border border-emerald-300/60 bg-emerald-950/90 px-3 py-2 text-sm font-bold text-emerald-100">
                    <BadgeCheck className="w-4 h-4 shrink-0" aria-hidden="true" /> Verified solvable
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {ACTIONS.map((action) => (
                <button
                  key={action}
                  type="button"
                  title={skillInfo.get(action)?.[3]}
                  className="studio-tool"
                  onClick={() => editProgram([...program, action].slice(0, MAX_PROGRAM))}
                >
                  + {action}
                </button>
              ))}
            </div>
            <div className="font-mono text-sm max-h-32 overflow-auto">
              {program.map((action, i) => (
                <button
                  key={i}
                  type="button"
                  title="Remove"
                  className={'p-1 ' + (frame === i + 1 ? 'bg-cyan-800' : '')}
                  onClick={() => editProgram(program.filter((_, j) => j !== i))}
                >
                  {i + 1}. {action}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={!valid || !program.length}
                className="rounded-xl bg-cyan-300 text-black font-bold p-3 flex items-center gap-2 disabled:opacity-50"
                onClick={() => setFrame(0)}
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" /> Test play
              </button>
              <button type="button" className="studio-tool" onClick={() => editProgram([])}>
                Clear
              </button>
            </div>
            <p aria-live="polite">
              <StudioText text={shown?.log ?? ''} />
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
