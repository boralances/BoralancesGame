'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Box,
  Boxes,
  BriefcaseBusiness,
  Code2,
  Cpu,
  FlaskConical,
  Home,
  Infinity as InfinityIcon,
  Keyboard,
  MousePointerClick,
  Music,
  Rocket,
  Search,
  SearchX,
  ShoppingBag,
  Sliders,
  Trophy,
  Volume2,
  Workflow,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { EmptyState } from '@/components/ui/Status';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { useGameStore } from '@/store/useGameStore';

interface CommandItem {
  id: string;
  group: 'Go to' | 'Practice' | 'Sandboxes' | 'Settings';
  label: string;
  subtitle: string;
  Icon: LucideIcon;
  /** Settings show their current value. */
  state?: string;
  run: () => void;
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open) return;
    const show = () => setOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      show();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('open-command-palette', show);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('open-command-palette', show);
    };
  }, [open]);

  return open ? <Palette onClose={() => setOpen(false)} /> : null;
}

function useCommands(query: string, onClose: () => void): CommandItem[] {
  const router = useRouter();
  const s = useGameStore();
  const go = (href: string) => () => {
    onClose();
    router.push(href);
  };
  const set = (change: () => void) => () => {
    change();
    onClose();
  };
  const mac = s.osMode === 'mac';
  const base: CommandItem[] = [
    { id: 'home', group: 'Go to', label: 'Dashboard', subtitle: 'Home, skill tree and guided projects', Icon: Home, run: go('/') },
    { id: 'ide', group: 'Go to', label: 'KeyCraft IDE', subtitle: 'Python, Go, C++, HTML, CSS and JS runner', Icon: Code2, run: go('/ide') },
    { id: 'portfolio', group: 'Go to', label: 'Creator portfolio', subtitle: 'Skill radar, projects and records', Icon: Trophy, run: go('/portfolio') },
    { id: 'capstone', group: 'Go to', label: 'Capstone projects', subtitle: 'Build a game across all three engines', Icon: Rocket, run: go('/capstone') },
    { id: 'jobs', group: 'Go to', label: 'Studio jobs', subtitle: 'Career and client contracts', Icon: BriefcaseBusiness, run: go('/jobs') },
    { id: 'shop', group: 'Go to', label: 'Gem shop and trophies', subtitle: 'Power-ups, mascot skins and achievements', Icon: ShoppingBag, run: go('/shop') },
    { id: 'customize', group: 'Go to', label: 'Customize studio', subtitle: 'Themes, keyboard switches and learning order', Icon: Sliders, run: go('/customize') },
    { id: 'world3d', group: 'Practice', label: '3D Quest', subtitle: '2,000 levels with blocks, Python, JS and Blueprints', Icon: Box, run: go('/world3d') },
    { id: 'compute-it', group: 'Practice', label: 'Compute It', subtitle: '500 reverse-coding CPU puzzles', Icon: Cpu, run: go('/compute-it') },
    { id: 'writing', group: 'Practice', label: 'Typing drills', subtitle: 'Ten-finger writing course', Icon: Keyboard, run: go('/writing/writing-p1-c1') },
    { id: 'blitz', group: 'Practice', label: 'Blitz 60s arcade', subtitle: 'Rapid-fire shortcut reflex sprint', Icon: Zap, run: go('/blitz') },
    { id: 'cps', group: 'Practice', label: 'CPS tester', subtitle: 'Clicks per second speed benchmark', Icon: MousePointerClick, run: go('/cps') },
    { id: 'blender', group: 'Sandboxes', label: 'Blender 3D sandbox', subtitle: 'Model, extrude, inset, Mirror X and Array', Icon: FlaskConical, run: go('/sandbox/blender') },
    { id: 'blueprints', group: 'Sandboxes', label: 'UE5 Blueprints sandbox', subtitle: 'Wire nodes, compile and play', Icon: Workflow, run: go('/sandbox/blueprints') },
    { id: 'coding', group: 'Sandboxes', label: 'VS Code sandbox', subtitle: 'Monaco Editor shortcuts and snippets', Icon: Code2, run: go('/sandbox/coding') },
    { id: 'world3d/create', group: 'Sandboxes', label: 'Level builder', subtitle: 'Create and share a 3D quest', Icon: Boxes, run: go('/world3d/create') },
    { id: 'toggle-sound', group: 'Settings', label: 'Toggle sound', subtitle: 'Mute or unmute synthesized audio', state: s.soundEnabled ? 'On' : 'Off', Icon: Volume2, run: set(s.toggleSound) },
    { id: 'toggle-synth', group: 'Settings', label: 'Toggle focus synth', subtitle: 'Procedural lo-fi ambient chord pad', state: s.ambientSynthEnabled ? 'On' : 'Off', Icon: Music, run: set(s.toggleAmbientSynth) },
    { id: 'toggle-zen', group: 'Settings', label: 'Toggle zen mode', subtitle: 'Unlimited hearts for stress-free practice', state: s.zenMode ? 'On' : 'Off', Icon: InfinityIcon, run: set(s.toggleZenMode) },
    { id: 'toggle-os', group: 'Settings', label: 'Switch OS keymap', subtitle: 'Windows and Linux, or macOS shortcuts', state: mac ? '⌘ Mac' : 'Ctrl Win', Icon: Sliders, run: set(() => s.setOsMode(mac ? 'windows' : 'mac')) },
  ];

  const q = query.trim().toLowerCase();
  if (!q) return base;
  const level = q.match(/^(?:#|level\s*)(\d{1,4})$/);
  if (level) {
    const num = Math.max(1, Math.min(2000, parseInt(level[1], 10)));
    return [
      { id: `jump-3d-${num}`, group: 'Practice', label: `3D Quest level ${num}`, subtitle: 'Open the level', Icon: Box, run: go(`/world3d/${num}`) },
    ];
  }
  return base.filter((item) => `${item.label} ${item.subtitle} ${item.id}`.toLowerCase().includes(q));
}

function Palette({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const dialog = useDialogFocus<HTMLDivElement>(true, onClose);
  const items = useCommands(query, onClose);
  const groups = useMemo(() => [...new Set(items.map((item) => item.group))], [items]);
  const current = items[Math.min(active, items.length - 1)];

  const latest = useRef({ items, current, onClose });
  latest.current = { items, current, onClose };

  // useDialogFocus keeps key presses inside the dialog, so this listens in the capture phase.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const { items, current, onClose } = latest.current;
      const at = items.indexOf(current);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') onClose();
      else if (e.isComposing) return;
      else if (e.key === 'ArrowDown') setActive((at + 1) % Math.max(1, items.length));
      else if (e.key === 'ArrowUp') setActive((at - 1 + items.length) % Math.max(1, items.length));
      else if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') current?.run();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  useEffect(() => {
    if (current) document.getElementById(`command-${current.id}`)?.scrollIntoView({ block: 'nearest' });
  }, [current?.id]);

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/70 px-3 pt-[8dvh] sm:pt-[12dvh]" onClick={onClose}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Quick jump"
        className="ui-floating flex max-h-[min(560px,76dvh)] w-full max-w-xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-15 flex-none items-center gap-3 border-b border-line pl-4 pr-3">
          <Search className="size-5 shrink-0 text-ink-3" aria-hidden />
          <input
            data-autofocus
            role="combobox"
            aria-label="Search pages and settings"
            aria-expanded="true"
            aria-controls="command-list"
            aria-activedescendant={current ? `command-${current.id}` : undefined}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="Search, or type #250"
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-3"
            style={{ outline: 'none' }}
          />
          <IconButton label="Close quick jump" side="left" onClick={onClose}>
            <X />
          </IconButton>
        </div>

        <div id="command-list" role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {groups.map((group) => (
            <div key={group} role="group" aria-label={group} className="pb-2">
              <p className="ui-eyebrow px-2.5 pb-1 pt-2" aria-hidden="true">{group}</p>
              {items.filter((item) => item.group === group).map((item) => (
                <div
                  key={item.id}
                  id={`command-${item.id}`}
                  role="option"
                  aria-selected={item === current}
                  onPointerMove={() => item !== current && setActive(items.indexOf(item))}
                  onClick={item.run}
                  className="kc-command"
                >
                  <item.Icon aria-hidden />
                  <span className="min-w-0 flex-1 leading-snug">
                    <span className="block truncate text-sm font-semibold text-ink">{item.label}</span>
                    <span className="block truncate text-[13px]">{item.subtitle}</span>
                  </span>
                  {item.state && <span className="ui-badge">{item.state}</span>}
                </div>
              ))}
            </div>
          ))}
          {!items.length && (
            <EmptyState icon={<SearchX />} title="No matches">
              Try “blender”, “compute”, or “#250” for a 3D Quest level.
            </EmptyState>
          )}
        </div>

        <div className="hidden flex-none items-center gap-4 border-t border-line px-4 py-2.5 text-xs text-ink-2 sm:flex">
          <span><kbd className="ui-kbd">↑</kbd> <kbd className="ui-kbd">↓</kbd> Move</span>
          <span><kbd className="ui-kbd">Enter</kbd> Open</span>
          <span><kbd className="ui-kbd">Esc</kbd> Close</span>
          <span role="status" className="ml-auto tabular-nums">{items.length} {items.length === 1 ? 'result' : 'results'}</span>
        </div>
      </div>
    </div>
  );
}
