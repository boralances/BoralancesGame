import React from 'react';
import {Canvas} from '@react-three/fiber';
import {OrbitControls,RoundedBox,Sparkles} from '@react-three/drei';
import {StudioEnvironment} from '../blender/StudioEnvironment';
import {HeroCharacter,SpinningGem,GoalBeacon} from '../world3d/World3DViewport';

const palettes=[
 ['#75bdda','#60d695','#235351','#f4eabd'],
 ['#282650','#b89cff','#37315b','#4ef6ef'],
 ['#0c2745','#56cddd','#214565','#ff987d'],
 ['#632842','#fc885d','#482038','#ffed81'],
 ['#244578','#c6e8ff','#304267','#90edff'],
 ['#171936','#8273ff','#22204a','#ff80da']
];
type StageProps={map:string;lanes:number[];advanced:boolean;index:number;lane:number;gems:Set<number>;won:boolean;jump:boolean;variant:number};
export default function CourseStage({map,lanes,advanced,index,lane,gems,won,jump,variant}:StageProps){
 const [sky,ground,stone,accent]=palettes[variant%palettes.length];
 const o=(map.length-1)/2;
 const rows=advanced?[0,1]:[0];
 const at=(r:number)=>advanced?r-.5:0;
 return <div className="h-[clamp(175px,35vh,400px)] rounded-xl overflow-hidden relative">
  <Canvas shadows dpr={[1,1.5]} camera={{position:[1.2,map.length*.49,map.length*.85],fov:36,near:.1,far:80}}>
   <color attach="background" args={[sky]}/><fog attach="fog" args={[sky,map.length*1.15,map.length*2.6]}/>
   <StudioEnvironment intensity={.3}/>
   <hemisphereLight intensity={1.6} color="#fffaff" groundColor="#a6b4dc"/>
   <directionalLight position={[-3,7,4]} intensity={2.2} castShadow shadow-mapSize={[1024,1024]} shadow-camera-left={-10} shadow-camera-right={10}/>
   {Array.from({length:18},(_,k)=><group key={k} position={[(k-9)*1.35,-2.8,-3-(k%4)*1.3]}>
     <mesh><cylinderGeometry args={[.6,.95,3+(k*7%9)*.36,6]}/><meshStandardMaterial flatShading color={stone}/></mesh>
     <mesh position={[0,1.5+(k*7%9)*.18,0]}><coneGeometry args={[.7,1.6,6]}/><meshStandardMaterial color={k%3?ground:accent}/></mesh>
   </group>)}
   {Array.from(map).map((t,i)=>t==='~'?null:<group key={i} position={[i-o,0,0]}>
     {rows.map(r=><group key={r} position={[0,0,at(r)]}>
      <RoundedBox args={[.96,.69,.96]} radius={.08} smoothness={2} position={[0,-.24,0]} receiveShadow><meshStandardMaterial color={stone}/></RoundedBox>
      <RoundedBox args={[.98,.22,.98]} radius={.055} smoothness={2} position={[0,.09,0]} receiveShadow><meshStandardMaterial color={t==='F'?accent:ground}/></RoundedBox>
      <mesh position={[0,.205,.32]}><boxGeometry args={[.48,.012,.045]}/><meshBasicMaterial color={accent}/></mesh>
      {t==='#'&&lanes[i]===r&&<group position={[0,.54,0]}>
       <mesh castShadow><boxGeometry args={[.75,.68,.77]}/><meshStandardMaterial color="#be3349"/></mesh>
       <mesh rotation={[0,0,.5]} position={[0,0,.39]}><boxGeometry args={[.7,.12,.025]}/><meshBasicMaterial color="#ffe7ad"/></mesh>
      </group>}
      {t==='>'&&<group position={[0,.24,0]}>
       <mesh><boxGeometry args={[.86,.06,.85]}/><meshStandardMaterial color="#0086be" metalness={.5}/></mesh>
       {[-1,1].map(d=><mesh key={d} position={[0,.04,d*.143]} rotation={[0,d*.69,0]}><boxGeometry args={[.49,.025,.085]}/><meshBasicMaterial color="#d9ffff"/></mesh>)}
      </group>}
      {t==='F'&&<GoalBeacon x={0} z={0} offset={0} isBoss={advanced}/>}
      {t==='#'&&lanes[i]===r&&[-1,1].map(d=><group key={d} position={[d*.32,.56,.385]}>
        <mesh><boxGeometry args={[.07,.76,.08]}/><meshStandardMaterial color="#283147" metalness={.4}/></mesh>
        <mesh position={[0,.39,0]}><sphereGeometry args={[.064,8,8]}/><meshBasicMaterial color="#ffbb54"/></mesh>
      </group>)}
     </group>)}
     {gems.has(i)&&<SpinningGem x={0} z={at(lanes[i])} offset={0} color="#ffd347"/>}
   </group>)}
   <HeroCharacter targetX={Math.min(index,map.length-1)-o} targetZ={at(lane)} offset={0} jumping={jump} dir={1} won={won} heroSkin={['🦉','🤖','🐉'][variant%3]}/>
   <Sparkles count={42} size={2.5} speed={.45} color={accent} scale={[map.length,3,4]}/>
   <OrbitControls enablePan={false} enableDamping minDistance={3} maxDistance={map.length*1.7} maxPolarAngle={1.43}/>
  </Canvas>
  <div className="pointer-events-none absolute top-2 left-2 bg-slate-950/80 text-xs px-3 py-1 rounded-full">Drag to orbit · Scroll to zoom</div>
 </div>
}
