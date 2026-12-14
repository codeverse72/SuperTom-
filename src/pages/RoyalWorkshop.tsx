import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Cookie,
  Crown,
  Gem,
  HelpCircle,
  Loader2,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { workshopService } from '../services/workshopService';
import {
  WorkshopCategory,
  WorkshopOrderDto,
  WorkshopOverviewDto,
  WorkshopProductDto,
} from '../services/types';

interface RoyalWorkshopProps {
  onBack: () => void;
  onOpenTrustCenter: () => void;
}

const SECTION_TABS: Array<{ id: WorkshopCategory; label: string; shortLabel: string }> = [
  { id: 'GOLDEN_BISCUITS', label: 'Golden Biscuits', shortLabel: 'Biscuits' },
  { id: 'ROYAL_TREASURES', label: 'Royal Treasures', shortLabel: 'Treasures' },
  { id: 'KING_TOM_UPGRADES', label: 'King Tom Upgrades', shortLabel: 'Upgrades' },
  { id: 'ROYAL_MEMBERSHIP', label: 'Royal Membership', shortLabel: 'Membership' },
];

const STATUS_BADGE_MAP: Record<
  WorkshopOrderDto['status'],
  { label: string; cls: string }
> = {
  AWAITING_PAYMENT: {
    label: 'Awaiting Payment',
    cls: 'bg-amber-500/15 border-amber-400/40 text-amber-300',
  },
  PROCESSING: {
    label: 'Processing',
    cls: 'bg-sky-500/15 border-sky-400/40 text-sky-300',
  },
  COMPLETED: {
    label: 'Completed',
    cls: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300',
  },
  FAILED: {
    label: 'Failed',
    cls: 'bg-rose-500/15 border-rose-400/40 text-rose-300',
  },
  REFUNDED: {
    label: 'Refunded',
    cls: 'bg-purple-500/15 border-purple-400/40 text-purple-300',
  },
};

function renderProductVisual(product: WorkshopProductDto, size: 'sm' | 'lg' = 'sm') {
  const dims = size === 'lg' ? 'w-16 h-16 rounded-2xl' : 'w-12 h-12 rounded-xl';
  const imgUrl = product.imageUrl?.trim();
  const isImage =
    imgUrl &&
    (imgUrl.startsWith('http') ||
      imgUrl.startsWith('/') ||
      imgUrl.startsWith('data:image/'));

  if (isImage) {
    return (
      <div className={`${dims} relative overflow-hidden border border-amber-400/35 bg-[#0B0E17] shrink-0 flex items-center justify-center`}>
        <Sparkles className="w-5 h-5 text-[#F5B014]/60" />
        <img
          src={imgUrl}
          alt={product.name}
          className="absolute inset-0 w-full h-full object-cover"
          loading="lazy"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
      </div>
    );
  }

  const iconCls = size === 'lg' ? 'w-8 h-8' : 'w-6 h-6';
  let Icon = Sparkles;
  let gradient = 'from-amber-500/25 via-purple-600/20 to-[#141926] border-amber-400/40 text-[#F5B014]';
  if (product.category === 'GOLDEN_BISCUITS') {
    Icon = Cookie;
    gradient = 'from-amber-500/25 to-yellow-600/15 border-amber-400/45 text-amber-300';
  } else if (product.category === 'ROYAL_TREASURES') {
    Icon = Gem;
    gradient = 'from-fuchsia-500/25 to-purple-600/20 border-fuchsia-400/45 text-fuchsia-300';
  } else if (product.category === 'KING_TOM_UPGRADES') {
    Icon = Zap;
    gradient = 'from-cyan-500/25 to-blue-600/20 border-cyan-400/45 text-cyan-300';
  } else if (product.category === 'ROYAL_MEMBERSHIP') {
    Icon = Crown;
    gradient = 'from-amber-400/30 via-fuchsia-500/20 to-purple-700/25 border-amber-300/60 text-amber-300';
  }

  return (
    <div
      className={`${dims} bg-gradient-to-br ${gradient} border flex items-center justify-center shrink-0 shadow-inner`}
    >
      <Icon className={iconCls} />
    </div>
  );
}

export const RoyalWorkshop: React.FC<RoyalWorkshopProps> = ({
  onBack,
  onOpenTrustCenter,
}) => {
  const { showToast, refreshBalance } = useGame();

  const [overview, setOverview] = useState<WorkshopOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<WorkshopCategory>('GOLDEN_BISCUITS');
  const [activeSubView, setActiveSubView] = useState<'catalog' | 'history'>('catalog');

  const [selectedProduct, setSelectedProduct] = useState<WorkshopProductDto | null>(null);
  const [activeOrder, setActiveOrder] = useState<WorkshopOrderDto | null>(null);
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [isPollingOrder, setIsPollingOrder] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const pollTimerRef = useRef<number | null>(null);
  const trackedOpenedRef = useRef(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await workshopService.getOverview();
      if (res.success && res.data) {
        setOverview(res.data);
      } else {
        showToast('Royal Workshop', res.error?.message || 'Unable to load Royal Workshop catalog.', 'error');
      }
    } catch {
      showToast('Royal Workshop', 'Failed to reach Royal Workshop server.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadOverview();
    return () => {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
      }
    };
  }, [loadOverview]);

  useEffect(() => {
    if (!overview || trackedOpenedRef.current) return;
    trackedOpenedRef.current = true;
    const primaryExp = overview.experiments?.[0];
    void workshopService.trackEvent({
      eventName: 'WORKSHOP_OPENED',
      experimentId: primaryExp?.experimentId,
      variantKey: primaryExp?.variantKey,
      metadata: { productCount: overview.products.length },
    });
  }, [overview]);

  const checkoutLayoutExp = useMemo(
    () => overview?.experiments?.find((e) => e.experimentKey === 'workshop_checkout_layout'),
    [overview]
  );
  const membershipExp = useMemo(
    () => overview?.experiments?.find((e) => e.experimentKey === 'membership_presentation'),
    [overview]
  );

  const visibleProducts = useMemo(() => {
    if (!overview) return [];
    return overview.products.filter((p) => p.category === activeCategory);
  }, [overview, activeCategory]);

  const startOrderPolling = useCallback(
    (orderId: string, isMembershipPurchase: boolean) => {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
      }
      setIsPollingOrder(true);
      let attempts = 0;

      const checkOnce = async () => {
        attempts += 1;
        const stRes = await workshopService.getOrderStatus(orderId);
        if (stRes.success && stRes.data) {
          const st = stRes.data.status;
          setActiveOrder((prev) =>
            prev && prev.id === orderId
              ? {
                  ...prev,
                  status: st,
                  telegramPaymentChargeId: stRes.data!.telegramPaymentChargeId,
                  failureReason: stRes.data!.failureReason,
                  refundReason: stRes.data!.refundReason,
                  fulfilledAt: stRes.data!.fulfilledAt,
                  refundedAt: stRes.data!.refundedAt,
                }
              : prev
          );

          if (st === 'COMPLETED') {
            if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
            setIsPollingOrder(false);
            showToast(
              'Payment Verified',
              isMembershipPurchase
                ? 'Royal Membership activated! Welcome to the Guild.'
                : 'Purchase verified and delivered!',
              'success'
            );
            await Promise.all([loadOverview(), refreshBalance()]);
          } else if (st === 'FAILED' || st === 'REFUNDED') {
            if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
            setIsPollingOrder(false);
            await loadOverview();
          }
        }
        if (attempts >= 20) {
          if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
          setIsPollingOrder(false);
        }
      };

      void checkOnce();
      pollTimerRef.current = window.setInterval(() => {
        void checkOnce();
      }, 2500);
    },
    [loadOverview, showToast, refreshBalance]
  );

  const handleOpenProductModal = (product: WorkshopProductDto) => {
    setSelectedProduct(product);
    setActiveOrder(null);
    setIsPollingOrder(false);
    void workshopService.trackEvent({
      eventName: 'PRODUCT_DETAILS_OPENED',
      productId: product.id,
      experimentId: checkoutLayoutExp?.experimentId,
      variantKey: checkoutLayoutExp?.variantKey,
      metadata: { category: product.category, priceStars: product.priceStars },
    });
  };

  const handleCloseModal = () => {
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
    }
    setIsPollingOrder(false);
    setSelectedProduct(null);
    setActiveOrder(null);
  };

  const handleStartStarsCheckout = async (product: WorkshopProductDto) => {
    if (!product.canPurchase) {
      showToast('Unavailable', product.unavailableReason || 'Product is unavailable.', 'error');
      return;
    }

    setIsCreatingOrder(true);
    try {
      const idempotencyKey = `ws_${product.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await workshopService.createOrder({
        productId: product.id,
        idempotencyKey,
        abExperimentId: checkoutLayoutExp?.experimentId,
        abVariantKey: checkoutLayoutExp?.variantKey,
      });

      if (!res.success || !res.data) {
        showToast('Checkout Failed', res.error?.message || 'Failed to initiate Telegram Stars checkout.', 'error');
        return;
      }

      const createdOrder = res.data;
      setActiveOrder(createdOrder);

      const tgWebApp = window.Telegram?.WebApp as any;
      if (createdOrder.invoiceUrl && tgWebApp && typeof tgWebApp.openInvoice === 'function') {
        tgWebApp.openInvoice(createdOrder.invoiceUrl, async (invoiceStatus: string) => {
          const normalized =
            invoiceStatus === 'paid'
              ? 'paid'
              : invoiceStatus === 'cancelled'
              ? 'cancelled'
              : invoiceStatus === 'failed'
              ? 'failed'
              : 'pending';

          await workshopService.recordClientStatus(createdOrder.id, normalized);

          if (normalized === 'paid') {
            setActiveOrder((prev) => (prev ? { ...prev, status: 'PROCESSING' } : prev));
            startOrderPolling(
              createdOrder.id,
              product.productType === 'MONTHLY_MEMBERSHIP'
            );
          } else if (normalized === 'cancelled' || normalized === 'failed') {
            setActiveOrder((prev) =>
              prev
                ? {
                    ...prev,
                    status: 'FAILED',
                    failureReason:
                      normalized === 'cancelled'
                        ? 'Payment cancelled inside Telegram.'
                        : 'Telegram Stars checkout did not complete.',
                  }
                : prev
            );
            await loadOverview();
          }
        });
      } else {
        showToast(
          'Invoice Ready',
          createdOrder.invoiceUrl
            ? 'Invoice created. Complete payment inside Telegram Mini App to verify.'
            : 'Order created (Awaiting Payment). Configure TELEGRAM_BOT_TOKEN in live Telegram Mini App to launch invoice.',
          'info'
        );
      }
    } catch {
      showToast('Checkout Error', 'Checkout request failed. Please try again.', 'error');
    } finally {
      setIsCreatingOrder(false);
    }
  };

  const handleEquipCosmetic = async (product: WorkshopProductDto) => {
    const nextState = !(product.ownership?.isEquipped ?? false);
    setActionBusyId(product.id);
    try {
      const res = await workshopService.equipCosmetic(product.id, nextState);
      if (res.success) {
        showToast('Cosmetic Updated', res.data?.message || (nextState ? 'Cosmetic equipped!' : 'Cosmetic unequipped.'), 'success');
        await loadOverview();
      } else {
        showToast('Cosmetic Error', res.error?.message || 'Failed to update cosmetic.', 'error');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleClaimMemberPerk = async () => {
    setActionBusyId('member_perk');
    try {
      const res = await workshopService.claimMemberDailyPerk();
      if (res.success && res.data) {
        showToast('Member Bonus', res.data.message || `Claimed +${res.data.bonusPoops} TomCoins!`, 'success');
        await Promise.all([loadOverview(), refreshBalance()]);
      } else {
        showToast('Daily Perk', res.error?.message || 'Unable to claim daily member bonus.', 'error');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCancelMembership = async () => {
    setActionBusyId('cancel_mem');
    try {
      const res = await workshopService.cancelMembership();
      if (res.success) {
        showToast('Membership Updated', 'Royal Membership auto-renewal stopped. Access continues until expiry date.', 'info');
        await loadOverview();
      } else {
        showToast('Cancellation Error', res.error?.message || 'Could not cancel membership.', 'error');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  return (
    <div className="space-y-3.5 animate-in fade-in duration-200 pb-6">
      {/* Top Hero Header */}
      <div className="rounded-2xl bg-gradient-to-br from-[#231042] via-[#140B29] to-[#1B1206] border border-[#F5B014]/45 p-3.5 shadow-[0_8px_28px_rgba(245,176,20,0.12)]">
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
            onClick={onOpenTrustCenter}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-[11px] font-bold text-emerald-300 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Trust Center
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#F5B014]/15 border border-[#F5B014]/40 text-[10px] font-black uppercase tracking-wider text-[#FDE047] mb-1">
              <Star className="w-3 h-3 fill-[#F5B014] text-[#F5B014]" /> Official Telegram Stars Store
            </div>
            <h1 className="text-lg font-black text-white tracking-tight">
              Tom’s Royal Workshop
            </h1>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Permanent upgrades, royal cosmetics, biscuits &amp; guild perks delivered on verified Telegram Stars receipts.
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F5B014] to-amber-600 flex items-center justify-center text-slate-950 shadow-lg shadow-amber-500/25 shrink-0">
            <Crown className="w-6 h-6" />
          </div>
        </div>

        {/* Sub-view Switcher: Catalog vs Purchase History */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 bg-[#0B0E17]/75 p-1 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => setActiveSubView('catalog')}
            className={`py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeSubView === 'catalog'
                ? 'bg-gradient-to-r from-[#F5B014] to-amber-500 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Workshop Catalog
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('history')}
            className={`py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              activeSubView === 'history'
                ? 'bg-gradient-to-r from-fuchsia-500 to-purple-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            Receipts ({overview?.orders.length ?? 0})
          </button>
        </div>
      </div>

      {/* Royal Membership Banner */}
      {overview?.membership && (
        <div
          className={`rounded-2xl p-3 border ${
            overview.membership.isActive
              ? 'bg-gradient-to-r from-amber-500/15 via-purple-600/20 to-[#141926] border-amber-400/50'
              : 'bg-[#141926] border-slate-700/70'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-[#F5B014]" />
                <span className="text-xs font-black text-white">
                  {overview.membership.badgeTitle}
                </span>
                {overview.membership.tier && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#F5B014]/20 border border-[#F5B014]/45 text-[9px] font-black text-[#FDE047]">
                    {overview.membership.tier}
                  </span>
                )}
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase ${
                    overview.membership.isActive
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : 'bg-slate-700/50 text-slate-300'
                  }`}
                >
                  {overview.membership.status}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-1">
                {overview.membership.isActive
                  ? `${overview.membership.daysRemaining} day(s) remaining · Expires ${new Date(
                      overview.membership.expiresAt
                    ).toLocaleDateString()}`
                  : `Membership ended ${new Date(
                      overview.membership.expiresAt
                    ).toLocaleDateString()}.`}
              </p>
            </div>

            {overview.membership.isActive && (
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={!overview.canClaimMemberDailyPerk || actionBusyId === 'member_perk'}
                  onClick={handleClaimMemberPerk}
                  className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-[#F5B014] to-amber-500 text-slate-950 font-black text-[10px] disabled:opacity-45 cursor-pointer"
                >
                  {actionBusyId === 'member_perk'
                    ? 'Claiming...'
                    : overview.canClaimMemberDailyPerk
                    ? `Claim +${overview.membership.dailyBonusPoops ?? 300} Daily`
                    : 'Claimed Today'}
                </button>
                <button
                  type="button"
                  disabled={actionBusyId === 'cancel_mem'}
                  onClick={handleCancelMembership}
                  className="text-[10px] font-semibold text-rose-300 hover:text-rose-200 underline cursor-pointer"
                >
                  {actionBusyId === 'cancel_mem' ? 'Cancelling...' : 'Cancel Membership'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-8 flex flex-col items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-[#F5B014]" />
          <span className="text-xs font-medium">Loading Royal Workshop...</span>
        </div>
      ) : activeSubView === 'catalog' ? (
        <>
          {/* 4 Workshop Category Pills */}
          <div className="grid grid-cols-4 gap-1.5">
            {SECTION_TABS.map((sec) => {
              const selected = activeCategory === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveCategory(sec.id)}
                  className={`px-1.5 py-2 rounded-xl border text-[10px] font-extrabold leading-tight transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#2A174B] border-[#F5B014]/70 text-[#FDE047] shadow-[0_0_12px_rgba(245,176,20,0.18)]'
                      : 'bg-[#141926] border-[#1F2937] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {sec.shortLabel}
                </button>
              );
            })}
          </div>

          {activeCategory === 'ROYAL_MEMBERSHIP' && membershipExp?.variantKey === 'badge_perk_focus' && (
            <div className="rounded-xl bg-fuchsia-500/10 border border-fuchsia-400/35 px-3 py-2 text-[11px] text-fuchsia-200 flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#F5B014] shrink-0" />
              <span>
                Royal Guild Members unlock the Crown Theme, +300 TomCoins daily member bonus, and permanent Crown prestige badge.
              </span>
            </div>
          )}

          {/* Product Grid */}
          <div className="space-y-2.5">
            {visibleProducts.length === 0 ? (
              <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-6 text-center text-xs text-slate-400">
                No active items in this section right now.
              </div>
            ) : (
              visibleProducts.map((product) => {
                const owned = Boolean(product.ownership?.unlockedPermanent);
                return (
                  <div
                    key={product.id}
                    className="rounded-2xl bg-gradient-to-br from-[#161B2E] via-[#131727] to-[#170D2E] border border-[#2D234D] p-3.5 shadow-lg space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {renderProductVisual(product)}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm font-black text-white truncate">
                              {product.name}
                            </h3>
                            {owned && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[9px] font-black text-emerald-300">
                                <BadgeCheck className="w-2.5 h-2.5" /> Owned
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-300 mt-0.5 line-clamp-2">
                            {product.description}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-[#F5B014]/15 border border-[#F5B014]/45 text-[#FDE047] font-black text-xs">
                          <Star className="w-3.5 h-3.5 fill-[#F5B014] text-[#F5B014]" />
                          {product.priceStars}
                        </div>
                        <div className="text-[9px] text-slate-400 mt-0.5 font-semibold">
                          Telegram Stars
                        </div>
                      </div>
                    </div>

                    {/* Exact Benefits Preview */}
                    <div className="rounded-xl bg-[#0B0E17]/75 border border-white/5 px-2.5 py-2 space-y-1">
                      {product.benefits.slice(0, 3).map((b, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 text-[11px] text-slate-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span>{b}</span>
                        </div>
                      ))}
                    </div>

                    {/* Metadata + Action Row */}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="text-[10px] text-slate-400 font-medium space-x-2">
                        {product.purchaseLimitPerUser > 0 && (
                          <span>
                            Limit: {product.ownership?.purchaseCount ?? 0}/{product.purchaseLimitPerUser}
                          </span>
                        )}
                        {product.remainingStock !== null && (
                          <span>Stock: {product.remainingStock} left</span>
                        )}
                        {product.minLevelRequired > 1 && (
                          <span>Lv.{product.minLevelRequired}+</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {product.productType === 'PERMANENT_COSMETIC' && owned && (
                          <button
                            type="button"
                            disabled={actionBusyId === product.id}
                            onClick={() => handleEquipCosmetic(product)}
                            className={`px-3 py-2 rounded-xl text-[11px] font-black cursor-pointer ${
                              product.ownership?.isEquipped
                                ? 'bg-purple-500/25 border border-purple-400/50 text-purple-200'
                                : 'bg-white/10 border border-white/20 text-white'
                            }`}
                          >
                            {product.ownership?.isEquipped ? 'Equipped ✓' : 'Equip'}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleOpenProductModal(product)}
                          className={`px-3.5 py-2 rounded-xl font-black text-xs cursor-pointer transition-transform active:scale-95 ${
                            product.canPurchase
                              ? 'bg-gradient-to-r from-[#F5B014] to-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}
                        >
                          {product.canPurchase
                            ? `View & Buy (${product.priceStars} ⭐)`
                            : product.unavailableReason || 'Unavailable'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Transparent Terms Disclosure */}
          <div className="rounded-xl bg-[#141926]/80 border border-slate-800 p-3 text-[10px] text-slate-400 leading-relaxed flex items-start gap-2">
            <HelpCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <span>
              {overview?.termsSummary}{' '}
              <button
                type="button"
                onClick={onOpenTrustCenter}
                className="text-[#F5B014] font-bold underline cursor-pointer"
              >
                Review Trust Center &amp; Refund Policy
              </button>
            </span>
          </div>
        </>
      ) : (
        /* Purchase History & Verified Receipts */
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-300">
              Your Telegram Stars Purchases &amp; Receipts
            </span>
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F5B014] cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>

          {!overview?.orders.length ? (
            <div className="rounded-2xl bg-[#141926] border border-[#1F2937] p-6 text-center text-xs text-slate-400">
              No Royal Workshop purchases yet.
            </div>
          ) : (
            overview.orders.map((order) => {
              const badge = STATUS_BADGE_MAP[order.status] || STATUS_BADGE_MAP.AWAITING_PAYMENT;
              return (
                <div
                  key={order.id}
                  className="rounded-2xl bg-[#141926] border border-[#1F2937] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-black text-white">{order.productName}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {new Date(order.createdAt).toLocaleString()} · {order.priceStars} ⭐ XTR
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-black ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {order.telegramPaymentChargeId && (
                    <div className="text-[10px] font-mono text-slate-400 bg-[#0B0E17] px-2.5 py-1.5 rounded-lg break-all">
                      Telegram Charge ID: {order.telegramPaymentChargeId}
                    </div>
                  )}

                  {order.failureReason && (
                    <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-2.5 py-1.5">
                      {order.failureReason}
                    </div>
                  )}

                  {order.refundReason && (
                    <div className="text-[11px] text-purple-200 bg-purple-500/10 border border-purple-500/25 rounded-lg px-2.5 py-1.5">
                      Refunded: {order.refundReason}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Checkout & Product Details Modal */}
      {selectedProduct && (
        <div
          data-blocking-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
        >
          <div className="w-full max-w-[420px] rounded-3xl bg-gradient-to-b from-[#1A1033] to-[#0E1320] border border-[#F5B014]/45 p-4 shadow-2xl space-y-3.5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                {renderProductVisual(selectedProduct, 'lg')}
                <div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#F5B014]">
                    {selectedProduct.productType.replace(/_/g, ' ')}
                  </div>
                  <h2 className="text-base font-black text-white">{selectedProduct.name}</h2>
                  <div className="inline-flex items-center gap-1 mt-0.5 text-sm font-black text-[#FDE047]">
                    <Star className="w-3.5 h-3.5 fill-[#F5B014] text-[#F5B014]" />
                    {selectedProduct.priceStars} Telegram Stars (XTR)
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{selectedProduct.description}</p>

            {/* Exact Benefits & Terms */}
            <div className="rounded-2xl bg-[#0B0E17]/85 border border-white/10 p-3 space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Guaranteed In-App Deliverables
              </div>
              {selectedProduct.benefits.map((b, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-slate-100">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{b}</span>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-slate-900/75 border border-slate-800 p-3 text-[11px] text-slate-300 space-y-1">
              <div className="font-bold text-white">Payment Method &amp; Terms</div>
              <div>• Payment Method: Official Telegram Stars (XTR) via Bot Payments API.</div>
              {selectedProduct.productType === 'MONTHLY_MEMBERSHIP' ? (
                <div>
                  • Duration: {selectedProduct.membershipDurationDays || 30} days. Renewals are manual (never auto-billed without your confirmation) and you may cancel anytime in the Workshop.
                </div>
              ) : (
                <div>• Fulfillment: Instant delivery strictly after Telegram confirms the webhook payment receipt.</div>
              )}
              <div>• No guaranteed monetary return or external investment profit is promised.</div>
            </div>

            {/* Real Order State View */}
            {activeOrder && (
              <div className="rounded-2xl bg-[#0B0E17] border border-amber-400/35 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-300">Order Status</span>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-black ${
                      (STATUS_BADGE_MAP[activeOrder.status] || STATUS_BADGE_MAP.FAILED).cls
                    }`}
                  >
                    {(STATUS_BADGE_MAP[activeOrder.status] || STATUS_BADGE_MAP.FAILED).label}
                  </span>
                </div>

                {activeOrder.status === 'PROCESSING' && (
                  <div className="flex items-center gap-2 text-xs text-sky-300">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>
                      Waiting for official Telegram Stars webhook verification...
                    </span>
                  </div>
                )}

                {activeOrder.status === 'COMPLETED' && (
                  <div className="flex items-start gap-2 text-xs text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">Verified &amp; Delivered!</div>
                      {activeOrder.telegramPaymentChargeId && (
                        <div className="text-[10px] font-mono text-emerald-200/80 break-all mt-0.5">
                          Receipt: {activeOrder.telegramPaymentChargeId}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeOrder.status === 'FAILED' && (
                  <div className="flex items-start gap-2 text-xs text-rose-300">
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{activeOrder.failureReason || 'Payment did not complete.'}</span>
                  </div>
                )}

                {activeOrder.status === 'AWAITING_PAYMENT' && (
                  <div className="flex items-start gap-2 text-xs text-amber-300">
                    <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Invoice created (ID: {activeOrder.id.slice(0, 12)}...). Complete Stars payment inside Telegram.
                    </span>
                  </div>
                )}

                {activeOrder.invoiceUrl && activeOrder.status === 'AWAITING_PAYMENT' && (
                  <a
                    href={activeOrder.invoiceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block w-full text-center py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-bold"
                  >
                    Open Telegram Stars Invoice Link
                  </a>
                )}
              </div>
            )}

            {/* Modal Footer CTA */}
            {(!activeOrder || activeOrder.status === 'FAILED') && (
              <button
                type="button"
                disabled={!selectedProduct.canPurchase || isCreatingOrder || isPollingOrder}
                onClick={() => handleStartStarsCheckout(selectedProduct)}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#F5B014] to-amber-500 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 disabled:opacity-45 cursor-pointer flex items-center justify-center gap-2"
              >
                {isCreatingOrder ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Generating Official Invoice...
                  </>
                ) : selectedProduct.canPurchase ? (
                  <>
                    <Star className="w-4 h-4 fill-slate-950" /> Confirm &amp; Pay {selectedProduct.priceStars} Stars
                  </>
                ) : (
                  selectedProduct.unavailableReason || 'Unavailable'
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
