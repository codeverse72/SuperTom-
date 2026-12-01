import React from 'react';
import { Lock, Check, Info, Clock, Sparkles } from 'lucide-react';
import { useGame } from '../context/GameContext';
import wheel3dImg from '../assets/dashboard/wheel_3d.png';

export const SpinTimer: React.FC = () => {
  const { 
    setIsWheelOpen, 
    spinState, 
    remainingSpinTimeMs, 
    isSpinReady 
  } = useGame();

  const formatCountdown = (ms: number) => {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleSpinClick = () => {
    setIsWheelOpen(true);
  };

  const isM1Done = spinState.claimedMilestones?.includes(1);
  const isM2Done = spinState.claimedMilestones?.includes(2);
  const isM3Done = spinState.claimedMilestones?.includes(3);
  const isCycleDone = spinState.cycleCount > 1;

  return (
    <div className="relative rounded-[26px] p-[1.5px] bg-gradient-to-r from-[#A855F7] via-[#FFB800] to-[#FF8A00] shadow-[0_0_24px_rgba(168,85,247,0.28)]">
      <div className="relative overflow-hidden rounded-[24px] bg-[#171426] px-3.5 py-3 sm:py-3.5">
        
        {/* Top Half: 3D Wheel + Info + Timer + Spin Now Button */}
        <div className="flex items-center justify-between gap-2.5">
          {/* Left: 3D Colorful Lucky Wheel */}
          <div 
            onClick={handleSpinClick}
            className="relative shrink-0 w-16 h-18 sm:w-20 sm:h-22 cursor-pointer hover:scale-105 active:scale-95 transition-transform duration-200 select-none flex items-center justify-center group"
          >
            {/* Ambient golden glow behind wheel */}
            <div className="absolute inset-0 bg-radial from-[#FFB800]/25 via-[#A855F7]/15 to-transparent blur-md pointer-events-none group-hover:from-[#FFB800]/35 transition-all" />
            <img
              src={wheel3dImg}
              alt="Lucky Spin Wheel"
              className="w-full h-full object-contain filter drop-shadow-[0_4px_14px_rgba(0,0,0,0.65)] drop-shadow-[0_0_14px_rgba(255,184,0,0.4)]"
            />
          </div>

          {/* Middle: Info Label + Countdown / Ready */}
          <div className="flex-1 min-w-0">
            {/* "ⓘ Free Spin Status" */}
            <div className="flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[#9E98B3]">
              <Info className="w-3.5 h-3.5 text-[#A855F7] stroke-[2.2]" />
              <span>{isSpinReady ? 'Free Spin Available!' : 'Free Spin Available In'}</span>
            </div>

            {/* "🕒 Timer or READY" */}
            <div className="flex items-center gap-1.5 mt-0.5">
              {isSpinReady ? (
                <>
                  <Sparkles className="w-5 h-5 text-[#FFB800] animate-pulse stroke-[2.5]" />
                  <span className="text-xl sm:text-2xl font-black text-[#FFB800] font-display tracking-wider drop-shadow-[0_0_12px_rgba(255,184,0,0.75)] animate-pulse">
                    READY NOW!
                  </span>
                </>
              ) : (
                <>
                  <Clock className="w-5 h-5 text-[#FFB800] fill-[#FFB800]/20 stroke-[2.5]" />
                  <span className="text-xl sm:text-2xl font-black text-[#FFB800] font-mono tracking-wider drop-shadow-[0_0_12px_rgba(255,184,0,0.65)]">
                    {formatCountdown(remainingSpinTimeMs)}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right: "🎁 Spin Now" Button + Next Milestone Tag */}
          <div className="flex flex-col items-center gap-1 shrink-0">
            <button
              onClick={handleSpinClick}
              className={`relative px-3 sm:px-4 py-1.5 rounded-xl font-black text-xs tracking-tight shadow-lg flex items-center gap-1 cursor-pointer transition-all active:scale-95 border ${
                isSpinReady
                  ? 'btn-gold-3d text-[#0D0B14] shadow-[0_4px_14px_rgba(255,184,0,0.5)] border-[#FFB800]'
                  : 'btn-purple-3d text-white border-[#A855F7]/50'
              }`}
            >
              <span>🎁</span>
              <span>{isSpinReady ? 'Spin Free!' : 'Spin Wheel'}</span>
              {/* Pulsing notification indicator when ready */}
              {isSpinReady && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#22C55E] border border-[#171426] animate-ping" />
              )}
            </button>

            {/* Next Spin / Milestone Tag */}
            <span className="text-[10px] font-bold text-[#9E98B3] bg-[#0D0B14] border border-[#2A2442] px-2 py-0.5 rounded-full whitespace-nowrap">
              Milestone {spinState.currentMilestone} of 3
            </span>
          </div>
        </div>

        {/* Bottom Half: 4 Milestones Progress Bar */}
        <div className="mt-3.5 pt-2.5 border-t border-[#2A2442]">
          <div className="relative flex items-center justify-between px-2 sm:px-4">
            
            {/* Connecting Track Line */}
            <div className="absolute left-6 right-8 top-3 h-[3px] bg-[#2A2442] -z-0">
              <div 
                className="h-full bg-gradient-to-r from-[#FFB800] via-[#FF8A00] to-[#A855F7] transition-all duration-500" 
                style={{
                  width: isM3Done ? '100%' : isM2Done ? '66%' : isM1Done ? '33%' : '0%'
                }}
              />
            </div>

            {/* Node 1: Milestone 1 */}
            <div className="relative z-10 flex flex-col items-center">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center font-black transition-all ${
                isM1Done 
                  ? 'bg-gradient-to-r from-[#FFB800] to-[#FF8A00] text-[#0D0B14] shadow-[0_0_10px_rgba(255,184,0,0.7)]'
                  : 'bg-[#0D0B14] border border-[#2A2442] text-[#9E98B3]'
              }`}>
                {isM1Done ? <Check className="w-3.5 h-3.5 stroke-[3.5]" /> : <span className="text-[10px]">1</span>}
              </div>
              <span className={`text-[11px] mt-1 font-bold ${isM1Done ? 'text-[#FFB800]' : 'text-[#9E98B3]'}`}>M1</span>
            </div>

            {/* Node 2: Milestone 2 */}
            <div className="relative z-10 flex flex-col items-center">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center font-black transition-all ${
                isM2Done 
                  ? 'bg-gradient-to-r from-[#FFB800] to-[#FF8A00] text-[#0D0B14] shadow-[0_0_10px_rgba(255,184,0,0.7)]'
                  : 'bg-[#0D0B14] border border-[#2A2442] text-[#9E98B3]'
              }`}>
                {isM2Done ? <Check className="w-3.5 h-3.5 stroke-[3.5]" /> : <span className="text-[10px]">2</span>}
              </div>
              <span className={`text-[11px] mt-1 font-bold ${isM2Done ? 'text-[#FFB800]' : 'text-[#9E98B3]'}`}>M2</span>
            </div>

            {/* Node 3: Milestone 3 */}
            <div className="relative z-10 flex flex-col items-center">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center font-black transition-all ${
                isM3Done 
                  ? 'bg-gradient-to-r from-[#FFB800] to-[#FF8A00] text-[#0D0B14] shadow-[0_0_10px_rgba(255,184,0,0.7)]'
                  : 'bg-[#0D0B14] border border-[#2A2442] text-[#9E98B3]'
              }`}>
                {isM3Done ? <Check className="w-3.5 h-3.5 stroke-[3.5]" /> : <Lock className="w-3 h-3 stroke-[2.5]" />}
              </div>
              <span className={`text-[11px] mt-1 font-bold ${isM3Done ? 'text-[#FFB800]' : 'text-[#9E98B3]'}`}>M3</span>
            </div>

            {/* Node 4: Cycle Tracker */}
            <div className="relative z-10 flex flex-col items-center">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center font-black transition-all ${
                isCycleDone 
                  ? 'bg-gradient-to-r from-[#FFB800] to-[#FF8A00] text-[#0D0B14] shadow-[0_0_10px_rgba(255,184,0,0.7)]'
                  : 'bg-[#0D0B14] border border-[#2A2442] text-[#9E98B3]'
              }`}>
                {isCycleDone ? <Check className="w-3.5 h-3.5 stroke-[3.5]" /> : <span className="text-[10px]">↻</span>}
              </div>
              <span className={`text-[11px] mt-1 font-bold whitespace-nowrap ${isCycleDone ? 'text-[#FFB800]' : 'text-[#9E98B3]'}`}>
                Cycle {spinState.cycleCount}
              </span>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
};
