import { TopHud } from '@/components/hud/TopHud';
import { DuoSidebar } from '@/components/layout/DuoSidebar';
import { DuoRightRail } from '@/components/home/DuoRightRail';
import { SkillTree } from '@/components/home/SkillTree';
import { OnboardingWizard } from '@/components/onboarding/OnboardingWizard';
import { SecretUnlockListener } from '@/components/secret/SecretUnlockListener';

export default function HomePage() {
  return (
    <div className="kc-dashboard min-h-screen flex flex-col">
      {/* Compact TopHud on mobile/tablet; desktop uses iconic Duolingo 3-column layout */}
      <div className="lg:hidden">
        <TopHud />
      </div>
      <div className="flex-1 flex w-full max-w-[1440px] mx-auto">
        <DuoSidebar />
        <main className="flex-1 min-w-0">
          <SkillTree />
        </main>
        <DuoRightRail />
      </div>
      <OnboardingWizard />
      <SecretUnlockListener />
    </div>
  );
}
