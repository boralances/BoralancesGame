'use client';

import { useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import type { BlenderMesh } from '@/engines/blender/types';
import { renderGeometry, Rounded } from '@/engines/blender/BlenderViewport';

function Material({ mesh }: { mesh: BlenderMesh }) {
  const special =
    mesh.finish === 'Glass'
      ? { transparent: true, opacity: 0.4, depthWrite: false }
      : mesh.finish === 'Emissive Neon'
        ? { emissive: mesh.color, emissiveIntensity: 1.6 }
        : {};
  return (
    <meshStandardMaterial
      color={mesh.color}
      roughness={mesh.roughness ?? 0.5}
      metalness={mesh.metalness ?? 0.2}
      flatShading={mesh.type === 'icosphere' && !mesh.shadeSmooth}
      {...special}
    />
  );
}

function Body({ mesh }: { mesh: BlenderMesh }) {
  let height = 0.5;
  return (
    <>
      <mesh castShadow receiveShadow>
        {mesh.type === 'cube' && (mesh.bevel || mesh.subdivide) ? <Rounded sub={!!mesh.subdivide} /> : renderGeometry(mesh.type, mesh.subdivide)}
        <Material mesh={mesh} />
      </mesh>
      {mesh.extrusions.map(({ id, normal, depth }) => {
        const centre = height + depth / 2;
        height += depth;
        return (
          <mesh key={id} castShadow position={[normal[0] * centre, normal[1] * centre, normal[2] * centre]}>
            <boxGeometry args={[normal[0] ? depth : 0.96, normal[1] ? depth : 0.96, normal[2] ? depth : 0.96]} />
            <Material mesh={mesh} />
          </mesh>
        );
      })}
    </>
  );
}

export type Slide = { x: number; instant: boolean };

function Sliding({ slide, children }: { slide: Slide; children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame((_, delta) => {
    if (!group.current) return;
    const { position } = group.current;
    position.x = slide.instant ? slide.x : position.x + (slide.x - position.x) * Math.min(1, delta * 4);
  });
  return <group ref={group}>{children}</group>;
}

/** Draws stage-1 parts with the same modifiers as the Blender viewport, without its editing tools. */
export function PlayerModel({ parts, slide }: { parts: BlenderMesh[]; slide?: Slide }) {
  return (
    <>
      {parts.map((mesh) => {
        const [x, y, z] = mesh.position;
        const [ax, ay, az] = mesh.arrayOffset ?? [1.35, 0, 0];
        const placed = (offset: number) => {
          const part = (
            <group key={offset} position={[x + ax * offset, y + ay * offset, z + az * offset]} rotation={mesh.rotation} scale={mesh.scale}>
              <Body mesh={mesh} />
            </group>
          );
          return slide ? <Sliding key={offset} slide={slide}>{part}</Sliding> : part;
        };
        return (
          <group key={mesh.id}>
            {Array.from({ length: Math.min(6, mesh.arrayCount ?? 1) }, (_, i) => placed(i))}
            {mesh.mirrorX && <group scale={[-1, 1, 1]}>{placed(0)}</group>}
            {mesh.mirrorY && <group scale={[1, 1, -1]}>{placed(0)}</group>}
            {mesh.mirrorZ && <group scale={[1, -1, 1]}>{placed(0)}</group>}
          </group>
        );
      })}
    </>
  );
}
