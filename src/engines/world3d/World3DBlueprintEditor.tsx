'use client';

import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  addEdge, Background, BackgroundVariant, Controls, Handle, MiniMap, Position, ReactFlow, useEdgesState, useNodesState,
  type Connection, type Edge, type NodeProps, type ReactFlowInstance,
} from '@xyflow/react';
import { Map as MapIcon, Play, Trash2, Undo2, Workflow } from 'lucide-react';
import { commandColor, commandIcon, commandVars } from '@/components/world3d/commandStyle';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import type { WorldAction } from '@/data/world3dLevels';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { commandLabel } from './commands';
import { appendAction, EMPTY_GRAPH, followChain, spot, type QuestGraph, type QuestNode } from './questGraph';

function WorldBpNode({ id, data: { action, order, active } }: NodeProps<QuestNode>) {
  const Icon = action ? commandIcon(action) : Play;
  return (
    <div className="quest-node" data-active={active} data-loose={!!action && !order} style={action && commandVars(action)}>
      <div className="quest-node-head">
        <Icon aria-hidden="true" />
        <span className="flex-1">{action ? commandLabel(action) : 'Event BeginPlay'}</span>
        {!!order && <span className="ui-num text-xs text-ink-2">{order}</span>}
      </div>
      <div className="quest-node-pins">
        {action && <Handle type="target" position={Position.Left} data-guide={'into-' + id} id="exec-in" className="quest-pin" />}
        <span>{action ? 'In' : ''}</span>
        <span>Out</span>
        <Handle type="source" position={Position.Right} data-guide={'from-' + id} id="exec-out" className="quest-pin" />
      </div>
    </div>
  );
}

const NODE_TYPES = { worldBp: WorldBpNode };
/** The left side keeps clear of the zoom buttons. */
const FIT = { padding: { top: '16px', right: '20px', bottom: '16px', left: '58px' }, maxZoom: 1 } as const;

interface World3DBlueprintEditorProps {
  /** Place in the chain of the action the hero is doing, or -1. */
  activeIndex?: number;
  /** Receives the function the shared command bar calls to add a node. */
  addRef: RefObject<((action: WorldAction) => void) | null>;
  /** The graph to open with. Later changes to it are ignored. */
  initial: QuestGraph;
  onGap: (pins: string) => void;
  onGraphChange: (graph: QuestGraph) => void;
}

export function World3DBlueprintEditor({ activeIndex = -1, addRef, initial, onGap, onGraphChange }: World3DBlueprintEditorProps) {
  const calm = useReducedMotion();
  const [nodes, setNodes, onNodesChange] = useNodesState<QuestNode>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges);
  const [overview, setOverview] = useState(false);
  const view = useRef<ReactFlowInstance<QuestNode, Edge> | null>(null);
  const duration = calm ? 0 : 250;

  const chain = useMemo(() => followChain({ nodes, edges }), [nodes, edges]);
  const loose = nodes.filter((n) => n.data.action && !chain.includes(n.id));
  const activeId = activeIndex >= 0 ? chain[activeIndex] : undefined;

  useEffect(() => {
    const head = nodes.find((n) => n.data.action && !chain.includes(n.id) && !edges.some((e) => e.target === n.id));
    onGap(head ? 'from-' + (chain.at(-1) ?? 'bp-start') + '|into-' + head.id : '');
    queueMicrotask(() => onGraphChange({ nodes: nodes.map(({ id, type, position, data }) => ({ id, type, position, data })), edges }));
  }, [nodes, edges, chain, onGraphChange, onGap]);

  // Two frames: one for React to draw the change, one for the graph to measure it.
  const fit = () => requestAnimationFrame(() => requestAnimationFrame(() => view.current?.fitView({ ...FIT, duration })));

  useEffect(() => {
    const active = activeId && view.current?.getNode(activeId);
    if (!active || !view.current) return;
    void view.current.setCenter(active.position.x + 90, active.position.y + 34, { zoom: Math.max(0.7, view.current.getZoom()), duration });
  }, [activeId, duration]);

  const onConnect = useCallback(
    (link: Connection) => {
      if (link.target === 'bp-start' || link.target === link.source) return;
      // A wire back into its own chain would run for ever.
      const seen = new Set([link.source]);
      for (let id: string | undefined = link.target; id; ) {
        if (seen.has(id)) return;
        seen.add(id);
        const from: string = id;
        id = edges.find((e) => e.source === from)?.target;
      }
      setEdges((list) => addEdge(link, list.filter((e) => e.source !== link.source && e.target !== link.target)));
    },
    [setEdges, edges]
  );

  useEffect(() => {
    addRef.current = (action) => {
      const next = appendAction({ nodes, edges }, action);
      setNodes(next.nodes);
      setEdges(next.edges);
      fit();
    };
    return () => { addRef.current = null; };
  });

  const arrange = () => {
    const order = ['bp-start', ...chain, ...loose.map((n) => n.id)];
    setNodes((list) => list.map((n) => ({ ...n, position: spot(order.indexOf(n.id)) })));
    fit();
  };

  const removeLast = () => {
    const last = chain.at(-1);
    setNodes((list) => list.filter((n) => n.id !== last));
    setEdges((list) => list.filter((e) => e.target !== last && e.source !== last));
  };

  const clear = () => {
    setNodes(EMPTY_GRAPH.nodes);
    setEdges(EMPTY_GRAPH.edges);
    fit();
  };

  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1">
        <Badge role="status" tone={loose.length ? 'warn' : 'neutral'}>{chain.length} linked{loose.length ? `, ${loose.length} disconnected` : ''}</Badge>
        <span className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" icon={<Workflow aria-hidden="true" />} onClick={arrange}>Arrange</Button>
          <IconButton label="Minimap" aria-pressed={overview} onClick={() => setOverview(!overview)}><MapIcon aria-hidden="true" /></IconButton>
          <IconButton label="Remove last" disabled={!chain.length} onClick={removeLast}><Undo2 aria-hidden="true" /></IconButton>
          <IconButton label="Clear Graph" side="end" disabled={nodes.length < 2} onClick={clear}><Trash2 aria-hidden="true" /></IconButton>
        </span>
      </div>
      <div className="quest-graph ui-well shrink-0 grow basis-70 overflow-hidden">
        <ReactFlow<QuestNode, Edge>
          nodes={nodes.map((n) => ({ ...n, data: { ...n.data, order: chain.indexOf(n.id) + 1, active: n.id === activeId } }))}
          edges={edges.map((e) => ({ ...e, animated: e.target === activeId, className: e.target === activeId ? 'is-active' : undefined }))}
          nodeTypes={NODE_TYPES}
          onInit={(instance) => { view.current = instance; }}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          connectionRadius={36}
          colorMode="dark"
          minZoom={0.12}
          fitView
          fitViewOptions={FIT}
        >
          <Background variant={BackgroundVariant.Lines} gap={26} color="color-mix(in srgb, var(--ink) 6%, transparent)" />
          <Controls showInteractive={false} />
          {overview && <MiniMap pannable zoomable nodeColor={(n) => (n.data.action ? commandColor(n.data.action as WorldAction) : '#fb7f8e')} style={{ width: 132, height: 82 }} />}
        </ReactFlow>
      </div>
    </div>
  );
}
