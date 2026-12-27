'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowLeft, BadgeCheck, CircleAlert, CircleCheck, Copy, Import, Link2, Save, Trash2, TriangleAlert, Undo2 } from 'lucide-react';
import { SandboxErrorBoundary } from '@/components/common/SandboxErrorBoundary';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { EmptyState, StatusCard } from '@/components/ui/Status';
import { BlockList } from '@/components/world3d/BlockList';
import { CommandBar } from '@/components/world3d/CommandBar';
import { MapPainter } from '@/components/world3d/MapPainter';
import { PanelSplit, usePanelWidth } from '@/components/world3d/PanelSplit';
import { RunTimeline, useTransportKeys } from '@/components/world3d/RunTimeline';
import { TelemetryBar } from '@/components/world3d/TelemetryBar';
import { MapThumb } from '@/components/world3d/TileArt';
import { FacingControl, START_BRUSH, TileBrushes, tileName } from '@/components/world3d/TileBrushes';
import {
  QUEST_TEMPLATES, START_TILES, customQuest, decodeQuest, encodeQuest, previewQuest, questCodeFrom, questShareLink, startDirection, withStartDirection,
  type QuestTemplate,
} from '@/data/customQuest';
import type { Direction, WorldAction } from '@/data/world3dLevels';
import { compileBlocks, simulateRun, type BlockInstruction } from '@/engines/world3d/commandCompiler';
import { crashReport } from '@/engines/world3d/questInfo';
import { readQuery } from '@/lib/urlState';
import { useGameStore, useHydrated } from '@/store/useGameStore';

const View = dynamic(() => import('@/engines/world3d/World3DViewport').then((m) => m.World3DViewport), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center bg-well"><p className="ui-micro">Loading the 3D view</p></div>,
});

const STARTER_MAP = ['.......', '..WW...', '.......', '@.*S.BG', '.......', '....~~.', '.......'].join('');
const FRAME_MS = 370;
const MAX_UNDO = 60;

type Tab = 'design' | 'route';

export default function Builder() {
  const hydrated = useHydrated();
  const saved = useGameStore((s) => s.savedMaps);
  const saveMap = useGameStore((s) => s.saveMap);

  const [tab, setTab] = useState<Tab>('design');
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
  const split = usePanelWidth();

  const preview = useMemo(() => previewQuest(map), [map]);
  // The 3D view stays mounted whatever happens to the map, so painting never restarts the scene.
  const lastLevel = useRef(preview.level ?? customQuest(STARTER_MAP));
  if (preview.level) lastLevel.current = preview.level;
  const level = lastLevel.current;
  const { warning } = preview;
  const valid = warning === null;
  const verified = valid && verifiedMap === map;
  const facing = startDirection(map) ?? spareFacing;

  const compiled = useMemo(() => compileBlocks(program), [program]);
  const sim = useMemo(() => simulateRun(level, compiled.actions), [level, compiled]);
  const last = valid && program.length ? sim.frames.length - 1 : 0;
  const index = Math.min(frame, last);
  const shown = sim.frames[index];
  const crash = useMemo(() => crashReport(level, sim), [level, sim]);
  const shownCrash = last > 0 && index === last ? crash : null;
  const stopped = last > 0 && index === last && !crash && !sim.won;
  const trailSig = useMemo(
    () => (index === 0 ? '' : [...new Set(sim.frames.slice(0, index + 1).map((f) => `${f.x},${f.z}`))].join('|')),
    [sim, index]
  );
  const canRun = valid && program.length > 0 && !compiled.error;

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
    if (last > 0 && index === last && sim.won) setVerifiedMap(map);
  }, [index, last, sim, map]);

  useEffect(() => {
    if (!playing) return;
    if (index >= last) return setPlaying(false);
    const timer = setTimeout(() => setFrame(index + 1), fast ? FRAME_MS / 2 : FRAME_MS);
    return () => clearTimeout(timer);
  }, [playing, index, last, fast]);

  const toggle = () => {
    if (playing) return setPlaying(false);
    if (!canRun) return;
    if (index >= last) setFrame(0);
    setPlaying(true);
  };
  const step = () => {
    setPlaying(false);
    setFrame(index >= last ? 1 : index + 1);
  };
  useTransportKeys(toggle, rewind);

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
      setTab('design');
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
    let title = name.trim();
    // One click is enough: a level without a name gets the first free one.
    for (let n = 1; !title; n++) if (!Object.hasOwn(saved, `My level ${n}`)) title = `My level ${n}`;
    saveMap(title, map, verified);
    setName(title);
    setMessage(`Saved in your portfolio as ${title}.`);
  }

  return (
    <div data-workspace className="flex h-dvh w-full flex-col overflow-hidden bg-canvas text-ink">
      <header className="ui-workbar flex-wrap gap-y-2 max-md:py-2">
        <Link href="/world3d" className="ui-icon-btn -ml-1.5" aria-label="3D Quest" data-tip="All worlds" data-side="right">
          <ArrowLeft aria-hidden="true" />
        </Link>
        <h1 className="whitespace-nowrap text-[15px] font-bold">Level builder</h1>
        <input
          className="ui-input min-h-9! min-w-0 flex-1 md:mr-auto md:max-w-64"
          placeholder="Level name"
          maxLength={48}
          aria-label="Level name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Link className="ui-btn ui-btn-ghost max-lg:hidden" href="/portfolio">View saved levels</Link>
        <span className="flex gap-2 max-md:w-full max-md:*:flex-1">
          <Button disabled={!valid} icon={<Link2 aria-hidden="true" />} onClick={() => copy(questShareLink(encodeQuest(map), window.location), 'Share link copied.')}>Copy share URL</Button>
          <Button disabled={!valid} icon={<Save aria-hidden="true" />} onClick={save}>
            {hydrated && Object.hasOwn(saved, name.trim()) ? 'Update in portfolio' : 'Save to portfolio'}
          </Button>
        </span>
      </header>

      <main className="quest-layout" style={split.style}>
        <section aria-label="3D view" className="quest-view">
          <div className="relative min-h-0 flex-1">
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
            <div role="status" className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-col items-start gap-2">
              {warning ? (
                <Badge tone="warn" className="quest-verdict" icon={<TriangleAlert aria-hidden="true" />}>{warning}</Badge>
              ) : verified ? (
                <Badge tone="ok" className="quest-verdict" icon={<BadgeCheck aria-hidden="true" />}>Verified solvable</Badge>
              ) : (
                <Badge tone="info" className="quest-verdict" icon={<CircleCheck aria-hidden="true" />}>Ready to play</Badge>
              )}
              {message && <p className="ui-floating max-w-md px-3 py-2 text-[13px] leading-snug text-ink">{message}</p>}
            </div>
          </div>
          <TelemetryBar
            tone={shownCrash ? 'bad' : stopped ? 'warn' : playing ? 'live' : 'idle'}
            message={shownCrash ? shownCrash.title + '.' : index > 0 ? shown.log : program.length ? 'Hero ready at the start.' : 'Add commands under Test route.'}
            hint={shownCrash?.hint ?? (program.length ? undefined : 'Play a route that wins to verify the level.')}
            facts={last ? [`Step ${Math.min(index, compiled.actions.length)}/${compiled.actions.length}`] : []}
            urgent={!!shownCrash}
          />
        </section>

        <PanelSplit width={split.width} onChange={split.setWidth} />
        <section aria-label="Designer" className="quest-panel">
          <SegmentedTabs
            label="Level builder panel"
            stretch
            size="lg"
            className="shrink-0"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'design', label: 'Design', controls: 'builder-panel' },
              { id: 'route', label: <>Test route{program.length > 0 && <span className="ui-num text-ink-3">{program.length}</span>}</>, controls: 'builder-panel' },
            ]}
          />
          <div id="builder-panel" role="tabpanel" aria-label={tab === 'design' ? 'Design' : 'Test route'} className="quest-designer flex flex-1 flex-col gap-5">
            {tab === 'design' ? (
              <>
                <div className="quest-canvas">
                  <TileBrushes brush={brush} facing={facing} onBrush={setBrush} />
                  <div className="min-w-0 space-y-2">
                    <MapPainter
                      cells={map}
                      brush={brush === START_BRUSH ? START_TILES[facing] : brush}
                      nameOf={tileName}
                      onPaint={(cells) => {
                        setMap(cells);
                        setMessage('');
                        setShareText('');
                        rewind();
                      }}
                      onStroke={remember}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <FacingControl facing={facing} onChange={setFacing} />
                      <IconButton
                        label="Undo"
                        side="end"
                        disabled={!undo.length}
                        onClick={() => {
                          setMap(undo[undo.length - 1]);
                          setUndo(undo.slice(0, -1));
                          setMessage('');
                          rewind();
                        }}
                      >
                        <Undo2 aria-hidden="true" />
                      </IconButton>
                    </div>
                  </div>
                </div>
                <div>
                  <h2 className="ui-eyebrow mb-2">Start from a template</h2>
                  <div className="grid grid-cols-4 gap-2">
                    {QUEST_TEMPLATES.map((template) => (
                      <button key={template.id} type="button" title={template.detail} className="quest-template" onClick={() => openTemplate(template)}>
                        <MapThumb cells={template.cells} />
                        <span>{template.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <h2 className="ui-eyebrow mb-2">Level code</h2>
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={shareField}
                      className="ui-input flex-[1_1_220px] font-mono"
                      aria-label="Level code or share link"
                      placeholder="Paste a level code or link"
                      value={shareText}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setShareText(e.target.value)}
                    />
                    <Button className="min-h-10" disabled={!shareText.trim()} icon={<Import aria-hidden="true" />} onClick={importShared}>Import</Button>
                    <Button className="min-h-10" variant="ghost" disabled={!valid} icon={<Copy aria-hidden="true" />} onClick={() => copy(encodeQuest(map), 'Level code copied.')}>Copy code</Button>
                  </div>
                  <p className="mt-3 text-[13px] leading-relaxed text-ink-3">
                    Paint with a mouse or a finger. Place Start or Goal again to move it. Every switch must be pressed to raise the bridges.
                  </p>
                </div>
              </>
            ) : (
              <>
                <CommandBar
                  helpersOpen={helpersOpen}
                  onHelpersOpen={setHelpersOpen}
                  search={helperSearch}
                  onSearch={setHelperSearch}
                  onAdd={(type: WorldAction) => editProgram((blocks) => [...blocks, { id: `test-${Date.now()}-${Math.random()}`, type, count: 1 }])}
                />
                {compiled.error && <StatusCard role="alert" tone="bad" icon={<CircleAlert aria-hidden="true" />}>{compiled.error}</StatusCard>}
                {program.length ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h2 className="ui-eyebrow">Your route</h2>
                      <Button variant="ghost" size="sm" icon={<Trash2 aria-hidden="true" />} onClick={() => editProgram(() => [])}>Clear</Button>
                    </div>
                    <BlockList
                      blocks={program}
                      activeIndex={index > 0 ? compiled.sources?.[Math.min(index, compiled.actions.length) - 1] ?? -1 : -1}
                      failed={!!shownCrash}
                      onChange={editProgram}
                    />
                  </div>
                ) : (
                  <EmptyState title="No route yet" className="ui-well flex-1">Add commands that lead the hero from Start to Goal. A route that wins verifies your level.</EmptyState>
                )}
              </>
            )}
          </div>
        </section>

        <RunTimeline
          last={last}
          index={index}
          state={playing ? 'running' : index > 0 && index < last ? 'paused' : 'ready'}
          fast={fast}
          runLabel="Test play"
          canRun={canRun}
          canStep={canRun && !playing}
          onRun={toggle}
          onStep={step}
          onReset={rewind}
          onSeek={(k) => {
            setPlaying(false);
            setFrame(Math.max(0, Math.min(last, k)));
          }}
          onSpeed={() => setFast((v) => !v)}
        />
      </main>
    </div>
  );
}
