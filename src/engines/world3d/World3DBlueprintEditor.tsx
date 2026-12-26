'use client';

import {commandLabel} from './commands';
import {StudioText} from '@/components/icons/StudioIcons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls, MiniMap, type ReactFlowInstance,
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
  order?: number;
}

function WorldBpNode({ id,data }: NodeProps<Node<BpNodeData>>) {
  return (
    <div className="min-w-[140px] rounded-xl border border-white/20 bg-[#0f1629]/95 shadow-xl text-white">
      <div
        className="px-3 py-1.5 rounded-t-[11px] text-sm font-bold tracking-wide"
        style={{ background: data.headerColor }}
      >
        {data.order ? data.order+". " : ""}<StudioText text={String(data.label)}/>
      </div>
      <div className="px-3 py-2 flex items-center justify-between text-xs font-mono text-slate-300 relative">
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

const HEADERS: Partial<Record<WorldAction, string>> = {
  move: 'linear-gradient(90deg,#0284c7,#0ea5e9)',
  turnLeft: 'linear-gradient(90deg,#7c3aed,#a855f7)',
  turnRight: 'linear-gradient(90deg,#9333ea,#c084fc)',
  jump: 'linear-gradient(90deg,#b45309,#d97706)',
  collect: 'linear-gradient(90deg,#047857,#059669)',
};
const actionMeta = (action: WorldAction) => ({ label: commandLabel(action), headerColor: HEADERS[action] ?? '#14615c' });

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
  /** Receives the function the shared command bar calls to add a node. */
  addRef: React.RefObject<((action: WorldAction) => void) | null>;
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
  activeIndex=-1,addRef,onGap,onActionsChange,
}: World3DBlueprintEditorProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<BpNodeData>>([START_NODE]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const view = React.useRef<ReactFlowInstance<Node<BpNodeData>,Edge> | null>(null);
  const [overview,showOverview]=useState(false);
  const [seq, setSeq] = useState(1);

  // Allow parent "Load Solution" to populate Blueprint nodes cleanly
  useEffect(() => {
    if (!externalActions) return;
    const nextNodes: Node<BpNodeData>[] = [START_NODE];
    const nextEdges: Edge[] = [];
    let prevId = 'bp-start';
    externalActions.forEach((act, idx) => {
      const id = `bp-sol-${idx + 1}`;
      const meta = actionMeta(act);
      const col = (idx + 1) % 3;
      const row = Math.floor((idx + 1) / 3);
      nextNodes.push({
        id,
        type: 'worldBp',
        position: { x: 24 + col * 225, y: 80 + row * 132 },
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

  const chain:string[]=[];
  extractChain(nodes,edges,chain);
  const stranded=nodes.length-chain.length-1;
  const arrange=()=>{
    const order=['bp-start',...chain,...nodes.filter(n=>n.data.action&&!chain.includes(n.id)).map(n=>n.id)];
    setNodes(list=>list.map(n=>{
      const i=order.indexOf(n.id);
      return {...n,position:{x:24+(i%3)*225,y:50+Math.floor(i/3)*132}};
    }));
    requestAnimationFrame(()=>view.current?.fitView({padding:.15,duration:250}));
  };
  const onConnect = useCallback(
    (conn: Connection) => {
      if(conn.target==='bp-start'||conn.target===conn.source)return;
      const seen=new Set([conn.source]);
      let id:string|undefined=conn.target;
      while(id){
        if(seen.has(id))return;
        seen.add(id);
        const current:string=id;
        id=edges.find(e=>e.source===current)?.target;
      }
      setEdges((eds) =>
        addEdge({ ...conn, animated: true, style: { stroke: '#ffffff', strokeWidth: 2.5 } }, eds.filter(e=>e.source!==conn.source&&e.target!==conn.target))
      );
    },
    [setEdges,edges]
  );

  const appendNode = (act: WorldAction) => {
    const id = `bp-n-${seq}`;
    const meta = actionMeta(act);
    const tailId = chain.at(-1) ?? 'bp-start';
    const col = nodes.length % 3;
    const row = Math.floor(nodes.length / 3);
    const newNode: Node<BpNodeData> = {
      id,
      type: 'worldBp',
      position: { x: 24 + col * 225, y: 80 + row * 132 },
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

  useEffect(() => {
    addRef.current = appendNode;
    return () => { addRef.current = null; };
  });

  const clearGraph = () => {
    setNodes([START_NODE]);
    setEdges([]);
    setSeq(1);
  };

  return (
    <div className="flex flex-col h-full gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={stranded?'text-amber-200':'text-teal-200'} role="status">{chain.length} linked{stranded?' / '+stranded+' disconnected':''}</span>
        <button className="studio-tool" onClick={arrange}>Arrange</button>
        <button className="studio-tool" aria-pressed={overview} onClick={()=>showOverview(!overview)}>Minimap</button>
        <button className="studio-tool" disabled={!chain.length} onClick={()=>{
          const last=chain.at(-1);
          setNodes(list=>list.filter(n=>n.id!==last));
          setEdges(list=>list.filter(e=>e.target!==last && e.source!==last));
        }}>Remove last</button>
        <button
          type="button"
          onClick={(e) => {
            blurOnClick(e);
            clearGraph();
          }}
          className="studio-tool ml-auto px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-[11px] font-bold text-rose-200"
        >
          Clear Graph
        </button>
      </div>

      <div className="flex-1 min-h-[260px] rounded-2xl overflow-hidden border border-white/10 bg-[#090e1c]">
        <ReactFlow<Node<BpNodeData>,Edge>
          nodes={nodes.map(node=>{
            const index=chain.indexOf(node.id);
            const color=index===activeIndex && index>=0?'#fde68a':index<0&&!node.data.isStart?'#fb7185':'';
            return {...node,data:{...node.data,order:index+1},style:color?{outline:'3px solid '+color,borderRadius:12}:node.style};
          })}
          onInit={instance=>{view.current=instance}}
          minZoom={0.12}
          edges={edges.map(e=>({...e,animated:e.target===chain[activeIndex],style:{stroke:e.target===chain[activeIndex]?'#fde68a':'#67e8f9',strokeWidth:e.target===chain[activeIndex]?4:2}}))}
          nodeTypes={NODE_TYPES}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          connectionRadius={36}
          fitView
        >
          <Background color="#1e293b" gap={18} />
          <Controls />
          {overview&&<MiniMap pannable zoomable nodeColor="#38bdf8" style={{width:132,height:82,background:"#111827"}}/>}
        </ReactFlow>
      </div>
    </div>
  );
}
