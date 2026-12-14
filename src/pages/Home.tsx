import React, { useState } from 'react';
import { BalanceCard } from '../components/BalanceCard';
import { CatCharacter } from '../components/CatCharacter';
import { CampaignBanner } from '../components/CampaignBanner';
import { SpinTimer } from '../components/SpinTimer';
import { ProductionCard } from '../components/ProductionCard';
import { FeedingModal } from '../components/FeedingModal';
import { SpinWheelModal } from '../components/SpinWheelModal';
import feedTomButtonImg from '../assets/dashboard/feed_tom_button_3d.png';
import { CrateChestArt, MuskCoinEmblem } from '../components/CrateChestArt';
import { Crown, ShieldCheck } from 'lucide-react';

export interface HomeCrateQuickInfo {
  dailyAvailable: boolean;
  readyCount: number;
  muskProbPct: number;
  muskAvailable: number;
}

interface HomeProps {
  onNavigateToStore: () => void;
  onNavigateToDeposit?: () => void;
  onNavigateToCrates?: (autoOpenCrateId?: string) => void;
  onNavigateToWorkshop?: () => void;
  onNavigateToTrustCenter?: () => void;
  crateQuickInfo?: HomeCrateQuickInfo | null;
}

export const Home: React.FC<HomeProps> = ({
  onNavigateToStore,
  onNavigateToDeposit,
  onNavigateToCrates,
  onNavigateToWorkshop,
  onNavigateToTrustCenter,
  crateQuickInfo,
}) => {
  const [isFeedingModalOpen, setIsFeedingModalOpen] = useState(false);

  return (
    <div className="space-y-3 pb-28">
      {/* 1. TomCoins Balance Card with Treasure Chest, Dynamic USDT & Quick Deposit CTA */}
      <BalanceCard onNavigateToDeposit={onNavigateToDeposit} />

      {/* 2. Main 3D Royal Cat Character sitting on Throne with Interactive Speech Bubbles */}
      <CatCharacter onNavigateToDeposit={onNavigateToDeposit} />

      {/* 3. Primary 3D "Feed Tom" Action Button (Above/Near the Fold) */}
      <div className="pt-0.5 pb-0.5 flex justify-center">
        <button
          onClick={() => setIsFeedingModalOpen(true)}
          className="relative w-full max-w-[360px] cursor-pointer active:scale-[0.97] hover:scale-[1.01] transition-transform select-none group focus:outline-hidden"
          aria-label="Feed Tom biscuits to boost mining production"
        >
          {/* Ambient Subtle Gold Glow behind button */}
          <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 h-11 bg-radial from-[#F5B014]/25 via-[#10B981]/10 to-transparent blur-xl pointer-events-none group-hover:from-[#F5B014]/35 transition-all" />

          {/* High-Resolution 3D Rendered Feed Tom Pill Button */}
          <img
            src={feedTomButtonImg}
            alt="Feed Tom"
            className="w-full h-auto object-contain filter drop-shadow-[0_8px_18px_rgba(0,0,0,0.65)] transition-all group-hover:brightness-105"
          />
        </button>
      </div>

      {/* 4. FREE SPIN WHEEL & MILESTONE TIMER SYSTEM (M1, M2, M3, Cycle 1) */}
      <SpinTimer />

      {/* 4.5. Quick Crates & Musk Coin Treasure Card */}
      <div className="rounded-2xl bg-gradient-to-r from-[#1A0D33] via-[#120824] to-[#1A1006] border border-[#F5B014]/45 p-3 shadow-[0_6px_22px_rgba(245,176,20,0.12)] flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <CrateChestArt
            variant="wooden"
            isOpen={crateQuickInfo ? crateQuickInfo.dailyAvailable || crateQuickInfo.readyCount > 0 : true}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-black text-white truncate">Daily Starter Crate</span>
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-[9px] font-black text-[#FDE047] shrink-0">
                {crateQuickInfo?.muskProbPct ?? 10}% MUSK
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-300">
              <MuskCoinEmblem size="sm" />
              <span className="truncate font-semibold">
                {crateQuickInfo?.dailyAvailable
                  ? 'Free crate ready! Win Musk ($10 Ref)'
                  : crateQuickInfo && crateQuickInfo.readyCount > 0
                  ? `${crateQuickInfo.readyCount} unlocked chest(s) waiting`
                  : 'Win Musk Coins · 0% Withdrawal Fee'}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onNavigateToCrates?.(crateQuickInfo?.dailyAvailable ? 'daily_starter' : undefined)
          }
          className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#F5B014] to-[#F59E0B] text-slate-950 font-black text-[11px] uppercase tracking-wide shadow-md shadow-amber-500/20 shrink-0 cursor-pointer active:scale-95 transition-transform"
        >
          OPEN CRATE
        </button>
      </div>

      {/* 4.75. Quick Access: Tom's Royal Workshop & Trust Transparency Center */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onNavigateToWorkshop?.()}
          className="rounded-2xl bg-gradient-to-br from-[#231042] via-[#150B2E] to-[#1D1206] border border-[#F5B014]/45 p-2.5 text-left shadow-md hover:border-[#F5B014]/75 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2.5"
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F5B014] to-amber-600 text-slate-950 flex items-center justify-center shrink-0">
            <Crown className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-black text-white truncate">Royal Workshop</div>
            <div className="text-[9px] text-[#FDE047] font-semibold truncate">
              Stars Perks &amp; Guild
            </div>
          </div>
        </button>

        <a
          href="https://t.me/+W9ypwO2_Pm0xZTJl"
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (window.Telegram?.WebApp?.openTelegramLink) {
              e.preventDefault();
              window.Telegram.WebApp.openTelegramLink('https://t.me/+W9ypwO2_Pm0xZTJl');
            }
          }}
          className="rounded-2xl bg-gradient-to-br from-[#0F2721] via-[#111827] to-[#170D2E] border border-emerald-400/40 p-2.5 text-left shadow-md hover:border-emerald-400/75 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2.5"
        >
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-black text-white truncate">Payout Channel</div>
            <div className="text-[9px] text-emerald-300 font-semibold truncate">
              Official Updates &amp; News
            </div>
          </div>
        </a>
      </div>

      {/* 5. TomCoin Production Rate (+10/hr) & Next Level */}
      <ProductionCard onOpenFeeding={() => setIsFeedingModalOpen(true)} />

      {/* 6. Consolidated Unlock Withdrawals & Boost Card */}
      <CampaignBanner onApplyDeposit={() => onNavigateToDeposit?.()} />

      {/* Feeding Selection Modal */}
      <FeedingModal
        isOpen={isFeedingModalOpen}
        onClose={() => setIsFeedingModalOpen(false)}
        onNavigateToStore={onNavigateToStore}
      />

      {/* Free Spin Lucky Wheel Modal */}
      <SpinWheelModal />
    </div>
  );
};
