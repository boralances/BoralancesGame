import { TopHud } from '@/components/hud/TopHud';
import { DuoSidebar } from '@/components/layout/DuoSidebar';
import { DuoRightRail } from '@/components/home/DuoRightRail';
import { World3DHub } from '@/components/world3d/World3DHub';

export default function World3DPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <div className="lg:hidden">
        <TopHud />
      </div>
      <div className="flex-1 flex w-full max-w-[1440px] mx-auto">
        <DuoSidebar />
        <main className="flex-1 min-w-0">
          <World3DHub />
        </main>
        <DuoRightRail />
      </div>
    </div>
  );
}
