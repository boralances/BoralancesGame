'use client';

import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Keyboard,
  ListOrdered,
  Palette,
  Play,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  useGameStore,
  useHydrated,
  type KeyboardThemeId,
  type SwitchProfile,
  type ThemeId,
  type TrackId,
} from '@/store/useGameStore';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { getTrackMeta } from '@/data/lessons';
import { AVATARS } from '@/data/avatars';
import { playKeyClick } from '@/lib/audio';
import { useLabels } from '@/lib/i18n';
import { KEYBOARD_LAYOUTS, KEYBOARD_LAYOUT_IDS } from '@/lib/keyboardLayouts';
import { blurOnClick } from '@/hooks/useShortcutGuard';

const THEMES: Array<{ id: ThemeId; name: string; swatch: string; desc: string }> = [
  { id: 'aurora', name: 'Obsidian Aurora', swatch: 'from-cyan-400 via-emerald-400 to-orange-400', desc: 'Balanced studio glass' },
  { id: 'cyberpunk', name: 'Cyberpunk Neon', swatch: 'from-pink-500 via-purple-500 to-cyan-400', desc: 'Electric synthwave glow' },
  { id: 'matrix', name: 'Emerald Matrix', swatch: 'from-emerald-400 via-green-500 to-lime-400', desc: 'Deep terminal jade' },
  { id: 'ember', name: 'Solar Ember', swatch: 'from-orange-400 via-rose-500 to-amber-400', desc: 'Warm volcanic studio' },
  { id: 'arctic', name: 'Arctic Frost', swatch: 'from-sky-300 via-indigo-300 to-cyan-400', desc: 'Crisp icy liquid glass' },
];

const ACCENT_SWATCHES = ['#38bdf8', '#f472b6', '#34d399', '#fb923c', '#a78bfa', '#facc15'];

const KEYBOARD_THEMES: Array<{ id: KeyboardThemeId; name: string; preview: string }> = [
  { id: 'midnight', name: 'Midnight Glass', preview: 'bg-slate-800 border-cyan-400/40' },
  { id: 'vaporwave', name: 'Vaporwave', preview: 'bg-fuchsia-950 border-fuchsia-400/50' },
  { id: 'carbon', name: 'Carbon Orange', preview: 'bg-stone-800 border-orange-400/50' },
  { id: 'mint', name: 'Mint Cyber', preview: 'bg-emerald-950 border-emerald-400/50' },
];

const SWITCHES: Array<{ id: SwitchProfile; name: string; desc: string }> = [
  { id: 'thock', name: 'Tactile Thock', desc: 'Deep warm PBT sound' },
  { id: 'clicky', name: 'Clicky Blue', desc: 'Crisp snappy click' },
  { id: 'linear', name: 'Linear Silent', desc: 'Soft muted thump' },
];

const DAILY_GOALS = [100, 250, 500, 1000];

const ROADMAP_PRESETS: Array<{ name: string; desc: string; order: TrackId[] }> = [
  { name: 'Game Dev Full Stack', desc: 'Blender → UE5 → VS Code → Writing', order: ['blender', 'blueprints', 'coding', 'writing'] },
  { name: 'Indie Storyteller', desc: 'Writing → Blender → UE5 → VS Code', order: ['writing', 'blender', 'blueprints', 'coding'] },
  { name: 'Software Engineer', desc: 'VS Code → Writing → UE5 → Blender', order: ['coding', 'writing', 'blueprints', 'blender'] },
  { name: '3D & World Artist', desc: 'Blender → Writing → UE5 → VS Code', order: ['blender', 'writing', 'blueprints', 'coding'] },
];

export function CustomizeStudio() {
  const hydrated = useHydrated();
  const learningOrder = useGameStore((s) => s.learningOrder);
  const enabledTracks = useGameStore((s) => s.enabledTracks);
  const moveTrackOrder = useGameStore((s) => s.moveTrackOrder);
  const toggleTrackEnabled = useGameStore((s) => s.toggleTrackEnabled);
  const applyRoadmapPreset = useGameStore((s) => s.applyRoadmapPreset);
  const setActiveTrack = useGameStore((s) => s.setActiveTrack);

  const themeId = useGameStore((s) => s.themeId);
  const setThemeId = useGameStore((s) => s.setThemeId);
  const accentColor = useGameStore((s) => s.accentColor);
  const setAccentColor = useGameStore((s) => s.setAccentColor);
  const glassBlurPx = useGameStore((s) => s.glassBlurPx);
  const setGlassBlurPx = useGameStore((s) => s.setGlassBlurPx);
  const glassOpacity = useGameStore((s) => s.glassOpacity);
  const setGlassOpacity = useGameStore((s) => s.setGlassOpacity);
  const keyboardTheme = useGameStore((s) => s.keyboardTheme);
  const setKeyboardTheme = useGameStore((s) => s.setKeyboardTheme);
  const switchProfile = useGameStore((s) => s.switchProfile);
  const setSwitchProfile = useGameStore((s) => s.setSwitchProfile);
  const audioVolume = useGameStore((s) => s.audioVolume);
  const setAudioVolume = useGameStore((s) => s.setAudioVolume);
  const avatarName = useGameStore((s) => s.avatarName);
  const avatarIcon = useGameStore((s) => s.avatarIcon);
  const setProfile = useGameStore((s) => s.setProfile);
  const keyboardLayout = useGameStore((s) => s.keyboardLayout);
  const setKeyboardLayout = useGameStore((s) => s.setKeyboardLayout);
  const setUiLanguage = useGameStore((s) => s.setUiLanguage);
  const { t, language } = useLabels();

  const editorFontSize = useGameStore((s) => s.editorFontSize);
  const setEditorFontSize = useGameStore((s) => s.setEditorFontSize);
  const blenderDefaultShading = useGameStore((s) => s.blenderDefaultShading);
  const setBlenderDefaultShading = useGameStore((s) => s.setBlenderDefaultShading);
  const skipLearnBriefing = useGameStore((s) => s.skipLearnBriefing);
  const toggleSkipLearnBriefing = useGameStore((s) => s.toggleSkipLearnBriefing);
  const autoShowHints = useGameStore((s) => s.autoShowHints);
  const toggleAutoShowHints = useGameStore((s) => s.toggleAutoShowHints);
  const reducedMotion = useGameStore((s) => s.reducedMotion);
  const toggleReducedMotion = useGameStore((s) => s.toggleReducedMotion);
  const dailyXpGoal = useGameStore((s) => s.dailyXpGoal);
  const setDailyXpGoal = useGameStore((s) => s.setDailyXpGoal);
  const zenMode = useGameStore((s) => s.zenMode);
  const toggleZenMode = useGameStore((s) => s.toggleZenMode);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const exportProfileJson = useGameStore((s) => s.exportProfileJson);
  const importProfileJson = useGameStore((s) => s.importProfileJson);
  const reopenOnboarding = useGameStore((s) => s.reopenOnboarding);
  const resetProgress = useGameStore((s) => s.resetProgress);

  const [tab, setTab] = useState<'order' | 'visual' | 'sandbox'>('visual');
  const [nameInput, setNameInput] = useState('');
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const safeOrder: TrackId[] =
    hydrated && learningOrder?.length ? learningOrder : ['blender', 'blueprints', 'coding', 'writing'];
  const safeEnabled: TrackId[] =
    hydrated && enabledTracks?.length ? enabledTracks : ['blender', 'blueprints', 'coding', 'writing'];
  const safeTheme = hydrated ? themeId : 'aurora';
  const safeAccent = hydrated ? accentColor : '#38bdf8';
  const safeBlur = hydrated ? glassBlurPx : 20;
  const safeOpacity = hydrated ? glassOpacity : 64;
  const safeKbTheme = hydrated ? keyboardTheme : 'midnight';
  const safeSwitch = hydrated ? switchProfile : 'thock';
  const safeVol = hydrated ? audioVolume : 100;
  const safeAvatar = hydrated ? avatarIcon : 'bolt';
  const safeLayout = hydrated ? keyboardLayout : 'ansi';
  const safeName = hydrated ? avatarName : 'Creator';
  const safeFontSize = hydrated ? editorFontSize : 15;
  const safeShading = hydrated ? blenderDefaultShading : 'solid';
  const safeSkipLearn = hydrated ? skipLearnBriefing : false;
  const safeAutoHints = hydrated ? autoShowHints : false;
  const safeReduced = hydrated ? reducedMotion : false;
  const safeGoal = hydrated ? dailyXpGoal : 250;
  const safeZen = hydrated ? zenMode : false;

  const firstEnabled = safeOrder.find((t) => safeEnabled.includes(t)) ?? safeOrder[0];

  const handleExport = () => {
    const json = exportProfileJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'keycraft-studio-profile.json';
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('Exported keycraft-studio-profile.json!');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importProfileJson(String(reader.result ?? ''));
      setBackupNotice(ok ? 'Profile & settings restored!' : 'Invalid JSON profile file.');
    };
    reader.readAsText(file);
  };

  return (
    <>
    <StudioPageHeader
      trackBadge="Personal"
      title="Customize"
      subtitle="Themes, sound, editor settings, backups and your course order."
      actions={
        <Link href="/" onClick={() => setActiveTrack(firstEnabled)} className="duo-btn duo-btn-cyan px-4 py-2.5 text-xs">
          <Play className="w-3.5 h-3.5 fill-current" />
          Apply &amp; return to skill tree
        </Link>
      }
    />
    <div className="max-w-7xl mx-auto px-4 sm:px-5 py-6 space-y-6">
      {/* 3 Studio Tabs */}
      <div className="inline-flex flex-wrap p-1 rounded-2xl liquid-glass gap-1">
        <button
          type="button"
          onClick={(e) => {
            blurOnClick(e);
            setTab('visual');
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            tab === 'visual'
              ? 'bg-pink-500/25 text-pink-100 border border-pink-400/50'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Palette className="w-4 h-4" />
          Visual Studio &amp; Glass
        </button>
        <button
          type="button"
          onClick={(e) => {
            blurOnClick(e);
            setTab('sandbox');
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            tab === 'sandbox'
              ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-400/50'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Sliders className="w-4 h-4" />
          Sandbox, Workflow &amp; Backup
        </button>
        <button
          type="button"
          onClick={(e) => {
            blurOnClick(e);
            setTab('order');
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            tab === 'order'
              ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/50'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <ListOrdered className="w-4 h-4" />
          Learning Path &amp; Order
        </button>
      </div>

      {/* TAB 1: VISUAL STUDIO & GLASS */}
      {tab === 'visual' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Live Interactive Studio Preview */}
          <div className="lg:col-span-2 liquid-glass-strong rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl border shadow-lg"
                style={{ borderColor: safeAccent, backgroundColor: `${safeAccent}22` }}
              >
                <StudioIcon name={safeAvatar}/>
              </div>
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-slate-400">
                  Live Studio Preview
                </div>
                <div className="text-base font-extrabold text-white">
                  {safeName} •{' '}
                  <span style={{ color: safeAccent }}>
                    {THEMES.find((t) => t.id === safeTheme)?.name}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  Blur: {safeBlur}px • Opacity: {safeOpacity}% • Volume: {safeVol}% • Keys: {safeKbTheme}
                </div>
              </div>
            </div>
            <div
              className="px-4 py-2 rounded-xl font-mono text-xs font-extrabold text-slate-950"
              style={{ backgroundColor: safeAccent }}
            >
              Accent Preview
            </div>
          </div>

          {/* Liquid Glass Theme + Optics Sliders */}
          <div className="liquid-glass-strong rounded-3xl p-5 space-y-4">
            <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Palette className="w-4 h-4" />
              Liquid Glass Theme &amp; Optics
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {THEMES.map((theme) => {
                const active = safeTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={(e) => {
                      blurOnClick(e);
                      setThemeId(theme.id);
                    }}
                    className={`p-2.5 rounded-2xl border text-left transition ${
                      active
                        ? 'bg-white/12 border-cyan-300 shadow-[0_0_20px_rgba(34,211,238,0.28)]'
                        : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className={`h-2.5 w-full rounded-full bg-gradient-to-r ${theme.swatch} mb-1.5`} />
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-white">{theme.name}</span>
                      {active && <Check className="w-3.5 h-3.5 text-cyan-300" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom Accent Color */}
            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-bold text-slate-300">Custom Accent Color</div>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={(e) => {
                      blurOnClick(e);
                      setAccentColor(hex);
                    }}
                    className={`w-7 h-7 rounded-full border-2 transition ${
                      safeAccent === hex ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
                <input
                  type="color"
                  value={safeAccent}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="w-8 h-7 rounded cursor-pointer bg-transparent border border-white/20"
                  title="Pick any custom hex color"
                />
              </div>
            </div>

            {/* Glass Blur & Opacity Sliders */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="space-y-1 text-[11px] font-mono text-slate-300">
                <span>Glass Blur: {safeBlur}px</span>
                <input
                  type="range"
                  min={8}
                  max={32}
                  value={safeBlur}
                  onChange={(e) => setGlassBlurPx(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-slate-300">
                <span>Glass Opacity: {safeOpacity}%</span>
                <input
                  type="range"
                  min={35}
                  max={90}
                  value={safeOpacity}
                  onChange={(e) => setGlassOpacity(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </label>
            </div>
          </div>

          {/* Keyboard, Switch Audio & Profile */}
          <div className="liquid-glass-strong rounded-3xl p-5 space-y-4">
            <div className="text-xs font-extrabold uppercase tracking-wider text-pink-300 flex items-center gap-1.5">
              <Keyboard className="w-4 h-4" />
              Keyboard, Audio &amp; Profile
            </div>

            <div className="grid grid-cols-2 gap-2">
              {KEYBOARD_THEMES.map((kb) => (
                <button
                  key={kb.id}
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    setKeyboardTheme(kb.id);
                  }}
                  className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition ${
                    safeKbTheme === kb.id
                      ? 'bg-white/12 border-pink-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span className={`w-4 h-4 rounded border ${kb.preview}`} />
                  {kb.name}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-200">{t('Keyboard layout')}</div>
              <div role="group" aria-label={t('Keyboard layout')} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {KEYBOARD_LAYOUT_IDS.map((id) => (
                  <button key={id} type="button" className="studio-tool" aria-pressed={safeLayout === id} onClick={(e) => { blurOnClick(e); setKeyboardLayout(id); }}>
                    {KEYBOARD_LAYOUTS[id].name}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-300">{t('Choose the layout your computer uses. It changes the keys shown on screen and the finger guide.')}</p>
              <div className="text-xs font-bold text-slate-200">{t('Menu language')}</div>
              <div role="group" aria-label={t('Menu language')} className="grid grid-cols-2 gap-2">
                <button type="button" className="studio-tool" aria-pressed={language === 'en'} onClick={(e) => { blurOnClick(e); setUiLanguage('en'); }}>English</button>
                <button type="button" lang="tr" className="studio-tool" aria-pressed={language === 'tr'} onClick={(e) => { blurOnClick(e); setUiLanguage('tr'); }}>Türkçe</button>
              </div>
              <p className="text-xs text-slate-300">{t('Menus and coaching follow this. Lesson texts stay in English.')}</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-300">Switch Sound &amp; Volume ({safeVol}%)</span>
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    playKeyClick(soundEnabled, false, safeSwitch);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-[11px] font-bold text-cyan-200 flex items-center gap-1"
                >
                  <Volume2 className="w-3 h-3" /> Test Switch
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={safeVol}
                onChange={(e) => setAudioVolume(Number(e.target.value))}
                className="w-full accent-pink-400"
              />
              <div className="grid grid-cols-3 gap-2">
                {SWITCHES.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={(e) => {
                      blurOnClick(e);
                      setSwitchProfile(sw.id);
                      playKeyClick(soundEnabled, false, sw.id);
                    }}
                    className={`p-2 rounded-xl border text-left transition ${
                      safeSwitch === sw.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{sw.name}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Creator Name & Avatar */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={nameInput || safeName}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    setProfile(e.target.value, safeAvatar);
                  }}
                  placeholder="Your Creator Name"
                  className="flex-1 px-3 py-1.5 rounded-xl bg-black/40 border border-white/15 text-xs font-bold text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AVATARS.map(({ id: ico, label }) => (
                  <button
                    key={ico}
                    type="button"
                    aria-label={label}
                    aria-pressed={safeAvatar === ico}
                    title={label}
                    onClick={(e) => {
                      blurOnClick(e);
                      setProfile(nameInput || safeName, ico);
                    }}
                    className={`w-9 h-9 rounded-xl text-base flex items-center justify-center border transition ${
                      safeAvatar === ico
                        ? 'bg-amber-500/25 border-amber-400 scale-105'
                        : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <StudioIcon name={ico}/>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SANDBOX, WORKFLOW & BACKUP */}
      {tab === 'sandbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Sandbox & Editor Controls */}
          <div className="liquid-glass-strong rounded-3xl p-5 space-y-4">
            <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Sliders className="w-4 h-4" />
              Editor &amp; Sandbox Defaults
            </div>

            <label className="block space-y-1.5 text-xs font-bold text-slate-200">
              <span>Code Editor Font Size: {safeFontSize}px</span>
              <input
                type="range"
                min={12}
                max={20}
                value={safeFontSize}
                onChange={(e) => setEditorFontSize(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
              <div
                className="px-3 py-2 rounded-xl bg-black/50 border border-white/10 font-mono text-emerald-300"
                style={{ fontSize: `${safeFontSize}px` }}
              >
                const speed = 420; // Live font preview
              </div>
            </label>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300">Default Blender Shading Mode</div>
              <div className="grid grid-cols-3 gap-2">
                {(['solid', 'wireframe', 'material'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={(e) => {
                      blurOnClick(e);
                      setBlenderDefaultShading(m);
                    }}
                    className={`py-2 rounded-xl text-xs font-extrabold capitalize border transition ${
                      safeShading === m
                        ? 'bg-orange-500/25 border-orange-400 text-orange-100'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300">Daily XP Target</div>
              <div className="grid grid-cols-4 gap-2">
                {DAILY_GOALS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={(e) => {
                      blurOnClick(e);
                      setDailyXpGoal(g);
                    }}
                    className={`py-2 rounded-xl text-xs font-mono font-extrabold border transition ${
                      safeGoal === g
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    {g} XP
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Workflow Toggles & Profile Backup */}
          <div className="liquid-glass-strong rounded-3xl p-5 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Shield className="w-4 h-4" />
              Workflow &amp; Profile Backup
            </div>

            {[
              {
                label: 'Fast Practice Mode (Skip Learn Briefing)',
                desc: 'Jump straight into the sandbox when opening lessons.',
                on: safeSkipLearn,
                toggle: toggleSkipLearnBriefing,
              },
              {
                label: 'Auto-Show Hints',
                desc: 'Automatically expand the shortcut hint on every step.',
                on: safeAutoHints,
                toggle: toggleAutoShowHints,
              },
              {
                label: 'Zen Mode (Unlimited Hearts)',
                desc: 'Practice freely without ever losing hearts.',
                on: safeZen,
                toggle: toggleZenMode,
              },
              {
                label: 'Reduced Motion',
                desc: 'Minimize animations and transitions across the studio.',
                on: safeReduced,
                toggle: toggleReducedMotion,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between p-2.5 rounded-2xl bg-white/5 border border-white/10"
              >
                <div>
                  <div className="text-xs font-extrabold text-white">{item.label}</div>
                  <div className="text-[10px] text-slate-400">{item.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    item.toggle();
                  }}
                  className={`px-3 py-1 rounded-xl text-xs font-extrabold border transition ${
                    item.on
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-slate-800 border-white/10 text-slate-400'
                  }`}
                >
                  {item.on ? 'ON' : 'OFF'}
                </button>
              </div>
            ))}

            {/* JSON Backup & Restore */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  handleExport();
                }}
                className="py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-xs font-bold text-cyan-100 flex items-center justify-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  fileInputRef.current?.click();
                }}
                className="py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 transition"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            {backupNotice && (
              <div className="text-[11px] font-mono text-emerald-300 text-center">
                {backupNotice}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/"
                onClick={() => reopenOnboarding()}
                className="py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-cyan-200 flex items-center justify-center gap-1.5 transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Welcome Setup
              </Link>
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  resetProgress();
                }}
                className="py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-bold text-rose-200 flex items-center justify-center gap-1.5 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Progress
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LEARNING PATH & ORDER */}
      {tab === 'order' && (
        <div className="space-y-6">
          <div className="liquid-glass rounded-3xl p-5 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              1-Click Learning Path Presets
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {ROADMAP_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    applyRoadmapPreset(preset.order, preset.order);
                  }}
                  className="text-left p-3 rounded-2xl bg-white/5 hover:bg-cyan-500/15 border border-white/10 hover:border-cyan-400/45 transition"
                >
                  <div className="text-xs font-extrabold text-white">{preset.name}</div>
                  <div className="text-[11px] text-slate-400 mt-1">{preset.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="liquid-glass-strong rounded-3xl p-5 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
              Your Custom Course Order (Step #1 → Step #4)
            </div>
            <div className="space-y-2.5">
              {safeOrder.map((trackId, idx) => {
                const meta = getTrackMeta(trackId);
                const enabled = safeEnabled.includes(trackId);
                return (
                  <div
                    key={trackId}
                    className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 transition ${
                      enabled ? 'bg-white/6 border-white/15' : 'bg-black/30 border-white/5 opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-9 h-9 rounded-xl liquid-glass flex items-center justify-center font-mono text-sm font-extrabold text-cyan-200 border-cyan-400/35">
                        #{idx + 1}
                      </div>
                      <div>
                        <div className="text-sm font-extrabold text-white">{meta.name}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{meta.tagline}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                          blurOnClick(e);
                          moveTrackOrder(trackId, 'up');
                        }}
                        className="p-2 rounded-xl bg-white/5 hover:bg-white/15 disabled:opacity-30 text-slate-200 border border-white/10 transition"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === safeOrder.length - 1}
                        onClick={(e) => {
                          blurOnClick(e);
                          moveTrackOrder(trackId, 'down');
                        }}
                        className="p-2 rounded-xl bg-white/5 hover:bg-white/15 disabled:opacity-30 text-slate-200 border border-white/10 transition"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          blurOnClick(e);
                          toggleTrackEnabled(trackId);
                        }}
                        className={`px-3 py-2 rounded-xl text-xs font-extrabold border transition ${
                          enabled
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : 'bg-slate-800 border-white/10 text-slate-400'
                        }`}
                      >
                        {enabled ? 'In My Path' : 'Paused'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
