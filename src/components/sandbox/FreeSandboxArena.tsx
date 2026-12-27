'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, FolderOpen, Keyboard as KeyboardIcon, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { getTrackMeta } from '@/data/lessons';
import type { Cue } from '@/data/lessons/coachSteps';
import { useGameStore, useHydrated, type TrackId } from '@/store/useGameStore';
import { blurOnClick, useShortcutGuard } from '@/hooks/useShortcutGuard';
import { StepCoach } from '@/components/lesson/StepCoach';
import { SandboxHost } from '@/components/lesson/SandboxHost';
import { SavedCreations } from './SavedCreations';
import { clearRequestedCreation, requestedCreation, workspaceAccess } from '@/lib/creations';
import { useLabels } from '@/lib/i18n';
import { MechanicalKeyboard } from '@/components/keyboard/MechanicalKeyboard';

const SWITCHER = [
  { href: '/sandbox/blender', label: 'Blender 3D' },
  { href: '/sandbox/blueprints', label: 'UE5 Blueprints' },
  { href: '/sandbox/coding', label: 'VS Code' },
  { href: '/ide', label: 'KeyCraft IDE' },
];
const OPEN_TRIES = 100;

const COACH_STEPS: Record<Exclude<TrackId, 'writing'>, Cue[]> = {
  blender: [
    { title: 'Make a little table', body: 'Select the cube. Widen X and Y and reduce Z in the inspector to make a thin tabletop.' },
    { title: 'Add legs', body: 'Lift the tabletop along Z. Press Shift + A to add a cylinder. Make it narrow and place it under one corner.' },
    { title: 'Finish the shape', body: 'Duplicate the leg with Shift + D and move a copy to each remaining corner. Choose a finish and orbit to check the feet.' },
  ],
  blueprints: [
    { title: 'Say hello', body: 'Right-click the graph to add Event BeginPlay if it is missing. This is where your actions start.' },
    { title: 'Make a connection', body: 'Add Print String. Drag from the white output of BeginPlay to its white input. Type your own greeting.' },
    { title: 'Test the event', body: 'Select Test & Check. Look for your message in the output log, then try inserting a Delay between the nodes.' },
  ],
  coding: [
    { title: 'Predict the output', body: 'Find the speed and time in the starter function. Multiply them on paper. What should appear in the console?' },
    { title: 'Check your answer', body: 'Select Run code. Compare the printed velocity with your prediction.' },
    { title: 'Try another input', body: 'Change the number in the function call and run again. Double the time and see what happens to the result.' },
  ],
};

export function FreeSandboxArena({ track }: { track: TrackId }) {
  const [keyboard,setKeyboard]=useState(false);
  const [creations,setCreations]=useState(false);
  const { t } = useLabels();
  const router = useRouter();
  const hydrated = useHydrated();
  const osMode = useGameStore((s) => s.osMode);
  const setOsMode = useGameStore((s) => s.setOsMode);
  const detectOsOnce = useGameStore((s) => s.detectOsOnce);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);

  const meta = getTrackMeta(track);

  useShortcutGuard(track);

  useEffect(() => {
    detectOsOnce();
  }, [detectOsOnce]);

  // Opens a creation chosen in another sandbox. The engine loads later than this page.
  useEffect(() => {
    const creation = requestedCreation(track);
    if (!creation) return;
    let tries = 0;
    const timer = setInterval(() => {
      const access = workspaceAccess(track);
      if (!access && ++tries < OPEN_TRIES) return;
      clearInterval(timer);
      clearRequestedCreation();
      try {
        access?.open(creation.data);
      } catch {
        setCreations(true);
      }
    }, 100);
    return () => clearInterval(timer);
  }, [track]);

  const here = `/sandbox/${track}`;
  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden" style={{ '--accent': meta.accentHex } as React.CSSProperties}>
      <header className="ui-workbar h-13 gap-3 px-3 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Link href="/" className="ui-icon-btn" data-tip="Back to Skill Tree" data-side="right" aria-label="Back to Skill Tree">
            <ArrowLeft aria-hidden />
          </Link>
          <h1 className="hidden truncate text-sm font-semibold text-ink xl:block">Free sandbox</h1>
          <Select label={t('Switch sandbox')} size="sm" className="w-36 md:!hidden" value={here} onChange={(e) => router.push(e.target.value)}>
            {!SWITCHER.some(({ href }) => href === here) && <option value={here}>{meta.shortName}</option>}
            {SWITCHER.map(({ href, label }) => <option key={href} value={href}>{label}</option>)}
          </Select>
        </div>

        <nav aria-label={t('Switch sandbox')} className="ui-tabs max-md:!hidden">
          {SWITCHER.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={href === here ? 'page' : undefined} className="ui-tab">{label}</Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center justify-end gap-1.5 md:flex-1">
          {track !== 'writing' && (
            <>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('Saved creations')}
                icon={<FolderOpen aria-hidden />}
                onClick={(e) => {
                  blurOnClick(e);
                  setCreations(true);
                }}
              >
                <span className="hidden lg:inline">{t('Saved creations')}</span>
              </Button>
              <IconButton label="Keyboard" aria-pressed={keyboard} onClick={() => setKeyboard((v) => !v)}><KeyboardIcon aria-hidden /></IconButton>
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="px-2 font-mono text-xs"
            aria-label={`Keyboard layout: ${hydrated && osMode === 'mac' ? 'Mac' : 'Windows'}. Switch.`}
            onClick={(e) => {
              blurOnClick(e);
              setOsMode(osMode === 'mac' ? 'windows' : 'mac');
            }}
          >
            {hydrated && osMode === 'mac' ? '⌘ Mac' : 'Ctrl Win'}
          </Button>
          <IconButton
            label={!hydrated || soundEnabled ? 'Mute sound' : 'Turn sound on'}
            side="end"
            onClick={(e) => {
              blurOnClick(e);
              toggleSound();
            }}
          >
            {!hydrated || soundEnabled ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
          </IconButton>
        </div>
      </header>

      {track !== 'writing' && (
        <div className="free-guide">
          <StepCoach track={track} key={track} steps={COACH_STEPS[track]} />
        </div>
      )}
      <div className="flex-1 min-h-0">
        <SandboxHost track={track} />
      </div>

      {(keyboard||track==='writing') && <MechanicalKeyboard targetCodes={[]} modifierCodes={[]} />}
      {creations && <SavedCreations track={track} onClose={()=>setCreations(false)} />}
    </div>
  );
}
