import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Crown,
  FlaskConical,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
} from 'lucide-react';
import { adminApi } from '../services/adminApiClient';
import { AdminWorkshopOverview } from '../types/admin';

type SubTab = 'products' | 'orders' | 'memberships' | 'trust_ledger' | 'complaints';

export const WorkshopPage: React.FC = () => {
  const [data, setData] = useState<AdminWorkshopOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<SubTab>('products');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Product editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('crown');
  const [category, setCategory] = useState('GOLDEN_BISCUITS');
  const [productType, setProductType] = useState('CONSUMABLE');
  const [priceStars, setPriceStars] = useState(50);
  const [benefitsText, setBenefitsText] = useState('');
  const [rewardPoops, setRewardPoops] = useState(0);
  const [miningBoostPerHour, setMiningBoostPerHour] = useState(0);
  const [membershipDurationDays, setMembershipDurationDays] = useState<string>('');
  const [membershipTier, setMembershipTier] = useState<string>('');
  const [purchaseLimitPerUser, setPurchaseLimitPerUser] = useState(0);
  const [stockLimit, setStockLimit] = useState(0);
  const [minLevelRequired, setMinLevelRequired] = useState(1);
  const [expiresAt, setExpiresAt] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [savingProduct, setSavingProduct] = useState(false);

  // Refund & complaint action state
  const [refundOrderId, setRefundOrderId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [complaintDrafts, setComplaintDrafts] = useState<
    Record<string, { status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'; reply: string }>
  >({});

  const flash = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getWorkshopAdminOverview();
      if (res.success && res.data) {
        setData(res.data);
      } else {
        flash('error', res.error || 'Failed to load Workshop & Trust overview.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setImageUrl('crown');
    setCategory('GOLDEN_BISCUITS');
    setProductType('CONSUMABLE');
    setPriceStars(50);
    setBenefitsText('Instant TomCoin reward\nVerified Stars delivery');
    setRewardPoops(0);
    setMiningBoostPerHour(0);
    setMembershipDurationDays('');
    setMembershipTier('');
    setPurchaseLimitPerUser(0);
    setStockLimit(0);
    setMinLevelRequired(1);
    setExpiresAt('');
    setIsActive(true);
  };

  const populateEditForm = (p: AdminWorkshopOverview['workshop']['products'][number]) => {
    setEditingId(p.id);
    setName(p.name);
    setDescription(p.description);
    setImageUrl(p.imageUrl);
    setCategory(p.category);
    setProductType(p.productType);
    setPriceStars(p.priceStars);
    setBenefitsText(p.benefits.join('\n'));
    setRewardPoops(p.rewardPoops);
    setMiningBoostPerHour(p.miningBoostPerHour);
    setMembershipDurationDays(p.membershipDurationDays ? String(p.membershipDurationDays) : '');
    setMembershipTier((p as any).membershipTier || '');
    setPurchaseLimitPerUser(p.purchaseLimitPerUser);
    setStockLimit(p.stockLimit);
    setMinLevelRequired(p.minLevelRequired);
    setExpiresAt(p.expiresAt ? p.expiresAt.slice(0, 16) : '');
    setIsActive(p.isActive);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 140 * 1024) {
      flash('error', 'Please upload an image under 140 KB or paste an HTTPS URL.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const benefits = benefitsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (benefits.length === 0) {
      flash('error', 'Please enter at least one clear product benefit.');
      return;
    }

    setSavingProduct(true);
    try {
      const res = await adminApi.saveWorkshopProduct({
        ...(editingId ? { id: editingId } : {}),
        name: name.trim(),
        description: description.trim(),
        imageUrl: imageUrl.trim() || 'crown',
        category,
        productType,
        priceStars: Number(priceStars),
        benefits,
        rewardPoops: Number(rewardPoops) || 0,
        miningBoostPerHour: Number(miningBoostPerHour) || 0,
        membershipDurationDays: membershipDurationDays ? Number(membershipDurationDays) : null,
        membershipTier: (membershipTier || null) as any,
        purchaseLimitPerUser: Number(purchaseLimitPerUser) || 0,
        stockLimit: Number(stockLimit) || 0,
        minLevelRequired: Number(minLevelRequired) || 1,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
        isActive,
      });

      if (res.success) {
        flash('success', res.data?.message || 'Product saved.');
        resetForm();
        await loadData();
      } else {
        flash('error', res.error || 'Failed to save product.');
      }
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickToggleProduct = async (
    p: AdminWorkshopOverview['workshop']['products'][number]
  ) => {
    const res = await adminApi.saveWorkshopProduct({
      id: p.id,
      name: p.name,
      description: p.description,
      imageUrl: p.imageUrl,
      category: p.category,
      productType: p.productType,
      priceStars: p.priceStars,
      benefits: p.benefits,
      rewardPoops: p.rewardPoops,
      miningBoostPerHour: p.miningBoostPerHour,
      membershipDurationDays: p.membershipDurationDays,
      purchaseLimitPerUser: p.purchaseLimitPerUser,
      stockLimit: p.stockLimit,
      minLevelRequired: p.minLevelRequired,
      expiresAt: p.expiresAt,
      isActive: !p.isActive,
    });
    if (res.success) {
      flash('success', `${p.name} ${p.isActive ? 'paused' : 'activated'}.`);
      await loadData();
    } else {
      flash('error', res.error || 'Failed to update product status.');
    }
  };

  const handleRefundOrder = async (orderId: string) => {
    if (refundReason.trim().length < 3) {
      flash('error', 'Enter a short refund reason.');
      return;
    }
    const res = await adminApi.refundWorkshopOrder(orderId, refundReason.trim());
    if (res.success) {
      flash('success', res.data?.message || 'Telegram Stars refund executed.');
      setRefundOrderId(null);
      setRefundReason('');
      await loadData();
    } else {
      flash('error', res.error || 'Refund failed.');
    }
  };

  const handleToggleExperiment = async (id: string, isActiveNext: boolean) => {
    const res = await adminApi.toggleAbExperiment(id, isActiveNext);
    if (res.success) {
      flash('success', 'A/B experiment state updated.');
      await loadData();
    } else {
      flash('error', res.error || 'Failed to update A/B experiment.');
    }
  };

  const handleSaveComplaint = async (
    c: AdminWorkshopOverview['workshop']['complaints'][number]
  ) => {
    const draft = complaintDrafts[c.id] || {
      status: c.status as 'OPEN' | 'IN_PROGRESS' | 'RESOLVED',
      reply: c.adminResponse || '',
    };
    const res = await adminApi.updateSupportComplaint(c.id, {
      status: draft.status,
      adminResponse: draft.reply,
    });
    if (res.success) {
      flash('success', 'Support complaint updated.');
      await loadData();
    } else {
      flash('error', res.error || 'Failed to update ticket.');
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-bold border ${
            toast.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/60 border-rose-500/40 text-rose-300'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Top Sub-Navigation & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'products', label: 'Workshop Catalog', icon: Crown },
            { id: 'orders', label: 'Orders & Refunds', icon: Star },
            { id: 'memberships', label: 'Memberships & A/B Tests', icon: FlaskConical },
            { id: 'trust_ledger', label: 'Trust Analytics & Ledger', icon: ShieldCheck },
            { id: 'complaints', label: 'Support Tickets', icon: MessageSquare },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setSubTab(tab.id as SubTab)}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all cursor-pointer ${
                  subTab === tab.id
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-[#120923] text-slate-300 border-purple-900/40 hover:border-purple-500/50'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={loadData}
          className="px-3.5 py-2 rounded-xl bg-purple-950/60 border border-purple-500/30 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {loading && !data ? (
        <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-12 flex items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
          <span>Loading Royal Workshop &amp; Trust Analytics...</span>
        </div>
      ) : !data ? null : subTab === 'products' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Product Editor Form */}
          <form
            onSubmit={handleSaveProduct}
            className="rounded-2xl bg-[#120923] border border-purple-900/40 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                {editingId ? 'Edit Workshop Product' : 'New Workshop Product'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-400 underline cursor-pointer"
                >
                  New Product
                </button>
              )}
            </div>

            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Product Name"
              className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-3 py-2 text-sm text-white"
            />

            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Clear, accurate product description"
              className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-3 py-2 text-sm text-white"
            />

            <div className="grid grid-cols-2 gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-xl bg-[#090414] border border-purple-900/50 px-2.5 py-2 text-xs text-white"
              >
                <option value="GOLDEN_BISCUITS">Golden Biscuits</option>
                <option value="ROYAL_TREASURES">Royal Treasures</option>
                <option value="KING_TOM_UPGRADES">King Tom Upgrades</option>
                <option value="ROYAL_MEMBERSHIP">Royal Membership</option>
              </select>

              <select
                value={productType}
                onChange={(e) => setProductType(e.target.value)}
                className="rounded-xl bg-[#090414] border border-purple-900/50 px-2.5 py-2 text-xs text-white"
              >
                <option value="CONSUMABLE">Consumable</option>
                <option value="PERMANENT_COSMETIC">Permanent Cosmetic</option>
                <option value="PERMANENT_UPGRADE">Permanent Upgrade</option>
                <option value="PROGRESSION_ACCESS">Progression Access</option>
                <option value="MONTHLY_MEMBERSHIP">Monthly Membership</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Price (Stars)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={priceStars}
                  onChange={(e) => setPriceStars(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Poops Grant</label>
                <input
                  type="number"
                  min={0}
                  value={rewardPoops}
                  onChange={(e) => setRewardPoops(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Boost / hr</label>
                <input
                  type="number"
                  min={0}
                  value={miningBoostPerHour}
                  onChange={(e) => setMiningBoostPerHour(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">User Limit</label>
                <input
                  type="number"
                  min={0}
                  value={purchaseLimitPerUser}
                  onChange={(e) => setPurchaseLimitPerUser(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Stock Cap</label>
                <input
                  type="number"
                  min={0}
                  value={stockLimit}
                  onChange={(e) => setStockLimit(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Min Level</label>
                <input
                  type="number"
                  min={1}
                  value={minLevelRequired}
                  onChange={(e) => setMinLevelRequired(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Member Days</label>
                <input
                  type="number"
                  min={1}
                  value={membershipDurationDays}
                  onChange={(e) => setMembershipDurationDays(e.target.value)}
                  placeholder="30"
                  className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Member Tier</label>
                <select
                  value={membershipTier}
                  onChange={(e) => setMembershipTier(e.target.value)}
                  className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-2 py-1.5 text-xs text-white"
                >
                  <option value="">None</option>
                  <option value="BRONZE">Bronze</option>
                  <option value="SILVER">Silver</option>
                  <option value="GOLD">Gold</option>
                  <option value="DIAMOND">Diamond</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Expires At</label>
                <input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-2 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            {/* Image URL or Upload */}
            <div className="space-y-1.5">
              <label className="text-[10px] text-slate-400 block">
                Product Image URL / Key or Upload (&lt;140KB)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://... or icon key"
                  className="flex-1 rounded-xl bg-[#090414] border border-purple-900/50 px-2.5 py-1.5 text-xs text-white"
                />
                <label className="px-2.5 py-1.5 rounded-xl bg-purple-900/60 border border-purple-500/40 text-xs font-bold text-purple-200 cursor-pointer flex items-center gap-1 shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                  <input type="file" accept="image/*" onChange={handleImageFileUpload} className="hidden" />
                </label>
              </div>
            </div>

            <div>
              <label className="text-[10px] text-slate-400 block mb-1">
                Benefits (one per line)
              </label>
              <textarea
                rows={3}
                value={benefitsText}
                onChange={(e) => setBenefitsText(e.target.value)}
                className="w-full rounded-xl bg-[#090414] border border-purple-900/50 px-3 py-2 text-xs text-white"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              Product Active &amp; Available in Mini App
            </label>

            <button
              type="submit"
              disabled={savingProduct}
              className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {savingProduct ? 'Saving...' : editingId ? 'Update Product' : 'Create Product'}
            </button>
          </form>

          {/* Existing Products List */}
          <div className="lg:col-span-2 space-y-3">
            {data.workshop.products.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl bg-[#120923] border border-purple-900/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-white">{p.name}</span>
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                      {p.priceStars} ⭐ XTR
                    </span>
                    <span className="px-2 py-0.5 rounded bg-purple-900/60 text-purple-200 text-[10px] font-semibold">
                      {p.category} · {p.productType}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        p.isActive
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {p.isActive ? 'ACTIVE' : 'PAUSED'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{p.description}</p>
                  <div className="text-[11px] text-slate-300 flex flex-wrap gap-3 pt-1">
                    <span>Views: {p.metrics.views}</span>
                    <span>Completed: {p.metrics.completedCount}</span>
                    <span>Conv: {p.metrics.conversionPct}%</span>
                    <span className="text-amber-300 font-bold">
                      Revenue: {p.metrics.starsRevenue} ⭐
                    </span>
                    <span>Refunded: {p.metrics.refundedCount}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => populateEditForm(p)}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleQuickToggleProduct(p)}
                    className="px-3 py-1.5 rounded-lg bg-purple-900/50 border border-purple-500/40 text-xs font-bold text-purple-200 cursor-pointer"
                  >
                    {p.isActive ? 'Pause' : 'Enable'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : subTab === 'orders' ? (
        <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white uppercase">
              Telegram Stars Orders, Failures &amp; Refunds
            </h3>
            <span className="text-xs text-slate-400">
              Repeat Buyer Rate: {data.workshop.analytics.buyers.repeatPurchaseRatePct}% (
              {data.workshop.analytics.buyers.repeatWorkshopBuyers}/
              {data.workshop.analytics.buyers.totalWorkshopBuyers})
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-purple-900/40">
                <tr>
                  <th className="py-2 pr-3">Player</th>
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Stars</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Charge / Notes</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-900/30">
                {data.workshop.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 text-slate-200 font-semibold">
                      @{o.username}
                      <div className="text-[10px] text-slate-400 font-mono">{o.telegramId}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-white">{o.productName}</td>
                    <td className="py-2.5 pr-3 text-amber-300 font-bold">{o.priceStars} ⭐</td>
                    <td className="py-2.5 pr-3">
                      <span className="px-2 py-0.5 rounded bg-white/10 font-bold text-[10px]">
                        {o.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-[11px] text-slate-400 max-w-xs truncate">
                      {o.telegramPaymentChargeId || o.failureReason || o.refundReason || '-'}
                    </td>
                    <td className="py-2.5">
                      {o.status === 'COMPLETED' && o.telegramPaymentChargeId && (
                        <button
                          onClick={() => setRefundOrderId(o.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> Refund Stars
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {refundOrderId && (
            <div className="rounded-xl bg-rose-950/30 border border-rose-500/40 p-4 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Reason for Telegram refundStarPayment"
                className="flex-1 min-w-[200px] rounded-xl bg-[#090414] border border-rose-500/40 px-3 py-2 text-xs text-white"
              />
              <button
                onClick={() => handleRefundOrder(refundOrderId)}
                className="px-4 py-2 rounded-xl bg-rose-500 text-white font-bold text-xs cursor-pointer"
              >
                Confirm Stars Refund
              </button>
              <button
                onClick={() => setRefundOrderId(null)}
                className="px-3 py-2 rounded-xl bg-white/10 text-xs text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      ) : subTab === 'memberships' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-5 space-y-3">
            <h3 className="text-sm font-black text-white uppercase">Royal Memberships</h3>
            {data.workshop.memberships.length === 0 ? (
              <p className="text-xs text-slate-400">No Royal Guild memberships yet.</p>
            ) : (
              data.workshop.memberships.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl bg-[#090414] border border-purple-900/40 p-3 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-white">
                      @{m.username} ({m.telegramId})
                    </div>
                    <div className="text-slate-400 mt-0.5">
                      Expires {new Date(m.expiresAt).toLocaleDateString()} · Renewals:{' '}
                      {m.renewalCount}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[10px]">
                    {m.status}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-5 space-y-3">
            <h3 className="text-sm font-black text-white uppercase">Controlled A/B Experiments</h3>
            {data.workshop.analytics.experiments.map((exp) => (
              <div
                key={exp.id}
                className="rounded-xl bg-[#090414] border border-purple-900/40 p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-white">{exp.name}</div>
                    <div className="text-[10px] font-mono text-slate-400">{exp.key}</div>
                  </div>
                  <button
                    onClick={() => handleToggleExperiment(exp.id, !exp.isActive)}
                    className={`px-3 py-1 rounded-lg font-bold text-[11px] cursor-pointer ${
                      exp.isActive
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {exp.isActive ? 'ACTIVE' : 'PAUSED'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {exp.variantBreakdown.map((vb) => (
                    <div key={vb.variantKey} className="rounded-lg bg-[#120923] p-2">
                      <div className="font-bold text-amber-300">{vb.variantKey}</div>
                      <div className="text-slate-300 mt-0.5">
                        Users: {vb.usersAssigned} · Orders: {vb.completedOrders} · Stars:{' '}
                        {vb.starsRevenue} ⭐
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : subTab === 'trust_ledger' ? (
        <div className="space-y-6">
          {/* Trust Metrics Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-[#120923] border border-emerald-500/30 p-4">
              <div className="text-xs text-slate-400">Verified Deposits</div>
              <div className="text-2xl font-black text-emerald-400 mt-1">
                ${data.trust.metrics.totalVerifiedDepositsUsdt.toFixed(2)}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {data.trust.metrics.totalVerifiedDepositsCount} receipts
              </div>
            </div>
            <div className="rounded-2xl bg-[#120923] border border-sky-500/30 p-4">
              <div className="text-xs text-slate-400">Completed Withdrawals</div>
              <div className="text-2xl font-black text-sky-400 mt-1">
                ${data.trust.metrics.totalCompletedWithdrawalsUsdt.toFixed(2)}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {data.trust.metrics.totalCompletedWithdrawalsCount} paid · Avg{' '}
                {data.trust.metrics.avgProcessingHours}h
              </div>
            </div>
            <div className="rounded-2xl bg-[#120923] border border-amber-500/30 p-4">
              <div className="text-xs text-slate-400">Pending Withdrawals</div>
              <div className="text-2xl font-black text-amber-400 mt-1">
                ${data.trust.metrics.pendingWithdrawalsUsdt.toFixed(2)}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {data.trust.metrics.pendingWithdrawalsCount} queued
              </div>
            </div>
            <div className="rounded-2xl bg-[#120923] border border-rose-500/30 p-4">
              <div className="text-xs text-slate-400">Stars Net / Support</div>
              <div className="text-2xl font-black text-white mt-1">
                {data.workshop.accounting.realReceipts.starsNetXtr} ⭐
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Open Tickets: {data.trust.metrics.openComplaintsCount} · Failed Tx:{' '}
                {data.trust.metrics.failedTransactionsCount}
              </div>
            </div>
          </div>

          {/* Funnels + Separated Financial Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-5 space-y-3 text-xs">
              <h3 className="text-sm font-black text-white uppercase flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-amber-400" /> Conversion Funnels
              </h3>
              <div className="rounded-xl bg-[#090414] p-3 space-y-1">
                <div className="font-bold text-amber-300">Workshop Stars Funnel</div>
                <div className="text-slate-300">
                  Opened: {data.workshop.analytics.workshopFunnel.workshopOpened} → Viewed:{' '}
                  {data.workshop.analytics.workshopFunnel.productViewed} → Checkout:{' '}
                  {data.workshop.analytics.workshopFunnel.checkoutInitiated} → Completed:{' '}
                  {data.workshop.analytics.workshopFunnel.paymentCompleted} (
                  {data.workshop.analytics.workshopFunnel.checkoutToPurchasePct}%)
                </div>
              </div>
              <div className="rounded-xl bg-[#090414] p-3 space-y-1">
                <div className="font-bold text-emerald-300">Crypto Deposit Funnel</div>
                <div className="text-slate-300">
                  Visited: {data.workshop.analytics.depositFunnel.depositVisited} → Wallet Opened:{' '}
                  {data.workshop.analytics.depositFunnel.walletOpened} → Verified:{' '}
                  {data.workshop.analytics.depositFunnel.depositVerified} (
                  {data.workshop.analytics.depositFunnel.walletToVerifiedPct}%)
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-5 space-y-3 text-xs">
              <h3 className="text-sm font-black text-white uppercase">
                Segregated Financial Ledger &amp; Liabilities
              </h3>
              <div className="text-slate-300 space-y-1">
                <div>
                  Outstanding In-App Poops:{' '}
                  <span className="text-white font-bold">
                    {data.workshop.accounting.liabilities.outstandingInAppPoops.toLocaleString()}
                  </span>{' '}
                  (≈ ${data.workshop.accounting.liabilities.outstandingPoopsStatedUsd.toFixed(2)} at{' '}
                  {data.workshop.accounting.liabilities.inAppRatePerUsdt}/USDT)
                </div>
                <div className="text-[11px] text-slate-400">
                  {data.workshop.accounting.liabilities.disclaimer}
                </div>
              </div>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {data.workshop.accounting.buckets.map((b, i) => (
                  <div
                    key={i}
                    className="flex justify-between rounded-lg bg-[#090414] px-3 py-1.5 text-[11px]"
                  >
                    <span className="font-mono text-slate-300">
                      {b.bucket} · {b.currency} ({b.direction})
                    </span>
                    <span className="text-amber-300 font-bold">
                      {b.currency === 'POOPS'
                        ? `${b.amountPoops.toLocaleString()} Poops`
                        : `${b.amountDecimal} ${b.currency}`}{' '}
                      ({b.count})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Support Complaints Triage */
        <div className="space-y-3">
          {data.workshop.complaints.length === 0 ? (
            <div className="rounded-2xl bg-[#120923] border border-purple-900/40 p-8 text-center text-xs text-slate-400">
              No support tickets submitted.
            </div>
          ) : (
            data.workshop.complaints.map((c) => {
              const draft = complaintDrafts[c.id] || {
                status: c.status as 'OPEN' | 'IN_PROGRESS' | 'RESOLVED',
                reply: c.adminResponse || '',
              };
              return (
                <div
                  key={c.id}
                  className="rounded-2xl bg-[#120923] border border-purple-900/40 p-4 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-black text-white">{c.subject}</span>
                      <span className="ml-2 text-slate-400">
                        @{c.username} ({c.telegramId}) · {c.category}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold">
                      {c.status}
                    </span>
                  </div>
                  <p className="text-slate-300">{c.message}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        setComplaintDrafts((prev) => ({
                          ...prev,
                          [c.id]: { ...draft, status: e.target.value as any },
                        }))
                      }
                      className="rounded-xl bg-[#090414] border border-purple-900/50 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="RESOLVED">RESOLVED</option>
                    </select>
                    <input
                      type="text"
                      value={draft.reply}
                      onChange={(e) =>
                        setComplaintDrafts((prev) => ({
                          ...prev,
                          [c.id]: { ...draft, reply: e.target.value },
                        }))
                      }
                      placeholder="Write admin resolution note..."
                      className="flex-1 min-w-[200px] rounded-xl bg-[#090414] border border-purple-900/50 px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      onClick={() => handleSaveComplaint(c)}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold cursor-pointer"
                    >
                      Save Response
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
