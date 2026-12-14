import React, { useState, useEffect } from 'react';
import { 
  Trophy, 
  Sparkles, 
  Clock, 
  Gift, 
  CheckCircle2, 
  ChevronRight, 
  ChevronDown, 
  ChevronUp, 
  Calendar, 
  Flame, 
  DollarSign, 
  ArrowRight 
} from 'lucide-react';
import { campaignService } from '../services/campaignService';
import { CampaignStatusResponseDto } from '../services/types';

interface CampaignBannerProps {
  onApplyDeposit?: (amount: number) => void;
}

const DEFAULT_CAMPAIGN_DATA: CampaignStatusResponseDto = {
  campaign: {
    id: '20k-active-users-celebration',
    slug: '5k_members_celebration',
    title: '20K Active Users Celebration',
    description: 'Special Achievement Rewards celebrating 20,000 Active Users! 30% Instant Cashback + $1 USDT Daily Rewards for up to 13 days.',
    isActive: true,
    minDepositUsdt: 5.0,
    maxDepositUsdt: 10.0,
    cashbackPercent: 30.0,
    dailyRewardPoops: 2000,
    minRewardDays: 5,
    maxRewardDays: 13,
    allowMultipleCashbacks: false,
    startDate: '2026-11-01T00:00:00.000Z',
    endDate: null,
  },
  isParticipating: false,
  participation: null,
};

const normalizeCampaignTitle = (rawTitle?: string | null): string => {
  if (!rawTitle || /5k\s*members/i.test(rawTitle)) {
    return '20K ACTIVE USERS CELEBRATION';
  }
  return rawTitle.toUpperCase();
};

const getInitialData = (): CampaignStatusResponseDto => {
  try {
    const cached = sessionStorage.getItem('supertom_campaign_status');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && parsed.campaign) {
        if (/5k\s*members/i.test(parsed.campaign.title || '')) {
          parsed.campaign.title = '20K Active Users Celebration';
        }
        return parsed;
      }
    }
  } catch {}
  return DEFAULT_CAMPAIGN_DATA;
};

export const CampaignBanner: React.FC<CampaignBannerProps> = ({ onApplyDeposit }) => {
  const [data, setData] = useState<CampaignStatusResponseDto>(getInitialData);
  const [showHistory, setShowHistory] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState<number>(() => {
    const init = getInitialData();
    if (init.participation?.nextRewardTimestamp) {
      return Math.max(0, init.participation.nextRewardTimestamp - Date.now());
    }
    return 0;
  });

  const fetchCampaign = async () => {
    try {
      const res = await campaignService.getStatus();
      if (res.success && res.data) {
        setData(res.data);
        try {
          sessionStorage.setItem('supertom_campaign_status', JSON.stringify(res.data));
        } catch {}
        if (res.data.participation?.nextRewardTimestamp) {
          const diff = res.data.participation.nextRewardTimestamp - Date.now();
          setTimeLeftMs(Math.max(0, diff));
        }
      }
    } catch (e) {
      console.error('Failed to sync live campaign data:', e);
    }
  };

  useEffect(() => {
    fetchCampaign();
  }, []);

  // Real-time ticking countdown based on server timestamp
  useEffect(() => {
    if (!data?.participation?.nextRewardTimestamp) return;

    const interval = setInterval(() => {
      const diff = data.participation!.nextRewardTimestamp - Date.now();
      setTimeLeftMs(Math.max(0, diff));
    }, 1000);

    return () => clearInterval(interval);
  }, [data]);

  const formatCountdown = (ms: number) => {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (!data.campaign.isActive) {
    return null;
  }

  const { campaign, isParticipating, participation } = data;

  // =========================================================================
  // VIEW 1: USER IS ALREADY ENROLLED (User Campaign Dashboard)
  // =========================================================================
  if (isParticipating && participation) {
    const isCompleted = participation.status === 'COMPLETED' || participation.remainingDays === 0;

    return (
      <div className="rounded-3xl bg-[#111827] border border-[#1F2937] p-4 shadow-xl space-y-3 relative overflow-hidden select-none animate-in fade-in">
        {/* Ambient Emerald & Gold Lights */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-[#10B981]/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-28 h-28 bg-[#F59E0B]/8 rounded-full blur-2xl pointer-events-none" />

        {/* Top Header Badge */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
          <span className="px-3 py-1 rounded-full bg-[#F59E0B]/12 border border-[#F59E0B]/25 text-[#F59E0B] text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap">
            <Trophy className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
            <span>{normalizeCampaignTitle(campaign.title)}</span>
          </span>
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
            isCompleted
              ? 'bg-[#10B981]/12 text-[#34D399] border-[#10B981]/25'
              : 'bg-[#10B981]/12 text-[#34D399] border-[#10B981]/25 animate-pulse'
          }`}>
            {isCompleted ? '✓ COMPLETED' : '⚡ SCHEDULE ACTIVE'}
          </span>
        </div>

        {/* Headline & Overview */}
        <div className="flex items-start gap-3 pt-1">
          <div className="w-11 h-11 rounded-2xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#F59E0B] font-black shadow-md shrink-0">
            <Flame className="w-6 h-6 fill-current text-[#F59E0B]" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-black text-[#F9FAFB] font-display">
              Tiered Daily Mining Rewards
            </h4>
            <p className="text-[11px] text-[#9CA3AF] leading-tight mt-0.5">
              Qualifying Deposit: <strong className="text-[#F59E0B] font-mono">${participation.qualifyingDepositAmount.toFixed(2)} USDT</strong> · 30% Instant Cashback Credited!
            </p>
          </div>
        </div>

        {/* 3 Core Stats Cards */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="p-2.5 rounded-2xl bg-[#080C14] border border-[#1F2937] text-center">
            <span className="text-[9px] uppercase font-bold text-[#9CA3AF] block">Cashback</span>
            <span className="text-xs font-black text-[#F59E0B] font-mono">
              +{participation.cashbackPoops.toLocaleString()} 👑
            </span>
          </div>

          <div className="p-2.5 rounded-2xl bg-[#080C14] border border-[#1F2937] text-center">
            <span className="text-[9px] uppercase font-bold text-[#9CA3AF] block">Schedule</span>
            <span className="text-xs font-black text-[#F9FAFB] font-mono">
              {participation.daysClaimed} / {participation.totalRewardDays} Days
            </span>
          </div>

          <div className="p-2.5 rounded-2xl bg-[#080C14] border border-[#1F2937] text-center">
            <span className="text-[9px] uppercase font-bold text-[#9CA3AF] block">Earned Total</span>
            <span className="text-xs font-black text-[#34D399] font-mono">
              +{participation.totalDailyPoopsCredited.toLocaleString()} 👑
            </span>
          </div>
        </div>

        {/* Server-Authoritative Countdown Banner */}
        <div className="p-3 rounded-2xl bg-[#080C14] border border-[#1F2937] flex items-center justify-between shadow-inner">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#F59E0B] animate-spin" />
            <span className="text-xs font-bold text-[#F9FAFB]">
              {isCompleted ? 'Campaign Duration Finished' : 'Next Daily Reward (2,000 💩):'}
            </span>
          </div>
          <span className="text-xs font-black font-mono text-[#F59E0B] bg-[#F59E0B]/12 px-2.5 py-1 rounded-xl border border-[#F59E0B]/25">
            {isCompleted ? 'COMPLETE' : formatCountdown(timeLeftMs)}
          </span>
        </div>

        {/* Expandable Reward History Button */}
        {participation.dailyRewards && participation.dailyRewards.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowHistory(!showHistory)}
              className="w-full py-1.5 flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#9CA3AF] hover:text-[#F9FAFB] transition-colors cursor-pointer"
            >
              <span>View Daily Disbursement History ({participation.dailyRewards.length})</span>
              {showHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showHistory && (
              <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {participation.dailyRewards.map((r) => (
                  <div
                    key={r.id}
                    className="p-2 rounded-xl bg-[#080C14] border border-[#1F2937] flex items-center justify-between text-[11px]"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
                      <span className="font-semibold text-[#F9FAFB]">Day {r.dayIndex} Reward</span>
                      <span className="text-[10px] text-[#9CA3AF] font-mono">{r.rewardDate}</span>
                    </div>
                    <span className="font-mono font-bold text-[#F59E0B]">
                      +{r.rewardPoops.toLocaleString()} 👑
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: CONSOLIDATED "UNLOCK WITHDRAWALS & BOOST" SECTION
  // =========================================================================
  return (
    <div className="rounded-3xl bg-[#141926] border border-[#1F2937] p-3.5 shadow-xl space-y-3 relative overflow-hidden select-none animate-in fade-in">
      {/* Subtle Ambient Gold & Emerald Lights */}
      <div className="absolute -top-12 -right-12 w-32 h-32 bg-[#10B981]/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 w-28 h-28 bg-[#F5B014]/8 rounded-full blur-3xl pointer-events-none" />

      {/* Top Badge Row */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
        <span className="px-2.5 py-1 rounded-full bg-[#1E293B] border border-[#334155] text-[#F5B014] text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap">
          <Trophy className="w-3.5 h-3.5 text-[#F5B014] shrink-0" />
          <span>Unlock Withdrawals &amp; Boost</span>
        </span>
        <span className="text-[10px] text-[#34D399] font-bold flex items-center gap-1.5 bg-[#10B981]/12 px-2.5 py-0.5 rounded-full border border-[#10B981]/25 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] animate-pulse" />
          <span>{normalizeCampaignTitle(campaign.title)}</span>
        </span>
      </div>

      {/* Consolidated Activation Headline */}
      <div className="flex items-start gap-2.5">
        <div className="w-10 h-10 rounded-2xl bg-[#1E293B] border border-[#334155] flex items-center justify-center text-[#F5B014] shadow-md shrink-0">
          <Gift className="w-5 h-5 text-[#F5B014]" />
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-black text-[#F9FAFB] leading-tight font-display tracking-tight">
            100% Credited Back · Verification &amp; Mining Perks
          </h4>
          <p className="text-[11px] text-[#9CA3AF] mt-0.5 leading-snug">
            Verify with <strong className="text-emerald-300 font-mono">$1.00 USDT</strong> (100% refunded to your withdrawable balance + <strong>3 free withdrawals</strong>), or deposit <strong className="text-[#F5B014] font-mono">$5–$10 USDT</strong> for 30% instant cashback &amp; up to <strong className="text-[#34D399] font-bold">13 days</strong> of daily TomCoin rewards.
          </p>
        </div>
      </div>

      {/* Clear Tier Action Pills (No Free Withdrawals) */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onApplyDeposit?.(5.0)}
          className="p-2 rounded-2xl bg-[#0B0E17] hover:bg-[#1E293B] border border-[#1F2937] hover:border-[#F5B014]/50 text-center transition-all cursor-pointer active:scale-95"
        >
          <span className="text-[9px] uppercase font-bold text-[#9CA3AF] block">VIP ACTIVATE</span>
          <span className="text-xs font-black text-[#F5B014] font-mono">$5.00 USDT</span>
        </button>

        <button
          type="button"
          onClick={() => onApplyDeposit?.(10.0)}
          className="p-2 rounded-2xl bg-[#10B981]/12 hover:bg-[#10B981]/20 border border-[#10B981]/25 text-center transition-all cursor-pointer active:scale-95"
        >
          <span className="text-[9px] uppercase font-bold text-[#9CA3AF] block">INSTANT PERK</span>
          <span className="text-xs font-black text-[#34D399] font-mono">30% Cashback</span>
        </button>

        <button
          type="button"
          onClick={() => onApplyDeposit?.(10.0)}
          className="p-2 rounded-2xl bg-[#0B0E17] hover:bg-[#1E293B] border border-[#1F2937] hover:border-[#34D399]/50 text-center transition-all cursor-pointer active:scale-95"
        >
          <span className="text-[9px] uppercase font-bold text-[#9CA3AF] block">PRO BOOST</span>
          <span className="text-xs font-black text-[#F9FAFB] font-mono">$10 • 13 Days</span>
        </button>
      </div>

      {/* Primary Wealth Emerald CTA Button */}
      <button
        type="button"
        onClick={() => {
          if (onApplyDeposit) {
            onApplyDeposit(10.0);
          }
        }}
        className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-all text-[#F9FAFB] shadow-[0_4px_16px_rgba(16,185,129,0.25)]"
      >
        <Sparkles className="w-4 h-4 text-[#F9FAFB]" />
        <span>Unlock Withdrawals &amp; Boost ($5–$10)</span>
        <ArrowRight className="w-4 h-4 text-[#F9FAFB]" />
      </button>
    </div>
  );
};

