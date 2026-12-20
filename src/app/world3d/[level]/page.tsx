import { World3DArena } from '@/components/world3d/World3DArena';
import { WORLD3D_TOTAL_LEVELS } from '@/data/world3dLevels';

export default async function World3DLevelPage({
  params,
}: {
  params: Promise<{ level: string }>;
}) {
  const { level } = await params;
  const parsed = Number.parseInt(level, 10);
  const levelNumber = Number.isFinite(parsed)
    ? Math.max(1, Math.min(WORLD3D_TOTAL_LEVELS, parsed))
    : 1;

  return <World3DArena levelNumber={levelNumber} />;
}
