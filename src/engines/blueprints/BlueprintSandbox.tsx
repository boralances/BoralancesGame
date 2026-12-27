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
  XCircle,
} from 'lucide-react';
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
    <div className="grid h-full place-items-center bg-[#0a0f1c] text-xs text-slate-300">Opening the 3D view...</div>
  ),
});

const FILE_NAME = 'keycraft-blueprint';
const GAME_TITLE = 'My KeyCraft game';
const FILE_TYPES = ['.json', '.kcblueprint', '.t3d', '.txt'];
const MAX_FILE_BYTES = 4_000_000;
/** Below this width the 3D view opens under the graph instead of beside it. */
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
      const canvas = containerRef.current;
      const ready =
        width === canvas?.clientWidth &&
        height === canvas?.clientHeight &&
        nodesRef.current.every((node) => node.measured?.width);
      if (!ready && ++tries <= 40) {
        setTimeout(attempt, 40);
        return;
      }
      // Keep clear of the toolbar, which wraps to two rows on a narrow canvas, and of the bottom row.
      const top = width < 960 ? '108px' : '64px';
      void fitView({
        padding: { top, bottom: '64px', left: '32px', right: '32px' },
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
      className={`graph-room relative flex w-full h-full bg-[#111521] select-none ${pie?.dock === 'bottom' ? 'flex-col' : ''}`}
    >
    <div
      ref={containerRef}
      className="relative min-h-0 min-w-0 flex-1"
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
      {/* UE5 Blueprint Top Toolbar */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto max-w-full overflow-x-auto py-1 [&>*]:shrink-0 [&>*]:whitespace-nowrap">
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              handleCompile();
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
              compiled
                ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                : 'liquid-glass-strong text-amber-200 border-amber-400/45 hover:bg-amber-500/20'
            }`}
          >
            {compiled ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Hammer className="w-3.5 h-3.5 text-amber-400" />
            )}
            Compile
          </button>

          {!isPlaying ? graded && (
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                handlePlay();
              }}
              data-guide="play" className="duo-btn duo-btn-emerald px-3.5 py-1.5 text-xs rounded-xl"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Play
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                handleStop();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              handlePlay();
            }}
            data-guide="test" className="duo-btn duo-btn-cyan px-3 py-1.5 text-xs rounded-xl"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Test &amp; Check
          </button>

          {canPlay3d && (
            <button
              type="button"
              disabled={isPlaying}
              title={graded ? 'Try the graph in a live 3D view. This does not check the lesson.' : 'Run the graph in a live 3D view'}
              onClick={playIn3d}
              className={graded
                ? 'liquid-glass-strong px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-200 border-emerald-400/40 hover:bg-emerald-500/20 flex items-center gap-1.5 transition disabled:opacity-50'
                : 'duo-btn duo-btn-emerald px-3.5 py-1.5 text-xs rounded-xl disabled:opacity-50'}
            >
              <Box className="w-3.5 h-3.5" />
              Play in 3D
            </button>
          )}

          <button
            type="button"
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
            className="liquid-glass-strong px-3 py-1.5 rounded-xl text-xs font-bold text-cyan-200 border-cyan-400/40 hover:bg-cyan-500/20 flex items-center gap-1 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Node
          </button>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto max-w-full overflow-x-auto py-1 [&>*]:shrink-0 [&>*]:whitespace-nowrap">
          <button
            type="button"
            className="studio-tool disabled:opacity-40"
            aria-label="Undo"
            title={`Undo (${shortcutKey}+Z)`}
            disabled={historyLocked || historyDepth.undo === 0}
            onClick={() => travelHistory('undo')}
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            className="studio-tool disabled:opacity-40"
            aria-label="Redo"
            title={`Redo (${shortcutKey}+Shift+Z)`}
            disabled={historyLocked || historyDepth.redo === 0}
            onClick={() => travelHistory('redo')}
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            ref={fileButtonRef}
            type="button"
            className="studio-tool flex items-center gap-1.5"
            aria-expanded={fileMenuOpen}
            aria-controls="blueprint-file-menu"
            onClick={() => setFileMenuOpen((open) => !open)}
          >
            <FileText className="w-4 h-4" /> File <ChevronDown className="w-3 h-3" />
          </button>
          {execMs !== null && (
            <span className="hidden sm:inline px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-mono text-emerald-200">
              {execMs} ms
            </span>
          )}
          <button type="button" className="studio-tool" aria-label="Find node" title="Find node" aria-pressed={navigatorOpen} onClick={()=>setNavigatorOpen(v=>!v)}><Search className="w-4 h-4" /></button>
          <button type="button" className="studio-tool" aria-label="Frame all" title="Frame all nodes" onClick={frameSoon}><Scan className="w-4 h-4" /></button>
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              setLogOpen((v) => !v);
            }}
            className="liquid-glass px-2.5 py-1.5 rounded-lg text-xs font-semibold text-cyan-200 flex items-center gap-1.5 hover:bg-white/10 transition"
          >
            <Terminal className="w-3.5 h-3.5" />
            Output Log ({logs.length})
          </button>
          <button
            type="button"
            title="Reset Blueprint Graph"
            aria-label="Reset Blueprint Graph"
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
            className="liquid-glass p-1.5 rounded-lg text-slate-300 hover:text-white transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {fileMenuOpen && (
        <BlueprintFileMenu
          buttonRef={fileButtonRef}
          canOpen={canOpen}
          onAction={runFileAction}
          onClose={() => setFileMenuOpen(false)}
          templates={
            <select
              disabled={!canOpen} aria-label="Blueprint Templates"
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
              className="studio-tool w-full bg-slate-900/90 text-slate-200 cursor-pointer disabled:opacity-50"
            >
              <option value="">Templates...</option>
              {!testSpecs&&[1,12,17,25,33,44,51].map(i=><option key={i} value={"demo"+i}>{scenarios[i].lesson.unitTitle}</option>)}<option value="hello">Hello World</option>
              <option value="branch">Health Branch</option>
              <option value="jump">Jump &amp; Print</option>
              {ARENAS.slice(1).map(({ id, label }) => <option key={id} value={'arena-' + id}>3D: {label}</option>)}
            </select>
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
      {navigatorOpen && <div className="absolute top-24 right-3 w-64 max-h-[58%] overflow-auto z-30 bg-slate-950/95 rounded-xl border border-sky-300/30 shadow-xl p-3">
        <div className="flex items-center justify-between text-xs font-bold mb-2">Event graph · {nodes.length} nodes
          <button aria-label="Close node search" onClick={()=>setNavigatorOpen(false)}>✕</button>
        </div>
        <input autoFocus className="text-xs w-full p-2 bg-slate-800 rounded-lg mb-2" placeholder="Search placed nodes" value={filter}
          onChange={e=>setFilter(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setNavigatorOpen(false)}}/>
        {nodes.filter(n=>String(n.data.title).toLowerCase().includes(filter.toLowerCase())).map(n=>{
          const links=edges.filter(e=>e.source===n.id||e.target===n.id).length;
          return <button key={n.id} className="text-left w-full flex justify-between items-center gap-2 text-xs hover:bg-white/10 p-2 rounded"
            onClick={()=>{
              setNodes(prev=>prev.map(item=>({...item,selected:item.id===n.id})));
              fitView({nodes:[{id:n.id}],duration:300,maxZoom:1.15,padding:0.5});
              setNavigatorOpen(false);
            }}>
            <span className="truncate">{String(n.data.title)}</span>
            <span className={'shrink-0 text-[10px] '+(links?'text-cyan-300':'text-amber-300')}>{links?links+' links':'Isolated'}</span>
          </button>
        })}
      </div>}
      {traceOpen && <aside className="absolute bottom-16 left-14 z-30 w-60 max-h-[50%] overflow-y-auto rounded-xl border border-cyan-300/25 bg-slate-950/95 p-3 shadow-xl">
        <div className="flex items-center justify-between text-xs font-bold text-cyan-200">Execution trace · {trace.length}
          <button aria-label="Close trace" onClick={()=>setTraceOpen(false)}>✕</button>
        </div>
        {!trace.length && <p className="mt-3 text-xs text-slate-300">Choose Test &amp; Check to trace the graph from BeginPlay.</p>}
        {trace.map((id,i)=>{
          const node=nodes.find(n=>n.id===id);
          return <button key={i} disabled={!node} className="flex w-full items-center gap-2 rounded-lg p-2 text-xs text-left hover:bg-white/10 disabled:opacity-50"
            onClick={()=>fitView({nodes:[{id}],duration:250,maxZoom:1.15})}>
            <span className="font-mono text-slate-400">{i+1}</span>
            <span className={isPlaying && i===trace.length-1?'text-emerald-300':'text-white'}>{String(node?.data.title??'Removed node')}</span>
          </button>
        })}
      </aside>}
      {/* Held Hotkey Banner */}
      {heldKeyDisplay && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1 rounded-full bg-cyan-500/25 border border-cyan-300/60 text-cyan-100 text-xs font-mono font-bold shadow-lg">
          Click empty grid to spawn {heldKeyDisplay} node
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full text-xs font-semibold border shadow-xl ${
            toast.tone === 'error'
              ? 'bg-rose-950/90 border-rose-400/60 text-rose-100'
              : 'liquid-glass-strong border-cyan-400/50 text-cyan-100'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Right-Click Context-Sensitive Action Menu */}
      {contextMenu && (
        <div
          style={{
            left: Math.min(contextMenu.screenX, (containerRef.current?.clientWidth ?? 600) - 250),
            top: Math.max(8, Math.min(contextMenu.screenY, (containerRef.current?.clientHeight ?? 400) - 310)),
          }}
          className="absolute z-30 w-60 liquid-glass-strong rounded-2xl p-2 shadow-2xl border-cyan-400/40"
        >
          <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-black/40 border border-white/10 mb-1.5">
            <Search className="w-3.5 h-3.5 text-cyan-400" />
            <input
              type="text"
              autoFocus
              placeholder="Search Blueprint Actions..."
              data-guide="search" value={searchQuery}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') setContextMenu(null);
              }}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>
          {menuPin && (
            <p className="px-2 pb-1.5 text-[11px] text-slate-300 flex items-center gap-1.5">
              <i className="size-2 rounded-full" style={{ background: PIN_COLORS[menuPin.pinType] }} />
              {menuPin.direction === 'out' ? 'Accepts' : 'Provides'} {menuPin.pinType}
            </p>
          )}
          <div className="max-h-52 overflow-y-auto space-y-0.5">
            {!filteredCatalog.length && !variableActions.length && <p className="p-3 text-xs text-slate-400">No matching actions</p>}
            {filteredCatalog.map((item) => (
              <button
                data-guide={"node-"+item.kind} key={item.kind}
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  spawnNodeAt(item.kind, contextMenu.flowPos, `spawn-${item.kind}`, menuPin);
                  setContextMenu(null);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-slate-100 hover:bg-cyan-500/25 transition"
              >
                <span className="font-semibold"><i className="inline-block size-2 rounded-full mr-2" style={{background:{event:'#fb7185',pure:'#34d399',flow:'#c4b5fd',function:'#60a5fa'}[item.category]}}/>{item.title}</span>
                <span className="text-[10px] font-mono text-slate-400">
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
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-slate-100 hover:bg-cyan-500/25 transition"
              >
                <span className="font-semibold">
                  <i
                    className="inline-block size-2 rounded-full mr-2"
                    style={{ background: PIN_COLORS[type] }}
                  />
                  {setter ? 'Set' : 'Get'} {name}
                </span>
                <span className="text-[10px] font-mono text-slate-400">variable</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {game&&bindings&&<Playable map={String(game.value)} bindings={bindings} close={()=>bind(null)} win={entries=>{
        bind(null);emitState(nodesRef.current,edgesRef.current,true,entries,'course-won',[],true);
      }}/>}
      {task&&!testResults&&!contextMenu&&<aside className="absolute right-3 bottom-4 z-10 w-60 rounded-xl bg-slate-950/95 border border-slate-700 text-xs p-3">
        <button className="w-full flex justify-between items-center font-semibold text-cyan-200" aria-expanded={showCoach} onClick={()=>setCoach(v=>!v)}>
          <span>Graph coach</span><span>{showCoach?'Hide':'Show'}</span>
        </button>
        {showCoach&&<div className="mt-2 text-slate-200 space-y-1">
          {!nodes.length?<p>Right-click the grid and add Event BeginPlay. Connect its white output to the first action.</p>:
            !playback.length?<p>{!nodes.some(n=>n.data.kind==='event_begin_play')?'Add BeginPlay as the entry point.':!edges.length?'Add your next node and drag between matching pins.':'Play the graph to compare its execution with the brief.'}</p>:
            <>
              <div>{cursor} of {expectedActions.length} events matched</div>
              <progress className="w-full accent-cyan-300" max={expectedActions.length} value={cursor}/>
              <div className="break-words">{expectedActions[cursor]?'Next · '+expectedActions[cursor]:'End of sequence'}</div>
              {mismatch>=0&&<div className="text-amber-200 break-words">Received · {playback[cursor].message}</div>}
            </>}
        </div>}
      </aside>}
      {/* Live Test & Check Assertions + Mini PIE Actor Preview */}
      {map && <section className="absolute left-3 top-24 z-10 rounded-xl bg-slate-950/95 p-3 border border-cyan-300/25 pointer-events-none">
        <div className="text-xs font-bold text-cyan-200 mb-2">Game preview · {runner.detail}</div>
        <div className="relative flex gap-1 pt-5">
          <div className="absolute top-0 text-amber-300 text-lg transition-[left] duration-150" style={{left:6+Math.min(map.length-1,runner.position)*32}}>◆</div>
          {[...map].map((t,i)=><span key={i} className={'w-7 h-7 text-center rounded font-bold '+(t==='~'?'text-red-300 bg-red-950':'bg-slate-700 border-t-2 border-cyan-400 text-cyan-200')}>
            {runner.gems.has(i)?'✦':t==='F'?'⚑':t==='~'?'×':i+1}
          </span>)}
        </div>
      </section>}
      {testResults && !map && (
        <div className="absolute top-24 right-3 z-20 max-h-[calc(100%-7rem)] w-72 max-w-[calc(100%-1.5rem)] overflow-y-auto liquid-glass-strong rounded-2xl p-3 border-cyan-400/35 shadow-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-extrabold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5" />
              Blueprint Test Check
            </span>
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setTestResults(null);
              }}
              className="text-[10px] text-slate-400 hover:text-white"
            >
              Hide
            </button>
          </div>

          {/* Mini PIE Actor Stage */}
          <div className="rounded-xl bg-black/45 border border-white/10 p-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-500 border border-white/40 transition-transform duration-300 ${
                  actorSim.jumped ? '-translate-y-2 scale-110' : ''
                } ${actorSim.moved ? 'translate-x-3' : ''}`}
              />
              <div className="text-[10px] font-mono text-slate-300 leading-tight">
                <div className="font-bold text-white">PIE Actor</div>
                <div>
                  {actorSim.jumped
                    ? 'Impulse Fired!'
                    : actorSim.moved
                    ? 'Teleported!'
                    : actorSim.lastPrint
                    ? 'Logged Output'
                    : 'Idle'}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            {testResults.map((r) => (
              <div
                key={r.id}
                className={`px-2.5 py-1.5 rounded-xl border text-[11px] flex items-start gap-2 ${
                  r.passed
                    ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-100'
                    : 'bg-rose-500/15 border-rose-400/45 text-rose-100'
                }`}
              >
                {r.passed ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-bold leading-tight">{r.label}</div>
                  <div className="text-[10px] opacity-80">{r.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible UE5 Output Log Overlay */}
      {logOpen && (
        <div className="absolute bottom-16 right-3 z-20 w-80 sm:w-96 max-w-[90%] liquid-glass-strong rounded-2xl overflow-hidden border-white/15 shadow-2xl">
          <div className="px-3 py-1.5 bg-black/40 border-b border-white/10 flex items-center justify-between">
            <span className="text-[11px] font-mono font-bold text-cyan-300 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5" />
              UE5 Output Log
            </span>
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setLogs([]);
              }}
              className="text-slate-400 hover:text-white transition"
              title="Clear Log"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div><div className="p-2 bg-slate-950 text-xs text-cyan-100 break-words">Watch / Call stack · {watch}
              {paused&&[true,false].map(single=><button key={String(single)} className="studio-tool" onClick={()=>{step.current=single;pause(false);resume.current?.();resume.current=null}}>{single?'Step Next':'Resume'}</button>)}</div>
          <div className="p-2.5 max-h-32 overflow-y-auto font-mono text-[11px] space-y-1">
            {logs.length === 0 ? (
              <div className="text-slate-500 italic">
                Choose Test &amp; Check to run Event BeginPlay...
              </div>
            ) : (
              logs.map((entry) => (
                <div
                  key={entry.id}
                  className={
                    entry.type === 'print'
                      ? 'text-cyan-200 font-semibold'
                      : entry.type === 'warn'
                      ? 'text-amber-300'
                      : entry.type === 'exec'
                      ? 'text-emerald-300'
                      : 'text-slate-400'
                  }
                >
                  <span className="text-slate-500 mr-1.5">[{entry.timestamp}]</span>
                  {entry.message}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* React Flow Blueprint Graph */}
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
        <Background
          variant={BackgroundVariant.Lines}
          id="minor" gap={16}
          size={1}
          color="rgba(148, 163, 184, 0.09)"
        />
        <Background id="major" variant={BackgroundVariant.Lines} gap={128} color="#394455" />
        <Controls position="bottom-left" />
        <Panel position="bottom-left" className="!ml-14 flex items-center gap-1 max-w-[calc(100%-72px)] overflow-x-auto [&>*]:shrink-0 [&>*]:whitespace-nowrap">
          <button type="button" className="studio-tool" data-guide="variables" aria-expanded={variablesOpen} aria-pressed={variablesOpen} onClick={() => { setVariablesOpen(!variablesOpen); setTraceOpen(false); setMapOpen(false); }}>Variables &amp; graph</button>
          <button className="studio-tool" aria-pressed={snap} onClick={() => setSnap(v => !v)}>Snap</button>
          <button className="studio-tool" aria-pressed={mapOpen} onClick={() => { setMapOpen(!mapOpen); setTraceOpen(false); setVariablesOpen(false); }}>Minimap</button>
          <button className="studio-tool" aria-pressed={traceOpen} onClick={()=>{setTraceOpen(!traceOpen);setMapOpen(false);setVariablesOpen(false)}}>Trace</button>
          <button className="studio-tool" disabled={isPlaying} onClick={()=>{
            setPriorLayout(new Map(nodes.map(n=>[n.id,n.position])));
            setNodes(arrangeGraph(nodes,edges));
            requestAnimationFrame(()=>fitView({duration:300,padding:0.3}));
          }}>Arrange</button>
          {priorLayout && <button className="studio-tool" onClick={()=>{
            setNodes(prev=>prev.map(n=>({...n,position:priorLayout.get(n.id)??n.position})));
            setPriorLayout(null);
            requestAnimationFrame(()=>fitView({duration:300,padding:0.3}));
          }}>Restore</button>}
          <span className="hidden xl:inline whitespace-nowrap text-xs font-mono text-slate-300 ml-2">{nodes.length} nodes / {edges.length} links</span>
        </Panel>
        {mapOpen && <MiniMap position="bottom-left" pannable zoomable
          style={{marginLeft:56, marginBottom:96, width:176, height:110, background:'#101827'}}
          maskColor="#02061799" nodeColor={node => node.selected ? '#fbbf24' :
            node.data.category === 'event' ? '#fb7185' : node.data.category === 'pure' ? '#34d399' : '#60a5fa'} />}
      </ReactFlow>
      {dropping && (
        <div className="pointer-events-none absolute inset-2 z-50 grid place-items-center rounded-2xl border-2 border-dashed border-cyan-300 bg-slate-950/80 p-4 text-center text-sm font-bold text-cyan-100">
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
              ? 'w-[44%] max-w-[600px] shrink-0 border-l border-slate-700'
              : 'h-1/2 shrink-0 border-t border-slate-700'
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
