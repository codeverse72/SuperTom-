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
    <div className="grid grid-cols-2 gap-2.5 w-full">
      {/* Left Card: TomCoin Rate */}
      <div 
        onClick={onOpenFeeding}
        className="relative rounded-[20px] border border-[#1F2937] bg-[#141926] shadow-lg cursor-pointer hover:border-[#334155] hover:scale-[1.01] active:scale-[0.98] transition-all"
      >
        <div className="relative overflow-hidden rounded-[19px] bg-[#141926] px-2.5 py-2.5 flex flex-col justify-between h-full">
          <div className="flex items-center gap-2">
            {/* Mining Speed Badge Icon */}
            <div className="w-8 h-8 rounded-xl bg-[#10B981]/12 border border-[#10B981]/25 flex items-center justify-center shrink-0">
              <svg className="w-4.5 h-4.5 text-[#34D399] stroke-[3]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" />
              </svg>
            </div>

            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#9CA3AF] leading-tight truncate">
                TomCoin Rate
              </p>
              <p className="text-sm font-black text-[#34D399] leading-tight mt-0.5 truncate">
                {displayRate}
              </p>
            </div>
          </div>

          {/* Hourly addition indicator & Emerald Progress Bar */}
          <div className="mt-2 w-full">
            <div className="flex items-center justify-between text-[10px] font-bold leading-tight mb-1">
              <span className="text-[#9CA3AF] font-normal">Adds in:</span>
              <span className="text-[#F5B014] font-mono tracking-tight">{formattedCountdown}</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#0B0E17] border border-[#1F2937] overflow-hidden p-[1px]">
              <div 
                className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#34D399] transition-all duration-300 ease-out" 
                style={{ width: `${hourlyAdditionProgressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Right Card: Next Level */}
      <div 
        onClick={onOpenFeeding}
        className="relative rounded-[20px] border border-[#1F2937] bg-[#141926] shadow-lg cursor-pointer hover:border-[#334155] hover:scale-[1.01] active:scale-[0.98] transition-all"
      >
        <div className="relative overflow-hidden rounded-[19px] bg-[#141926] px-2.5 py-2.5 flex items-center justify-between h-full">
          <div className="flex items-center gap-2 min-w-0">
            {/* 3D Golden Crown */}
            <div className="w-8 h-8 flex items-center justify-center shrink-0">
              <img
                src="/assets/dashboard/crown_3d.png"
                alt="Golden Crown"
                className="w-full h-full object-contain filter drop-shadow-[0_0_8px_rgba(245,176,20,0.4)]"
              />
            </div>

            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#9CA3AF] leading-tight truncate">
                Next Level
              </p>
              <p className="text-xs sm:text-sm font-bold text-[#F9FAFB] leading-tight mt-0.5 truncate">
                <span className="font-normal text-[#9CA3AF]">in </span>
                <span className="font-black text-[#F5B014]">1h 20m</span>
              </p>
            </div>
          </div>

          {/* Right Chevron > */}
          <ChevronRight className="w-4.5 h-4.5 text-[#9CA3AF] shrink-0 stroke-[2.5]" />
        </div>
      </div>
    </div>
  );
};

