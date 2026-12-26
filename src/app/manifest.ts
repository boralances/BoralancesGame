import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'KeyCraft Studio',
    short_name: 'KeyCraft',
    description: 'Learn Blender, Unreal Blueprints, coding and touch typing by building real projects.',
    start_url: '/',
    display: 'standalone',
    background_color: '#070a14',
    theme_color: '#070a14',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
