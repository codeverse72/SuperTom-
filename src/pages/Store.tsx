import React, { useState } from 'react';
import {
  Sparkles,
  Cookie,
  ArrowRight,
  ShieldCheck,
  Zap,
  Check,
  Gift,
  Crown,
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { BISCUIT_CONFIGS, BiscuitConfig } from '../config/gameConfig';
import { formatNumber } from '../utils/probability';
import { BiscuitSvg } from '../components/BiscuitSvg';
import { adManager } from '../services/adManager';

const Crates = React.lazy(() =>
  import('./Crates').then((m) => ({ default: m.Crates }))
);

const MarketEmblemSvg: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3.5 9.5L5.2 4.5h13.6l1.7 5" />
    <path d="M3.5 9.5a2.1 2.1 0 0 0 4.2 0 2.1 2.1 0 0 0 4.3 0 2.1 2.1 0 0 0 4.3 0 2.1 2.1 0 0 0 4.2 0" />
    <path d="M5 11.5v7.2a1.8 1.8 0 0 0 1.8 1.8h10.4a1.8 1.8 0 0 0 1.8-1.8v-7.2" />
    <path d="M12 13.3l2.3 2.1-2.3 2.6-2.3-2.6 2.3-2.1Z" />
  </svg>
);

export type StoreSection = 'plans' | 'crates';

interface StoreProps {
  onNavigateToDeposit?: () => void;
  onNavigateToMissions?: () => void;
  onNavigateToWorkshop?: () => void;
  activeSection?: StoreSection;
  onSectionChange?: (section: StoreSection) => void;
  crateReadyCount?: number;
  autoOpenCrateId?: string | null;
  onClearAutoOpen?: () => void;
}

export const PLAN_USDT_RATES: Record<string, number> = {
  common: 1.0,
  silver: 2.5,
  gold: 5.0,
  diamond: 10.0,
};

export const Store: React.FC<StoreProps> = ({
  onNavigateToDeposit,
  onNavigateToMissions,
  onNavigateToWorkshop,
  activeSection,
  onSectionChange,
  crateReadyCount = 0,
  autoOpenCrateId,
  onClearAutoOpen,
}) => {
  const [internalSection, setInternalSection] = useState<StoreSection>('plans');
  const currentSection = activeSection ?? internalSection;
  const setCurrentSection = (sec: StoreSection) => {
    setInternalSection(sec);
    onSectionChange?.(sec);
  };
  const { 
    balance, 
    biscuitCatalog,
    biscuitInventory, 
    productionRate, 
    setSelectedPlanForDeposit, 
    feedTom,
    showToast 
  } = useGame();

  const handleBuyWithDeposit = (biscuit: BiscuitConfig) => {
    const biscuitPriceUsdt = PLAN_USDT_RATES[biscuit.id] ?? Math.max(1, Number((biscuit.cost / 200).toFixed(2)));
    setSelectedPlanForDeposit({
      id: biscuit.id,
      name: biscuit.name,
      boostPerHour: biscuit.productionBoost,
      costPoops: biscuit.cost,
      usdtAmount: biscuitPriceUsdt,
    });

    showToast(
      'Opening Deposit',
      `Deposit amount set to $${biscuitPriceUsdt.toFixed(2)} USDT for ${biscuit.name} (+${biscuit.productionBoost}/hr boost)!`,
      'info'
    );

    if (onNavigateToDeposit) {
      onNavigateToDeposit();
    }
  };

  const handleFeedOwned = (biscuit: BiscuitConfig) => {
    const success = feedTom(biscuit.id, 1);
    if (success) {
      showToast('Tom Fed!', `Gave 1x ${biscuit.name} to King Tom!`, 'reward');
      setTimeout(() => {
        adManager.triggerActionAd('feed_tom');
      }, 700);
    }
  };

  return (
    <div className="space-y-4 pb-20 select-none">
      {/* Market Section Switcher: Mining Plans vs Treasure Crates */}
      <div className="rounded-2xl bg-[#111827] border border-[#1F2937] p-1.5 flex items-center gap-1.5 shadow-lg">
        <button
          type="button"
          onClick={() => setCurrentSection('plans')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            currentSection === 'plans'
              ? 'bg-gradient-to-r from-[#F5B014] to-[#F59E0B] text-[#0B0E17] shadow-md'
              : 'text-[#9CA3AF] hover:text-white hover:bg-white/5'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Mining Plans</span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentSection('crates')}
          className={`relative flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            currentSection === 'crates'
              ? 'bg-gradient-to-r from-[#F5B014] via-[#FDE047] to-[#D97706] text-[#0B0E17] shadow-md'
              : 'text-amber-200 hover:text-[#FDE047] hover:bg-amber-500/10'
          }`}
        >
          <Gift className="w-3.5 h-3.5" />
          <span>Treasure Crates</span>
          {crateReadyCount > 0 && (
            <span
              className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center ${
                currentSection === 'crates'
                  ? 'bg-[#0B0E17] text-[#FDE047]'
                  : 'bg-[#F5B014] text-[#0B0E17]'
              }`}
            >
              {crateReadyCount}
            </span>
          )}
        </button>
      </div>

      {onNavigateToWorkshop && (
        <button
          type="button"
          onClick={onNavigateToWorkshop}
          className="w-full rounded-2xl bg-gradient-to-r from-[#231042] via-[#170D2E] to-[#1D1307] border border-[#F5B014]/45 p-3 flex items-center justify-between gap-2 shadow-md hover:border-[#F5B014]/75 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0 text-left">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F5B014] to-amber-600 text-slate-950 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-black text-white truncate">
                Tom’s Royal Workshop (Telegram Stars)
              </div>
              <div className="text-[10px] text-[#FDE047] truncate">
                Golden Biscuits, Royal Treasures, Upgrades &amp; Guild Membership
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#F5B014] shrink-0" />
        </button>
      )}

      {currentSection === 'crates' ? (
        <React.Suspense
          fallback={
            <div className="py-12 text-center text-xs font-bold text-amber-300 animate-pulse">
              Loading Treasure Crates...
            </div>
          }
        >
          <Crates
            embedded
            onNavigateToMissions={onNavigateToMissions}
            onNavigateToPayout={onNavigateToDeposit}
            autoOpenCrateId={autoOpenCrateId}
            onClearAutoOpen={onClearAutoOpen}
          />
        </React.Suspense>
      ) : (
        <>
          {/* Market Hero Banner */}
          <div className="rounded-3xl bg-[#111827] p-4 border border-[#1F2937] shadow-2xl relative overflow-hidden">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#F59E0B]">
                  <MarketEmblemSvg className="w-4 h-4" />
                  <span>SUPERTOM MARKET</span>
                </div>
                <h2 className="text-xl font-black text-[#F9FAFB] font-display mt-0.5">
                  Mining Plans &amp; Boosts
                </h2>
                <p className="text-xs text-[#9CA3AF] mt-1">
                  Upgrade King Tom&apos;s continuous hourly TomCoin mining speed or open Treasure Crates above!
                </p>
              </div>

              <div className="text-right shrink-0">
                <span className="text-[10px] uppercase font-bold text-[#9CA3AF]">Your Balance</span>
                <div className="text-lg font-black text-[#F59E0B] font-mono">
                  {formatNumber(balance)} 👑
                </div>
                <span className="inline-block text-[10px] text-[#34D399] font-bold font-mono px-2 py-0.5 rounded-full bg-[#10B981]/12 border border-[#10B981]/25">
                  {productionRate !== null ? `+${productionRate} / hr` : '-- / hr'}
                </span>
              </div>
            </div>

            {/* Showcase Tray Image */}
            <div className="mt-3 relative rounded-2xl overflow-hidden border border-[#1F2937] h-28 bg-[#080C14]">
              <img
                src="/assets/dashboard/biscuit_collection.jpg"
                alt="Royal Biscuit Collection"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#080C14] via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-2 left-3 flex items-center gap-2 text-[10px] font-bold text-[#9CA3AF] bg-[#080C14]/85 px-2.5 py-0.5 rounded-full border border-[#1F2937]">
                <span>Common +10/h</span> • <span>Silver +50/h</span> • <span>Gold +200/h</span> • <span>Diamond +1,000/h</span>
              </div>
            </div>

            {/* Feature status notice */}
            <div className="mt-3 p-2.5 rounded-2xl bg-[#080C14] border border-[#1F2937] text-[11px] text-[#9CA3AF] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0" />
              <span>
                Buying any plan automatically connects to the Deposit section. Your mining speed adjusts permanently once activated!
              </span>
            </div>
          </div>

      {/* Mining Plan Cards Grid (All Active Biscuits) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {biscuitCatalog.map((biscuit) => {
          const owned = biscuitInventory !== null ? (biscuitInventory[biscuit.id] ?? 0) : 0;
          const planUsdt = PLAN_USDT_RATES[biscuit.id] || Math.max(1, Number((biscuit.cost / 200).toFixed(1)));
          const isGoldTier = biscuit.id === 'gold' || planUsdt === 5;
          const isDiamondTier = biscuit.id === 'diamond' || planUsdt >= 10;
          const isPremiumTier = isGoldTier || isDiamondTier;

          return (
            <div
              key={biscuit.id}
              style={isPremiumTier ? { background: 'linear-gradient(145deg, #111E26 0%, #0D1B1E 100%)' } : undefined}
              className={`rounded-3xl p-4 border transition-all duration-200 flex flex-col justify-between shadow-xl hover:shadow-2xl relative overflow-hidden ${
                isDiamondTier
                  ? 'border-[#10B981]/40 hover:border-[#10B981]/60'
                  : isGoldTier
                  ? 'border-[#F59E0B]/40 hover:border-[#F59E0B]/60'
                  : 'bg-[#111827] border-[#1F2937] hover:border-[#334155]'
              }`}
            >
              {/* Top Row: Badge & Boost */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#080C14] border border-[#1F2937] text-[#F59E0B]">
                    {biscuit.badge}
                  </span>
                  <div className="flex items-center gap-1 text-xs font-mono font-bold text-[#34D399] bg-[#10B981]/12 px-2 py-0.5 rounded-full border border-[#10B981]/25">
                    <Zap className="w-3.5 h-3.5 text-[#34D399]" />
                    <span>+{biscuit.productionBoost}/hr Mining Speed</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 mt-3">
                  <div className="w-14 h-14 rounded-2xl bg-[#080C14] border border-[#1F2937] flex items-center justify-center shadow-lg shrink-0">
                    <BiscuitSvg
                      biscuitId={biscuit.id}
                      color={biscuit.color?.startsWith('#') ? biscuit.color : undefined}
                      size={46}
                    />
                  </div>

                  <div>
                    <h3 className="text-base font-extrabold text-[#F9FAFB] font-display">
                      {biscuit.name}
                    </h3>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-xs font-black text-[#F59E0B] font-mono">
                        ${planUsdt.toFixed(2)} USDT
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#9CA3AF] mt-2.5 leading-relaxed">
                  {biscuit.description}
                </p>

                {owned > 0 && (
                  <div className="mt-2 text-[11px] text-[#9CA3AF] flex items-center gap-1">
                    <Check className="w-3 h-3 text-[#34D399]" />
                    <span>In Bag: <strong className="text-[#F9FAFB]">{owned} ready to feed</strong></span>
                  </div>
                )}
              </div>

              {/* Action Buttons: Buy Biscuit (Wealth Emerald CTA) & Feed if Owned */}
              <div className="mt-4 pt-3 border-t border-[#1F2937] space-y-2">
                {/* Primary Button: Buy Biscuit (Wealth Emerald Gradient) */}
                <button
                  type="button"
                  onClick={() => handleBuyWithDeposit(biscuit)}
                  className="w-full py-2.5 px-3 rounded-xl font-black text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 transition-all bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 text-[#F9FAFB] shadow-[0_4px_16px_rgba(16,185,129,0.25)] cursor-pointer active:scale-95"
                >
                  <Zap className="w-3.5 h-3.5 text-[#F9FAFB] fill-[#F9FAFB]" />
                  <span>Buy Biscuit (${planUsdt.toFixed(2)} USDT)</span>
                  <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
                </button>

                {/* Feed King Tom */}
                {owned > 0 && (
                  <button
                    type="button"
                    onClick={() => handleFeedOwned(biscuit)}
                    className="w-full py-2 px-3 rounded-xl font-bold text-xs uppercase tracking-wide flex items-center justify-center gap-1 transition-all bg-[#10B981]/12 hover:bg-[#10B981]/20 text-[#34D399] border border-[#10B981]/25 cursor-pointer active:scale-95"
                  >
                    <Cookie className="w-3 h-3" />
                    <span>Feed King Tom (+{biscuit.productionBoost}/hr)</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
        </>
      )}
    </div>
  );
};
