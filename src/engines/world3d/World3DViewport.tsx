'use client';

import {Landscape,Equipment,Rift,Scout} from './QuestArt';
import React, { memo, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoundedBox, OrbitControls, Stars, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import type { Direction, World3DLevel } from '@/data/world3dLevels';

export type AtmosphereMood = 'sunny' | 'sunset' | 'mystic' | 'neon';
export type CameraMode = 'iso' | 'follow' | 'top';

interface World3DViewportProps {
  level: World3DLevel;
  heroX: number;
  heroZ: number;
  heroDir: Direction;
  jumping: boolean;
  bridgeActive?: boolean;
  won?: boolean;
  collectedSig: string;
  trailSig?: string;
  fast?:boolean;bump?:boolean;scanning?: boolean;
  cameraMode?: CameraMode;
  heroSkin?: string;
  atmosphereMood?: AtmosphereMood;
}

function tintHex(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return `#${c.getHexString()}`;
}

export function HeroCharacter({fast=false,bump,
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
    body.current?.traverse(child=>{if(child instanceof THREE.Mesh && !child.material.transparent)child.castShadow=true});
  },[heroSkin]);
  const wing=useMemo(()=>new THREE.Shape([new THREE.Vector2(0,0),new THREE.Vector2(.12,.16),new THREE.Vector2(.38,.21),new THREE.Vector2(.31,.084),new THREE.Vector2(.37,-.04),new THREE.Vector2(.225,.005),new THREE.Vector2(.18,-.102),new THREE.Vector2(.098,-.048),new THREE.Vector2(0,0)]),[]);
  const leftWingRef = useRef<THREE.Mesh>(null);
  const rightWingRef = useRef<THREE.Mesh>(null);
  const orbRef = useRef<THREE.Mesh>(null);
  const orb2Ref = useRef<THREE.Mesh>(null);
  const tailRef = useRef<THREE.Group>(null);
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
    recoil.current=Math.max(0,recoil.current-delta*2);g.rotation.x=recoil.current*Math.sin(t*26)*.5;
    const wx = targetX - offset;
    const wz = targetZ - offset;
    const m=motion.current;
    if(wx!==m.x||wz!==m.z){
      m.dx=wx-g.position.x;m.dz=wz-g.position.z;
      m.x=wx;m.z=wz;m.air=jumping;
      m.p=Math.hypot(m.dx,m.dz)>2.4?1:0;
    }
    m.p=Math.min(1,m.p+delta/(fast?.145:.29));
    const p=m.p,ease=p*p*(3-2*p);
    g.position.x=m.x-m.dx*(1-ease);
    g.position.z=m.z-m.dz*(1-ease);
    const travelDist=4*p*(1-p);
    const stride=Math.sin(p*Math.PI*2)*travelDist;
    const land=m.air&&p>.8?Math.sin((p-.8)*5*Math.PI):0;
    for(const {mesh,y,z,side} of feet.current){
      const swing=side*stride;
      mesh.position.y=y+(m.air?.09*travelDist:.09*Math.max(0,swing));
      mesh.position.z=z+(m.air?.08*side*travelDist:.13*swing);
      mesh.rotation.x=m.air?side*.45*travelDist:-swing*.62;
    }
    if(body.current){
      const b=body.current;
      b.position.y=(m.air?.98*travelDist:.085*Math.abs(stride))+(won?.28*Math.abs(Math.sin(t*6)):.022*Math.sin(t*3));
      b.rotation.z=-.12*stride;
      b.rotation.x=THREE.MathUtils.lerp(b.rotation.x,scanning?.22:m.air?.44*stride:.18*travelDist,speed);
      const stretch=.11*(m.air?travelDist:0)-.18*land+.013*Math.sin(t*3);
      b.scale.set(1.09-stretch*.5,1.09+stretch,1.09-stretch*.5);
    }

    if (won) {
      g.rotation.y += delta * 4.5;
    } else {
      let diff = targetRotY - g.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      g.rotation.y += diff * speed;
    }

    if (leftWingRef.current && rightWingRef.current) {
      const flap = Math.sin(t * 5)*.22+stride*(m.air?.83:.32)+(won?.5*Math.sin(t*15):0);
      leftWingRef.current.rotation.z = heroSkin==='🐉'?flap:.35+flap;
      rightWingRef.current.rotation.z = heroSkin==='🐉'?flap:-.35-flap;
    }

    if (tailRef.current) tailRef.current.rotation.y = Math.sin(t * (travelDist > 0.05 ? 9 : 3)) * 0.4;
    if (orbRef.current) {
      orbRef.current.position.x = Math.cos(t * 2.6) * 0.42;
      orbRef.current.position.z = Math.sin(t * 2.6) * 0.42;
      orbRef.current.position.y = 0.56 + Math.sin(t * 4) * 0.08;
    }
    if (orb2Ref.current) {
      orb2Ref.current.position.x = Math.cos(-t * 2.2 + Math.PI) * 0.36;
      orb2Ref.current.position.z = Math.sin(-t * 2.2 + Math.PI) * 0.36;
      orb2Ref.current.position.y = 0.36 + Math.cos(t * 3.5) * 0.07;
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
      <mesh position={[0, -0.13, 0.44]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.09, 0.2, 8]} />
        <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={0.8} />
      </mesh>
      {/* 3D Forward Scan Laser & Radar Ring when scan() / sensor runs */}
      {scanning && <Scout/>}
      {scanning && (
        <group position={[0, -0.05, 0.85]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.04, 0.24, 0.9, 10, 1, true]} />
            <meshBasicMaterial color="#22d3ee" transparent opacity={0.45} side={THREE.DoubleSide} />
          </mesh>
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
          <mesh position={[0, 0.16, -0.22]} rotation={[0.22, 0, 0]}>
            <boxGeometry args={[0.34, 0.36, 0.05]} />
            <meshStandardMaterial color="#065f46" roughness={0.55} />
          </mesh>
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
          <mesh position={[0, 0.18, 0]}>
            <boxGeometry args={[0.44, 0.38, 0.34]} />
            <meshStandardMaterial color="#0284c7" roughness={0.22} metalness={0.45} />
          </mesh>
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
          <mesh position={[0, 0.53, 0]}>
            <boxGeometry args={[0.44, 0.32, 0.36]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.53, 0.185]}>
            <boxGeometry args={[0.34, 0.14, 0.04]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[-0.085, 0.53, 0.21]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2.2} />
          </mesh>
          <mesh position={[0.085, 0.53, 0.21]}>
            <sphereGeometry args={[0.04, 8, 8]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2.2} />
          </mesh>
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
            <meshStandardMaterial color="#e0f2fe" transparent opacity={0.34} roughness={0.05} />
          </mesh>
          {/* Twin jetpack canisters, chest star badge, and animated tail */}
          {[-1, 1].map((side) => (
            <mesh key={`jet-${side}`} position={[side * 0.1, 0.16, -0.22]}>
              <cylinderGeometry args={[0.05, 0.055, 0.22, 10]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.55} />
            </mesh>
          ))}
          <mesh position={[0, 0.16, 0.21]} rotation={[0, 0, Math.PI / 4]}>
            <octahedronGeometry args={[0.055]} />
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
            <coneGeometry args={[0.28, 0.54, 12]} />
            <meshStandardMaterial color="#312e81" roughness={0.45} />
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

function BiomeObstacle({
  worldNumber,
  wallColor,
  accentColor,
}: {
  worldNumber: number;
  wallColor: string;
  accentColor: string;
}) {
  if (worldNumber === 1 || worldNumber === 7 || worldNumber === 13) {
    const f1 = worldNumber === 7 ? '#db2777' : '#15803d';
    const f2 = worldNumber === 7 ? '#f472b6' : '#22c55e';
    const f3 = worldNumber === 7 ? '#fbcfe8' : '#4ade80';
    return (
      <group position={[0, 0.2, 0]}>
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.36, 12]} />
          <meshBasicMaterial color="#020617" transparent opacity={0.2} />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <cylinderGeometry args={[0.11, 0.15, 0.4, 7]} />
          <meshStandardMaterial color="#92400e" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.48, 0]}>
          <coneGeometry args={[0.41, 0.44, 7]} />
          <meshStandardMaterial color={f1} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.74, 0]}>
          <coneGeometry args={[0.32, 0.4, 7]} />
          <meshStandardMaterial color={f2} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.96, 0]}>
          <coneGeometry args={[0.21, 0.32, 7]} />
          <meshStandardMaterial color={f3} roughness={0.45} />
        </mesh>
        {/* Base stones */}
        <mesh position={[0.2, 0.05, 0.16]} scale={[1.2, 0.7, 1]}>
          <dodecahedronGeometry args={[0.08, 0]} />
          <meshStandardMaterial color="#64748b" roughness={0.85} />
        </mesh>
        <mesh position={[-0.18, 0.04, -0.14]} scale={[1, 0.65, 1.1]}>
          <dodecahedronGeometry args={[0.07, 0]} />
          <meshStandardMaterial color="#475569" roughness={0.85} />
        </mesh>
      </group>
    );
  }

  if ([4, 8, 11, 17, 19].includes(worldNumber)) {
    return (
      <group position={[0, 0.2, 0]}>
        <mesh position={[0.16,0.29,-0.08]} rotation={[0.15,0,-0.33]}>
          <cylinderGeometry args={[0.025,0.14,0.59,5]}/>
          <meshStandardMaterial flatShading color={wallColor} emissive={accentColor} emissiveIntensity={0.45}/>
        </mesh>
        <mesh position={[0, 0.46, 0]} rotation={[0.08, 0.4, 0]}>
          <octahedronGeometry args={[0.27, 0]} />
          <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={0.6} roughness={0.15} />
        </mesh>
        <mesh position={[-0.2, 0.25, 0.14]} rotation={[0.2, 0.2, 0.25]}>
          <coneGeometry args={[0.12, 0.46, 6]} />
          <meshStandardMaterial color={wallColor} emissive={accentColor} emissiveIntensity={0.35} />
        </mesh>
      </group>
    );
  }

  if ([2, 3, 9, 14, 15].includes(worldNumber)) {
    return (
      <group position={[0, 0.2, 0]}>
        <mesh position={[0, 0.08, 0]}>
          <boxGeometry args={[0.7, 0.16, 0.7]} />
          <meshStandardMaterial color={wallColor} roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[0.24, 0.27, 0.62, 8]} />
          <meshStandardMaterial color={wallColor} roughness={0.5} />
        </mesh>
        <mesh position={[0,0.26,0]}>
          <cylinderGeometry args={[0.28,0.29,0.055,8]}/>
          <meshStandardMaterial color={accentColor} metalness={0.3}/>
        </mesh>
        <mesh position={[0, 0.79, 0]}>
          <boxGeometry args={[0.56, 0.12, 0.56]} />
          <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={0.35} />
        </mesh>
      </group>
    );
  }

  return (
    <group position={[0, 0.2, 0]}>
      <mesh position={[0,.07,0]} rotation={[0,Math.PI/8,0]} receiveShadow>
        <cylinderGeometry args={[.35,.407,.14,8]}/>
        <meshStandardMaterial color="#394660" roughness={.52}/>
      </mesh>
      <mesh position={[0,.24,0]} rotation={[0,Math.PI/8,0]} castShadow>
        <cylinderGeometry args={[.32,.34,.24,8]}/>
        <meshStandardMaterial color={wallColor} roughness={.43} metalness={.2}/>
      </mesh>
      <mesh position={[0,.365,0]} rotation={[0,Math.PI/8,0]}>
        <cylinderGeometry args={[.31,.32,.055,8]}/>
        <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={.68}/>
      </mesh>
      <mesh position={[0,.445,0]} rotation={[0,Math.PI/8,0]} castShadow>
        <cylinderGeometry args={[.23,.33,.12,8]}/>
        <meshStandardMaterial color="#465579" flatShading/>
      </mesh>
      <mesh position={[0,.526,0]} rotation={[0,Math.PI/4,0]}>
        <boxGeometry args={[.196,.035,.196]}/>
        <meshBasicMaterial color={accentColor}/>
      </mesh>
    </group>
  );
}

export function SpinningGem({
  x,
  z,
  offset,
  color,
}: {
  x: number;
  z: number;
  offset: number;
  color: string;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.getElapsedTime() * 2.4;
    ref.current.position.y = 0.72 + Math.sin(clock.getElapsedTime() * 3.4 + x + z) * 0.12;
  });
  return (
    <mesh ref={ref} position={[x - offset, 0.72, z - offset]}>
      <mesh rotation={[.5,0,.26]}><torusGeometry args={[.235,.009,5,32]}/><meshStandardMaterial color="#fff6bb" metalness={.54} roughness={.2}/></mesh>
      <mesh position={[.235,0,0]}><octahedronGeometry args={[.035]}/><meshBasicMaterial color="#fff6bb"/></mesh>
      <cylinderGeometry args={[0.095,0.185,0.105,8,1,true]} />
      <meshStandardMaterial flatShading color={color} emissive={color} emissiveIntensity={0.35} roughness={0.18}/>
      <mesh position={[0,-.052,0]} rotation={[Math.PI/2,0,0]}><torusGeometry args={[.184,.01,5,8]}/><meshBasicMaterial color="#e6fdff"/></mesh><Sparkles count={7} size={2.5} scale={.53} color="#fff9da"/><mesh position={[0,-0.168,0]}>
        <cylinderGeometry args={[0.185,0,0.231,8]}/>
        <meshStandardMaterial flatShading color={color} emissive={color} emissiveIntensity={0.42}/>
      </mesh>
      <mesh position={[0,0.052,0]} rotation={[-Math.PI/2,0,0]}>
        <circleGeometry args={[0.095,8]}/>
        <meshBasicMaterial color="#ecfeff"/>
      </mesh>
    </mesh>
  );
}

export function GoalBeacon({
  x,
  z,
  offset,
  isBoss,
}: {
  x: number;
  z: number;
  offset: number;
  isBoss: boolean;
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ringRef.current) ringRef.current.rotation.z = clock.getElapsedTime() * 2.0;
  });
  const glowColor = isBoss ? '#f43f5e' : '#10b981';
  return (
    <group position={[x - offset, 0.2, z - offset]}>
      <mesh position={[0,.027,0]}><cylinderGeometry args={[.42,.49,.065,12]}/><meshStandardMaterial color="#1b3248" metalness={.62}/></mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,.067,0]}><ringGeometry args={[.26,.29,32]}/><meshBasicMaterial color={glowColor}/></mesh>
      {[-1,1].map(d=><group key={d} position={[d*.36,.52,.11]}>
        <mesh><boxGeometry args={[.075,.58,.055]}/><meshStandardMaterial color="#18263c" metalness={.5}/></mesh>
        {[-1,0,1].map(i=><mesh key={i} position={[0,i*.16,.033]}><boxGeometry args={[.034,.105,.016]}/><meshBasicMaterial color={glowColor}/></mesh>)}
        <mesh position={[0,.58,-.11]}><octahedronGeometry args={[.097]}/><meshStandardMaterial color="#fff1ac" emissive={glowColor} emissiveIntensity={.65}/></mesh>
      </group>)}
      <mesh position={[-0.36, 0.46, 0]}>
        <boxGeometry args={[0.14, 0.9, 0.18]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.4} roughness={0.3} />
      </mesh>
      <mesh position={[0.36, 0.46, 0]}>
        <boxGeometry args={[0.14, 0.9, 0.18]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.4} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.95, 0]}>
        <boxGeometry args={[0.9, 0.15, 0.22]} />
        <meshStandardMaterial color="#facc15" emissive="#d97706" emissiveIntensity={0.35} />
      </mesh>
      {[-1,1].map(side => <group key={side} position={[side*0.36,0,0]}>
        <mesh position={[0,0.08,0]}>
          <boxGeometry args={[0.23,0.16,0.25]}/>
          <meshStandardMaterial color="#334155"/>
        </mesh>
        <mesh position={[0,1.12,0]}>
          <octahedronGeometry args={[0.105]}/>
          <meshStandardMaterial color={glowColor} emissive={glowColor}/>
        </mesh>
      </group>)}
      <Rift color={glowColor}/>
      <Sparkles count={18} scale={[.85,1.3,.39]} position={[0,.58,0]} color="#fffaba" size={3} speed={.7}/>
      {[-1,1].map(side=><group key={side} position={[side*.36,0,0]}>
        {[.22,.74,.87].map(y=><mesh key={y} position={[0,y,0]} castShadow><boxGeometry args={[.188,.072,.215]}/><meshStandardMaterial color="#344465" metalness={.24}/></mesh>)}
        <mesh position={[0,.47,.093]}><boxGeometry args={[.034,.37,.024]}/><meshBasicMaterial color={glowColor}/></mesh>
      </group>)}
      <mesh position={[0,1.065,0]} rotation={[0,0,.785]}><boxGeometry args={[.22,.22,.234]}/><meshStandardMaterial color="#ffda75"/></mesh>
      <mesh position={[0,1.065,.126]}><octahedronGeometry args={[.105]}/><meshStandardMaterial color={glowColor} emissive={glowColor}/></mesh>
      <mesh ref={ringRef} position={[0, 0.56, 0]}>
        <torusGeometry args={[0.25, 0.04, 8, 20]} />
        <meshStandardMaterial color={glowColor} emissive={glowColor} emissiveIntensity={1.6} />
        {[0,1,2,3].map(i => <mesh key={i} position={[Math.cos(i*Math.PI/2)*0.25, Math.sin(i*Math.PI/2)*0.25,0]}>
          <octahedronGeometry args={[0.065]}/>
          <meshBasicMaterial color="#fff7d6"/>
        </mesh>)}
      </mesh>
    </group>
  );
}

function WarpRing({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = clock.getElapsedTime() * 2.5;
  });
  return (
    <mesh ref={ref} position={[0, 0.24, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.32, 0.038, 10, 36]} />
      <mesh>
        <ringGeometry args={[0.17,0.29,32]}/>
        <meshBasicMaterial color={color} transparent opacity={0.28} side={THREE.DoubleSide} depthWrite={false}/>
      </mesh>
      {[0,1,2].map(i=>{
        const a=i*Math.PI*2/3;
        return <group key={i} rotation={[0,0,a]}>
          <mesh position={[0.32,0,-0.055]} rotation={[0,Math.PI/4,0]}>
            <octahedronGeometry args={[0.073]}/>
            <meshStandardMaterial color="#f8fafc" emissive={color} emissiveIntensity={0.8}/>
          </mesh>
          <mesh position={[0,0,-0.025]}>
            <torusGeometry args={[0.195,0.016,6,12,Math.PI/2]}/>
            <meshBasicMaterial color="#e0f2fe"/>
          </mesh>
        </group>
      })}
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.8} />
    </mesh>
  );
}

const CliffShelf=memo(function CliffShelf({level}:{level:World3DLevel}){
 const ref=useRef<THREE.InstancedMesh>(null);
 const matrices=useMemo(()=>{
 const o=(level.gridSize-1)/2;
 return level.tiles.flatMap((row,z)=>row.flatMap((tile,x)=>['gap','void','water','bridge'].includes(tile)?[]:[0,1].map(i=>{
 const h=.42+((x*13+z*7)%5)*.12;
 return new THREE.Matrix4().makeScale(.93-i*.28,i?h:.42,.93-i*.28).setPosition(x-o,i?-.9-h/2:-.7,z-o)
 })));
 },[level]);
 React.useLayoutEffect(()=>{const mesh=ref.current!;matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere()},[matrices]);
 return <instancedMesh ref={ref} args={[undefined,undefined,matrices.length]}><boxGeometry/><meshStandardMaterial color={tintHex(level.world.sideColor,.64)} roughness={.95}/></instancedMesh>
});
function Liquid({lava}:{lava:boolean}){
 const uniforms=useMemo(()=>({time:{value:0},base:{value:new THREE.Color(lava?'#e2380c':'#0369a1')},tip:{value:new THREE.Color(lava?'#ffcc56':'#75e4ff')}}),[lava]);
 useFrame(({clock})=>{uniforms.time.value=clock.elapsedTime});
 return <shaderMaterial uniforms={uniforms} vertexShader="varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}" fragmentShader={`
 varying vec3 p;
 uniform float time;
 uniform vec3 base,tip;
 void main(){
   float wave=sin(p.x*8.+time+sin(p.z*5.-time))*cos(p.z*7.+time);
   gl_FragColor=vec4(mix(base,tip,smoothstep(-.5,1.,wave)),1.);
   #include <colorspace_fragment>
 }
`}/>
}
const TileDeck = memo(function TileDeck({
  level,
  bridgeActive,
}: {
  level: World3DLevel;
  bridgeActive: boolean;
}) {
  const offset = (level.gridSize - 1) / 2;
  const isLavaWorld = [6, 10, 18].includes(level.worldNumber);
  const isNatureWorld = [1, 7, 13].includes(level.worldNumber);

  return (
    <group>
      {/* Sculpted Organic Floating Island Tiles */}
      {level.tiles.map((row, z) =>
        row.map((kind, x) => {
          if (kind === 'void') return null;

          if (kind === 'gap') {
            return (
              <mesh key={`gap-${x}-${z}`} position={[x - offset, -0.32, z - offset]}>
                <boxGeometry args={[0.88, 0.08, 0.88]} />
                <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.6} transparent opacity={0.38} />
              </mesh>
            );
          }

          if (kind === 'water') {
            return (
              <group key={`water-${x}-${z}`} position={[x - offset, 0, z - offset]}>
                <mesh position={[0, -0.26, 0]}>
                  <boxGeometry args={[0.95, 0.24, 0.95]} />
                  <meshStandardMaterial color={isLavaWorld ? '#7c2d12' : '#0369a1'} roughness={0.6} />
                </mesh>
                <mesh position={[0, -0.06, 0]}>
                  <boxGeometry args={[0.92, 0.12, 0.92]} />
                  <Liquid lava={isLavaWorld}/>
                </mesh>
              </group>
            );
          }

          if (kind === 'bridge') {
            return (
              <group key={`bridge-${x}-${z}`} position={[x - offset, 0, z - offset]}>
                {bridgeActive ? (
                  <mesh position={[0, 0.1, 0]}>
                    <boxGeometry args={[0.92, 0.14, 0.92]} />
                    <meshStandardMaterial
                      color="#22d3ee"
                      emissive="#06b6d4"
                      emissiveIntensity={1.4}
                      transparent
                      opacity={0.85}
                    />
                  </mesh>
                ) : (
                  <mesh position={[0, -0.28, 0]}>
                    <boxGeometry args={[0.82, 0.06, 0.82]} />
                    <meshStandardMaterial color="#38bdf8" transparent opacity={0.22} />
                  </mesh>
                )}
              </group>
            );
          }

          const isSwitch = kind === 'switch';
          const isPortalA = kind === 'portalA';
          const isPortalB = kind === 'portalB';
          const showFlower = isNatureWorld && kind === 'floor' && (x * 7 + z * 13) % 5 === 0;

          return (
            <group key={`tile-${x}-${z}`} position={[x - offset, 0, z - offset]}>
              {/* Tiny Wildflower Accent on Nature Grass */}
              {showFlower && (
                <group position={[0.22, 0.23, -0.2]}>
                  <mesh>
                    <sphereGeometry args={[0.055, 6, 6]} />
                    <meshStandardMaterial color={(x + z) % 2 === 0 ? '#f472b6' : '#facc15'} />
                  </mesh>
                </group>
              )}
              {/* Interactive 3D Switch Button */}
              {isSwitch && (
                <mesh position={[0, bridgeActive ? 0.21 : 0.25, 0]}>
                  <cylinderGeometry args={[0.28, 0.32, 0.1, 14]} />
                  <meshStandardMaterial
                    color={bridgeActive ? '#10b981' : '#f59e0b'}
                    emissive={bridgeActive ? '#10b981' : '#f59e0b'}
                    emissiveIntensity={1.4}
                  />
                </mesh>
              )}
              {/* Interactive 3D Teleporter Warp Pads */}
              {isPortalA && <WarpRing color="#22d3ee" />}
              {isPortalB && <WarpRing color="#e879f9" />}
              {kind === 'wall' && (
                <BiomeObstacle
                  worldNumber={level.worldNumber}
                  wallColor={level.world.wallColor}
                  accentColor={level.world.accentColor}
                />
              )}
            </group>
          );
        })
      )}

      <GoalBeacon x={level.goal.x} z={level.goal.z} offset={offset} isBoss={level.isBoss} />
    </group>
  );
});

function DriftingClouds({ color }: { color: string }) {
  const groupRef = useRef<THREE.Group>(null);
  const clouds = useMemo(
    () => [
      { x: -5.5, y: -1.4, z: -4.2, s: 1.0 },
      { x: 5.8, y: -1.9, z: -3.5, s: 1.15 },
      { x: -4.8, y: -2.2, z: 4.5, s: 0.9 },
      { x: 4.6, y: -1.2, z: 5.2, s: 1.05 },
    ],
    []
  );

  useFrame(({ clock }) => {
    if (groupRef.current) groupRef.current.rotation.y = clock.getElapsedTime() * 0.02;
  });

  return (
    <group ref={groupRef}>
      {clouds.map((c, idx) => (
        <group key={idx} position={[c.x, c.y, c.z]} scale={c.s}>
          <mesh>
            <sphereGeometry args={[0.55, 8, 8]} />
            <meshStandardMaterial color={color} roughness={0.95} transparent opacity={0.82} />
          </mesh>
          <mesh position={[-0.45, -0.08, 0.1]}>
            <sphereGeometry args={[0.38, 8, 8]} />
            <meshStandardMaterial color={color} roughness={0.95} transparent opacity={0.82} />
          </mesh>
          <mesh position={[0.45, -0.06, -0.08]}>
            <sphereGeometry args={[0.4, 8, 8]} />
            <meshStandardMaterial color={color} roughness={0.95} transparent opacity={0.82} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function CameraController({
  cameraMode,
  camDist,
  heroX,
  heroZ,
  offset,
}: {
  cameraMode: CameraMode;
  camDist: number;
  heroX: number;
  heroZ: number;
  offset: number;
}) {
  const { camera } = useThree();
  const desiredPos = useRef(new THREE.Vector3());
  const desiredLook = useRef(new THREE.Vector3());

  useFrame((_, delta) => {
    if (cameraMode === 'iso') return;
    const speed = Math.min(1, delta * 5.5);
    if (cameraMode === 'top') {
      desiredPos.current.set(0, camDist * 1.48, 0.05);
      desiredLook.current.set(0, 0, 0);
    } else {
      const wx = heroX - offset;
      const wz = heroZ - offset;
      desiredPos.current.set(wx + 2.8, 3.6, wz + 3.2);
      desiredLook.current.set(wx, 0.35, wz);
    }
    camera.position.lerp(desiredPos.current, speed);
    camera.lookAt(desiredLook.current);
  });

  return (
    <OrbitControls
      enabled={cameraMode === 'iso'}
      enablePan={false}
      minDistance={4}
      maxDistance={Math.max(22, camDist * 2.4)}
      maxPolarAngle={Math.PI / 2.25}
    />
  );
}

export const World3DViewport = memo(function World3DViewport({fast=false,bump,
  level,
  heroX,
  heroZ,
  heroDir,
  jumping,
  bridgeActive = false,
  won = false,
  collectedSig,
  trailSig = '',
  scanning = false,
  cameraMode = 'iso',
  heroSkin = '🦉',
  atmosphereMood = 'sunny',
}: World3DViewportProps) {
  const offset = (level.gridSize - 1) / 2;
  const collectedSet = useMemo(
    () => new Set(collectedSig ? collectedSig.split('|') : []),
    [collectedSig]
  );
  const trailCoords = useMemo(
    () =>
      trailSig
        ? trailSig
            .split('|')
            .filter(Boolean)
            .map((k) => {
              const [tx, tz] = k.split(',').map(Number);
              return { key: k, x: tx, z: tz };
            })
        : [],
    [trailSig]
  );
  const camDist = level.gridSize * 1.15;

  const skyGradient =
    atmosphereMood === 'sunny'
      ? [5,8,10,11,12,16,17,19,20].includes(level.worldNumber) ? 'radial-gradient(ellipse at 35% 5%, '+level.world.sideColor+', '+level.world.skyBg+' 74%)' : 'radial-gradient(ellipse at 26% 12%, #fff5cf 0%, transparent 34%),linear-gradient(165deg,#80d8ec,#528dc7 56%,#244786)'
      : atmosphereMood === 'sunset'
      ? 'linear-gradient(180deg, #1e1b4b 0%, #701a75 45%, #fb7185 82%, #fdba74 100%)'
      : atmosphereMood === 'neon'
      ? 'linear-gradient(180deg, #050510 0%, #170b2e 60%, #4c1d95 100%)'
      : 'linear-gradient(180deg, #090d1f 0%, #1e1b4b 55%, #312e81 100%)';

  const cloudColor =
    atmosphereMood === 'sunny'
      ? '#ffffff'
      : atmosphereMood === 'sunset'
      ? '#fda4af'
      : atmosphereMood === 'neon'
      ? '#22d3ee'
      : '#c4b5fd';

  const keyLightColor =
    atmosphereMood === 'sunny'
      ? '#fffbeb'
      : atmosphereMood === 'sunset'
      ? '#fdba74'
      : atmosphereMood === 'neon'
      ? '#38bdf8'
      : '#e0f2fe';

  return (
    <div className="w-full h-full relative" style={{ background: skyGradient }}>
      <Canvas
        camera={{ position: [camDist * 0.95, camDist * 0.9, camDist * 1.05], fov: 42 }}
        shadows="soft" dpr={[1, 1.6]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      >
        <fog attach="fog" args={[atmosphereMood==='sunny'?'#aedfee':level.world.skyBg,camDist*2.3,camDist*4.7]}/>
        <Landscape level={level}/><CliffShelf level={level}/>
        <Sparkles count={65} scale={[12,5,12]} size={2.5} speed={.35} color={level.world.accentColor}/>
        <directionalLight position={[-4,3,-6]} color={level.world.accentColor} intensity={1.35}/>
        <hemisphereLight
          args={[
            atmosphereMood === 'sunny' ? '#e0f2fe' : '#c4b5fd',
            atmosphereMood === 'sunny' ? '#86efac' : '#1e293b',
            atmosphereMood === 'sunny' ? 1.15 : 0.85,
          ]}
        />
        <directionalLight
          castShadow shadow-mapSize={[1024,1024]} shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={7} shadow-camera-bottom={-7} shadow-normalBias={.019} shadow-bias={-.00035} position={[6, 12, 4]}
          intensity={atmosphereMood === 'sunny' ? 1.5 : 1.3}
          color={keyLightColor}
        />
        <pointLight
          position={[-7, 7, -7]}
          intensity={0.75}
          color={atmosphereMood === 'neon' ? '#ec4899' : level.world.accentColor}
        />

        {atmosphereMood !== 'sunny' && (
          <Stars radius={36} depth={20} count={450} factor={2.4} fade speed={0.6} />
        )}

        <DriftingClouds color={cloudColor} />
        <TileDeck level={level} bridgeActive={bridgeActive} />

        {/* Collectible Gems */}
        {level.gems.map((g) => {
          const key = `${g.x},${g.z}`;
          if (collectedSet.has(key)) return null;
          return (
            <SpinningGem
              key={`gem-${key}`}
              x={g.x}
              z={g.z}
              offset={offset}
              color={level.world.accentColor}
            />
          );
        })}

        {/* 3D Holo-Trail Footstep Pads */}
        {trailCoords.map((pt) => (
          <mesh
            key={`trail-${pt.key}`}
            position={[pt.x - offset, 0.215, pt.z - offset]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.14, 0.24, 16]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} side={THREE.DoubleSide} />
          </mesh>
        ))}

        {/* Stylized 3D Hero Character */}
        <HeroCharacter fast={fast} key={level.levelNumber} bump={bump}
          targetX={heroX}
          targetZ={heroZ}
          dir={heroDir}
          jumping={jumping}
          won={won}
          scanning={scanning}
          offset={offset}
          heroSkin={heroSkin}
        />

        <CameraController
          cameraMode={cameraMode}
          camDist={camDist}
          heroX={heroX}
          heroZ={heroZ}
          offset={offset}
        />
      </Canvas>
    </div>
  );
});
