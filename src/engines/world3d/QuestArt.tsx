import React,{memo,useMemo,useRef,useLayoutEffect} from 'react';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {useFrame} from '@react-three/fiber';
import type {World3DLevel} from '@/data/world3dLevels';
import {seeded} from '@/data/seed';

type Stamp=[number,number,number,number,number,number,string,number?,number?];
function Batch({items,shape}:{items:Stamp[];shape:'cap'|'stone'|'blade'|'rock'|'paver'}){
 const ref=useRef<T.InstancedMesh>(null);
 const geometry=useMemo(()=>{
   if(shape==='blade')return new T.ConeGeometry(.5,1,4);
   if(shape==='rock')return new T.DodecahedronGeometry(.55);
   if(shape==='cap')return new RoundedBoxGeometry(.955,.205,.955,2,.068);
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
   <meshStandardMaterial roughness={.78} flatShading={shape==='blade'||shape==='rock'}/>
 </instancedMesh>
}
export const Landscape=memo(function Landscape({level}:{level:World3DLevel}){
 const batches=useMemo(()=>{
   const cap:Stamp[]=[],stone:Stamp[]=[],blade:Stamp[]=[],rock:Stamp[]=[],paver:Stamp[]=[];
   const random=seeded(level.levelNumber+11),o=(level.gridSize-1)/2,w=level.world;
   const meadow=[1,7,13].includes(w.worldNumber),tech=[5,10,14,20].includes(w.worldNumber);
   const tint=(color:string,f:number)=>'#'+new T.Color(color).multiplyScalar(f).getHexString();
   const turf=w.worldNumber===1?'#6cc95a':w.tileColor;
   const earth=meadow?'#8b5941':tint(w.sideColor,.68);
   level.tiles.forEach((row,j)=>row.forEach((kind,i)=>{
     if(['water','void','gap','bridge'].includes(kind))return;
     const x=i-o,z=j-o;
     const c=kind==='goal'?'#ffb735':tint(turf,((i+j)%2?.82:1)+random(8)*.01);
     cap.push([x,.09,z,1,1,1,c]);
     stone.push([x,-.12,z,.92,.24,.92,tint(turf,.47)],[x,-.38,z,.89,.3,.89,earth]);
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
         else rock.push([px,.196,pz,.095,.072,.13,tint(c,.62),random(5)]);
       }
     }
     if(kind==='wall'&&meadow){
       for(let k=0;k<6;k++){
         const a=k*2.4;
         rock.push([x+.187*Math.cos(a),.68+k*.045,z+.187*Math.sin(a),.43,.39,.43,
          (w.worldNumber===7?['#e24d90','#f87ab3','#ffadd0']:['#11734c','#219950','#58bf58'])[Math.floor(k/2)],a]);
       }
     }
     for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
       if(!['void','gap','water'].includes(level.tiles[j+dz]?.[i+dx]??'void'))continue;
       const h=.55+random(70)/100;
       rock.push([x+dx*.28,-.6,z+dz*.28,.65,h,.65,tint(earth,.73+random(30)/100),random(6)]);
       if(meadow&&random(2))for(let k=0;k<3;k++)
         rock.push([x+dx*.47+k*.04,-.08-k*.16,z+dz*.47,.17,.29,.17,['#479e43','#2a8538','#73b644'][k],k]);
     }
   }));
   // Distant, tapered satellite islands stay below the playable plane.
   for(let i=0;i<14;i++){
     const a=i*2.4,r=o+4+random(50)/10,x=Math.cos(a)*r,z=Math.sin(a)*r,y=-3-random(40)/10,s=.5+random(95)/100;
     rock.push([x,y-.56*s,z,s,1.75*s,s,tint(w.sideColor,.72),a],[x,y,z,1.2*s,.46*s,1.2*s,turf,a]);
     for(let k=-1;k<2;k++)blade.push([x+k*.22*s,y+.48*s,z,.4*s,(k?.68:1.12)*s,.4*s,meadow?'#146a51':w.accentColor,a,k*.18]);
   }
   return {cap,stone,blade,rock,paver};
 },[level]);
 return <>{(Object.keys(batches) as (keyof typeof batches)[]).map(shape=>batches[shape].length>0&&<Batch key={shape} shape={shape} items={batches[shape]}/>)}</>;
});

export function Rift({color}:{color:string}){
 const uniforms=useMemo(()=>({t:{value:0},ink:{value:new T.Color(color)}}),[color]);
 useFrame(({clock})=>{uniforms.t.value=clock.elapsedTime});
 return <mesh position={[0,.56,0]}>
  <circleGeometry args={[.253,48]}/>
  <shaderMaterial uniforms={uniforms} side={T.DoubleSide} transparent depthWrite={false}
  vertexShader="varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"
  fragmentShader={`varying vec2 v;uniform float t;uniform vec3 ink;
   void main(){float r=length(v);float w=sin(atan(v.y,v.x)*4.+r*15.-t*3.);
   float wave=pow(.5+.5*w,4.)*.44;
   gl_FragColor=vec4(ink*(.19+r*.62+wave)+vec3(pow(r,6.)*.75+.24*wave),.91);
   #include <colorspace_fragment>
   }`}/>
 </mesh>
}

export const Equipment=memo(function Equipment({skin}:{skin:string}){
 const gold=<meshStandardMaterial color="#ffce64" roughness={.26} metalness={.32}/>;
 const light=<meshStandardMaterial color="#b6faff" emissive="#22d3ee" emissiveIntensity={1.5}/>;
 if(skin==='🦉')return <group>
   {[-1,1].map(d=><group key={d}>
    <mesh position={[d*.086,.594,0]} rotation={[0,0,-d*.32]}><coneGeometry args={[.051,.14,5]}/>{gold}</mesh>
    <mesh position={[d*.26,.286,0]} scale={[1,.62,1.15]}><sphereGeometry args={[.129,12,8,0,Math.PI*2,0,1.9]}/>{gold}</mesh>
    {[0,1,2].map(i=><mesh key={i} position={[d*(.245+i*.04),.175-i*.018,.068]} rotation={[.22,0,d*.22]} scale={[.48,1,.42]}>
      <sphereGeometry args={[.102,10,8]}/><meshStandardMaterial color={['#08745c','#19a881','#67db95'][i]}/>
    </mesh>)}
   </group>)}
   <mesh position={[0,.106,.305]} rotation={[0,0,.785]}><boxGeometry args={[.082,.082,.025]}/>{gold}</mesh>
   <mesh position={[0,.106,.328]}><octahedronGeometry args={[.045]}/>{light}</mesh>
 </group>;
 if(skin==='🧙‍♂️')return <group>
   <mesh position={[0,.037,0]} rotation={[Math.PI/2,0,0]}><torusGeometry args={[.214,.017,6,28]}/>{gold}</mesh>
   <mesh position={[.328,.597,.08]}><torusGeometry args={[.113,.015,8,32]}/>{gold}</mesh>
   {[0,1,2,3,4].map(i=><mesh key={i} position={[.328+.11*Math.cos(i*1.257),.597+.11*Math.sin(i*1.257),.08]}><octahedronGeometry args={[.024]}/>{light}</mesh>)}
 </group>;
 if(skin==='🐉')return <group>{[-1,1].map(d=><group key={d}>
   {[0,1,2].map(i=><mesh key={i} position={[d*(.14-i*.026),.35-i*.085,.13]} scale={[1,.52,.62]} rotation={[0,0,d*.45]}><dodecahedronGeometry args={[.096]}/>{gold}</mesh>)}
   <mesh position={[d*.065,.433,.352]}><sphereGeometry args={[.017,8,6]}/><meshStandardMaterial color="#5b1c28"/></mesh>
 </group>)}</group>;
 const bot=skin==='🤖';
 return <group>
 {[-1,1].map(d=><group key={d} position={[d*.143,.134,-.207]}>
   <mesh><capsuleGeometry args={[.074,.181,5,12]}/><meshStandardMaterial color={bot?'#134689':'#fafafa'} metalness={.18}/></mesh>
   <mesh position={[0,-.12,0]}><cylinderGeometry args={[.077,.063,.079,12]}/><meshStandardMaterial color="#233148"/></mesh>
   <mesh position={[0,-.176,0]} rotation={[Math.PI,0,0]}><coneGeometry args={[.053,.094,12]}/>{light}</mesh>
 </group>)}
 {bot?[0,1,2].map(i=><mesh key={i} position={[(i-1)*.057,.19,.18]}><boxGeometry args={[.029,.102,.014]}/>{light}</mesh>):
 <mesh position={[0,.155,.213]}><torusGeometry args={[.063,.018,8,24]}/>{gold}</mesh>}
 </group>
})
