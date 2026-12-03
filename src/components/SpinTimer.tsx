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
    <div className="relative rounded-[22px] border border-[#1F2937] bg-[#141926] shadow-lg">
      <div className="relative overflow-hidden rounded-[21px] bg-[#141926] px-3 py-2.5 sm:py-3">
        
        {/* Top Half: 3D Wheel + Info + Timer + Spin Now Button */}
        <div className="flex items-center justify-between gap-2">
          {/* Left: 3D Colorful Lucky Wheel */}
          <div 
            onClick={handleSpinClick}
            className="relative shrink-0 w-14 h-16 sm:w-18 sm:h-20 cursor-pointer hover:scale-105 active:scale-95 transition-transform duration-200 select-none flex items-center justify-center group"
          >
            {/* Ambient golden glow behind wheel */}
            <div className="absolute inset-0 bg-radial from-[#F5B014]/15 via-[#10B981]/10 to-transparent blur-md pointer-events-none group-hover:from-[#F5B014]/25 transition-all" />
            <img
              src={wheel3dImg}
              alt="Lucky Spin Wheel"
              className="w-full h-full object-contain filter drop-shadow-[0_4px_14px_rgba(0,0,0,0.65)]"
            />
          </div>

          {/* Middle: Info Label + Countdown / Ready */}
          <div className="flex-1 min-w-0">
            {/* "ⓘ Free Spin Status" */}
            <div className="flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[#9CA3AF]">
              <Info className="w-3.5 h-3.5 text-[#34D399] stroke-[2.2]" />
              <span>{isSpinReady ? 'Free Spin Available!' : 'Free Spin Available In'}</span>
            </div>

            {/* "🕒 Timer or READY" */}
            <div className="flex items-center gap-1.5 mt-0.5">
              {isSpinReady ? (
                <>
                  <Sparkles className="w-5 h-5 text-[#F5B014] animate-pulse stroke-[2.5]" />
                  <span className="text-xl sm:text-2xl font-black text-[#F5B014] font-display tracking-wider animate-pulse">
                    READY NOW!
                  </span>
                </>
              ) : (
                <>
                  <Clock className="w-5 h-5 text-[#F5B014] fill-[#F5B014]/15 stroke-[2.5]" />
                  <span className="text-xl sm:text-2xl font-black text-[#F5B014] font-mono tracking-wider">
                    {formatCountdown(remainingSpinTimeMs)}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right: "🎁 Spin Wheel" Secondary Action Button + Next Milestone Tag */}
          <div className="flex flex-col items-center gap-1 shrink-0">
            <button
              onClick={handleSpinClick}
              className="relative px-3 sm:px-4 py-1.5 rounded-xl font-black text-xs tracking-tight shadow-md flex items-center gap-1 cursor-pointer transition-all active:scale-95 bg-[#1E293B] hover:bg-[#273549] border border-[#334155] text-[#F9FAFB]"
            >
              <span>🎁</span>
              <span>{isSpinReady ? 'Spin Free!' : 'Spin Wheel'}</span>
              {/* Pulsing notification indicator when ready */}
              {isSpinReady && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#10B981] border border-[#141926] animate-ping" />
              )}
            </button>

            {/* Next Spin / Milestone Tag */}
            <span className="text-[10px] font-bold text-[#9CA3AF] bg-[#0B0E17] border border-[#1F2937] px-2 py-0.5 rounded-full whitespace-nowrap">
              Milestone {spinState.currentMilestone} of 3
            </span>
          </div>
        </div>

        {/* Bottom Half: 4 Milestones Progress Bar */}
        <div className="mt-2.5 pt-2 border-t border-[#1F2937]">
          <div className="relative flex items-center justify-between px-2 sm:px-4">
            
            {/* Connecting Track Line */}
            <div className="absolute left-6 right-8 top-3 h-[3px] bg-[#1F2937] -z-0">
              <div 
                className="h-full bg-gradient-to-r from-[#10B981] to-[#F5B014] transition-all duration-500" 
                style={{
                  width: isM3Done ? '100%' : isM2Done ? '66%' : isM1Done ? '33%' : '0%'
                }}
              />
            </div>

            {/* Node 1: Milestone 1 */}
            <div className="relative z-10 flex flex-col items-center">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center font-black transition-all ${
                isM1Done 
                  ? 'bg-[#F5B014] text-[#0B0E17] shadow-sm'
                  : 'bg-[#0B0E17] border border-[#1F2937] text-[#9CA3AF]'
              }`}>
                {isM1Done ? <Check className="w-3.5 h-3.5 stroke-[3.5]" /> : <span className="text-[10px]">1</span>}
              </div>
              <span className={`text-[11px] mt-1 font-bold ${isM1Done ? 'text-[#F5B014]' : 'text-[#9CA3AF]'}`}>M1</span>
            </div>

            {/* Node 2: Milestone 2 */}
            <div className="relative z-10 flex flex-col items-center">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center font-black transition-all ${
                isM2Done 
                  ? 'bg-[#F5B014] text-[#0B0E17] shadow-sm'
                  : 'bg-[#0B0E17] border border-[#1F2937] text-[#9CA3AF]'
              }`}>
                {isM2Done ? <Check className="w-3.5 h-3.5 stroke-[3.5]" /> : <span className="text-[10px]">2</span>}
              </div>
              <span className={`text-[11px] mt-1 font-bold ${isM2Done ? 'text-[#F5B014]' : 'text-[#9CA3AF]'}`}>M2</span>
            </div>

            {/* Node 3: Milestone 3 */}
            <div className="relative z-10 flex flex-col items-center">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center font-black transition-all ${
                isM3Done 
                  ? 'bg-[#F5B014] text-[#0B0E17] shadow-sm'
                  : 'bg-[#0B0E17] border border-[#1F2937] text-[#9CA3AF]'
              }`}>
                {isM3Done ? <Check className="w-3.5 h-3.5 stroke-[3.5]" /> : <Lock className="w-3 h-3 stroke-[2.5]" />}
              </div>
              <span className={`text-[11px] mt-1 font-bold ${isM3Done ? 'text-[#F5B014]' : 'text-[#9CA3AF]'}`}>M3</span>
            </div>

            {/* Node 4: Cycle Tracker */}
            <div className="relative z-10 flex flex-col items-center">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center font-black transition-all ${
                isCycleDone 
                  ? 'bg-[#F5B014] text-[#0B0E17] shadow-sm'
                  : 'bg-[#0B0E17] border border-[#1F2937] text-[#9CA3AF]'
              }`}>
                {isCycleDone ? <Check className="w-3.5 h-3.5 stroke-[3.5]" /> : <span className="text-[10px]">↻</span>}
              </div>
              <span className={`text-[11px] mt-1 font-bold whitespace-nowrap ${isCycleDone ? 'text-[#F5B014]' : 'text-[#9CA3AF]'}`}>
                Cycle {spinState.cycleCount}
              </span>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
};
