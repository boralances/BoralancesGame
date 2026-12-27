'use client';

import { useState } from 'react';
import { ArrowRight, ListOrdered, Palette, SlidersHorizontal } from 'lucide-react';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { SegmentedTabs, type SegmentedItem } from '@/components/ui/SegmentedTabs';
import { AppearanceTab } from './AppearanceTab';
import { PathTab } from './PathTab';
import { WorkflowTab } from './WorkflowTab';
import { useProfile } from './controls';

type Tab = 'look' | 'workflow' | 'path';

const TABS: SegmentedItem<Tab>[] = [
  { id: 'look', label: 'Appearance', icon: <Palette className="max-sm:hidden" /> },
  { id: 'workflow', label: 'Workflow', icon: <SlidersHorizontal className="max-sm:hidden" /> },
  { id: 'path', label: 'Course order', icon: <ListOrdered className="max-sm:hidden" /> },
];
const PANELS = { look: AppearanceTab, workflow: WorkflowTab, path: PathTab };

export function CustomizeStudio() {
  const s = useProfile();
  const [tab, setTab] = useState<Tab>('look');
  const Active = PANELS[tab];
  const first = s.learningOrder.find((id) => s.enabledTracks.includes(id)) ?? s.learningOrder[0];

  return (
    <>
      <StudioPageHeader
        trackBadge="Personal"
        title="Customize"
        subtitle="Themes, sound, editor settings, backups and your course order."
        actions={<ButtonLink href="/" variant="primary" className="max-sm:min-h-10" onClick={() => s.setActiveTrack(first)}>Back to my courses <ArrowRight /></ButtonLink>}
      />
      <main className="ui-page space-y-6">
        <SegmentedTabs label="Settings" size="lg" value={tab} onChange={setTab} items={TABS} />
        <div role="tabpanel" aria-label={TABS.find((item) => item.id === tab)?.label as string}>
          <Active />
        </div>
      </main>
    </>
  );
}
