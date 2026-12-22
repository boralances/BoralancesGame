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
   const meadow=[1,7,13].includes(w.worldNumber),tech=[5,10,12,16,20].includes(w.worldNumber);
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
     if(kind==='floor'&&meadow&&!random(5)){
       for(let k=0;k<2;k++){
         const u=x+.22-k*.13,v=z+.26,h=.13-k*.045;
         stone.push([u,.19+h/2,v,.044,h,.044,'#ffecd2']);
         rock.push([u,.19+h,v,h*1.53,h*.87,h*1.53,'#ed503d'],[u+.02,.19+h*1.42,v,.055,.026,.06,'#fffbe1']);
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
       if(tech){
         for(const off of [-.31,.31])stone.push([x+dx*.46+dz*off,-.15,z+dz*.46+dx*off,.046,.32,.046,w.accentColor]);
         stone.push([x+dx*.46,-.31,z+dz*.46,dx?.04:.65,.04,dz?.04:.65,w.accentColor]);
       }
       if(meadow&&random(2))for(let k=0;k<3;k++)
         rock.push([x+dx*.47+k*.04,-.08-k*.16,z+dz*.47,.17,.29,.17,['#479e43','#2a8538','#73b644'][k],k]);
     }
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

export function Scout(){
 const drone=useRef<T.Group>(null);
 useFrame(({clock})=>{
   const g=drone.current;if(!g)return;
   const t=clock.elapsedTime;
   g.position.set(.48,.78+.06*Math.sin(t*6),.14);
   g.rotation.set(.28,.64*Math.sin(t*7),.13*Math.cos(t*6));
 });
 return <group ref={drone}>
   <mesh scale={[1,.8,1]}><sphereGeometry args={[.145,16,12]}/><meshStandardMaterial color="#ebf7ff" metalness={.32}/></mesh>
   <mesh position={[0,0,.101]}><sphereGeometry args={[.091,16,10]}/><meshStandardMaterial color="#0b1930"/></mesh>
   <mesh position={[0,0,.18]}><sphereGeometry args={[.044,12,8]}/><meshBasicMaterial color="#36fbff"/></mesh>
   {[-1,1].map(side=><mesh key={side} position={[side*.185,0,0]} rotation={[Math.PI/2,0,0]}>
     <torusGeometry args={[.068,.017,6,20]}/><meshBasicMaterial color="#00ceff"/>
   </mesh>)}
 </group>
}
