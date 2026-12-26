import React from 'react';
import { isStartTile, START_TILES } from '@/data/customQuest';

/** Top colour of each map tile. Start uses the same ground as Floor. */
export const TILE_TOPS: Record<string, string> = {
  '.': '#5fae52',
  P: '#d9bf8d',
  W: '#3f8a45',
  G: '#e0a63a',
  _: '#20293d',
  '~': '#1d7fc0',
  '*': '#5fae52',
  S: '#5fae52',
  B: '#1f4f70',
  A: '#28566b',
  E: '#573a70',
  ' ': '#0a1122',
};
export const tileTop = (tile: string) => TILE_TOPS[isStartTile(tile) ? '.' : tile] ?? TILE_TOPS['.'];

/** What stands on a tile, drawn around the point 0,0 in a 32-unit box. */
export function TileFeature({ tile }: { tile: string }) {
  if (isStartTile(tile)) {
    const dir = START_TILES.findIndex((t) => t === tile);
    return (
      <g transform={`rotate(${dir * 90})`}>
        <circle r="12" fill="#0b2b3f" stroke="#ffe14a" strokeWidth="2" />
        <path d="M0-8 7 2H3v6h-6V2h-4Z" fill="#ffe14a" />
      </g>
    );
  }
  switch (tile) {
    case 'G':
      return (
        <g>
          <path d="M-9 12V-5a9 9 0 0 1 18 0v17Z" fill="#0d5c52" />
          <path d="M-5 12V-4a5 5 0 0 1 10 0v16Z" fill="#48e6b4" />
          <path d="M-9 12V-5a9 9 0 0 1 18 0v17" fill="none" stroke="#fff0b8" strokeWidth="3" />
        </g>
      );
    case 'W':
      return (
        <g>
          <path d="M-2 6h4v7h-4Z" fill="#7a4526" />
          <path d="M0-5 11 8h-22Z" fill="#14682f" />
          <path d="M0-14 8-2H-8Z" fill="#35b45c" />
        </g>
      );
    case '_':
      return (
        <g>
          <ellipse rx="13" ry="9" fill="#070b16" />
          <path d="M-13 0a13 9 0 0 1 26 0" fill="none" stroke="#ff7a70" strokeWidth="2" strokeDasharray="4 3" />
        </g>
      );
    case '~':
      return (
        <g fill="none" stroke="#c9f3ff" strokeWidth="2.2" strokeLinecap="round">
          <path d="M-11-5q5.5-5 11 0t11 0M-11 4q5.5-5 11 0t11 0" />
        </g>
      );
    case '*':
      return (
        <g>
          <path d="M-7-9H7l5 7L0 12-12-2Z" fill="#22d3ee" stroke="#e6fdff" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M-12-2h24M-4-2 0 11 4-2 0-9Z" fill="none" stroke="#e6fdff" strokeWidth="1.2" />
        </g>
      );
    case 'S':
      return (
        <g>
          <ellipse cy="4" rx="13" ry="7" fill="#2b3a55" />
          <path d="M-9-1v4a9 5 0 0 0 18 0v-4Z" fill="#b8690c" />
          <ellipse cy="-1" rx="9" ry="5" fill="#ffb937" />
        </g>
      );
    case 'B':
      return (
        <g fill="#6fe7fb">
          <path d="M-13-9h26v5h-26ZM-13-2.5h26v5h-26ZM-13 4h26v5h-26Z" />
          <path d="M-13-10h3v20h-3ZM10-10h3v20h-3Z" fill="#e6fdff" />
        </g>
      );
    case 'A':
    case 'E': {
      const color = tile === 'A' ? '#4ce3ff' : '#f0a0ff';
      return (
        <g fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round">
          <circle r="12" strokeWidth="2.5" />
          <path d={tile === 'A' ? 'M0-7V6M-5 1l5 5 5-5' : 'M0 7V-6M-5-1l5-5 5 5'} stroke="#fff" strokeWidth="2.5" />
        </g>
      );
    }
    case ' ':
      return <path d="M-10-10h20v20h-20Z" fill="none" stroke="#7f8fb0" strokeWidth="1.5" strokeDasharray="3 4" />;
    default:
      return <path d="M-8 6q1-6-2-8M-8 6q0-5 3-7M5 4q1-5-1-7M5 4q0-4 3-6" fill="none" stroke="#c9ef8f" strokeWidth="1.8" strokeLinecap="round" />;
  }
}

/** A small island block with the tile's feature on top, for the brush cards. */
export function TileArt({ tile }: { tile: string }) {
  const top = tileTop(tile);
  const sunk = '_~'.includes(tile);
  const y = sunk ? 5 : 0;
  return (
    <svg viewBox="0 0 64 56" className="w-full h-auto" aria-hidden="true">
      {tile !== ' ' && (
        <>
          <path d="M4 26 32 40v14L4 40Z" fill="#8a5a3c" />
          <path d="M60 26 32 40v14l28-14Z" fill="#633d28" />
          <path d={`M4 ${26 + y} 32 ${40 + y}v4L4 ${30 + y}ZM60 ${26 + y} 32 ${40 + y}v4l28-14Z`} fill={top} opacity="0.75" />
          <path d={`M32 ${12 + y} 60 ${26 + y} 32 ${40 + y} 4 ${26 + y}Z`} fill={top} />
        </>
      )}
      <g transform={`translate(32 ${sunk ? 31 : tile === ' ' ? 28 : 'GW*'.includes(tile) ? 17 : 25}) scale(${sunk || 'SB'.includes(tile) ? 0.95 : 1.05})`}>
        <TileFeature tile={tile} />
      </g>
    </svg>
  );
}

/** A whole map as a thumbnail. */
export function MapThumb({ cells, size = 7 }: { cells: string; size?: number }) {
  return (
    <svg viewBox={`0 0 ${size * 32} ${size * 32}`} className="w-full h-auto rounded-md" aria-hidden="true">
      {[...cells].map((tile, i) => (
        <g key={i} transform={`translate(${(i % size) * 32 + 16} ${Math.floor(i / size) * 32 + 16})`}>
          <rect x="-16" y="-16" width="32" height="32" fill={tileTop(tile)} />
          {!'.P '.includes(tile) && <TileFeature tile={tile} />}
        </g>
      ))}
    </svg>
  );
}
