import type { Lesson } from './types';
import type { BlenderMesh, MeshPrimitiveType } from '@/engines/blender/types';
import { createDefaultBlenderScene } from '@/engines/blender/types';

const steel='#64748b', ice='#dbeafe', amber='#facc15', coral='#f97316', mint='#34d399', sky='#38bdf8';
function part(name:string,type:MeshPrimitiveType,color:string,y:number,width:number,height:number,x=0,z=0,depth=width):BlenderMesh {
  return {name,id:name,type,color,position:[x,y,z],rotation:[0,0,0],scale:[width,height,depth],extrusions:[]};
}
const models: [string,BlenderMesh[]][] = [
  ['Forest pine',[part('Trunk','cylinder',steel,.45,.36,.9),part('Canopy','cone',mint,1.15,1.6,1.2),part('Crown','cone',mint,1.9,1.1,1.4)]],
  ['Signal buoy',[part('Float','cylinder',coral,.2,1.5,.4),part('Mast','cylinder',ice,.9,.22,1.4),part('Light','sphere',amber,1.7,.6,.6)]],
  ['Orbital rocket',[part('Nozzle','cylinder',steel,.2,.7,.4),part('Hull','cylinder',ice,1.1,.9,1.4),part('Window','sphere',sky,1.3,.4,.4,0,.4,.15),part('Nose','cone',coral,2.3,.9,.9)]],
  ['Arcade cabinet',[part('Cabinet','cube',steel,1,1.4,2,0,0,.9),part('Screen','cube',sky,1.3,1,.8,0,.46,.1),part('Deck','cube',coral,.8,1.4,.2,0,.6,.5)]],
  ['Robot scout',[part('Body','cube',ice,.6,1,1.2),part('Head','cube',steel,1.6,1.4,.8),part('Visor','cube',sky,1.6,1.1,.3,0,.7,.1)]],
  ['Launch gate',[part('Left','cube',steel,1,.3,2,-1),part('Right','cube',steel,1,.3,2,1),part('Beam','cube',mint,2.1,2.3,.2,0,0,.3)]],
  ['Power cell',[part('Core','cylinder',mint,1,1,2),part('Base','cylinder',steel,.1,1.3,.2),part('Cap','cylinder',steel,1.9,1.3,.2)]],
  ['Studio desk',[part('Leg A','cube',steel,.6,.2,1.2,-1,0,1),part('Leg B','cube',steel,.6,.2,1.2,1,0,1),part('Surface','cube',ice,1.3,2.6,.2,0,0,1.2)]],
  ['Relay tower',[part('Base','cylinder',steel,.2,1.4,.4),part('Pole','cylinder',ice,1.2,.2,1.6),part('Dish','torus',sky,2,.9,.9)]],
  ['Reactor shrine',[part('Plinth','cube',steel,.2,2,.4),part('Halo','torus',amber,1.4,1.6,1.6),part('Orb','sphere',sky,1.4,.8,.8)]],
];

export const designLabs:Lesson[] = models.map(([title,parts],i)=>{
  const id='project-model-'+(i+1);
  const target=parts[parts.length-1];
  const xyz=([x,y,z]:number[])=>[x,z,y].join(', ');
  const meshes=parts.map(p=>p===target ? {...p,position:[1.8,.5,0] as BlenderMesh['position'],
    scale:[1,1,1] as BlenderMesh['scale'],color:'#a78bfa'}:p);
  return {id,title,track:'blender',unitNumber:76,unitTitle:'Prop design workshop',estimatedMinutes:5,
    subtitle:'Complete the '+title.toLowerCase()+' model.',challenges:[{
      id:id+'-assemble',track:'blender',title:'Fit the '+target.name,xp:80,shortcutTokens:[],
      instruction:'Select '+target.name+'. Set Move XYZ to ('+xyz(target.position)+'), Scale XYZ to ('+xyz(target.scale)+') and material to '+target.color+'.',
      hint:'Use the XYZ fields in Scene Collection. Press Enter after each edit. Hover over the color swatches to identify the finish.',
      initialScene:{...createDefaultBlenderScene(),guide:parts,meshes,selectedMeshId:target.id,shading:'material'},
      validate:s=>parts.every(p=>s.meshes.some(m=>m.id===p.id && m.color===p.color &&
        (['position','scale','rotation'] as const).every(k=>p[k].every((v,j)=>Math.abs(m[k][j]-v)<.04))))
    }]};
});
