'use client';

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

/** Draws stage-1 parts with the same modifiers as the Blender viewport, without its editing tools. */
export function PlayerModel({ parts, shiftX = 0 }: { parts: BlenderMesh[]; shiftX?: number }) {
  return (
    <>
      {parts.map((mesh) => {
        const [x, y, z] = mesh.position;
        const [ax, ay, az] = mesh.arrayOffset ?? [1.35, 0, 0];
        const placed = (offset: number) => (
          <group
            key={offset}
            position={[x + shiftX + ax * offset, y + ay * offset, z + az * offset]}
            rotation={mesh.rotation}
            scale={mesh.scale}
          >
            <Body mesh={mesh} />
          </group>
        );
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
