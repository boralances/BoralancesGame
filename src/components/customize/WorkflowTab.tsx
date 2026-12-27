'use client';

import { useState } from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import { Panel } from '@/components/portfolio/Panel';
import { ProfileBackup } from '@/components/portfolio/ProfileBackup';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { StatusCard } from '@/components/ui/Status';
import { Field, Range, Switch, useProfile } from './controls';

const DAILY_GOALS = ['100', '250', '500', '1000'];

export function WorkflowTab() {
  const s = useProfile();
  const [confirming, setConfirming] = useState(false);
  const [wasReset, setWasReset] = useState(false);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Editor and sandboxes">
        <div>
          <Range label="Code font size" value={s.editorFontSize} unit="px" min={12} max={20} onChange={s.setEditorFontSize} />
          <pre aria-label="Font size preview" className="ui-well mt-2 overflow-x-auto px-4 py-3 font-mono text-ink-2" style={{ fontSize: s.editorFontSize }}>const speed = 420;</pre>
        </div>
        <Field label="Blender shading at start">
          <SegmentedTabs
            kind="filter"
            size="lg"
            stretch
            label="Blender shading at start"
            value={s.blenderDefaultShading}
            onChange={s.setBlenderDefaultShading}
            items={[{ id: 'solid', label: 'Solid' }, { id: 'wireframe', label: 'Wireframe' }, { id: 'material', label: 'Material' }]}
          />
        </Field>
        <Field label="Daily XP target">
          <SegmentedTabs
            kind="filter"
            size="lg"
            stretch
            label="Daily XP target"
            value={String(s.dailyXpGoal)}
            onChange={(goal) => s.setDailyXpGoal(Number(goal))}
            items={DAILY_GOALS.map((goal) => ({ id: goal, label: <span className="ui-num">{goal}</span> }))}
          />
        </Field>
      </Panel>

      <Panel title="Practice">
        <div className="-my-3 divide-y divide-line-subtle">
          <Switch label="Fast practice" hint="Skip the briefing and open lessons in the sandbox." on={s.skipLearnBriefing} onToggle={s.toggleSkipLearnBriefing} />
          <Switch label="Show hints" hint="Open the shortcut hint on every step." on={s.autoShowHints} onToggle={s.toggleAutoShowHints} />
          <Switch label="Zen mode" hint="Practise with unlimited hearts." on={s.zenMode} onToggle={s.toggleZenMode} />
          <Switch label="Reduced motion" hint="Keep animations and transitions to a minimum." on={s.reducedMotion} onToggle={s.toggleReducedMotion} />
        </div>
      </Panel>

      <Panel title="Backup">
        <ProfileBackup />
      </Panel>

      <Panel title="Start over" description="Open the welcome setup again, or clear your progress in this browser.">
        {confirming ? (
          <StatusCard role="alertdialog" aria-label="Confirm reset" tone="bad">
            <p>This deletes your XP, lessons, contracts, projects, saved levels and records. Gems, skins and settings stay. It cannot be undone.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="danger"
                className="max-sm:min-h-10"
                onClick={() => {
                  s.resetProgress();
                  setConfirming(false);
                  setWasReset(true);
                }}
              >
                Delete my progress
              </Button>
              <Button autoFocus className="max-sm:min-h-10" onClick={() => setConfirming(false)}>Cancel</Button>
            </div>
          </StatusCard>
        ) : (
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/" className="max-sm:min-h-10" icon={<Sparkles />} onClick={() => s.reopenOnboarding()}>Welcome setup</ButtonLink>
            <Button
              variant="danger"
              className="max-sm:min-h-10"
              icon={<RotateCcw />}
              onClick={() => {
                setWasReset(false);
                setConfirming(true);
              }}
            >
              Reset progress
            </Button>
          </div>
        )}
        <div role="status">{wasReset && <StatusCard tone="ok">Your progress was reset.</StatusCard>}</div>
      </Panel>
    </div>
  );
}
