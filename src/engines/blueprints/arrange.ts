import type { Edge } from '@xyflow/react';
import type { BlueprintFlowNode } from './types';

// Layer dependencies from left to right. Break cycles deterministically.
export function arrangeGraph(nodes:BlueprintFlowNode[],edges:Edge[]) {
  const remaining=new Set(nodes.filter(n=>n.type==='blueprintNode').map(n=>n.id));
  const positions=new Map<string,{x:number;y:number}>();
  let x=32;
  while(remaining.size){
    const blocked=new Set(edges.filter(e=>remaining.has(e.source)).map(e=>e.target));
    const layer=nodes.filter(n=>remaining.has(n.id)&&!blocked.has(n.id));
    if(!layer.length) layer.push(nodes.find(n=>remaining.has(n.id))!);
    let y=96;
    let width=0;
    for(const node of layer){
      positions.set(node.id,{x,y});
      remaining.delete(node.id);
      width=Math.max(width,node.measured?.width??260);
      y+=Math.ceil(((node.measured?.height??160)+64)/16)*16;
    }
    x+=Math.ceil((width+96)/16)*16;
  }
  return nodes.map(n=>positions.has(n.id)?{...n,position:positions.get(n.id)!}:n);
}
