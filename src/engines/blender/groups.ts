import {Vector3,Quaternion,Euler} from 'three';
import type {BlenderSceneState as Scene,BlenderMesh as Mesh} from './types';
export function selection(s:Scene){
 return s.selectedMeshId?s.selectedIds?.includes(s.selectedMeshId)?s.selectedIds:[s.selectedMeshId]:[];
}
export function selectMesh(s:Scene,id:string,shift=false){
 const ids=selection(s),selectedIds=shift?(ids.includes(id)?ids.filter(i=>i!==id):[...ids,id]):[id];
 return {...s,selectedIds,selectedMeshId:selectedIds.at(-1)??null};
}
export function grouped(prev:Scene,next:Scene):Scene{
 const ids=selection(next),a=prev.meshes.find(m=>m.id===next.selectedMeshId),b=next.meshes.find(m=>m.id===next.selectedMeshId);
 if(ids.length<2||!a||!b||a===b)return next;
 const q=(m:Mesh)=>new Quaternion().setFromEuler(new Euler(...m.rotation));
 const dq=q(b).multiply(q(a).invert());
 const ratio=new Vector3(...b.scale).divide(new Vector3(...a.scale));
 if(a.position===b.position&&a.rotation===b.rotation&&a.scale===b.scale)return next;
 return {...next,meshes:next.meshes.map(m=>{
 if(!ids.includes(m.id)||m===b)return m;
 const r=new Euler().setFromQuaternion(dq.clone().multiply(q(m)));
 return {...m,position:new Vector3(...m.position).sub(new Vector3(...a.position)).multiply(ratio).applyQuaternion(dq).add(new Vector3(...b.position)).toArray(),rotation:[r.x,r.y,r.z],scale:new Vector3(...m.scale).multiply(ratio).toArray()};
 })};
}
export const finishes:[string,string,number,number][]=[
 ['Matte Clay','#d48a70',.92,0],['Brushed Aluminum','#dbeafe',.38,.9],['Anodized Gold','#facc15',.23,.86],['Glass','#93e4ff',.08,.03],['Emissive Neon','#34d399',.24,.1],['Carbon','#273449',.55,.45]
];