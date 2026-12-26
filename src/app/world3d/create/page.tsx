'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BadgeCheck, Link2, Play, TriangleAlert, Undo2 } from 'lucide-react';
import { StudioText } from '@/components/icons/StudioIcons';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { BlockList } from '@/components/world3d/BlockList';
import { CommandBar } from '@/components/world3d/CommandBar';
import { MapPainter } from '@/components/world3d/MapPainter';
import { RunTimeline } from '@/components/world3d/RunTimeline';
import { MapThumb, TileArt } from '@/components/world3d/TileArt';
import {
  QUEST_TEMPLATES,
  START_TILES,
  customQuest,
  decodeQuest,
  encodeQuest,
  isStartTile,
  previewQuest,
  questCodeFrom,
  questShareLink,
  startDirection,
  withStartDirection,
  type QuestTemplate,
} from '@/data/customQuest';
import type { Direction, WorldAction } from '@/data/world3dLevels';
import { compileBlocks, simulateRun, type BlockInstruction } from '@/engines/world3d/commandCompiler';
import { FACING_NAMES, crashReport } from '@/engines/world3d/questInfo';
import { SandboxErrorBoundary } from '@/components/common/SandboxErrorBoundary';
import { readQuery } from '@/lib/urlState';
import { useGameStore, useHydrated } from '@/store/useGameStore';

const View = dynamic(
  () => import('@/engines/world3d/World3DViewport').then((m) => m.World3DViewport),
  { ssr: false }
);

const START = 'start';
const BRUSHES: Array<{ tile: string; label: string }> = [
  { tile: START, label: 'Start' },
  { tile: 'G', label: 'Goal' },
  { tile: '.', label: 'Floor' },
  { tile: 'W', label: 'Wall' },
  { tile: '*', label: 'Gem' },
  { tile: '~', label: 'Water' },
  { tile: '_', label: 'Gap' },
  { tile: ' ', label: 'Empty' },
  { tile: 'S', label: 'Switch' },
  { tile: 'B', label: 'Bridge' },
  { tile: 'A', label: 'Warp in' },
  { tile: 'E', label: 'Warp out' },
];

const nameOf = (tile: string) => {
  if (isStartTile(tile)) return 'Start';
  return tile === 'P' ? 'Path' : BRUSHES.find((b) => b.tile === tile)?.label ?? 'Floor';
};

const DIRECTIONS = [ArrowUp, ArrowRight, ArrowDown, ArrowLeft];

const STARTER_MAP = [
  '.......',
  '..WW...',
  '.......',
  '@.*S.BG',
  '.......',
  '....~~.',
  '.......',
].join('');

const FRAME_MS = 370;
const MAX_UNDO = 60;

export default function Builder() {
  const hydrated = useHydrated();
  const saved = useGameStore((s) => s.savedMaps);
  const saveMap = useGameStore((s) => s.saveMap);

  const [map, setMap] = useState(STARTER_MAP);
  const [undo, setUndo] = useState<string[]>([]);
  const [verifiedMap, setVerifiedMap] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [brush, setBrush] = useState('*');
  /** Used only while the map has no Start tile; otherwise the tile itself says. */
  const [spareFacing, setSpareFacing] = useState<Direction>(1);
  const [shareText, setShareText] = useState('');
  const [message, setMessage] = useState('');
  const [program, setProgram] = useState<BlockInstruction[]>([]);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [fast, setFast] = useState(false);
  const [helpersOpen, setHelpersOpen] = useState(false);
  const [helperSearch, setHelperSearch] = useState('');
  const shareField = useRef<HTMLInputElement>(null);

  const preview = useMemo(() => previewQuest(map), [map]);
  // The 3D view stays mounted whatever happens to the map, so painting never restarts the scene.
  const lastLevel = useRef(preview.level ?? customQuest(STARTER_MAP));
  if (preview.level) lastLevel.current = preview.level;
  const level = lastLevel.current;
  const { warning } = preview;
  const valid = warning === null;
  const verified = valid && verifiedMap === map;
  const facing = startDirection(map) ?? spareFacing;
  const paintBrush = brush === START ? START_TILES[facing] : brush;

  const compiled = useMemo(() => compileBlocks(program), [program]);
  const sim = useMemo(() => simulateRun(level, compiled.actions), [level, compiled]);
  const last = program.length ? sim.frames.length - 1 : 0;
  const index = Math.min(frame, last);
  const shown = sim.frames[index];
  const crash = useMemo(() => crashReport(level, sim), [level, sim]);
  const shownCrash = last > 0 && index === last ? crash : null;
  const trailSig = useMemo(
    () => (index === 0 ? '' : [...new Set(sim.frames.slice(0, index + 1).map((f) => `${f.x},${f.z}`))].join('|')),
    [sim, index]
  );

  const rewind = useCallback(() => {
    setPlaying(false);
    setFrame(0);
  }, []);

  const remember = (before: string) => setUndo((past) => [...past, before].slice(-MAX_UNDO));

  /** Replaces the map in one undoable step. */
  const changeMap = (next: string) => {
    if (next === map) return;
    remember(map);
    setMap(next);
    setShareText('');
    rewind();
  };

  const loadMap = (cells: string) => {
    changeMap(cells);
    setProgram([]);
    rewind();
  };

  // Open ?code= (shared link) or ?map= (saved level). Offline, the query sits inside the hash.
  useEffect(() => {
    if (!hydrated) return;
    const params = readQuery();
    const open = (cells: string, isVerified: boolean) => {
      setMap(cells);
      setVerifiedMap(isVerified ? cells : null);
      setUndo([]);
      setProgram([]);
      rewind();
    };
    const code = params.get('code');
    if (code !== null) {
      try {
        open(decodeQuest(code), false);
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
    open(savedMaps[key], Object.hasOwn(verifiedMaps, key));
    setName(key);
  }, [hydrated, rewind]);

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      if (valid && sim.won) setVerifiedMap(map);
      return;
    }
    const timer = setTimeout(() => setFrame(index + 1), fast ? FRAME_MS / 2 : FRAME_MS);
    return () => clearTimeout(timer);
  }, [playing, index, last, sim, valid, map, fast]);

  function play() {
    if (index >= last) setFrame(0);
    setPlaying(true);
  }

  function editProgram(update: (blocks: BlockInstruction[]) => BlockInstruction[]) {
    rewind();
    setProgram(update);
  }

  function setFacing(dir: Direction) {
    setSpareFacing(dir);
    changeMap(withStartDirection(map, dir));
    setMessage('');
  }

  function openTemplate(template: QuestTemplate) {
    loadMap(template.cells);
    setMessage(`${template.name} loaded. Undo brings your map back.`);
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
      loadMap(decodeQuest(questCodeFrom(shareText)));
      setMessage('Level imported.');
    } catch {
      setMessage('That is not a valid level code or link, so your current map was kept.');
    }
  }

  function save() {
    saveMap(name.trim(), map, verified);
    setMessage('Saved in your portfolio.');
  }

  return (
    <div className="min-h-screen">
      <StudioPageHeader trackBadge="Create" title="Level builder" backHref="/world3d" backLabel="3D Quest" />
      <main className="max-w-7xl mx-auto px-4 sm:px-5 py-6">
        <section className="grid lg:grid-cols-[380px_minmax(0,1fr)] gap-5 items-start">
          <div className="studio-panel bg-slate-900 p-4 space-y-4 min-w-0">
            <div className="space-y-2">
              <h2 className="text-sm font-bold">Start from a template</h2>
              <div className="grid grid-cols-4 gap-2">
                {QUEST_TEMPLATES.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    title={template.detail}
                    className="min-w-0 rounded-xl border border-white/15 bg-slate-950/50 p-1.5 text-left hover:border-cyan-300/60"
                    onClick={() => openTemplate(template)}
                  >
                    <MapThumb cells={template.cells} />
                    <span className="mt-1 block text-[11px] font-bold leading-tight">{template.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-sm font-bold">Choose a brush</h2>
              <div className="grid grid-cols-4 gap-1.5">
                {BRUSHES.map(({ tile, label }) => (
                  <button
                    key={tile}
                    type="button"
                    aria-pressed={tile === brush}
                    onClick={() => setBrush(tile)}
                    className="min-w-0 rounded-xl border border-white/10 bg-slate-950/50 px-1 pt-1 pb-1.5 text-center text-[11px] font-bold hover:border-white/40 aria-pressed:border-cyan-300 aria-pressed:bg-cyan-900/50 aria-pressed:text-cyan-100"
                  >
                    <span className="block w-12 mx-auto">
                      <TileArt tile={tile === START ? START_TILES[facing] : tile} />
                    </span>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="group" aria-label="Hero starts facing" className="flex items-center gap-1.5">
                <span className="text-xs text-slate-300">Hero faces</span>
                {DIRECTIONS.map((Icon, dir) => (
                  <button
                    key={dir}
                    type="button"
                    className="studio-tool"
                    aria-label={FACING_NAMES[dir]}
                    title={FACING_NAMES[dir]}
                    aria-pressed={facing === dir}
                    onClick={() => setFacing(dir as Direction)}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!undo.length}
                className="studio-tool flex items-center gap-1.5 disabled:opacity-50"
                onClick={() => {
                  setMap(undo[undo.length - 1]);
                  setUndo(undo.slice(0, -1));
                  setMessage('');
                  rewind();
                }}
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" /> Undo
              </button>
            </div>

            <MapPainter
              cells={map}
              brush={paintBrush}
              nameOf={nameOf}
              onPaint={(cells) => {
                setMap(cells);
                setMessage('');
                setShareText('');
                rewind();
              }}
              onStroke={remember}
            />
            <p className="text-xs text-slate-300">
              Paint with a mouse or a finger. Place Start or Goal again to move it. Every switch must be
              pressed to raise the bridges.
            </p>

            <input
              ref={shareField}
              className="w-full bg-black/40 rounded p-2 font-mono text-sm"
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
                onClick={() => copy(questShareLink(encodeQuest(map), window.location), 'Share link copied.')}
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
              <button type="button" disabled={!shareText.trim()} className="studio-tool disabled:opacity-50" onClick={importShared}>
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
            <Link className="text-sm text-cyan-300 inline-flex items-center gap-1" href="/portfolio">
              View saved levels <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <p role="status" className="text-sm break-words min-h-5">
              {message}
            </p>
          </div>

          <div className="studio-panel bg-slate-900 p-4 space-y-3 min-w-0 lg:sticky lg:top-20">
            <div className="rounded-xl overflow-hidden border border-white/10">
              <div className="relative h-[42vh] min-h-64">
                <SandboxErrorBoundary label="Level preview">
                  <View
                    level={level}
                    heroX={shown.x}
                    heroZ={shown.z}
                    heroDir={shown.dir}
                    jumping={shown.jumping}
                    bridgeActive={shown.bridgeActive}
                    won={index > 0 && shown.status === 'win'}
                    bump={!!shownCrash}
                    fast={fast}
                    collectedSig={shown.collectedKeys.join('|')}
                    trailSig={trailSig}
                    faultSig={shownCrash ? `${shownCrash.x},${shownCrash.z}` : ''}
                  />
                </SandboxErrorBoundary>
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
              <div
                aria-live="polite"
                className={`min-h-[3.25rem] px-3 py-1.5 border-t text-sm ${shownCrash ? 'bg-[#421624] border-rose-400/40' : 'bg-[#090e1b] border-white/10'}`}
              >
                <StudioText text={shownCrash ? shownCrash.title : program.length ? shown.log : 'Build a route below and play it to prove the level can be solved.'} />
                {shownCrash && <div className="text-xs text-rose-100">{shownCrash.hint}</div>}
              </div>
              <RunTimeline
                last={valid ? last : 0}
                index={index}
                playing={playing}
                fast={fast}
                onSeek={(k) => {
                  setPlaying(false);
                  setFrame(Math.max(0, Math.min(last, k)));
                }}
                onPlay={() => (playing ? setPlaying(false) : play())}
                onSpeed={() => setFast((v) => !v)}
              />
            </div>

            <CommandBar
              helpersOpen={helpersOpen}
              onHelpersOpen={setHelpersOpen}
              search={helperSearch}
              onSearch={setHelperSearch}
              onAdd={(type: WorldAction) =>
                editProgram((blocks) => [...blocks, { id: `test-${Date.now()}-${Math.random()}`, type, count: 1 }])
              }
            />
            {compiled.error && <p role="alert" className="text-sm text-rose-200">{compiled.error}</p>}
            {program.length > 0 && (
              <div className="max-h-56 overflow-y-auto rounded-xl bg-black/35 border border-white/10 p-2">
                <BlockList
                  blocks={program}
                  activeIndex={index > 0 ? compiled.sources?.[Math.min(index, compiled.actions.length) - 1] ?? -1 : -1}
                  failed={!!shownCrash}
                  onChange={editProgram}
                />
              </div>
            )}
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={!valid || !program.length || !!compiled.error}
                className="rounded-xl bg-cyan-300 text-black font-bold p-3 flex items-center gap-2 disabled:opacity-50"
                onClick={() => {
                  setFrame(0);
                  setPlaying(true);
                }}
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" /> Test play
              </button>
              <button type="button" disabled={!program.length} className="studio-tool disabled:opacity-50" onClick={() => editProgram(() => [])}>
                Clear
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
