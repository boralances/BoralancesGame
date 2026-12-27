'use client';

import {StepCoach} from '@/components/lesson/StepCoach';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, FlaskConical, FolderOpen, Volume2, VolumeX } from 'lucide-react';
import { getTrackMeta } from '@/data/lessons';
import { useGameStore, useHydrated, type TrackId } from '@/store/useGameStore';
import { blurOnClick, useShortcutGuard } from '@/hooks/useShortcutGuard';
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

export function FreeSandboxArena({ track }: { track: TrackId }) {
  const [keyboard,setKeyboard]=useState(false);
  const [creations,setCreations]=useState(false);
  const { t } = useLabels();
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

  return (
    <div className="h-dvh w-full flex flex-col overflow-hidden bg-[#070a14]">
      <header className="shrink-0 min-h-13 px-4 py-2 border-b border-white/10 bg-[#080c18]/90 backdrop-blur-xl flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="liquid-glass p-2 rounded-xl text-slate-300 hover:text-white transition"
            title="Back to Skill Tree"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold border ${meta.badgeClass}`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Free Sandbox
            </span>
            <span className="hidden 2xl:block text-sm font-extrabold text-white">{meta.name}</span>
          </div>
        </div>

        <nav aria-label={t('Switch sandbox')} className="order-last xl:order-none w-full xl:w-auto flex gap-1 overflow-x-auto rounded-full bg-white/5 border border-white/10 p-1">
          {SWITCHER.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={href === `/sandbox/${track}` ? 'page' : undefined} className="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold text-slate-200 hover:bg-white/10 aria-[current=page]:bg-cyan-300 aria-[current=page]:text-slate-950">
              {label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {track!=='writing' && <button type="button" aria-label={t('Saved creations')} className="studio-tool inline-flex items-center gap-1.5" onClick={e=>{blurOnClick(e);setCreations(true)}}><FolderOpen className="w-4 h-4"/><span className="hidden sm:inline">{t('Saved creations')}</span></button>}
          {track!=='writing' && <button className="studio-tool" aria-pressed={keyboard} onClick={()=>setKeyboard(v=>!v)}>Keyboard</button>}
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              setOsMode(osMode === 'mac' ? 'windows' : 'mac');
            }}
            className="liquid-glass px-2.5 py-1 rounded-xl text-[11px] font-mono font-bold text-cyan-200 hover:bg-white/10 transition"
          >
            {hydrated && osMode === 'mac' ? '⌘ Mac' : 'Ctrl Win'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              toggleSound();
            }}
            className="liquid-glass p-1.5 rounded-xl text-slate-300 hover:text-white transition"
          >
            {hydrated && !soundEnabled ? (
              <VolumeX className="w-4 h-4 text-slate-500" />
            ) : (
              <Volume2 className="w-4 h-4 text-cyan-300" />
            )}
          </button>
        </div>
      </header>

      {track!=='writing'&&<div className="free-guide"><StepCoach track={track} key={track} steps={track==='blender'?[
       {title:'Make a little table',body:'Select the cube. Widen X and Y and reduce Z in the inspector to make a thin tabletop.'},
       {title:'Add legs',body:'Lift the tabletop along Z. Press Shift + A to add a cylinder. Make it narrow and place it under one corner.'},
       {title:'Finish the shape',body:'Duplicate the leg with Shift + D and move a copy to each remaining corner. Choose a finish and orbit to check the feet.'}
      ]:track==='blueprints'?[
       {title:'Say hello',body:'Right-click the graph to add Event BeginPlay if it is missing. This is where your actions start.'},
       {title:'Make a connection',body:'Add Print String. Drag from the white output of BeginPlay to its white input. Type your own greeting.'},
       {title:'Test the event',body:'Use Compile & Play. Look for your message in the output log, then try inserting a Delay between the nodes.'}
      ]:[
       {title:'Predict the output',body:'Find the speed and time in the starter function. Multiply them on paper. What should appear in the console?'},
       {title:'Check your answer',body:'Select Run code. Compare the printed velocity with your prediction.'},
       {title:'Try another input',body:'Change the number in the function call and run again. Double the time and see what happens to the result.'}
      ]}/></div>}
      <div className="flex-1 min-h-0">
        <SandboxHost track={track} />
      </div>

      {(keyboard||track==='writing') && <MechanicalKeyboard targetCodes={[]} modifierCodes={[]} />}
      {creations && <SavedCreations track={track} onClose={()=>setCreations(false)} />}
    </div>
  );
}
