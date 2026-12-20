import { notFound } from 'next/navigation';
import type { TrackId } from '@/store/useGameStore';
import { FreeSandboxArena } from '@/components/sandbox/FreeSandboxArena';

const VALID_TRACKS: TrackId[] = ['blender', 'blueprints', 'coding', 'writing'];

export default async function SandboxPage({
  params,
}: {
  params: Promise<{ track: string }>;
}) {
  const { track } = await params;
  if (!VALID_TRACKS.includes(track as TrackId)) {
    notFound();
  }

  return <FreeSandboxArena track={track as TrackId} />;
}
