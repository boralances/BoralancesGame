'use client';

import {skills,skillInfo} from '@/engines/world3d/skills';
import {StudioText} from '@/components/icons/StudioIcons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  addEdge,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type Connection,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { WorldAction } from '@/data/world3dLevels';
import { blurOnClick } from '@/hooks/useShortcutGuard';

interface BpNodeData extends Record<string, unknown> {
  label: string;
  action?: WorldAction;
  headerColor: string;
  isStart?: boolean;
}

function WorldBpNode({ id,data }: NodeProps<Node<BpNodeData>>) {
  return (
    <div className="min-w-[140px] rounded-xl border border-white/20 bg-[#0f1629]/95 shadow-xl text-white">
      <div
        className="px-3 py-1.5 rounded-t-[11px] text-[11px] font-extrabold tracking-wide"
        style={{ background: data.headerColor }}
      >
        <StudioText text={String(data.label)}/>
      </div>
      <div className="px-3 py-2 flex items-center justify-between text-[10px] font-mono text-slate-300 relative">
        {!data.isStart ? (
          <div className="relative flex items-center gap-1">
            <Handle
              type="target"
              position={Position.Left}
              data-guide={"into-"+id} id="exec-in"
              style={{ width: 20, height: 20, left: -16, background: '#ffffff', border: '2px solid #0f172a' }}
            />
            <span>In</span>
          </div>
        ) : (
          <span className="text-rose-300">Exec</span>
        )}
        <div className="relative flex items-center gap-1 ml-auto">
          <span>Out</span>
          <Handle
            type="source"
            position={Position.Right}
            data-guide={"from-"+id} id="exec-out"
            style={{ width: 20, height: 20, right: -16, background: '#ffffff', border: '2px solid #0f172a' }}
          />
        </div>
      </div>
    </div>
  );
}

const NODE_TYPES = { worldBp: WorldBpNode };

const ACTION_META: Record<WorldAction, { label: string; headerColor: string }> = {
  move: { label: 'Move Forward', headerColor: 'linear-gradient(90deg,#0284c7,#0ea5e9)' },
  turnLeft: { label: 'Turn Left ↺', headerColor: 'linear-gradient(90deg,#7c3aed,#a855f7)' },
  turnRight: { label: 'Turn Right ↻', headerColor: 'linear-gradient(90deg,#9333ea,#c084fc)' },
  jump: { label: 'Jump Gap 🦘', headerColor: 'linear-gradient(90deg,#d97706,#f59e0b)' },
  turnAround: { label: 'Turn around', headerColor: '#0e7490' },
  safeMove: { label: 'Safe move', headerColor: '#0e7490' },
  ...Object.fromEntries(skills.map(([key,,label])=>[key,{label,headerColor:'#14615c'}])) as Record<import('./skills').Skill,{label:string;headerColor:string}>,
  jumpGap: { label: 'Jump if gap', headerColor: '#0e7490' },
  scan: { label: 'Scan ahead', headerColor: '#0e7490' },
  collect: { label: 'Collect Gem 💎', headerColor: 'linear-gradient(90deg,#059669,#10b981)' },
};

function extractChain(nodes: Node<BpNodeData>[], edges: Edge[], ids:string[]=[]): WorldAction[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const outEdge = new Map<string, string>();
  for (const e of edges) {
    if (!outEdge.has(e.source)) outEdge.set(e.source, e.target);
  }
  const actions: WorldAction[] = [];
  let cur = outEdge.get('bp-start');
  const seen = new Set<string>(['bp-start']);
  while (cur && !seen.has(cur) && actions.length < 200) {
    seen.add(cur);
    const node = byId.get(cur);
    if (node?.data?.action) {
      ids.push(node.id);actions.push(node.data.action);
    }
    cur = outEdge.get(cur);
  }
  return actions;
}

interface World3DBlueprintEditorProps {activeIndex?:number;
  externalActions?: WorldAction[] | null;
  onGap:(pins:string)=>void;
  onActionsChange: (actions: WorldAction[]) => void;
}

const START_NODE: Node<BpNodeData> = {
  id: 'bp-start',
  type: 'worldBp',
  position: { x: 24, y: 80 },
  data: {
    label: 'Event BeginPlay',
    headerColor: 'linear-gradient(90deg,#b91c1c,#ef4444)',
    isStart: true,
  },
};

export function World3DBlueprintEditor({
  externalActions,
  activeIndex=-1,onGap,onActionsChange,
}: World3DBlueprintEditorProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<BpNodeData>>([START_NODE]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [seq, setSeq] = useState(1);

  // Allow parent "Load Solution" to populate Blueprint nodes cleanly
  useEffect(() => {
    if (!externalActions) return;
    const nextNodes: Node<BpNodeData>[] = [START_NODE];
    const nextEdges: Edge[] = [];
    let prevId = 'bp-start';
    externalActions.forEach((act, idx) => {
      const id = `bp-sol-${idx + 1}`;
      const meta = ACTION_META[act];
      const col = (idx + 1) % 3;
      const row = Math.floor((idx + 1) / 3);
      nextNodes.push({
        id,
        type: 'worldBp',
        position: { x: 24 + col * 185, y: 80 + row * 95 },
        data: { label: meta.label, action: act, headerColor: meta.headerColor },
      });
      nextEdges.push({
        id: `e-${prevId}-${id}`,
        source: prevId,
        target: id,
        animated: true,
        style: { stroke: '#ffffff', strokeWidth: 2.5 },
      });
      prevId = id;
    });
    setNodes(nextNodes);
    setEdges(nextEdges);
    setSeq(externalActions.length + 1);
  }, [externalActions, setNodes, setEdges]);

  useEffect(() => {
    const ids:string[]=[];
    const acts = extractChain(nodes, edges,ids);
    const loose=nodes.find(n=>n.data.action&&!ids.includes(n.id)&&!edges.some(e=>e.target===n.id));
    onGap(loose?'from-'+(ids.at(-1)??'bp-start')+'|into-'+loose.id:'');
    queueMicrotask(() => onActionsChange(acts));
  }, [nodes, edges, onActionsChange,onGap]);

  const onConnect = useCallback(
    (conn: Connection) => {
      setEdges((eds) =>
        addEdge({ ...conn, animated: true, style: { stroke: '#ffffff', strokeWidth: 2.5 } }, eds)
      );
    },
    [setEdges]
  );

  const appendNode = (act: WorldAction) => {
    const id = `bp-n-${seq}`;
    const meta = ACTION_META[act];
    const tailId = nodes[nodes.length - 1]?.id ?? 'bp-start';
    const col = nodes.length % 3;
    const row = Math.floor(nodes.length / 3);
    const newNode: Node<BpNodeData> = {
      id,
      type: 'worldBp',
      position: { x: 24 + col * 185, y: 80 + row * 95 },
      data: { label: meta.label, action: act, headerColor: meta.headerColor },
    };
    setNodes((nds) => [...nds, newNode]);
    setEdges((eds) => [
      ...eds,
      {
        id: `e-${tailId}-${id}`,
        source: tailId,
        target: id,
        animated: true,
        style: { stroke: '#ffffff', strokeWidth: 2.5 },
      },
    ]);
    setSeq((n) => n + 1);
  };

  const clearGraph = () => {
    setNodes([START_NODE]);
    setEdges([]);
    setSeq(1);
  };

  return (
    <div className="flex flex-col h-full gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {(['move', 'turnLeft', 'turnRight', 'jump', 'collect', 'turnAround', 'safeMove', 'jumpGap', 'scan',...skills.map(row=>row[0])] as WorldAction[]).map((act) => (
          <button
            data-guide={"cmd-"+act} key={act} title={skillInfo.get(act)?.[3]}
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              appendNode(act);
            }}
            className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-[11px] font-extrabold text-white transition"
          >
            + <StudioText text={String(ACTION_META[act].label)}/>
          </button>
        ))}
        <button
          type="button"
          onClick={(e) => {
            blurOnClick(e);
            clearGraph();
          }}
          className="ml-auto px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-[11px] font-bold text-rose-200"
        >
          Clear Graph
        </button>
      </div>

      <div className="flex-1 min-h-[260px] rounded-2xl overflow-hidden border border-white/10 bg-[#090e1c]">
        <ReactFlow
          nodes={activeIndex<0?nodes:(()=>{const ids:string[]=[];extractChain(nodes,edges,ids);return nodes.map(n=>n.id===ids[activeIndex]?{...n,style:{outline:"3px solid #67e8f9",boxShadow:"0 0 20px #22d3ee"}}:n)})()}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          connectionRadius={36}
          fitView
        >
          <Background color="#1e293b" gap={18} />
          <Controls />
        </ReactFlow>
      </div>
    </div>
  );
}
