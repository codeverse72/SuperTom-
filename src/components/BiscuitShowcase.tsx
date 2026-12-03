import React, { useState } from 'react';
import { useGame } from '../context/GameContext';
import { BiscuitSvg } from './BiscuitSvg';
import { BiscuitConfig } from '../config/gameConfig';
import { Cookie, Sparkles, Plus, Zap, ArrowRight, Heart } from 'lucide-react';
import { sound } from '../utils/sound';

interface BiscuitShowcaseProps {
  onOpenStore?: () => void;
  onOpenFeedingModal?: () => void;
}

export const BiscuitShowcase: React.FC<BiscuitShowcaseProps> = ({
  onOpenStore,
  onOpenFeedingModal,
}) => {
  const { biscuitCatalog, biscuitInventory, feedTom, showToast } = useGame();
  const [feedingId, setFeedingId] = useState<string | null>(null);

  // Compute total biscuits owned
  const totalBiscuitsOwned = biscuitCatalog.reduce((sum, b) => {
    return sum + (biscuitInventory?.[b.id] || 0);
  }, 0);

  const handleBiscuitClick = (biscuit: BiscuitConfig) => {
    sound.playTap();
    const count = biscuitInventory?.[biscuit.id] || 0;

    if (count > 0) {
      // Instant 1-tap feed
      setFeedingId(biscuit.id);
      sound.playMunch();
      const success = feedTom(biscuit.id, 1);
      if (success) {
        showToast(
          'Nom Nom Nom! 😻',
          `Fed King Tom 1x ${biscuit.name}! Mining speed boosted by +${biscuit.productionBoost}/hr 🚀`,
          'reward'
        );
      }
      setTimeout(() => setFeedingId(null), 800);
    } else {
      // Prompt user to obtain from store
      if (onOpenStore) {
        onOpenStore();
      } else if (onOpenFeedingModal) {
        onOpenFeedingModal();
      }
    }
  };

  return (
    <div className="w-full rounded-3xl p-3.5 border border-[#1F2937] shadow-xl relative overflow-hidden bg-[#111827] select-none">
      {/* Ambient Neon Glow */}
      <div className="absolute -top-12 -right-12 w-32 h-32 bg-[#F59E0B]/8 rounded-full blur-2xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 w-28 h-28 bg-[#10B981]/8 rounded-full blur-2xl pointer-events-none" />

      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 mb-3 px-1">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-[#1E293B] border border-[#334155] p-0.5 flex items-center justify-center shrink-0">
            <Cookie className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-black text-[#F9FAFB] font-display tracking-wide uppercase">
                King Tom's Royal Treat Tray
              </h3>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-[#10B981]/12 border border-[#10B981]/25 text-[#34D399] font-bold">
                Live
              </span>
            </div>
            <p className="text-[10px] text-[#9CA3AF] leading-none mt-0.5">
              Tap any owned biscuit to feed & boost mining speed
            </p>
          </div>
        </div>

        {/* Total Owned Counter */}
        <div className="shrink-0 text-right">
          <span className="text-[9px] uppercase font-bold text-[#9CA3AF] block">Total Treats</span>
          <span className="text-xs font-black font-mono text-[#F59E0B] bg-[#080C14] px-2 py-0.5 rounded-lg border border-[#1F2937]">
            {totalBiscuitsOwned} in Bag
          </span>
        </div>
      </div>

      {/* Biscuits Horizontal Showcase Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {biscuitCatalog.map((biscuit) => {
          const count = biscuitInventory?.[biscuit.id] || 0;
          const isOwned = count > 0;
          const isCurrentlyFeeding = feedingId === biscuit.id;

          return (
            <div
              key={biscuit.id}
              onClick={() => handleBiscuitClick(biscuit)}
              className={`relative rounded-2xl p-2.5 border transition-all duration-200 flex flex-col justify-between cursor-pointer active:scale-95 group overflow-hidden ${
                isOwned
                  ? 'bg-[#1E293B]/60 border-[#10B981]/40 hover:border-[#10B981]'
                  : 'bg-[#080C14] border-[#1F2937] hover:border-[#334155] opacity-85 hover:opacity-100'
              }`}
            >
              {/* Top Row: Quantity Badge & Boost Rate */}
              <div className="flex items-center justify-between mb-1">
                <span
                  className={`text-[10px] font-mono font-black px-1.5 py-0.5 rounded-md flex items-center gap-1 ${
                    isOwned
                      ? 'bg-[#F59E0B] text-[#080C14] shadow-sm'
                      : 'bg-[#111827] text-[#9CA3AF] border border-[#1F2937]'
                  }`}
                >
                  {isOwned ? `x${count}` : '0'}
                </span>

                <span className="text-[9px] font-mono font-bold text-[#34D399] bg-[#10B981]/12 px-1 py-0.2 rounded border border-[#10B981]/25">
                  +{biscuit.productionBoost}/h
                </span>
              </div>

              {/* Center SVG Biscuit Image (Pixel-perfect & Scaled) */}
              <div className="py-1 flex items-center justify-center relative">
                <div className={`transition-transform duration-200 ${isCurrentlyFeeding ? 'scale-125 animate-bounce' : 'group-hover:scale-105'}`}>
                  <BiscuitSvg
                    biscuitId={biscuit.id}
                    color={biscuit.color?.startsWith('#') ? biscuit.color : undefined}
                    size={46}
                  />
                </div>

                {isCurrentlyFeeding && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <Heart className="w-5 h-5 text-[#10B981] fill-[#10B981] animate-ping" />
                  </div>
                )}
              </div>

              {/* Bottom Label & Action Hint */}
              <div className="mt-1 text-center">
                <p className="text-[11px] font-black text-[#F9FAFB] truncate leading-tight">
                  {biscuit.name}
                </p>
                <div className="mt-1">
                  {isOwned ? (
                    <span className="inline-block text-[9px] font-black uppercase tracking-wider text-[#34D399] bg-[#10B981]/12 border border-[#10B981]/25 px-2 py-0.5 rounded-md group-hover:bg-[#10B981] group-hover:text-[#F9FAFB] transition-colors">
                      Tap to Feed
                    </span>
                  ) : (
                    <span className="inline-block text-[9px] font-bold uppercase tracking-wider text-[#9CA3AF] bg-[#111827] px-1.5 py-0.5 rounded-md border border-[#1F2937] group-hover:text-[#F9FAFB]">
                      Get Treat +
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

