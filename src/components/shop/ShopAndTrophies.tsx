'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, Gem, Heart, KeyRound, ShoppingBag, Snowflake, Trophy as TrophyIcon, Zap } from 'lucide-react';
import { StudioIcon } from '@/components/icons/StudioIcons';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { StatusCard } from '@/components/ui/Status';
import { TROPHIES, trophyStatus, type Trophy } from '@/data/trophies';
import { blurOnClick } from '@/hooks/useShortcutGuard';
import { playLessonComplete, playSecretUnlock, playStepSuccess } from '@/lib/audio';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { TrophyCabinet } from './TrophyCabinet';

type PowerUpId = 'streak_freeze' | 'xp_boost' | 'refill_hearts' | 'skeleton_key';

const POWER_UPS: { id: PowerUpId; name: string; detail: string; cost: number; icon: ReactNode; bought: string }[] = [
  { id: 'streak_freeze', name: 'Streak freeze', detail: 'Protects your daily streak if you miss a day.', cost: 50, icon: <Snowflake />, bought: 'Streak freeze added.' },
  { id: 'xp_boost', name: 'Double XP for 10 minutes', detail: 'Doubles all XP earned in the sandboxes and typing.', cost: 75, icon: <Zap />, bought: 'Double XP is active for 10 minutes.' },
  { id: 'refill_hearts', name: 'Full heart refill', detail: 'Restores all 5 hearts at once, ready for a boss battle.', cost: 40, icon: <Heart />, bought: 'All hearts are back.' },
  { id: 'skeleton_key', name: 'Skeleton key', detail: 'Unlocks typing part 9, the Secret Shadow Vault, with 100 hidden pages.', cost: 100, icon: <KeyRound />, bought: 'Secret Shadow Vault unlocked.' },
];

const MASCOT_SKINS = [
  { skin: '🦉', name: 'Classic KeyOwl', cost: 0, detail: 'The original studio coach.' },
  { skin: '🤖', name: 'CyberBot X', cost: 60, detail: 'A precise mechanical companion.' },
  { skin: '🐉', name: 'PolyDragon', cost: 90, detail: 'A viewport guardian made in Blender.' },
  { skin: '🐱‍🚀', name: 'AstroCat', cost: 120, detail: 'Types and codes in zero gravity.' },
  { skin: '🧙‍♂️', name: 'Blueprint Mage', cost: 150, detail: 'Knows every Unreal Engine node.' },
];

function Price({ cost }: { cost: number }) {
  return <><Gem aria-hidden="true" /><span className="ui-num">{cost}</span><span className="sr-only"> gems</span></>;
}

interface ShopItemProps {
  icon: ReactNode;
  name: string;
  detail: string;
  /** What the player has now, such as "2 owned". */
  status?: ReactNode;
  /** Gems still missing. Zero or less when the player can pay. */
  missing: number;
  current?: boolean;
  children: ReactNode;
}

function ShopItem({ icon, name, detail, status, missing, current, children }: ShopItemProps) {
  return (
    <li className="ui-card p-5 flex flex-col gap-4" aria-current={current || undefined}>
      <div className="flex items-start gap-3.5">
        <span aria-hidden="true" className="ui-inset grid place-items-center size-11 shrink-0 text-accent-text [&>svg]:size-5">{icon}</span>
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold text-ink">{name}</h3>
          <p className="ui-body mt-0.5">{detail}</p>
        </div>
      </div>
      <div className="mt-auto flex min-h-10 items-center justify-between gap-3">
        <span className="text-[13px] tabular-nums text-ink-3">{missing > 0 ? `${missing} more gems needed` : status}</span>
        {children}
      </div>
    </li>
  );
}

export function ShopAndTrophies() {
  const hydrated = useHydrated();
  const live = useGameStore();
  const s = hydrated ? live : useGameStore.getInitialState();
  const [tab, setTab] = useState<'shop' | 'trophies'>('shop');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const claimed = TROPHIES.filter((trophy) => s.claimedAchievementIds.includes(trophy.id)).length;
  const ready = TROPHIES.filter((trophy) => !s.claimedAchievementIds.includes(trophy.id) && trophyStatus(trophy, s).done).length;
  const boostActive = hydrated && s.xpBoostUntil > Date.now();
  const status: Record<PowerUpId, string> = {
    streak_freeze: `${s.streakFreezes} owned`,
    xp_boost: boostActive ? 'Active now' : '',
    refill_hearts: `${s.hearts} of ${s.maxHearts} hearts now`,
    skeleton_key: '',
  };

  const flash = (ok: boolean, text: string) => {
    setNotice({ ok, text });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(null), 2800);
  };

  const buy = ({ id, bought }: (typeof POWER_UPS)[number]) => {
    const result = s.buyShopItem(id);
    if (result.ok) (id === 'skeleton_key' ? playSecretUnlock : playLessonComplete)(s.soundEnabled);
    flash(result.ok, result.ok ? bought : result.message);
  };

  const wear = ({ skin, name, cost }: (typeof MASCOT_SKINS)[number], owned: boolean) => {
    const result = s.buyOrEquipSkin(skin, cost);
    if (result.ok) playStepSuccess(s.soundEnabled, 3);
    flash(result.ok, result.ok ? `${name} ${owned ? 'equipped' : 'unlocked and equipped'}.` : result.message);
  };

  const claim = (trophy: Trophy) => {
    if (!s.claimAchievement(trophy.id, trophy.reward)) return;
    playLessonComplete(s.soundEnabled);
    flash(true, `Claimed ${trophy.reward} gems for ${trophy.title}.`);
  };

  return (
    <>
      <StudioPageHeader
        trackBadge="Rewards"
        title="Shop & trophies"
        subtitle="Spend gems on power-ups and mascot skins, and claim gems for your milestones."
        actions={
          <>
            {boostActive && <Badge tone="warn" icon={<Zap />}>2x XP active</Badge>}
            <Badge tone="info" icon={<Gem />} className="!min-h-9 !px-3 !text-sm"><span className="ui-num">{s.gems}</span> gems</Badge>
            {ready === 0 && <ButtonLink href="/jobs" variant="primary" className="max-sm:min-h-10">Earn gems <ArrowRight /></ButtonLink>}
            {ready > 0 && tab === 'shop' && (
              <Button variant="primary" className="max-sm:min-h-10" icon={<TrophyIcon />} onClick={() => setTab('trophies')}>
                Claim {ready} {ready === 1 ? 'trophy' : 'trophies'}
              </Button>
            )}
          </>
        }
      />
      <div role="status" className="fixed inset-x-4 top-[72px] z-50 mx-auto w-fit max-w-[calc(100vw-2rem)]">
        {notice && <StatusCard tone={notice.ok ? 'ok' : 'bad'} className="shadow-3">{notice.text}</StatusCard>}
      </div>
      <main className="ui-page space-y-6">
        <SegmentedTabs
          label="Shop sections"
          size="lg"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'shop', label: 'Power-ups and skins', icon: <ShoppingBag /> },
            { id: 'trophies', label: <>Trophies <span className="ui-num text-ink-3">{claimed}/{TROPHIES.length}</span></>, icon: <TrophyIcon /> },
          ]}
        />

        {tab === 'shop' ? (
          <div role="tabpanel" aria-label="Power-ups and skins" className="space-y-8">
            <section>
              <h2 className="ui-title">Power-ups</h2>
              <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {POWER_UPS.map((item) => {
                  const unlocked = item.id === 'skeleton_key' && s.secretVaultUnlocked;
                  const missing = unlocked ? 0 : item.cost - s.gems;
                  return (
                    <ShopItem key={item.id} icon={item.icon} name={item.name} detail={item.detail} status={status[item.id]} missing={missing}>
                      {unlocked ? (
                        <Badge tone="ok" icon={<Check />}>Unlocked</Badge>
                      ) : (
                        <Button
                          className="min-h-10"
                          aria-label={`Buy ${item.name} for ${item.cost} gems`}
                          aria-disabled={missing > 0}
                          onClick={(e) => {
                            blurOnClick(e);
                            buy(item);
                          }}
                        >
                          <Price cost={item.cost} />
                        </Button>
                      )}
                    </ShopItem>
                  );
                })}
              </ul>
            </section>

            <section>
              <h2 className="ui-title">Mascot skins</h2>
              <p className="ui-body mt-1">Your mascot appears in the sidebar and as your writing coach.</p>
              <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {MASCOT_SKINS.map((item) => {
                  const owned = s.unlockedSkins.includes(item.skin);
                  const equipped = s.mascotSkin === item.skin;
                  const missing = owned ? 0 : item.cost - s.gems;
                  return (
                    <ShopItem
                      key={item.skin}
                      icon={<StudioIcon name={item.skin} size={26} />}
                      name={item.name}
                      detail={item.detail}
                      status={equipped ? '' : owned ? 'Owned' : 'Not owned'}
                      missing={missing}
                      current={equipped}
                    >
                      {equipped ? (
                        <Badge tone="ok" icon={<Check />}>Equipped</Badge>
                      ) : (
                        <Button
                          className="min-h-10"
                          aria-label={owned ? `Equip ${item.name}` : `Unlock ${item.name} for ${item.cost} gems`}
                          aria-disabled={missing > 0}
                          onClick={(e) => {
                            blurOnClick(e);
                            wear(item, owned);
                          }}
                        >
                          {owned ? 'Equip' : <Price cost={item.cost} />}
                        </Button>
                      )}
                    </ShopItem>
                  );
                })}
              </ul>
            </section>
          </div>
        ) : (
          <TrophyCabinet state={s} onClaim={claim} />
        )}
      </main>
    </>
  );
}
