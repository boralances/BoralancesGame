'use client';

import { useState } from 'react';
import { Crosshair, MousePointerClick } from 'lucide-react';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { AimTrainer } from '@/components/practice/AimTrainer';
import { ClickMeter } from '@/components/practice/ClickMeter';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';

const TABS = {
  clicks: { label: 'Click speed', icon: <MousePointerClick aria-hidden="true" />, subtitle: 'Measure clicks per second and how evenly you click. The first click starts the timer.' },
  aim: { label: 'Aim trainer', icon: <Crosshair aria-hidden="true" />, subtitle: 'Train the small, exact clicks that viewports and node graphs need.' },
};
type Tab = keyof typeof TABS;

export default function CpsPage() {
  const [tab, setTab] = useState<Tab>('clicks');
  return (
    <>
      <StudioPageHeader trackBadge="Mouse practice" title="CPS tester" subtitle={TABS[tab].subtitle} />
      <main className="ui-page space-y-5">
        <SegmentedTabs
          kind="filter"
          size="lg"
          label="Practice type"
          items={(Object.keys(TABS) as Tab[]).map((id) => ({ id, label: TABS[id].label, icon: TABS[id].icon }))}
          value={tab}
          onChange={setTab}
        />
        {tab === 'clicks' ? <ClickMeter /> : <AimTrainer />}
      </main>
    </>
  );
}
