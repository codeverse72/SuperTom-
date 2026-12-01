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
    <div className="relative rounded-[26px] p-[1.5px] bg-gradient-to-r from-[#FFB800] via-[#FF8A00] to-[#A855F7] shadow-[0_0_26px_rgba(255,184,0,0.28)]">
      <div className="relative overflow-hidden rounded-[24px] bg-[#171426] px-4 py-3 sm:py-3.5 flex items-center justify-between">
        {/* Subtle Solar Gold ambient coin light */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_50%,rgba(255,184,0,0.14),transparent_60%)] pointer-events-none" />

        {/* Left: 3D Royal Crown / TomCoin Mascot */}
        <div className="relative shrink-0 w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center">
          <img
            src={crownMascotImg}
            alt="TomCoin Royal Crown"
            className="w-full h-full object-contain filter drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] drop-shadow-[0_0_14px_rgba(255,184,0,0.5)] select-none transition-transform hover:scale-105"
          />
        </div>

        {/* Center: "Your TomCoins" + Big Balance + Fresh Mint Cashout Value & Solar Gold Deposit Pill */}
        <div className="flex-1 min-w-0 px-3 sm:px-4">
          <p className="text-xs sm:text-sm font-semibold text-[#9E98B3] tracking-wide flex items-center gap-1">
            <span>Your TomCoins</span>
            <span className="text-xs">👑</span>
          </p>
          <p className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-none my-1 font-display">
            {balance !== null ? formatNumber(balance) : '--'}
          </p>
          
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            {/* Success / Cashout Pill (#22C55E Fresh Mint) */}
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/35 text-[11px] sm:text-xs font-bold text-[#22C55E]">
              <span className="w-3.5 h-3.5 rounded-full bg-[#22C55E]/25 flex items-center justify-center text-[9px] text-[#22C55E] font-black leading-none shrink-0">
                ₮
              </span>
              <span>
                {balance !== null ? `≈ ${tomToUsdt(balance)} USDT` : 'Balance unavailable'}
              </span>
            </div>

            {/* Quick Deposit Pill Button (#FFB800 -> #FF8A00) */}
            {onNavigateToDeposit && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  sound.playGoldDrop();
                  onNavigateToDeposit();
                }}
                className="py-0.5 px-2.5 rounded-full bg-gradient-to-r from-[#FFB800] to-[#FF8A00] hover:brightness-110 active:scale-95 text-[#0D0B14] font-black text-[10px] uppercase tracking-wider shadow-[0_0_12px_rgba(255,184,0,0.45)] cursor-pointer flex items-center gap-1 shrink-0"
              >
                <span>+ Deposit</span>
                <span className="text-[8px] bg-[#0D0B14] text-[#FFB800] font-black px-1 rounded-xs">+30%</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: 3D Glowing Purple Treasure Chest */}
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
            className="w-full h-full object-contain filter drop-shadow-[0_4px_14px_rgba(0,0,0,0.6)] drop-shadow-[0_0_14px_rgba(168,85,247,0.45)] hover:scale-105 active:scale-95 transition-transform select-none"
          />
        </div>
      </div>
    </div>
  );
};

