import { TopHud } from '@/components/hud/TopHud';
import { DuoSidebar } from '@/components/layout/DuoSidebar';
import { DuoRightRail } from '@/components/home/DuoRightRail';
import { SkillTree } from '@/components/home/SkillTree';
import { OnboardingWizard } from '@/components/onboarding/OnboardingWizard';
import { SecretUnlockListener } from '@/components/secret/SecretUnlockListener';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <div className="lg:hidden">
        <TopHud />
      </div>
      <div className="flex w-full flex-1">
        <DuoSidebar />
        <main className="min-w-0 flex-1">
          <SkillTree />
        </main>
        <DuoRightRail />
      </div>
      <OnboardingWizard />
      <SecretUnlockListener />
    </div>
  );
}
