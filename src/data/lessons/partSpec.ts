import type { BlenderMesh } from '@/engines/blender/types';

export const shapeName = (type: BlenderMesh['type']) => (type === 'sphere' ? 'UV sphere' : type);

/** Scene coordinates in the order the inspector shows them: X, Y, Z with Z up. */
export const inspectorXyz = ([x, y, z]: number[]) => [x, z, y].map((n) => Number(n.toFixed(3)));

/** Everything a part needs besides its shape and measurements. */
export function partDetails(p: BlenderMesh): string[] {
  return [
    p.finish ?? '',
    p.bevel ? 'Bevel' : '',
    p.subdivide ? 'Subdivide' : '',
    p.mirrorX ? 'Mirror X' : '',
    p.mirrorY ? 'Mirror Y' : '',
    p.mirrorZ ? 'Mirror Z' : '',
    (p.arrayCount ?? 1) > 1 ? `Array of ${p.arrayCount}, offset ${inspectorXyz(p.arrayOffset ?? [0, 0, 0]).join(', ')}` : '',
    p.insets?.length ? 'Inset top 0.2' : '',
    p.extrusions.length ? 'Extrude top 0.3' : '',
  ].filter(Boolean);
}

export function partLine(p: BlenderMesh, index: number): string {
  const details = partDetails(p);
  return (
    `${index + 1}. ${p.name}: ${shapeName(p.type)} at ${inspectorXyz(p.position).join(', ')}, ` +
    `scale ${inspectorXyz(p.scale).join(', ')}${details.length ? `. ${details.join(', ')}.` : '.'}`
  );
}
