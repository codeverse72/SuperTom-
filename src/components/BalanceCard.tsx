import React from 'react';
import { useGame } from '../context/GameContext';
import { formatNumber, tomToUsdt } from '../utils/probability';
import crownMascotImg from '../assets/dashboard/crown_3d.png';
import chestPurpleImg from '../assets/dashboard/chest_purple.png';
import { sound } from '../utils/sound';
import { adManager } from '../services/adManager';

interface BalanceCardProps {
  onNavigateToDeposit?: () => void;
}

export const BalanceCard: React.FC<BalanceCardProps> = ({ onNavigateToDeposit }) => {
  const { balance } = useGame();

  // If balance is set or default, format; if null fallback to reference '12,450'
  const displayBalance = balance !== null ? formatNumber(balance) : '12,450';
  const usdtEquivalent = balance !== null ? tomToUsdt(balance) : '0.0062';

  return (
    <div className="relative rounded-[26px] border border-[#1F2937] bg-[#111827] shadow-[0_12px_32px_-12px_rgba(4,7,13,0.85)]">
      <div className="relative overflow-hidden rounded-[25px] bg-[#111827] px-4 py-3 sm:py-3.5 flex items-center justify-between">
        {/* Subtle Bullion Gold ambient coin light */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_50%,rgba(245,158,11,0.08),transparent_60%)] pointer-events-none" />

        {/* Left: 3D Royal Crown / TomCoin Mascot */}
        <div className="relative shrink-0 w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center">
          <img
            src={crownMascotImg}
            alt="TomCoin Royal Crown"
            className="w-full h-full object-contain filter drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] drop-shadow-[0_0_12px_rgba(245,158,11,0.35)] select-none transition-transform hover:scale-105"
          />
        </div>

        {/* Center: "Your TomCoins" + Big Balance + Wealth Emerald Yield Pill & CTA */}
        <div className="flex-1 min-w-0 px-3 sm:px-4">
          <p className="text-xs sm:text-sm font-semibold text-[#9CA3AF] tracking-wide flex items-center gap-1">
            <span>Your TomCoins</span>
            <span className="text-xs">👑</span>
          </p>
          <p className="text-2xl sm:text-3xl font-black text-[#F9FAFB] tracking-tight leading-none my-1 font-display">
            {balance !== null ? formatNumber(balance) : '--'}
          </p>
          
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            {/* USDT Yield Pill (#34D399 on rgba(16, 185, 129, 0.12) + 1px rgba(16, 185, 129, 0.25)) */}
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#10B981]/12 border border-[#10B981]/25 text-[11px] sm:text-xs font-bold text-[#34D399]">
              <span className="w-3.5 h-3.5 rounded-full bg-[#10B981]/20 flex items-center justify-center text-[9px] text-[#34D399] font-black leading-none shrink-0">
                ₮
              </span>
              <span>
                {balance !== null ? `≈ ${tomToUsdt(balance)} USDT` : 'Balance unavailable'}
              </span>
            </div>

            {/* Quick Deposit CTA (Wealth Emerald Gradient) */}
            {onNavigateToDeposit && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  sound.playGoldDrop();
                  onNavigateToDeposit();
                }}
                className="py-0.5 px-2.5 rounded-full bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 active:scale-95 text-[#F9FAFB] font-black text-[10px] uppercase tracking-wider shadow-[0_4px_16px_rgba(16,185,129,0.25)] cursor-pointer flex items-center gap-1 shrink-0"
              >
                <span>+ Deposit</span>
                <span className="text-[8px] bg-[#080C14]/70 text-[#34D399] font-black px-1 rounded-xs">+30%</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: 3D Treasure Chest */}
        <div 
          onClick={() => {
            sound.playTap();
            adManager.triggerActionAd('chest_click');
          }}
          className="relative shrink-0 w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center cursor-pointer"
        >
          <img
            src={chestPurpleImg}
            alt="Treasure Chest"
            className="w-full h-full object-contain filter drop-shadow-[0_4px_14px_rgba(0,0,0,0.6)] hover:scale-105 active:scale-95 transition-transform select-none"
          />
        </div>
      </div>
    </div>
  );
};

