/** Radar geometry shared by the page and the certificate. */
export function radarPoint(axis: number, radius: number, cx: number, cy: number): [number, number] {
  const angle = ((axis * 72 - 90) * Math.PI) / 180;
  return [+(cx + radius * Math.cos(angle)).toFixed(2), +(cy + radius * Math.sin(angle)).toFixed(2)];
}

export function radarPolygon(radii: number[], cx: number, cy: number): string {
  return radii.map((r, i) => radarPoint(i, r, cx, cy).join(',')).join(' ');
}
