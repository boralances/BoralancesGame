import React,{memo,useMemo,useRef,useLayoutEffect} from 'react';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {World3DLevel} from '@/data/world3dLevels';
import {seeded} from '@/data/seed';
import {MEADOW_WORLDS,TECH_WORLDS,tint,turfOf} from './biome';

type Stamp=[number,number,number,number,number,number,string,number?,number?];
function Batch({items,shape}:{items:Stamp[];shape:'stone'|'blade'|'rock'|'paver'}){
 const ref=useRef<T.InstancedMesh>(null);
 const geometry=useMemo(()=>{
   if(shape==='blade')return new T.ConeGeometry(.5,1,4);
   if(shape==='rock')return new T.DodecahedronGeometry(.55);
   if(shape==='paver')return new RoundedBoxGeometry(.69,.052,.69,1,.024);
   return new T.BoxGeometry(1,1,1);
 },[shape]);
 React.useEffect(()=>()=>geometry.dispose(),[geometry]);
 useLayoutEffect(()=>{
   const mesh=ref.current;if(!mesh)return;
   const obj=new T.Object3D(),color=new T.Color();
   items.forEach(([x,y,z,w,h,d,c,yaw=0,roll=0],i)=>{
     obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(0,yaw,roll);
     obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);mesh.setColorAt(i,color.set(c));
   });
   mesh.instanceMatrix.needsUpdate=true;
   if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
   mesh.computeBoundingSphere();
 },[items]);
 return <instancedMesh ref={ref} args={[geometry,undefined,items.length]} receiveShadow castShadow={shape==='rock'||shape==='blade'}>
   {/* Lambert skips the reflection map, which these matte surfaces would not show anyway. */}
   <meshLambertMaterial flatShading={shape==='blade'||shape==='rock'}/>
 </instancedMesh>
}
/** Pavers and small ground cover on the island, and the distant islands around it. */
export const Landscape=memo(function Landscape({level}:{level:World3DLevel}){
 const batches=useMemo(()=>{
   const stone:Stamp[]=[],blade:Stamp[]=[],rock:Stamp[]=[],paver:Stamp[]=[];
   const random=seeded(level.levelNumber+11),o=(level.gridSize-1)/2,w=level.world;
   const meadow=MEADOW_WORLDS.includes(w.worldNumber),tech=TECH_WORLDS.includes(w.worldNumber);
   const turf=turfOf(level);
   level.tiles.forEach((row,j)=>row.forEach((kind,i)=>{
     if(['water','void','gap','bridge'].includes(kind))return;
     const x=i-o,z=j-o;
     if(kind==='path'){
       paver.push([x,.207,z,1,1,1,tech?'#c8f4ff':'#ffe4ad',(random(9)-4)*.012]);
       for(const a of [-1,1])stone.push([x+a*.24,.234,z-.24,.075,.008,.038,'#bc9567']);
     }
     if(kind==='floor'||kind==='path'){
       for(let b=0;b<2;b++){
         const px=x+(b?1:-1)*.345,pz=z+(random(2)?1:-1)*.32;
         if(meadow&&random(3)!==0){
           for(let k=-1;k<=1;k++)blade.push([px+k*.035,.245,pz,.053,.12+random(9)*.01,.052,k?'#308541':'#c6eb5f',.35,-k*.48]);
           if(!random(4))rock.push([px,.32,pz,.084,.075,.084,w.worldNumber===7?'#ffe1ed':'#fff1a1']);
         }else if(tech)stone.push([px,.195,pz,.12,.009,.035,w.accentColor]);
         else rock.push([px,.196,pz,.095,.072,.13,tint(turf,.58),random(5)]);
       }
     }
     if(kind==='floor'&&meadow&&!random(5)){
       for(let k=0;k<2;k++){
         const u=x+.22-k*.13,v=z+.26,h=.13-k*.045;
         stone.push([u,.19+h/2,v,.044,h,.044,'#ffecd2']);
         rock.push([u,.19+h,v,h*1.53,h*.87,h*1.53,'#ed503d'],[u+.02,.19+h*1.42,v,.055,.026,.06,'#fffbe1']);
       }
     }
     if(kind==='floor'&&meadow&&(i*7+j*13)%5===0)rock.push([x+.22,.23,z-.2,.1,.1,.1,(i+j)%2?'#facc15':'#f472b6']);
   }));
   // Distant, tapered satellite islands stay below the playable plane.
   for(let i=0;i<14;i++){
     const a=i*2.4,r=o+4+random(50)/10,x=Math.cos(a)*r,z=Math.sin(a)*r,y=-3-random(40)/10,s=.5+random(95)/100;
     rock.push([x,y-.56*s,z,s,1.75*s,s,tint(w.sideColor,.72),a],[x,y,z,1.2*s,.46*s,1.2*s,turf,a]);
     if(meadow||w.worldNumber===4){
       for(let k=-1;k<=1;k++){
         const u=x+k*s*.32,v=z+k*s*.12,h=s*(k?.68:1);
         stone.push([u,y+.33*s,v,.1*s,.4*s,.1*s,'#724339']);
         for(let j=0;j<3;j++){
           const d=h*(.78-j*.15);
           blade.push([u,y+s*.23+h*(.32+j*.24),v,d,h*.67,d,w.worldNumber===4&&j===2?'#fffaff':w.worldNumber===7?['#ba346d','#ee7a94','#ffcfdb'][j]:['#125542','#15815c','#62bb60'][j],a]);
         }
       }
     }else if(tech||[3,9,14,18].includes(w.worldNumber)){
       for(const side of [-1,1]){
         const u=x+side*.33*s;
         stone.push([u,y+.68*s,z,.24*s,s,.29*s,w.wallColor]);
         for(let j=0;j<4;j++)stone.push([u,y+(.37+j*.24)*s,z,.28*s,.055*s,.32*s,w.accentColor]);
         blade.push([u,y+1.47*s,z,.38*s,.62*s,.38*s,w.tileColor,.78]);
       }
       stone.push([x,y+1.17*s,z,1.13*s,.16*s,.38*s,w.tileColor]);
       rock.push([x,y+1.3*s,z,.24*s,.39*s,.24*s,w.accentColor]);
     }else for(let k=-2;k<=2;k++){
       const h=(1.45-.35*Math.abs(k))*s;
       blade.push([x+k*.17*s,y+h*.5,z,.41*s,h,.41*s,k?w.tileColor:w.accentColor,a,-k*.25]);
     }
   }
   return {stone,blade,rock,paver};
 },[level]);
 return <>{(Object.keys(batches) as (keyof typeof batches)[]).map(shape=>batches[shape].length>0&&<Batch key={shape} shape={shape} items={batches[shape]}/>)}</>;
});
