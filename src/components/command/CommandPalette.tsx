'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Box,
  Code2,
  Cpu,
  FlaskConical,
  Home,
  Infinity as InfinityIcon,
  MousePointerClick,
  Music,
  Rocket,
  Search,
  ShoppingBag,
  Sliders,
  Volume2,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';

interface CommandItem {
  id: string;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const ambientSynthEnabled = useGameStore((s) => s.ambientSynthEnabled);
  const toggleAmbientSynth = useGameStore((s) => s.toggleAmbientSynth);
  const zenMode = useGameStore((s) => s.zenMode);
  const toggleZenMode = useGameStore((s) => s.toggleZenMode);
  const osMode = useGameStore((s) => s.osMode);
  const setOsMode = useGameStore((s) => s.setOsMode);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
        setQuery('');
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    const onCustomOpen = () => {
      setOpen(true);
      setQuery('');
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('open-command-palette', onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('open-command-palette', onCustomOpen);
    };
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const go = (href: string) => {
      setOpen(false);
      router.push(href);
    };
    const base: CommandItem[] = [
      { id: 'home', label: 'Home — Skill Tree', subtitle: 'Return to main learning path', icon: <Home className="w-4 h-4 text-emerald-400" />, run: () => go('/') },
      { id:'portfolio',label:'Creator Portfolio',subtitle:'Skill radar, projects and records',icon:<Cpu/>,run:()=>go('/portfolio') },
      { id:'capstone', label:'Capstone Projects',subtitle:'Build a game across all three engines',icon:<Rocket/>,run:()=>go('/capstone') },
      { id:'jobs', label:'Studio Jobs',subtitle:'Career and client contracts',icon:<Cpu/>,run:()=>go('/jobs') },
      { id:'world3d/create', label:'Level Builder',subtitle:'Create and share a quest',icon:<Cpu/>,run:()=>go('/world3d/create') },
      { id: 'compute-it', label: 'Compute It! Minigame', subtitle: '500-level reverse-coding CPU puzzle', icon: <Cpu className="w-4 h-4 text-violet-400" />, run: () => go('/compute-it') },
      { id: 'world3d', label: '3D World Quest (2,000 Levels)', subtitle: 'Blocks, Python, JS & Blueprints 3D worlds', icon: <Box className="w-4 h-4 text-emerald-400" />, run: () => go('/world3d') },
      { id: 'blender', label: 'Blender 3D Free Sandbox', subtitle: 'Model, extrude, inset, Mirror X & Array', icon: <FlaskConical className="w-4 h-4 text-orange-400" />, run: () => go('/sandbox/blender') },
      { id: 'blueprints', label: 'UE5 Blueprints Sandbox', subtitle: 'Wire nodes, compile & play', icon: <Workflow className="w-4 h-4 text-sky-400" />, run: () => go('/sandbox/blueprints') },
      { id: 'coding', label: 'VS Code Sandbox', subtitle: 'Monaco Editor shortcuts & snippets', icon: <Code2 className="w-4 h-4 text-emerald-400" />, run: () => go('/sandbox/coding') },
      { id: 'ide', label: 'KeyCraft Multi-Language IDE', subtitle: 'Python, Go, C++, HTML/CSS/JS runner', icon: <Code2 className="w-4 h-4 text-cyan-400" />, run: () => go('/ide') },
      { id: 'blitz', label: 'Blitz 60s Arcade', subtitle: 'Rapid-fire shortcut reflex sprint', icon: <Zap className="w-4 h-4 text-amber-400" />, run: () => go('/blitz') },
      { id: 'cps', label: 'CPS Tester', subtitle: 'Clicks per second speed benchmark', icon: <MousePointerClick className="w-4 h-4 text-cyan-300" />, run: () => go('/cps') },
      { id: 'shop', label: 'Gem Shop & Trophy Cabinet', subtitle: 'Power-ups, Mascot Skins & Achievements', icon: <ShoppingBag className="w-4 h-4 text-fuchsia-400" />, run: () => go('/shop') },
      { id: 'customize', label: 'Studio Customize', subtitle: 'Themes, keyboard switches & learning order', icon: <Sliders className="w-4 h-4 text-sky-400" />, run: () => go('/customize') },
      { id: 'toggle-sound', label: `Toggle Sound (${soundEnabled ? 'ON' : 'OFF'})`, subtitle: 'Mute or unmute synthesized audio', icon: <Volume2 className="w-4 h-4 text-cyan-300" />, run: () => { toggleSound(); setOpen(false); } },
      { id: 'toggle-synth', label: `Toggle Focus Synth (${ambientSynthEnabled ? 'ON' : 'OFF'})`, subtitle: 'Procedural Lo-Fi ambient chord pad', icon: <Music className="w-4 h-4 text-violet-300" />, run: () => { toggleAmbientSynth(); setOpen(false); } },
      { id: 'toggle-zen', label: `Toggle Zen Mode (${zenMode ? 'ON ∞' : 'OFF'})`, subtitle: 'Unlimited hearts for stress-free practice', icon: <InfinityIcon className="w-4 h-4 text-emerald-300" />, run: () => { toggleZenMode(); setOpen(false); } },
      { id: 'toggle-os', label: `Switch OS Keymap (${osMode === 'mac' ? '⌘ Mac' : 'Ctrl Win'})`, subtitle: 'Toggle between Windows/Linux and macOS shortcuts', icon: <Sliders className="w-4 h-4 text-amber-300" />, run: () => { setOsMode(osMode === 'mac' ? 'windows' : 'mac'); setOpen(false); } },
    ];

    const q = query.trim().toLowerCase();
    const levelMatch = q.match(/^(?:#|level\s*)(\d{1,4})$/);
    if (levelMatch) {
      const num = Math.max(1, Math.min(2000, parseInt(levelMatch[1], 10)));
      return [
        {
          id: `jump-3d-${num}`,
          label: `Jump to 3D World Quest Level #${num}`,
          subtitle: 'Open directly in 3D Quest Arena',
          icon: <Box className="w-4 h-4 text-emerald-400" />,
          run: () => go(`/world3d/${num}`),
        },
        ...base,
      ];
    }

    if (!q) return base;
    return base.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q)
    );
  }, [
    query,
    router,
    soundEnabled,
    toggleSound,
    ambientSynthEnabled,
    toggleAmbientSynth,
    zenMode,
    toggleZenMode,
    osMode,
    setOsMode,
  ]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
      onClick={() => setOpen(false)}
    >
      <div
        role="dialog" aria-modal="true" aria-label="Quick jump"
        className="w-full max-w-lg rounded-2xl bg-[#0c1324] border border-white/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/10">
          <Search className="w-4 h-4 text-sky-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && items[0]) {
                e.preventDefault();
                items[0].run();
              }
            }}
            placeholder="Jump to page, toggle setting, or type #250 for 3D Quest..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close quick jump"
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No matching commands. Try &quot;blender&quot;, &quot;compute&quot;, or &quot;#100&quot;.
            </div>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.run}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-white/[0.08] transition"
              >
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-white truncate">{item.label}</div>
                  <div className="text-xs text-slate-400 truncate">{item.subtitle}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
