import React, { useCallback, useEffect, useState } from 'react';
import {
  Package,
  RefreshCw,
  Save,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  DollarSign,
  TrendingUp,
  Coins,
  History,
  CreditCard,
} from 'lucide-react';
import { adminApi } from '../services/adminApiClient';
import { Badge } from '../components/Badge';

export const CratesPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [subTab, setSubTab] = useState<'crates' | 'withdrawals' | 'purchases' | 'openings' | 'economics'>('crates');

  // Crate edit buffers keyed by crate ID
  const [editedCrates, setEditedCrates] = useState<Record<string, any>>({});
  const [savingCrateId, setSavingCrateId] = useState<string | null>(null);

  // Economics reserve buffer
  const [reserveUsdtInput, setReserveUsdtInput] = useState<string>('250');
  const [guaranteedRedemption, setGuaranteedRedemption] = useState<boolean>(false);
  const [isSavingEcon, setIsSavingEcon] = useState(false);

  // Withdrawal review modal state
  const [completingWd, setCompletingWd] = useState<any>(null);
  const [wdTxHash, setWdTxHash] = useState('');
  const [rejectingWd, setRejectingWd] = useState<any>(null);
  const [wdRejectReason, setWdRejectReason] = useState('');
  const [isReviewingWd, setIsReviewingWd] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await adminApi.getCratesOverview();
      if (res.success && res.data) {
        setData(res.data);
        const buffers: Record<string, any> = {};
        for (const c of res.data.crates || []) {
          buffers[c.id] = JSON.parse(JSON.stringify(c));
        }
        setEditedCrates(buffers);
        if (res.data.economics) {
          setReserveUsdtInput(String(res.data.economics.reserveUsdt ?? 250));
          setGuaranteedRedemption(Boolean(res.data.economics.isGuaranteedRedemption));
        }
      } else {
        setFeedback({ type: 'error', text: res.error || 'Failed to load crates overview' });
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveCrate = async (crateId: string) => {
    const draft = editedCrates[crateId];
    if (!draft) return;

    const hasNegative = (draft.rewardPools || []).some(
      (r: any) => !Number.isFinite(Number(r.probabilityPct || 0)) || Number(r.probabilityPct || 0) < 0
    );
    if (hasNegative) {
      setFeedback({
        type: 'error',
        text: `${draft.name} probabilities cannot be negative.`,
      });
      return;
    }

    setSavingCrateId(crateId);
    setFeedback(null);
    try {
      const res = await adminApi.updateCrateConfig(crateId, {
        isActive: draft.isActive,
        priceUsdt: Number(draft.priceUsdt || 0),
        dailyResetHours: Number(draft.dailyResetHours || 0),
        requiredAdsCount: Number(draft.requiredAdsCount || 0),
        requiredReferrals: Number(draft.requiredReferrals || 0),
        rewardPools: draft.rewardPools.map((rp: any) => ({
          id: rp.id,
          rewardKey: rp.rewardKey,
          label: rp.label,
          amountPoops: Number(rp.amountPoops || 0),
          amountMusk: Number(rp.amountMusk || 0),
          probabilityPct: Number(rp.probabilityPct || 0),
          isActive: rp.isActive !== false,
        })),
      });
      if (res.success && res.data) {
        setFeedback({ type: 'success', text: res.data.message });
        await loadData();
      } else {
        setFeedback({ type: 'error', text: res.error || 'Failed to save crate configuration' });
      }
    } finally {
      setSavingCrateId(null);
    }
  };

  const handleSaveEconomics = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingEcon(true);
    setFeedback(null);
    try {
      const res = await adminApi.updateCrateEconomics({
        reserveUsdt: Number(reserveUsdtInput || 0),
        isGuaranteedRedemption: guaranteedRedemption,
      });
      if (res.success && res.data) {
        setFeedback({ type: 'success', text: res.data.message });
        await loadData();
      } else {
        setFeedback({ type: 'error', text: res.error || 'Failed to save economic settings' });
      }
    } finally {
      setIsSavingEcon(false);
    }
  };

  const handleWdAction = async (
    id: string,
    action: 'APPROVE' | 'PROCESSING' | 'COMPLETE' | 'REJECT',
    extra?: { txHash?: string; rejectionReason?: string }
  ) => {
    setIsReviewingWd(true);
    setFeedback(null);
    try {
      const res = await adminApi.reviewMuskWithdrawal(id, { action, ...extra });
      if (res.success && res.data) {
        setFeedback({ type: 'success', text: res.data.message });
        setCompletingWd(null);
        setRejectingWd(null);
        setWdTxHash('');
        setWdRejectReason('');
        await loadData();
      } else {
        setFeedback({ type: 'error', text: res.error || 'Withdrawal review action failed' });
      }
    } finally {
      setIsReviewingWd(false);
    }
  };

  const summary = data?.summary;
  const economics = data?.economics;

  return (
    <div className="space-y-6 pb-10">
      {feedback && (
        <div
          className={`rounded-2xl p-4 border flex items-center justify-between gap-3 text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-2xl bg-[#0F0820] border border-purple-900/40 p-4">
          <span className="text-xs text-slate-400">Total Openings</span>
          <p className="text-2xl font-black font-mono text-white mt-1">
            {(summary?.totalOpenings ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl bg-[#0F0820] border border-purple-900/40 p-4">
          <span className="text-xs text-slate-400">TOM Coins Distributed</span>
          <p className="text-2xl font-black font-mono text-emerald-400 mt-1">
            {(summary?.totalTomDistributed ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl bg-[#0F0820] border border-purple-900/40 p-4">
          <span className="text-xs text-slate-400">Musk Coins Distributed</span>
          <p className="text-2xl font-black font-mono text-amber-300 mt-1">
            {(summary?.totalMuskDistributed ?? 0).toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl bg-[#0F0820] border border-purple-900/40 p-4">
          <span className="text-xs text-slate-400">Premium Crate Revenue</span>
          <p className="text-2xl font-black font-mono text-sky-300 mt-1">
            ${(summary?.totalRevenueUsdt ?? 0).toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl bg-[#0F0820] border border-amber-500/40 p-4">
          <span className="text-xs text-amber-300 font-bold">Musk Liability Exposure</span>
          <p className="text-2xl font-black font-mono text-white mt-1">
            ${(economics?.maxExposureUsd ?? 0).toFixed(2)}
          </p>
        </div>
      </div>

      {/* Sub-Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'crates' as const, label: '6 Crate Tiers & Odds', icon: Package },
            {
              id: 'withdrawals' as const,
              label: `Musk Withdrawals (${summary?.pendingMuskWithdrawalsCount ?? 0} Pending)`,
              icon: Coins,
            },
            { id: 'purchases' as const, label: 'Purchase Verifications', icon: CreditCard },
            { id: 'openings' as const, label: 'Opening History', icon: History },
            { id: 'economics' as const, label: 'Sustainability & Reserves', icon: TrendingUp },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border cursor-pointer ${
                  subTab === tab.id
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-[#0F0820] border-purple-900/40 text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={isLoading}
          className="px-3.5 py-2 rounded-xl bg-purple-950 hover:bg-purple-900 border border-purple-700/50 text-xs font-bold text-purple-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* 1. Crate Tiers & Unrestricted Odds Editor */}
      {subTab === 'crates' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {(data?.crates || []).map((c: any) => {
            const draft = editedCrates[c.id] || c;
            const totalPct = (draft.rewardPools || [])
              .filter((r: any) => r.isActive !== false)
              .reduce((s: number, r: any) => s + Number(r.probabilityPct || 0), 0);
            const isExact100 = Math.abs(totalPct - 100) <= 0.001;

            return (
              <div
                key={c.id}
                className="rounded-2xl bg-[#0F0820] border border-purple-900/50 p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-extrabold text-white">{c.name}</h3>
                      <Badge status={draft.isActive ? 'ACTIVE' : 'DISABLED'} />
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Category: {c.category} · Opened {c.stats?.totalOpenings || 0} times ·{' '}
                      {c.stats?.paidRevenueUsdt > 0 ? `$${c.stats.paidRevenueUsdt.toFixed(2)} revenue` : `${(c.stats?.totalTomDistributed || 0).toLocaleString()} TOM out`}
                    </p>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.isActive)}
                      onChange={(e) =>
                        setEditedCrates((prev) => ({
                          ...prev,
                          [c.id]: { ...draft, isActive: e.target.checked },
                        }))
                      }
                      className="accent-amber-400 w-4 h-4"
                    />
                    <span>Enabled</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {c.category === 'PAID_PREMIUM' && (
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Price ($ USDT)</label>
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={draft.priceUsdt}
                        onChange={(e) =>
                          setEditedCrates((prev) => ({
                            ...prev,
                            [c.id]: { ...draft, priceUsdt: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg bg-[#080312] border border-purple-800/60 px-2.5 py-1.5 text-white font-mono"
                      />
                    </div>
                  )}
                  {c.category === 'FREE_DAILY' && (
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Reset Hours</label>
                      <input
                        type="number"
                        min={0}
                        value={draft.dailyResetHours}
                        onChange={(e) =>
                          setEditedCrates((prev) => ({
                            ...prev,
                            [c.id]: { ...draft, dailyResetHours: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg bg-[#080312] border border-purple-800/60 px-2.5 py-1.5 text-white font-mono"
                      />
                    </div>
                  )}
                  {c.category === 'AD_MISSION' && (
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Required Ads</label>
                      <input
                        type="number"
                        min={0}
                        value={draft.requiredAdsCount}
                        onChange={(e) =>
                          setEditedCrates((prev) => ({
                            ...prev,
                            [c.id]: { ...draft, requiredAdsCount: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg bg-[#080312] border border-purple-800/60 px-2.5 py-1.5 text-white font-mono"
                      />
                    </div>
                  )}
                  {c.category === 'REFERRAL' && (
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">Required Invites</label>
                      <input
                        type="number"
                        min={0}
                        value={draft.requiredReferrals}
                        onChange={(e) =>
                          setEditedCrates((prev) => ({
                            ...prev,
                            [c.id]: { ...draft, requiredReferrals: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg bg-[#080312] border border-purple-800/60 px-2.5 py-1.5 text-white font-mono"
                      />
                    </div>
                  )}
                </div>

                {/* Reward Pools Matrix */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                    <span className="font-bold text-purple-200">Reward Pool Probabilities (Unrestricted)</span>
                    <span
                      className={`font-mono font-black ${
                        isExact100 ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      Total: {Number(totalPct.toFixed(4))}%
                      {!isExact100 && totalPct > 0 ? ' (Proportional weights)' : ''}
                    </span>
                  </div>

                  {(draft.rewardPools || []).map((rp: any, idx: number) => (
                    <div
                      key={rp.rewardKey}
                      className={`grid grid-cols-12 gap-2 items-center rounded-xl bg-[#080312] border border-purple-900/50 p-2 text-xs ${
                        rp.isActive === false ? 'opacity-50' : ''
                      }`}
                    >
                      <div className="col-span-5 flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={rp.isActive !== false}
                          title="Enable or disable this reward tier"
                          onChange={(e) => {
                            const pools = [...draft.rewardPools];
                            pools[idx] = { ...rp, isActive: e.target.checked };
                            setEditedCrates((prev) => ({ ...prev, [c.id]: { ...draft, rewardPools: pools } }));
                          }}
                          className="accent-amber-400 w-3.5 h-3.5 shrink-0 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={rp.label}
                          onChange={(e) => {
                            const pools = [...draft.rewardPools];
                            pools[idx] = { ...rp, label: e.target.value };
                            setEditedCrates((prev) => ({ ...prev, [c.id]: { ...draft, rewardPools: pools } }));
                          }}
                          className="w-full rounded-lg bg-[#140B29] border border-purple-800/50 px-2 py-1 text-white"
                        />
                      </div>
                      <div className="col-span-4">
                        {rp.rewardType === 'MUSK_COIN' ? (
                          <input
                            type="number"
                            step="any"
                            min={0}
                            value={rp.amountMusk}
                            onChange={(e) => {
                              const pools = [...draft.rewardPools];
                              pools[idx] = { ...rp, amountMusk: e.target.value };
                              setEditedCrates((prev) => ({ ...prev, [c.id]: { ...draft, rewardPools: pools } }));
                            }}
                            className="w-full rounded-lg bg-[#140B29] border border-amber-500/40 px-2 py-1 text-amber-300 font-mono"
                            title="Musk Coin amount"
                          />
                        ) : (
                          <input
                            type="number"
                            step="any"
                            min={0}
                            value={rp.amountPoops}
                            onChange={(e) => {
                              const pools = [...draft.rewardPools];
                              pools[idx] = { ...rp, amountPoops: e.target.value };
                              setEditedCrates((prev) => ({ ...prev, [c.id]: { ...draft, rewardPools: pools } }));
                            }}
                            className="w-full rounded-lg bg-[#140B29] border border-purple-800/50 px-2 py-1 text-emerald-300 font-mono"
                            title="TOM Coin amount"
                          />
                        )}
                      </div>
                      <div className="col-span-3 flex items-center gap-1">
                        <input
                          type="number"
                          step="any"
                          min={0}
                          value={rp.probabilityPct}
                          onChange={(e) => {
                            const pools = [...draft.rewardPools];
                            pools[idx] = { ...rp, probabilityPct: e.target.value };
                            setEditedCrates((prev) => ({ ...prev, [c.id]: { ...draft, rewardPools: pools } }));
                          }}
                          className="w-full rounded-lg bg-[#140B29] border border-purple-800/50 px-2 py-1 text-white font-mono text-right"
                        />
                        <span className="text-slate-400">%</span>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={savingCrateId === c.id}
                  onClick={() => void handleSaveCrate(c.id)}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingCrateId === c.id ? 'Saving...' : `Save ${c.name}`}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* 2. Musk Coin Withdrawal Queue (Manual Review Only) */}
      {subTab === 'withdrawals' && (
        <div className="rounded-2xl bg-[#0F0820] border border-purple-900/50 p-5 space-y-4">
          <h3 className="text-base font-extrabold text-white">
            Musk Coin Free-Fee Withdrawal Requests (Manual Approval Required)
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-purple-900/40 text-purple-300 uppercase text-[10px]">
                  <th className="py-2.5 pr-3">Player</th>
                  <th className="py-2.5 pr-3">Amount / Ref</th>
                  <th className="py-2.5 pr-3">Fee</th>
                  <th className="py-2.5 pr-3">Wallet / Network</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-900/20">
                {(data?.muskWithdrawals || []).map((w: any) => (
                  <tr key={w.id}>
                    <td className="py-2.5 pr-3">
                      <span className="font-bold text-white block">{w.username}</span>
                      <span className="font-mono text-[10px] text-slate-400">{w.telegramId}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      <span className="font-bold text-amber-300 block">{w.amountMusk.toFixed(2)} MUSK</span>
                      <span className="text-[10px] text-slate-400">${w.referenceUsd.toFixed(2)} Ref</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-emerald-400 font-bold">
                      ${w.feeUsdt.toFixed(2)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      <span className="text-white block">{w.network}</span>
                      <span className="text-[10px] text-slate-400">{w.walletAddress}</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge status={w.status} />
                      {w.txHash && (
                        <span className="block font-mono text-[10px] text-emerald-300 mt-1">
                          {w.txHash.slice(0, 12)}…
                        </span>
                      )}
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {w.status === 'PENDING' && (
                          <button
                            type="button"
                            disabled={isReviewingWd}
                            onClick={() => void handleWdAction(w.id, 'APPROVE')}
                            className="px-2 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 font-bold cursor-pointer"
                          >
                            Allow
                          </button>
                        )}
                        {(w.status === 'PENDING' || w.status === 'APPROVED') && (
                          <button
                            type="button"
                            disabled={isReviewingWd}
                            onClick={() => void handleWdAction(w.id, 'PROCESSING')}
                            className="px-2 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 font-bold cursor-pointer"
                          >
                            Process
                          </button>
                        )}
                        {['PENDING', 'APPROVED', 'PROCESSING'].includes(w.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() => setCompletingWd(w)}
                              className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold cursor-pointer"
                            >
                              Complete (txHash)
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectingWd(w)}
                              className="px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold cursor-pointer"
                            >
                              Decline
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. Paid Crate Purchase Verifications */}
      {subTab === 'purchases' && (
        <div className="rounded-2xl bg-[#0F0820] border border-purple-900/50 p-5 space-y-4">
          <h3 className="text-base font-extrabold text-white">Premium Crate Purchase & Blockchain Status</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-purple-900/40 text-purple-300 uppercase text-[10px]">
                  <th className="py-2.5 pr-3">Player</th>
                  <th className="py-2.5 pr-3">Crate</th>
                  <th className="py-2.5 pr-3">Price / Network</th>
                  <th className="py-2.5 pr-3">txHash</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-900/20">
                {(data?.recentPurchases || []).map((p: any) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3">
                      <span className="font-bold text-white block">{p.username}</span>
                      <span className="font-mono text-[10px] text-slate-400">{p.telegramId}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-amber-300">{p.crateName}</td>
                    <td className="py-2.5 pr-3 font-mono text-white">
                      ${p.priceUsdt.toFixed(2)} ({p.network})
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">{p.txHash || '-'}</td>
                    <td className="py-2.5 pr-3">
                      <Badge status={p.status} />
                    </td>
                    <td className="py-2.5 text-slate-400">
                      {new Date(p.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. Crate Opening History */}
      {subTab === 'openings' && (
        <div className="rounded-2xl bg-[#0F0820] border border-purple-900/50 p-5 space-y-4">
          <h3 className="text-base font-extrabold text-white">Recent Crate Openings Audit Log</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-purple-900/40 text-purple-300 uppercase text-[10px]">
                  <th className="py-2.5 pr-3">Player</th>
                  <th className="py-2.5 pr-3">Crate</th>
                  <th className="py-2.5 pr-3">Reward</th>
                  <th className="py-2.5 pr-3">Odds Rolled</th>
                  <th className="py-2.5 pr-3">Tx Ref</th>
                  <th className="py-2.5">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-900/20">
                {(data?.recentOpenings || []).map((op: any) => (
                  <tr key={op.id}>
                    <td className="py-2.5 pr-3">
                      <span className="font-bold text-white block">{op.username}</span>
                      <span className="font-mono text-[10px] text-slate-400">{op.telegramId}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-purple-200">{op.crateName}</td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-amber-300">{op.rewardLabel}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">{op.probabilityUsed}%</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-400">{op.transactionRef}</td>
                    <td className="py-2.5 text-slate-400">{new Date(op.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. Economic Sustainability & Prize Reserve Monitor */}
      {subTab === 'economics' && economics && (
        <div className="space-y-4">
          {economics.warnings?.length > 0 && (
            <div className="rounded-2xl bg-amber-950/50 border border-amber-500/50 p-4 space-y-1.5 text-xs text-amber-200">
              <div className="font-black text-amber-300 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" />
                <span>Sustainability & Liability Warnings</span>
              </div>
              {economics.warnings.map((w: string, idx: number) => (
                <p key={idx}>• {w}</p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={handleSaveEconomics}
              className="rounded-2xl bg-[#0F0820] border border-purple-900/50 p-5 space-y-4 text-xs"
            >
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-amber-400" />
                <span>Prize Reserve & Liability Controls</span>
              </h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#080312] border border-purple-900/50">
                  <span className="text-slate-400 block">Reserve Coverage</span>
                  <span className="text-xl font-black font-mono text-emerald-400">
                    {economics.reserveCoveragePct}%
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#080312] border border-purple-900/50">
                  <span className="text-slate-400 block">Can Honor Guaranteed $10</span>
                  <span
                    className={`text-xl font-black font-mono ${
                      economics.canHonorGuaranteedRedemption ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {economics.canHonorGuaranteedRedemption ? 'YES' : 'REF ONLY'}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Dedicated Prize Reserve ($ USDT)
                </label>
                <input
                  type="number"
                  step="10"
                  min={0}
                  value={reserveUsdtInput}
                  onChange={(e) => setReserveUsdtInput(e.target.value)}
                  className="w-full rounded-xl bg-[#080312] border border-purple-800/60 px-3 py-2 text-sm font-mono text-white"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#080312] border border-purple-900/50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={guaranteedRedemption}
                  onChange={(e) => setGuaranteedRedemption(e.target.checked)}
                  className="accent-amber-400 w-4 h-4 mt-0.5"
                />
                <div>
                  <span className="font-bold text-white block">
                    Mark $10 Musk Coin Redemption Reserve Backed
                  </span>
                  <span className="text-slate-400 text-[11px]">
                    Enable only when dedicated prize reserves exceed maximum outstanding Musk liabilities.
                  </span>
                </div>
              </label>

              <button
                type="submit"
                disabled={isSavingEcon}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-50"
              >
                {isSavingEcon ? 'Saving...' : 'Save Reserve Settings'}
              </button>
            </form>

            <div className="rounded-2xl bg-[#0F0820] border border-purple-900/50 p-5 space-y-3 text-xs">
              <h3 className="text-base font-extrabold text-white">Paid Tier Unit Economics</h3>
              <div className="space-y-2.5">
                {(economics.tierEconomics || []).map((t: any) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-xl bg-[#080312] border border-purple-900/50 space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-white">{t.name}</span>
                      <span className={t.isUnitPositive ? 'text-emerald-400' : 'text-rose-400'}>
                        {t.marginPct}% Net Margin
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-400 font-mono">
                      <span>Price: ${t.priceUsdt.toFixed(2)}</span>
                      <span>Musk EV: ${t.expectedMuskCostUsd.toFixed(2)}</span>
                      <span>Gas Buffer: ${t.estimatedGasBufferUsd.toFixed(2)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Complete Musk Withdrawal Modal */}
      {completingWd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-md rounded-2xl bg-[#120A24] border border-emerald-500/40 p-5 space-y-4 text-xs">
            <h4 className="text-base font-black text-white">Complete Musk Coin Withdrawal</h4>
            <p className="text-slate-300">
              Confirm on-chain payout of <strong>{completingWd.amountMusk.toFixed(2)} MUSK</strong> to{' '}
              <code className="text-amber-300">{completingWd.walletAddress}</code> ({completingWd.network}).
            </p>
            <input
              type="text"
              value={wdTxHash}
              onChange={(e) => setWdTxHash(e.target.value)}
              placeholder="Paste verified blockchain txHash"
              className="w-full rounded-xl bg-[#080312] border border-purple-800/60 px-3 py-2 font-mono text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCompletingWd(null)}
                className="flex-1 py-2 rounded-xl bg-slate-800 text-slate-200 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isReviewingWd}
                onClick={() => void handleWdAction(completingWd.id, 'COMPLETE', { txHash: wdTxHash })}
                className="flex-1 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black cursor-pointer"
              >
                Confirm Completed
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Musk Withdrawal Modal */}
      {rejectingWd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-md rounded-2xl bg-[#120A24] border border-rose-500/40 p-5 space-y-4 text-xs">
            <h4 className="text-base font-black text-white">Reject Musk Coin Withdrawal</h4>
            <p className="text-slate-300">
              Rejecting refunds locked <strong>{rejectingWd.amountMusk.toFixed(2)} MUSK</strong> back to player balance.
            </p>
            <input
              type="text"
              value={wdRejectReason}
              onChange={(e) => setWdRejectReason(e.target.value)}
              placeholder="Enter rejection reason"
              className="w-full rounded-xl bg-[#080312] border border-purple-800/60 px-3 py-2 text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRejectingWd(null)}
                className="flex-1 py-2 rounded-xl bg-slate-800 text-slate-200 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isReviewingWd}
                onClick={() =>
                  void handleWdAction(rejectingWd.id, 'REJECT', { rejectionReason: wdRejectReason })
                }
                className="flex-1 py-2 rounded-xl bg-rose-500 text-white font-black cursor-pointer"
              >
                Reject & Refund
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
