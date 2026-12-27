'use client';

import { useState } from 'react';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { AimTrainer } from '@/components/practice/AimTrainer';
import { ClickMeter } from '@/components/practice/ClickMeter';

const TABS = [
  { id: 'clicks', label: 'CPS Burst & Rhythm Meter', subtitle: 'Measure clicks per second and how evenly you click. The first click starts the timer.' },
  { id: 'aim', label: '3D Viewport & Pin Aim Trainer', subtitle: 'Train the small, exact clicks that viewports and node graphs need.' },
] as const;

export default function CpsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS[0]);
  return (
    <>
      <StudioPageHeader trackBadge="Mouse practice" title="CPS tester" subtitle={tab.subtitle} />
      <main className="max-w-4xl mx-auto px-5 py-8 space-y-6">
        <div role="group" aria-label="Practice type" className="flex flex-wrap gap-2">
          {TABS.map((item) => (
            <button key={item.id} type="button" className="studio-tool" aria-pressed={tab.id === item.id} onClick={() => setTab(item)}>
              {item.label}
            </button>
          ))}
        </div>
        {tab.id === 'clicks' ? <ClickMeter /> : <AimTrainer />}
      </main>
    </>
  );
}
