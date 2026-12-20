'use client';

import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Flame,
  Gem,
  Heart,
  KeyRound,
  ShoppingBag,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { playLessonComplete, playSecretUnlock, playStepSuccess } from '@/lib/audio';
import { blurOnClick } from '@/hooks/useShortcutGuard';

const MASCOT_SKINS = [
  { skin: '🦉', name: 'Classic KeyOwl', cost: 0, desc: 'The original Duolingo-style studio coach.' },
  { skin: '🤖', name: 'CyberBot X', cost: 60, desc: 'Precision mechanical AI companion.' },
  { skin: '🐉', name: 'PolyDragon', cost: 90, desc: '3D viewport guardian forged in Blender.' },
  { skin: '🐱‍🚀', name: 'AstroCat', cost: 120, desc: 'Zero-gravity typing & coding ace.' },
  { skin: '🧙‍♂️', name: 'Blueprint Mage', cost: 150, desc: 'Master of Unreal Engine node sorcery.' },
];

export function ShopAndTrophies() {
  const hydrated = useHydrated();
  const [tab, setTab] = useState<'shop' | 'trophies'>('shop');
  const [toast, setToast] = useState<string | null>(null);

  const gems = useGameStore((s) => s.gems);
  const xp = useGameStore((s) => s.xp);
  const streak = useGameStore((s) => s.streak);
  const streakFreezes = useGameStore((s) => s.streakFreezes);
  const xpBoostUntil = useGameStore((s) => s.xpBoostUntil);
  const secretVaultUnlocked = useGameStore((s) => s.secretVaultUnlocked);
  const mascotSkin = useGameStore((s) => s.mascotSkin);
  const unlockedSkins = useGameStore((s) => s.unlockedSkins);
  const claimedAchievementIds = useGameStore((s) => s.claimedAchievementIds);
  const completedLessonIds = useGameStore((s) => s.completedLessonIds);
  const writingPageStars = useGameStore((s) => s.writingPageStars);
  const defeatedBossIds = useGameStore((s) => s.defeatedBossIds);
  const blitzHighScore = useGameStore((s) => s.blitzHighScore);
  const soundEnabled = useGameStore((s) => s.soundEnabled);

  const buyShopItem = useGameStore((s) => s.buyShopItem);
  const buyOrEquipSkin = useGameStore((s) => s.buyOrEquipSkin);
  const claimAchievement = useGameStore((s) => s.claimAchievement);

  const safeGems = hydrated ? gems ?? 150 : 150;
  const safeXp = hydrated ? xp : 0;
  const safeStreak = hydrated ? streak : 1;
  const safeFreezes = hydrated ? streakFreezes ?? 1 : 1;
  const safeSecret = hydrated ? Boolean(secretVaultUnlocked) : false;
  const safeMascot = hydrated ? mascotSkin || '🦉' : '🦉';
  const safeSkins = hydrated ? unlockedSkins ?? ['🦉'] : ['🦉'];
  const safeClaimed = hydrated ? claimedAchievementIds ?? [] : [];
  const safeCompleted = hydrated ? completedLessonIds.length : 0;
  const safeWritingPages = hydrated ? Object.keys(writingPageStars ?? {}).length : 0;
  const safeBosses = hydrated ? (defeatedBossIds ?? []).length : 0;
  const safeBlitz = hydrated ? blitzHighScore ?? 0 : 0;
  const boostActive = hydrated && (xpBoostUntil ?? 0) > Date.now();

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const handleBuy = (item: 'streak_freeze' | 'xp_boost' | 'refill_hearts' | 'skeleton_key') => {
    const res = buyShopItem(item);
    if (res.ok) {
      if (item === 'skeleton_key') playSecretUnlock(soundEnabled);
      else playLessonComplete(soundEnabled);
    }
    flashToast(res.message);
  };

  const handleSkin = (skin: string, cost: number) => {
    const res = buyOrEquipSkin(skin, cost);
    if (res.ok) playStepSuccess(soundEnabled, 3);
    flashToast(res.message);
  };

  const achievements = [
    { id: 'first-steps', title: 'First Spark', desc: 'Earn at least 50 XP', progress: Math.min(safeXp, 50), target: 50, reward: 20 },
    { id: 'xp-hunter', title: 'XP Hunter', desc: 'Reach 500 Total XP', progress: Math.min(safeXp, 500), target: 500, reward: 50 },
    { id: 'lesson-1', title: 'Sandbox Explorer', desc: 'Complete 1 full lesson', progress: Math.min(safeCompleted, 1), target: 1, reward: 25 },
    { id: 'lesson-10', title: 'Studio Veteran', desc: 'Complete 10 lessons', progress: Math.min(safeCompleted, 10), target: 10, reward: 80 },
    { id: 'writer-1', title: 'Touch Typist', desc: 'Finish 1 Writing page', progress: Math.min(safeWritingPages, 1), target: 1, reward: 20 },
    { id: 'writer-25', title: 'Keyboard Sprinter', desc: 'Finish 25 Writing pages', progress: Math.min(safeWritingPages, 25), target: 25, reward: 75 },
    { id: 'boss-1', title: 'Boss Slayer', desc: 'Defeat your first Boss Battle', progress: Math.min(safeBosses, 1), target: 1, reward: 60 },
    { id: 'blitz-500', title: 'Reflex Ace', desc: 'Score 500+ in 60s Blitz Arcade', progress: Math.min(safeBlitz, 500), target: 500, reward: 50 },
    { id: 'secret-vault', title: 'Vault Seeker', desc: 'Unlock the Secret Shadow Vault', progress: safeSecret ? 1 : 0, target: 1, reward: 75 },
    { id: 'streak-3', title: 'On Fire', desc: 'Reach a 3-day streak', progress: Math.min(safeStreak, 3), target: 3, reward: 40 },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="p-2.5 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
              <ShoppingBag className="w-6 h-6 text-fuchsia-400" />
              Gem Shop &amp; Trophy Cabinet
            </h1>
            <p className="text-xs text-slate-400">
              Spend Gems on power-ups, Mascot Skins, or the Secret Shadow Vault Key.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {boostActive && (
            <div className="px-3 py-1.5 rounded-2xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-extrabold flex items-center gap-1.5">
              <Zap className="w-4 h-4" /> 2x XP ACTIVE
            </div>
          )}
          <div className="px-4 py-2 rounded-2xl bg-sky-500/20 border-2 border-sky-400/50 text-sky-200 font-extrabold text-sm flex items-center gap-2">
            <Gem className="w-4 h-4 text-sky-300" />
            {safeGems} Gems
          </div>
        </div>
      </div>

      {toast && (
        <div className="duo-card p-3 border-emerald-400/60 bg-emerald-500/15 text-emerald-200 text-sm font-extrabold text-center">
          <StudioText text={toast}/>
        </div>
      )}

      {/* Tabs */}
      <div className="inline-flex p-1 rounded-2xl bg-black/40 border border-white/10">
        <button
          type="button"
          onClick={(e) => {
            blurOnClick(e);
            setTab('shop');
          }}
          className={`px-5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition ${
            tab === 'shop' ? 'bg-fuchsia-500 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          <ShoppingBag className="w-4 h-4" /> Power-Ups &amp; Skins
        </button>
        <button
          type="button"
          onClick={(e) => {
            blurOnClick(e);
            setTab('trophies');
          }}
          className={`px-5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition ${
            tab === 'trophies' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Trophy className="w-4 h-4" /> Achievements ({safeClaimed.length}/{achievements.length})
        </button>
      </div>

      {tab === 'shop' ? (
        <div className="space-y-6">
          {/* Power-Ups */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="duo-card p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-2xl">
                  <StudioIcon name="🧊"/>
                </div>
                <div>
                  <div className="text-sm font-extrabold text-white">Streak Freeze ({safeFreezes} owned)</div>
                  <div className="text-xs text-slate-400">Protects your daily streak if you miss a day.</div>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  handleBuy('streak_freeze');
                }}
                className="duo-btn-sky px-4 py-2 text-xs shrink-0"
              >
                50 <StudioIcon name="💎"/>
              </button>
            </div>

            <div className="duo-card p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
                  <Zap className="w-6 h-6 text-amber-300" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-white">2x XP Boost (10 min)</div>
                  <div className="text-xs text-slate-400">Doubles all XP earned across sandboxes &amp; typing.</div>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  handleBuy('xp_boost');
                }}
                className="duo-btn-gold px-4 py-2 text-xs shrink-0"
              >
                75 <StudioIcon name="💎"/>
              </button>
            </div>

            <div className="duo-card p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center">
                  <Heart className="w-6 h-6 text-rose-400 fill-rose-400" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-white">Full Heart Refill</div>
                  <div className="text-xs text-slate-400">Instantly restore all 5 hearts for Boss Battles.</div>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  handleBuy('refill_hearts');
                }}
                className="duo-btn-green px-4 py-2 text-xs shrink-0"
              >
                40 <StudioIcon name="💎"/>
              </button>
            </div>

            <div className="duo-card p-5 border-fuchsia-500/50 bg-fuchsia-950/25 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-fuchsia-500/25 border border-fuchsia-400/50 flex items-center justify-center">
                  <KeyRound className="w-6 h-6 text-fuchsia-300" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-fuchsia-200 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" /> Skeleton Key (Secret Vault)
                  </div>
                  <div className="text-xs text-slate-300">
                    Unlocks Part 9: Secret Shadow Vault (100 hidden pages).
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={safeSecret}
                onClick={(e) => {
                  blurOnClick(e);
                  handleBuy('skeleton_key');
                }}
                className={`px-4 py-2 rounded-2xl text-xs font-extrabold shrink-0 ${
                  safeSecret
                    ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                    : 'bg-fuchsia-500 hover:bg-fuchsia-400 text-white border-b-4 border-fuchsia-800'
                }`}
              >
                <StudioText text={String(safeSecret ? 'UNLOCKED ✓' : '100 💎')}/>
              </button>
            </div>
          </div>

          {/* Mascot Skins */}
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" /> Mascot Skins (Live Across Sidebar &amp; Writing Coach)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {MASCOT_SKINS.map((item) => {
                const owned = safeSkins.includes(item.skin);
                const equipped = safeMascot === item.skin;
                return (
                  <div
                    key={item.skin}
                    className={`duo-card p-4 flex flex-col justify-between gap-3 ${
                      equipped ? 'border-[#58CC02] bg-[#58CC02]/10' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-3xl">
                        <StudioText text={String(item.skin ?? "")}/>
                      </div>
                      <div>
                        <div className="text-sm font-extrabold text-white">{item.name}</div>
                        <div className="text-[11px] text-slate-400">{item.desc}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        blurOnClick(e);
                        handleSkin(item.skin, item.cost);
                      }}
                      className={`w-full py-2 rounded-xl text-xs font-extrabold transition ${
                        equipped
                          ? 'bg-[#58CC02]/25 text-[#89E219] border border-[#58CC02]/50'
                          : owned
                          ? 'bg-white/10 hover:bg-white/20 text-white'
                          : 'duo-btn-sky'
                      }`}
                    >
                      <StudioText text={String(equipped ? 'EQUIPPED ✓' : owned ? 'EQUIP' : `UNLOCK • ${item.cost} 💎`)}/>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {achievements.map((ach) => {
            const pct = Math.min(100, Math.round((ach.progress / ach.target) * 100));
            const done = ach.progress >= ach.target;
            const claimed = safeClaimed.includes(ach.id);
            return (
              <div
                key={ach.id}
                className={`duo-card p-4 flex items-center justify-between gap-4 ${
                  claimed ? 'border-emerald-500/40 bg-emerald-500/10' : ''
                }`}
              >
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-white">{ach.title}</span>
                    <span className="text-[11px] font-mono text-sky-300 font-bold">
                      +{ach.reward} <StudioIcon name="💎"/>
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">{ach.desc}</div>
                  <div className="duo-progress-bar h-2">
                    <div
                      className="duo-progress-fill bg-gradient-to-r from-[#58CC02] to-[#89E219]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {ach.progress} / {ach.target}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!done || claimed}
                  onClick={(e) => {
                    blurOnClick(e);
                    if (claimAchievement(ach.id, ach.reward)) {
                      playLessonComplete(soundEnabled);
                      flashToast(`Claimed +${ach.reward} 💎 for ${ach.title}!`);
                    }
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 flex items-center gap-1 ${
                    claimed
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : done
                      ? 'duo-btn-gold'
                      : 'bg-white/5 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {claimed ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Claimed
                    </>
                  ) : done ? (
                    'CLAIM'
                  ) : (
                    'LOCKED'
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
