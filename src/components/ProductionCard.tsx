import React from 'react';
import { ChevronRight } from 'lucide-react';
import { useGame } from '../context/GameContext';

interface ProductionCardProps {
  onOpenFeeding: () => void;
}

export const ProductionCard: React.FC<ProductionCardProps> = ({ onOpenFeeding }) => {
  const { productionRate, remainingMiningTimeMs, hourlyAdditionProgressPercent } = useGame();

  const displayRate = productionRate !== null ? `+${productionRate} / hr` : '-- / hr';

  const minutes = Math.floor(remainingMiningTimeMs / 60000);
  const seconds = Math.floor((remainingMiningTimeMs % 60000) / 1000);
  const formattedCountdown = `${minutes}m ${seconds.toString().padStart(2, '0')}s`;

  return (
    <div className="grid grid-cols-2 gap-3 w-full">
      {/* Left Card: TomCoin Rate */}
      <div 
        onClick={onOpenFeeding}
        className="relative rounded-[22px] p-[1px] bg-gradient-to-r from-[#A855F7]/70 via-[#A855F7]/40 to-[#2A2442] shadow-[0_0_16px_rgba(168,85,247,0.22)] cursor-pointer hover:scale-[1.02] active:scale-[0.98] transition-transform"
      >
        <div className="relative overflow-hidden rounded-[21px] bg-[#171426] p-3 flex flex-col justify-between h-full">
          <div className="flex items-center gap-2.5">
            {/* 3D Solar Gold Up Arrow */}
            <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-[#FFB800] to-[#FF8A00] p-0.5 shadow-[0_0_14px_rgba(255,184,0,0.45)] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5 text-[#0D0B14] stroke-[3.5]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" />
              </svg>
            </div>

            <div>
              <p className="text-[11px] sm:text-xs font-semibold text-[#9E98B3] leading-tight">
                TomCoin Rate
              </p>
              <p className="text-sm sm:text-base font-black text-white leading-tight mt-0.5">
                {displayRate}
              </p>
            </div>
          </div>

          {/* Hourly addition indicator & Electric Orchid Progress Bar */}
          <div className="mt-2 w-full">
            <div className="flex items-center justify-between text-[10px] font-bold leading-tight mb-1">
              <span className="text-[#9E98B3] font-normal">Adds in:</span>
              <span className="text-[#FFB800] font-mono tracking-tight">{formattedCountdown}</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#0D0B14] border border-[#2A2442] overflow-hidden p-[1px]">
              <div 
                className="h-full rounded-full bg-gradient-to-r from-[#A855F7] to-[#FFB800] shadow-[0_0_8px_#A855F7] transition-all duration-300 ease-out" 
                style={{ width: `${hourlyAdditionProgressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Right Card: Next Level */}
      <div 
        onClick={onOpenFeeding}
        className="relative rounded-[22px] p-[1px] bg-gradient-to-r from-[#A855F7]/70 via-[#A855F7]/40 to-[#2A2442] shadow-[0_0_16px_rgba(168,85,247,0.22)] cursor-pointer hover:scale-[1.02] active:scale-[0.98] transition-transform"
      >
        <div className="relative overflow-hidden rounded-[21px] bg-[#171426] p-3 flex items-center justify-between h-full">
          <div className="flex items-center gap-2.5">
            {/* 3D Golden Crown */}
            <div className="w-9 h-9 flex items-center justify-center shrink-0">
              <img
                src="/assets/dashboard/crown_3d.png"
                alt="Golden Crown"
                className="w-full h-full object-contain filter drop-shadow-[0_0_8px_rgba(255,184,0,0.6)]"
              />
            </div>

            <div>
              <p className="text-[11px] sm:text-xs font-semibold text-[#9E98B3] leading-tight">
                Next Level
              </p>
              <p className="text-xs sm:text-sm font-bold text-white leading-tight mt-0.5">
                <span className="font-normal text-[#9E98B3]">in </span>
                <span className="font-black text-white">1h 20m</span>
              </p>
            </div>
          </div>

          {/* Right Chevron > */}
          <ChevronRight className="w-5 h-5 text-[#9E98B3] shrink-0 stroke-[2.5]" />
        </div>
      </div>
    </div>
  );
};

