'use client';

import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { Direction } from '@/data/world3dLevels';
import { Equipment, Scout } from './QuestArt';
import { useDisposable } from './kit';
import { AIR_SECONDS, FAST_AIR_SECONDS } from './airTime';
import { LiveShader } from './LiveShader';
import { GLASS_FRAGMENT, GLASS_VERTEX, HOLO_FRAGMENT, HOLO_VERTEX } from './shaders';
import { useCalm } from './useCalm';

/** How far a full-speed turn leans the hero into the corner, in radians. */
const MAX_BANK = 0.3;
/** Parts smaller than this throw no visible shadow, so they stay out of the shadow pass. */
const SHADOW_RADIUS = 0.1;

function chevronShape(): THREE.ShapeGeometry {
  const arm = new THREE.Shape();
  arm.moveTo(0, -0.17);
  arm.lineTo(0.27, 0.07);
  arm.lineTo(0.27, 0.21);
  arm.lineTo(0, -0.03);
  arm.lineTo(-0.27, 0.21);
  arm.lineTo(-0.27, 0.07);
  return new THREE.ShapeGeometry(arm);
}

/** A thin plate in the outline of a five-pointed star. */
function starShape(): THREE.ExtrudeGeometry {
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.032 : 0.074, a = (i * Math.PI) / 5 + Math.PI / 2;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  return new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: 0.02, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 });
}

/** The light cone in front of the hero while a sensor command runs. */
function ScanCone() {
  const calm = useCalm();
  const uniforms = useMemo(() => ({ time: { value: 0 }, power: { value: 0.85 }, density: { value: 4 }, ink: { value: new THREE.Color('#22d3ee') } }), []);
  useFrame(({ clock }) => {
    uniforms.time.value = clock.elapsedTime * (calm ? 0.12 : 1);
  });
  return (
    <mesh position={[0, 0.12, 0.92]} rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[0.42, 0.05, 1.3, 24, 1, true]} />
      <LiveShader uniforms={uniforms} vertexShader={HOLO_VERTEX} fragmentShader={HOLO_FRAGMENT} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}

const GLASS = { ink: { value: new THREE.Color('#bfe9ff') } };

export function HeroCharacter({
  fast=false,
  bump,
  targetX,
  targetZ,
  dir,
  jumping,
  won = false,
  scanning = false,
  offset,
  heroSkin = '🦉',
}: {
  targetX: number;
  targetZ: number;
  dir: Direction;
  jumping: boolean;
  won?: boolean;
  fast?:boolean;bump?:boolean;scanning?: boolean;
  offset: number;
  heroSkin?: string;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const body=useRef<THREE.Group>(null);
  const spawn=useRef<[number,number,number]>([targetX-offset,.45,targetZ-offset]);
  React.useLayoutEffect(()=>{
    body.current?.traverse(child=>{
      if(!(child instanceof THREE.Mesh))return;
      child.geometry.computeBoundingSphere();
      child.castShadow=!child.material.transparent&&child.geometry.boundingSphere!.radius*Math.max(...child.scale.toArray())>SHADOW_RADIUS;
    });
  },[heroSkin]);
  const calm=useCalm();
  const chevron=useDisposable(chevronShape,[]);
  const chevronRef=useRef<THREE.Mesh>(null);
  const wing=useMemo(()=>new THREE.Shape([new THREE.Vector2(0,0),new THREE.Vector2(.12,.16),new THREE.Vector2(.38,.21),new THREE.Vector2(.31,.084),new THREE.Vector2(.37,-.04),new THREE.Vector2(.225,.005),new THREE.Vector2(.18,-.102),new THREE.Vector2(.098,-.048),new THREE.Vector2(0,0)]),[]);
  const leftWingRef = useRef<THREE.Mesh>(null);
  const rightWingRef = useRef<THREE.Mesh>(null);
  const orbRef = useRef<THREE.Mesh>(null);
  const orb2Ref = useRef<THREE.Mesh>(null);
  const tailRef = useRef<THREE.Group>(null);
  const capeRef = useRef<THREE.Group>(null);
  const eyesRef = useRef<THREE.Group>(null);
  const star = useDisposable(starShape, []);
  const recoil=useRef(0);React.useEffect(()=>{if(bump)recoil.current=1},[bump]);
  const motion=useRef({x:spawn.current[0],z:spawn.current[2],dx:0,dz:0,p:1,air:false});
  const feet=useRef<{mesh:THREE.Object3D;y:number;z:number;side:number}[]>([]);
  React.useLayoutEffect(()=>{
    feet.current=[];
    for(const side of [-1,1]){
      const mesh=body.current?.getObjectByName('foot'+side);
      if(mesh)feet.current.push({mesh,side,y:mesh.position.y,z:mesh.position.z});
    }
  },[heroSkin]);

  const targetRotY =
    dir === 0 ? Math.PI : dir === 1 ? Math.PI / 2 : dir === 2 ? 0 : -Math.PI / 2;

  useFrame(({ clock }, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    const speed = Math.min(1, delta * 14);
    recoil.current=Math.max(0,recoil.current-delta*2);g.rotation.x=calm?0:recoil.current*Math.sin(t*26)*.5;
    const life=calm?0:1,spin=calm?.15:1;
    const wx = targetX - offset;
    const wz = targetZ - offset;
    const m=motion.current;
    if(wx!==m.x||wz!==m.z){
      m.dx=wx-g.position.x;m.dz=wz-g.position.z;
      m.x=wx;m.z=wz;m.air=jumping;
      m.p=Math.hypot(m.dx,m.dz)>2.4?1:0;
    }
    m.p=Math.min(1,m.p+delta/(fast?FAST_AIR_SECONDS:AIR_SECONDS));
    const p=m.p,ease=p*p*(3-2*p);
    g.position.x=m.x-m.dx*(1-ease);
    g.position.z=m.z-m.dz*(1-ease);
    const travelDist=4*p*(1-p);
    const stride=Math.sin(p*Math.PI*2)*travelDist;
    const land=m.air&&p>.8?Math.sin((p-.8)*5*Math.PI):0;
    const crouch=m.air&&p<.2?Math.sin(p*5*Math.PI):0;
    let turn=targetRotY-g.rotation.y;
    turn=won?0:Math.atan2(Math.sin(turn),Math.cos(turn));
    for(const {mesh,y,z,side} of feet.current){
      const swing=side*stride;
      mesh.position.y=y+(m.air?.09*travelDist:.09*Math.max(0,swing));
      mesh.position.z=z+(m.air?.08*side*travelDist:.13*swing);
      mesh.rotation.x=m.air?side*.45*travelDist:-swing*.62;
    }
    if(body.current){
      const b=body.current;
      b.position.y=(m.air?.98*travelDist:.085*life*Math.abs(stride))+life*(won?.28*Math.abs(Math.sin(t*6)):.022*Math.sin(t*3));
      const bank=THREE.MathUtils.clamp(-turn*.32,-MAX_BANK,MAX_BANK);
      b.rotation.z=life*(-.12*stride+bank);
      b.rotation.x=THREE.MathUtils.lerp(b.rotation.x,scanning?.22:life*(m.air?.44*stride:.18*travelDist),speed);
      const stretch=life*((m.air?.2:.05)*travelDist-.26*land-.2*crouch-.1*Math.min(1,Math.abs(turn))+.013*Math.sin(t*3));
      b.scale.set(1.09-stretch*.5,1.09+stretch,1.09-stretch*.5);
    }

    if (won) g.rotation.y += life * delta * 4.5;
    else g.rotation.y += turn * speed;
    if (chevronRef.current) chevronRef.current.position.z = 0.8 + life * 0.045 * Math.sin(t * 4);

    if (leftWingRef.current && rightWingRef.current) {
      const flap = life*(Math.sin(t * 5)*.22+stride*(m.air?.83:.32)+(won?.5*Math.sin(t*15):0));
      leftWingRef.current.rotation.z = heroSkin==='🐉'?flap:.35+flap;
      rightWingRef.current.rotation.z = heroSkin==='🐉'?flap:-.35-flap;
    }

    // The cape lifts with speed. LED eyes blink, and narrow to a smile on a win.
    if (capeRef.current) capeRef.current.rotation.x = 0.1 + life * (travelDist * 0.55 + 0.03 * Math.sin(t * 2.3));
    if (eyesRef.current) eyesRef.current.scale.y = won ? 0.45 : life && t % 3.7 < 0.13 ? 0.12 : 1;
    if (tailRef.current) tailRef.current.rotation.y = life * Math.sin(t * (travelDist > 0.05 ? 9 : 3)) * 0.4;
    if (orbRef.current) {
      orbRef.current.position.x = Math.cos(t * spin * 2.6) * 0.42;
      orbRef.current.position.z = Math.sin(t * spin * 2.6) * 0.42;
      orbRef.current.position.y = 0.56 + Math.sin(t * spin * 4) * 0.08;
    }
    if (orb2Ref.current) {
      orb2Ref.current.position.x = Math.cos(-t * spin * 2.2 + Math.PI) * 0.36;
      orb2Ref.current.position.z = Math.sin(-t * spin * 2.2 + Math.PI) * 0.36;
      orb2Ref.current.position.y = 0.36 + Math.cos(t * spin * 3.5) * 0.07;
    }
  });

  const auraColor =
    heroSkin === '🐉'
      ? '#f97316'
      : heroSkin === '🐱‍🚀'
      ? '#f472b6'
      : heroSkin === '🧙‍♂️'
      ? '#818cf8'
      : heroSkin === '🤖'
      ? '#0ea5e9'
      : '#22c55e';

  return (
    <group ref={groupRef} position={spawn.current}>
      {/* Zero-cost Soft Ground Shadow + Aura Ring */}
      <mesh position={[0, -0.211, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.32, 16]} />
        <meshBasicMaterial color="#020617" transparent opacity={0.28} />
      </mesh>
      <mesh position={[0, -0.207, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.29, 0.39, 20]} />
        <meshStandardMaterial
          color={auraColor}
          emissive={auraColor}
          emissiveIntensity={0.9}
          transparent
          opacity={0.8}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Lies on the floor of the next tile: this way is "forward". */}
      {!won && (
        <mesh ref={chevronRef} geometry={chevron} position={[0, -0.18, 0.8]} rotation={[-Math.PI / 2, 0, 0]}>
          <meshBasicMaterial color="#ffe14a" toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* 3D Forward Scan Laser & Radar Ring when scan() / sensor runs */}
      {scanning && <Scout/>}
      {scanning && <ScanCone />}
      {scanning && (
        <group position={[0, -0.05, 0.85]}>
          <mesh position={[0, -0.14, 0.15]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.24, 0.4, 20]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}

      <group ref={body}><Equipment skin={heroSkin}/>
      {/* 1. KeyOwl Knight */}
      {heroSkin === '🦉' && (
        <group>
          <mesh position={[0, 0.2, 0]}>
            <capsuleGeometry args={[0.24, 0.2, 12, 32]} />
            <meshStandardMaterial color="#16a34a" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.14, 0.15]}>
            <sphereGeometry args={[0.16, 10, 10]} />
            <meshStandardMaterial color="#fef9c3" roughness={0.5} />
          </mesh>
          {[-1,1].map(side => <group key={side}>
            <mesh name={"foot"+side} position={[side*0.105,-0.125,0.08]} scale={[1,0.55,1.4]}>
              <sphereGeometry args={[0.09,16,10]}/>
              <meshStandardMaterial color="#ffb535"/>
            </mesh>
            <mesh position={[side*0.1,0.32,0.213]}>
              <torusGeometry args={[0.086,0.014,8,24]}/>
              <meshStandardMaterial color="#ffc857" metalness={0.35}/>
            </mesh>
            <mesh position={[side*0.1-0.011,0.335,0.299]}>
              <sphereGeometry args={[0.011,8,6]}/>
              <meshBasicMaterial color="white"/>
            </mesh>
          </group>)}
          <mesh position={[0,0.565,0.122]}>
            <octahedronGeometry args={[0.048]}/>
            <meshStandardMaterial color="#cffafe" emissive="#0891b2"/>
          </mesh>
          <mesh position={[0, 0.53, 0]}>
            <cylinderGeometry args={[0.13, 0.11, 0.09, 6]} />
            <meshStandardMaterial color="#facc15" emissive="#d97706" emissiveIntensity={0.4} />
          </mesh>
          <mesh position={[-0.16, 0.47, 0]} rotation={[0, 0, 0.4]}>
            <coneGeometry args={[0.08, 0.18, 6]} />
            <meshStandardMaterial color="#15803d" />
          </mesh>
          <mesh position={[0.16, 0.47, 0]} rotation={[0, 0, -0.4]}>
            <coneGeometry args={[0.08, 0.18, 6]} />
            <meshStandardMaterial color="#15803d" />
          </mesh>
          <mesh position={[-0.1, 0.32, 0.2]}>
            <sphereGeometry args={[0.078, 10, 10]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.1, 0.32, 0.2]}>
            <sphereGeometry args={[0.078, 10, 10]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh position={[-0.1, 0.32, 0.265]}>
            <sphereGeometry args={[0.038, 8, 8]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0.1, 0.32, 0.265]}>
            <sphereGeometry args={[0.038, 8, 8]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0, 0.23, 0.27]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.06, 0.12, 6]} />
            <meshStandardMaterial color="#f59e0b" />
          </mesh>
          <mesh ref={leftWingRef} position={[-0.29, 0.2, 0]}>
            <capsuleGeometry args={[0.083,0.135,6,16]} />
            <meshStandardMaterial color="#22c55e" />
          </mesh>
          <mesh ref={rightWingRef} position={[0.29, 0.2, 0]}>
            <capsuleGeometry args={[0.083,0.135,6,16]} />
            <meshStandardMaterial color="#22c55e" />
          </mesh>
          {/* Woodland cape + brow accents */}
          <group ref={capeRef} position={[0, 0.36, 0]}>
            <mesh position={[0, -0.21, 0]}>
              <cylinderGeometry args={[0.25, 0.36, 0.42, 18, 1, true, Math.PI - 0.95, 1.9]} />
              <meshStandardMaterial color="#065f46" roughness={0.6} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, -0.41, 0]}>
              <cylinderGeometry args={[0.358, 0.366, 0.035, 18, 1, true, Math.PI - 0.95, 1.9]} />
              <meshStandardMaterial color="#facc15" metalness={0.5} roughness={0.3} side={THREE.DoubleSide} />
            </mesh>
          </group>
          {[-1, 0, 1].map((i) => (
            <mesh key={`crest-${i}`} position={[i * 0.05, 0.63 - Math.abs(i) * 0.03, -0.07]} rotation={[-0.5, 0, -i * 0.4]} scale={[0.5, 1, 0.28]}>
              <coneGeometry args={[0.07, 0.24, 8]} />
              <meshStandardMaterial color={i ? '#22c55e' : '#a3e635'} roughness={0.5} />
            </mesh>
          ))}
          <mesh position={[-0.1, 0.41, 0.23]} rotation={[0, 0, -0.22]}>
            <boxGeometry args={[0.11, 0.025, 0.03]} />
            <meshStandardMaterial color="#fef08a" />
          </mesh>
          <mesh position={[0.1, 0.41, 0.23]} rotation={[0, 0, 0.22]}>
            <boxGeometry args={[0.11, 0.025, 0.03]} />
            <meshStandardMaterial color="#fef08a" />
          </mesh>
        </group>
      )}

      {/* 2. CyberBot X */}
      {heroSkin === '🤖' && (
        <group>
          <mesh name="foot-1" position={[-0.12, -0.09, 0]}>
            <boxGeometry args={[0.15, 0.14, 0.2]} />
            <meshStandardMaterial color="#1e293b" metalness={0.5} />
          </mesh>
          <mesh name="foot1" position={[0.12, -0.09, 0]}>
            <boxGeometry args={[0.15, 0.14, 0.2]} />
            <meshStandardMaterial color="#1e293b" metalness={0.5} />
          </mesh>
          <RoundedBox position={[0, 0.18, 0]} args={[0.44, 0.38, 0.34]} radius={0.06} smoothness={3}>
            <meshStandardMaterial color="#0284c7" roughness={0.22} metalness={0.45} />
          </RoundedBox>
          {[-1,1].map(side=><group key={side} position={[side*0.236,0.53,0]} rotation={[0,0,Math.PI/2]}>
            <mesh>
              <cylinderGeometry args={[0.093,0.093,0.065,16]}/>
              <meshStandardMaterial color="#334155" metalness={0.45}/>
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.059,0.059,0.075,16]}/>
              <meshStandardMaterial color="#7dd3fc" emissive="#0284c7"/>
            </mesh>
          </group>)}
          <mesh position={[0, 0.18, 0.18]} rotation={[Math.PI/2,0,0]}>
            <cylinderGeometry args={[0.08, 0.08, 0.04, 12]} />
            <meshStandardMaterial color="#38bdf8" emissive="#22d3ee" emissiveIntensity={1.8} />
          </mesh>
          {/* Reactor torus ring + shoulder pauldrons + twin back boosters */}
          <mesh position={[0, 0.18, 0.195]}>
            <torusGeometry args={[0.1, 0.018, 8, 20]} />
            <meshStandardMaterial color="#7dd3fc" emissive="#0ea5e9" emissiveIntensity={1.4} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={`bot-extra-${side}`}>
              <mesh position={[side * 0.28, 0.34, 0]}>
                <sphereGeometry args={[0.09, 10, 10]} />
                <meshStandardMaterial color="#0369a1" metalness={0.6} roughness={0.25} />
              </mesh>
              <mesh position={[side * 0.12, 0.2, -0.22]}>
                <cylinderGeometry args={[0.055, 0.065, 0.24, 10]} />
                <meshStandardMaterial color="#334155" metalness={0.65} />
              </mesh>
            </group>
          ))}
          <mesh position={[-0.29, 0.18, 0]}>
            <boxGeometry args={[0.11, 0.28, 0.13]} />
            <meshStandardMaterial color="#e0f2fe" />
          </mesh>
          <mesh position={[0.29, 0.18, 0]}>
            <boxGeometry args={[0.11, 0.28, 0.13]} />
            <meshStandardMaterial color="#e0f2fe" />
          </mesh>
          <RoundedBox position={[0, 0.53, 0]} args={[0.44, 0.32, 0.36]} radius={0.085} smoothness={3}>
            <meshStandardMaterial color="#f8fafc" roughness={0.18} />
          </RoundedBox>
          <RoundedBox position={[0, 0.53, 0.172]} args={[0.35, 0.16, 0.06]} radius={0.028} smoothness={2}>
            <meshStandardMaterial color="#0b1220" roughness={0.08} metalness={0.4} />
          </RoundedBox>
          <mesh position={[0, 0.476, 0.204]}>
            <boxGeometry args={[0.09, 0.012, 0.006]} />
            <meshBasicMaterial color="#67e8f9" />
          </mesh>
          <group ref={eyesRef} position={[0, 0.54, 0]}>
            <mesh position={[-0.085, 0, 0.196]} scale={[1, 1, 0.4]}>
            <sphereGeometry args={[0.04, 14, 10]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2.2} />
          </mesh>
            <mesh position={[0.085, 0, 0.196]} scale={[1, 1, 0.4]}>
            <sphereGeometry args={[0.04, 14, 10]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2.2} />
          </mesh>
          </group>
          <mesh position={[0, 0.76, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.14, 6]} />
            <meshStandardMaterial color="#94a3b8" />
          </mesh>
          <mesh position={[0, 0.85, 0]}>
            <sphereGeometry args={[0.055, 10, 10]} />
            <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={1.2} />
          </mesh>
          {jumping && (
            <mesh position={[0, -0.04, -0.2]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.13, 0.3, 8]} />
              <meshStandardMaterial color="#38bdf8" emissive="#facc15" emissiveIntensity={2.2} />
            </mesh>
          )}
        </group>
      )}

      {/* 3. PolyDragon */}
      {heroSkin === '🐉' && (
        <group>
          <group ref={tailRef} position={[0,0.12,-0.14]}>
            <mesh rotation={[-Math.PI/2-0.3,0,0]} position={[0,0.06,-0.19]}>
              <coneGeometry args={[0.112,0.47,10]}/>
              <meshStandardMaterial color="#b91c1c"/>
            </mesh>
            <mesh position={[0,0.13,-0.39]}>
              <octahedronGeometry args={[0.074]}/>
              <meshStandardMaterial color="#fbbf24" emissive="#c2410c"/>
            </mesh>
            <mesh position={[0,0.21,-0.41]}>
              <coneGeometry args={[0.05,0.17,7]}/>
              <meshBasicMaterial color="#ffb02e" transparent opacity={0.85}/>
            </mesh>
            <mesh position={[0,0.19,-0.41]}>
              <coneGeometry args={[0.026,0.1,6]}/>
              <meshBasicMaterial color="#fff3b0"/>
            </mesh>
          </group>
          <mesh position={[0,0.405,0.266]} scale={[1.4,0.7,1]}>
            <sphereGeometry args={[0.1,16,10]}/>
            <meshStandardMaterial color="#f87171"/>
          </mesh>
          {[-1,1].map(side=><group key={side}>
            <mesh position={[side*0.1,0.5,0.305]} scale={[0.5,1,0.5]}>
              <sphereGeometry args={[0.028,12,8]}/><meshStandardMaterial color="#241322"/>
            </mesh>
            <mesh position={[side*0.055,0.435,0.35]}>
              <sphereGeometry args={[0.015,8,6]}/><meshStandardMaterial color="#451a03"/>
            </mesh>
          </group>)}
          <mesh position={[0, 0.16, 0]}>
            <dodecahedronGeometry args={[0.26, 0]} />
            <meshStandardMaterial color="#dc2626" roughness={0.32} />
          </mesh>
          <mesh position={[0, 0.14, 0.16]}>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshStandardMaterial color="#fde047" />
          </mesh>
          <RoundedBox position={[0,.46,.08]} args={[.34,.29,.36]} radius={.076} smoothness={3} castShadow><meshStandardMaterial color="#ef4444" roughness={.35}/></RoundedBox>
          {[-1, 0, 1].map((i) => (
            <mesh key={`crown-${i}`} position={[i * 0.06, 0.63, -0.05]} rotation={[-0.7, 0, -i * 0.35]}>
              <coneGeometry args={[0.028, 0.13, 5]} />
              <meshStandardMaterial color="#fde68a" roughness={0.35} />
            </mesh>
          ))}
          <mesh position={[-0.12, 0.66, 0.02]} rotation={[-0.35, 0, 0.28]}>
            <coneGeometry args={[0.055, 0.24, 6]} />
            <meshStandardMaterial color="#facc15" emissive="#d97706" emissiveIntensity={0.4} />
          </mesh>
          <mesh position={[0.12, 0.66, 0.02]} rotation={[-0.35, 0, -0.28]}>
            <coneGeometry args={[0.055, 0.24, 6]} />
            <meshStandardMaterial color="#facc15" emissive="#d97706" emissiveIntensity={0.4} />
          </mesh>
          <mesh position={[-0.1, 0.5, 0.26]}>
            <sphereGeometry args={[0.05, 8, 8]} />
            <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={0.8} />
          </mesh>
          <mesh position={[0.1, 0.5, 0.26]}>
            <sphereGeometry args={[0.05, 8, 8]} />
            <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={0.8} />
          </mesh>
          {[-1,1].map(side=><group key={side} position={[side*.16,.28,-.08]} scale={[side,1,1]}>
            <mesh ref={side===1?rightWingRef:leftWingRef}>
              <extrudeGeometry args={[wing,{depth:.027,bevelSize:.009,bevelThickness:.01,bevelSegments:2}]}/>
              <meshStandardMaterial color="#ff8c44" roughness={.4}/>
              <mesh position={[.248,.18,.02]} rotation={[0,0,-1.37]}><capsuleGeometry args={[.022,.234,4,8]}/><meshStandardMaterial color="#a52739"/></mesh>
            </mesh>
          </group>)}
          {/* Dorsal spine plates, clawed feet, and jump ember sparks */}
          {[0.34, 0.22, 0.1].map((y, idx) => (
            <mesh key={`spine-${idx}`} position={[0, y, -0.22 - idx * 0.03]} rotation={[-0.4, 0, 0]}>
              <coneGeometry args={[0.045, 0.12, 4]} />
              <meshStandardMaterial color="#facc15" emissive="#ea580c" emissiveIntensity={0.5} />
            </mesh>
          ))}
          {[-1, 1].map((side) => (
            <mesh name={"foot"+side} key={`claw-${side}`} position={[side * 0.12, -0.1, 0.08]} scale={[1, 0.55, 1.35]}>
              <sphereGeometry args={[0.08, 10, 8]} />
              <meshStandardMaterial color="#991b1b" />
            </mesh>
          ))}
          {jumping && (
            <mesh position={[0, -0.05, -0.18]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.12, 0.28, 8]} />
              <meshStandardMaterial color="#fb923c" emissive="#facc15" emissiveIntensity={2.2} />
            </mesh>
          )}
        </group>
      )}

      {/* 4. AstroCat */}
      {heroSkin === '🐱‍🚀' && (
        <group>
          <mesh position={[0, 0.14, 0]}>
            <cylinderGeometry args={[0.2, 0.23, 0.34, 10]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.32, 0]} rotation={[Math.PI/2,0,0]}>
            <torusGeometry args={[0.2, 0.045, 8, 32]} />
            <meshStandardMaterial color="#f472b6" emissive="#ec4899" emissiveIntensity={0.7} />
          </mesh>
          {[-1,1].map(side=><group key={side}>
            <mesh position={[side*0.065,0.535,0.154]}>
              <sphereGeometry args={[0.026,12,10]}/><meshStandardMaterial color="#10162a"/>
            </mesh>
            <mesh position={[side*0.099,0.478,0.137]} scale={[1,0.5,0.5]}>
              <sphereGeometry args={[0.029,12,8]}/><meshStandardMaterial color="#fb7185"/>
            </mesh>
            <mesh name={"foot"+side} position={[side*0.103,-0.075,0.035]}>
              <capsuleGeometry args={[0.075,0.065,5,12]}/><meshStandardMaterial color="#cbd5e1"/>
            </mesh>
          </group>)}
          <mesh position={[0,0.49,0.17]} rotation={[0,0,Math.PI]}>
            <coneGeometry args={[0.026,0.029,3]}/><meshStandardMaterial color="#db2777"/>
          </mesh>
          <mesh position={[0, 0.51, 0]}>
            <sphereGeometry args={[0.17, 10, 10]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh position={[-0.1, 0.65, 0]} rotation={[0, 0, 0.25]}>
            <coneGeometry args={[0.055, 0.13, 6]} />
            <meshStandardMaterial color="#f472b6" />
          </mesh>
          <mesh position={[0.1, 0.65, 0]} rotation={[0, 0, -0.25]}>
            <coneGeometry args={[0.055, 0.13, 6]} />
            <meshStandardMaterial color="#f472b6" />
          </mesh>
          <mesh position={[0, 0.53, 0]}>
            <sphereGeometry args={[0.28, 32, 24]} />
            <LiveShader uniforms={GLASS} vertexShader={GLASS_VERTEX} fragmentShader={GLASS_FRAGMENT} transparent depthWrite={false} />
          </mesh>
          {/* Twin jetpack canisters, chest star badge, and animated tail */}
          {[-1, 1].map((side) => (
            <mesh key={`jet-${side}`} position={[side * 0.1, 0.16, -0.22]}>
              <cylinderGeometry args={[0.05, 0.055, 0.22, 10]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.55} />
            </mesh>
          ))}
          <mesh geometry={star} position={[0, 0.155, 0.216]}>
            <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={0.9} />
          </mesh>
          <group ref={tailRef} position={[0, 0.02, -0.2]}>
            <mesh rotation={[-0.7, 0, 0]} position={[0, 0.04, -0.12]}>
              <capsuleGeometry args={[0.035, 0.18, 6, 10]} />
              <meshStandardMaterial color="#f472b6" />
            </mesh>
          </group>
        </group>
      )}

      {/* 5. Blueprint Mage */}
      {heroSkin === '🧙‍♂️' && (
        <group>
          <mesh position={[0, 0.16, 0]}>
            <coneGeometry args={[0.28, 0.54, 20]} />
            <meshStandardMaterial color="#312e81" roughness={0.6} />
          </mesh>
          {/* Two more robe layers, each with a gold hem */}
          {([[0.02, 0.24, 0.3, 0.22, '#4338ca'], [0.27, 0.1, 0.22, 0.16, '#6366f1']] as const).map(([y, top, bottom, height, color]) => (
            <group key={y} position={[0, y, 0]}>
              <mesh>
                <cylinderGeometry args={[top, bottom, height, 20, 1, true]} />
                <meshStandardMaterial color={color} roughness={0.6} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, -height / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[bottom, 0.012, 6, 28]} />
                <meshStandardMaterial color="#facc15" metalness={0.6} roughness={0.25} />
              </mesh>
            </group>
          ))}
          {[-1, 1].map((side) => (
            <mesh key={`sleeve-${side}`} position={[side * 0.2, 0.24, 0.07]} rotation={[-0.35, 0, side * 0.62]}>
              <coneGeometry args={[0.085, 0.24, 12]} />
              <meshStandardMaterial color="#4338ca" roughness={0.6} />
            </mesh>
          ))}
          <mesh position={[0, 0.59, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.185, 0.024, 8, 28]} />
            <meshStandardMaterial color="#facc15" metalness={0.6} roughness={0.25} />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <mesh key={`rune-${i}`} position={[Math.sin(i * 1.047) * 0.207, 0.59, Math.cos(i * 1.047) * 0.207]}>
              <octahedronGeometry args={[0.021]} />
              <meshBasicMaterial color="#67e8f9" />
            </mesh>
          ))}
          <mesh position={[0, 1.0, -0.085]} rotation={[-0.95, 0, 0]}>
            <coneGeometry args={[0.052, 0.17, 10]} />
            <meshStandardMaterial color="#4338ca" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.44, 0]}>
            <sphereGeometry args={[0.15, 10, 10]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[-0.06, 0.45, 0.14]}>
            <sphereGeometry args={[0.036, 8, 8]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2.2} />
          </mesh>
          <mesh position={[0.06, 0.45, 0.14]}>
            <sphereGeometry args={[0.036, 8, 8]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2.2} />
          </mesh>
          <mesh position={[0, 0.54, 0]}>
            <cylinderGeometry args={[0.31, 0.31, 0.04, 14]} />
            <meshStandardMaterial color="#4f46e5" />
          </mesh>
          <mesh position={[0, 0.77, -0.02]} rotation={[-0.14, 0, 0]}>
            <coneGeometry args={[0.2, 0.46, 12]} />
            <meshStandardMaterial color="#4338ca" />
          </mesh>
          <mesh ref={orbRef} position={[0.42, 0.56, 0]}>
            <octahedronGeometry args={[0.095, 0]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2.2} />
          </mesh>
          {/* 2nd counter-orbiting rune crystal, golden belt ring, and arcane staff */}
          <mesh ref={orb2Ref} position={[-0.36, 0.36, 0]}>
            <octahedronGeometry args={[0.075, 0]} />
            <meshStandardMaterial color="#c084fc" emissive="#a855f7" emissiveIntensity={2.0} />
          </mesh>
          <mesh position={[0, 0.09, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.21, 0.025, 8, 24]} />
            <meshStandardMaterial color="#facc15" metalness={0.6} roughness={0.25} />
          </mesh>
          <group position={[0.28, 0.22, 0.08]} rotation={[0, 0, -0.12]}>
            <mesh>
              <cylinderGeometry args={[0.022, 0.028, 0.68, 8]} />
              <meshStandardMaterial color="#78350f" roughness={0.75} />
            </mesh>
            <mesh position={[0, 0.38, 0]}>
              <octahedronGeometry args={[0.075]} />
              <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={2.2} />
            </mesh>
          </group>
        </group>
      )}
    </group></group>
  );
}
