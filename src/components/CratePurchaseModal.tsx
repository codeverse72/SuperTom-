import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  ChevronRight,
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
  const [isAutoPolling, setIsAutoPolling] = useState(false);

  const pollTimerRef = useRef<number | null>(null);
  const pollCountRef = useRef<number>(0);
  const pollInFlightRef = useRef<boolean>(false);

  const {
    isConnected: isTonConnected,
    connectWallet: connectTonWallet,
    sendTonTransaction,
  } = useTonConnect(Boolean(crate));

  const stopAutoPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    pollCountRef.current = 0;
    setIsAutoPolling(false);
  }, []);

  useEffect(() => {
    if (!crate) {
      stopAutoPolling();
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
  }, [crate?.id, stopAutoPolling]);

  const checkVerification = useCallback(
    async (opts?: { overrideTxHash?: string; silent?: boolean }) => {
      if (!intent || !crate) return false;
      const silent = Boolean(opts?.silent);
      if (silent && pollInFlightRef.current) return false;

      pollInFlightRef.current = true;
      if (!silent) {
        setIsVerifying(true);
        setErrorMsg(null);
        setStatusMessage(null);
      }

      try {
        const candidateTx = opts?.overrideTxHash?.trim() || txHashInput.trim() || undefined;
        const res = await crateService.verifyPurchasePayment(intent.purchaseId, candidateTx);

        if (!res.success || !res.data) {
          if (!silent) {
            setErrorMsg(res.error?.message || 'On-chain verification failed. No crate was unlocked.');
          } else if (res.error?.code === 'VERIFICATION_REJECTED') {
            stopAutoPolling();
            setErrorMsg(res.error?.message || 'Blockchain verification rejected this transaction.');
          }
          return false;
        }

        if (res.data.verified) {
          stopAutoPolling();
          sound.playReward();
          onVerifiedUnlock(crate.id, res.data.message);
          return true;
        }

        if (!silent || res.data.status === 'AWAITING_CONFIRMATIONS') {
          setStatusMessage(
            res.data.message || `Payment status: ${res.data.status}. Auto-checking confirmations...`
          );
        }
        return false;
      } finally {
        pollInFlightRef.current = false;
        if (!silent) {
          setIsVerifying(false);
        }
      }
    },
    [crate, intent, onVerifiedUnlock, stopAutoPolling, txHashInput]
  );

  // Automatic background on-chain verification polling while checkout invoice is active
  useEffect(() => {
    if (!intent?.purchaseId) {
      stopAutoPolling();
      return;
    }

    stopAutoPolling();
    setIsAutoPolling(true);
    pollCountRef.current = 0;

    pollTimerRef.current = window.setInterval(() => {
      pollCountRef.current += 1;
      void checkVerification({ silent: true });
      if (pollCountRef.current >= 60) {
        stopAutoPolling();
      }
    }, 5000);

    return () => {
      stopAutoPolling();
    };
  }, [intent?.purchaseId, checkVerification, stopAutoPolling]);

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
    await checkVerification({ overrideTxHash, silent: false });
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

  const openSafeUrl = (launcherUrl?: string, deepLinkFallback?: string) => {
    if (!launcherUrl) return;
    const webApp = window.Telegram?.WebApp;

    if (launcherUrl.startsWith('https://t.me/') || launcherUrl.startsWith('tg:')) {
      if (webApp?.openTelegramLink) {
        webApp.openTelegramLink(launcherUrl);
        return;
      }
    }

    if (webApp?.openLink && launcherUrl.startsWith('https://')) {
      try {
        webApp.openLink(launcherUrl, { try_instant_view: false });
        return;
      } catch {
        // Fallback below
      }
    }

    if (deepLinkFallback) {
      try {
        window.location.href = deepLinkFallback;
        return;
      } catch {}
    }

    try {
      const opened = window.open(launcherUrl, '_blank', 'noopener,noreferrer');
      if (!opened) {
        window.location.assign(launcherUrl);
      }
    } catch {
      window.location.assign(launcherUrl);
    }
  };

  const isTonPurchase = Boolean(
    intent &&
      (intent.network.toUpperCase().includes('TON') || intent.currency.toUpperCase() === 'TON')
  );

  const keeperUniversalUrl = intent
    ? intent.walletLinks?.keeperUniversalUrl ||
      intent.walletLinks?.tonkeeperUniversalUrl ||
      `https://app.tonkeeper.com/transfer/${intent.receivingAddress}?amount=${intent.rawUnits}&text=${encodeURIComponent(intent.paymentReference)}`
    : '';

  const keeperDeepLink = intent
    ? intent.walletLinks?.keeperDeepLink ||
      intent.walletLinks?.tonDeepLink ||
      `ton://transfer/${intent.receivingAddress}?amount=${intent.rawUnits}&text=${encodeURIComponent(intent.paymentReference)}`
    : '';

  const trustWalletUrl = intent
    ? intent.walletLinks?.trustWalletUrl ||
      (isTonPurchase
        ? `https://link.trustwallet.com/send?address=${intent.receivingAddress}&asset=c607`
        : `https://link.trustwallet.com/send?address=${intent.receivingAddress}`)
    : '';

  const copyablePaymentLink = intent
    ? (isTonPurchase ? keeperUniversalUrl : trustWalletUrl) ||
      intent.walletLinks?.tronUri ||
      intent.walletLinks?.solanaPayUri ||
      intent.walletLinks?.eip681Uri ||
      intent.receivingAddress
    : '';

  const handlePayWithKeeper = () => {
    if (!intent) return;
    if (!isTonPurchase) {
      setErrorMsg(`Keeper (Tonkeeper) supports TON only. Please use Pay with Trust Wallet for ${intent.network}.`);
      return;
    }
    setErrorMsg(null);
    setStatusMessage('Opened Keeper (Tonkeeper). Paste your transaction hash or click Verify after sending.');
    openSafeUrl(keeperUniversalUrl, keeperDeepLink);
  };

  const handlePayWithTrustWallet = () => {
    if (!intent) return;
    setErrorMsg(null);
    setStatusMessage('Opened Trust Wallet. Paste your transaction hash and click Verify after transfer.');
    openSafeUrl(trustWalletUrl);
  };

  const handleCopyAllDetails = () => {
    if (!intent) return;
    let text = `--- SuperTom Crate Payment Details ---\nCrate: ${intent.crateName} ($${intent.priceUsdt.toFixed(2)} USDT)\nNetwork: ${intent.network}\nAddress: ${intent.receivingAddress}\nExact Amount: ${intent.expectedCryptoAmount} ${intent.currency}\nPayment Ref / Memo: ${intent.paymentReference}`;
    if (intent.tokenContract) {
      text += `\nToken Contract: ${intent.tokenContract}`;
    }
    handleCopy('all_details', text);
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
              Server-Enforced Drop Rates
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

            {/* Two-Wallet Protocol: Pay with Keeper / Trust Wallet + Copy Link (Matching Deposit Section) */}
            <div className="rounded-2xl bg-[#111827] border border-[#1F2937] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Choose Wallet (Two-Wallet Protocol)</span>
                </span>
                <span className="text-[10px] text-cyan-300 font-mono font-bold bg-cyan-950/80 px-2 py-0.5 rounded-full border border-cyan-800/40">
                  {intent.network}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {isTonPurchase ? (
                  <button
                    type="button"
                    onClick={handlePayWithKeeper}
                    className="w-full p-2.5 rounded-xl bg-gradient-to-r from-[#0098EA] via-[#00B4D8] to-[#0077B5] hover:brightness-110 active:scale-[0.98] text-white font-black text-xs uppercase tracking-wider flex items-center justify-between shadow-[0_0_18px_rgba(0,180,216,0.3)] transition-all cursor-pointer border border-cyan-300/40"
                  >
                    <div className="flex items-center gap-2 text-left">
                      <span className="text-sm">🟢</span>
                      <div>
                        <div className="leading-tight font-black">Pay with Keeper</div>
                        <div className="text-[9px] font-normal text-cyan-100 opacity-90">
                          Auto-fills {intent.expectedCryptoAmount} {intent.currency} &amp; memo
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-white shrink-0" />
                  </button>
                ) : (
                  <div className="w-full p-2.5 rounded-xl bg-slate-900/40 border border-slate-800 text-slate-500 text-xs flex items-center justify-between opacity-65">
                    <div className="flex items-center gap-2 text-left">
                      <span className="text-sm grayscale opacity-60">⚪</span>
                      <div>
                        <div className="leading-tight font-bold text-slate-400">Keeper (TON Only)</div>
                        <div className="text-[9px] font-normal text-slate-500">
                          Not supported on {intent.network}
                        </div>
                      </div>
                    </div>
                    <span className="text-[9px] font-mono font-bold uppercase bg-slate-800 px-1.5 py-0.5 rounded text-slate-400">
                      Disabled
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handlePayWithTrustWallet}
                  className="w-full p-2.5 rounded-xl bg-gradient-to-r from-[#0500FF] via-[#0052FF] to-[#00A3FF] hover:brightness-110 active:scale-[0.98] text-white font-black text-xs uppercase tracking-wider flex items-center justify-between shadow-[0_0_18px_rgba(0,82,255,0.35)] transition-all cursor-pointer border border-blue-400/40"
                >
                  <div className="flex items-center gap-2 text-left">
                    <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                    <div>
                      <div className="leading-tight font-black">Pay with Trust Wallet</div>
                      <div className="text-[9px] font-normal text-blue-100 opacity-90">
                        Direct send for {intent.currency} on {intent.network}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-white shrink-0" />
                </button>
              </div>

              {/* Copy Link + Copy Details Row */}
              <div className="p-2 rounded-xl bg-[#040813] border border-cyan-500/25 flex items-center justify-between gap-2">
                <span className="flex-1 min-w-0 font-mono text-[10px] text-cyan-200 truncate select-all">
                  {copyablePaymentLink}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('pay_link', copyablePaymentLink)}
                  className="px-2.5 py-1 rounded-lg bg-[#1E293B] hover:bg-[#273549] text-[#F9FAFB] border border-[#334155] text-[10px] font-bold flex items-center gap-1 shrink-0 active:scale-95 transition-all cursor-pointer"
                >
                  {copiedKey === 'pay_link' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-400">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-cyan-300" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2">
                {isTonPurchase && (
                  <>
                    <button
                      type="button"
                      onClick={() => openSafeUrl('https://t.me/wallet')}
                      className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#0c162c] hover:bg-[#132247] border border-cyan-500/30 text-white font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span>💎</span>
                      <span>Telegram Wallet</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePayWithTonConnect}
                      className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#141b33] hover:bg-[#1c2647] border border-blue-500/40 text-white font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span>🔗</span>
                      <span>{isTonConnected ? 'Pay via TON Connect' : 'TON Connect'}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleCopyAllDetails}
                  className="py-1.5 px-2.5 rounded-xl bg-[#090412] hover:bg-purple-950/60 border border-purple-700/40 text-slate-200 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedKey === 'all_details' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-400">Details Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-amber-300" />
                      <span>Copy Details</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Automatic & Manual On-Chain Verification */}
            <div className="space-y-2 pt-1 border-t border-purple-900/50">
              {isAutoPolling && (
                <div className="px-3 py-2 rounded-xl bg-emerald-950/35 border border-emerald-500/35 text-emerald-200 text-[11px] flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-400 animate-spin shrink-0" />
                    <span>Auto-verifying {intent.network} payment on blockchain...</span>
                  </span>
                  <span className="text-[10px] font-mono text-emerald-300 shrink-0">Live 5s</span>
                </div>
              )}

              <label className="block text-[11px] font-bold text-slate-300">
                Optional: Paste Transaction Hash (txHash) to Speed Up Verification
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
                  <span>{isVerifying ? 'Checking...' : 'Check Now'}</span>
                </button>
              </div>
              <p className="text-[10px] text-slate-400">
                Crate unlocks automatically once blockchain verification &amp; confirmations complete ({intent.requiredConfirmations} req).
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
