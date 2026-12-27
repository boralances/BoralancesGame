'use client';

import React, { useCallback, useMemo } from 'react';
import type { ThreeElements } from '@react-three/fiber';
import { MathUtils, type IUniform, type ShaderMaterial } from 'three';

type LiveShaderProps = Omit<ThreeElements['shaderMaterial'], 'uniforms' | 'ref'> & { uniforms: Record<string, IUniform> };

/**
 * A shader material that reads the given uniform objects themselves. The `uniforms` prop of
 * <shaderMaterial> copies each entry, so values changed later in useFrame would never reach the screen.
 */
export function LiveShader({ uniforms, ...props }: LiveShaderProps) {
  // Three.js binds the uniform objects when it first builds a program, so new ones need a new material.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const id = useMemo(() => MathUtils.generateUUID(), [uniforms]);
  const share = useCallback(
    (material: ShaderMaterial | null) => {
      if (!material) return;
      material.uniforms = uniforms;
      material.needsUpdate = true;
    },
    [uniforms]
  );
  return <shaderMaterial key={id} ref={share} {...props} />;
}
