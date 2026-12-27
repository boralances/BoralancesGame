import { ImageResponse } from 'next/og';

export const alt = 'KeyCraft Studio. Learn by building.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', gap: 70, padding: 90, background: '#080c16', color: '#f3f6fc' }}>
        <svg width="300" height="300" viewBox="0 0 32 32">
          <path d="M16 2 29 9v14l-13 7L3 23V9Z" fill="#0f766e" />
          <path d="M16 16 29 9v14l-13 7Z" fill="#134e4a" />
          <path d="M16 2 29 9l-13 7L3 9Z" fill="#5eead4" />
          <path d="M16 5 24 9l-8 4-8-4Z" fill="#ccfbf1" />
          <path d="M7 14v7M7 17.5l4-1.5M8 17.5l4 5" stroke="#ecfeff" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <div style={{ fontSize: 76, fontWeight: 700 }}>KeyCraft Studio</div>
          <div style={{ fontSize: 34, marginTop: 22, color: '#c5d0e2', lineHeight: 1.4 }}>
            Learn 3D design, Unreal Blueprints, coding and touch typing by building real projects.
          </div>
        </div>
      </div>
    ),
    size
  );
}
