import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  Wallet,
  Sparkles,
} from 'lucide-react';
import { CratePurchaseIntentDto, CrateTierDto, PaymentMethodDto } from '../services/types';
import { paymentService } from '../services/paymentService';
import { crateService } from '../services/crateService';
import { CrateChestArt } from './CrateChestArt';
import { QRCode } from './QRCode';
import { useTonConnect } from '../hooks/useTonConnect';
import { sound } from '../utils/sound';

interface CratePurchaseModalProps {
  crate: CrateTierDto | null;
  onClose: () => void;
  onVerifiedUnlock: (crateTypeId: string, message: string) => void;
}

export const CratePurchaseModal: React.FC<CratePurchaseModalProps> = ({
  crate,
  onClose,
  onVerifiedUnlock,
}) => {
  const [methods, setMethods] = useState<PaymentMethodDto[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState<string>('USDT_TRC20');
  const [intent, setIntent] = useState<CratePurchaseIntentDto | null>(null);
  const [isLoadingMethods, setIsLoadingMethods] = useState(false);
  const [isCreatingIntent, setIsCreatingIntent] = useState(false);
  const [txHashInput, setTxHashInput] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const {
    isConnected: isTonConnected,
    connectWallet: connectTonWallet,
    sendTonTransaction,
  } = useTonConnect(Boolean(crate));

  useEffect(() => {
    if (!crate) {
      setIntent(null);
      setTxHashInput('');
      setErrorMsg(null);
      setStatusMessage(null);
      return;
    }

    setIsLoadingMethods(true);
    paymentService
      .getPaymentMethods()
      .then((res) => {
        if (res.success && res.data?.methods) {
          const available = res.data.methods.filter((m) => m.isAvailable);
          setMethods(available);
          if (available.length > 0) {
            const preferred = available.find((m) => m.id === 'USDT_TRC20') || available[0];
            setSelectedMethodId(preferred.id);
          }
        }
      })
      .finally(() => setIsLoadingMethods(false));
  }, [crate?.id]);

  if (!crate) return null;

  const selectedMethod = methods.find((m) => m.id === selectedMethodId) || methods[0];

  const handleCopy = (label: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedKey(label);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleInitiateCheckout = async () => {
    if (!selectedMethod) return;
    setIsCreatingIntent(true);
    setErrorMsg(null);
    setStatusMessage(null);
    try {
      const res = await crateService.createPurchaseIntent(
        crate.id,
        selectedMethod.id,
        selectedMethod.network
      );
      if (res.success && res.data) {
        setIntent(res.data);
      } else {
        setErrorMsg(res.error?.message || 'Unable to start crate payment session.');
      }
    } finally {
      setIsCreatingIntent(false);
    }
  };

  const handleVerifyPayment = async (overrideTxHash?: string) => {
    if (!intent) return;
    setIsVerifying(true);
    setErrorMsg(null);
    setStatusMessage(null);
    try {
      const res = await crateService.verifyPurchasePayment(
        intent.purchaseId,
        overrideTxHash?.trim() || txHashInput.trim() || undefined
      );

      if (!res.success || !res.data) {
        setErrorMsg(res.error?.message || 'On-chain verification failed. No crate was unlocked.');
        return;
      }

      if (res.data.verified) {
        sound.playReward();
        onVerifiedUnlock(crate.id, res.data.message);
        return;
      }

      setStatusMessage(res.data.message || `Payment status: ${res.data.status}. Checking confirmations...`);
    } finally {
      setIsVerifying(false);
    }
  };

  const handlePayWithTonConnect = async () => {
    if (!intent) return;
    setErrorMsg(null);
    if (!isTonConnected) {
      await connectTonWallet().catch(() => {});
      return;
    }
    try {
      const boc = await sendTonTransaction(
        intent.receivingAddress,
        intent.rawUnits,
        intent.paymentReference
      );
      setStatusMessage('Transaction broadcast to TON! Verifying on-chain...');
      await handleVerifyPayment(boc || undefined);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'TON wallet transaction was cancelled.');
    }
  };

  const openExternalWallet = (url?: string) => {
    if (!url) return;
    const webApp = window.Telegram?.WebApp;
    if (webApp?.openLink && url.startsWith('https://')) {
      webApp.openLink(url, { try_instant_view: false });
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      data-blocking-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 bg-[#06030C]/90 backdrop-blur-md overflow-y-auto"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#170D2E] to-[#0B0615] border border-[#F5B014]/40 shadow-2xl p-4 sm:p-5 space-y-4 my-auto">
        <button
          onClick={onClose}
          aria-label="Close purchase modal"
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 pr-8">
          <CrateChestArt variant={crate.themeVariant} size="sm" />
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-400">
              Verified On-Chain Purchase
            </span>
            <h3 className="text-base font-black text-white leading-tight">{crate.name}</h3>
            <p className="text-xs font-extrabold text-emerald-400">
              Price: ${crate.priceUsdt.toFixed(2)} USDT
            </p>
          </div>
        </div>

        {/* Exact Transparent Probability Disclosure BEFORE Purchase */}
        <div className="rounded-2xl bg-[#0D061A] border border-purple-800/50 p-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-purple-200">
            <span className="flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Server-Enforced Drop Rates (Total 100%)
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            {crate.rewards.map((rw) => (
              <div
                key={rw.rewardKey}
                className={`flex items-center justify-between px-2 py-1 rounded-lg border ${
                  rw.rewardType === 'MUSK_COIN'
                    ? 'bg-amber-500/15 border-amber-400/50 text-[#FDE047]'
                    : 'bg-white/5 border-white/10 text-slate-200'
                }`}
              >
                <span className="truncate font-semibold">{rw.label}</span>
                <span className="font-mono font-black ml-1 shrink-0">{rw.probabilityPct}%</span>
              </div>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMessage && (
          <div className="p-3 rounded-xl bg-sky-950/50 border border-sky-400/40 text-sky-200 text-xs flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <span>{statusMessage}</span>
          </div>
        )}

        {!intent ? (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Select Payment Network
              </label>
              {isLoadingMethods ? (
                <p className="text-xs text-slate-400 py-2">Loading supported networks...</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-0.5">
                  {methods.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMethodId(m.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        selectedMethodId === m.id
                          ? 'bg-amber-500/15 border-amber-400 text-white'
                          : 'bg-[#090412] border-purple-900/50 text-slate-300 hover:border-purple-600/60'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{m.name}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{m.network}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleInitiateCheckout}
              disabled={isCreatingIntent || !selectedMethod}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#F5B014] to-[#F59E0B] text-slate-950 font-black text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Wallet className="w-4 h-4" />
              <span>
                {isCreatingIntent
                  ? 'Creating Payment Order...'
                  : `Confirm & Pay $${crate.priceUsdt.toFixed(2)} USDT`}
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Quote & QR */}
            <div className="rounded-2xl bg-[#090412] border border-purple-800/60 p-3 flex items-center gap-3">
              <div className="bg-white p-1.5 rounded-xl shrink-0">
                <QRCode value={intent.receivingAddress} size={82} />
              </div>
              <div className="min-w-0 flex-1 space-y-1 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px]">Send Exact Amount</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('amt', String(intent.expectedCryptoAmount))}
                    className="inline-flex items-center gap-1 font-mono font-black text-sm text-[#FDE047] cursor-pointer"
                  >
                    <span>
                      {intent.expectedCryptoAmount} {intent.currency}
                    </span>
                    {copiedKey === 'amt' ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-slate-400" />
                    )}
                  </button>
                </div>

                <div>
                  <span className="text-slate-400 block text-[10px]">
                    To {intent.network} Address
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('addr', intent.receivingAddress)}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-200 max-w-full cursor-pointer"
                  >
                    <span className="truncate">{intent.receivingAddress}</span>
                    {copiedKey === 'addr' ? (
                      <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                    ) : (
                      <Copy className="w-3 h-3 text-slate-400 shrink-0" />
                    )}
                  </button>
                </div>

                {intent.network.toUpperCase() === 'TON' && (
                  <div className="text-[10px] text-amber-300 font-mono">
                    Memo: {intent.paymentReference}
                  </div>
                )}
              </div>
            </div>

            {/* Wallet Launchers */}
            <div className="flex flex-wrap gap-2">
              {intent.network.toUpperCase() === 'TON' && (
                <button
                  type="button"
                  onClick={handlePayWithTonConnect}
                  className="flex-1 py-2 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-bold cursor-pointer"
                >
                  {isTonConnected ? 'Pay with TON Connect' : 'Connect TON Wallet'}
                </button>
              )}
              {intent.walletLinks?.trustWalletUrl && (
                <button
                  type="button"
                  onClick={() => openExternalWallet(intent.walletLinks?.trustWalletUrl)}
                  className="flex-1 py-2 px-3 rounded-xl bg-purple-900/50 hover:bg-purple-800/60 border border-purple-500/40 text-purple-200 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span>Trust Wallet</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Transaction Hash Verification */}
            <div className="space-y-1.5 pt-1 border-t border-purple-900/50">
              <label className="block text-[11px] font-bold text-slate-300">
                Paste Transaction Hash (txHash) After Transfer
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={txHashInput}
                  onChange={(e) => setTxHashInput(e.target.value)}
                  placeholder="0x... or Tron/TON/Solana tx hash"
                  className="flex-1 rounded-xl bg-[#07030F] border border-purple-800/60 px-3 py-2 text-xs font-mono text-white focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleVerifyPayment()}
                  disabled={isVerifying}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isVerifying ? 'animate-spin' : ''}`} />
                  <span>{isVerifying ? 'Checking...' : 'Verify'}</span>
                </button>
              </div>
              <p className="text-[10px] text-slate-400">
                Crate unlocks strictly after blockchain verification & confirmations ({intent.requiredConfirmations} req).
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
