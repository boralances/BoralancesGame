'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Maximize2, Minimize2, PanelBottom, PanelRight, Pause, Play, RotateCcw, Square, X } from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';
import type { BlueprintDocument } from './blueprintFile';
import type { BlueprintNodeKind } from './types';
import { createBlueprintVm, type BlueprintVm } from './blueprintVm';
import { playError, playGemCollect, playHeroJump, playHeroLand, playLessonComplete, playPieWhoosh, playToggleLatch } from '@/lib/audio';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { GraphIndex, inputLabel } from './documentParts';
import { ARENAS, PieArena, arenaPreset, type ArenaEvents, type ArenaId } from './pieArena';
import { PieScene } from './PieScene';
import { PieWorld } from './pieWorld';

export type PieDock = 'right' | 'bottom';

interface BlueprintPieViewportProps {
  getDocument: () => BlueprintDocument;
  /** Changes whenever the graph would run differently. */
  graphKey: string;
  /** Raised by the toolbar to start playing. */
  startSignal: number;
  /** True while the step-by-step test run owns the graph. */
  suspended: boolean;
  /** True in lessons, which this view never checks. */
  graded: boolean;
  arena: ArenaId;
  onArenaChange: (arena: ArenaId) => void;
  /** Replaces the graph with the arena's example and plays it. Missing in lessons. */
  onLoadExample?: () => void;
  /** The element holding the graph whose wires light up. */
  graphRef: React.RefObject<HTMLElement | null>;
  dock: PieDock;
  expanded: boolean;
  onDockChange: (dock: PieDock) => void;
  onExpandedChange: (expanded: boolean) => void;
  onClose: () => void;
}

type Status = 'stopped' | 'playing' | 'paused' | 'error';

interface InputBinding {
  kind: BlueprintNodeKind;
  label: string;
  hint: string;
  codes: string[];
  /** Keys the graph editor also uses. They reach the game only while the 3D view has focus. */
  sharedCodes?: string[];
}

const INPUTS: InputBinding[] = [
  { kind: 'input_back', label: 'Back', hint: 'A', codes: ['KeyA', 'ArrowLeft'] },
  { kind: 'input_right', label: 'Right', hint: 'D', codes: ['ArrowRight'], sharedCodes: ['KeyD'] },
  { kind: 'input_jump', label: 'Jump', hint: 'Space', codes: ['Space'] },
  { kind: 'input_collect', label: 'Collect', hint: 'E', codes: ['KeyE'] },
  { kind: 'input_lane', label: 'Lane', hint: 'Q', codes: [], sharedCodes: ['KeyQ'] },
  { kind: 'input_dash', label: 'Dash', hint: 'Shift', codes: [], sharedCodes: ['ShiftLeft', 'ShiftRight'] },
];

const MESSAGE_LIMIT = 8;
const MESSAGE_SECONDS = 5;
const PULSE_SECONDS = 0.3;
/** Floor hits slower than this, in cm/s, make no sound. */
const SOFT_LANDING = 160;
const READOUT_SECONDS = 0.1;
/** A graph that fires on every Tick would otherwise buzz. */
const SHOT_SOUND_SECONDS = 0.09;
const SILENT: ArenaEvents = { overlap() {}, note() {} };

const STATUS_TEXT: Record<Status, string> = {
  stopped: 'Stopped',
  playing: 'Playing',
  paused: 'Paused',
  error: 'Stopped by an error',
};

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** Lights up nodes and wires straight on the DOM, because a Tick graph fires them every frame. */
class GraphPulses {
  private live = new Map<string, { element: Element | null; left: number }>();

  constructor(private readonly root: () => HTMLElement | null) {}

  fire(type: 'node' | 'edge', id: string): void {
    const selector = `.react-flow__${type}[data-id="${CSS.escape(id)}"]`;
    const pulse = this.live.get(selector);
    if (pulse?.element?.isConnected) {
      pulse.left = PULSE_SECONDS;
      return;
    }
    const element = this.root()?.querySelector(selector) ?? null;
    element?.setAttribute('data-pie-live', '');
    this.live.set(selector, { element, left: PULSE_SECONDS });
  }

  advance(delta: number): void {
    for (const [selector, pulse] of this.live) {
      pulse.left -= delta;
      if (pulse.left > 0) continue;
      pulse.element?.removeAttribute('data-pie-live');
      this.live.delete(selector);
    }
  }

  clear(): void {
    this.advance(Infinity);
  }
}

/** Unreal's on-screen debug text. Written to the DOM directly so Print String on Tick stays cheap. */
class DebugMessages {
  private lines: { text: string; count: number; age: number; element: HTMLElement }[] = [];
  private printed = 0;

  constructor(private readonly root: () => HTMLElement | null) {}

  print(text: string): void {
    const line = this.lines.find((entry) => entry.text === text);
    if (line) {
      line.count++;
      line.age = 0;
      line.element.textContent = `${text}  x${line.count}`;
      return;
    }
    const element = document.createElement('p');
    element.className = this.printed++ % 2 ? 'text-yellow-300' : 'text-cyan-300';
    element.textContent = text;
    this.root()?.prepend(element);
    this.lines.unshift({ text, count: 1, age: 0, element });
    this.lines.splice(MESSAGE_LIMIT).forEach((entry) => entry.element.remove());
  }

  advance(delta: number): void {
    this.lines = this.lines.filter((line) => {
      line.age += delta;
      line.element.style.opacity = String(Math.min(1, MESSAGE_SECONDS - line.age));
      if (line.age < MESSAGE_SECONDS) return true;
      line.element.remove();
      return false;
    });
  }

  clear(): void {
    this.advance(Infinity);
    this.printed = 0;
  }
}

export default function BlueprintPieViewport({
  getDocument,
  graphKey,
  startSignal,
  suspended,
  graded,
  arena: arenaId,
  onArenaChange,
  onLoadExample,
  graphRef,
  dock,
  expanded,
  onDockChange,
  onExpandedChange,
  onClose,
}: BlueprintPieViewportProps) {
  const reducedMotion = useReducedMotion();
  const preset = arenaPreset(arenaId);
  const [status, setStatus] = useState<Status>('stopped');
  const [error, setError] = useState('');
  const [playedKey, setPlayedKey] = useState('');
  const [snapKey, setSnapKey] = useState(0);
  const [focused, setFocused] = useState(false);

  const viewRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const variablesRef = useRef<HTMLDivElement>(null);
  const readoutRef = useRef<HTMLSpanElement>(null);

  const resultRef = useRef<HTMLDivElement>(null);
  const resultTextRef = useRef<HTMLElement>(null);

  const [firstGame] = useState(() => {
    const actor = new PieWorld();
    return { actor, arena: new PieArena(arenaId, actor, SILENT) };
  });
  const world = useRef(firstGame.actor);
  const arena = useRef(firstGame.arena);
  const vm = useRef<BlueprintVm | null>(null);
  const statusRef = useRef<Status>('stopped');
  const held = useRef(new Set<string>());
  /** Keys let go during a pause. The graph hears about them when play goes on. */
  const lateReleases = useRef(new Set<string>());
  const lastShot = useRef(-1);
  const readoutAge = useRef(0);
  const pausedByTab = useRef(false);
  const [pulses] = useState(() => new GraphPulses(() => graphRef.current));
  const [messages] = useState(() => new DebugMessages(() => messagesRef.current));

  const changeStatus = useCallback((next: Status) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const writeReadout = useCallback(() => {
    if (!readoutRef.current) return;
    const [x, y, z] = world.current.position.map((value) => Math.round(value) || 0);
    const { hud, preset: played } = arena.current;
    readoutRef.current.textContent = `X ${x}  Y ${y}  Z ${z}${played.id === 'free' ? '  ' : '\n'}${hud}`;
  }, []);

  const halt = useCallback(
    (next: Status) => {
      vm.current?.stop();
      vm.current = null;
      held.current.clear();
      lateReleases.current.clear();
      pulses.clear();
      changeStatus(next);
    },
    [changeStatus, pulses]
  );

  const stop = useCallback(() => {
    halt('stopped');
    setError('');
    messages.clear();
    variablesRef.current?.replaceChildren();
    world.current = new PieWorld();
    arena.current = new PieArena(arenaId, world.current, SILENT);
    lastShot.current = -1;
    if (resultRef.current) resultRef.current.hidden = true;
    writeReadout();
    setSnapKey((key) => key + 1);
  }, [arenaId, halt, messages, writeReadout]);

  const start = useCallback(() => {
    stop();
    const actor = new PieWorld(reducedMotion);
    world.current = actor;
    const game = new PieArena(arenaId, actor, {
      overlap: (tag) => vm.current?.overlap(tag),
      note: (note) => {
        const sound = useGameStore.getState().soundEnabled;
        if (note === 'crystal') playGemCollect(sound);
        else if (note === 'target') playToggleLatch(sound);
        else if (note === 'won') playLessonComplete(sound);
        else playError(sound);
        if (note === 'fell') messages.print('You fell. Back to the start.');
        if (note === 'hit') messages.print('A drone hit you.');
        // This runs inside the frame loop, so it writes to the page instead of setting state.
        if ((note === 'won' || note === 'lost') && resultRef.current && resultTextRef.current) {
          resultTextRef.current.textContent = note === 'won' ? 'You won!' : 'No lives left.';
          resultRef.current.hidden = false;
        }
        writeReadout();
      },
    });
    arena.current = game;
    const variableRows = new Map<string, HTMLElement>();
    const showVariable = (name: string, value: string | number | boolean) => {
      let row = variableRows.get(name);
      if (!row) {
        row = document.createElement('p');
        variableRows.set(name, row);
        variablesRef.current?.append(row);
      }
      row.textContent = `${name} = ${typeof value === 'number' ? Number(value.toFixed(2)) : value}`;
    };
    const machine = createBlueprintVm(getDocument(), {
      print: (text) => messages.print(text),
      addImpulse: (x, y, z) => {
        if (z > 0 && actor.grounded) playHeroJump(useGameStore.getState().soundEnabled);
        actor.addImpulse(x, y, z);
      },
      setLocation: (x, y, z) => actor.setLocation(x, y, z),
      getLocation: () => actor.location,
      onNode: (id) => pulses.fire('node', id),
      onWire: (id) => pulses.fire('edge', id),
      onVariable: showVariable,
      onAction: (kind) => {
        if (!actor.runCourseAction(kind)) messages.print('Picked up a crystal');
      },
      spawnPulse: () => {
        game.spawnPulse();
        if (lastShot.current >= 0 && game.time - lastShot.current < SHOT_SOUND_SECONDS) return;
        lastShot.current = game.time;
        playPieWhoosh(useGameStore.getState().soundEnabled);
      },
      onError: (message) => {
        setError(message);
        halt('error');
      },
    });
    vm.current = machine;
    setPlayedKey(graphKey);
    changeStatus('playing');
    machine.beginPlay();
    viewRef.current?.focus({ preventScroll: true });
  }, [arenaId, changeStatus, getDocument, graphKey, halt, messages, pulses, reducedMotion, stop, writeReadout]);

  const setPaused = useCallback(
    (paused: boolean) => {
      if (paused && statusRef.current === 'playing') changeStatus('paused');
      if (!paused && statusRef.current === 'paused') {
        changeStatus('playing');
        lateReleases.current.forEach((kind) => vm.current?.input(kind, 'released'));
        lateReleases.current.clear();
      }
    },
    [changeStatus]
  );

  const press = useCallback((kind: string) => {
    if (statusRef.current !== 'playing' || arena.current.outcome === 'lost' || held.current.has(kind)) return;
    held.current.add(kind);
    vm.current?.input(kind, 'pressed');
  }, []);

  const release = useCallback((kind: string) => {
    if (!held.current.delete(kind)) return;
    if (statusRef.current === 'paused') lateReleases.current.add(kind);
    else vm.current?.input(kind, 'released');
  }, []);

  const onFrame = useRef<(delta: number) => void>(() => {});
  onFrame.current = (delta) => {
    if (statusRef.current !== 'playing') return;
    // A slow frame slows the game down rather than letting the actor jump ahead.
    const dt = Math.min(delta, 0.05);
    pulses.advance(dt);
    messages.advance(dt);
    if (vm.current) arena.current.frame(vm.current, dt);
    if (world.current.impact > SOFT_LANDING) playHeroLand(useGameStore.getState().soundEnabled);
    readoutAge.current += dt;
    if (readoutAge.current >= READOUT_SECONDS) {
      readoutAge.current = 0;
      writeReadout();
    }
  };

  const latest = useRef({ start, stop });
  latest.current = { start, stop };
  const played = useRef({ startSignal: 0, arenaId });
  useEffect(() => {
    const before = played.current;
    played.current = { startSignal, arenaId };
    const asked = startSignal !== before.startSignal;
    if (!asked && arenaId === before.arenaId) return;
    // Another arena goes on playing if this one was. Otherwise it only appears.
    if (asked || statusRef.current === 'playing') latest.current.start();
    else latest.current.stop();
  }, [startSignal, arenaId]);
  // Strict Mode unmounts and mounts once more, which ends the game that just began. It has to begin again.
  useEffect(() => () => { played.current.startSignal = 0; }, []);

  useEffect(() => {
    if (suspended && statusRef.current !== 'stopped') stop();
  }, [suspended, stop]);

  useEffect(
    () => () => {
      vm.current?.stop();
      vm.current = null;
      pulses.clear();
    },
    [pulses]
  );

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        pausedByTab.current = statusRef.current === 'playing';
        setPaused(true);
      } else if (pausedByTab.current) {
        pausedByTab.current = false;
        setPaused(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [setPaused]);

  const active = status === 'playing' || status === 'paused';
  useEffect(() => {
    if (!active) return;
    const releaseAll = () => [...held.current].forEach(release);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const inView = Boolean(viewRef.current?.contains(target));
      if (event.code === 'Escape' && inView) {
        event.preventDefault();
        event.stopImmediatePropagation();
        stop();
        return;
      }
      const input = INPUTS.find(
        ({ codes, sharedCodes }) =>
          codes.includes(event.code) || (inView && sharedCodes?.includes(event.code))
      );
      if (!input) return;
      // Buttons need Space, and a focused graph node moves with the arrow keys.
      if (!inView && target?.closest('button,a,summary,[role="menu"],[role="dialog"],.react-flow__node')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) press(input.kind);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const input = INPUTS.find(
        ({ codes, sharedCodes }) => codes.includes(event.code) || sharedCodes?.includes(event.code)
      );
      if (input) release(input.kind);
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', releaseAll);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', releaseAll);
    };
  }, [active, press, release, stop]);

  const inputs = useMemo(() => {
    void graphKey;
    const graph = new GraphIndex(getDocument());
    return INPUTS.filter(({ kind }) => graph.ofKind(kind).length).map((input) => ({
      ...input,
      label: inputLabel(graph, input.kind, input.label),
    }));
  }, [getDocument, graphKey]);

  const stale = active && playedKey !== graphKey;
  const refocus = () => viewRef.current?.focus({ preventScroll: true });
  const iconButton = 'studio-tool !p-1.5 disabled:opacity-50';

  return (
    <section
      aria-label="Play in 3D"
      className="flex h-full min-h-0 min-w-0 flex-col bg-[#0a0f1c] text-slate-100"
    >
      <header className="flex shrink-0 flex-wrap items-center gap-1 border-b border-slate-700 bg-[#121a2b] px-2 py-1.5">
        <span className="mr-auto flex min-w-0 items-center gap-2 text-xs font-bold">
          <i
            aria-hidden="true"
            className={`size-2 shrink-0 rounded-full ${
              { playing: 'bg-emerald-400', paused: 'bg-amber-300', error: 'bg-rose-400', stopped: 'bg-slate-500' }[status]
            }`}
          />
          <span className="truncate" role="status">
            {STATUS_TEXT[status]}
          </span>
        </span>
        <select
          aria-label="Arena"
          title="Arena"
          value={arenaId}
          disabled={suspended}
          className="studio-tool max-w-40 cursor-pointer bg-slate-900 !px-2 !py-1 text-slate-100 disabled:opacity-50"
          onChange={(event) => onArenaChange(event.target.value as ArenaId)}
        >
          {ARENAS.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        {active ? (
          <>
            <button type="button" className={iconButton} aria-label="Stop" title="Stop (Esc)" onClick={stop}>
              <Square className="size-4 fill-current text-rose-300" />
            </button>
            <button
              type="button"
              className={iconButton}
              aria-label={status === 'paused' ? 'Resume' : 'Pause'}
              title={status === 'paused' ? 'Resume' : 'Pause'}
              onClick={() => {
                setPaused(status === 'playing');
                refocus();
              }}
            >
              {status === 'paused' ? <Play className="size-4" /> : <Pause className="size-4" />}
            </button>
            <button type="button" className={iconButton} aria-label="Restart" title="Restart" onClick={start}>
              <RotateCcw className="size-4" />
            </button>
          </>
        ) : (
          <button
            type="button"
            className="studio-tool flex items-center gap-1 !py-1 text-emerald-200 disabled:opacity-50"
            disabled={suspended}
            onClick={start}
          >
            <Play className="size-3.5 fill-current" /> Start
          </button>
        )}
        {!expanded && (
          <button
            type="button"
            className={`${iconButton} hidden md:block`}
            aria-label={dock === 'right' ? 'Dock below the graph' : 'Dock beside the graph'}
            title={dock === 'right' ? 'Dock below the graph' : 'Dock beside the graph'}
            onClick={() => onDockChange(dock === 'right' ? 'bottom' : 'right')}
          >
            {dock === 'right' ? <PanelBottom className="size-4" /> : <PanelRight className="size-4" />}
          </button>
        )}
        <button
          type="button"
          className={iconButton}
          aria-label={expanded ? 'Shrink 3D view' : 'Expand 3D view'}
          title={expanded ? 'Shrink' : 'Expand'}
          onClick={() => {
            onExpandedChange(!expanded);
            refocus();
          }}
        >
          {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </button>
        <button type="button" className={iconButton} aria-label="Close 3D view" title="Close" onClick={onClose}>
          <X className="size-4" />
        </button>
      </header>

      {preset.goalText && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-700 bg-[#0f1626] px-2.5 py-1.5 text-xs">
          <p className="min-w-0 flex-1 basis-48 font-semibold text-amber-200">{preset.goalText}</p>
          {onLoadExample && (
            <button
              type="button"
              className="studio-tool !py-1"
              title="Replaces the graph. Undo brings it back."
              disabled={suspended}
              onClick={onLoadExample}
            >
              Load example graph
            </button>
          )}
          <details className="basis-full text-slate-300">
            <summary className="cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-cyan-300">Which nodes help here?</summary>
            <p className="pt-1">{preset.hint}</p>
          </details>
        </div>
      )}

      <div
        ref={viewRef}
        tabIndex={0}
        role="group"
        aria-label="Game view. Keys: Space, A, D, arrow keys, E, Q and Shift. Escape stops."
        className="relative min-h-0 flex-1 overflow-hidden !outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-300"
        onPointerDown={refocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        <Canvas
          dpr={[1, 1.75]}
          frameloop={status === 'playing' ? 'always' : 'demand'}
          camera={{ position: [2.9, 2.5, 5.4], fov: 42, near: 0.05, far: 200 }}
        >
          <PieScene world={world} arena={arena} preset={preset} onFrame={onFrame} snapKey={snapKey} moving={!reducedMotion} />
        </Canvas>
        <div
          ref={messagesRef}
          className="pointer-events-none absolute left-2.5 top-2 max-w-[70%] space-y-0.5 break-words font-mono text-[13px] font-semibold leading-snug [text-shadow:0_1px_2px_#000,0_0_3px_#000]"
        />
        <div
          ref={variablesRef}
          className="pointer-events-none absolute right-2.5 top-2 max-w-[28%] break-words text-right font-mono text-xs text-slate-200 [text-shadow:0_1px_2px_#000]"
        />
        <span
          ref={readoutRef}
          title="Actor location in centimetres"
          className="pointer-events-none absolute bottom-2 left-2.5 whitespace-pre rounded bg-black/60 px-1.5 py-0.5 font-mono text-xs text-slate-100"
        >
          X 0  Y 0  Z 0
        </span>
        <div
          ref={resultRef}
          hidden
          role="status"
          className="absolute left-1/2 top-[18%] w-56 max-w-[80%] -translate-x-1/2 space-y-2 rounded-xl border border-amber-300 bg-slate-950/95 p-3 text-center text-sm"
        >
          <strong ref={resultTextRef} className="block text-base" />
          <button type="button" className="studio-tool" onClick={start}>
            Play again
          </button>
        </div>
        {active && !focused && (
          <span className="pointer-events-none pointer-coarse:hidden absolute bottom-2 right-2.5 rounded bg-black/70 px-1.5 py-0.5 text-xs text-slate-200">
            Click here for all keys
          </span>
        )}
        {status === 'error' && (
          <p
            role="alert"
            className="absolute inset-x-3 top-1/2 -translate-y-1/2 rounded-xl border border-rose-400 bg-rose-950/95 p-3 text-sm text-rose-50"
          >
            {error}
          </p>
        )}
      </div>

      <footer className="shrink-0 space-y-1.5 border-t border-slate-700 bg-[#121a2b] px-2 py-1.5 text-xs text-slate-300">
        {stale && (
          <p className="flex items-center gap-2 text-amber-200">
            The graph changed.
            <button type="button" className="studio-tool !py-1" onClick={start}>
              Restart to use it
            </button>
          </p>
        )}
        {inputs.length ? (
          <div className="flex flex-wrap gap-1.5">
            {inputs.map(({ kind, label, hint }) => (
              <button
                key={kind}
                type="button"
                disabled={status !== 'playing'}
                className="studio-tool min-h-9 flex-1 touch-none select-none !px-2 disabled:opacity-50"
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  press(kind);
                }}
                onPointerUp={() => release(kind)}
                onPointerCancel={() => release(kind)}
                onClick={(event) => {
                  // Keyboard and screen reader clicks arrive without a pointer.
                  if (event.detail) return;
                  press(kind);
                  release(kind);
                }}
              >
                {label} <kbd className="ml-1 font-mono text-slate-400">{hint}</kbd>
              </button>
            ))}
          </div>
        ) : (
          <p>Add an input event, such as InputAction Jump, to control the actor.</p>
        )}
        {graded && <p>Free play. This view does not check the lesson.</p>}
      </footer>
    </section>
  );
}
