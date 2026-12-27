import type { Direction, TileKind, World3DLevel } from '@/data/world3dLevels';

/** Map colours, named by what a tile means for the hero. */
const GROUND = '#3f5a52';
const HAZARD = '#0b2436';
const COLORS: Partial<Record<TileKind, string>> = {
  wall: '#8f3a4c', water: '#1c6ea4', gap: HAZARD, void: 'transparent', switch: '#a87418', portalA: '#6d5bd0', portalB: '#6d5bd0', goal: '#2f9e6b',
};

interface MinimapProps {
  level: World3DLevel;
  x: number;
  z: number;
  dir: Direction;
  bridgeActive: boolean;
  collected: string[];
  trail: ReadonlySet<string>;
}

/** The level from above, north up: visited tiles, gems left, the exit and the hero. */
export function Minimap({ level, x, z, dir, bridgeActive, collected, trail }: MinimapProps) {
  const size = level.gridSize;
  return (
    <svg viewBox={`-0.15 -0.15 ${size + 0.3} ${size + 0.3}`} role="img" aria-label={`Map. Hero at ${x}, ${z}. Exit at ${level.goal.x}, ${level.goal.z}.`} className="mx-auto mb-2 block w-32 px-2 max-sm:w-28">
      {level.tiles.flatMap((row, tz) =>
        row.map((tile, tx) => {
          const color = tile === 'bridge' ? (bridgeActive ? '#7a8f4a' : HAZARD) : COLORS[tile] ?? GROUND;
          return (
            <rect key={tx + ',' + tz} x={tx + 0.06} y={tz + 0.06} width=".88" height=".88" rx=".16" fill={color}>
              <title>{`${tx}, ${tz}: ${tile}`}</title>
            </rect>
          );
        })
      )}
      {[...trail].map((key) => {
        const [tx, tz] = key.split(',').map(Number);
        return <circle key={key} cx={tx + 0.5} cy={tz + 0.5} r=".16" fill="var(--accent)" />;
      })}
      {level.gems.filter((g) => !collected.includes(g.x + ',' + g.z)).map((g) => (
        <path key={g.x + ',' + g.z} d="M0-.3.26 0 0 .3-.26 0Z" transform={`translate(${g.x + 0.5} ${g.z + 0.5})`} fill="#67e8f9" />
      ))}
      <path d="M-.16.3v-.62L.26-.14-.16.06" transform={`translate(${level.goal.x + 0.5} ${level.goal.z + 0.5})`} fill="#fff" stroke="#fff" strokeWidth=".09" strokeLinejoin="round" />
      <g transform={`translate(${x + 0.5} ${z + 0.5}) rotate(${dir * 90})`}>
        <circle r=".42" fill="#07121f" />
        <path d="M0-.32.24.22 0 .08-.24.22Z" fill="#ffe14a" />
      </g>
    </svg>
  );
}
