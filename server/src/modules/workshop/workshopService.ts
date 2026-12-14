import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import { LedgerService } from '../ledger/ledgerService.js';
import { WorkshopAccountingService } from './accountingService.js';
import { WorkshopAnalyticsService } from './analyticsService.js';

export type WorkshopCategory =
  | 'GOLDEN_BISCUITS'
  | 'ROYAL_TREASURES'
  | 'KING_TOM_UPGRADES'
  | 'ROYAL_MEMBERSHIP';

export type WorkshopProductType =
  | 'CONSUMABLE'
  | 'PERMANENT_COSMETIC'
  | 'PERMANENT_UPGRADE'
  | 'PROGRESSION_ACCESS'
  | 'MONTHLY_MEMBERSHIP';

export type MembershipTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'DIAMOND';

export const MEMBERSHIP_TIERS: Record<
  MembershipTier,
  { tier: MembershipTier; badgeTitle: string; dailyBonusPoops: number; prioritySupport: boolean; themeKey: string }
> = {
  BRONZE: {
    tier: 'BRONZE',
    badgeTitle: 'Bronze Guild Member',
    dailyBonusPoops: 100,
    prioritySupport: false,
    themeKey: 'royal_bronze_crest',
  },
  SILVER: {
    tier: 'SILVER',
    badgeTitle: 'Silver Knight Member',
    dailyBonusPoops: 200,
    prioritySupport: false,
    themeKey: 'royal_silver_shield',
  },
  GOLD: {
    tier: 'GOLD',
    badgeTitle: 'Gold Sovereign Member',
    dailyBonusPoops: 300,
    prioritySupport: true,
    themeKey: 'royal_obsidian_gold',
  },
  DIAMOND: {
    tier: 'DIAMOND',
    badgeTitle: 'Diamond Crown Sovereign',
    dailyBonusPoops: 550,
    prioritySupport: true,
    themeKey: 'royal_diamond_prism',
  },
};

export function resolveMembershipTierMeta(rawTier?: string | null, productId?: string | null) {
  const upper = (rawTier || '').toUpperCase();
  if (upper === 'BRONZE' || upper === 'SILVER' || upper === 'GOLD' || upper === 'DIAMOND') {
    return MEMBERSHIP_TIERS[upper];
  }
  const pid = (productId || '').toLowerCase();
  if (pid.includes('bronze')) return MEMBERSHIP_TIERS.BRONZE;
  if (pid.includes('silver')) return MEMBERSHIP_TIERS.SILVER;
  if (pid.includes('diamond')) return MEMBERSHIP_TIERS.DIAMOND;
  return MEMBERSHIP_TIERS.GOLD;
}

export const WORKSHOP_CATEGORIES: readonly WorkshopCategory[] = [
  'GOLDEN_BISCUITS',
  'ROYAL_TREASURES',
  'KING_TOM_UPGRADES',
  'ROYAL_MEMBERSHIP',
];

export const DEFAULT_WORKSHOP_PRODUCTS: Array<{
  id: string;
  slug: string;
  name: string;
  description: string;
  imageUrl: string;
  category: WorkshopCategory;
  productType: WorkshopProductType;
  priceStars: number;
  benefits: string[];
  rewardPoops: bigint;
  miningBoostPerHour: number;
  cosmeticKey?: string;
  membershipDurationDays?: number;
  membershipTier?: MembershipTier;
  purchaseLimitPerUser: number;
  stockLimit: number;
  minLevelRequired: number;
  sortOrder: number;
}> = [
  {
    id: 'golden_honeycomb_biscuit',
    slug: 'golden-honeycomb-biscuit',
    name: 'Golden Honeycomb Treat',
    description:
      'A crisp honey-glazed royal treat for King Tom. Immediately adds +600 TomCoins (Poops) to your in-app balance upon verified Telegram Stars payment.',
    imageUrl: '/assets/dashboard/biscuit_collection.jpg',
    category: 'GOLDEN_BISCUITS',
    productType: 'CONSUMABLE',
    priceStars: 35,
    benefits: ['+600 TomCoins added on purchase', '1x Golden Biscuit Workshop receipt', 'Counts toward Royal Workshop collector stats'],
    rewardPoops: 600n,
    miningBoostPerHour: 0,
    purchaseLimitPerUser: 0,
    stockLimit: 0,
    minLevelRequired: 1,
    sortOrder: 1,
  },
  {
    id: 'royal_feast_hamper',
    slug: 'royal-feast-hamper',
    name: 'Royal Feast Hamper',
    description:
      'Premium assorted Golden Biscuits bundle engineered for steady miners. Grants +1,600 TomCoins and a permanent +10/hr hourly mining speed upgrade.',
    imageUrl: '/assets/dashboard/cat_throne_coins.png',
    category: 'GOLDEN_BISCUITS',
    productType: 'CONSUMABLE',
    priceStars: 95,
    benefits: ['+1,600 TomCoins delivered instantly', '+10 TomCoins/hr permanent mining boost', 'Full Stars receipt in Trust Center'],
    rewardPoops: 1600n,
    miningBoostPerHour: 10,
    purchaseLimitPerUser: 0,
    stockLimit: 0,
    minLevelRequired: 1,
    sortOrder: 2,
  },
  {
    id: 'imperial_crown_aura',
    slug: 'imperial-crown-aura',
    name: 'Imperial Crown Aura',
    description:
      'Permanent golden royal aura cosmetic for King Tom on your Home & Profile showcase. Equippable anytime from your Workshop bag.',
    imageUrl: '/assets/dashboard/crown_3d.png',
    category: 'ROYAL_TREASURES',
    productType: 'PERMANENT_COSMETIC',
    priceStars: 120,
    benefits: ['Permanent Imperial Crown visual aura', 'Equippable Royal Treasure badge', 'Unlimited toggles inside Profile & Workshop'],
    rewardPoops: 0n,
    miningBoostPerHour: 0,
    cosmeticKey: 'imperial_crown_aura',
    purchaseLimitPerUser: 1,
    stockLimit: 0,
    minLevelRequired: 1,
    sortOrder: 3,
  },
  {
    id: 'velvet_treasure_key',
    slug: 'velvet-treasure-key',
    name: 'Velvet Workshop Keypack',
    description:
      'Unlocks permanent Royal Treasures collector access and awards a +800 TomCoin progression bonus alongside your collectible Emblem.',
    imageUrl: '/assets/dashboard/chest_purple.png',
    category: 'ROYAL_TREASURES',
    productType: 'PROGRESSION_ACCESS',
    priceStars: 150,
    benefits: ['Permanent Collector Crest badge', '+800 TomCoins progression grant', 'Priority Royal Workshop collector tier'],
    rewardPoops: 800n,
    miningBoostPerHour: 0,
    cosmeticKey: 'velvet_treasure_crest',
    purchaseLimitPerUser: 1,
    stockLimit: 0,
    minLevelRequired: 1,
    sortOrder: 4,
  },
  {
    id: 'obsidian_pickaxe_upgrade',
    slug: 'obsidian-pickaxe-rig',
    name: 'Obsidian Pickaxe Rig',
    description:
      'Permanent mechanical upgrade for King Tom’s mining workshop. Permanently increases your hourly production rate by +25 TomCoins/hr.',
    imageUrl: '/assets/dashboard/poop_character.png',
    category: 'KING_TOM_UPGRADES',
    productType: 'PERMANENT_UPGRADE',
    priceStars: 180,
    benefits: ['Permanent +25 TomCoins/hr hourly rate upgrade', 'Applies automatically across 24h settlements', 'One-time permanent unlock'],
    rewardPoops: 0n,
    miningBoostPerHour: 25,
    cosmeticKey: 'obsidian_pickaxe_rig',
    purchaseLimitPerUser: 1,
    stockLimit: 0,
    minLevelRequired: 1,
    sortOrder: 5,
  },
  {
    id: 'golden_turbine_upgrade',
    slug: 'golden-vault-turbine',
    name: 'Golden Vault Turbine',
    description:
      'Heavy-duty golden mining turbine crafted for veteran players. Permanently adds +60 TomCoins/hr to King Tom’s base production capacity.',
    imageUrl: '/assets/dashboard/wheel_3d.png',
    category: 'KING_TOM_UPGRADES',
    productType: 'PERMANENT_UPGRADE',
    priceStars: 350,
    benefits: ['Permanent +60 TomCoins/hr mining upgrade', 'Stacks cleanly with all biscuits & rig upgrades', 'Full Telegram Stars transaction receipt'],
    rewardPoops: 0n,
    miningBoostPerHour: 60,
    cosmeticKey: 'golden_vault_turbine',
    purchaseLimitPerUser: 1,
    stockLimit: 0,
    minLevelRequired: 1,
    sortOrder: 6,
  },
  {
    id: 'royal_membership_bronze',
    slug: 'royal-guild-bronze-30d',
    name: 'Bronze Guild Membership (30 Days)',
    description:
      'Optional Bronze supporter pass for 30 days. Includes Bronze Guild badge, +100 TomCoins daily member check-in perk, and Bronze Crown cosmetic flair. No guaranteed monetary return.',
    imageUrl: '/assets/dashboard/biscuit_collection.jpg',
    category: 'ROYAL_MEMBERSHIP',
    productType: 'MONTHLY_MEMBERSHIP',
    priceStars: 99,
    benefits: [
      'Bronze Guild Member badge & profile crest (30 days)',
      'Daily Member Check-In bonus (+100 TomCoins/day)',
      '+5/hr Workshop progression rate boost during membership',
      'Cancel anytime — manual Stars renewal only',
    ],
    rewardPoops: 0n,
    miningBoostPerHour: 5,
    cosmeticKey: 'royal_bronze_crest',
    membershipDurationDays: 30,
    membershipTier: 'BRONZE',
    purchaseLimitPerUser: 0,
    stockLimit: 0,
    minLevelRequired: 1,
    sortOrder: 7,
  },
  {
    id: 'royal_membership_silver',
    slug: 'royal-guild-silver-30d',
    name: 'Silver Knight Membership (30 Days)',
    description:
      'Optional Silver tier pass for 30 days. Unlocks Silver Knight badge, exclusive +200 TomCoins daily check-in perk, and Silver Shield Workshop flair. No guaranteed monetary return.',
    imageUrl: '/assets/dashboard/crown_3d.png',
    category: 'ROYAL_MEMBERSHIP',
    productType: 'MONTHLY_MEMBERSHIP',
    priceStars: 175,
    benefits: [
      'Silver Knight badge & exclusive achievement flair (30 days)',
      'Daily Member Check-In bonus (+200 TomCoins/day)',
      '+10/hr permanent Workshop progression boost while active',
      'Cancel anytime — never auto-billed without confirmation',
    ],
    rewardPoops: 0n,
    miningBoostPerHour: 10,
    cosmeticKey: 'royal_silver_shield',
    membershipDurationDays: 30,
    membershipTier: 'SILVER',
    purchaseLimitPerUser: 0,
    stockLimit: 0,
    minLevelRequired: 1,
    sortOrder: 8,
  },
  {
    id: 'royal_membership_monthly',
    slug: 'royal-guild-membership-30d',
    name: 'Gold Sovereign Membership (30 Days)',
    description:
      '30-day Gold VIP Workshop Pass unlocking Gold Sovereign badge, exclusive +300 TomCoins daily member perk, Royal Obsidian & Gold theme, and Priority Support. No guaranteed monetary return.',
    imageUrl: '/assets/dashboard/cat_throne_coins.png',
    category: 'ROYAL_MEMBERSHIP',
    productType: 'MONTHLY_MEMBERSHIP',
    priceStars: 250,
    benefits: [
      'Gold Sovereign badge & Royal Obsidian Gold theme (30 days)',
      'Exclusive daily Member Bonus claim (+300 TomCoins/day)',
      'Priority Support queue routing in Trust Center',
      'Cancel anytime — access remains active until expiration date',
    ],
    rewardPoops: 0n,
    miningBoostPerHour: 15,
    cosmeticKey: 'royal_obsidian_gold',
    membershipDurationDays: 30,
    membershipTier: 'GOLD',
    purchaseLimitPerUser: 0,
    stockLimit: 0,
    minLevelRequired: 1,
    sortOrder: 9,
  },
  {
    id: 'royal_membership_diamond',
    slug: 'royal-guild-diamond-30d',
    name: 'Diamond Crown Membership (30 Days)',
    description:
      'Top-tier Diamond Guild pass for 30 days. Grants Diamond Sovereign prestige badge, Diamond Prism visual flair, +550 TomCoins daily check-in perk, and Priority Support. No guaranteed monetary return.',
    imageUrl: '/assets/dashboard/wheel_3d.png',
    category: 'ROYAL_MEMBERSHIP',
    productType: 'MONTHLY_MEMBERSHIP',
    priceStars: 450,
    benefits: [
      'Diamond Crown Sovereign prestige badge & Diamond Prism theme',
      'Highest daily Member Check-In perk (+550 TomCoins/day)',
      'VIP Priority Support + Royal Guild Collector status',
      'Manual 30-day Telegram Stars renewal — cancel anytime',
    ],
    rewardPoops: 0n,
    miningBoostPerHour: 30,
    cosmeticKey: 'royal_diamond_prism',
    membershipDurationDays: 30,
    membershipTier: 'DIAMOND',
    purchaseLimitPerUser: 0,
    stockLimit: 0,
    minLevelRequired: 1,
    sortOrder: 10,
  },
];

export interface TelegramCreateInvoiceResponse {
  ok: boolean;
  result?: string;
  description?: string;
}

export class WorkshopService {
  private static initialized = false;
  private static initPromise: Promise<void> | null = null;

  public static async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        const sqlPath = path.resolve(process.cwd(), 'prisma/migrations/workshop_trust_rls.sql');
        if (fs.existsSync(sqlPath)) {
          const rawSql = fs.readFileSync(sqlPath, 'utf8');
          // Run safe table creations and enum guards via raw queries if tables are absent
          try {
            await prisma.workshopProduct.count();
          } catch {
            // Execute statements cleanly if DB isn't pushed yet
            const cleaned = rawSql
              .split('-- =============================================================================\n-- 10. SUPABASE ROW LEVEL SECURITY')[0]
              .split(';')
              .map((s) => s.trim())
              .filter(Boolean);
            for (const stmt of cleaned) {
              if (stmt.startsWith('DO $$')) continue;
              await prisma.$executeRawUnsafe(`${stmt};`).catch(() => {});
            }
          }
        }

        // Seed products idempotently (never overwrite admin edits)
        for (const p of DEFAULT_WORKSHOP_PRODUCTS) {
          const existing = await prisma.workshopProduct.findUnique({ where: { id: p.id } });
          if (!existing) {
            await prisma.workshopProduct.create({
              data: {
                id: p.id,
                slug: p.slug,
                name: p.name,
                description: p.description,
                imageUrl: p.imageUrl,
                category: p.category,
                productType: p.productType,
                priceStars: p.priceStars,
                paymentCurrency: 'XTR',
                benefitsJson: JSON.stringify(p.benefits),
                rewardPoops: p.rewardPoops,
                miningBoostPerHour: p.miningBoostPerHour,
                cosmeticKey: p.cosmeticKey ?? null,
                membershipDurationDays: p.membershipDurationDays ?? null,
                membershipTier: p.membershipTier ?? null,
                purchaseLimitPerUser: p.purchaseLimitPerUser,
                stockLimit: p.stockLimit,
                minLevelRequired: p.minLevelRequired,
                sortOrder: p.sortOrder,
                isActive: true,
              },
            });
          }
        }

        await WorkshopAnalyticsService.seedDefaultExperiments();
        this.initialized = true;
      } catch (err) {
        logger.warn('[WorkshopService] ensureInitialized warning:', err);
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  public static parseBenefits(benefitsJson: string): string[] {
    try {
      const parsed = JSON.parse(benefitsJson);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }

  private static normalizeProductDto(
    p: any,
    ownership?: any,
    userLevel: number = 1,
    now: Date = new Date()
  ) {
    const expired = Boolean(p.expiresAt && new Date(p.expiresAt) <= now);
    const outOfStock = p.stockLimit > 0 && p.soldCount >= p.stockLimit;
    const purchaseCount = ownership?.purchaseCount || 0;
    const limitReached = p.purchaseLimitPerUser > 0 && purchaseCount >= p.purchaseLimitPerUser;
    const levelLocked = userLevel < p.minLevelRequired;

    const isAvailable = p.isActive && !expired && !outOfStock && !levelLocked;
    const canPurchase = isAvailable && !limitReached;

    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      description: p.description,
      imageUrl: p.imageUrl,
      category: p.category as WorkshopCategory,
      productType: p.productType as WorkshopProductType,
      priceStars: p.priceStars,
      paymentCurrency: p.paymentCurrency,
      benefits: this.parseBenefits(p.benefitsJson),
      rewardPoops: Number(p.rewardPoops || 0n),
      miningBoostPerHour: p.miningBoostPerHour,
      cosmeticKey: p.cosmeticKey || null,
      membershipDurationDays: p.membershipDurationDays || null,
      membershipTier: p.membershipTier || null,
      purchaseLimitPerUser: p.purchaseLimitPerUser,
      stockLimit: p.stockLimit,
      soldCount: p.soldCount,
      remainingStock: p.stockLimit > 0 ? Math.max(0, p.stockLimit - p.soldCount) : null,
      minLevelRequired: p.minLevelRequired,
      expiresAt: p.expiresAt ? new Date(p.expiresAt).toISOString() : null,
      isActive: p.isActive,
      isAvailable,
      canPurchase,
      unavailableReason: !p.isActive
        ? 'Currently paused'
        : expired
        ? 'Offer expired'
        : outOfStock
        ? 'Sold out'
        : levelLocked
        ? `Requires Player Level ${p.minLevelRequired}`
        : limitReached
        ? 'Purchase limit reached'
        : null,
      ownership: ownership
        ? {
            quantityOwned: ownership.quantityOwned,
            purchaseCount: ownership.purchaseCount,
            isEquipped: ownership.isEquipped,
            unlockedPermanent: ownership.unlockedPermanent,
            lastPurchasedAt: ownership.lastPurchasedAt.toISOString(),
          }
        : null,
    };
  }

  public static async getActiveMembershipForUser(userId: string, now: Date = new Date()) {
    await this.ensureInitialized();
    const row = await prisma.royalMembership.findUnique({ where: { userId } });
    if (!row) return null;

    let effectiveStatus = row.status;
    if (row.status === 'ACTIVE' && new Date(row.expiresAt) <= now) {
      await prisma.royalMembership.update({
        where: { userId },
        data: { status: 'EXPIRED' },
      });
      effectiveStatus = 'EXPIRED';
    }

    const active = effectiveStatus === 'ACTIVE' && new Date(row.expiresAt) > now;
    const tierMeta = resolveMembershipTierMeta((row as any).tier, row.productId);
    return {
      id: row.id,
      tier: tierMeta.tier,
      status: effectiveStatus as 'ACTIVE' | 'EXPIRED' | 'CANCELLED',
      isActive: active,
      startedAt: row.startedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
      autoRenewNote: row.autoRenewNote || 'Manual 30-day Telegram Stars renewal (never auto-billed without consent).',
      benefits: this.parseBenefits(row.benefitsJson),
      badgeTitle: row.badgeTitle || tierMeta.badgeTitle,
      themeKey: row.themeKey || tierMeta.themeKey,
      dailyBonusPoops: tierMeta.dailyBonusPoops,
      prioritySupport: tierMeta.prioritySupport,
      renewalCount: row.renewalCount,
      daysRemaining: active
        ? Math.max(1, Math.ceil((new Date(row.expiresAt).getTime() - now.getTime()) / (24 * 3600 * 1000)))
        : 0,
    };
  }

  /**
   * User-facing Workshop Catalog, Ownerships, Membership, Orders & A/B Variants
   */
  public static async getWorkshopOverview(userId: string) {
    await this.ensureInitialized();
    const now = new Date();
    const utcDayKey = now.toISOString().slice(0, 10);

    const [user, products, ownerships, orders, membership, experiments, memberBonusToday] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, level: true, poopsBalance: true, accountStatus: true },
      }),
      prisma.workshopProduct.findMany({
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      prisma.userWorkshopOwnership.findMany({ where: { userId } }),
      prisma.workshopOrder.findMany({
        where: { userId },
        take: 25,
        orderBy: { createdAt: 'desc' },
        include: { product: { select: { name: true, imageUrl: true, category: true, productType: true } } },
      }),
      this.getActiveMembershipForUser(userId, now),
      WorkshopAnalyticsService.getUserExperiments(userId),
      prisma.ledgerEntry.findFirst({
        where: {
          userId,
          idempotencyKey: `royal_member_daily_${userId}_${utcDayKey}`,
        },
        select: { id: true },
      }),
    ]);

    if (!user) throw new Error('User not found.');
    const ownMap = new Map(ownerships.map((o) => [o.productId, o]));

    const mappedProducts = products
      .filter((p) => p.isActive || ownMap.has(p.id))
      .map((p) => this.normalizeProductDto(p, ownMap.get(p.id), user.level, now));

    return {
      serverTimestamp: now.toISOString(),
      telegramStarsSupported: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_BOT_TOKEN !== 'TEST_BOT_TOKEN_PLACEHOLDER'),
      termsSummary:
        'Digital goods and memberships in Tom’s Royal Workshop are paid using Telegram Stars (XTR). Purchases are delivered digitally in-app upon verified Telegram payment webhook confirmation and do not promise guaranteed monetary profits.',
      products: mappedProducts,
      membership,
      canClaimMemberDailyPerk: Boolean(membership?.isActive && !memberBonusToday),
      orders: orders.map((o) => ({
        id: o.id,
        productId: o.productId,
        productName: o.product.name,
        productImage: o.product.imageUrl,
        category: o.product.category,
        status: o.status,
        priceStars: o.priceStars,
        paymentCurrency: o.paymentCurrency,
        invoiceUrl: o.invoiceUrl,
        telegramPaymentChargeId: o.telegramPaymentChargeId,
        failureReason: o.failureReason,
        refundReason: o.refundReason,
        fulfilledAt: o.fulfilledAt ? o.fulfilledAt.toISOString() : null,
        refundedAt: o.refundedAt ? o.refundedAt.toISOString() : null,
        createdAt: o.createdAt.toISOString(),
        receipt: o.receiptJson ? JSON.parse(o.receiptJson) : null,
      })),
      experiments,
    };
  }

  /**
   * Creates an authoritative server-priced Telegram Stars order & generates an official Stars invoice link.
   */
  public static async createStarsCheckoutOrder(
    params: {
      userId: string;
      productId: string;
      idempotencyKey?: string;
      abExperimentId?: string;
      abVariantKey?: string;
    },
    createInvoiceFn?: (payload: {
      title: string;
      description: string;
      payload: string;
      currency: 'XTR';
      prices: Array<{ label: string; amount: number }>;
    }) => Promise<string>
  ) {
    await this.ensureInitialized();
    const { userId, productId } = params;
    const now = new Date();
    const cleanIdem =
      params.idempotencyKey?.trim() ||
      `ws_ord_${userId}_${productId}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const existingIdem = await prisma.workshopOrder.findUnique({
      where: { idempotencyKey: cleanIdem },
      include: { product: true },
    });
    if (existingIdem) {
      if (existingIdem.userId !== userId) throw new Error('Forbidden');
      return existingIdem;
    }

    const [user, product, ownership] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, telegramId: true, level: true, accountStatus: true },
      }),
      prisma.workshopProduct.findUnique({ where: { id: productId } }),
      prisma.userWorkshopOwnership.findUnique({
        where: { userId_productId: { userId, productId } },
      }),
    ]);

    if (!user || user.accountStatus !== 'ACTIVE') {
      throw new Error('Your account is restricted from making Workshop purchases.');
    }
    if (!product || !product.isActive) {
      throw new Error('This product is currently unavailable.');
    }
    if (product.expiresAt && product.expiresAt <= now) {
      throw new Error('This offer has expired.');
    }
    if (user.level < product.minLevelRequired) {
      throw new Error(`Requires Player Level ${product.minLevelRequired} to unlock.`);
    }
    if (product.stockLimit > 0 && product.soldCount >= product.stockLimit) {
      throw new Error('This product is currently sold out.');
    }
    if (
      product.purchaseLimitPerUser > 0 &&
      (ownership?.purchaseCount || 0) >= product.purchaseLimitPerUser
    ) {
      throw new Error('You have already reached the purchase limit for this product.');
    }

    const serverPriceStars = Math.max(1, Math.round(product.priceStars));
    const orderId = crypto.randomUUID();
    const invoicePayload = `ws_${orderId}`;

    let invoiceUrl: string;
    if (createInvoiceFn) {
      invoiceUrl = await createInvoiceFn({
        title: product.name.slice(0, 32),
        description: product.description.slice(0, 255),
        payload: invoicePayload,
        currency: 'XTR',
        prices: [{ label: product.name.slice(0, 32), amount: serverPriceStars }],
      });
    } else {
      const token = env.TELEGRAM_BOT_TOKEN;
      if (!token || token === 'TEST_BOT_TOKEN_PLACEHOLDER') {
        throw new Error(
          'Telegram Bot Token is not configured on the server; real Telegram Stars invoices require TELEGRAM_BOT_TOKEN.'
        );
      }

      const tgRes = await fetch(`https://api.telegram.org/bot${token}/createInvoiceLink`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: product.name.slice(0, 32),
          description: product.description.slice(0, 255),
          payload: invoicePayload,
          provider_token: '',
          currency: 'XTR',
          prices: [{ label: product.name.slice(0, 32), amount: serverPriceStars }],
        }),
      });
      const tgJson = (await tgRes.json()) as TelegramCreateInvoiceResponse;
      if (!tgJson.ok || !tgJson.result) {
        logger.error('[WorkshopService] Telegram createInvoiceLink failed:', tgJson);
        throw new Error(tgJson.description || 'Failed to generate official Telegram Stars invoice.');
      }
      invoiceUrl = tgJson.result;
    }

    const order = await prisma.workshopOrder.create({
      data: {
        id: orderId,
        userId,
        productId: product.id,
        status: 'AWAITING_PAYMENT',
        priceStars: serverPriceStars,
        paymentCurrency: 'XTR',
        invoiceUrl,
        invoicePayload,
        idempotencyKey: cleanIdem,
        abExperimentId: params.abExperimentId ?? null,
        abVariantKey: params.abVariantKey ?? null,
      },
      include: { product: true },
    });

    await WorkshopAnalyticsService.trackEvent({
      eventName: 'CHECKOUT_INITIATED',
      userId,
      productId: product.id,
      experimentId: params.abExperimentId,
      variantKey: params.abVariantKey,
      metadata: { orderId: order.id, priceStars: serverPriceStars, currency: 'XTR' },
    }).catch(() => {});

    return order;
  }

  /**
   * Validates Telegram pre_checkout_query within Telegram's 10s limit.
   */
  public static async validatePreCheckoutQuery(query: {
    id: string;
    from: { id: number | bigint };
    currency: string;
    total_amount: number;
    invoice_payload: string;
  }): Promise<{ ok: boolean; errorMessage?: string }> {
    await this.ensureInitialized();

    if (query.currency !== 'XTR') {
      return { ok: false, errorMessage: 'Invalid payment currency. Telegram Stars (XTR) required.' };
    }

    const order = await prisma.workshopOrder.findUnique({
      where: { invoicePayload: query.invoice_payload },
      include: {
        user: { select: { id: true, telegramId: true, level: true, accountStatus: true } },
        product: true,
      },
    });

    if (!order) {
      return { ok: false, errorMessage: 'Workshop order was not found or has expired.' };
    }
    if (order.user.telegramId !== BigInt(query.from.id)) {
      return { ok: false, errorMessage: 'Order belongs to a different Telegram account.' };
    }
    if (order.user.accountStatus !== 'ACTIVE') {
      return { ok: false, errorMessage: 'Account restricted from completing checkout.' };
    }
    if (order.status !== 'AWAITING_PAYMENT' && order.status !== 'PROCESSING') {
      return { ok: false, errorMessage: `Order cannot be paid in status: ${order.status}.` };
    }
    if (query.total_amount !== order.priceStars) {
      return { ok: false, errorMessage: 'Payment amount mismatch detected. Checkout aborted.' };
    }
    if (!order.product.isActive) {
      return { ok: false, errorMessage: 'This Workshop item is no longer active.' };
    }
    if (order.product.expiresAt && order.product.expiresAt <= new Date()) {
      return { ok: false, errorMessage: 'This Workshop offer has expired.' };
    }
    if (order.product.stockLimit > 0 && order.product.soldCount >= order.product.stockLimit) {
      return { ok: false, errorMessage: 'This Workshop item is sold out.' };
    }
    if (order.product.purchaseLimitPerUser > 0) {
      const own = await prisma.userWorkshopOwnership.findUnique({
        where: { userId_productId: { userId: order.userId, productId: order.productId } },
      });
      if ((own?.purchaseCount || 0) >= order.product.purchaseLimitPerUser) {
        return { ok: false, errorMessage: 'Purchase limit reached for this item.' };
      }
    }

    return { ok: true };
  }

  /**
   * Idempotent, atomic order fulfillment strictly triggered by verified Telegram `successful_payment`.
   */
  public static async fulfillTelegramStarsPayment(params: {
    telegramUserId: number | bigint;
    currency: string;
    totalAmount: number;
    invoicePayload: string;
    telegramPaymentChargeId: string;
    providerPaymentChargeId?: string;
  }): Promise<{ fulfilled: boolean; alreadyFulfilled?: boolean; orderId?: string; error?: string }> {
    await this.ensureInitialized();

    if (params.currency !== 'XTR') {
      return { fulfilled: false, error: 'Unsupported payment currency.' };
    }

    // Check global chargeId uniqueness first (duplicate webhook protection)
    const duplicateCharge = await prisma.workshopOrder.findUnique({
      where: { telegramPaymentChargeId: params.telegramPaymentChargeId },
      select: { id: true, status: true },
    });
    if (duplicateCharge && duplicateCharge.status === 'COMPLETED') {
      return { fulfilled: true, alreadyFulfilled: true, orderId: duplicateCharge.id };
    }

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.workshopOrder.findUnique({
        where: { invoicePayload: params.invoicePayload },
        include: { product: true, user: { select: { id: true, telegramId: true } } },
      });

      if (!order) {
        throw new Error(`Order not found for payload ${params.invoicePayload}`);
      }
      if (order.user.telegramId !== BigInt(params.telegramUserId)) {
        throw new Error('Payment sender Telegram ID does not match order owner');
      }
      if (order.status === 'COMPLETED') {
        return { alreadyFulfilled: true, orderId: order.id, isRenewal: false, product: order.product, order };
      }
      if (order.status === 'REFUNDED') {
        throw new Error('Cannot fulfill a refunded order.');
      }
      if (params.totalAmount !== order.priceStars) {
        await tx.workshopOrder.update({
          where: { id: order.id },
          data: {
            status: 'FAILED',
            failureReason: `Paid amount ${params.totalAmount} XTR != server price ${order.priceStars} XTR`,
          },
        });
        throw new Error('Stars payment amount mismatch');
      }

      const now = new Date();
      const receipt = {
        receiptId: `RCPT-${order.id.slice(0, 8).toUpperCase()}`,
        orderId: order.id,
        productId: order.productId,
        productName: order.product.name,
        category: order.product.category,
        priceStars: order.priceStars,
        currency: 'XTR',
        telegramPaymentChargeId: params.telegramPaymentChargeId,
        benefitsDelivered: this.parseBenefits(order.product.benefitsJson),
        fulfilledAt: now.toISOString(),
      };

      const guarded = await tx.workshopOrder.updateMany({
        where: {
          id: order.id,
          status: { in: ['AWAITING_PAYMENT', 'PROCESSING', 'FAILED', 'CANCELLED'] },
        },
        data: {
          status: 'COMPLETED',
          telegramPaymentChargeId: params.telegramPaymentChargeId,
          providerPaymentChargeId: params.providerPaymentChargeId ?? null,
          fulfilledAt: now,
          failureReason: null,
          receiptJson: JSON.stringify(receipt),
        },
      });

      if (guarded.count !== 1) {
        return { alreadyFulfilled: true, orderId: order.id, isRenewal: false, product: order.product, order };
      }

      // 1. Update stock counter & ownership
      await tx.workshopProduct.update({
        where: { id: order.productId },
        data: { soldCount: { increment: 1 } },
      });

      const isPermanent =
        order.product.productType === 'PERMANENT_COSMETIC' ||
        order.product.productType === 'PERMANENT_UPGRADE' ||
        order.product.productType === 'PROGRESSION_ACCESS';

      await tx.userWorkshopOwnership.upsert({
        where: { userId_productId: { userId: order.userId, productId: order.productId } },
        create: {
          id: crypto.randomUUID(),
          userId: order.userId,
          productId: order.productId,
          quantityOwned: order.product.productType === 'CONSUMABLE' ? 1 : 1,
          purchaseCount: 1,
          unlockedPermanent: isPermanent,
          isEquipped: order.product.productType === 'PERMANENT_COSMETIC',
          lastPurchasedAt: now,
        },
        update: {
          quantityOwned: { increment: 1 },
          purchaseCount: { increment: 1 },
          ...(isPermanent ? { unlockedPermanent: true } : {}),
          lastPurchasedAt: now,
        },
      });

      // 2. Grant in-app Poops reward cleanly via LedgerService (idempotent)
      if (order.product.rewardPoops > 0n) {
        await LedgerService.executeBalanceTransaction(tx, {
          userId: order.userId,
          type: 'WORKSHOP_REWARD',
          amount: order.product.rewardPoops,
          referenceId: order.id,
          idempotencyKey: `ws_reward_${order.id}`,
          description: `Royal Workshop purchase: ${order.product.name} (${order.priceStars} Stars)`,
        });

        await WorkshopAccountingService.recordEntry(tx, {
          entryType: 'PROMOTIONAL_POOPS_GRANT',
          bucket: 'POOPS_BALANCE',
          direction: 'CREDIT',
          currency: 'POOPS',
          amountPoops: order.product.rewardPoops,
          referenceType: 'WORKSHOP_ORDER',
          referenceId: order.id,
          userId: order.userId,
          description: `In-app TomCoins granted for ${order.product.name}`,
          idempotencyKey: `acct_ws_poops_${order.id}`,
        });
      }

      // 3. Apply Mining Speed Upgrade boost atomically if product has miningBoostPerHour > 0
      if (order.product.miningBoostPerHour > 0) {
        const ms = await tx.miningSettlement.findUnique({ where: { userId: order.userId } });
        if (ms) {
          await tx.miningSettlement.update({
            where: { userId: order.userId },
            data: {
              boostRatePerHour: { increment: order.product.miningBoostPerHour },
              totalRatePerHour: { increment: order.product.miningBoostPerHour },
            },
          });
        } else {
          await tx.miningSettlement.create({
            data: {
              userId: order.userId,
              baseRatePerHour: 10,
              boostRatePerHour: order.product.miningBoostPerHour,
              totalRatePerHour: 10 + order.product.miningBoostPerHour,
              unclaimedPoops: 0n,
              lastSettledAt: now,
            },
          });
        }
      }

      // 4. Activate or extend Royal Membership
      let isRenewal = false;
      if (order.product.productType === 'MONTHLY_MEMBERSHIP') {
        const days = Math.max(1, order.product.membershipDurationDays || 30);
        const existingMem = await tx.royalMembership.findUnique({ where: { userId: order.userId } });
        const anchorMs =
          existingMem && new Date(existingMem.expiresAt).getTime() > now.getTime()
            ? new Date(existingMem.expiresAt).getTime()
            : now.getTime();
        const nextExpiresAt = new Date(anchorMs + days * 24 * 3600 * 1000);
        isRenewal = Boolean(existingMem);
        const tierMeta = resolveMembershipTierMeta((order.product as any).membershipTier, order.productId);

        await tx.royalMembership.upsert({
          where: { userId: order.userId },
          create: {
            id: crypto.randomUUID(),
            userId: order.userId,
            productId: order.productId,
            tier: tierMeta.tier,
            status: 'ACTIVE',
            startedAt: now,
            expiresAt: nextExpiresAt,
            benefitsJson: order.product.benefitsJson,
            badgeTitle: tierMeta.badgeTitle,
            themeKey: order.product.cosmeticKey || tierMeta.themeKey,
            lastOrderId: order.id,
            renewalCount: 0,
          },
          update: {
            productId: order.productId,
            tier: tierMeta.tier,
            status: 'ACTIVE',
            cancelledAt: null,
            expiresAt: nextExpiresAt,
            benefitsJson: order.product.benefitsJson,
            badgeTitle: tierMeta.badgeTitle,
            themeKey: order.product.cosmeticKey || tierMeta.themeKey,
            lastOrderId: order.id,
            renewalCount: { increment: 1 },
          },
        });
      }

      // 5. Segregated Financial Accounting Receipt (Stars real receipts + operational revenue)
      await WorkshopAccountingService.recordEntry(tx, {
        entryType: 'STARS_PURCHASE_RECEIPT',
        bucket: 'REAL_RECEIPTS',
        direction: 'CREDIT',
        currency: 'XTR',
        amountDecimal: order.priceStars,
        referenceType: 'WORKSHOP_ORDER',
        referenceId: order.id,
        userId: order.userId,
        description: `Verified Telegram Stars payment for ${order.product.name}`,
        idempotencyKey: `acct_ws_stars_${order.id}`,
        metadata: { telegramPaymentChargeId: params.telegramPaymentChargeId },
      });

      await WorkshopAccountingService.recordEntry(tx, {
        entryType: 'STARS_PURCHASE_RECEIPT',
        bucket: 'PURCHASES',
        direction: 'CREDIT',
        currency: 'XTR',
        amountDecimal: order.priceStars,
        referenceType: 'WORKSHOP_ORDER',
        referenceId: order.id,
        userId: order.userId,
        description: `Workshop Stars revenue (${order.product.category})`,
        idempotencyKey: `acct_ws_rev_${order.id}`,
      });

      return { alreadyFulfilled: false, orderId: order.id, isRenewal, product: order.product, order };
    });

    if (!result.alreadyFulfilled) {
      await WorkshopAnalyticsService.trackEvent({
        eventName: 'PAYMENT_COMPLETED',
        userId: result.order.userId,
        productId: result.product.id,
        experimentId: result.order.abExperimentId,
        variantKey: result.order.abVariantKey,
        metadata: { orderId: result.orderId, priceStars: result.order.priceStars },
      }).catch(() => {});

      if (result.product.productType === 'MONTHLY_MEMBERSHIP') {
        await WorkshopAnalyticsService.trackEvent({
          eventName: result.isRenewal ? 'MEMBERSHIP_RENEWED' : 'MEMBERSHIP_PURCHASED',
          userId: result.order.userId,
          productId: result.product.id,
          metadata: { orderId: result.orderId },
        }).catch(() => {});
      }
    }

    return { fulfilled: true, alreadyFulfilled: result.alreadyFulfilled, orderId: result.orderId };
  }

  /**
   * Client payment sheet callback hint (strictly NEVER completes an order!).
   * Used only to mark AWAITING_PAYMENT -> PROCESSING (awaiting webhook) or FAILED / CANCELLED.
   */
  public static async recordClientInvoiceStatus(params: {
    userId: string;
    orderId: string;
    invoiceStatus: 'paid' | 'cancelled' | 'failed' | 'pending';
  }) {
    await this.ensureInitialized();
    const order = await prisma.workshopOrder.findUnique({ where: { id: params.orderId } });
    if (!order || order.userId !== params.userId) {
      throw new Error('Order not found.');
    }

    if (order.status === 'COMPLETED' || order.status === 'REFUNDED') {
      return order;
    }

    if (params.invoiceStatus === 'paid' || params.invoiceStatus === 'pending') {
      if (order.status === 'AWAITING_PAYMENT') {
        return prisma.workshopOrder.update({
          where: { id: order.id },
          data: { status: 'PROCESSING' },
        });
      }
      return order;
    }

    const nextStatus = params.invoiceStatus === 'cancelled' ? 'CANCELLED' : 'FAILED';
    const failureReason =
      params.invoiceStatus === 'cancelled'
        ? 'Checkout closed before completing payment.'
        : 'Telegram payment sheet reported a failure.';

    const updated = await prisma.workshopOrder.update({
      where: { id: order.id },
      data: { status: nextStatus, failureReason },
    });

    await WorkshopAnalyticsService.trackEvent({
      eventName: 'PAYMENT_FAILED',
      userId: params.userId,
      productId: order.productId,
      experimentId: order.abExperimentId,
      variantKey: order.abVariantKey,
      metadata: { orderId: order.id, reason: params.invoiceStatus },
    }).catch(() => {});

    return updated;
  }

  /**
   * Issues an official Telegram Stars refund via Bot API `refundStarPayment` and updates accounting/membership atomically.
   */
  public static async refundStarsOrder(
    params: { orderId: string; reason: string; adminEmail: string },
    telegramRefundFn?: (userId: number, chargeId: string) => Promise<{ ok: boolean; description?: string }>
  ) {
    await this.ensureInitialized();
    const order = await prisma.workshopOrder.findUnique({
      where: { id: params.orderId },
      include: { product: true, user: { select: { id: true, telegramId: true } } },
    });

    if (!order) throw new Error('Workshop order not found.');
    if (order.status === 'REFUNDED') throw new Error('Order has already been refunded.');
    if (order.status !== 'COMPLETED') throw new Error(`Only COMPLETED orders can be refunded (status: ${order.status}).`);
    if (!order.telegramPaymentChargeId) throw new Error('Missing Telegram payment charge ID; cannot refund.');

    const tgUserId = Number(order.user.telegramId);

    let tgRefundRes: { ok: boolean; description?: string };
    if (telegramRefundFn) {
      tgRefundRes = await telegramRefundFn(tgUserId, order.telegramPaymentChargeId);
    } else {
      const token = env.TELEGRAM_BOT_TOKEN;
      if (!token || token === 'TEST_BOT_TOKEN_PLACEHOLDER') {
        throw new Error('TELEGRAM_BOT_TOKEN is required to issue official Telegram Stars refunds.');
      }
      const res = await fetch(`https://api.telegram.org/bot${token}/refundStarPayment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: tgUserId,
          telegram_payment_charge_id: order.telegramPaymentChargeId,
        }),
      });
      tgRefundRes = (await res.json()) as { ok: boolean; description?: string };
    }

    if (!tgRefundRes.ok) {
      throw new Error(tgRefundRes.description || 'Telegram Stars refund API rejected this refund.');
    }

    const now = new Date();
    const updatedOrder = await prisma.$transaction(async (tx) => {
      const updated = await tx.workshopOrder.update({
        where: { id: order.id },
        data: {
          status: 'REFUNDED',
          refundReason: params.reason.trim() || 'Refunded by administrator',
          refundedBy: params.adminEmail,
          refundedAt: now,
        },
      });

      await tx.workshopProduct.updateMany({
        where: { id: order.productId, soldCount: { gte: 1 } },
        data: { soldCount: { decrement: 1 } },
      });

      // Decrement ownership cleanly
      const own = await tx.userWorkshopOwnership.findUnique({
        where: { userId_productId: { userId: order.userId, productId: order.productId } },
      });
      if (own) {
        await tx.userWorkshopOwnership.update({
          where: { id: own.id },
          data: {
            quantityOwned: Math.max(0, own.quantityOwned - 1),
            ...(order.product.purchaseLimitPerUser === 1
              ? { unlockedPermanent: false, isEquipped: false }
              : {}),
          },
        });
      }

      // Revoke membership if refunding the active membership order
      if (order.product.productType === 'MONTHLY_MEMBERSHIP') {
        await tx.royalMembership.updateMany({
          where: { userId: order.userId, lastOrderId: order.id },
          data: { status: 'CANCELLED', cancelledAt: now, expiresAt: now },
        });
      }

      // Debit permanent upgrade boost safely if applicable
      if (order.product.miningBoostPerHour > 0) {
        const ms = await tx.miningSettlement.findUnique({ where: { userId: order.userId } });
        if (ms) {
          const dec = Math.min(ms.boostRatePerHour, order.product.miningBoostPerHour);
          await tx.miningSettlement.update({
            where: { userId: order.userId },
            data: {
              boostRatePerHour: Math.max(0, ms.boostRatePerHour - dec),
              totalRatePerHour: Math.max(ms.baseRatePerHour, ms.totalRatePerHour - dec),
            },
          });
        }
      }

      // Record Refund in Financial Accounting Ledger
      await WorkshopAccountingService.recordEntry(tx, {
        entryType: 'STARS_REFUND_DEBIT',
        bucket: 'REFUNDS',
        direction: 'DEBIT',
        currency: 'XTR',
        amountDecimal: order.priceStars,
        referenceType: 'WORKSHOP_ORDER',
        referenceId: order.id,
        userId: order.userId,
        description: `Telegram Stars refund (${params.reason})`,
        idempotencyKey: `acct_ws_refund_${order.id}`,
        metadata: { refundedBy: params.adminEmail, chargeId: order.telegramPaymentChargeId },
      });

      return updated;
    });

    await WorkshopAnalyticsService.trackEvent({
      eventName: 'REFUND_REQUESTED',
      userId: order.userId,
      productId: order.productId,
      metadata: { orderId: order.id, refunded: true, priceStars: order.priceStars },
    }).catch(() => {});

    return updatedOrder;
  }

  public static async cancelUserMembership(userId: string) {
    await this.ensureInitialized();
    const mem = await prisma.royalMembership.findUnique({ where: { userId } });
    if (!mem || mem.status !== 'ACTIVE') {
      throw new Error('No active Royal Membership found to cancel.');
    }

    const updated = await prisma.royalMembership.update({
      where: { userId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        autoRenewNote: 'Cancelled by member — no future Stars renewals will be prompted automatically.',
      },
    });
    return updated;
  }

  public static async equipCosmetic(userId: string, productId: string, equipped: boolean) {
    await this.ensureInitialized();
    const ownership = await prisma.userWorkshopOwnership.findUnique({
      where: { userId_productId: { userId, productId } },
      include: { product: true },
    });
    if (!ownership || !ownership.unlockedPermanent) {
      throw new Error('You do not own this permanent Royal Workshop cosmetic.');
    }

    return prisma.userWorkshopOwnership.update({
      where: { id: ownership.id },
      data: { isEquipped: equipped },
    });
  }

  public static async claimMemberDailyPerk(userId: string) {
    await this.ensureInitialized();
    const now = new Date();
    const mem = await this.getActiveMembershipForUser(userId, now);
    if (!mem || !mem.isActive) {
      throw new Error('Active Royal Guild Membership is required to claim the daily member perk.');
    }

    const utcDayKey = now.toISOString().slice(0, 10);
    const idempotencyKey = `royal_member_daily_${userId}_${utcDayKey}`;
    const MEMBER_PERK_POOPS = BigInt(mem.dailyBonusPoops || 300);

    return prisma.$transaction(async (tx) => {
      const already = await tx.ledgerEntry.findFirst({
        where: { userId, idempotencyKey },
        select: { id: true },
      });
      if (already) {
        throw new Error(`Today’s ${mem.tier} Member bonus (+${Number(MEMBER_PERK_POOPS)} TomCoins) has already been claimed.`);
      }

      const { balanceAfter } = await LedgerService.executeBalanceTransaction(tx, {
        userId,
        type: 'WORKSHOP_REWARD',
        amount: MEMBER_PERK_POOPS,
        idempotencyKey,
        description: `Royal Guild Membership daily member perk (${utcDayKey})`,
      });

      await WorkshopAccountingService.recordEntry(tx, {
        entryType: 'PROMOTIONAL_POOPS_GRANT',
        bucket: 'PROMO_REWARDS',
        direction: 'CREDIT',
        currency: 'POOPS',
        amountPoops: MEMBER_PERK_POOPS,
        referenceType: 'ROYAL_MEMBERSHIP_PERK',
        referenceId: mem.id,
        userId,
        description: `Daily member perk grant (${utcDayKey})`,
        idempotencyKey: `acct_${idempotencyKey}`,
      });

      return { newBalance: Number(balanceAfter), bonusPoops: Number(MEMBER_PERK_POOPS) };
    });
  }

  // === ADMIN WORKSHOP MANAGEMENT ===

  public static async getAdminWorkshopOverview() {
    await this.ensureInitialized();

    const [
      products,
      orders,
      memberships,
      accounting,
      analytics,
      complaints,
    ] = await Promise.all([
      prisma.workshopProduct.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }] }),
      prisma.workshopOrder.findMany({
        take: 100,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { telegramId: true, username: true, firstName: true } },
          product: { select: { name: true, category: true, productType: true } },
        },
      }),
      prisma.royalMembership.findMany({
        take: 60,
        orderBy: { updatedAt: 'desc' },
        include: { user: { select: { telegramId: true, username: true, firstName: true } } },
      }),
      WorkshopAccountingService.getFinancialBreakdown(),
      WorkshopAnalyticsService.getAdminAnalyticsSummary(),
      prisma.supportComplaint.findMany({
        take: 50,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { telegramId: true, username: true, firstName: true } } },
      }),
    ]);

    // Compute real per-product conversion & repeat buyers
    const orderStatsByProduct = await prisma.workshopOrder.groupBy({
      by: ['productId', 'status'],
      _count: { id: true },
      _sum: { priceStars: true },
    });
    const detailViewsByProduct = await prisma.analyticsEvent.groupBy({
      by: ['productId'],
      where: { eventName: { in: ['PRODUCT_DETAILS_OPENED', 'PRODUCT_VIEWED'] }, productId: { not: null } },
      _count: { id: true },
    });
    const viewMap = new Map(detailViewsByProduct.map((v) => [v.productId!, v._count.id]));

    return {
      products: products.map((p) => {
        const rows = orderStatsByProduct.filter((r) => r.productId === p.id);
        const completedCount = rows.find((r) => r.status === 'COMPLETED')?._count.id || 0;
        const refundedCount = rows.find((r) => r.status === 'REFUNDED')?._count.id || 0;
        const failedCount = rows.find((r) => r.status === 'FAILED')?._count.id || 0;
        const starsRevenue = rows.find((r) => r.status === 'COMPLETED')?._sum.priceStars || 0;
        const views = viewMap.get(p.id) || 0;

        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          description: p.description,
          imageUrl: p.imageUrl,
          category: p.category,
          productType: p.productType,
          priceStars: p.priceStars,
          paymentCurrency: p.paymentCurrency,
          benefits: this.parseBenefits(p.benefitsJson),
          rewardPoops: Number(p.rewardPoops),
          miningBoostPerHour: p.miningBoostPerHour,
          cosmeticKey: p.cosmeticKey,
          membershipDurationDays: p.membershipDurationDays,
          purchaseLimitPerUser: p.purchaseLimitPerUser,
          stockLimit: p.stockLimit,
          soldCount: p.soldCount,
          minLevelRequired: p.minLevelRequired,
          expiresAt: p.expiresAt ? p.expiresAt.toISOString() : null,
          sortOrder: p.sortOrder,
          isActive: p.isActive,
          metrics: {
            views,
            completedCount,
            refundedCount,
            failedCount,
            starsRevenue,
            conversionPct: views > 0 ? Number(((completedCount / views) * 100).toFixed(2)) : 0,
          },
        };
      }),
      orders: orders.map((o) => ({
        id: o.id,
        productId: o.productId,
        productName: o.product.name,
        category: o.product.category,
        telegramId: o.user.telegramId.toString(),
        username: o.user.username || o.user.firstName || 'Player',
        status: o.status,
        priceStars: o.priceStars,
        paymentCurrency: o.paymentCurrency,
        telegramPaymentChargeId: o.telegramPaymentChargeId,
        failureReason: o.failureReason,
        refundReason: o.refundReason,
        refundedBy: o.refundedBy,
        fulfilledAt: o.fulfilledAt ? o.fulfilledAt.toISOString() : null,
        refundedAt: o.refundedAt ? o.refundedAt.toISOString() : null,
        createdAt: o.createdAt.toISOString(),
      })),
      memberships: memberships.map((m) => ({
        id: m.id,
        userId: m.userId,
        telegramId: m.user.telegramId.toString(),
        username: m.user.username || m.user.firstName || 'Player',
        status: m.status,
        badgeTitle: m.badgeTitle,
        themeKey: m.themeKey,
        startedAt: m.startedAt.toISOString(),
        expiresAt: m.expiresAt.toISOString(),
        cancelledAt: m.cancelledAt ? m.cancelledAt.toISOString() : null,
        renewalCount: m.renewalCount,
      })),
      accounting,
      analytics,
      complaints: complaints.map((c) => ({
        id: c.id,
        telegramId: c.user.telegramId.toString(),
        username: c.user.username || c.user.firstName || 'Player',
        category: c.category,
        orderId: c.orderId,
        depositId: c.depositId,
        subject: c.subject,
        message: c.message,
        status: c.status,
        adminResponse: c.adminResponse,
        createdAt: c.createdAt.toISOString(),
      })),
    };
  }

  public static async upsertAdminProduct(
    data: {
      id?: string;
      slug?: string;
      name: string;
      description: string;
      imageUrl: string;
      category: WorkshopCategory;
      productType: WorkshopProductType;
      priceStars: number;
      benefits: string[];
      rewardPoops?: number;
      miningBoostPerHour?: number;
      cosmeticKey?: string | null;
      membershipDurationDays?: number | null;
      membershipTier?: MembershipTier | null;
      purchaseLimitPerUser?: number;
      stockLimit?: number;
      minLevelRequired?: number;
      expiresAt?: string | null;
      sortOrder?: number;
      isActive?: boolean;
    }
  ) {
    await this.ensureInitialized();

    const cleanSlug =
      data.slug?.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-') ||
      `${data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;

    const payload = {
      name: data.name.trim(),
      description: data.description.trim(),
      imageUrl: data.imageUrl.trim(),
      category: data.category,
      productType: data.productType,
      priceStars: Math.max(1, Math.round(data.priceStars)),
      paymentCurrency: 'XTR',
      benefitsJson: JSON.stringify(data.benefits.filter((b) => b.trim().length > 0)),
      rewardPoops: BigInt(Math.max(0, Math.round(data.rewardPoops || 0))),
      miningBoostPerHour: Math.max(0, Math.round(data.miningBoostPerHour || 0)),
      cosmeticKey: data.cosmeticKey?.trim() || null,
      membershipDurationDays: data.membershipDurationDays ? Math.max(1, Math.round(data.membershipDurationDays)) : null,
      membershipTier: data.membershipTier || null,
      purchaseLimitPerUser: Math.max(0, Math.round(data.purchaseLimitPerUser || 0)),
      stockLimit: Math.max(0, Math.round(data.stockLimit || 0)),
      minLevelRequired: Math.max(1, Math.round(data.minLevelRequired || 1)),
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      sortOrder: Math.round(data.sortOrder ?? 10),
      isActive: data.isActive ?? true,
    };

    if (data.id) {
      return prisma.workshopProduct.update({
        where: { id: data.id },
        data: payload,
      });
    }

    return prisma.workshopProduct.create({
      data: {
        id: crypto.randomUUID(),
        slug: cleanSlug,
        ...payload,
      },
    });
  }
}
