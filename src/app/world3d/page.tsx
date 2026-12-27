import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { DuoSidebar } from '@/components/layout/DuoSidebar';
import { DuoRightRail } from '@/components/home/DuoRightRail';
import { World3DHub } from '@/components/world3d/World3DHub';

export default function World3DPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex w-full flex-1">
        <DuoSidebar />
        <main className="min-w-0 flex-1">
          <StudioPageHeader trackBadge="20 worlds to explore" title="3D Quest 2K" subtitle="Pick a map and guide your hero to the exit with blocks, Python, JavaScript or Blueprints." />
          <World3DHub />
        </main>
        <DuoRightRail />
      </div>
    </div>
  );
}
