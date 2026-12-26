'use client';

import {StudioIcon,StudioText} from '@/components/icons/StudioIcons';
import React, { useState } from 'react';
import {
  Flame,
  Gem,
  Heart,
  KeyRound,
  ShoppingBag,
  Sparkles,
  Trophy as TrophyIcon,
  Zap,
} from 'lucide-react';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { playLessonComplete, playSecretUnlock, playStepSuccess } from '@/lib/audio';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { TrophyCabinet } from './TrophyCabinet';
import { TROPHIES, type Trophy } from '@/data/trophies';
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
  const streakFreezes = useGameStore((s) => s.streakFreezes);
  const xpBoostUntil = useGameStore((s) => s.xpBoostUntil);
  const secretVaultUnlocked = useGameStore((s) => s.secretVaultUnlocked);
  const mascotSkin = useGameStore((s) => s.mascotSkin);
  const unlockedSkins = useGameStore((s) => s.unlockedSkins);
  const claimedAchievementIds = useGameStore((s) => s.claimedAchievementIds);
  const soundEnabled = useGameStore((s) => s.soundEnabled);

  const buyShopItem = useGameStore((s) => s.buyShopItem);
  const buyOrEquipSkin = useGameStore((s) => s.buyOrEquipSkin);
  const claimAchievement = useGameStore((s) => s.claimAchievement);

  const safeGems = hydrated ? gems ?? 150 : 150;
  const safeFreezes = hydrated ? streakFreezes ?? 1 : 1;
  const safeSecret = hydrated ? Boolean(secretVaultUnlocked) : false;
  const safeMascot = hydrated ? mascotSkin || '🦉' : '🦉';
  const safeSkins = hydrated ? unlockedSkins ?? ['🦉'] : ['🦉'];
  const safeClaimed = hydrated ? claimedAchievementIds ?? [] : [];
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

  const handleClaim = (trophy: Trophy) => {
    if (!claimAchievement(trophy.id, trophy.reward)) return;
    playLessonComplete(soundEnabled);
    flashToast(`Claimed ${trophy.reward} gems for ${trophy.title}.`);
  };

  return (
    <>
    <StudioPageHeader
      trackBadge="Rewards"
      title="Shop & Trophies"
      subtitle="Spend gems on power-ups and mascot skins, and claim gems for your milestones."
      actions={
        <>
          {boostActive && (
            <span className="px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-extrabold flex items-center gap-1.5">
              <Zap className="w-4 h-4" /> 2x XP active
            </span>
          )}
          <span className="px-4 py-2 rounded-xl bg-sky-500/20 border border-sky-400/50 text-sky-200 font-extrabold text-sm flex items-center gap-2">
            <Gem className="w-4 h-4" /> {safeGems} gems
          </span>
        </>
      }
    />
    <div className="max-w-7xl mx-auto px-4 sm:px-5 py-6 space-y-6">
      {toast && (
        <div role="status" className="duo-card p-3 border-emerald-400/60 bg-emerald-500/15 text-emerald-200 text-sm font-extrabold text-center">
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
          <TrophyIcon className="w-4 h-4" /> Trophies ({TROPHIES.filter((t) => safeClaimed.includes(t.id)).length}/{TROPHIES.length})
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
        <TrophyCabinet onClaim={handleClaim} />
      )}
    </div>
    </>
  );
}
