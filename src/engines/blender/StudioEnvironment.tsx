'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Procedural studio reflections for metal and glass. The room is drawn once per WebGL context; only
 * `intensity` changes afterwards, so switching the shading mode never recompiles shaders.
 */
export function StudioEnvironment({ intensity }: { intensity: number }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    let target: THREE.WebGLRenderTarget | null = null;
    const build = () => {
      target?.dispose();
      const generator = new THREE.PMREMGenerator(gl);
      const room = new RoomEnvironment();
      target = generator.fromScene(room, 0.04);
      room.dispose();
      generator.dispose();
      scene.environment = target.texture;
    };
    build();
    // A restored context comes back with empty render targets.
    const canvas = gl.domElement;
    canvas.addEventListener('webglcontextrestored', build);
    return () => {
      canvas.removeEventListener('webglcontextrestored', build);
      scene.environment = null;
      target?.dispose();
    };
  }, [gl, scene]);

  useEffect(() => {
    scene.environmentIntensity = intensity;
  }, [scene, intensity]);

  return null;
}
