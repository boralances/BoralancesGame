import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { ComputeItArena } from '@/components/compute-it/ComputeItArena';

export default function ComputeItPage() {
  return (
    <>
      <StudioPageHeader trackBadge="CPU practice" title="Compute It!" subtitle="You are the CPU. Trace the code and press the arrow keys or WASD to run each line." />
      <ComputeItArena />
    </>
  );
}
