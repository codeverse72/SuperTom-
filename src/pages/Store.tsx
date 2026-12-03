import React from 'react';
import { 
  ShoppingBag, 
  Sparkles, 
  Cookie, 
  ArrowRight, 
  ShieldCheck, 
  Zap, 
  Check 
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { BISCUIT_CONFIGS, BiscuitConfig } from '../config/gameConfig';
import { formatNumber } from '../utils/probability';
import { BiscuitSvg } from '../components/BiscuitSvg';
import { adManager } from '../services/adManager';

interface StoreProps {
  onNavigateToDeposit?: () => void;
}

export const PLAN_USDT_RATES: Record<string, number> = {
  common: 1.0,
  silver: 2.5,
  gold: 5.0,
  diamond: 10.0,
};

export const Store: React.FC<StoreProps> = ({ onNavigateToDeposit }) => {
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
      {/* Store Header Banner */}
      <div className="rounded-3xl bg-[#111827] p-4 border border-[#1F2937] shadow-2xl relative overflow-hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#F59E0B]">
              <ShoppingBag className="w-4 h-4" />
              <span>ROYAL MINING BAKERY</span>
            </div>
            <h2 className="text-xl font-black text-[#F9FAFB] font-display mt-0.5">
              Mining Speed Plans
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Buy a plan to boost King Tom's continuous hourly TomCoin mining speed!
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
    </div>
  );
};
