import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Clock,
  ShieldCheck,
  Gift,
  Trophy,
  History,
  ArrowUpRight,
  RefreshCw,
  Tv,
  Users,
  CheckCircle2,
  AlertCircle,
  Crown,
  Lock,
} from 'lucide-react';
import { crateService } from '../services/crateService';
import {
  CrateOpenResultDto,
  CrateOverviewDto,
  CrateTierDto,
} from '../services/types';
import { CrateChestArt, MuskCoinEmblem } from '../components/CrateChestArt';
import { CrateOpeningModal } from '../components/CrateOpeningModal';
import { CratePurchaseModal } from '../components/CratePurchaseModal';
import { formatNumber } from '../utils/probability';
import { validateNetworkAddress } from '../utils/validation';
import { useGame } from '../context/GameContext';
import { sound } from '../utils/sound';

interface CratesProps {
  onNavigateToMissions?: () => void;
  onNavigateToPayout?: () => void;
  autoOpenCrateId?: string | null;
  onClearAutoOpen?: () => void;
}

const WITHDRAW_NETWORKS = [
  { id: 'TRC20', label: 'USDT (TRC20)' },
  { id: 'TON', label: 'TON' },
  { id: 'BEP20', label: 'USDT (BEP20)' },
  { id: 'SOLANA', label: 'Solana' },
] as const;

const CARD_THEMES: Record<string, string> = {
  wooden:
    'from-[#1B1328] via-[#120D1F] to-[#0B0714] border-amber-700/40',
  silver_blue:
    'from-[#101C36] via-[#111229] to-[#0A0816] border-sky-400/40',
  royal_purple:
    'from-[#23103D] via-[#150A28] to-[#0A0614] border-purple-400/50',
  titan_gold:
    'from-[#2A1B0A] via-[#160F1D] to-[#090612] border-amber-400/55 shadow-[0_0_24px_rgba(245,158,11,0.12)]',
  diamond_royal:
    'from-[#111C3E] via-[#160E30] to-[#090615] border-cyan-300/60 shadow-[0_0_28px_rgba(34,211,238,0.16)]',
  legendary_obsidian:
    'from-[#1F1506] via-[#0B0812] to-[#05030A] border-[#F5B014] shadow-[0_0_38px_rgba(245,176,20,0.3)]',
};

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export const Crates: React.FC<CratesProps> = ({
  onNavigateToMissions,
  onNavigateToPayout,
  autoOpenCrateId,
  onClearAutoOpen,
}) => {
  const { showToast, refreshBalance } = useGame();
  const [overview, setOverview] = useState<CrateOverviewDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const serverOffsetMsRef = useRef<number>(0);

  // Active modals
  const [openingCrate, setOpeningCrate] = useState<CrateTierDto | null>(null);
  const [purchasingCrate, setPurchasingCrate] = useState<CrateTierDto | null>(null);

  // Musk Coin Free Withdrawal Drawer
  const [showWithdrawForm, setShowWithdrawForm] = useState(false);
  const [wdNetwork, setWdNetwork] = useState<string>('TRC20');
  const [wdAddress, setWdAddress] = useState('');
  const [wdAmount, setWdAmount] = useState('1');
  const [wdError, setWdError] = useState<string | null>(null);
  const [isSubmittingWd, setIsSubmittingWd] = useState(false);

  // History sub-tab
  const [historyTab, setHistoryTab] = useState<'openings' | 'purchases' | 'withdrawals'>('openings');
  const [checkingPurchaseId, setCheckingPurchaseId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await crateService.getOverview();
      if (res.success && res.data) {
        setOverview(res.data);
        const serverMs = new Date(res.data.serverTimestamp).getTime();
        if (!Number.isNaN(serverMs)) {
          serverOffsetMsRef.current = serverMs - Date.now();
        }
      } else {
        setErrorMsg(res.error?.message || 'Unable to load Crates system right now.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Live 1s countdown ticker synced against server timestamp offset
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTick(Date.now() + serverOffsetMsRef.current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-trigger Daily Starter or ready crate when navigated from popup
  useEffect(() => {
    if (!autoOpenCrateId || !overview || openingCrate) return;
    const match = overview.crates.find((c) => c.id === autoOpenCrateId);
    if (match && (match.status === 'AVAILABLE' || match.status === 'READY_TO_OPEN')) {
      setOpeningCrate(match);
    }
    onClearAutoOpen?.();
  }, [autoOpenCrateId, overview, openingCrate, onClearAutoOpen]);

  const handleOpenCompleted = useCallback(
    (_result: CrateOpenResultDto) => {
      void refreshBalance();
      void loadOverview();
    },
    [refreshBalance, loadOverview]
  );

  const handleCrateAction = (crate: CrateTierDto) => {
    sound.playTap();
    if (!crate.isActive || crate.status === 'DISABLED') return;

    if (crate.status === 'AVAILABLE' || crate.status === 'READY_TO_OPEN') {
      setOpeningCrate(crate);
      return;
    }

    if (crate.status === 'PURCHASE') {
      setPurchasingCrate(crate);
      return;
    }

    if (crate.status === 'COMPLETE_MISSION') {
      onNavigateToMissions?.();
      return;
    }

    if (crate.status === 'INVITE_FRIENDS') {
      onNavigateToPayout?.();
    }
  };

  const handleRecheckPurchase = async (purchaseId: string) => {
    setCheckingPurchaseId(purchaseId);
    try {
      const res = await crateService.verifyPurchasePayment(purchaseId);
      if (res.success && res.data) {
        showToast(
          res.data.verified ? 'Crate Unlocked!' : 'Payment Checking',
          res.data.message,
          res.data.verified ? 'reward' : 'info'
        );
        await loadOverview();
      } else {
        showToast('Verification Notice', res.error?.message || 'Unable to verify yet.', 'error');
      }
    } finally {
      setCheckingPurchaseId(null);
    }
  };

  const handleMuskWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWdError(null);
    const amountNum = Number(wdAmount);
    if (!Number.isFinite(amountNum) || amountNum < (overview?.muskBalance.minWithdrawalMusk ?? 1)) {
      setWdError(`Minimum withdrawal is ${overview?.muskBalance.minWithdrawalMusk ?? 1} Musk Coin.`);
      return;
    }
    if (overview && amountNum > overview.muskBalance.available) {
      setWdError(`Insufficient available Musk Coin (${overview.muskBalance.available.toFixed(2)} MUSK).`);
      return;
    }

    const addrCheck = validateNetworkAddress(wdNetwork, wdAddress.trim());
    if (!addrCheck.isValid) {
      setWdError(addrCheck.error || 'Enter a valid receiving wallet address.');
      return;
    }

    setIsSubmittingWd(true);
    try {
      const idempotencyKey = `musk_wd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await crateService.requestMuskWithdrawal({
        amountMusk: amountNum,
        network: wdNetwork,
        walletAddress: wdAddress.trim(),
        idempotencyKey,
      });
      if (!res.success || !res.data) {
        setWdError(res.error?.message || 'Could not submit withdrawal request.');
        return;
      }

      sound.playReward();
      showToast(
        'Withdrawal Submitted',
        res.data.message || 'Pending admin review (0.00 USDT fee).',
        'success'
      );
      setShowWithdrawForm(false);
      setWdAddress('');
      await loadOverview();
    } finally {
      setIsSubmittingWd(false);
    }
  };

  const crates = overview?.crates ?? [];
  const musk = overview?.muskBalance;

  const statusBadge = (crate: CrateTierDto) => {
    switch (crate.status) {
      case 'AVAILABLE':
        return { label: 'AVAILABLE', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50' };
      case 'READY_TO_OPEN':
        return { label: 'READY TO OPEN', cls: 'bg-amber-500/25 text-[#FDE047] border-[#F5B014]' };
      case 'CLAIMED':
        return { label: 'CLAIMED', cls: 'bg-slate-800 text-slate-300 border-slate-600/60' };
      case 'COMPLETE_MISSION':
        return { label: 'COMPLETE MISSION', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/50' };
      case 'INVITE_FRIENDS':
        return { label: 'INVITE 10 FRIENDS', cls: 'bg-purple-500/20 text-purple-200 border-purple-400/50' };
      case 'PURCHASE': {
        const priceLabel = crate.priceUsdt % 1 === 0 ? crate.priceUsdt.toFixed(0) : crate.priceUsdt.toFixed(2);
        return { label: `PURCHASE FOR $${priceLabel}`, cls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' };
      }
      default:
        return { label: 'DISABLED', cls: 'bg-rose-950/60 text-rose-300 border-rose-500/40' };
    }
  };

  const muskRefDisplay = useMemo(() => {
    if (!musk) return '$10.00 USDT';
    return `$${musk.referenceUsdPerMusk.toFixed(2)} USDT`;
  }, [musk]);

  return (
    <div className="space-y-3.5 pb-28">
      {/* 1. Prominent Free Musk Coin Withdrawals Golden Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#F59E0B] via-[#FDE047] to-[#D97706] p-[1.5px] shadow-[0_0_24px_rgba(245,176,20,0.28)]">
        <div className="rounded-[14.5px] bg-gradient-to-r from-[#1E1305] via-[#271807] to-[#1A1004] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <MuskCoinEmblem size="sm" />
            <p className="text-[11px] sm:text-xs font-black tracking-wide text-[#FDE047] leading-snug">
              FREE MUSK COIN WITHDRAWALS — NO WITHDRAWAL FEES!
            </p>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-[#F5B014]/20 border border-[#F5B014]/60 text-[9px] font-black uppercase text-[#FEF08A] shrink-0">
            0% FEE
          </span>
        </div>
      </div>

      {/* 2. Musk Coin Showcase & Withdrawal Card */}
      <div className="rounded-3xl bg-gradient-to-br from-[#1C0F36] via-[#110822] to-[#080412] border border-[#F5B014]/45 p-4 shadow-xl space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <MuskCoinEmblem size="md" />
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-black text-white">Musk Coin Vault</h2>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[9px] font-black text-[#FDE047] uppercase">
                  1 MUSK ≈ {muskRefDisplay}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {musk?.isGuaranteedRedemption
                  ? 'Redeemable balance with verified zero-fee manual admin settlement.'
                  : 'Displayed reference value $10.00 USDT · Subject to admin review.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={isLoading}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 cursor-pointer"
            aria-label="Refresh crates"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-[#090413] border border-purple-800/50 p-2.5">
            <span className="text-[10px] text-slate-400 block">Available</span>
            <span className="text-sm font-black font-mono text-[#FDE047]">
              {(musk?.available ?? 0).toFixed(2)}
            </span>
            <span className="text-[9px] text-emerald-400 block font-bold">
              ≈ ${(musk?.availableReferenceUsd ?? 0).toFixed(2)}
            </span>
          </div>
          <div className="rounded-2xl bg-[#090413] border border-purple-800/50 p-2.5">
            <span className="text-[10px] text-slate-400 block">Pending Payout</span>
            <span className="text-sm font-black font-mono text-amber-300">
              {(musk?.locked ?? 0).toFixed(2)}
            </span>
            <span className="text-[9px] text-slate-400 block">Admin Review</span>
          </div>
          <div className="rounded-2xl bg-[#090413] border border-purple-800/50 p-2.5">
            <span className="text-[10px] text-slate-400 block">Withdrawal Fee</span>
            <span className="text-sm font-black font-mono text-emerald-400">$0.00</span>
            <span className="text-[9px] text-slate-400 block">Min: {musk?.minWithdrawalMusk ?? 1} MUSK</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
            {musk?.canRequestWithdrawal ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-emerald-300 font-semibold">Eligible for fee-free withdrawal</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Need at least {musk?.minWithdrawalMusk ?? 1} MUSK to withdraw</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowWithdrawForm((v) => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer transition-all ${
              musk?.canRequestWithdrawal
                ? 'bg-gradient-to-r from-[#F5B014] to-[#F59E0B] text-slate-950 shadow-md shadow-amber-500/20'
                : 'bg-white/10 text-slate-200 hover:bg-white/15 border border-white/10'
            }`}
          >
            <span>Withdraw MUSK</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {showWithdrawForm && (
          <form
            onSubmit={handleMuskWithdrawSubmit}
            className="pt-3 border-t border-purple-800/50 space-y-2.5 text-xs"
          >
            {wdError && (
              <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{wdError}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">Network</label>
                <select
                  value={wdNetwork}
                  onChange={(e) => setWdNetwork(e.target.value)}
                  className="w-full rounded-xl bg-[#07030F] border border-purple-800/60 px-2.5 py-2 text-xs font-bold text-white focus:border-amber-400 focus:outline-none"
                >
                  {WITHDRAW_NETWORKS.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">
                  Amount (MUSK · 0% Fee)
                </label>
                <input
                  type="number"
                  min={musk?.minWithdrawalMusk ?? 1}
                  step="0.5"
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  className="w-full rounded-xl bg-[#07030F] border border-purple-800/60 px-2.5 py-2 text-xs font-mono font-bold text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-400 mb-1">
                Receiving Wallet Address ({wdNetwork})
              </label>
              <input
                type="text"
                value={wdAddress}
                onChange={(e) => setWdAddress(e.target.value)}
                placeholder={`Enter valid ${wdNetwork} wallet address`}
                className="w-full rounded-xl bg-[#07030F] border border-purple-800/60 px-3 py-2 text-xs font-mono text-white focus:border-amber-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmittingWd || !musk?.canRequestWithdrawal}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-45"
            >
              {isSubmittingWd
                ? 'Submitting to Admin Review...'
                : 'Submit Free Withdrawal Request (Pending Admin Review)'}
            </button>
          </form>
        )}
      </div>

      {/* 3. Personal Stats & Progression */}
      {overview && (
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="rounded-2xl bg-[#110820] border border-purple-900/50 p-2">
            <span className="text-[9px] text-slate-400 block">Opened</span>
            <span className="text-sm font-black text-white font-mono">{overview.stats.totalOpened}</span>
          </div>
          <div className="rounded-2xl bg-[#110820] border border-purple-900/50 p-2">
            <span className="text-[9px] text-slate-400 block">TOM Won</span>
            <span className="text-sm font-black text-emerald-400 font-mono">
              {formatNumber(overview.stats.totalTomCoinsWon)}
            </span>
          </div>
          <div className="rounded-2xl bg-[#110820] border border-purple-900/50 p-2">
            <span className="text-[9px] text-slate-400 block">Ads Today</span>
            <span className="text-sm font-black text-sky-300 font-mono">
              {overview.stats.adsCompletedToday}/{overview.stats.adsRequired}
            </span>
          </div>
          <div className="rounded-2xl bg-[#110820] border border-purple-900/50 p-2">
            <span className="text-[9px] text-slate-400 block">Referrals Today</span>
            <span className="text-sm font-black text-purple-300 font-mono">
              {overview.stats.qualifyingReferrals}
            </span>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 4. Six Progressive Crate Tiers */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-[#F5B014]" />
            <span>Treasure Crates (6 Tiers)</span>
          </h3>
          <span className="text-[10px] font-bold text-slate-400">100% Server-Verified Odds</span>
        </div>

        {isLoading && crates.length === 0 ? (
          <div className="rounded-3xl bg-[#110820] border border-purple-900/40 p-8 text-center text-xs text-slate-400">
            Loading Treasure Vault...
          </div>
        ) : (
          <div className="space-y-3">
            {crates.map((crate) => {
              const badge = statusBadge(crate);
              const isLegendary = crate.themeVariant === 'legendary_obsidian';
              const isActionReady = crate.status === 'AVAILABLE' || crate.status === 'READY_TO_OPEN';
              const targetMs = crate.nextUnlockAt ? new Date(crate.nextUnlockAt).getTime() : 0;
              const liveRemainingMs =
                crate.status === 'CLAIMED' && targetMs > 0
                  ? Math.max(0, targetMs - nowTick)
                  : crate.remainingMs;

              return (
                <div
                  key={crate.id}
                  className={`relative rounded-3xl bg-gradient-to-br border p-4 space-y-3 transition-all ${
                    CARD_THEMES[crate.themeVariant] || CARD_THEMES.wooden
                  }`}
                >
                  {isLegendary && (
                    <div className="flex items-center justify-between -mt-1 mb-1">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#F5B014] to-[#FDE047] text-slate-950 text-[9px] font-black uppercase tracking-wider">
                        <Crown className="w-3 h-3" />
                        Legendary Prestige Tier
                      </span>
                      <span className="text-[10px] font-black text-[#FDE047]">MAX REWARDS</span>
                    </div>
                  )}

                  {/* Top Row: Art + Name + Status */}
                  <div className="flex items-center gap-3.5">
                    <CrateChestArt
                      variant={crate.themeVariant}
                      isOpen={isActionReady}
                      size={isLegendary ? 'lg' : 'md'}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-black text-white leading-tight">
                          {crate.name}
                        </h4>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black border shrink-0 ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-300 leading-snug">
                        {crate.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px]">
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-[#FDE047] font-black">
                          Musk Coin: {crate.muskCoinProbabilityPct}%
                        </span>
                        {crate.priceUsdt > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-black">
                            Price: ${crate.priceUsdt.toFixed(2)} USDT
                          </span>
                        )}
                        {crate.status === 'CLAIMED' && liveRemainingMs > 0 && (
                          <span className="inline-flex items-center gap-1 text-slate-300 font-mono font-bold">
                            <Clock className="w-3 h-3 text-amber-400" />
                            {formatCountdown(liveRemainingMs)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Mission / Referral Progress Bar */}
                  {(crate.category === 'AD_MISSION' || crate.category === 'REFERRAL') &&
                    crate.progressTarget > 0 && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-slate-300 font-semibold">
                          <span className="flex items-center gap-1">
                            {crate.category === 'AD_MISSION' ? (
                              <Tv className="w-3 h-3 text-sky-400" />
                            ) : (
                              <Users className="w-3 h-3 text-purple-300" />
                            )}
                            <span>
                              {crate.category === 'AD_MISSION'
                                ? 'Verified Watch Ads Today'
                                : 'Qualifying Referrals Today'}
                            </span>
                          </span>
                          <span className="font-mono font-bold text-white">
                            {crate.progressCurrent} / {crate.progressTarget}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-black/50 border border-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              crate.category === 'AD_MISSION'
                                ? 'bg-gradient-to-r from-sky-500 to-cyan-300'
                                : 'bg-gradient-to-r from-purple-500 to-amber-400'
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round((crate.progressCurrent / Math.max(1, crate.progressTarget)) * 100)
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                  {/* Full Transparent Reward Probability Matrix (Totals 100%) */}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    {crate.rewards.map((rw) => (
                      <div
                        key={rw.rewardKey}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border ${
                          rw.rewardType === 'MUSK_COIN'
                            ? 'bg-gradient-to-r from-amber-500/20 to-yellow-500/10 border-[#F5B014]/50 text-[#FDE047]'
                            : 'bg-black/35 border-white/10 text-slate-200'
                        }`}
                      >
                        <span className="truncate font-bold">{rw.label}</span>
                        <span className="font-mono font-black ml-1 shrink-0">{rw.probabilityPct}%</span>
                      </div>
                    ))}
                  </div>

                  {/* Primary Action Button */}
                  <button
                    type="button"
                    disabled={!crate.isActive || crate.status === 'CLAIMED' || crate.status === 'DISABLED'}
                    onClick={() => handleCrateAction(crate)}
                    className={`w-full py-2.5 px-4 rounded-2xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      isActionReady
                        ? 'bg-gradient-to-r from-[#F5B014] via-[#FDE047] to-[#F59E0B] text-slate-950 shadow-lg shadow-amber-500/20 active:scale-[0.98]'
                        : crate.status === 'PURCHASE'
                        ? isLegendary
                          ? 'bg-gradient-to-r from-[#F5B014] to-[#D97706] text-slate-950 shadow-lg shadow-amber-500/25'
                          : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-[#FDE047]'
                        : 'bg-white/10 hover:bg-white/15 border border-white/15 text-white'
                    }`}
                  >
                    {isActionReady ? <Gift className="w-4 h-4" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{crate.actionLabel}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. Crate History, Purchases & Musk Withdrawals */}
      {overview && (
        <div className="rounded-3xl bg-[#100820] border border-purple-900/45 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-white flex items-center gap-1.5">
              <History className="w-4 h-4 text-[#F5B014]" />
              <span>Activity & Verification Log</span>
            </h3>
          </div>

          <div className="flex gap-1.5 bg-[#07030F] p-1 rounded-xl border border-purple-900/50 text-[11px]">
            {[
              { id: 'openings' as const, label: `Rewards (${overview.recentOpenings.length})` },
              { id: 'purchases' as const, label: `Purchases (${overview.recentPurchases.length})` },
              { id: 'withdrawals' as const, label: `Musk Payouts (${overview.muskWithdrawals.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setHistoryTab(t.id)}
                className={`flex-1 py-1.5 rounded-lg font-bold cursor-pointer transition-all ${
                  historyTab === t.id
                    ? 'bg-amber-500/20 text-[#FDE047] border border-amber-400/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {historyTab === 'openings' && (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {overview.recentOpenings.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  No crates opened yet. Claim your Daily Starter Crate above!
                </p>
              ) : (
                overview.recentOpenings.map((op) => (
                  <div
                    key={op.id}
                    className="rounded-xl bg-[#07030F] border border-purple-900/40 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{op.crateName}</p>
                      <p className="text-[10px] font-mono text-slate-400 truncate">
                        {op.transactionRef} · {new Date(op.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span
                      className={`font-black font-mono text-xs shrink-0 ${
                        op.rewardType === 'MUSK_COIN' ? 'text-[#FDE047]' : 'text-emerald-400'
                      }`}
                    >
                      +{op.rewardLabel}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {historyTab === 'purchases' && (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {overview.recentPurchases.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">No crate purchases recorded yet.</p>
              ) : (
                overview.recentPurchases.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-[#07030F] border border-purple-900/40 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">
                        {p.crateName} (${p.priceUsdt.toFixed(2)})
                      </p>
                      <p className="text-[10px] font-mono text-slate-400 truncate">
                        {p.network} · {p.status}
                      </p>
                    </div>
                    {['PENDING_PAYMENT', 'HASH_SUBMITTED', 'AWAITING_CONFIRMATIONS'].includes(p.status) ? (
                      <button
                        type="button"
                        onClick={() => void handleRecheckPurchase(p.id)}
                        disabled={checkingPurchaseId === p.id}
                        className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        {checkingPurchaseId === p.id ? 'Checking...' : 'Verify'}
                      </button>
                    ) : (
                      <span className="text-[10px] font-bold text-emerald-400 shrink-0">{p.status}</span>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {historyTab === 'withdrawals' && (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {overview.muskWithdrawals.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">No Musk Coin withdrawals yet.</p>
              ) : (
                overview.muskWithdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-xl bg-[#07030F] border border-purple-900/40 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#FDE047] truncate">
                        {w.amountMusk.toFixed(2)} MUSK (${w.referenceUsd.toFixed(2)} Ref · $0.00 Fee)
                      </p>
                      <p className="text-[10px] font-mono text-slate-400 truncate">
                        {w.network} · {w.walletAddress}
                      </p>
                      {w.rejectionReason && (
                        <p className="text-[10px] text-rose-300 mt-0.5">Reason: {w.rejectionReason}</p>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-black border shrink-0 ${
                        w.status === 'COMPLETED'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                          : w.status === 'REJECTED'
                          ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                          : 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                      }`}
                    >
                      {w.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Multi-Stage Crate Opening Experience */}
      <CrateOpeningModal
        crate={openingCrate}
        onClose={() => setOpeningCrate(null)}
        onCompleted={handleOpenCompleted}
      />

      {/* Verified On-Chain Premium Crate Checkout */}
      <CratePurchaseModal
        crate={purchasingCrate}
        onClose={() => setPurchasingCrate(null)}
        onVerifiedUnlock={async (_crateId, msg) => {
          setPurchasingCrate(null);
          showToast('Crate Unlocked!', msg, 'reward');
          await loadOverview();
        }}
      />
    </div>
  );
};
