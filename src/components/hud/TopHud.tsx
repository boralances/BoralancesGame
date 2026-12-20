'use client';

import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Box,
  Code2,
  Flame,
  Heart,
  PenTool,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
  Workflow,
  Zap,
} from 'lucide-react';
import {
  computeAccuracy,
  computeAvgReactionMs,
  useGameStore,
  useHydrated,
  type TrackId,
} from '@/store/useGameStore';
import { TRACKS } from '@/data/lessons';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';

const TRACK_ICONS: Record<TrackId, React.ReactNode> = {
  blender: <Box className="w-4 h-4" />,
  blueprints: <Workflow className="w-4 h-4" />,
  coding: <Code2 className="w-4 h-4" />,
  writing: <PenTool className="w-4 h-4" />,
};

export function TopHud() {
  const hydrated = useHydrated();
  const xp = useGameStore((s) => s.xp);
  const hearts = useGameStore((s) => s.hearts);
  const maxHearts = useGameStore((s) => s.maxHearts);
  const streak = useGameStore((s) => s.streak);
  const maxCombo = useGameStore((s) => s.maxCombo);
  const totalAttempts = useGameStore((s) => s.totalAttempts);
  const correctAttempts = useGameStore((s) => s.correctAttempts);
  const reactionTimesMs = useGameStore((s) => s.reactionTimesMs);
  const activeTrack = useGameStore((s) => s.activeTrack);
  const setActiveTrack = useGameStore((s) => s.setActiveTrack);
  const learningOrder = useGameStore((s) => s.learningOrder);
  const enabledTracks = useGameStore((s) => s.enabledTracks);
  const avatarIcon = useGameStore((s) => s.avatarIcon);
  const osMode = useGameStore((s) => s.osMode);
  const setOsMode = useGameStore((s) => s.setOsMode);
  const detectOsOnce = useGameStore((s) => s.detectOsOnce);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);

  const [statsOpen, setStatsOpen] = useState(false);

  useEffect(() => {
    detectOsOnce();
  }, [detectOsOnce]);

  const safeTrack: TrackId = hydrated ? activeTrack : 'blender';
  const safeOrder: TrackId[] =
    hydrated && learningOrder?.length
      ? learningOrder
      : ['blender', 'blueprints', 'coding', 'writing'];
  const safeEnabled: TrackId[] =
    hydrated && enabledTracks?.length
      ? enabledTracks
      : ['blender', 'blueprints', 'coding', 'writing'];
  const orderedTracks = safeOrder
    .filter((id) => safeEnabled.includes(id))
    .map((id) => TRACKS.find((t) => t.id === id))
    .filter((t): t is (typeof TRACKS)[number] => Boolean(t));
  const safeAvatar = hydrated ? avatarIcon : '⚡';
  const safeOs = hydrated ? osMode : 'windows';
  const safeSound = hydrated ? soundEnabled : true;
  const accuracy = hydrated ? computeAccuracy(correctAttempts, totalAttempts) : 100;
  const avgMs = hydrated ? computeAvgReactionMs(reactionTimesMs) : 0;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#070a14]/75 backdrop-blur-2xl">
      <div className="max-w-6xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-emerald-400 to-orange-400 p-[2px] shadow-[0_0_20px_rgba(34,211,238,0.35)]">
            <div className="w-full h-full rounded-[10px] bg-[#0b1020] flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-cyan-300 group-hover:rotate-12 transition-transform" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-extrabold tracking-tight text-white leading-none">
                KeyCraft Studio
              </span>
              <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-[9px] font-mono font-extrabold text-cyan-200 leading-none">
                PRO
              </span>
            </div>
            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
              1,000-Level Creator Academy
            </div>
          </div>
        </Link>

        {/* Track Switcher Pills (In User's Chosen Learning Order) */}
        <nav className="flex items-center gap-1 p-1 rounded-2xl liquid-glass">
          {orderedTracks.map((track, idx) => {
            const active = safeTrack === track.id;
            return (
              <button
                key={track.id}
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  setActiveTrack(track.id);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition ${
                  active
                    ? `${track.badgeClass} border shadow-sm`
                    : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
                }`}
              >
                <span className="text-[10px] font-mono opacity-65">#{idx + 1}</span>
                {TRACK_ICONS[track.id]}
                <span className="hidden md:inline">{track.shortName}</span>
              </button>
            );
          })}
        </nav>

        {/* Right HUD: IDE, OS Toggle, Audio, Streak, Hearts, XP, Customize, Stats */}
        <div className="flex items-center gap-2 relative">
          <Link
            href="/world3d"
            className="duo-btn duo-btn-cyan px-3 py-1.5 text-xs rounded-xl"
            title="Open 3D World Quest (2,000 Levels)"
          >
            <Box className="w-3.5 h-3.5" />
            <span>3D Quest</span>
          </Link>

          <Link
            href="/ide"
            className="duo-btn duo-btn-emerald px-3 py-1.5 text-xs rounded-xl"
            title="Open KeyCraft Multi-Language IDE"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">KeyCraft IDE</span>
            <span className="xl:hidden">IDE</span>
          </Link>

          {/* OS Switcher */}
          <div className="flex items-center rounded-xl liquid-glass p-0.5 text-[11px] font-mono font-bold">
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setOsMode('windows');
              }}
              className={`px-2 py-1 rounded-lg transition ${
                safeOs === 'windows'
                  ? 'bg-cyan-500/30 text-cyan-100'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Ctrl
            </button>
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setOsMode('mac');
              }}
              className={`px-2 py-1 rounded-lg transition ${
                safeOs === 'mac'
                  ? 'bg-cyan-500/30 text-cyan-100'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              ⌘
            </button>
          </div>

          {/* Sound Toggle */}
          <button
            type="button"
            title={safeSound ? 'Mute Audio' : 'Unmute Audio'}
            onClick={(e) => {
              blurOnClick(e);
              toggleSound();
            }}
            className="liquid-glass p-2 rounded-xl text-slate-300 hover:text-white transition"
          >
            {!safeSound ? (
              <VolumeX className="w-4 h-4 text-slate-500" />
            ) : (
              <Volume2 className="w-4 h-4 text-cyan-300" />
            )}
          </button>

          {/* Streak */}
          <div className="liquid-glass px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-extrabold text-orange-300">
            <Flame className="w-4 h-4 text-orange-400 fill-orange-400/30" />
            <span>{hydrated ? streak : 1}</span>
          </div>

          {/* Hearts */}
          <HeartsPill compact />

          {/* XP */}
          <div className="liquid-glass px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
            <Zap className="w-4 h-4 text-amber-400 fill-amber-400/30" />
            <span>{hydrated ? xp : 0} XP</span>
          </div>

          {/* Customize & Learning Path Link */}
          <Link
            href="/customize"
            className="liquid-glass px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-extrabold text-cyan-200 hover:bg-white/10 transition"
            title="Customize Themes & Learning Order"
          >
            <span><StudioText text={String(safeAvatar ?? "")}/></span>
            <Sliders className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Customize</span>
          </Link>

          {/* Stats Popover Trigger */}
          <button
            type="button"
            onClick={(e) => {
              blurOnClick(e);
              setStatsOpen((v) => !v);
            }}
            className="liquid-glass p-2 rounded-xl text-slate-300 hover:text-cyan-200 transition"
            title="Training Telemetry"
          >
            <BarChart3 className="w-4 h-4" />
          </button>

          {statsOpen && (
            <div className="absolute right-0 top-12 w-64 liquid-glass-strong rounded-2xl p-3.5 shadow-2xl border-white/15 z-50">
              <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-300 mb-2.5">
                Performance Telemetry
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-[10px] text-slate-400">Accuracy</div>
                  <div className="text-base font-extrabold text-emerald-300">{accuracy}%</div>
                </div>
                <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-[10px] text-slate-400">Avg Reaction</div>
                  <div className="text-base font-extrabold text-cyan-300">
                    {avgMs > 0 ? `${avgMs}ms` : '—'}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-[10px] text-slate-400">Max Combo</div>
                  <div className="text-base font-extrabold text-orange-300">{maxCombo}x</div>
                </div>
                <div className="p-2 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-[10px] text-slate-400">Total XP</div>
                  <div className="text-base font-extrabold text-amber-300">{xp}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
