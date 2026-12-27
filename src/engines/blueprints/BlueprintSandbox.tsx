'use client';
import {useReport} from "@/components/lesson/liveFeed";
import {graphAdvice} from "@/data/lessons/liveCoach";

import {scenarios} from '@/data/lessons/workshops';
import {arrangeGraph} from './arrange';
import {playCourse} from './runner';
import Playable from './Playable';
import {controls} from './runner';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useStoreApi,
  type Connection,
  type Edge,
  type OnConnectEnd,
  type OnConnectStart,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Box,
  CheckCircle2,
  ChevronDown,
  FileText,
  FlaskConical,
  Hammer,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Scan,
  Search,
  Square,
  Terminal,
  Trash2,
  Undo2,
  X,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Meter } from '@/components/ui/Progress';
import { getTrackMeta } from '@/data/lessons';
import { BlueprintNode } from './BlueprintNode';
import { CommentNode } from './CommentNode';
import { createBlueprintNode, variableNode, NODE_CATALOG } from './nodeCatalog';
import {
  compileBlueprintGraph,
  evaluateBlueprintTests,
  executeBlueprintGraph,
} from './blueprintEvaluator';
import {
  createHistory,
  logicKey,
  recordHistory,
  redoHistory,
  takeSnapshot,
  undoHistory,
  type GraphHistory,
} from './history';
import {
  connectionForSpawn,
  connectPins,
  createPendingPin,
  highlightActiveWire,
  isCompatibleConnection,
  styleWire,
  templatesForPin,
  variableActionsForPin,
  type PendingPin,
  type VariableType,
} from './wiring';
import {
  PIN_COLORS,
  type BlueprintActorSim,
  type BlueprintFlowNode,
  type BlueprintGraphState,
  type BlueprintLogEntry,
  type BlueprintNodeData,
  type BlueprintNodeKind,
  type BlueprintTestResult,
  type BlueprintTestSpec,
  type CommentNodeData,
} from './types';
import { useGameStore } from '@/store/useGameStore';
import { playCompileChime, playError, playMenuOpen, playWireSnap } from '@/lib/audio';
import { isPrimaryMod } from '@/lib/keymap';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { downloadBlob } from '@/lib/download';
import {
  parseBlueprintFile,
  serializeBlueprint,
  type BlueprintDocument,
} from './blueprintFile';
import { collectVariables } from './documentParts';
import { exportGameHtml } from './exportExecutableHtml';
import { toT3D } from './ue5ClipboardSerializer';
import { copyText, CppDialog, ManualCopyDialog, NoticeDialog, PasteGraphDialog } from './BlueprintDialogs';
import { BlueprintFileMenu, type FileAction } from './BlueprintFileMenu';
import { VariablesPanel } from './VariablesPanel';
import type { PieDock } from './BlueprintPieViewport';
import { arenaExample } from './arenaExamples';
import { ARENAS, arenaPreset, type ArenaId } from './pieArena';
import { useWorkspaceAccess } from '@/lib/creations';

const BlueprintPieViewport = dynamic(() => import('./BlueprintPieViewport'), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center bg-well text-[13px] text-ink-3">Opening the 3D view...</div>
  ),
});

const FILE_NAME = 'keycraft-blueprint';
const GAME_TITLE = 'My KeyCraft game';
const FILE_TYPES = ['.json', '.kcblueprint', '.t3d', '.txt'];
const MAX_FILE_BYTES = 4_000_000;
/** Below this width the 3D view opens under the graph instead of beside it. */
const ACCENT = getTrackMeta('blueprints').accentHex;
const SIDE_DOCK_WIDTH = 820;

type SandboxDialog =
  | { kind: 'paste' }
  | { kind: 'cpp'; doc: BlueprintDocument }
  | { kind: 'copy'; text: string }
  | { kind: 'notice'; title: string; message?: string; warnings?: string[] };

interface BlueprintSandboxProps {
  initialNodes?: BlueprintFlowNode[];
  initialEdges?: Edge[];
  testSpecs?: BlueprintTestSpec[];
  resetSignal?: number;
  onStateChange?: (state: BlueprintGraphState) => void;
}

const NODE_TYPES = {
  blueprintNode: BlueprintNode,
  commentNode: CommentNode,
};

function defaultInitialNodes(): BlueprintFlowNode[] {
  return [
    createBlueprintNode('event_begin_play', { x: 80, y: 140 }, 'begin-play', {
      locked: true,
    }),
  ];
}

/** Pane clicks this soon after a wire drop belong to the drop itself. */
const WIRE_DROP_CLICK_MS = 100;

/** Text fields keep their native undo; checkboxes have none, so the graph handles them. */
function hasNativeUndo(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return target.type !== 'checkbox';
  return target instanceof HTMLTextAreaElement || target.isContentEditable;
}

function pointerPosition(event: MouseEvent | TouchEvent): { x: number; y: number } | null {
  const point = 'changedTouches' in event ? event.changedTouches[0] : event;
  return point ? { x: point.clientX, y: point.clientY } : null;
}

function BlueprintCanvasInner({
  initialNodes,
  initialEdges,
  testSpecs,
  resetSignal = 0,
  onStateChange,
}: BlueprintSandboxProps) {
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const osMode = useGameStore((s) => s.osMode);
  const reducedMotion = useGameStore((s) => s.reducedMotion);
  const [trace,setTrace]=useState<string[]>([]);
  const [traceOpen,setTraceOpen]=useState(false);
  const [priorLayout,setPriorLayout]=useState<Map<string,{x:number;y:number}>|null>(null);
  const [navigatorOpen,setNavigatorOpen]=useState(false);
  const [execMs, setExecMs] = useState<number | null>(null);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [variablesOpen, setVariablesOpen] = useState(false);
  const [dialog, setDialog] = useState<SandboxDialog | null>(null);
  const [dropping, setDropping] = useState(false);
  const [pie, setPie] = useState<{ dock: PieDock; expanded: boolean } | null>(null);
  const [pieStart, setPieStart] = useState(0);
  const [arena, setArena] = useState<ArenaId>('free');
  const [filter,setFilter]=useState('');
  const { screenToFlowPosition, fitView } = useReactFlow();
  const flowStore = useStoreApi();

  const [nodes, setNodes, onNodesChange] = useNodesState<BlueprintFlowNode>(
    initialNodes ?? defaultInitialNodes()
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges ?? []);
  const [snap, setSnap] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [compiled, setCompiled] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [logs, setLogs] = useState<BlueprintLogEntry[]>([]);
  const course = testSpecs?.find(t=>t.kind==='course')?.value;
  const map = typeof course==='string' ? course : '';
  const runner = playCourse(map,logs);
  const task=testSpecs?.find(t=>t.scratch&&t.kind==='scenario');
  const game=testSpecs?.find(t=>t.kind==='interactive');
  const [bindings,bind]=useState<Record<string,string>|null>(null);
  const expectedActions:string[]=task?JSON.parse(String(task.value)):[];
  const playback=logs.filter(l=>l.type==='exec'||l.type==='print');
  const mismatch=playback.findIndex((l,i)=>l.message!==expectedActions[i]);
  const cursor=mismatch<0?playback.length:mismatch;
  const [showCoach,setCoach]=useState(true);
  // On a phone the open log would cover the starter graph. A test run opens it.
  const [logOpen, setLogOpen] = useState(() => !map && window.innerWidth >= 640);
  const [testResults, setTestResults] = useState<BlueprintTestResult[] | null>(null);
  const [actorSim, setActorSim] = useState<BlueprintActorSim>({
    jumped: false,
    moved: false,
    lastPrint: null,
  });
  const [heldKeyDisplay, setHeldKeyDisplay] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);

  // Context-Sensitive Right-Click Menu state
  const [contextMenu, setContextMenu] = useState<{
    screenX: number;
    screenY: number;
    flowPos: { x: number; y: number };
    pin?: PendingPin;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);
  const flowRef = useRef<HTMLDivElement>(null);
  const heldKeyRef = useRef<string | null>(null);
  const resume=useRef<(()=>void)|null>(null),step=useRef(false),runId=useRef(0);
  const [paused,pause]=useState(false),[watch,setWatch]=useState('Ready'),[wire,setWire]=useState('');
  const [variables,updateVariables]=useState<Record<string,VariableType>>(()=>{
    // A graph that names one variable with two types has no single right list, so it starts empty.
    try{return collectVariables(initialNodes??[])}catch{return {}}
  });
  const variablesRef=useRef(variables);
  variablesRef.current=variables;
  const shellRef=useRef<HTMLDivElement>(null);
  const fileButtonRef=useRef<HTMLButtonElement>(null);
  const fileInputRef=useRef<HTMLInputElement>(null);
  useEffect(()=>()=>{runId.current++;resume.current?.()},[]);
  const stopPlayRef = useRef(false);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const compiledRef = useRef(compiled);
  const logsRef = useRef(logs);

  nodesRef.current = nodes;
  edgesRef.current = edges;
  compiledRef.current = compiled;
  logsRef.current = logs;

  const pendingPinRef = useRef<PendingPin | null>(null);
  const wireDropAtRef = useRef(0);
  const historyRef = useRef<GraphHistory | null>(null);
  historyRef.current ??= createHistory(takeSnapshot(nodes, edges));
  const wasDraggingRef = useRef(false);
  const [historyDepth, setHistoryDepth] = useState({ undo: 0, redo: 0 });

  const commitHistory = useCallback((history: GraphHistory) => {
    historyRef.current = history;
    const undo = history.past.length;
    const redo = history.future.length;
    setHistoryDepth((prev) => (prev.undo === undo && prev.redo === redo ? prev : { undo, redo }));
  }, []);

  // Record every document edit, whichever control made it. A drag or resize is recorded once, on release.
  // Declared before the reset effect so a reset always has the last word on the history.
  useEffect(() => {
    if (nodes.some((n) => n.dragging || n.resizing)) {
      wasDraggingRef.current = true;
      return;
    }
    const coalesce = !wasDraggingRef.current;
    wasDraggingRef.current = false;
    const history = historyRef.current!;
    const next = recordHistory(history, takeSnapshot(nodes, edges, variables), { coalesce });
    if (next !== history) commitHistory(next);
  }, [nodes, edges, variables, commitHistory]);

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToast({ text, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 2400);
  }, []);

  const emitState = useCallback(
    (
      nextNodes: BlueprintFlowNode[],
      nextEdges: Edge[],
      nextCompiled: boolean,
      nextLogs: BlueprintLogEntry[],
      lastAction: string | null,
      nextTestResults?: BlueprintTestResult[],
      allTestsPassed?: boolean
    ) => {
      if (!onStateChange) return;
      queueMicrotask(() => {
        onStateChange({
          nodes: nextNodes,
          edges: nextEdges,
          compiled: nextCompiled,
          logs: nextLogs,
          lastAction,
          testResults: nextTestResults,
          allTestsPassed,
        });
      });
    },
    [onStateChange]
  );

  // Attach inline value/title change handlers to nodes
  const hydrateNodeCallbacks = useCallback(
    (rawNodes: BlueprintFlowNode[]): BlueprintFlowNode[] =>
      rawNodes.map((n) => {
        if (n.type === 'commentNode') {
          return {
            ...n,
            data: {
              ...(n.data as CommentNodeData),
              onTitleChange: (nodeId: string, title: string) => {
                setNodes((prev) =>
                  prev.map((item) =>
                    item.id === nodeId
                      ? { ...item, data: { ...item.data, title } }
                      : item
                  )
                );
              },
            },
          };
        }
        return {
          ...n,
          data: {
            ...(n.data as BlueprintNodeData),
            toggleBreak:()=>setNodes(list=>list.map(item=>item.id===n.id?{...item,data:{...item.data,breakpoint:!item.data.breakpoint}}:item)),
            onValueChange: (nodeId: string, key: string, value: string | number | boolean) => {
              setCompiled(false);
              setNodes((prev) =>
                prev.map((item) =>
                  item.id === nodeId
                    ? {
                        ...item,
                        data: {
                          ...(item.data as BlueprintNodeData),
                          values: {
                            ...(item.data as BlueprintNodeData).values,
                            [key]: value,
                          },
                        },
                      }
                    : item
                )
              );
            },
          },
        };
      }),
    [setNodes]
  );

  // Reset graph when lesson step changes
  useEffect(() => {
    const startNodes = hydrateNodeCallbacks(initialNodes ?? defaultInitialNodes());
    const startEdges = initialEdges ?? [];
    setTrace([]);
    setPriorLayout(null);
    commitHistory(createHistory(takeSnapshot(startNodes, startEdges, variablesRef.current)));
    setNodes(startNodes);
    setEdges(startEdges);
    setCompiled(false);
    setLogs([]);
    setTestResults(null);
    setActorSim({ jumped: false, moved: false, lastPrint: null });
    setContextMenu(null);
    runId.current++;resume.current?.();resume.current=null;pause(false);step.current=false;setWire("");stopPlayRef.current = true;
    setIsPlaying(false);
  }, [initialNodes, initialEdges, resetSignal, commitHistory, hydrateNodeCallbacks, setNodes, setEdges]);

  const placeNode = useCallback(
    (node: BlueprintFlowNode, actionTag: string, pin?: PendingPin) => {
      playWireSnap(soundEnabled);
      const created = hydrateNodeCallbacks([node])[0];
      const nextNodes = [...nodesRef.current, created];
      const sourceExists = pin && nodesRef.current.some((n) => n.id === pin.nodeId);
      const connection = sourceExists ? connectionForSpawn(pin, created) : null;
      const nextEdges = connection ? connectPins(edgesRef.current, connection) : edgesRef.current;
      setNodes(nextNodes);
      if (connection) setEdges(nextEdges);
      setCompiled(false);
      emitState(nextNodes, nextEdges, false, logsRef.current, actionTag);
    },
    [emitState, hydrateNodeCallbacks, setEdges, setNodes, soundEnabled]
  );

  const spawnNodeAt = useCallback(
    (
      kind: BlueprintNodeKind,
      flowPos: { x: number; y: number },
      actionTag: string,
      pin?: PendingPin
    ) => placeNode(createBlueprintNode(kind, flowPos), actionTag, pin),
    [placeNode]
  );

  const rejectConnection = useCallback(() => {
    playError(soundEnabled);
    showToast('Incompatible pin types! Match pin colors/shapes.', 'error');
  }, [showToast, soundEnabled]);

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!isCompatibleConnection(connection)) {
        rejectConnection();
        return;
      }
      playWireSnap(soundEnabled);
      const nextEdges = connectPins(edgesRef.current, connection);
      setEdges(nextEdges);
      setCompiled(false);
      emitState(nodesRef.current, nextEdges, false, logsRef.current, 'connect-pin');
    },
    [emitState, rejectConnection, setEdges, soundEnabled]
  );

  const openNodeMenu = useCallback(
    (point: { x: number; y: number }, pin?: PendingPin) => {
      playMenuOpen(soundEnabled);
      const rect = containerRef.current?.getBoundingClientRect();
      setSearchQuery('');
      setContextMenu({
        screenX: point.x - (rect?.left ?? 0),
        screenY: point.y - (rect?.top ?? 0),
        flowPos: screenToFlowPosition(point),
        pin,
      });
    },
    [screenToFlowPosition, soundEnabled]
  );

  const onConnectStart = useCallback<OnConnectStart>((_event, { nodeId, handleId, handleType }) => {
    pendingPinRef.current = createPendingPin(nodeId, handleId, handleType);
    setContextMenu(null);
  }, []);

  // Dropping a wire on empty canvas offers the nodes that can take it
  const onConnectEnd = useCallback<OnConnectEnd>(
    (event, connectionState) => {
      const pin = pendingPinRef.current;
      pendingPinRef.current = null;
      const point = pointerPosition(event);
      if (!pin || !point || connectionState.isValid) return;

      // Touch events keep the element they started on, so look up what is under the finger.
      const dropped = document.elementFromPoint(point.x, point.y);
      if (!dropped || !containerRef.current?.contains(dropped)) return;
      if (dropped.closest('.react-flow__node-blueprintNode')) {
        const onOtherPin =
          dropped.closest('.react-flow__handle') &&
          connectionState.toNode &&
          connectionState.toNode.id !== pin.nodeId;
        if (onOtherPin) rejectConnection();
        return;
      }
      if (!dropped.closest('.react-flow__pane')) return;

      wireDropAtRef.current = performance.now();
      openNodeMenu(point, pin);
    },
    [openNodeMenu, rejectConnection]
  );

  const travelHistory = useCallback(
    (direction: 'undo' | 'redo') => {
      const history = historyRef.current;
      if (!history || isPlaying || bindings) return;
      if (nodesRef.current.some((n) => n.dragging || n.resizing)) return;
      const next = direction === 'undo' ? undoHistory(history) : redoHistory(history);
      if (next === history) return;

      const { present } = next;
      const sameLogic =
        logicKey(present) === logicKey({ nodes: nodesRef.current, edges: edgesRef.current });
      const nextCompiled = compiledRef.current && sameLogic;
      const nextNodes = hydrateNodeCallbacks(present.nodes);
      commitHistory(next);
      setNodes(nextNodes);
      setEdges(present.edges);
      setCompiled(nextCompiled);
      setPriorLayout(null);
      setContextMenu(null);
      if (present.variables) updateVariables(present.variables);
      emitState(nextNodes, present.edges, nextCompiled, logsRef.current, direction);
    },
    [bindings, commitHistory, emitState, hydrateNodeCallbacks, isPlaying, setEdges, setNodes]
  );

  // Safeguard 2: Always use screenToFlowPosition for B/S/D + Left Click
  const onPaneClick = useCallback(
    (e: React.MouseEvent) => {
      if (performance.now() - wireDropAtRef.current < WIRE_DROP_CLICK_MS) return;
      setContextMenu(null);
      const held = heldKeyRef.current;
      if (!held) return;
      const flowPos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      if (held === 'b') {
        spawnNodeAt('branch', flowPos, 'spawn-branch');
      } else if (held === 's') {
        spawnNodeAt('sequence', flowPos, 'spawn-sequence');
      } else if (held === 'd') {
        spawnNodeAt('delay', flowPos, 'spawn-delay');
      }
    },
    [screenToFlowPosition, spawnNodeAt]
  );

  // Safeguard 2: Right-Click Context Menu using screenToFlowPosition
  const onPaneContextMenu = useCallback(
    (e: React.MouseEvent | MouseEvent) => {
      e.preventDefault();
      openNodeMenu({ x: e.clientX, y: e.clientY });
    },
    [openNodeMenu]
  );

  // Mod + Z -> Undo, Mod + Shift + Z or Mod + Y -> Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || hasNativeUndo(e.target)) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      e.preventDefault();
      travelHistory(key === 'y' || e.shiftKey ? 'redo' : 'undo');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [travelHistory]);

  // UE5 Keyboard Shortcuts: B/S/D hold, C comment, Q align, Mod+D duplicate, Delete
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const key = e.key.toLowerCase();

      if ((key === 'b' || key === 's' || key === 'd') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        heldKeyRef.current = key;
        setHeldKeyDisplay(key === 'b' ? 'Branch' : key === 's' ? 'Sequence' : 'Delay');
      }

      // Mod + D -> Duplicate selected nodes
      if (isPrimaryMod(e, osMode) && key === 'd') {
        e.preventDefault();
        const selected = nodesRef.current.filter(
          (n) => n.selected && n.type === 'blueprintNode' && !(n.data as BlueprintNodeData).locked
        );
        if (selected.length === 0) return;
        playWireSnap(soundEnabled);
        const clones = hydrateNodeCallbacks(
          selected.map((n) => {
            const d = n.data as BlueprintNodeData;
            return createBlueprintNode(
              d.kind,
              { x: n.position.x + 48, y: n.position.y + 48 },
              undefined,
              { values: { ...d.values } }
            );
          })
        );
        const nextNodes = [
          ...nodesRef.current.map((n) => ({ ...n, selected: false })),
          ...clones.map((c) => ({ ...c, selected: true })),
        ];
        setNodes(nextNodes);
        setCompiled(false);
        emitState(nextNodes, edgesRef.current, false, logsRef.current, 'duplicate-node');
        return;
      }

      // C -> Wrap selected nodes in a resizable Comment Box
      if (key === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const selected = nodesRef.current.filter((n) => n.selected && n.type === 'blueprintNode');
        const targets = selected.length > 0 ? selected : nodesRef.current.filter((n) => n.type === 'blueprintNode');
        if (targets.length === 0) return;

        playWireSnap(soundEnabled);
        const minX = Math.min(...targets.map((n) => n.position.x)) - 36;
        const minY = Math.min(...targets.map((n) => n.position.y)) - 48;
        const maxX = Math.max(...targets.map((n) => n.position.x + 230)) + 36;
        const maxY = Math.max(...targets.map((n) => n.position.y + 130)) + 36;

        const commentNode: BlueprintFlowNode = hydrateNodeCallbacks([
          {
            id: `comment-${Date.now()}`,
            type: 'commentNode',
            position: { x: minX, y: minY },
            style: { width: Math.max(280, maxX - minX), height: Math.max(170, maxY - minY) },
            zIndex: -1,
            data: { title: 'Blueprint Logic' },
          },
        ])[0];

        const nextNodes = [commentNode, ...nodesRef.current];
        setNodes(nextNodes);
        emitState(nextNodes, edgesRef.current, compiledRef.current, logsRef.current, 'comment-box');
        return;
      }

      // Q -> Straighten / Align selected nodes horizontally
      if (key === 'q' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const selected = nodesRef.current.filter((n) => n.selected && n.type === 'blueprintNode');
        const targets = selected.length >= 2 ? selected : nodesRef.current.filter((n) => n.type === 'blueprintNode');
        if (targets.length < 2) return;

        playWireSnap(soundEnabled);
        const avgY = Math.round(
          targets.reduce((sum, n) => sum + n.position.y, 0) / targets.length
        );
        const targetIds = new Set(targets.map((t) => t.id));
        const nextNodes = nodesRef.current.map((n) =>
          targetIds.has(n.id) ? { ...n, position: { ...n.position, y: avgY } } : n
        );
        setNodes(nextNodes);
        showToast('Aligned selected Blueprint wires (Q)');
        emitState(nextNodes, edgesRef.current, compiledRef.current, logsRef.current, 'align-wires');
        return;
      }

      // Delete / Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const deletableIds = new Set(
          nodesRef.current
            .filter((n) => n.selected && !(n.data as BlueprintNodeData).locked)
            .map((n) => n.id)
        );
        const selectedEdgeIds = new Set(edgesRef.current.filter((ed) => ed.selected).map((ed) => ed.id));
        if (deletableIds.size === 0 && selectedEdgeIds.size === 0) return;
        e.preventDefault();
        const nextNodes = nodesRef.current.filter((n) => !deletableIds.has(n.id));
        const nextEdges = edgesRef.current.filter(
          (ed) =>
            !selectedEdgeIds.has(ed.id) &&
            !deletableIds.has(ed.source) &&
            !deletableIds.has(ed.target)
        );
        setNodes(nextNodes);
        setEdges(nextEdges);
        setCompiled(false);
        emitState(nextNodes, nextEdges, false, logsRef.current, 'delete-node');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (heldKeyRef.current === key) {
        heldKeyRef.current = null;
        setHeldKeyDisplay(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [emitState, hydrateNodeCallbacks, osMode, setEdges, setNodes, showToast, soundEnabled]);

  const handleCompile = useCallback(() => {
    const res = compileBlueprintGraph(nodesRef.current, edgesRef.current);
    if (res.ok) {
      playCompileChime(soundEnabled);
      setCompiled(true);
      showToast(res.message, 'info');
      emitState(nodesRef.current, edgesRef.current, true, logsRef.current, 'compile');
    } else {
      playError(soundEnabled);
      setCompiled(false);
      showToast(res.message, 'error');
    }
  }, [emitState, showToast, soundEnabled]);

  const menuPin = contextMenu?.pin;
  const menuTemplates = useMemo(
    () => (menuPin ? templatesForPin(NODE_CATALOG, menuPin) : NODE_CATALOG),
    [menuPin]
  );
  const signature=JSON.stringify([nodes.map(n=>[n.id,n.data.kind,n.data.values]),edges.map(e=>[e.source,e.sourceHandle,e.target,e.targetHandle])]);
  useReport('blueprints',(c,steps)=>{
    const failure=testResults?.find(r=>!r.passed)?.detail;
    const advise=(menu:boolean)=>graphAdvice(nodes,edges,menu,searchQuery,failure,c,steps);
    const advice=advise(!!contextMenu);
    // A pin-filtered menu may not list the node the coach wants; ask for the canvas instead.
    const hidden=menuPin&&advice?.target.startsWith('node-')&&!menuTemplates.some(t=>'node-'+t.kind===advice.target);
    const current=hidden?advise(false):advice;
    const latest=edges.at(-1);
    const title=(id:string)=>nodes.find(n=>n.id===id)?.data.title;
    const path=latest?title(latest.source)+' to '+title(latest.target):nodes.at(-1)?.data.title;
    return current&&{...current,observation:nodes.length+' nodes / '+edges.length+' wires'+(path?' / '+path:'')};

  },[signature,contextMenu,searchQuery,testResults]);
  const priorSignature=useRef(signature);
  useEffect(()=>{
    if(priorSignature.current===signature)return;
    priorSignature.current=signature;
    if(testSpecs?.some(t=>t.kind==='scenario')){
      setTestResults(null);if(testSpecs.some(t=>t.scratch))setLogs([]);
      emitState(nodesRef.current,edgesRef.current,false,[],'edited');
      if(isPlaying){runId.current++;resume.current?.();resume.current=null;pause(false);setWire('');setIsPlaying(false);
        setNodes(prev=>prev.map(n=>n.data.isExecuting?{...n,data:{...n.data,isExecuting:false}}:n))}
    }
  },[signature,emitState,testSpecs,isPlaying,setNodes]);
  const handlePlay = useCallback(async () => {
    if (isPlaying) return;
    if(game){
      const advanced=String(game.value).includes('#');
      const input=controls(nodesRef.current,edgesRef.current,advanced);
      if(String(game.value).includes('~~')&&!input?.KeyD){showToast('Wire Input Dash to Dash three tiles for this course.','error');return}
      if(!input||input.ArrowRight!=='runner_step'||input.Space!=='runner_jump'||input.KeyE!=='runner_take'||(advanced&&input.KeyQ!=='runner_lane')){
        showToast('Connect Right → Step, Jump (Pressed) → Leap and Collect → Pick up. Optional pairs: Dash → Dash three tiles, Back → Step backward.'+(advanced?' Lane → Switch lane.':''),'error');return;
      }
      setLogOpen(false);bind(input);return;
    }
    const comp = compileBlueprintGraph(nodesRef.current, edgesRef.current);
    if (!comp.ok) {
      playError(soundEnabled);
      showToast(comp.message, 'error');
      return;
    }

    setCompiled(true);
    setTrace([]);
    setTestResults(null);setIsPlaying(true);
    setLogOpen(!map);
    setLogs([]);
    stopPlayRef.current = false;
    const t0 = performance.now();

    const token=++runId.current;
    const finalLogs = await executeBlueprintGraph(nodesRef.current, edgesRef.current, {
      onWire:(id)=>{if(token===runId.current)setWire(id)},
      beforeStep:async(id,path,vars)=>{
        if(token!==runId.current)return;setWatch(path.join(' → ')+' · '+JSON.stringify(vars));
        if(step.current||nodesRef.current.find(n=>n.id===id)?.data.breakpoint){
          setLogOpen(true);pause(true);
          await new Promise<void>(done=>{resume.current=done});
        }
      },
      onActiveNode: (activeId) => {
        if(token!==runId.current)return;if(activeId) setTrace(prev=>[...prev,activeId]);
        setNodes((prev) =>
          prev.map((n) =>
            n.type === 'blueprintNode'
              ? { ...n, data: { ...n.data, isExecuting: n.id === activeId } }
              : n
          )
        );
      },
      onLog: (entry) => {if(token!==runId.current)return;
        setLogs((prev) => [...prev, entry]);
      },
      shouldStop: () => token!==runId.current||stopPlayRef.current,
    });

    if(token!==runId.current)return;step.current=false;setWire("");
    const evaluated = evaluateBlueprintTests(
      nodesRef.current,
      edgesRef.current,
      true,
      finalLogs,
      testSpecs
    );
    setActorSim(evaluated.actorSim);
    setTestResults(evaluated.results);
    setExecMs(Math.max(1, Math.round(performance.now() - t0)));

    setIsPlaying(false);
    emitState(
      nodesRef.current,
      edgesRef.current,
      true,
      finalLogs,
      'compile-and-play',
      evaluated.results,
      evaluated.passed
    );
  }, [emitState, isPlaying, setNodes, showToast, soundEnabled, testSpecs, map,game]);

  const handleStop = useCallback(() => {
    runId.current++;resume.current?.();resume.current=null;pause(false);step.current=false;setWire("");stopPlayRef.current = true;
    setIsPlaying(false);
    setNodes((prev) =>
      prev.map((n) =>
        n.type === 'blueprintNode'
          ? { ...n, data: { ...n.data, isExecuting: false } }
          : n
      )
    );
  }, [setNodes]);

  // Course games have their own playtest, so the free 3D view would only compete with it.
  const canPlay3d = !game && !map;
  // A file could hold a finished answer or drop the nodes a challenge starts with.
  const graded = Boolean(testSpecs || onStateChange);
  const canOpen = !graded;

  const getDocument = useCallback((): BlueprintDocument => {
    const { nodes: cleanNodes, edges: cleanEdges } = takeSnapshot(nodesRef.current, edgesRef.current);
    return { nodes: cleanNodes, edges: cleanEdges, variables: variablesRef.current };
  }, []);

  /** Frames the graph once React Flow has measured the new nodes or the new canvas size. */
  const frameSoon = useCallback(() => {
    let tries = 0;
    const attempt = () => {
      const { width, height } = flowStore.getState();
      const canvas = flowRef.current;
      const ready =
        width === canvas?.clientWidth &&
        height === canvas?.clientHeight &&
        nodesRef.current.every((node) => node.measured?.width);
      if (!ready && ++tries <= 40) {
        setTimeout(attempt, 40);
        return;
      }
      // Keep clear of the bottom row.
      void fitView({
        padding: { top: '32px', bottom: '64px', left: '32px', right: '32px' },
        maxZoom: 1.2,
        duration: reducedMotion ? 0 : 250,
      });
    };
    setTimeout(attempt, 40);
  }, [fitView, flowStore, reducedMotion]);

  const playIn3d = () => {
    if (!pie) {
      const wide = (shellRef.current?.clientWidth ?? 0) >= SIDE_DOCK_WIDTH;
      setPie({ dock: wide ? 'right' : 'bottom', expanded: false });
      frameSoon();
    }
    // The 3D view prints on screen, and the graph needs the room.
    setLogOpen(false);
    setPieStart((count) => count + 1);
  };

  const openDocument = (doc: BlueprintDocument) => {
    handleStop();
    // Opening is always one undo step of its own, never merged into the typing before it.
    wasDraggingRef.current = true;
    setNodes(hydrateNodeCallbacks(doc.nodes));
    setEdges(doc.edges.map(styleWire));
    updateVariables(doc.variables);
    setCompiled(false);
    setTestResults(null);
    setTrace([]);
    setLogs([]);
    setPriorLayout(null);
    setContextMenu(null);
    frameSoon();
  };

  useWorkspaceAccess('blueprints', graded || game || map ? null : {
    read: () => ({ graph: serializeBlueprint(getDocument()), arena }),
    open: (data) => {
      const saved = data as { graph?: unknown; arena?: unknown };
      const { doc } = parseBlueprintFile(String(saved.graph ?? ''));
      openDocument(doc);
      setArena(arenaPreset(String(saved.arena)).id);
    },
  });

  /** Opens the small graph that comes with an arena and picks that arena. */
  const openExample = (id: ArenaId) => {
    const doc = arenaExample(id);
    if (!doc) return;
    openDocument(doc);
    setArena(id);
    showToast(`Loaded the ${arenaPreset(id).label} example`);
  };

  /** Opens graph text. Returns the reason when it cannot. */
  const openText = (text: string): string | null => {
    try {
      const { doc, warnings } = parseBlueprintFile(text);
      openDocument(doc);
      setDialog(warnings.length ? { kind: 'notice', title: 'Graph opened with changes', warnings } : null);
      if (!warnings.length) showToast(`Opened ${doc.nodes.length} nodes`);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'This is not a Blueprint graph.';
    }
  };

  const openFile = async (file: File) => {
    const refuse = (message: string) =>
      setDialog({ kind: 'notice', title: `Could not open ${file.name}`, message });
    if (!FILE_TYPES.some((type) => file.name.toLowerCase().endsWith(type))) {
      refuse(`Choose a ${FILE_TYPES.join(', ')} file.`);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      refuse('This file is too large to be a Blueprint graph.');
      return;
    }
    try {
      const problem = openText(await file.text());
      if (problem) refuse(problem);
    } catch {
      refuse('The browser could not read this file.');
    }
  };

  const saveFile = () => {
    const text = serializeBlueprint(getDocument());
    downloadBlob(new Blob([text], { type: 'application/json' }), `${FILE_NAME}.kcblueprint.json`);
    showToast('Saved the graph file');
  };

  const copyOrShow = async (text: string, success: string, warnings: string[] = []) => {
    if (!(await copyText(text))) setDialog({ kind: 'copy', text });
    else if (warnings.length) setDialog({ kind: 'notice', title: success, warnings });
    else showToast(success);
  };

  const runFileAction = (action: FileAction) => {
    switch (action) {
      case 'open':
        fileInputRef.current?.click();
        break;
      case 'paste':
        setDialog({ kind: 'paste' });
        break;
      case 'save':
        saveFile();
        break;
      case 'copy-graph':
        void copyOrShow(serializeBlueprint(getDocument()), 'Copied the graph');
        break;
      case 'copy-ue5': {
        const { text, warnings } = toT3D(getDocument());
        void copyOrShow(text, 'Copied. Paste it into an Unreal Event Graph.', warnings);
        break;
      }
      case 'download-t3d': {
        const { text, warnings } = toT3D(getDocument());
        downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${FILE_NAME}.t3d`);
        if (warnings.length) setDialog({ kind: 'notice', title: 'Downloaded the .t3d file', warnings });
        else showToast('Downloaded the .t3d file');
        break;
      }
      case 'export-game':
        downloadBlob(new Blob([exportGameHtml(getDocument(), GAME_TITLE, arena)], { type: 'text/html;charset=utf-8' }), 'keycraft-game.html');
        showToast(`Exported with the ${arenaPreset(arena).label}. Open the file in any browser to play.`);
        break;
      case 'cpp':
        setDialog({ kind: 'cpp', doc: getDocument() });
        break;
    }
  };

  const query = searchQuery.trim().toLowerCase();
  const filteredCatalog = menuTemplates.filter(
    (n) => n.title.toLowerCase().includes(query) || n.category.toLowerCase().includes(query)
  );
  const variableActions = (menuPin ? variableActionsForPin(variables, menuPin) : []).filter(
    ({ name, setter }) => `${setter ? 'set' : 'get'} ${name}`.toLowerCase().includes(query)
  );
  const shownEdges = useMemo(
    () => highlightActiveWire(edges, wire, reducedMotion),
    [edges, wire, reducedMotion]
  );
  const shortcutKey = osMode === 'mac' ? 'Cmd' : 'Ctrl';
  const historyLocked = isPlaying || bindings !== null;

  return (
    <div
      ref={shellRef}
      style={{ '--accent': ACCENT } as React.CSSProperties}
      className={`graph-room relative flex h-full w-full select-none ${pie?.dock === 'bottom' ? 'flex-col' : ''}`}
    >
    <div
      ref={containerRef}
      className="relative flex min-h-0 min-w-0 flex-1 flex-col [container-type:inline-size]"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        // Without this the browser would leave the page to show the file.
        e.preventDefault();
        e.dataTransfer.dropEffect = canOpen ? 'copy' : 'none';
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDropping(false);
        const file = e.dataTransfer.files[0];
        if (file && canOpen) void openFile(file);
      }}
    >
      <div className="work-toolbar">
        <div>
          <Button
            size="sm"
            data-compiled={compiled}
            icon={compiled ? <CheckCircle2 className="text-ok" aria-hidden /> : <Hammer className="text-warn" aria-hidden />}
            title={compiled ? 'Compiled' : 'Check the graph for mistakes'}
            onClick={(e) => {
              blurOnClick(e);
              handleCompile();
            }}
          >
            Compile
          </Button>

          {!isPlaying ? graded && (
            <Button
              size="sm"
              variant={testResults?.length && testResults.every((r) => r.passed) ? 'secondary' : 'primary'}
              data-guide="play"
              icon={<Play aria-hidden />}
              onClick={(e) => {
                blurOnClick(e);
                handlePlay();
              }}
            >
              Play
            </Button>
          ) : (
            <Button
              size="sm"
              variant="danger"
              icon={<Square aria-hidden />}
              onClick={(e) => {
                blurOnClick(e);
                handleStop();
              }}
            >
              Stop
            </Button>
          )}

          <Button
            size="sm"
            data-guide="test"
            icon={<FlaskConical aria-hidden />}
            onClick={(e) => {
              blurOnClick(e);
              handlePlay();
            }}
          >
            Test &amp; Check
          </Button>

          {canPlay3d && (
            <Button
              size="sm"
              variant={graded ? 'secondary' : 'primary'}
              icon={<Box aria-hidden />}
              disabled={isPlaying}
              title={graded ? 'Try the graph in a live 3D view. This does not check the lesson.' : 'Run the graph in a live 3D view'}
              onClick={playIn3d}
            >
              Play in 3D
            </Button>
          )}
          <span className="ui-divider" aria-hidden />
          <Button
            size="sm"
            icon={<Plus aria-hidden />}
            onClick={(e) => {
              blurOnClick(e);
              playMenuOpen(soundEnabled);
              const existingCount = nodesRef.current.length;
              setSearchQuery('');
              setContextMenu({
                screenX: 16,
                screenY: 56,
                flowPos: { x: 340 + (existingCount - 1) * 40, y: 135 + ((existingCount - 1) % 3) * 45 },
              });
            }}
          >
            Add Node
          </Button>
        </div>

        <div>
          <IconButton label="Undo" shortcut={`${shortcutKey}+Z`} disabled={historyLocked || historyDepth.undo === 0} onClick={() => travelHistory('undo')}><Undo2 aria-hidden /></IconButton>
          <IconButton label="Redo" shortcut={`${shortcutKey}+Shift+Z`} disabled={historyLocked || historyDepth.redo === 0} onClick={() => travelHistory('redo')}><Redo2 aria-hidden /></IconButton>
          <span className="ui-divider" aria-hidden />
          <Button
            ref={fileButtonRef}
            size="sm"
            variant="ghost"
            icon={<FileText aria-hidden />}
            aria-expanded={fileMenuOpen}
            aria-controls="blueprint-file-menu"
            onClick={() => setFileMenuOpen((open) => !open)}
          >
            File <ChevronDown aria-hidden />
          </Button>
          <IconButton label="Find node" aria-pressed={navigatorOpen} onClick={()=>setNavigatorOpen(v=>!v)}><Search aria-hidden /></IconButton>
          <IconButton label="Frame all" onClick={frameSoon}><Scan aria-hidden /></IconButton>
          <Button
            size="sm"
            variant="ghost"
            icon={<Terminal aria-hidden />}
            aria-pressed={logOpen}
            onClick={(e) => {
              blurOnClick(e);
              setLogOpen((v) => !v);
            }}
          >
            Output Log <span className="ui-num text-xs">({logs.length})</span>
          </Button>
          {execMs !== null && <Badge tone="ok" title="Time of the last run" className="ui-num hidden sm:inline-flex">{execMs} ms</Badge>}
          <IconButton
            label="Reset Blueprint Graph"
            side="end"
            onClick={(e) => {
              blurOnClick(e);
              handleStop();setTestResults(null);setWatch("Ready");
              const startNodes = hydrateNodeCallbacks(initialNodes ?? defaultInitialNodes());
              setTrace([]);
              setPriorLayout(null);
              commitHistory(createHistory(takeSnapshot(startNodes, initialEdges ?? [], variablesRef.current)));
              setNodes(startNodes);
              setEdges(initialEdges ?? []);
              setCompiled(false);
              setLogs([]);
            }}
          >
            <RotateCcw aria-hidden />
          </IconButton>
        </div>
      </div>

      {fileMenuOpen && (
        <BlueprintFileMenu
          buttonRef={fileButtonRef}
          canOpen={canOpen}
          onAction={runFileAction}
          onClose={() => setFileMenuOpen(false)}
          templates={
            <Select
              label="Blueprint Templates"
              size="sm"
              className="w-full"
              disabled={!canOpen}
              defaultValue=""
              onChange={(e) => {
                const tpl = e.target.value;
                e.target.value = '';
                if (!tpl) return;
                if (tpl.startsWith('arena-')) {
                  setFileMenuOpen(false);
                  openExample(tpl.slice(6) as ArenaId);
                  return;
                }
                playWireSnap(soundEnabled);
                let nextNodes: BlueprintFlowNode[] = [];
                let nextEdges: Edge[] = [];
                if(tpl.startsWith('demo')){
                  const {lesson,edges}=scenarios[Number(tpl.slice(4))];
                  const c=lesson.challenges[0];
                  if(c.track!=='blueprints')return;
                  nextNodes=hydrateNodeCallbacks(c.initialNodes!);nextEdges=edges;
                }else if (tpl === 'hello') {
                  const n1 = createBlueprintNode('event_begin_play', { x: 80, y: 120 }, 'tpl-begin');
                  const n2 = createBlueprintNode('print_string', { x: 380, y: 120 }, 'tpl-print', {
                    values: { message: 'Hello from UE5!' },
                  });
                  nextNodes = hydrateNodeCallbacks([n1, n2]);
                  nextEdges = [{ id: 'e-tpl-1', source: 'tpl-begin', sourceHandle: 'out:exec:exec', target: 'tpl-print', targetHandle: 'in:exec:exec', type: 'smoothstep' }];
                } else if (tpl === 'branch') {
                  const n1 = createBlueprintNode('event_begin_play', { x: 60, y: 140 }, 'tpl-b-begin');
                  const n2 = createBlueprintNode('branch', { x: 340, y: 140 }, 'tpl-b-branch', { values: { condition: true } });
                  const n3 = createBlueprintNode('print_string', { x: 640, y: 80 }, 'tpl-b-true', { values: { message: 'Health OK!' } });
                  nextNodes = hydrateNodeCallbacks([n1, n2, n3]);
                  nextEdges = [
                    { id: 'e-tpl-b1', source: 'tpl-b-begin', sourceHandle: 'out:exec:exec', target: 'tpl-b-branch', targetHandle: 'in:exec:exec', type: 'smoothstep' },
                    { id: 'e-tpl-b2', source: 'tpl-b-branch', sourceHandle: 'out:exec:true', target: 'tpl-b-true', targetHandle: 'in:exec:exec', type: 'smoothstep' },
                  ];
                } else if (tpl === 'jump') {
                  const n1 = createBlueprintNode('event_begin_play', { x: 60, y: 130 }, 'tpl-j-begin');
                  const n2 = createBlueprintNode('add_impulse', { x: 350, y: 130 }, 'tpl-j-imp');
                  const n3 = createBlueprintNode('print_string', { x: 650, y: 130 }, 'tpl-j-print', { values: { message: 'Jumped!' } });
                  nextNodes = hydrateNodeCallbacks([n1, n2, n3]);
                  nextEdges = [
                    { id: 'e-tpl-j1', source: 'tpl-j-begin', sourceHandle: 'out:exec:exec', target: 'tpl-j-imp', targetHandle: 'in:exec:exec', type: 'smoothstep' },
                    { id: 'e-tpl-j2', source: 'tpl-j-imp', sourceHandle: 'out:exec:exec', target: 'tpl-j-print', targetHandle: 'in:exec:exec', type: 'smoothstep' },
                  ];
                }
                setFileMenuOpen(false);handleStop();setTestResults(null);setTrace([]);
                setNodes(nextNodes);
                setEdges(nextEdges);
                setCompiled(false);
                setLogs([]);
                frameSoon();
                showToast('Template loaded');
              }}
            >
              <option value="">Templates</option>
              {!testSpecs&&[1,12,17,25,33,44,51].map(i=><option key={i} value={"demo"+i}>{scenarios[i].lesson.unitTitle}</option>)}<option value="hello">Hello World</option>
              <option value="branch">Health Branch</option>
              <option value="jump">Jump &amp; Print</option>
              {ARENAS.slice(1).map(({ id, label }) => <option key={id} value={'arena-' + id}>3D: {label}</option>)}
            </Select>
          }
        />
      )}
      {variablesOpen && (
        <VariablesPanel
          variables={variables}
          busy={isPlaying}
          onAdd={(name, type) => updateVariables((prev) => ({ ...prev, [name]: type }))}
          onPlace={(name, type, setter) =>
            setNodes((prev) => [
              ...prev,
              ...hydrateNodeCallbacks([
                variableNode(name, type, setter, { x: setter ? 340 : 40, y: 160 + prev.length * 38 }),
              ]),
            ])
          }
          onDebug={() => {
            step.current = true;
            void handlePlay();
          }}
          onClose={() => setVariablesOpen(false)}
        />
      )}
      {navigatorOpen && <div className="work-panel right-3 top-14 max-h-[58%] w-72">
        <div className="work-panel-head"><span className="tabular-nums">Event graph · {nodes.length} nodes</span>
          <IconButton label="Close node search" side="left" onClick={()=>setNavigatorOpen(false)}><X aria-hidden /></IconButton>
        </div>
        <input autoFocus aria-label="Search placed nodes" className="ui-input work-field mb-2" placeholder="Search placed nodes" value={filter}
          onChange={e=>setFilter(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setNavigatorOpen(false)}}/>
        {nodes.filter(n=>String(n.data.title).toLowerCase().includes(filter.toLowerCase())).map(n=>{
          const links=edges.filter(e=>e.source===n.id||e.target===n.id).length;
          return <button type="button" key={n.id} className="menu-item"
            onClick={()=>{
              setNodes(prev=>prev.map(item=>({...item,selected:item.id===n.id})));
              fitView({nodes:[{id:n.id}],duration:300,maxZoom:1.15,padding:0.5});
              setNavigatorOpen(false);
            }}>
            <span className="truncate">{String(n.data.title)}</span>
            <span className={'shrink-0 text-xs tabular-nums '+(links?'text-ink-3':'text-warn')}>{links?links+(links===1?' link':' links'):'Isolated'}</span>
          </button>
        })}
      </div>}
      {traceOpen && <aside className="work-panel bottom-16 left-14 max-h-[50%] w-64">
        <div className="work-panel-head"><span className="tabular-nums">Execution trace · {trace.length}</span>
          <IconButton label="Close trace" side="left" onClick={()=>setTraceOpen(false)}><X aria-hidden /></IconButton>
        </div>
        {!trace.length && <p>Choose Test &amp; Check to trace the graph from BeginPlay.</p>}
        {trace.map((id,i)=>{
          const node=nodes.find(n=>n.id===id);
          return <button type="button" key={i} disabled={!node} className="menu-item"
            onClick={()=>fitView({nodes:[{id}],duration:250,maxZoom:1.15})}>
            <span className="ui-micro w-5 shrink-0 text-right">{i+1}</span>
            <span className={'min-w-0 flex-1 truncate '+(isPlaying && i===trace.length-1?'text-ok':'')}>{String(node?.data.title??'Removed node')}</span>
          </button>
        })}
      </aside>}
      {heldKeyDisplay && (
        <Badge tone="accent" className="absolute left-1/2 top-16 z-30 -translate-x-1/2 px-3 py-1 shadow-2">
          Click empty grid to spawn {heldKeyDisplay} node
        </Badge>
      )}

      {toast && (
        <div
          role="status"
          data-tone={toast.tone === 'error' ? 'bad' : 'neutral'}
          className="ui-status pointer-events-none absolute left-1/2 top-16 z-40 w-max max-w-[min(34rem,94%)] -translate-x-1/2 py-2 text-[13px] font-medium shadow-2"
        >
          {toast.text}
        </div>
      )}

      {contextMenu && (
        <div
          style={{
            left: Math.min(contextMenu.screenX, (containerRef.current?.clientWidth ?? 600) - 250),
            top: Math.max(8, Math.min(contextMenu.screenY, (containerRef.current?.clientHeight ?? 400) - 310)),
          }}
          className="ui-floating absolute z-30 w-60 p-1.5"
        >
          <div className="ui-field mb-1.5 w-full">
            <Search aria-hidden />
            <input
              type="text"
              autoFocus
              aria-label="Search Blueprint actions"
              placeholder="Search actions"
              data-guide="search" value={searchQuery}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') setContextMenu(null);
              }}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="ui-input min-h-9"
            />
          </div>
          {menuPin && (
            <p className="flex items-center gap-1.5 px-2 pb-1.5 text-xs text-ink-2">
              <i className="size-2 rounded-full" style={{ background: PIN_COLORS[menuPin.pinType] }} />
              {menuPin.direction === 'out' ? 'Accepts' : 'Provides'} {menuPin.pinType}
            </p>
          )}
          <div className="max-h-56 overflow-y-auto">
            {!filteredCatalog.length && !variableActions.length && <p className="p-3 text-[13px] text-ink-3">No matching actions</p>}
            {filteredCatalog.map((item) => (
              <button
                data-guide={"node-"+item.kind} key={item.kind}
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  spawnNodeAt(item.kind, contextMenu.flowPos, `spawn-${item.kind}`, menuPin);
                  setContextMenu(null);
                }}
                className="menu-item"
              >
                <span><i className="inline-block size-2 rounded-full mr-2" style={{background:{event:'#fb7185',pure:'#34d399',flow:'#c4b5fd',function:'#60a5fa'}[item.category]}}/>{item.title}</span>
                <span className="ui-micro shrink-0">
                  {item.shortcut ?? item.category}
                </span>
              </button>
            ))}
            {variableActions.map(({ name, type, setter }) => (
              <button
                key={`${setter}-${name}`}
                type="button"
                onClick={() => {
                  placeNode(
                    variableNode(name, type, setter, contextMenu.flowPos),
                    setter ? 'spawn-set_var' : 'spawn-get_var',
                    menuPin
                  );
                  setContextMenu(null);
                }}
                className="menu-item"
              >
                <span>
                  <i
                    className="inline-block size-2 rounded-full mr-2"
                    style={{ background: PIN_COLORS[type] }}
                  />
                  {setter ? 'Set' : 'Get'} {name}
                </span>
                <span className="ui-micro shrink-0">variable</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {game&&bindings&&<Playable map={String(game.value)} bindings={bindings} close={()=>bind(null)} win={entries=>{
        bind(null);emitState(nodesRef.current,edgesRef.current,true,entries,'course-won',[],true);
      }}/>}
      {task&&!testResults&&!contextMenu&&<aside className="work-panel bottom-4 right-3 z-10 w-64 py-1.5">
        <button type="button" className="flex min-h-9 w-full items-center justify-between font-semibold text-ink" aria-expanded={showCoach} onClick={()=>setCoach(v=>!v)}>
          <span>Graph coach</span><span className="text-xs font-medium text-ink-3">{showCoach?'Hide':'Show'}</span>
        </button>
        {showCoach&&<div className="space-y-1.5 pb-1.5">
          {!nodes.length?<p>Right-click the grid and add Event BeginPlay. Connect its white output to the first action.</p>:
            !playback.length?<p>{!nodes.some(n=>n.data.kind==='event_begin_play')?'Add BeginPlay as the entry point.':!edges.length?'Add your next node and drag between matching pins.':'Play the graph to compare its execution with the brief.'}</p>:
            <>
              <div className="tabular-nums">{cursor} of {expectedActions.length} events matched</div>
              <Meter label="Events matched" max={expectedActions.length} value={cursor}/>
              <div className="break-words">{expectedActions[cursor]?'Next: '+expectedActions[cursor]:'End of sequence'}</div>
              {mismatch>=0&&<div className="break-words text-warn">Received: {playback[cursor].message}</div>}
            </>}
        </div>}
      </aside>}
      {map && <section className="work-panel pointer-events-none left-3 top-14 z-10">
        <div className="mb-2 font-semibold text-ink">Game preview · {runner.detail}</div>
        <div className="relative flex gap-1 pt-5">
          <div className="absolute top-0 text-warn transition-[left] duration-150" style={{left:7+Math.min(map.length-1,runner.position)*32}} aria-hidden>◆</div>
          {[...map].map((t,i)=><span key={i} className={'ui-num grid size-7 place-items-center rounded-md text-xs font-bold '+(t==='~'?'bg-bad-soft text-bad':'bg-surface-3 text-ink')}>
            {runner.gems.has(i)?'✦':t==='F'?'⚑':t==='~'?'×':i+1}
          </span>)}
        </div>
      </section>}
      {testResults && !map && (
        <div className="work-panel right-3 top-14 z-20 max-h-[calc(100%-7.5rem)] w-80">
          <div className="work-panel-head">
            Test results
            <Button
              size="sm"
              variant="ghost"
              onClick={(e) => {
                blurOnClick(e);
                setTestResults(null);
              }}
            >
              Hide
            </Button>
          </div>

          <div className="ui-inset mb-2 flex items-center gap-3 px-3 py-2">
            <div
              className={`size-6 rounded-md bg-accent transition-transform duration-300 ${
                actorSim.jumped ? '-translate-y-2 scale-110' : ''
              } ${actorSim.moved ? 'translate-x-3' : ''}`}
            />
            <div className="ml-2">
              <span className="font-semibold text-ink">Actor</span>{' '}
              {actorSim.jumped
                ? 'jumped'
                : actorSim.moved
                ? 'moved'
                : actorSim.lastPrint
                ? 'printed a message'
                : 'is idle'}
            </div>
          </div>

          <ul className="divide-y divide-line-subtle">
            {testResults.map((r) => (
              <li key={r.id} className="flex items-start gap-2.5 py-2">
                {r.passed ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" aria-label="Passed" />
                ) : (
                  <XCircle className="mt-0.5 size-4 shrink-0 text-bad" aria-label="Failed" />
                )}
                <div className="min-w-0 break-words">
                  <div className="font-semibold text-ink">{r.label}</div>
                  <div className="text-xs text-ink-2">{r.detail}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {logOpen && (
        <section aria-label="Output log" className="work-panel bottom-16 right-3 z-20 w-96 pb-0">
          <div className="work-panel-head">
            Output log
            <IconButton
              label="Clear log"
              side="left"
              onClick={(e) => {
                blurOnClick(e);
                setLogs([]);
              }}
            >
              <Trash2 aria-hidden />
            </IconButton>
          </div>
          <div className="break-words text-xs"><span className="text-ink-3">Watch:</span> <span className="font-mono">{watch}</span>
            {paused&&<div className="mt-2 flex gap-1.5">{[true,false].map(single=><Button size="sm" key={String(single)} onClick={()=>{step.current=single;pause(false);resume.current?.();resume.current=null}}>{single?'Step next':'Resume'}</Button>)}</div>}
          </div>
          <div className="-mx-3 mt-2 max-h-36 space-y-1 overflow-y-auto border-t border-line-subtle bg-well px-3 py-2.5 font-mono text-xs">
            {logs.length === 0 ? (
              <p className="font-sans text-[13px] text-ink-3">Choose Test &amp; Check to run Event BeginPlay.</p>
            ) : (
              logs.map((entry) => (
                <div
                  key={entry.id}
                  className={`break-words ${{ print: 'font-semibold text-ink', warn: 'text-warn', exec: 'text-ok' }[entry.type as string] ?? 'text-ink-3'}`}
                >
                  <span className="mr-1.5 text-ink-3">[{entry.timestamp}]</span>
                  {entry.message}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      <div ref={flowRef} className="min-h-0 flex-1">
      <ReactFlow
        nodes={nodes}
        edges={shownEdges}
        nodeTypes={NODE_TYPES}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectStart={onConnectStart}
        onConnectEnd={onConnectEnd}
        isValidConnection={isCompatibleConnection}
        onEdgeDoubleClick={(_, edge) => {
          const nextEdges = edgesRef.current.filter((ed) => ed.id !== edge.id);
          setEdges(nextEdges);
          setCompiled(false);
        }}
        onPaneClick={onPaneClick}
        onPaneContextMenu={onPaneContextMenu}
        colorMode="dark"
        snapToGrid={snap}
        snapGrid={[16,16]}
        connectionRadius={36}
        fitView
        fitViewOptions={{ padding: 0.35 }}
        minZoom={0.25}
        deleteKeyCode={null}
      >
        <Background variant={BackgroundVariant.Lines} id="minor" gap={16} size={1} color="var(--border-subtle)" style={{ opacity: 0.55 }} />
        <Background id="major" variant={BackgroundVariant.Lines} gap={128} color="var(--border-default)" />
        <Controls position="bottom-left" />
        <Panel position="bottom-left" className="no-scrollbar !ml-[60px] flex max-w-[calc(100%-76px)] items-center gap-0.5 overflow-x-auto rounded-control border border-line bg-surface-1 p-[3px] shadow-2">
          <Button size="sm" variant="ghost" data-guide="variables" aria-expanded={variablesOpen} aria-pressed={variablesOpen} onClick={() => { setVariablesOpen(!variablesOpen); setTraceOpen(false); setMapOpen(false); }}>Variables &amp; graph</Button>
          <Button size="sm" variant="ghost" aria-pressed={snap} onClick={() => setSnap(v => !v)}>Snap</Button>
          <Button size="sm" variant="ghost" aria-pressed={mapOpen} onClick={() => { setMapOpen(!mapOpen); setTraceOpen(false); setVariablesOpen(false); }}>Minimap</Button>
          <Button size="sm" variant="ghost" aria-pressed={traceOpen} onClick={()=>{setTraceOpen(!traceOpen);setMapOpen(false);setVariablesOpen(false)}}>Trace</Button>
          <Button size="sm" variant="ghost" disabled={isPlaying} onClick={()=>{
            setPriorLayout(new Map(nodes.map(n=>[n.id,n.position])));
            setNodes(arrangeGraph(nodes,edges));
            requestAnimationFrame(()=>fitView({duration:300,padding:0.3}));
          }}>Arrange</Button>
          {priorLayout && <Button size="sm" variant="ghost" onClick={()=>{
            setNodes(prev=>prev.map(n=>({...n,position:priorLayout.get(n.id)??n.position})));
            setPriorLayout(null);
            requestAnimationFrame(()=>fitView({duration:300,padding:0.3}));
          }}>Restore</Button>}
          <span className="ui-micro hidden whitespace-nowrap px-2 xl:inline">{nodes.length} nodes / {edges.length} links</span>
        </Panel>
        {mapOpen && <MiniMap position="bottom-left" pannable zoomable
          style={{marginLeft:60, marginBottom:64, width:176, height:110}}
          maskColor="color-mix(in srgb, var(--bg-canvas) 60%, transparent)" nodeColor={node => node.selected ? 'var(--accent)' :
            node.data.category === 'event' ? '#fb7185' : node.data.category === 'pure' ? '#34d399' : '#60a5fa'} />}
      </ReactFlow>
      </div>
      {dropping && (
        <div className="drop-hint">
          {canOpen ? 'Drop to open this graph' : 'Lessons keep their own graph. Open files in the free sandbox.'}
        </div>
      )}
    </div>
    {pie && canPlay3d && (
      <div
        className={
          pie.expanded
            ? 'absolute inset-0 z-50'
            : pie.dock === 'right'
              ? 'w-[44%] max-w-[600px] shrink-0 border-l border-line'
              : 'h-1/2 shrink-0 border-t border-line'
        }
      >
        <BlueprintPieViewport
          getDocument={getDocument}
          graphKey={signature}
          startSignal={pieStart}
          suspended={isPlaying}
          graded={graded}
          arena={arena}
          onArenaChange={setArena}
          onLoadExample={
            canOpen
              ? () => {
                  openExample(arena);
                  setPieStart((count) => count + 1);
                }
              : undefined
          }
          graphRef={containerRef}
          dock={pie.dock}
          expanded={pie.expanded}
          onDockChange={(dock) => {
            setPie({ dock, expanded: false });
            frameSoon();
          }}
          onExpandedChange={(expanded) => setPie((prev) => prev && { ...prev, expanded })}
          onClose={() => {
            setPie(null);
            frameSoon();
          }}
        />
      </div>
    )}
    <input
      ref={fileInputRef}
      type="file"
      accept={FILE_TYPES.join(',')}
      aria-label="Blueprint file"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) void openFile(file);
      }}
    />
    {dialog?.kind === 'paste' && <PasteGraphDialog onOpen={openText} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'cpp' && <CppDialog doc={dialog.doc} onSave={saveFile} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'copy' && <ManualCopyDialog text={dialog.text} onClose={() => setDialog(null)} />}
    {dialog?.kind === 'notice' && <NoticeDialog {...dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}

export default function BlueprintSandbox(props: BlueprintSandboxProps) {
  return (
    <ReactFlowProvider>
      <BlueprintCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
