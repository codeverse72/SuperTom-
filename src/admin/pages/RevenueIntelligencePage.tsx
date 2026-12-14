import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Coins,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import { adminApi } from '../services/adminApiClient';
import { AdminRevenueIntelligenceDto } from '../types/admin';

export const RevenueIntelligencePage: React.FC = () => {
  const [data, setData] = useState<AdminRevenueIntelligenceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadIntelligence = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getRevenueIntelligence();
      if (res.success && res.data) {
        setData(res.data);
      } else {
        setError(res.error || 'Failed to load revenue intelligence metrics.');
      }
    } catch {
      setError('Failed to connect to intelligence API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIntelligence();
  }, [loadIntelligence]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white">
            SuperTom 2.0 — Revenue Intelligence
          </h2>
          <p className="text-xs text-slate-400">
            Live engagement, conversion, payment reliability, and separated accounting liabilities from Supabase.
          </p>
        </div>

        <button
          onClick={loadIntelligence}
          className="px-3.5 py-2 rounded-xl bg-purple-950/60 border border-purple-500/30 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Snapshot
        </button>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-950/60 border border-rose-500/40 p-4 text-xs font-bold text-rose-300">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-12 flex items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
          <span>Computing live metrics...</span>
        </div>
      ) : data ? (
        <>
          {/* Section 1: Active User Cohorts */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Registered Users</span>
                <Users className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-black text-white mt-1 font-mono">
                {data.users.registeredUsers.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Total accounts</div>
            </div>

            <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Daily Active (DAU)</span>
                <Activity className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-black text-emerald-400 mt-1 font-mono">
                {data.users.dau.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Last 24 hours</div>
            </div>

            <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Weekly Active (WAU)</span>
                <Activity className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-black text-sky-400 mt-1 font-mono">
                {data.users.wau.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Last 7 days</div>
            </div>

            <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Monthly Active (MAU)</span>
                <Activity className="w-4 h-4 text-purple-300" />
              </div>
              <div className="text-2xl font-black text-purple-200 mt-1 font-mono">
                {data.users.mau.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Last 30 days</div>
            </div>
          </div>

          {/* Section 2: Monetization, Purchasers & Deposits */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-[#120923] border border-amber-500/30 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>First-Time Purchasers</span>
                <TrendingUp className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-black text-white mt-1 font-mono">
                {data.monetization.firstTimePurchasers.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">1 completed Stars order</div>
            </div>

            <div className="rounded-2xl bg-[#120923] border border-amber-500/30 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Repeat Purchasers</span>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-black text-emerald-400 mt-1 font-mono">
                {data.monetization.repeatPurchasers.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">2+ completed orders</div>
            </div>

            <div className="rounded-2xl bg-[#120923] border border-emerald-500/30 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Verified Depositors</span>
                <CreditCard className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-black text-white mt-1 font-mono">
                {data.monetization.verifiedDepositors.toLocaleString()}
              </div>
              <div className="text-[11px] text-emerald-300 mt-1">
                Total: ${data.monetization.totalVerifiedDepositUsd.toFixed(2)} USDT
              </div>
            </div>

            <div className="rounded-2xl bg-[#120923] border border-emerald-500/30 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Averages (Dep / Stars)</span>
                <Coins className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-xl font-black text-amber-300 mt-1 font-mono">
                ${data.monetization.avgDepositUsd.toFixed(2)} / {data.monetization.avgPurchaseStars} ⭐
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {data.monetization.completedStarsOrders} Stars orders ({data.monetization.completedStarsRevenueXtr} ⭐)
              </div>
            </div>
          </div>

          {/* Section 3: Funnel Rates, Payment Health & Liabilities */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-5 space-y-3">
              <h3 className="text-sm font-black text-white uppercase flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-amber-400" /> Conversion &amp; Payment Health
              </h3>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#090414] border border-purple-900/30 p-3">
                  <div className="text-slate-400">Store Conversion</div>
                  <div className="text-xl font-black text-emerald-400 mt-1 font-mono">
                    {data.funnelAndHealth.storeConversionPct}%
                  </div>
                </div>

                <div className="rounded-xl bg-[#090414] border border-purple-900/30 p-3">
                  <div className="text-slate-400">Checkout Abandonment</div>
                  <div className="text-xl font-black text-amber-300 mt-1 font-mono">
                    {data.funnelAndHealth.checkoutAbandonmentPct}%
                  </div>
                </div>

                <div className="rounded-xl bg-[#090414] border border-purple-900/30 p-3">
                  <div className="text-slate-400">Failed Payment Rate</div>
                  <div className="text-xl font-black text-rose-400 mt-1 font-mono">
                    {data.funnelAndHealth.failedPaymentPct}%
                  </div>
                </div>

                <div className="rounded-xl bg-[#090414] border border-purple-900/30 p-3">
                  <div className="text-slate-400">Withdrawal Completion</div>
                  <div className="text-xl font-black text-sky-400 mt-1 font-mono">
                    {data.funnelAndHealth.withdrawalCompletionPct}%
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {data.funnelAndHealth.completedWithdrawalsCount}/
                    {data.funnelAndHealth.totalWithdrawalsCount} paid
                  </div>
                </div>

                <div className="rounded-xl bg-[#090414] border border-purple-900/30 p-3 col-span-2">
                  <div className="text-slate-400">Stars Refund Rate</div>
                  <div className="text-xl font-black text-purple-200 mt-1 font-mono">
                    {data.funnelAndHealth.refundRatePct}% ({data.funnelAndHealth.refundedOrdersCount} refunded orders)
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#120923] border border-rose-500/30 p-5 space-y-3">
              <h3 className="text-sm font-black text-white uppercase flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" /> Outstanding Reward Liability &amp; Ledger
              </h3>

              <div className="space-y-2.5 text-xs">
                <div className="rounded-xl bg-[#090414] border border-purple-900/30 p-3 flex justify-between">
                  <span className="text-slate-400">Outstanding In-App TomCoins</span>
                  <span className="font-mono font-black text-white">
                    {data.liabilitiesAndAccounting.outstandingRewardLiabilityPoops.toLocaleString()} TOM (≈ $
                    {data.liabilitiesAndAccounting.outstandingRewardLiabilityUsd.toFixed(2)})
                  </span>
                </div>

                <div className="rounded-xl bg-[#090414] border border-purple-900/30 p-3 flex justify-between">
                  <span className="text-slate-400">Pending / Queued Withdrawals</span>
                  <span className="font-mono font-black text-amber-300">
                    ${data.liabilitiesAndAccounting.pendingWithdrawalsUsd.toFixed(2)} USDT
                  </span>
                </div>

                <div className="rounded-xl bg-[#090414] border border-purple-900/30 p-3 flex justify-between">
                  <span className="text-slate-400">Completed Payouts Settled</span>
                  <span className="font-mono font-black text-emerald-300">
                    ${data.liabilitiesAndAccounting.completedWithdrawalsUsd.toFixed(2)} USDT
                  </span>
                </div>

                <div className="rounded-xl bg-[#090414] border border-purple-900/30 p-3 flex justify-between">
                  <span className="text-slate-400">Net Telegram Stars Revenue</span>
                  <span className="font-mono font-black text-[#F5B014]">
                    {data.liabilitiesAndAccounting.starsNetXtr.toLocaleString()} ⭐ XTR
                  </span>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {data.liabilitiesAndAccounting.disclaimer}
                </p>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
