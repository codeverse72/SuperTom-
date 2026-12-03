import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { X, Sparkles, Trophy, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { useGame } from '../context/GameContext';
import { SPIN_REWARDS, SpinRewardConfig } from '../config/gameConfig';
import { sound } from '../utils/sound';
import { SpinClaimResultDto } from '../services/types';
import { adManager } from '../services/adManager';

const SPIN_CRUISE_DEG_PER_SEC = 1080; // Crisp 3 rotations/sec instant spin
const MIN_FREE_SPIN_MS = 350; // Brief minimum spin even on ultra-fast network responses
const SPIN_WATCHDOG_MS = 24000; // Hard upper safety bound (matches 22s claim timeout) so wheel never spins indefinitely

export const SpinWheelModal: React.FC = () => {
  const { 
    isWheelOpen, 
    setIsWheelOpen, 
    performSpin, 
    refreshSpinStatus,
    isSpinReady, 
    remainingSpinTimeMs 
  } = useGame();

  const [isSpinning, setIsSpinning] = useState(false);
  const [wonReward, setWonReward] = useState<SpinRewardConfig | null>(null);
  const [wonClaimData, setWonClaimData] = useState<SpinClaimResultDto | null>(null);
  const [showRewardModal, setShowRewardModal] = useState(false);
  const [spinError, setSpinError] = useState<string | null>(null);
  const [isWaitingServer, setIsWaitingServer] = useState(false);

  const numSectors = SPIN_REWARDS.length;
  const sectorAngle = 360 / numSectors;

  const wheelRef = useRef<HTMLDivElement | null>(null);
  const currentRotationRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);
  const watchdogRef = useRef<number | null>(null);
  const slowHintRef = useRef<number | null>(null);
  const spinRunIdRef = useRef(0);
  const lastSectorRef = useRef(-1);
  const lastTickSoundRef = useRef(0);

  const stopWheelAnimation = useCallback(() => {
    spinRunIdRef.current += 1;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
    if (slowHintRef.current !== null) {
      window.clearTimeout(slowHintRef.current);
      slowHintRef.current = null;
    }
    setIsWaitingServer(false);
  }, []);

  useEffect(() => {
    if (isWheelOpen) {
      refreshSpinStatus();
    } else {
      stopWheelAnimation();
      setIsSpinning(false);
    }
  }, [isWheelOpen, refreshSpinStatus, stopWheelAnimation]);

  useEffect(() => {
    return () => stopWheelAnimation();
  }, [stopWheelAnimation]);

  const applyWheelRotation = useCallback((angle: number) => {
    currentRotationRef.current = angle;
    if (wheelRef.current) {
      wheelRef.current.style.transform = `rotate3d(0, 0, 1, ${angle}deg)`;
    }

    const sectorIdx = Math.floor(angle / sectorAngle);
    if (sectorIdx !== lastSectorRef.current) {
      lastSectorRef.current = sectorIdx;
      const now = performance.now();
      if (now - lastTickSoundRef.current >= 55) {
        lastTickSoundRef.current = now;
        sound.playWheelTick();
      }
    }
  }, [sectorAngle]);

  const formatCountdown = (ms: number) => {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleStartSpin = async () => {
    if (isSpinning) return;
    setSpinError(null);

    if (!isSpinReady) {
      setSpinError(`Free spin locked. Next spin ready in ${formatCountdown(remainingSpinTimeMs)}`);
      return;
    }

    stopWheelAnimation();
    const runId = spinRunIdRef.current;
    sound.playTap();
    setIsSpinning(true);
    setWonReward(null);
    setWonClaimData(null);

    const spinStartPerf = performance.now();
    let lastFramePerf = spinStartPerf;

    // Deceleration phase target state (populated as soon as backend responds)
    let landingState: {
      startTime: number;
      startAngle: number;
      remainingAngle: number;
      durationMs: number;
      reward: SpinRewardConfig;
      claimData: SpinClaimResultDto;
    } | null = null;

    // Show calm server status notice if network response takes > 3.5s
    slowHintRef.current = window.setTimeout(() => {
      if (spinRunIdRef.current === runId && landingState === null) {
        setIsWaitingServer(true);
      }
    }, 3500);

    // Hard safety watchdog: stops wheel cleanly if server hangs so it NEVER spins forever
    watchdogRef.current = window.setTimeout(() => {
      if (spinRunIdRef.current !== runId || landingState !== null) return;
      stopWheelAnimation();
      setIsSpinning(false);
      setSpinError('Server took too long to respond. Please tap Spin Now again.');
      refreshSpinStatus();
    }, SPIN_WATCHDOG_MS);

    // 1. Start wheel animation IMMEDIATELY at 0ms (never wait for API round-trip!)
    const step = (now: number) => {
      if (spinRunIdRef.current !== runId) return;
      const rawDt = (now - lastFramePerf) / 1000;
      const dtSec = Number.isFinite(rawDt) ? Math.min(0.05, Math.max(0, rawDt)) : 0.016;
      lastFramePerf = now;

      if (!landingState) {
        // Phase 1: Quick ramp-up (150ms) into smooth cruising rotation while waiting for API
        const elapsed = Math.max(0, now - spinStartPerf);
        const speedFactor = Math.min(1, elapsed / 150);
        const easedRamp = speedFactor * (2 - speedFactor);
        const nextAngle = currentRotationRef.current + SPIN_CRUISE_DEG_PER_SEC * easedRamp * dtSec;
        applyWheelRotation(nextAngle);
        rafIdRef.current = requestAnimationFrame(step);
        return;
      }

      // Phase 2: Seamless C1-continuous cubic ease-out onto the exact winning sector
      const elapsedLanding = now - landingState.startTime;
      const safeDuration = Number.isFinite(landingState.durationMs) && landingState.durationMs > 0
        ? landingState.durationMs
        : 1200;
      const rawT = elapsedLanding / safeDuration;
      const t = Number.isFinite(rawT) ? Math.min(1, Math.max(0, rawT)) : 1;
      const easedOut = 1 - Math.pow(1 - t, 3);
      const nextAngle = landingState.startAngle + landingState.remainingAngle * easedOut;
      applyWheelRotation(nextAngle);

      if (t < 1) {
        rafIdRef.current = requestAnimationFrame(step);
      } else {
        rafIdRef.current = null;
        if (watchdogRef.current !== null) {
          window.clearTimeout(watchdogRef.current);
          watchdogRef.current = null;
        }
        if (slowHintRef.current !== null) {
          window.clearTimeout(slowHintRef.current);
          slowHintRef.current = null;
        }
        setIsWaitingServer(false);
        setIsSpinning(false);
        setWonReward(landingState.reward);
        setWonClaimData(landingState.claimData);
        setShowRewardModal(true);

        if (landingState.claimData.amount && landingState.claimData.amount > 0) {
          sound.playWin();
          try {
            confetti({
              particleCount: 90,
              spread: 75,
              origin: { y: 0.6 },
              colors: ['#FFB800', '#FF8A00', '#A855F7', '#22C55E', '#3b82f6'],
            });
          } catch {
            // ignore
          }
        } else {
          sound.playTap();
        }
      }
    };

    rafIdRef.current = requestAnimationFrame(step);

    // 2. Fetch authoritative spin outcome in parallel while wheel is already spinning
    try {
      const result = await performSpin();

      if (spinRunIdRef.current !== runId) {
        return; // Aborted or timed out already
      }

      if (watchdogRef.current !== null) {
        window.clearTimeout(watchdogRef.current);
        watchdogRef.current = null;
      }
      if (slowHintRef.current !== null) {
        window.clearTimeout(slowHintRef.current);
        slowHintRef.current = null;
      }
      setIsWaitingServer(false);

      if (!result.success || !result.reward || result.rewardIndex === undefined || !result.claimData) {
        stopWheelAnimation();
        setIsSpinning(false);
        setSpinError(result.error || 'Free spin not ready or claim failed.');
        refreshSpinStatus();
        return;
      }

      // Ensure at least a crisp brief cruise before locking landing angle if network returned ultra-fast
      const elapsedSinceClick = performance.now() - spinStartPerf;
      if (elapsedSinceClick < MIN_FREE_SPIN_MS) {
        await new Promise((resolve) => setTimeout(resolve, MIN_FREE_SPIN_MS - elapsedSinceClick));
      }

      if (spinRunIdRef.current !== runId) return;

      const { reward, rewardIndex, claimData } = result;
      // 1 to 2 smooth revolutions remaining (480° - 840°) -> ~1.3s to 2.2s smooth deceleration
      const safeIndex = Number.isInteger(rewardIndex) && rewardIndex >= 0 && rewardIndex < numSectors ? rewardIndex : 0;
      const startAngle = Number.isFinite(currentRotationRef.current) ? currentRotationRef.current : 0;

      // Align winning sector center under 12 o'clock pointer with C1 velocity continuity
      const sectorCenter = safeIndex * sectorAngle + sectorAngle / 2;
      const randomJitter = (Math.random() - 0.5) * (sectorAngle * 0.35);
      const desiredMod = ((360 - sectorCenter + randomJitter) % 360 + 360) % 360;
      const curMod = ((startAngle % 360) + 360) % 360;
      const deltaToAlign = (desiredMod - curMod + 360) % 360;

      const extraTurns = deltaToAlign < 120 ? 2 * 360 : 360;
      const remainingAngle = extraTurns + deltaToAlign;
      const durationMs = Math.max(800, Math.round((3 * remainingAngle / SPIN_CRUISE_DEG_PER_SEC) * 1000));

      landingState = {
        startTime: performance.now(),
        startAngle,
        remainingAngle,
        durationMs,
        reward,
        claimData,
      };
    } catch {
      if (spinRunIdRef.current === runId) {
        stopWheelAnimation();
        setIsSpinning(false);
        setSpinError('Network error while spinning. Please try again.');
        refreshSpinStatus();
      }
    }
  };

  const handleCloseRewardModal = () => {
    setShowRewardModal(false);
    setIsWheelOpen(false);
    setWonReward(null);
    setWonClaimData(null);
    setSpinError(null);
    // Frequently check and trigger interstitial ad after wheel spin
    setTimeout(() => {
      adManager.triggerActionAd('spin_wheel');
    }, 500);
  };

  if (!isWheelOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-[#080C14]/88 backdrop-blur-lg animate-in fade-in duration-200">
      <div className="relative w-full max-w-sm rounded-3xl bg-[#111827] p-5 border border-[#1F2937] shadow-2xl flex flex-col items-center">
        {/* Top Close Button */}
        <button
          onClick={() => {
            if (!isSpinning) {
              setSpinError(null);
              setIsWheelOpen(false);
            }
          }}
          disabled={isSpinning}
          className="absolute top-4 right-4 p-1.5 rounded-full text-[#9CA3AF] hover:text-[#F9FAFB] bg-[#1E293B] border border-[#334155] transition-colors disabled:opacity-40"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Title */}
        <div className="text-center mb-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F59E0B]/12 border border-[#F59E0B]/30 text-[#F59E0B] text-xs font-bold mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>LUCKY REWARD WHEEL</span>
          </div>
          <h2 className="text-lg font-black text-[#F9FAFB] font-display tracking-tight">
            Spin King Tom’s Wheel
          </h2>
          <p className="text-[11px] text-[#9CA3AF]">
            Win up to 1,000 TomCoins!
          </p>
        </div>

        {/* Wheel Container with Top Pointer */}
        <div className="relative w-72 h-72 my-2 flex items-center justify-center select-none">
          {/* Outer Subtle Glow Ring */}
          <div className="absolute inset-0 rounded-full border-4 border-[#1F2937] shadow-[0_0_28px_rgba(16,185,129,0.18)] pointer-events-none" />

          {/* Golden Pointer at 12 o'clock pointing downward */}
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none">
            <div className="w-5 h-7 bg-gradient-to-b from-amber-300 via-yellow-400 to-amber-600 rounded-t-sm shadow-xl border border-yellow-200 clip-pointer"
                 style={{ clipPath: 'polygon(50% 100%, 0 0, 100% 0)' }} />
            <div className="w-2.5 h-2.5 rounded-full bg-yellow-200 -mt-7 shadow-sm border border-amber-500" />
          </div>

          {/* GPU-Accelerated Rotating Wheel */}
          <div
            ref={wheelRef}
            style={{
              transform: `rotate3d(0, 0, 1, ${currentRotationRef.current}deg)`,
              willChange: 'transform',
            }}
            className="w-full h-full rounded-full overflow-hidden shadow-2xl relative border-2 border-[#334155] bg-[#080C14]"
          >
            <svg viewBox="0 0 300 300" className="w-full h-full">
              {SPIN_REWARDS.map((reward, i) => {
                const angle = 360 / numSectors;
                const startAngle = i * angle;
                const endAngle = (i + 1) * angle;

                const r = 146;
                const cx = 150;
                const cy = 150;
                const rad = (deg: number) => (deg - 90) * (Math.PI / 180);

                const x1 = cx + r * Math.cos(rad(startAngle));
                const y1 = cy + r * Math.sin(rad(startAngle));
                const x2 = cx + r * Math.cos(rad(endAngle));
                const y2 = cy + r * Math.sin(rad(endAngle));

                const pathData = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
                const midAngle = startAngle + angle / 2;

                return (
                  <g key={reward.id}>
                    <path
                      d={pathData}
                      fill={reward.color}
                      stroke="#fbbf24"
                      strokeWidth="1.5"
                      opacity="0.95"
                    />
                    <g transform={`rotate(${midAngle}, 150, 150)`}>
                      <text
                        x="150"
                        y="46"
                        fill={reward.textColor}
                        stroke="rgba(0,0,0,0.45)"
                        strokeWidth="2.5"
                        paintOrder="stroke"
                        fontSize="11"
                        fontWeight="800"
                        fontFamily="Outfit, sans-serif"
                        textAnchor="middle"
                      >
                        {reward.label}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* Center golden hub button */}
              <circle cx="150" cy="150" r="28" fill="#ca8a04" stroke="#fef08a" strokeWidth="3" />
              <circle cx="150" cy="150" r="20" fill="#422006" />
              <text x="150" y="154" fill="#fef08a" fontSize="13" fontWeight="900" textAnchor="middle">
                TOM
              </text>
            </svg>
          </div>
        </div>

        {/* Spin Error Banner */}
        {spinError && (
          <div className="w-full mt-2 p-2 rounded-xl bg-rose-950/80 border border-rose-500/40 text-xs text-rose-300 flex items-center gap-1.5 animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="text-[11px] font-semibold">{spinError}</span>
          </div>
        )}

        {/* Action Button */}
        <div className="w-full mt-3">
          <button
            onClick={handleStartSpin}
            disabled={isSpinning || !isSpinReady}
            className={`w-full py-3 rounded-2xl font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-xl transition-all ${
              isSpinning
                ? 'bg-[#1E293B] text-[#9CA3AF] cursor-not-allowed border border-[#334155]'
                : !isSpinReady
                ? 'bg-[#080C14] text-[#F59E0B]/80 border border-[#1F2937] cursor-not-allowed'
                : 'bg-gradient-to-r from-[#10B981] to-[#059669] text-[#F9FAFB] shadow-[0_4px_16px_rgba(16,185,129,0.25)] cursor-pointer'
            }`}
          >
            {isSpinning ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin" />
                <span>SPINNING WHEEL...</span>
              </>
            ) : !isSpinReady ? (
              <>
                <Clock className="w-4 h-4 text-[#F59E0B]" />
                <span>FREE SPIN IN {formatCountdown(remainingSpinTimeMs)}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-[#F9FAFB]" />
                <span>SPIN NOW</span>
              </>
            )}
          </button>

          {isWaitingServer && isSpinning && (
            <p className="text-center text-[11px] font-medium text-[#F59E0B]/90 mt-2 animate-pulse">
              Connecting to reward server...
            </p>
          )}
        </div>
      </div>

      {/* Reward Reveal Modal (Real, instantly credited reward) */}
      <AnimatePresence>
        {showRewardModal && wonReward && wonClaimData && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-[#080C14]/85 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.8, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.8, opacity: 0 }}
              className="w-full max-w-xs rounded-3xl p-6 border border-[#F59E0B]/40 shadow-2xl flex flex-col items-center text-center bg-[#111827]"
            >
              <div className="w-16 h-16 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex items-center justify-center text-[#F59E0B] mb-3">
                <Trophy className="w-8 h-8 animate-bounce" />
              </div>

              <span className="text-xs font-black text-[#F59E0B] tracking-widest uppercase">
                {wonClaimData.amount === 0 ? '💫 Better Luck Next Time' : '🎉 Congratulations!'}
              </span>

              <h3 className="text-2xl font-black text-[#F9FAFB] font-display mt-1">
                {wonClaimData.label}
              </h3>

              <p className="text-xs text-[#9CA3AF] mt-1.5 leading-relaxed">
                {wonClaimData.amount === 0
                  ? 'No TomCoins won this round. Don’t worry, your next free spin will be ready soon!'
                  : `Wheel landed on ${wonClaimData.label}! The reward has been directly credited to your live balance.`}
              </p>

              {/* Verified Account Balance Update Banner */}
              <div className="w-full mt-3.5 p-2.5 rounded-xl bg-[#10B981]/12 border border-[#10B981]/25 text-[11px] text-[#34D399] font-bold flex items-center justify-center gap-1.5 shadow-md">
                <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" />
                <span>
                  New Balance: <strong className="font-mono text-[#F59E0B] text-xs">{wonClaimData.newBalancePoops.toLocaleString()} TomCoins</strong> 👑
                </span>
              </div>

              <button
                onClick={handleCloseRewardModal}
                className="w-full mt-4 py-3 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-[#F9FAFB] font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-[0_4px_16px_rgba(16,185,129,0.25)]"
              >
                <span>Collect & Continue</span>
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
