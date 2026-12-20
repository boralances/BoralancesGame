import { TopHud } from '@/components/hud/TopHud';
import { CustomizeStudio } from '@/components/customize/CustomizeStudio';

export default function CustomizePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <TopHud />
      <main className="flex-1">
        <CustomizeStudio />
      </main>
    </div>
  );
}
