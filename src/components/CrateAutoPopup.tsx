import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Sparkles, Gift, ArrowRight } from 'lucide-react';
import { CrateOverviewDto } from '../services/types';
import { CrateChestArt, MuskCoinEmblem } from './CrateChestArt';

interface CrateAutoPopupProps {
  isOpen: boolean;
  overview: CrateOverviewDto | null;
  onDismiss: () => void;
  onOpenFreeCrate: () => void;
  onExploreCrates: () => void;
}

export const CrateAutoPopup: React.FC<CrateAutoPopupProps> = ({
  isOpen,
  overview,
  onDismiss,
  onOpenFreeCrate,
  onExploreCrates,
}) => {
  if (!isOpen || !overview) return null;

  const dailyCrate = overview.crates.find((c) => c.id === 'daily_starter');
  const otherPreviewCrates = overview.crates.filter((c) => c.id !== 'daily_starter').slice(0, 3);
  const isDailyAvailable = dailyCrate?.status === 'AVAILABLE';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06030C]/85 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 12 }}
          transition={{ duration: 0.25 }}
          className="relative w-full max-w-sm rounded-3xl overflow-hidden bg-gradient-to-b from-[#1D0F38] via-[#100820] to-[#080410] border border-[#F5B014]/50 shadow-[0_0_45px_rgba(245,176,20,0.3)] p-5 text-center space-y-4"
        >
          <div className="absolute inset-x-0 -top-12 h-36 bg-radial from-[#F5B014]/25 to-transparent blur-2xl pointer-events-none" />

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss crates popup"
            className="absolute top-3.5 right-3.5 z-20 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative z-10 space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5B014]/15 border border-[#F5B014]/40 text-[#FDE047] text-[10px] font-black uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              <span>Treasure Vault Ready</span>
            </div>

            <div className="flex flex-col items-center">
              <CrateChestArt variant="wooden" size="lg" />
              <h2 className="text-lg font-black text-white mt-1">
                {isDailyAvailable ? 'Free Daily Starter Crate!' : 'Ready Crates Waiting!'}
              </h2>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed px-2">
                {isDailyAvailable
                  ? 'Claim your free 24-hour chest for TOM Coins or a rare Musk Coin ($10.00 Ref)!'
                  : 'You have unlocked treasure chests ready to open right now.'}
              </p>
            </div>

            {/* Musk Coin Highlight Pill */}
            <div className="rounded-2xl bg-[#0A0515] border border-[#F5B014]/40 px-3 py-2 flex items-center justify-between gap-2 text-left">
              <div className="flex items-center gap-2.5">
                <MuskCoinEmblem size="sm" />
                <div>
                  <p className="text-xs font-extrabold text-[#FDE047]">Musk Coin ($10.00 Ref)</p>
                  <p className="text-[10px] text-emerald-300 font-semibold">
                    Free Withdrawals · 0.00 USDT Fee
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono font-black text-amber-300 shrink-0">
                {dailyCrate?.muskCoinProbabilityPct ?? 10}% Drop
              </span>
            </div>

            {/* Small Preview of Other Crates */}
            <div className="grid grid-cols-3 gap-2 pt-0.5">
              {otherPreviewCrates.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl bg-white/5 border border-purple-700/30 p-2 flex flex-col items-center gap-1"
                >
                  <CrateChestArt variant={c.themeVariant} size="xs" />
                  <span className="text-[10px] font-bold text-slate-200 truncate w-full">
                    {c.name.replace(' Crate', '')}
                  </span>
                </div>
              ))}
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={onOpenFreeCrate}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#F5B014] via-[#FDE047] to-[#F59E0B] text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
              >
                <Gift className="w-4 h-4" />
                <span>{isDailyAvailable ? 'OPEN FREE CRATE' : 'OPEN READY CRATE'}</span>
              </button>

              <button
                type="button"
                onClick={onExploreCrates}
                className="w-full py-2.5 rounded-xl bg-purple-900/50 hover:bg-purple-800/60 border border-purple-500/40 text-purple-100 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Explore All Crates</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
