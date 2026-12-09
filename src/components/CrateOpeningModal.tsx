import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, CheckCircle2, AlertCircle, X, Copy, Check } from 'lucide-react';
import { CrateOpenResultDto, CrateTierDto } from '../services/types';
import { crateService } from '../services/crateService';
import { CrateChestArt, MuskCoinEmblem } from './CrateChestArt';
import { formatNumber } from '../utils/probability';
import { sound } from '../utils/sound';

interface CrateOpeningModalProps {
  crate: CrateTierDto | null;
  onClose: () => void;
  onCompleted: (result: CrateOpenResultDto) => void;
}

type OpeningStage = 'STAGE_1_VALIDATING' | 'STAGE_2_ANIMATING' | 'STAGE_3_REVEAL' | 'ERROR';

export const CrateOpeningModal: React.FC<CrateOpeningModalProps> = ({
  crate,
  onClose,
  onCompleted,
}) => {
  const [stage, setStage] = useState<OpeningStage>('STAGE_1_VALIDATING');
  const [result, setResult] = useState<CrateOpenResultDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const startedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!crate) {
      startedRef.current = null;
      return;
    }

    const requestKey = `${crate.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    startedRef.current = requestKey;
    setStage('STAGE_1_VALIDATING');
    setResult(null);
    setErrorMsg(null);

    let timerA: number | undefined;
    let timerB: number | undefined;

    (async () => {
      const res = await crateService.openCrate(crate.id, requestKey);
      if (startedRef.current !== requestKey) return;

      if (!res.success || !res.data) {
        setErrorMsg(res.error?.message || 'Unable to open this crate right now.');
        setStage('ERROR');
        return;
      }

      const outcome = res.data;
      setResult(outcome);
      setStage('STAGE_2_ANIMATING');
      sound.playGoldDrop();

      // Stage 2: Smooth shake + lid opening -> Stage 3/4: Reveal server-selected reward
      timerA = window.setTimeout(() => {
        if (startedRef.current !== requestKey) return;
        setStage('STAGE_3_REVEAL');
        sound.playReward();
        if (window.Telegram?.WebApp?.HapticFeedback) {
          window.Telegram.WebApp.HapticFeedback.notificationOccurred(
            outcome.rewardType === 'MUSK_COIN' ? 'success' : 'warning'
          );
        }
        onCompleted(outcome);
      }, 1500);
    })();

    return () => {
      if (timerA) window.clearTimeout(timerA);
      if (timerB) window.clearTimeout(timerB);
    };
  }, [crate?.id]);

  if (!crate) return null;

  const isMuskWin = result?.rewardType === 'MUSK_COIN';

  const handleCopyRef = () => {
    if (!result?.transactionRef) return;
    navigator.clipboard?.writeText(result.transactionRef);
    setCopiedRef(true);
    window.setTimeout(() => setCopiedRef(false), 1800);
  };

  return (
    <div
      data-blocking-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#06030C]/90 backdrop-blur-md"
    >
      <div className="relative w-full max-w-sm rounded-3xl overflow-hidden bg-gradient-to-b from-[#1A0D33] via-[#0E071B] to-[#080410] border border-[#F5B014]/45 shadow-[0_0_50px_rgba(245,176,20,0.25)] p-5 text-center">
        {/* Ambient top glow */}
        <div
          className={`absolute inset-x-0 -top-16 h-44 blur-3xl pointer-events-none ${
            isMuskWin
              ? 'bg-gradient-to-b from-[#FDE047]/40 via-[#F59E0B]/20 to-transparent'
              : 'bg-gradient-to-b from-purple-500/30 via-amber-500/10 to-transparent'
          }`}
        />

        {(stage === 'ERROR' || stage === 'STAGE_3_REVEAL') && (
          <button
            onClick={onClose}
            aria-label="Close crate opening dialog"
            className="absolute top-3.5 right-3.5 z-20 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="relative z-10 space-y-4">
          <div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F5B014]/15 border border-[#F5B014]/40 text-[10px] font-black uppercase tracking-wider text-[#FDE047]">
              <Sparkles className="w-3 h-3" />
              {crate.name}
            </span>
          </div>

          <AnimatePresence mode="wait">
            {stage === 'STAGE_1_VALIDATING' && (
              <motion.div
                key="validating"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="py-6 space-y-4 flex flex-col items-center"
              >
                <div className="animate-pulse">
                  <CrateChestArt variant={crate.themeVariant} size="lg" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-white">Verifying Crate Eligibility...</p>
                  <p className="text-xs text-slate-400">
                    Securing cryptographic roll from SuperTom server
                  </p>
                </div>
                <div className="w-40 h-1.5 rounded-full bg-purple-950 overflow-hidden">
                  <div className="h-full w-2/3 bg-gradient-to-r from-amber-500 to-yellow-300 animate-pulse rounded-full" />
                </div>
              </motion.div>
            )}

            {stage === 'STAGE_2_ANIMATING' && (
              <motion.div
                key="animating"
                initial={{ scale: 0.95 }}
                animate={{
                  scale: [1, 1.05, 0.98, 1.08],
                  rotate: [0, -3, 3, -2, 2, 0],
                }}
                transition={{ duration: 1.35, ease: 'easeInOut' }}
                className="py-6 space-y-4 flex flex-col items-center"
              >
                <div className="relative">
                  <div className="absolute inset-0 bg-[#F5B014]/35 blur-2xl rounded-full animate-pulse" />
                  <CrateChestArt variant={crate.themeVariant} isOpen size="lg" />
                </div>
                <p className="text-sm font-black tracking-wide text-[#FDE047] uppercase animate-pulse">
                  Unlocking Treasure...
                </p>
              </motion.div>
            )}

            {stage === 'STAGE_3_REVEAL' && result && (
              <motion.div
                key="reveal"
                initial={{ opacity: 0, scale: 0.85, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="space-y-4"
              >
                {isMuskWin ? (
                  <div className="relative py-2 flex flex-col items-center">
                    <div className="absolute inset-0 bg-radial from-[#FDE047]/35 via-[#F59E0B]/10 to-transparent blur-2xl pointer-events-none" />
                    <motion.div
                      animate={{ scale: [1, 1.06, 1], rotate: [0, 3, -3, 0] }}
                      transition={{ duration: 2.2, repeat: Infinity }}
                    >
                      <MuskCoinEmblem size="lg" />
                    </motion.div>
                    <p className="mt-3 text-[11px] font-black uppercase tracking-widest text-[#FDE047]">
                      LEGENDARY MUSK COIN UNLOCKED!
                    </p>
                    <h3 className="text-2xl font-black text-white mt-0.5">{result.rewardLabel}</h3>
                    <div className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold">
                      <span>Reference Value: ${result.muskCoinRefUsd.toFixed(2)} USDT</span>
                    </div>
                  </div>
                ) : (
                  <div className="py-2 flex flex-col items-center">
                    <CrateChestArt variant={crate.themeVariant} isOpen size="md" />
                    <p className="mt-2 text-[11px] font-black uppercase tracking-widest text-amber-300">
                      Crate Reward Credited!
                    </p>
                    <h3 className="text-2xl font-black text-[#FDE047] mt-0.5">
                      +{formatNumber(result.amountPoops)} TOM Coins
                    </h3>
                  </div>
                )}

                {/* Receipt Summary */}
                <div className="rounded-2xl bg-[#090412] border border-purple-800/60 p-3.5 text-left space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Reward Won</span>
                    <span className="font-bold text-white">{result.rewardLabel}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Drop Odds</span>
                    <span className="font-mono font-bold text-amber-300">{result.probabilityUsed}%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Updated TOM Balance</span>
                    <span className="font-mono font-bold text-emerald-300">
                      {formatNumber(result.updatedTomBalance)} TOM
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Updated Musk Balance</span>
                    <span className="font-mono font-bold text-[#FDE047]">
                      {result.updatedMuskBalance.toFixed(2)} MUSK
                    </span>
                  </div>
                  <div className="pt-2 border-t border-purple-900/50 flex items-center justify-between gap-2">
                    <span className="text-slate-400 shrink-0">Tx Ref</span>
                    <button
                      type="button"
                      onClick={handleCopyRef}
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-purple-300 hover:text-white truncate cursor-pointer"
                    >
                      <span className="truncate">{result.transactionRef}</span>
                      {copiedRef ? <Check className="w-3 h-3 text-emerald-400 shrink-0" /> : <Copy className="w-3 h-3 shrink-0" />}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#F5B014] via-[#FDE047] to-[#F59E0B] text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Continue</span>
                </button>
              </motion.div>
            )}

            {stage === 'ERROR' && (
              <motion.div
                key="error"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="py-5 space-y-4 flex flex-col items-center"
              >
                <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-400">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-white">Could Not Open Crate</p>
                  <p className="text-xs text-rose-300 leading-relaxed">{errorMsg}</p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer"
                >
                  Close
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
