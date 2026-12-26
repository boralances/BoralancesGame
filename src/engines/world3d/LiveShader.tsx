'use client';

import React, { useCallback } from 'react';
import type { ThreeElements } from '@react-three/fiber';
import type { IUniform, ShaderMaterial } from 'three';

type LiveShaderProps = Omit<ThreeElements['shaderMaterial'], 'uniforms' | 'ref'> & { uniforms: Record<string, IUniform> };

/**
 * A shader material that reads the given uniform objects themselves. The `uniforms` prop of
 * <shaderMaterial> copies each entry, so values changed later in useFrame would never reach the screen.
 */
export function LiveShader({ uniforms, ...props }: LiveShaderProps) {
  const share = useCallback(
    (material: ShaderMaterial | null) => {
      if (!material) return;
      material.uniforms = uniforms;
      material.needsUpdate = true;
    },
    [uniforms]
  );
  return <shaderMaterial ref={share} {...props} />;
}
