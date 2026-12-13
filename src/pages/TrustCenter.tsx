import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  HelpCircle,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { workshopService } from '../services/workshopService';
import { TrustOverviewDto } from '../services/types';

interface TrustCenterProps {
  onBack: () => void;
}

export const TrustCenter: React.FC<TrustCenterProps> = ({ onBack }) => {
  const { showToast } = useGame();
  const [data, setData] = useState<TrustOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [section, setSection] = useState<'public' | 'mine' | 'support'>('public');

  // Support ticket form state
  const [category, setCategory] = useState<
    'DEPOSIT' | 'STARS_PAYMENT' | 'MEMBERSHIP' | 'WITHDRAWAL' | 'GENERAL'
  >('DEPOSIT');
  const [referenceId, setReferenceId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadTrustData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await workshopService.getTrustOverview();
      if (res.success && res.data) {
        setData(res.data);
      } else {
        showToast('Trust Center', res.error?.message || 'Failed to load Trust Center.', 'error');
      }
    } catch {
      showToast('Trust Center', 'Failed to reach Trust Center backend.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadTrustData();
    void workshopService.trackEvent({ eventName: 'TRUST_CENTER_VIEWED' });
  }, [loadTrustData]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 3 || message.trim().length < 5) {
      showToast('Missing Details', 'Please enter a subject and clear issue description.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await workshopService.submitSupportTicket({
        category,
        depositId: category === 'DEPOSIT' ? referenceId.trim() || undefined : undefined,
        orderId:
          category === 'STARS_PAYMENT' || category === 'MEMBERSHIP'
            ? referenceId.trim() || undefined
            : undefined,
        subject: subject.trim(),
        message: message.trim(),
      });

      if (res.success) {
        showToast('Ticket Submitted', res.data?.message || 'Support ticket submitted cleanly!', 'success');
        setSubject('');
        setMessage('');
        setReferenceId('');
        await loadTrustData();
        setSection('mine');
      } else {
        showToast('Ticket Error', res.error?.message || 'Failed to submit support ticket.', 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3.5 animate-in fade-in duration-200 pb-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0F2922] via-[#101827] to-[#170D2E] border border-emerald-400/40 p-3.5 shadow-[0_8px_28px_rgba(16,185,129,0.12)]">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>

          <button
            type="button"
            onClick={loadTrustData}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-[11px] font-bold text-emerald-300 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-black uppercase tracking-wider text-emerald-300 mb-1">
              <ShieldCheck className="w-3 h-3" /> Verified Live Records Only
            </div>
            <h1 className="text-lg font-black text-white">Trust &amp; Transparency Center</h1>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Real on-chain withdrawal proofs, blockchain verification stats, withdrawal requirements &amp; direct support.
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 bg-[#0B0E17]/75 p-1 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => setSection('public')}
            className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
              section === 'public'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Public Ledger
          </button>
          <button
            type="button"
            onClick={() => setSection('mine')}
            className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
              section === 'mine'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            My Receipts
          </button>
          <button
            type="button"
            onClick={() => setSection('support')}
            className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
              section === 'support'
                ? 'bg-[#F5B014] text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Help &amp; FAQs
          </button>
        </div>
      </div>

      {loading || !data ? (
        <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-8 flex flex-col items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
          <span className="text-xs font-medium">Loading verified ledger records...</span>
        </div>
      ) : section === 'public' ? (
        <div className="space-y-3">
          {/* Processing & Verification Metrics */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">
                Completed Withdrawals
              </div>
              <div className="text-lg font-black text-emerald-400 mt-0.5">
                {data.processingStatus.completedCount}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Pending queue: {data.processingStatus.pendingCount + data.processingStatus.approvedCount + data.processingStatus.processingCount}
              </div>
            </div>

            <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">
                Avg Review Time
              </div>
              <div className="text-lg font-black text-white mt-0.5">
                {data.processingStatus.avgProcessingMinutes !== null
                  ? data.processingStatus.avgProcessingMinutes >= 60
                    ? `${(data.processingStatus.avgProcessingMinutes / 60).toFixed(1)} hrs`
                    : `${data.processingStatus.avgProcessingMinutes} mins`
                  : 'No completed reviews yet'}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Manual admin verification
              </div>
            </div>

            <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">
                Verified Deposits
              </div>
              <div className="text-lg font-black text-sky-400 mt-0.5">
                {data.paymentVerificationStats.verifiedDepositsCount}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Confirming: {data.paymentVerificationStats.pendingDepositsCount} · Failed:{' '}
                {data.paymentVerificationStats.failedDepositsCount}
              </div>
            </div>

            <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">
                Telegram Stars Orders
              </div>
              <div className="text-lg font-black text-[#F5B014] mt-0.5">
                {data.paymentVerificationStats.starsOrdersCompleted}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Refunded: {data.paymentVerificationStats.starsOrdersRefunded}
              </div>
            </div>
          </div>

          {/* Transparent Valuation & Requirements Card */}
          <div className="rounded-2xl bg-[#141926] border border-amber-400/30 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-[#FDE047]">
              <Sparkles className="w-4 h-4 text-[#F5B014]" />
              Reward Accounting &amp; Withdrawal Rules
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {data.rewardAccounting.valuationNote}
            </p>
            <div className="space-y-1 pt-1">
              {data.rewardAccounting.withdrawalRequirements.map((req, idx) => (
                <div key={idx} className="flex items-start gap-2 text-[11px] text-slate-200">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{req}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Live Completed Payout History */}
          <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-black uppercase tracking-wider text-white">
                Verified Completed Withdrawals
              </h2>
              <span className="text-[10px] text-emerald-300 font-semibold">
                Real On-Chain Hashes
              </span>
            </div>

            {data.completedWithdrawals.length === 0 &&
            data.completedMuskWithdrawals.length === 0 ? (
              <div className="py-5 text-center text-xs text-slate-400">
                No completed withdrawals recorded in the database yet. Verified payouts appear here automatically once completed by an admin.
              </div>
            ) : (
              <div className="space-y-2">
                {data.completedWithdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-xl bg-[#0B0E17] border border-slate-800 p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>${w.amountUsdt.toFixed(2)} USDT</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">
                          {w.network}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {w.player} · {new Date(w.completedAt).toLocaleString()}
                      </div>
                    </div>
                    {w.explorerUrl ? (
                      <a
                        href={w.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] font-bold text-sky-300 shrink-0"
                      >
                        Explorer <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : w.txHash ? (
                      <span className="text-[10px] font-mono text-slate-400">
                        {w.txHash.slice(0, 10)}...
                      </span>
                    ) : null}
                  </div>
                ))}

                {data.completedMuskWithdrawals.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl bg-[#0B0E17] border border-amber-500/25 p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#FDE047] flex items-center gap-1.5">
                        <span>{m.amountMusk} MUSK COIN</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold">
                          {m.network} · 0% Fee
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {m.player} · {new Date(m.completedAt).toLocaleString()}
                      </div>
                    </div>
                    {m.explorerUrl ? (
                      <a
                        href={m.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/10 text-[10px] font-bold text-amber-300 shrink-0"
                      >
                        Proof <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : section === 'mine' ? (
        <div className="space-y-3">
          {!data.myActivity ? (
            <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-6 text-center text-xs text-slate-400">
              Sign in inside the Telegram Mini App to inspect your personal verification records and support tickets.
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-3.5 space-y-2">
                <h3 className="text-xs font-black uppercase text-white">Your Deposits</h3>
                {data.myActivity.deposits.length === 0 ? (
                  <p className="text-xs text-slate-400">No deposits recorded.</p>
                ) : (
                  data.myActivity.deposits.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl bg-[#0B0E17] border border-slate-800 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex justify-between font-bold text-white">
                        <span>
                          ${d.amountUsdt.toFixed(2)} {d.currency} ({d.network})
                        </span>
                        <span className="text-emerald-300">{d.status}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Confirmations: {d.confirmations}/{d.requiredConfirmations} ·{' '}
                        {new Date(d.createdAt).toLocaleString()}
                      </div>
                      {d.failureReason && (
                        <div className="text-[10px] text-rose-300">{d.failureReason}</div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-3.5 space-y-2">
                <h3 className="text-xs font-black uppercase text-white">
                  Your Telegram Stars Orders
                </h3>
                {data.myActivity.orders.length === 0 ? (
                  <p className="text-xs text-slate-400">No Royal Workshop purchases yet.</p>
                ) : (
                  data.myActivity.orders.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl bg-[#0B0E17] border border-slate-800 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex justify-between font-bold text-white">
                        <span>
                          {o.productName} ({o.priceStars} ⭐)
                        </span>
                        <span className="text-[#F5B014]">{o.status}</span>
                      </div>
                      {o.telegramPaymentChargeId && (
                        <div className="text-[10px] font-mono text-slate-400 break-all">
                          Charge: {o.telegramPaymentChargeId}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-3.5 space-y-2">
                <h3 className="text-xs font-black uppercase text-white">Your Support Tickets</h3>
                {data.myActivity.complaints.length === 0 ? (
                  <p className="text-xs text-slate-400">No support requests submitted.</p>
                ) : (
                  data.myActivity.complaints.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl bg-[#0B0E17] border border-slate-800 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex justify-between font-bold text-white">
                        <span>{c.subject}</span>
                        <span className="text-sky-300">{c.status}</span>
                      </div>
                      <p className="text-[11px] text-slate-300">{c.message}</p>
                      {c.adminResponse && (
                        <div className="text-[11px] text-emerald-300 bg-emerald-500/10 rounded-lg p-2 mt-1">
                          Admin Reply: {c.adminResponse}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        /* FAQs, Troubleshooting & Direct Support Form */
        <div className="space-y-3">
          {/* Official Support Link */}
          <div className="rounded-2xl bg-[#141926] border border-sky-500/35 p-3.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-black text-white">Official Telegram Support</div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                Direct human help: <span className="font-bold text-sky-300">{data.support.telegramUsername}</span> or send <span className="font-mono">/paysupport</span> to the bot.
              </div>
            </div>
            <a
              href={data.support.telegramUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 rounded-xl bg-sky-500 text-slate-950 font-black text-xs inline-flex items-center gap-1 shrink-0"
            >
              <Send className="w-3.5 h-3.5" /> Message
            </a>
          </div>

          {/* Deposit Troubleshooting Checklist */}
          <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-white">
              <Wrench className="w-4 h-4 text-[#F5B014]" /> Payment &amp; Wallet Troubleshooting
            </div>
            {data.troubleshooting.map((tip, idx) => (
              <div key={idx} className="text-[11px] text-slate-300 flex items-start gap-2">
                <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>{tip}</span>
              </div>
            ))}
          </div>

          {/* FAQs */}
          <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-black text-white">
              <HelpCircle className="w-4 h-4 text-emerald-400" /> Deposit &amp; Workshop FAQs
            </div>
            {data.faqs.map((f, idx) => (
              <div key={idx} className="rounded-xl bg-[#0B0E17] border border-slate-800 p-2.5 space-y-1">
                <div className="text-xs font-bold text-white">{f.q}</div>
                <div className="text-[11px] text-slate-300 leading-relaxed">{f.a}</div>
              </div>
            ))}
          </div>

          {/* Submit Support Ticket Form */}
          <form
            onSubmit={handleSubmitTicket}
            className="rounded-2xl bg-[#141926] border border-[#2D234D] p-3.5 space-y-2.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-black text-white">
              <MessageSquarePlus className="w-4 h-4 text-[#F5B014]" /> Open Payment / Support Ticket
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="rounded-xl bg-[#0B0E17] border border-slate-700 px-2.5 py-2 text-xs text-white"
              >
                <option value="DEPOSIT">Deposit Issue</option>
                <option value="STARS_PAYMENT">Telegram Stars / Refund</option>
                <option value="MEMBERSHIP">Royal Membership</option>
                <option value="WITHDRAWAL">Withdrawal Question</option>
                <option value="GENERAL">General Help</option>
              </select>

              <input
                type="text"
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                placeholder="Order / Deposit / Tx ID (opt)"
                className="rounded-xl bg-[#0B0E17] border border-slate-700 px-2.5 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>

            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Short summary (e.g. TRC20 deposit confirming 30m)"
              className="w-full rounded-xl bg-[#0B0E17] border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500"
              required
            />

            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Include network, exact amount sent, or Telegram Stars order ID..."
              className="w-full rounded-xl bg-[#0B0E17] border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 resize-none"
              required
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#F5B014] to-amber-500 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Submitting Ticket...' : 'Submit Ticket to Admins'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
