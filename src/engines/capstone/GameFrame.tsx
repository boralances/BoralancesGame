'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import type { BlenderMesh } from '@/engines/blender/types';
import type { GraphEffects } from './work';

export interface GameProps {
  parts: BlenderMesh[];
  effects: GraphEffects;
  /** Runs the player's stage-3 function in the code worker. */
  call: (calls: (number | string)[][]) => Promise<number[]>;
  reducedMotion: boolean;
  onWin: () => void;
}

export type Phase = 'ready' | 'playing' | 'won' | 'lost';

/** Results of the player's function for a fixed list of inputs, or null while the worker runs. */
export function useFormulaTable(call: GameProps['call'], build: () => (number | string)[][]): number[] | null {
  const [table, setTable] = useState<number[] | null>(null);
  useEffect(() => {
    let live = true;
    call(build()).then((values) => live && setTable(values), () => {});
    return () => {
      live = false;
    };
    // The inputs are constant for the life of a game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call]);
  return table;
}

interface GameFrameProps {
  camera: [number, number, number];
  lookAtY?: number;
  /** Text summary of the 3D view for screen readers. */
  label: string;
  scene: ReactNode;
  children: ReactNode;
}

export function GameFrame({ camera, lookAtY = 1, label, scene, children }: GameFrameProps) {
  return (
    <div className="h-full min-h-[30rem] flex flex-col bg-[#0a1120]">
      <div className="relative flex-1 min-h-64" role="img" aria-label={label}>
        <Canvas shadows dpr={[1, 1.75]} camera={{ position: camera, fov: 42 }} onCreated={(state) => state.camera.lookAt(0, lookAtY, 0)}>
          <color attach="background" args={['#0a1120']} />
          <hemisphereLight args={['#cfe6ff', '#1c2a3d', 1.6]} />
          <directionalLight position={[5, 9, 6]} intensity={2.4} castShadow shadow-mapSize={[1024, 1024]} />
          {/* Drawn once, so metal parts have something to reflect. Nothing is downloaded. */}
          <Environment resolution={128} frames={1} environmentIntensity={0.7}>
            <Lightformer intensity={2.5} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} />
            <Lightformer intensity={1.6} color="#bfdbfe" position={[-7, 2, 4]} rotation-y={Math.PI / 2} scale={[8, 5, 1]} />
            <Lightformer intensity={1.6} color="#fde68a" position={[7, 2, -4]} rotation-y={-Math.PI / 2} scale={[8, 5, 1]} />
            <Lightformer intensity={1.2} position={[0, 2, 8]} rotation-y={Math.PI} scale={[10, 4, 1]} />
          </Environment>
          {scene}
        </Canvas>
      </div>
      <div className="shrink-0 border-t border-white/10 bg-[#101a2c] p-4 space-y-3">{children}</div>
    </div>
  );
}

export function Floor({ y = 0, size = 24 }: { y?: number; size?: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow>
      <circleGeometry args={[size, 48]} />
      <meshLambertMaterial color="#16243a" />
    </mesh>
  );
}

export function Stats({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-1">
      {items.map(([label, value]) => (
        <div key={label} className="flex items-baseline gap-2 text-sm">
          <dt className="text-slate-300">{label}</dt>
          <dd className="font-bold text-white tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Message({ children }: { children: ReactNode }) {
  return <p role="status" className="min-h-5 text-sm text-teal-200">{children}</p>;
}
