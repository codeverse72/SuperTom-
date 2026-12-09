import crypto from 'node:crypto';
import { Prisma, WithdrawalStatus } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import { secureRandomFloat, validateNetworkAddress } from '../../utils/crypto.js';
import { LedgerService } from '../ledger/ledgerService.js';
import { DepositVerificationService } from '../payouts/depositVerificationService.js';
import { WATCH_ADS_DAILY_TARGET, getUtcDayStart } from '../missions/missionController.js';

export const CRATE_ECONOMIC_SETTINGS_KEY = 'crate_economic_settings';
export const MUSK_COIN_REF_USD = 10.0;
export const MUSK_COIN_MIN_WITHDRAWAL = 1.0;
export const MUSK_COIN_WITHDRAWAL_FEE_USDT = 0.0;
export const ESTIMATED_NETWORK_FEE_USD = 0.5;
export const PAID_PURCHASE_TOLERANCE = 0.98; // 2% volatile tolerance matching DepositVerificationService

export type CrateCategory = 'FREE_DAILY' | 'AD_MISSION' | 'REFERRAL' | 'PAID_PREMIUM';
export type CrateThemeVariant =
  | 'wooden'
  | 'silver_blue'
  | 'royal_purple'
  | 'titan_gold'
  | 'diamond_royal'
  | 'legendary_obsidian';

export type CrateAvailabilityStatus =
  | 'AVAILABLE'
  | 'CLAIMED'
  | 'COMPLETE_MISSION'
  | 'INVITE_FRIENDS'
  | 'PURCHASE'
  | 'READY_TO_OPEN'
  | 'DISABLED';

export interface CratePoolSeed {
  rewardKey: string;
  rewardType: 'TOM_COINS' | 'MUSK_COIN';
  label: string;
  amountPoops: bigint;
  amountMusk: number;
  probabilityPct: number;
  isRare: boolean;
  sortOrder: number;
}

export interface CrateSeedDefinition {
  id: string;
  slug: string;
  name: string;
  tierOrder: number;
  category: CrateCategory;
  description: string;
  themeVariant: CrateThemeVariant;
  priceUsdt: number;
  dailyResetHours: number;
  requiredAdsCount: number;
  requiredReferrals: number;
  muskCoinRefUsd: number;
  rewardPools: CratePoolSeed[];
}

export const DEFAULT_CRATES_SEED: CrateSeedDefinition[] = [
  {
    id: 'daily_starter',
    slug: 'daily-starter',
    name: 'Daily Starter Crate',
    tierOrder: 1,
    category: 'FREE_DAILY',
    description: '1 free treasure chest every 24 hours based on server time.',
    themeVariant: 'wooden',
    priceUsdt: 0,
    dailyResetHours: 24,
    requiredAdsCount: 0,
    requiredReferrals: 0,
    muskCoinRefUsd: MUSK_COIN_REF_USD,
    rewardPools: [
      { rewardKey: 'tom_100', rewardType: 'TOM_COINS', label: '100 TOM Coins', amountPoops: 100n, amountMusk: 0, probabilityPct: 45, isRare: false, sortOrder: 1 },
      { rewardKey: 'tom_300', rewardType: 'TOM_COINS', label: '300 TOM Coins', amountPoops: 300n, amountMusk: 0, probabilityPct: 30, isRare: false, sortOrder: 2 },
      { rewardKey: 'tom_400', rewardType: 'TOM_COINS', label: '400 TOM Coins', amountPoops: 400n, amountMusk: 0, probabilityPct: 15, isRare: false, sortOrder: 3 },
      { rewardKey: 'musk_1', rewardType: 'MUSK_COIN', label: '1 Musk Coin', amountPoops: 0n, amountMusk: 1, probabilityPct: 10, isRare: true, sortOrder: 4 },
    ],
  },
  {
    id: 'ad_master',
    slug: 'ad-master',
    name: 'Ad Master Crate',
    tierOrder: 2,
    category: 'AD_MISSION',
    description: 'Unlocks upon completing today’s verified Watch Ads mission (17/17 ads).',
    themeVariant: 'silver_blue',
    priceUsdt: 0,
    dailyResetHours: 24,
    requiredAdsCount: WATCH_ADS_DAILY_TARGET,
    requiredReferrals: 0,
    muskCoinRefUsd: MUSK_COIN_REF_USD,
    rewardPools: [
      { rewardKey: 'tom_100', rewardType: 'TOM_COINS', label: '100 TOM Coins', amountPoops: 100n, amountMusk: 0, probabilityPct: 40, isRare: false, sortOrder: 1 },
      { rewardKey: 'tom_500', rewardType: 'TOM_COINS', label: '500 TOM Coins', amountPoops: 500n, amountMusk: 0, probabilityPct: 30, isRare: false, sortOrder: 2 },
      { rewardKey: 'tom_750', rewardType: 'TOM_COINS', label: '750 TOM Coins', amountPoops: 750n, amountMusk: 0, probabilityPct: 15, isRare: false, sortOrder: 3 },
      { rewardKey: 'musk_1', rewardType: 'MUSK_COIN', label: '1 Musk Coin', amountPoops: 0n, amountMusk: 1, probabilityPct: 15, isRare: true, sortOrder: 4 },
    ],
  },
  {
    id: 'referral_champion',
    slug: 'referral-champion',
    name: 'Referral Champion Crate',
    tierOrder: 3,
    category: 'REFERRAL',
    description: 'Invite 10 legitimate friends today to unlock a royal chest (resets daily at 00:00 UTC).',
    themeVariant: 'royal_purple',
    priceUsdt: 0,
    dailyResetHours: 24,
    requiredAdsCount: 0,
    requiredReferrals: 10,
    muskCoinRefUsd: MUSK_COIN_REF_USD,
    rewardPools: [
      { rewardKey: 'tom_250', rewardType: 'TOM_COINS', label: '250 TOM Coins', amountPoops: 250n, amountMusk: 0, probabilityPct: 35, isRare: false, sortOrder: 1 },
      { rewardKey: 'tom_500', rewardType: 'TOM_COINS', label: '500 TOM Coins', amountPoops: 500n, amountMusk: 0, probabilityPct: 30, isRare: false, sortOrder: 2 },
      { rewardKey: 'tom_700', rewardType: 'TOM_COINS', label: '700 TOM Coins', amountPoops: 700n, amountMusk: 0, probabilityPct: 15, isRare: false, sortOrder: 3 },
      { rewardKey: 'musk_1', rewardType: 'MUSK_COIN', label: '1 Musk Coin', amountPoops: 0n, amountMusk: 1, probabilityPct: 20, isRare: true, sortOrder: 4 },
    ],
  },
  {
    id: 'titan_premium',
    slug: 'titan-premium',
    name: 'Titan Premium Crate',
    tierOrder: 4,
    category: 'PAID_PREMIUM',
    description: 'Heavy bullion gold vault unlocked via verified $2.00 USDT on-chain payment.',
    themeVariant: 'titan_gold',
    priceUsdt: 2.0,
    dailyResetHours: 0,
    requiredAdsCount: 0,
    requiredReferrals: 0,
    muskCoinRefUsd: MUSK_COIN_REF_USD,
    rewardPools: [
      { rewardKey: 'tom_1000', rewardType: 'TOM_COINS', label: '1,000 TOM Coins', amountPoops: 1000n, amountMusk: 0, probabilityPct: 12, isRare: false, sortOrder: 1 },
      { rewardKey: 'tom_1500', rewardType: 'TOM_COINS', label: '1,500 TOM Coins', amountPoops: 1500n, amountMusk: 0, probabilityPct: 8, isRare: false, sortOrder: 2 },
      { rewardKey: 'tom_3000', rewardType: 'TOM_COINS', label: '3,000 TOM Coins', amountPoops: 3000n, amountMusk: 0, probabilityPct: 5, isRare: false, sortOrder: 3 },
      { rewardKey: 'musk_1', rewardType: 'MUSK_COIN', label: '1 Musk Coin', amountPoops: 0n, amountMusk: 1, probabilityPct: 75, isRare: true, sortOrder: 4 },
    ],
  },
  {
    id: 'elite_premium',
    slug: 'elite-premium',
    name: 'Elite Premium Crate',
    tierOrder: 5,
    category: 'PAID_PREMIUM',
    description: 'Diamond-encrusted royal chest unlocked via verified $2.50 USDT on-chain payment.',
    themeVariant: 'diamond_royal',
    priceUsdt: 2.5,
    dailyResetHours: 0,
    requiredAdsCount: 0,
    requiredReferrals: 0,
    muskCoinRefUsd: MUSK_COIN_REF_USD,
    rewardPools: [
      { rewardKey: 'tom_2500', rewardType: 'TOM_COINS', label: '2,500 TOM Coins', amountPoops: 2500n, amountMusk: 0, probabilityPct: 8, isRare: false, sortOrder: 1 },
      { rewardKey: 'tom_3500', rewardType: 'TOM_COINS', label: '3,500 TOM Coins', amountPoops: 3500n, amountMusk: 0, probabilityPct: 6, isRare: false, sortOrder: 2 },
      { rewardKey: 'tom_4000', rewardType: 'TOM_COINS', label: '4,000 TOM Coins', amountPoops: 4000n, amountMusk: 0, probabilityPct: 3, isRare: false, sortOrder: 3 },
      { rewardKey: 'musk_1', rewardType: 'MUSK_COIN', label: '1 Musk Coin', amountPoops: 0n, amountMusk: 1, probabilityPct: 83, isRare: true, sortOrder: 4 },
    ],
  },
  {
    id: 'legendary_premium',
    slug: 'legendary-premium',
    name: 'Legendary Premium Crate',
    tierOrder: 6,
    category: 'PAID_PREMIUM',
    description: 'Prestige black-and-gold chest unlocked via verified $3.00 USDT on-chain payment.',
    themeVariant: 'legendary_obsidian',
    priceUsdt: 3.0,
    dailyResetHours: 0,
    requiredAdsCount: 0,
    requiredReferrals: 0,
    muskCoinRefUsd: MUSK_COIN_REF_USD,
    rewardPools: [
      { rewardKey: 'tom_2000', rewardType: 'TOM_COINS', label: '2,000 TOM Coins', amountPoops: 2000n, amountMusk: 0, probabilityPct: 5, isRare: false, sortOrder: 1 },
      { rewardKey: 'tom_3000', rewardType: 'TOM_COINS', label: '3,000 TOM Coins', amountPoops: 3000n, amountMusk: 0, probabilityPct: 4, isRare: false, sortOrder: 2 },
      { rewardKey: 'tom_6000', rewardType: 'TOM_COINS', label: '6,000 TOM Coins', amountPoops: 6000n, amountMusk: 0, probabilityPct: 2, isRare: false, sortOrder: 3 },
      { rewardKey: 'musk_1', rewardType: 'MUSK_COIN', label: '1 Musk Coin', amountPoops: 0n, amountMusk: 1, probabilityPct: 89, isRare: true, sortOrder: 4 },
    ],
  },
];

export function validateProbabilityDistribution(
  pools: Array<{ rewardKey?: string; probabilityPct: number; isActive?: boolean }>
): { valid: boolean; totalPct: number; error?: string } {
  if (!Array.isArray(pools) || pools.length === 0) {
    return { valid: false, totalPct: 0, error: 'At least one reward tier is required.' };
  }

  let total = 0;
  for (const item of pools) {
    const pct = Number(item.probabilityPct);
    if (!Number.isFinite(pct) || pct < 0) {
      return {
        valid: false,
        totalPct: total,
        error: `Invalid probability value for ${item.rewardKey || 'reward'}: ${item.probabilityPct}`,
      };
    }
    if (item.isActive !== false) {
      total += pct;
    }
  }

  const rounded = Number(total.toFixed(4));
  return { valid: true, totalPct: rounded };
}

export function selectWeightedCrateReward<
  T extends { probabilityPct: number | string | { toString(): string }; isActive?: boolean }
>(pools: T[], randomFloatFn: () => number = secureRandomFloat): T {
  const enabled = pools.filter((p) => p.isActive !== false);
  if (enabled.length === 0) {
    throw new Error('Crate reward pool has no active rewards configured.');
  }

  const weighted = enabled.filter((p) => Number(p.probabilityPct) > 0);
  if (weighted.length === 0) {
    const idx = Math.floor(randomFloatFn() * enabled.length);
    return enabled[Math.min(idx, enabled.length - 1)];
  }

  const totalWeight = weighted.reduce((sum, p) => sum + Number(p.probabilityPct), 0);
  const roll = randomFloatFn() * totalWeight;
  let cumulative = 0;

  for (const item of weighted) {
    cumulative += Number(item.probabilityPct);
    if (roll < cumulative) {
      return item;
    }
  }

  return weighted[weighted.length - 1];
}

export function evaluateDailyResetStatus(
  lastClaimAt: Date | string | null | undefined,
  resetHours: number,
  now: Date = new Date()
): { available: boolean; nextUnlockAt: string | null; remainingMs: number } {
  if (!lastClaimAt) {
    return { available: true, nextUnlockAt: null, remainingMs: 0 };
  }

  const lastMs = lastClaimAt instanceof Date ? lastClaimAt.getTime() : new Date(lastClaimAt).getTime();
  if (Number.isNaN(lastMs)) {
    return { available: true, nextUnlockAt: null, remainingMs: 0 };
  }

  const windowMs = Math.max(1, resetHours) * 3600 * 1000;
  const unlockMs = lastMs + windowMs;
  const remainingMs = Math.max(0, unlockMs - now.getTime());

  return {
    available: remainingMs === 0,
    nextUnlockAt: remainingMs > 0 ? new Date(unlockMs).toISOString() : null,
    remainingMs,
  };
}

export interface CrateEconomicsTierInput {
  id: string;
  name: string;
  priceUsdt: number;
  muskProbPct: number;
  expectedTomCoins: number;
  muskCoinRefUsd: number;
  poopsPerUsdt?: number;
}

export function computeEconomicSustainabilityMetrics(params: {
  paidTiers: CrateEconomicsTierInput[];
  reserveUsdt: number;
  totalRevenueUsdt: number;
  totalMuskDistributed: number;
  totalMuskOutstanding: number;
  totalMuskWithdrawnUsd: number;
  pendingWithdrawalsUsd: number;
  isGuaranteedRedemption: boolean;
}) {
  const tierEconomics = params.paidTiers.map((tier) => {
    const muskEvUsd = (tier.muskProbPct / 100) * tier.muskCoinRefUsd;
    const gasBufferUsd = (tier.muskProbPct / 100) * ESTIMATED_NETWORK_FEE_USD;
    const tomPerUsd = tier.poopsPerUsdt || env.POOPS_PER_USDT || 2000;
    const tomRefUsd = tier.expectedTomCoins / tomPerUsd;
    const totalExpectedPayoutUsd = Number((muskEvUsd + gasBufferUsd + tomRefUsd).toFixed(4));
    const expectedNetMarginUsd = Number((tier.priceUsdt - totalExpectedPayoutUsd).toFixed(4));
    const marginPct = tier.priceUsdt > 0 ? Number(((expectedNetMarginUsd / tier.priceUsdt) * 100).toFixed(2)) : 0;

    return {
      id: tier.id,
      name: tier.name,
      priceUsdt: tier.priceUsdt,
      muskProbPct: tier.muskProbPct,
      expectedMuskCostUsd: Number(muskEvUsd.toFixed(4)),
      estimatedGasBufferUsd: Number(gasBufferUsd.toFixed(4)),
      expectedTomRefUsd: Number(tomRefUsd.toFixed(4)),
      expectedNetMarginUsd,
      marginPct,
      isUnitPositive: expectedNetMarginUsd > 0,
    };
  });

  const outstandingLiabilityUsd = Number((params.totalMuskOutstanding * MUSK_COIN_REF_USD).toFixed(2));
  const pendingWithdrawalLiabilityUsd = Number(params.pendingWithdrawalsUsd.toFixed(2));
  const maxExposureUsd = Number((outstandingLiabilityUsd + pendingWithdrawalLiabilityUsd).toFixed(2));
  const reserveCoveragePct =
    maxExposureUsd > 0
      ? Number(((params.reserveUsdt / maxExposureUsd) * 100).toFixed(1))
      : params.reserveUsdt > 0
      ? 100
      : 100;

  const canHonorGuaranteedRedemption =
    params.isGuaranteedRedemption && params.reserveUsdt >= maxExposureUsd && tierEconomics.every((t) => t.isUnitPositive);

  const warnings: string[] = [];
  if (params.reserveUsdt < maxExposureUsd) {
    warnings.push(
      `Reserve balance ($${params.reserveUsdt.toFixed(2)}) is below maximum outstanding Musk Coin exposure ($${maxExposureUsd.toFixed(2)}). Top up prize reserves or keep reference value mode active.`
    );
  }
  for (const t of tierEconomics) {
    if (!t.isUnitPositive) {
      warnings.push(`Tier "${t.name}" has negative expected unit margin (${t.marginPct}%). Adjust price or reward weights.`);
    }
  }

  return {
    reserveUsdt: Number(params.reserveUsdt.toFixed(2)),
    totalRevenueUsdt: Number(params.totalRevenueUsdt.toFixed(2)),
    totalMuskDistributed: Number(params.totalMuskDistributed.toFixed(4)),
    totalMuskWithdrawnUsd: Number(params.totalMuskWithdrawnUsd.toFixed(2)),
    outstandingLiabilityUsd,
    pendingWithdrawalLiabilityUsd,
    maxExposureUsd,
    reserveCoveragePct,
    isGuaranteedRedemption: params.isGuaranteedRedemption,
    canHonorGuaranteedRedemption,
    warnings,
    tierEconomics,
  };
}

let schemaAndSeedPromise: Promise<void> | null = null;
let schemaInitialized = false;

export class CrateService {
  /**
   * Idempotently ensures isolated Crate tables & default 6 crate tiers exist.
   * Allows zero-downtime deployment on Render even before manual prisma db push.
   */
  public static async ensureSchemaAndSeeded(): Promise<void> {
    if (schemaInitialized) return;
    if (schemaAndSeedPromise) return schemaAndSeedPromise;

    schemaAndSeedPromise = (async () => {
      try {
        await prisma.$executeRawUnsafe(`
          DO $$ BEGIN
            ALTER TYPE "LedgerType" ADD VALUE IF NOT EXISTS 'CRATE_REWARD';
          EXCEPTION WHEN duplicate_object THEN null;
          END $$;
        `);

        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "crate_types" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "slug" TEXT NOT NULL UNIQUE,
            "name" TEXT NOT NULL,
            "tierOrder" INTEGER NOT NULL UNIQUE,
            "category" TEXT NOT NULL,
            "description" TEXT NOT NULL,
            "themeVariant" TEXT NOT NULL,
            "priceUsdt" DECIMAL(18,4) NOT NULL DEFAULT 0,
            "isActive" BOOLEAN NOT NULL DEFAULT true,
            "dailyResetHours" INTEGER NOT NULL DEFAULT 24,
            "requiredAdsCount" INTEGER NOT NULL DEFAULT 0,
            "requiredReferrals" INTEGER NOT NULL DEFAULT 0,
            "muskCoinRefUsd" DECIMAL(18,4) NOT NULL DEFAULT 10.0,
            "maxDailyOpenings" INTEGER NOT NULL DEFAULT 0,
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);

        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "crate_reward_pools" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "crateTypeId" TEXT NOT NULL REFERENCES "crate_types"("id") ON DELETE CASCADE,
            "rewardKey" TEXT NOT NULL,
            "rewardType" TEXT NOT NULL,
            "label" TEXT NOT NULL,
            "amountPoops" BIGINT NOT NULL DEFAULT 0,
            "amountMusk" DECIMAL(18,4) NOT NULL DEFAULT 0,
            "probabilityPct" DECIMAL(12,4) NOT NULL,
            "isRare" BOOLEAN NOT NULL DEFAULT false,
            "sortOrder" INTEGER NOT NULL DEFAULT 0,
            "isActive" BOOLEAN NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "crate_reward_pools_crateTypeId_rewardKey_key" UNIQUE ("crateTypeId", "rewardKey")
          );
        `);

        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "crate_probability_config" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "crateTypeId" TEXT NOT NULL UNIQUE REFERENCES "crate_types"("id") ON DELETE CASCADE,
            "muskCoinProbability" DECIMAL(12,4) NOT NULL,
            "totalProbabilityPct" DECIMAL(12,4) NOT NULL DEFAULT 100.0,
            "distributionJson" TEXT NOT NULL,
            "updatedByAdminId" TEXT,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);

        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "user_crate_inventory" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
            "crateTypeId" TEXT NOT NULL REFERENCES "crate_types"("id") ON DELETE CASCADE,
            "availableQty" INTEGER NOT NULL DEFAULT 0,
            "totalUnlocked" INTEGER NOT NULL DEFAULT 0,
            "totalOpened" INTEGER NOT NULL DEFAULT 0,
            "lastDailyClaimAt" TIMESTAMP(3),
            "lastUnlockedAt" TIMESTAMP(3),
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "user_crate_inventory_userId_crateTypeId_key" UNIQUE ("userId", "crateTypeId")
          );
        `);

        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "crate_openings" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
            "crateTypeId" TEXT NOT NULL REFERENCES "crate_types"("id") ON DELETE CASCADE,
            "rewardPoolId" TEXT,
            "rewardType" TEXT NOT NULL,
            "rewardLabel" TEXT NOT NULL,
            "amountPoops" BIGINT NOT NULL DEFAULT 0,
            "amountMusk" DECIMAL(18,4) NOT NULL DEFAULT 0,
            "probabilityUsed" DECIMAL(12,4) NOT NULL,
            "transactionRef" TEXT NOT NULL UNIQUE,
            "idempotencyKey" TEXT NOT NULL UNIQUE,
            "claimWindowKey" TEXT UNIQUE,
            "purchaseId" TEXT UNIQUE,
            "status" TEXT NOT NULL DEFAULT 'COMPLETED',
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);

        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "crate_reward_transactions" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "openingId" TEXT NOT NULL UNIQUE,
            "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
            "crateTypeId" TEXT NOT NULL,
            "currency" TEXT NOT NULL,
            "amountPoops" BIGINT NOT NULL DEFAULT 0,
            "amountMusk" DECIMAL(18,4) NOT NULL DEFAULT 0,
            "muskBalanceBefore" DECIMAL(18,4) NOT NULL DEFAULT 0,
            "muskBalanceAfter" DECIMAL(18,4) NOT NULL DEFAULT 0,
            "tomBalanceBefore" BIGINT NOT NULL DEFAULT 0,
            "tomBalanceAfter" BIGINT NOT NULL DEFAULT 0,
            "ledgerEntryId" TEXT,
            "transactionRef" TEXT NOT NULL UNIQUE,
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);

        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "crate_purchase_transactions" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
            "crateTypeId" TEXT NOT NULL REFERENCES "crate_types"("id") ON DELETE CASCADE,
            "depositId" TEXT NOT NULL UNIQUE,
            "priceUsdt" DECIMAL(18,4) NOT NULL,
            "currency" TEXT NOT NULL,
            "network" TEXT NOT NULL,
            "receivingAddress" TEXT NOT NULL,
            "txHash" TEXT UNIQUE,
            "status" TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
            "verifiedAt" TIMESTAMP(3),
            "openedAt" TIMESTAMP(3),
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);

        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "musk_coin_balances" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "userId" TEXT NOT NULL UNIQUE REFERENCES "User"("id") ON DELETE CASCADE,
            "balance" DECIMAL(18,4) NOT NULL DEFAULT 0,
            "lockedBalance" DECIMAL(18,4) NOT NULL DEFAULT 0,
            "lifetimeEarned" DECIMAL(18,4) NOT NULL DEFAULT 0,
            "lifetimeWithdrawn" DECIMAL(18,4) NOT NULL DEFAULT 0,
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);

        await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "musk_coin_withdrawals" (
            "id" TEXT NOT NULL PRIMARY KEY,
            "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
            "amountMusk" DECIMAL(18,4) NOT NULL,
            "referenceUsd" DECIMAL(18,4) NOT NULL,
            "feeUsdt" DECIMAL(18,4) NOT NULL DEFAULT 0,
            "network" TEXT NOT NULL,
            "walletAddress" TEXT NOT NULL,
            "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING',
            "txHash" TEXT,
            "rejectionReason" TEXT,
            "reviewedBy" TEXT,
            "reviewedAt" TIMESTAMP(3),
            "adminNotes" TEXT,
            "transactionRef" TEXT NOT NULL UNIQUE,
            "idempotencyKey" TEXT NOT NULL UNIQUE,
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
          );
        `);

        await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "crate_openings_userId_createdAt_idx" ON "crate_openings"("userId", "createdAt");`);
        await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "crate_reward_transactions_userId_createdAt_idx" ON "crate_reward_transactions"("userId", "createdAt");`);
        await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "crate_purchase_transactions_userId_status_idx" ON "crate_purchase_transactions"("userId", "status");`);
        await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "musk_coin_withdrawals_userId_createdAt_idx" ON "musk_coin_withdrawals"("userId", "createdAt");`);

        // Seed missing crate tiers & pools idempotently (never overwrite admin edits)
        for (const seed of DEFAULT_CRATES_SEED) {
          const existing = await prisma.crateType.findUnique({ where: { id: seed.id } });
          if (!existing) {
            const muskEntry = seed.rewardPools.find((r) => r.rewardType === 'MUSK_COIN');
            await prisma.crateType.create({
              data: {
                id: seed.id,
                slug: seed.slug,
                name: seed.name,
                tierOrder: seed.tierOrder,
                category: seed.category,
                description: seed.description,
                themeVariant: seed.themeVariant,
                priceUsdt: seed.priceUsdt,
                dailyResetHours: seed.dailyResetHours,
                requiredAdsCount: seed.requiredAdsCount,
                requiredReferrals: seed.requiredReferrals,
                muskCoinRefUsd: seed.muskCoinRefUsd,
                rewardPools: {
                  create: seed.rewardPools.map((rp) => ({
                    rewardKey: rp.rewardKey,
                    rewardType: rp.rewardType,
                    label: rp.label,
                    amountPoops: rp.amountPoops,
                    amountMusk: rp.amountMusk,
                    probabilityPct: rp.probabilityPct,
                    isRare: rp.isRare,
                    sortOrder: rp.sortOrder,
                  })),
                },
                probabilityConfig: {
                  create: {
                    muskCoinProbability: muskEntry?.probabilityPct ?? 0,
                    totalProbabilityPct: 100,
                    distributionJson: JSON.stringify(
                      seed.rewardPools.map((rp) => ({
                        rewardKey: rp.rewardKey,
                        label: rp.label,
                        probabilityPct: rp.probabilityPct,
                      }))
                    ),
                  },
                },
              },
            });
          }
        }

        // One-time sync for updated v2 probabilities (10%, 15%, 20%, 75%, 83%, 89%) without overwriting future admin edits
        const v2ProbSynced = await prisma.systemSetting.findUnique({
          where: { key: 'crates_prob_seed_v2_applied' },
        });
        if (!v2ProbSynced) {
          for (const seed of DEFAULT_CRATES_SEED) {
            const muskEntry = seed.rewardPools.find((r) => r.rewardType === 'MUSK_COIN');
            for (const rp of seed.rewardPools) {
              await prisma.crateRewardPool.updateMany({
                where: { crateTypeId: seed.id, rewardKey: rp.rewardKey },
                data: { probabilityPct: rp.probabilityPct },
              });
            }
            await prisma.crateProbabilityConfig.updateMany({
              where: { crateTypeId: seed.id },
              data: {
                muskCoinProbability: muskEntry?.probabilityPct ?? 0,
                totalProbabilityPct: 100,
                distributionJson: JSON.stringify(
                  seed.rewardPools.map((rp) => ({
                    rewardKey: rp.rewardKey,
                    label: rp.label,
                    probabilityPct: rp.probabilityPct,
                  }))
                ),
              },
            });
          }
          await prisma.systemSetting.create({
            data: {
              key: 'crates_prob_seed_v2_applied',
              value: 'true',
              description: 'One-time migration applying 10%/15%/20%/75%/83%/89% Musk Coin crate probabilities',
            },
          });
        }

        // Sync Referral Champion daily reset rule/description once
        const dailyRefSync = await prisma.systemSetting.findUnique({
          where: { key: 'crates_daily_referral_reset_v1' },
        });
        if (!dailyRefSync) {
          await prisma.crateType.updateMany({
            where: { id: 'referral_champion' },
            data: {
              dailyResetHours: 24,
              description: 'Invite 10 legitimate friends today to unlock a royal chest (resets daily at 00:00 UTC).',
            },
          });
          await prisma.systemSetting.create({
            data: {
              key: 'crates_daily_referral_reset_v1',
              value: 'true',
              description: 'Marks Referral Champion crate as daily 00:00 UTC reset',
            },
          });
        }

        // Widen probability DECIMAL columns once so admin can enter arbitrary values without numeric overflow
        const widenProbSync = await prisma.systemSetting.findUnique({
          where: { key: 'crates_prob_column_widen_v1' },
        });
        if (!widenProbSync) {
          await prisma.$executeRawUnsafe(`ALTER TABLE "crate_reward_pools" ALTER COLUMN "probabilityPct" TYPE DECIMAL(12,4);`);
          await prisma.$executeRawUnsafe(`ALTER TABLE "crate_probability_config" ALTER COLUMN "muskCoinProbability" TYPE DECIMAL(12,4);`);
          await prisma.$executeRawUnsafe(`ALTER TABLE "crate_probability_config" ALTER COLUMN "totalProbabilityPct" TYPE DECIMAL(12,4);`);
          await prisma.$executeRawUnsafe(`ALTER TABLE "crate_openings" ALTER COLUMN "probabilityUsed" TYPE DECIMAL(12,4);`);
          await prisma.systemSetting.create({
            data: {
              key: 'crates_prob_column_widen_v1',
              value: 'true',
              description: 'Widens crate probability columns to DECIMAL(12,4) for unrestricted admin configuration',
            },
          });
        }

        // Sync Ad Master Crate daily target to 17 ads once
        const adTarget17Sync = await prisma.systemSetting.findUnique({
          where: { key: 'crates_ad_master_target_17_v1' },
        });
        if (!adTarget17Sync) {
          await prisma.crateType.updateMany({
            where: { id: 'ad_master' },
            data: {
              requiredAdsCount: WATCH_ADS_DAILY_TARGET,
              description: 'Unlocks upon completing today’s verified Watch Ads mission (17/17 ads).',
            },
          });
          await prisma.systemSetting.create({
            data: {
              key: 'crates_ad_master_target_17_v1',
              value: 'true',
              description: 'Updates Ad Master Crate daily threshold to 17 verified ads',
            },
          });
        }

        // Seed economic sustainability config if missing
        const existingEcon = await prisma.systemSetting.findUnique({
          where: { key: CRATE_ECONOMIC_SETTINGS_KEY },
        });
        if (!existingEcon) {
          await prisma.systemSetting.create({
            data: {
              key: CRATE_ECONOMIC_SETTINGS_KEY,
              value: JSON.stringify({
                reserveUsdt: 250.0,
                isGuaranteedRedemption: false,
              }),
              description: 'Crates prize reserve and Musk Coin redemption sustainability configuration',
            },
          });
        }

        schemaInitialized = true;
      } catch (err) {
        schemaAndSeedPromise = null;
        logger.error('[CrateService] Schema & seed initialization error:', err);
        throw err;
      }
    })();

    return schemaAndSeedPromise;
  }

  public static async getEconomicSettings(): Promise<{
    reserveUsdt: number;
    isGuaranteedRedemption: boolean;
  }> {
    const row = await prisma.systemSetting.findUnique({
      where: { key: CRATE_ECONOMIC_SETTINGS_KEY },
    });
    if (!row) {
      return { reserveUsdt: 250.0, isGuaranteedRedemption: false };
    }
    try {
      const parsed = JSON.parse(row.value) as { reserveUsdt?: number; isGuaranteedRedemption?: boolean };
      return {
        reserveUsdt: Number.isFinite(Number(parsed.reserveUsdt)) ? Number(parsed.reserveUsdt) : 250.0,
        isGuaranteedRedemption: Boolean(parsed.isGuaranteedRedemption),
      };
    } catch {
      return { reserveUsdt: 250.0, isGuaranteedRedemption: false };
    }
  }

  /**
   * Anti-fraud referral verification: counts distinct, active referred users excluding self-referrals.
   * When `since` is supplied, counts ONLY referrals joined since that server timestamp (e.g. 00:00 UTC today).
   */
  public static async getQualifyingReferralCount(userId: string, since?: Date): Promise<number> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { telegramId: true },
    });
    if (!user) return 0;

    const validReferrals = await prisma.referral.findMany({
      where: {
        referrerId: userId,
        status: { in: ['QUALIFIED', 'REWARDED'] },
        ...(since ? { createdAt: { gte: since } } : {}),
        referee: {
          accountStatus: 'ACTIVE',
          id: { not: userId },
          telegramId: { not: user.telegramId },
        },
      },
      select: { refereeId: true },
    });

    const uniqueReferees = new Set(validReferrals.map((r) => r.refereeId));
    return uniqueReferees.size;
  }

  /**
   * Syncs any paid crate deposits verified in background (e.g. AutoDepositMonitor) into crate inventory.
   */
  public static async syncVerifiedPurchasesForUser(userId: string): Promise<void> {
    const pendingPurchases = await prisma.cratePurchaseTransaction.findMany({
      where: {
        userId,
        status: { in: ['PENDING_PAYMENT', 'HASH_SUBMITTED', 'AWAITING_CONFIRMATIONS'] },
      },
    });

    for (const purchase of pendingPurchases) {
      const deposit = await prisma.deposit.findUnique({
        where: { id: purchase.depositId },
      });
      if (!deposit) continue;

      if (['CREDITED', 'VERIFIED', 'CONFIRMED', 'COMPLETED', 'SUCCESS'].includes(deposit.status)) {
        await prisma.$transaction(async (tx) => {
          const updated = await tx.cratePurchaseTransaction.updateMany({
            where: {
              id: purchase.id,
              status: { in: ['PENDING_PAYMENT', 'HASH_SUBMITTED', 'AWAITING_CONFIRMATIONS'] },
            },
            data: {
              status: 'VERIFIED_READY',
              txHash: deposit.txHash || purchase.txHash,
              verifiedAt: deposit.verifiedAt || new Date(),
            },
          });

          if (updated.count === 1) {
            await tx.userCrateInventory.upsert({
              where: {
                userId_crateTypeId: {
                  userId,
                  crateTypeId: purchase.crateTypeId,
                },
              },
              create: {
                userId,
                crateTypeId: purchase.crateTypeId,
                availableQty: 1,
                totalUnlocked: 1,
                lastUnlockedAt: new Date(),
              },
              update: {
                availableQty: { increment: 1 },
                totalUnlocked: { increment: 1 },
                lastUnlockedAt: new Date(),
              },
            });
          }
        });
      } else if (deposit.status === 'REJECTED') {
        await prisma.cratePurchaseTransaction.update({
          where: { id: purchase.id },
          data: { status: 'REJECTED' },
        });
      } else if (deposit.status === 'AWAITING_CONFIRMATIONS' && purchase.status !== 'AWAITING_CONFIRMATIONS') {
        await prisma.cratePurchaseTransaction.update({
          where: { id: purchase.id },
          data: {
            status: 'AWAITING_CONFIRMATIONS',
            txHash: deposit.txHash || purchase.txHash,
          },
        });
      }
    }
  }

  public static async getCratesOverview(userId: string) {
    await this.ensureSchemaAndSeeded();
    await this.syncVerifiedPurchasesForUser(userId);

    const now = new Date();
    const utcDayStart = getUtcDayStart(now);
    const utcDateKey = utcDayStart.toISOString().slice(0, 10);

    const [
      crateTypes,
      inventories,
      muskBalanceRow,
      completedAdSessionsToday,
      adMasterTodayOpening,
      qualifyingReferrals,
      referralOpenedCount,
      recentOpenings,
      recentPurchases,
      muskWithdrawals,
      econSettings,
      totalsAgg,
    ] = await Promise.all([
      prisma.crateType.findMany({
        orderBy: { tierOrder: 'asc' },
        include: {
          rewardPools: {
            where: { isActive: true },
            orderBy: { sortOrder: 'asc' },
          },
          probabilityConfig: true,
        },
      }),
      prisma.userCrateInventory.findMany({ where: { userId } }),
      prisma.muskCoinBalance.findUnique({ where: { userId } }),
      prisma.adSession.count({
        where: {
          userId,
          status: 'COMPLETED',
          isCompleted: true,
          completedAt: { gte: utcDayStart },
        },
      }),
      prisma.crateOpening.findFirst({
        where: {
          userId,
          crateTypeId: 'ad_master',
          claimWindowKey: `ad_master:${userId}:${utcDateKey}`,
        },
      }),
      this.getQualifyingReferralCount(userId, utcDayStart),
      prisma.crateOpening.findFirst({
        where: {
          userId,
          crateTypeId: 'referral_champion',
          claimWindowKey: `ref_champ:${userId}:${utcDateKey}`,
        },
      }),
      prisma.crateOpening.findMany({
        where: { userId },
        take: 20,
        orderBy: { createdAt: 'desc' },
        include: { crateType: { select: { name: true, themeVariant: true } } },
      }),
      prisma.cratePurchaseTransaction.findMany({
        where: { userId },
        take: 15,
        orderBy: { createdAt: 'desc' },
        include: { crateType: { select: { name: true } } },
      }),
      prisma.muskCoinWithdrawal.findMany({
        where: { userId },
        take: 15,
        orderBy: { createdAt: 'desc' },
      }),
      this.getEconomicSettings(),
      prisma.crateOpening.aggregate({
        where: { userId },
        _count: { id: true },
        _sum: { amountPoops: true, amountMusk: true },
      }),
    ]);

    const invMap = new Map(inventories.map((inv) => [inv.crateTypeId, inv]));

    let readyToOpenCount = 0;

    const crates = crateTypes.map((ct) => {
      const inv = invMap.get(ct.id);
      const readyQty = inv?.availableQty || 0;
      let status: CrateAvailabilityStatus = ct.isActive ? 'AVAILABLE' : 'DISABLED';
      let nextUnlockAt: string | null = null;
      let remainingMs = 0;
      let actionLabel = 'Open Crate';
      let progressCurrent = 0;
      let progressTarget = 0;

      if (!ct.isActive) {
        status = 'DISABLED';
        actionLabel = 'Unavailable';
      } else if (ct.category === 'FREE_DAILY') {
        const daily = evaluateDailyResetStatus(inv?.lastDailyClaimAt, ct.dailyResetHours, now);
        nextUnlockAt = daily.nextUnlockAt;
        remainingMs = daily.remainingMs;
        if (daily.available) {
          status = 'AVAILABLE';
          actionLabel = 'Open Free Crate';
          readyToOpenCount += 1;
        } else {
          status = 'CLAIMED';
          actionLabel = 'Claimed (24h Reset)';
        }
      } else if (ct.category === 'AD_MISSION') {
        progressCurrent = Math.min(ct.requiredAdsCount, completedAdSessionsToday);
        progressTarget = ct.requiredAdsCount;
        if (adMasterTodayOpening) {
          status = 'CLAIMED';
          actionLabel = 'Claimed Today';
          const tomorrowUtc = new Date(utcDayStart.getTime() + 24 * 3600 * 1000);
          nextUnlockAt = tomorrowUtc.toISOString();
          remainingMs = Math.max(0, tomorrowUtc.getTime() - now.getTime());
        } else if (completedAdSessionsToday >= ct.requiredAdsCount) {
          status = 'READY_TO_OPEN';
          actionLabel = 'Open Ad Master Crate';
          readyToOpenCount += 1;
        } else {
          status = 'COMPLETE_MISSION';
          actionLabel = `Complete Watch Ads (${progressCurrent}/${progressTarget})`;
        }
      } else if (ct.category === 'REFERRAL') {
        const perCrateTarget = Math.max(1, ct.requiredReferrals);
        progressCurrent = Math.min(perCrateTarget, qualifyingReferrals);
        progressTarget = perCrateTarget;

        if (referralOpenedCount) {
          status = 'CLAIMED';
          actionLabel = 'Claimed Today';
          const tomorrowUtc = new Date(utcDayStart.getTime() + 24 * 3600 * 1000);
          nextUnlockAt = tomorrowUtc.toISOString();
          remainingMs = Math.max(0, tomorrowUtc.getTime() - now.getTime());
        } else if (qualifyingReferrals >= perCrateTarget) {
          status = 'READY_TO_OPEN';
          actionLabel = 'Open Champion Crate';
          readyToOpenCount += 1;
        } else {
          status = 'INVITE_FRIENDS';
          const remaining = Math.max(1, perCrateTarget - qualifyingReferrals);
          actionLabel = `Invite ${remaining} More Friend${remaining === 1 ? '' : 's'} Today`;
        }
      } else if (ct.category === 'PAID_PREMIUM') {
        if (readyQty > 0) {
          status = 'READY_TO_OPEN';
          actionLabel = `Open Crate (${readyQty} Ready)`;
          readyToOpenCount += readyQty;
        } else {
          status = 'PURCHASE';
          const priceStr = Number(ct.priceUsdt) % 1 === 0 ? Number(ct.priceUsdt).toFixed(0) : Number(ct.priceUsdt).toFixed(2);
          actionLabel = `Purchase for $${priceStr} USDT`;
        }
      }

      const muskPool = ct.rewardPools.find((r) => r.rewardType === 'MUSK_COIN');

      return {
        id: ct.id,
        slug: ct.slug,
        name: ct.name,
        tierOrder: ct.tierOrder,
        category: ct.category as CrateCategory,
        description: ct.description,
        themeVariant: ct.themeVariant as CrateThemeVariant,
        priceUsdt: Number(ct.priceUsdt),
        isActive: ct.isActive,
        dailyResetHours: ct.dailyResetHours,
        requiredAdsCount: ct.requiredAdsCount,
        requiredReferrals: ct.requiredReferrals,
        muskCoinRefUsd: Number(ct.muskCoinRefUsd),
        muskCoinProbabilityPct: Number(muskPool?.probabilityPct ?? ct.probabilityConfig?.muskCoinProbability ?? 0),
        status,
        actionLabel,
        readyQty,
        totalOpened: inv?.totalOpened || 0,
        nextUnlockAt,
        remainingMs,
        progressCurrent,
        progressTarget,
        rewards: ct.rewardPools.map((rp) => ({
          id: rp.id,
          rewardKey: rp.rewardKey,
          rewardType: rp.rewardType as 'TOM_COINS' | 'MUSK_COIN',
          label: rp.label,
          amountPoops: Number(rp.amountPoops),
          amountMusk: Number(rp.amountMusk),
          probabilityPct: Number(rp.probabilityPct),
          isRare: rp.isRare,
        })),
      };
    });

    const dailyCrate = crates.find((c) => c.id === 'daily_starter');
    const availableMusk = Number(muskBalanceRow?.balance ?? 0);
    const lockedMusk = Number(muskBalanceRow?.lockedBalance ?? 0);

    return {
      serverTimestamp: now.toISOString(),
      freeWithdrawalBanner: 'FREE MUSK COIN WITHDRAWALS — NO WITHDRAWAL FEES!',
      popupEligible: Boolean(dailyCrate?.status === 'AVAILABLE' || readyToOpenCount > 0),
      muskBalance: {
        available: availableMusk,
        locked: lockedMusk,
        lifetimeEarned: Number(muskBalanceRow?.lifetimeEarned ?? 0),
        lifetimeWithdrawn: Number(muskBalanceRow?.lifetimeWithdrawn ?? 0),
        referenceUsdPerMusk: MUSK_COIN_REF_USD,
        availableReferenceUsd: Number((availableMusk * MUSK_COIN_REF_USD).toFixed(2)),
        minWithdrawalMusk: MUSK_COIN_MIN_WITHDRAWAL,
        feeUsdt: MUSK_COIN_WITHDRAWAL_FEE_USDT,
        canRequestWithdrawal: availableMusk >= MUSK_COIN_MIN_WITHDRAWAL,
        isGuaranteedRedemption: econSettings.isGuaranteedRedemption,
      },
      stats: {
        totalOpened: totalsAgg._count.id || 0,
        totalTomCoinsWon: Number(totalsAgg._sum.amountPoops || 0),
        totalMuskCoinsWon: Number(totalsAgg._sum.amountMusk || 0),
        readyToOpenCount,
        adsCompletedToday: completedAdSessionsToday,
        adsRequired: WATCH_ADS_DAILY_TARGET,
        qualifyingReferrals,
      },
      crates,
      recentOpenings: recentOpenings.map((op) => ({
        id: op.id,
        crateTypeId: op.crateTypeId,
        crateName: op.crateType.name,
        themeVariant: op.crateType.themeVariant,
        rewardType: op.rewardType as 'TOM_COINS' | 'MUSK_COIN',
        rewardLabel: op.rewardLabel,
        amountPoops: Number(op.amountPoops),
        amountMusk: Number(op.amountMusk),
        probabilityUsed: Number(op.probabilityUsed),
        transactionRef: op.transactionRef,
        createdAt: op.createdAt.toISOString(),
      })),
      recentPurchases: recentPurchases.map((p) => ({
        id: p.id,
        crateTypeId: p.crateTypeId,
        crateName: p.crateType.name,
        depositId: p.depositId,
        priceUsdt: Number(p.priceUsdt),
        currency: p.currency,
        network: p.network,
        txHash: p.txHash,
        status: p.status,
        verifiedAt: p.verifiedAt?.toISOString() || null,
        openedAt: p.openedAt?.toISOString() || null,
        createdAt: p.createdAt.toISOString(),
      })),
      muskWithdrawals: muskWithdrawals.map((w) => ({
        id: w.id,
        amountMusk: Number(w.amountMusk),
        referenceUsd: Number(w.referenceUsd),
        feeUsdt: Number(w.feeUsdt),
        network: w.network,
        walletAddress: w.walletAddress,
        status: w.status,
        txHash: w.txHash,
        rejectionReason: w.rejectionReason,
        transactionRef: w.transactionRef,
        createdAt: w.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Opens an eligible crate atomically on the server using CSPRNG weighted selection.
   */
  public static async openCrate(params: {
    userId: string;
    crateTypeId: string;
    idempotencyKey?: string;
  }) {
    await this.ensureSchemaAndSeeded();
    const { userId, crateTypeId } = params;
    const cleanIdempotency =
      params.idempotencyKey?.trim() || `crate_open_${userId}_${crateTypeId}_${crypto.randomUUID()}`;

    // Idempotency return if client retried exact same request key
    const existingByIdem = await prisma.crateOpening.findUnique({
      where: { idempotencyKey: cleanIdempotency },
    });
    if (existingByIdem) {
      if (existingByIdem.userId !== userId) {
        throw new Error('Forbidden idempotency key');
      }
      const [userRow, muskRow] = await Promise.all([
        prisma.user.findUnique({ where: { id: userId }, select: { poopsBalance: true } }),
        prisma.muskCoinBalance.findUnique({ where: { userId } }),
      ]);
      return {
        openingId: existingByIdem.id,
        crateTypeId: existingByIdem.crateTypeId,
        rewardType: existingByIdem.rewardType,
        rewardLabel: existingByIdem.rewardLabel,
        amountPoops: Number(existingByIdem.amountPoops),
        amountMusk: Number(existingByIdem.amountMusk),
        muskCoinRefUsd: Number(existingByIdem.amountMusk) * MUSK_COIN_REF_USD,
        probabilityUsed: Number(existingByIdem.probabilityUsed),
        transactionRef: existingByIdem.transactionRef,
        updatedTomBalance: Number(userRow?.poopsBalance ?? 0),
        updatedMuskBalance: Number(muskRow?.balance ?? 0),
        createdAt: existingByIdem.createdAt.toISOString(),
      };
    }

    if (params.crateTypeId) {
      await this.syncVerifiedPurchasesForUser(userId);
    }

    const now = new Date();
    const utcDayStart = getUtcDayStart(now);
    const utcDateKey = utcDayStart.toISOString().slice(0, 10);

    // Pre-verify outside tx for read queries, then strictly re-verify & lock inside serializable tx (daily 00:00 UTC)
    const qualifyingReferralsCount =
      crateTypeId === 'referral_champion' ? await this.getQualifyingReferralCount(userId, utcDayStart) : 0;

    return prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, accountStatus: true, poopsBalance: true },
      });

      if (!user || user.accountStatus !== 'ACTIVE') {
        throw new Error('Account is restricted or not found.');
      }

      const crate = await tx.crateType.findUnique({
        where: { id: crateTypeId },
        include: {
          rewardPools: {
            where: { isActive: true },
            orderBy: { sortOrder: 'asc' },
          },
        },
      });

      if (!crate || !crate.isActive) {
        throw new Error('This crate is currently disabled or unavailable.');
      }

      const probCheck = validateProbabilityDistribution(
        crate.rewardPools.map((rp) => ({
          rewardKey: rp.rewardKey,
          probabilityPct: Number(rp.probabilityPct),
          isActive: rp.isActive,
        }))
      );
      if (!probCheck.valid) {
        throw new Error(probCheck.error || 'Invalid crate probability configuration.');
      }

      let inventory = await tx.userCrateInventory.findUnique({
        where: { userId_crateTypeId: { userId, crateTypeId: crate.id } },
      });
      if (!inventory) {
        inventory = await tx.userCrateInventory.create({
          data: { userId, crateTypeId: crate.id },
        });
      }

      let claimWindowKey: string | null = null;
      let purchaseIdToConsume: string | null = null;

      if (crate.category === 'FREE_DAILY') {
        const daily = evaluateDailyResetStatus(inventory.lastDailyClaimAt, crate.dailyResetHours, now);
        if (!daily.available) {
          throw new Error('Daily Starter Crate already claimed. Wait for the 24h server reset timer.');
        }
        const slotIndex = inventory.totalOpened + 1;
        claimWindowKey = `daily:${userId}:slot_${slotIndex}`;

        // Optimistic lock on lastDailyClaimAt to prevent concurrent double-claim
        const guard = await tx.userCrateInventory.updateMany({
          where: {
            id: inventory.id,
            lastDailyClaimAt: inventory.lastDailyClaimAt,
          },
          data: {
            lastDailyClaimAt: now,
            totalOpened: { increment: 1 },
          },
        });
        if (guard.count !== 1) {
          throw new Error('Daily Starter Crate claim conflict detected. Please refresh.');
        }
      } else if (crate.category === 'AD_MISSION') {
        const completedAdsToday = await tx.adSession.count({
          where: {
            userId,
            status: 'COMPLETED',
            isCompleted: true,
            completedAt: { gte: utcDayStart },
          },
        });
        if (completedAdsToday < crate.requiredAdsCount) {
          throw new Error(
            `Watch Ads progress is ${completedAdsToday}/${crate.requiredAdsCount}. Complete all ${crate.requiredAdsCount} verified ads first.`
          );
        }
        claimWindowKey = `ad_master:${userId}:${utcDateKey}`;
        const existingToday = await tx.crateOpening.findUnique({
          where: { claimWindowKey },
        });
        if (existingToday) {
          throw new Error('Today’s Ad Master Crate has already been claimed.');
        }
        await tx.userCrateInventory.update({
          where: { id: inventory.id },
          data: { totalOpened: { increment: 1 } },
        });
      } else if (crate.category === 'REFERRAL') {
        const perCrateTarget = Math.max(1, crate.requiredReferrals);
        if (qualifyingReferralsCount < perCrateTarget) {
          throw new Error(
            `You have ${qualifyingReferralsCount}/${perCrateTarget} qualifying referrals today. Invite ${perCrateTarget} friends today (resets daily at 00:00 UTC).`
          );
        }
        claimWindowKey = `ref_champ:${userId}:${utcDateKey}`;
        const existingTodayRef = await tx.crateOpening.findUnique({
          where: { claimWindowKey },
        });
        if (existingTodayRef) {
          throw new Error('Today’s Referral Champion Crate has already been claimed. Resets at 00:00 UTC.');
        }
        await tx.userCrateInventory.update({
          where: { id: inventory.id },
          data: { totalOpened: { increment: 1 } },
        });
      } else if (crate.category === 'PAID_PREMIUM') {
        const readyPurchase = await tx.cratePurchaseTransaction.findFirst({
          where: {
            userId,
            crateTypeId: crate.id,
            status: 'VERIFIED_READY',
          },
          orderBy: { verifiedAt: 'asc' },
        });

        if (!readyPurchase || inventory.availableQty < 1) {
          throw new Error('Verify your USDT payment on-chain before opening this premium crate.');
        }

        const purchaseGuard = await tx.cratePurchaseTransaction.updateMany({
          where: {
            id: readyPurchase.id,
            status: 'VERIFIED_READY',
          },
          data: {
            status: 'OPENED',
            openedAt: now,
          },
        });

        const invGuard = await tx.userCrateInventory.updateMany({
          where: {
            id: inventory.id,
            availableQty: { gte: 1 },
          },
          data: {
            availableQty: { decrement: 1 },
            totalOpened: { increment: 1 },
          },
        });

        if (purchaseGuard.count !== 1 || invGuard.count !== 1) {
          throw new Error('Crate consumption conflict. Please refresh.');
        }

        purchaseIdToConsume = readyPurchase.id;
      }

      // Server-side CSPRNG reward selection
      const selected = selectWeightedCrateReward(crate.rewardPools, secureRandomFloat);
      const transactionRef = `CRT-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      let muskBalanceRow = await tx.muskCoinBalance.findUnique({ where: { userId } });
      if (!muskBalanceRow) {
        muskBalanceRow = await tx.muskCoinBalance.create({ data: { userId } });
      }

      const muskBefore = Number(muskBalanceRow.balance);
      const tomBefore = user.poopsBalance;
      let muskAfter = muskBefore;
      let tomAfter = tomBefore;
      let ledgerEntryId: string | null = null;

      const opening = await tx.crateOpening.create({
        data: {
          userId,
          crateTypeId: crate.id,
          rewardPoolId: selected.id,
          rewardType: selected.rewardType,
          rewardLabel: selected.label,
          amountPoops: selected.amountPoops,
          amountMusk: selected.amountMusk,
          probabilityUsed: selected.probabilityPct,
          transactionRef,
          idempotencyKey: cleanIdempotency,
          claimWindowKey,
          purchaseId: purchaseIdToConsume,
          status: 'COMPLETED',
        },
      });

      if (selected.rewardType === 'MUSK_COIN') {
        const rewardMusk = Number(selected.amountMusk);
        const updatedMusk = await tx.muskCoinBalance.update({
          where: { userId },
          data: {
            balance: { increment: rewardMusk },
            lifetimeEarned: { increment: rewardMusk },
          },
        });
        muskAfter = Number(updatedMusk.balance);
      } else if (selected.amountPoops > 0n) {
        const ledgerRes = await LedgerService.executeBalanceTransaction(tx, {
          userId,
          type: 'CRATE_REWARD',
          amount: selected.amountPoops,
          description: `${crate.name} reward: ${selected.label} [${transactionRef}]`,
          referenceId: opening.id,
          idempotencyKey: `crate_reward_${opening.id}`,
        });
        tomAfter = ledgerRes.balanceAfter;
        const createdLedger = await tx.ledgerEntry.findUnique({
          where: { idempotencyKey: `crate_reward_${opening.id}` },
          select: { id: true },
        });
        ledgerEntryId = createdLedger?.id || null;
      }

      await tx.crateRewardTransaction.create({
        data: {
          openingId: opening.id,
          userId,
          crateTypeId: crate.id,
          currency: selected.rewardType === 'MUSK_COIN' ? 'MUSK' : 'TOM',
          amountPoops: selected.amountPoops,
          amountMusk: selected.amountMusk,
          muskBalanceBefore: muskBefore,
          muskBalanceAfter: muskAfter,
          tomBalanceBefore: tomBefore,
          tomBalanceAfter: tomAfter,
          ledgerEntryId,
          transactionRef,
        },
      });

      return {
        openingId: opening.id,
        crateTypeId: crate.id,
        crateName: crate.name,
        themeVariant: crate.themeVariant,
        rewardType: selected.rewardType as 'TOM_COINS' | 'MUSK_COIN',
        rewardLabel: selected.label,
        amountPoops: Number(selected.amountPoops),
        amountMusk: Number(selected.amountMusk),
        muskCoinRefUsd: Number(selected.amountMusk) * Number(crate.muskCoinRefUsd),
        probabilityUsed: Number(selected.probabilityPct),
        transactionRef,
        updatedTomBalance: Number(tomAfter),
        updatedMuskBalance: muskAfter,
        createdAt: opening.createdAt.toISOString(),
      };
    });
  }

  /**
   * Resolves treasury receiving address using existing PayoutController logic & creates an isolated payment intent.
   */
  public static async createPurchaseIntent(params: {
    userId: string;
    crateTypeId: string;
    currency: string;
    network: string;
  }) {
    await this.ensureSchemaAndSeeded();
    const { userId, crateTypeId, currency, network } = params;

    const [user, crate] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { id: true, telegramId: true, accountStatus: true } }),
      prisma.crateType.findUnique({ where: { id: crateTypeId } }),
    ]);

    if (!user || user.accountStatus !== 'ACTIVE') {
      throw new Error('User not found or restricted.');
    }
    if (!crate || !crate.isActive || crate.category !== 'PAID_PREMIUM') {
      throw new Error('Selected crate is not available for purchase.');
    }

    const priceUsdt = Number(crate.priceUsdt);
    if (priceUsdt <= 0) {
      throw new Error('Invalid paid crate price.');
    }

    const tonConfig = await prisma.tonPaymentConfig.findUnique({ where: { id: 'singleton' } }).catch(() => null);
    const dbSettings = await prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            'TRUST_WALLET_EVM_ADDRESS',
            'TRUST_WALLET_TRON_ADDRESS',
            'TRUST_WALLET_TON_ADDRESS',
            'TRUST_WALLET_SOL_ADDRESS',
          ],
        },
      },
    });
    const settingsMap: Record<string, string> = {};
    dbSettings.forEach((s) => { settingsMap[s.key] = s.value; });

    const evmAddr = settingsMap['TRUST_WALLET_EVM_ADDRESS'] || process.env.TREASURY_EVM_ADDRESS || process.env.TRUST_WALLET_EVM_ADDRESS || '0xc25C9522eD01EC3C857d44133F33F7A765aB7eB1';
    const tronAddr = settingsMap['TRUST_WALLET_TRON_ADDRESS'] || process.env.TREASURY_TRON_ADDRESS || process.env.TRUST_WALLET_TRON_ADDRESS || 'TJLEgXHdGG3fxwn1UiHvpDoqz29FmJshCv';
    const tonAddr = tonConfig?.tonReceivingAddress || settingsMap['TRUST_WALLET_TON_ADDRESS'] || process.env.TREASURY_TON_ADDRESS || 'UQBGdgDogsxtpbFIvzAFnIByU3E3PlXsdkt_xyuG4S-gzvgR';
    const solAddr = settingsMap['TRUST_WALLET_SOL_ADDRESS'] || process.env.TREASURY_SOL_ADDRESS || 'ER74j5s2PgVPx9dsT7wqyMSM7RgY4LKrFt9c1NFp92Qk';

    const netUpper = network.toUpperCase();
    const currUpper = currency.toUpperCase();

    let depositAddress = tronAddr;
    if (netUpper.includes('TON') || currUpper === 'TON' || currUpper === 'GRAM') {
      depositAddress = tonAddr;
    } else if (netUpper.includes('SOL') || currUpper === 'SOL') {
      depositAddress = solAddr;
    } else if (
      netUpper.includes('BNB') ||
      netUpper.includes('BEP20') ||
      netUpper.includes('BASE') ||
      netUpper.includes('BSC') ||
      netUpper.includes('ETH') ||
      netUpper.includes('EVM') ||
      currUpper === 'BNB' ||
      currUpper === 'ETH' ||
      currUpper.includes('BASE') ||
      currUpper.includes('BEP20')
    ) {
      depositAddress = evmAddr;
    }

    const paymentReference = `CRT-${user.telegramId}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const quote = await DepositVerificationService.calculateMultiChainQuote(
      priceUsdt,
      currency,
      network,
      depositAddress,
      paymentReference
    );
    const requiredConfirmations = DepositVerificationService.getRequiredConfirmations(network);
    const expiryMinutes = tonConfig?.depositExpiryMinutes || 1440;

    const deposit = await prisma.deposit.create({
      data: {
        userId,
        amountUsdt: priceUsdt,
        amountPoops: 0n,
        currency: quote.currency,
        network,
        depositAddress,
        paymentReference,
        expectedCryptoAmount: quote.cryptoAmount,
        tokenContract: quote.tokenContract,
        requiredConfirmations,
        status: 'WAITING_FOR_PAYMENT',
        notes: `[CRATE_PURCHASE] ${crate.id} ($${priceUsdt.toFixed(2)} USDT)`,
        expiresAt: new Date(Date.now() + expiryMinutes * 60 * 1000),
      },
    });

    const purchase = await prisma.cratePurchaseTransaction.create({
      data: {
        userId,
        crateTypeId: crate.id,
        depositId: deposit.id,
        priceUsdt,
        currency: quote.currency,
        network,
        receivingAddress: depositAddress,
        status: 'PENDING_PAYMENT',
      },
    });

    return {
      purchaseId: purchase.id,
      depositId: deposit.id,
      crateTypeId: crate.id,
      crateName: crate.name,
      priceUsdt,
      currency: quote.currency,
      network,
      receivingAddress: depositAddress,
      paymentReference,
      expectedCryptoAmount: quote.cryptoAmount,
      rawUnits: quote.rawUnits,
      decimals: quote.decimals,
      tokenContract: quote.tokenContract,
      requiredConfirmations,
      walletLinks: quote.walletLinks,
    };
  }

  /**
   * Verifies a crate purchase payment on-chain via DepositVerificationService before unlocking.
   */
  public static async verifyPurchasePayment(params: {
    userId: string;
    purchaseId: string;
    txHash?: string;
  }) {
    await this.ensureSchemaAndSeeded();
    const { userId, purchaseId } = params;
    let cleanTx = params.txHash?.trim();
    if (cleanTx && cleanTx.includes('/')) {
      const parts = cleanTx.split('/');
      cleanTx = parts[parts.length - 1].replace(/^[#?]/, '').trim() || cleanTx;
    }

    const purchase = await prisma.cratePurchaseTransaction.findUnique({
      where: { id: purchaseId },
      include: { crateType: true },
    });

    if (!purchase || purchase.userId !== userId) {
      throw new Error('Crate purchase record not found.');
    }

    if (purchase.status === 'VERIFIED_READY' || purchase.status === 'OPENED') {
      return {
        verified: true,
        status: purchase.status,
        purchaseId: purchase.id,
        crateTypeId: purchase.crateTypeId,
        message: 'Payment already verified! Crate is ready in your inventory.',
      };
    }

    if (cleanTx) {
      const [dupDeposit, dupPurchase] = await Promise.all([
        prisma.deposit.findFirst({
          where: {
            txHash: cleanTx,
            id: { not: purchase.depositId },
          },
          select: { id: true },
        }),
        prisma.cratePurchaseTransaction.findFirst({
          where: {
            txHash: cleanTx,
            id: { not: purchase.id },
          },
          select: { id: true },
        }),
      ]);

      if (dupDeposit || dupPurchase) {
        throw new Error('This transaction hash has already been used for another payment.');
      }
    }

    const vRes = await DepositVerificationService.verifyAndProcessDeposit(purchase.depositId, cleanTx);

    if (vRes.status === 'REJECTED') {
      await prisma.cratePurchaseTransaction.update({
        where: { id: purchase.id },
        data: { status: 'REJECTED' },
      });
      throw new Error(vRes.message || 'Blockchain verification rejected this transaction.');
    }

    if (vRes.isCompleted) {
      await prisma.$transaction(async (tx) => {
        const updated = await tx.cratePurchaseTransaction.updateMany({
          where: {
            id: purchase.id,
            status: { notIn: ['VERIFIED_READY', 'OPENED'] },
          },
          data: {
            status: 'VERIFIED_READY',
            txHash: cleanTx || purchase.txHash,
            verifiedAt: new Date(),
          },
        });

        if (updated.count === 1) {
          await tx.userCrateInventory.upsert({
            where: {
              userId_crateTypeId: {
                userId,
                crateTypeId: purchase.crateTypeId,
              },
            },
            create: {
              userId,
              crateTypeId: purchase.crateTypeId,
              availableQty: 1,
              totalUnlocked: 1,
              lastUnlockedAt: new Date(),
            },
            update: {
              availableQty: { increment: 1 },
              totalUnlocked: { increment: 1 },
              lastUnlockedAt: new Date(),
            },
          });
        }
      });

      return {
        verified: true,
        status: 'VERIFIED_READY',
        purchaseId: purchase.id,
        crateTypeId: purchase.crateTypeId,
        explorerUrl: vRes.explorerUrl,
        message: `${purchase.crateType.name} unlocked! Tap Open Crate to reveal your reward.`,
      };
    }

    const nextStatus =
      vRes.status === 'AWAITING_CONFIRMATIONS' ? 'AWAITING_CONFIRMATIONS' : 'HASH_SUBMITTED';

    await prisma.cratePurchaseTransaction.update({
      where: { id: purchase.id },
      data: {
        status: nextStatus,
        ...(cleanTx ? { txHash: cleanTx } : {}),
      },
    });

    return {
      verified: false,
      status: nextStatus,
      purchaseId: purchase.id,
      crateTypeId: purchase.crateTypeId,
      confirmations: vRes.confirmations,
      requiredConfirmations: vRes.requiredConfirmations,
      explorerUrl: vRes.explorerUrl,
      message: vRes.message,
    };
  }

  /**
   * Submits a Free-Fee Musk Coin withdrawal request directly to the Admin review pipeline.
   * Never auto-approves withdrawals.
   */
  public static async requestMuskWithdrawal(params: {
    userId: string;
    amountMusk: number;
    network: string;
    walletAddress: string;
    idempotencyKey?: string;
  }) {
    await this.ensureSchemaAndSeeded();
    const { userId, amountMusk, network } = params;
    const cleanAddress = params.walletAddress.trim();
    const cleanIdempotency =
      params.idempotencyKey?.trim() || `musk_wd_${userId}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    if (!Number.isFinite(amountMusk) || amountMusk < MUSK_COIN_MIN_WITHDRAWAL) {
      throw new Error(`Minimum withdrawal is ${MUSK_COIN_MIN_WITHDRAWAL} Musk Coin ($${(MUSK_COIN_MIN_WITHDRAWAL * MUSK_COIN_REF_USD).toFixed(2)} Ref).`);
    }

    const addrCheck = validateNetworkAddress(network, cleanAddress);
    if (!addrCheck.isValid) {
      throw new Error(addrCheck.error || 'Invalid receiving wallet address.');
    }

    const existingIdem = await prisma.muskCoinWithdrawal.findUnique({
      where: { idempotencyKey: cleanIdempotency },
    });
    if (existingIdem) {
      if (existingIdem.userId !== userId) throw new Error('Forbidden');
      return existingIdem;
    }

    const referenceUsd = Number((amountMusk * MUSK_COIN_REF_USD).toFixed(4));
    const transactionRef = `MWD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    return prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { accountStatus: true },
      });
      if (!user || user.accountStatus !== 'ACTIVE') {
        throw new Error('Account restricted from requesting withdrawals.');
      }

      const balRow = await tx.muskCoinBalance.findUnique({ where: { userId } });
      const available = Number(balRow?.balance ?? 0);
      if (available < amountMusk) {
        throw new Error(`Insufficient Musk Coin balance. Available: ${available.toFixed(4)} MUSK`);
      }

      // Atomic deduction with >= amountMusk guard
      const guard = await tx.muskCoinBalance.updateMany({
        where: {
          userId,
          balance: { gte: amountMusk },
        },
        data: {
          balance: { decrement: amountMusk },
          lockedBalance: { increment: amountMusk },
        },
      });
      if (guard.count !== 1) {
        throw new Error('Concurrent balance update detected. Please retry.');
      }

      await tx.userWallet.upsert({
        where: {
          userId_network_walletAddress: {
            userId,
            network,
            walletAddress: cleanAddress,
          },
        },
        create: {
          userId,
          network,
          walletAddress: cleanAddress,
          isDefault: true,
        },
        update: {
          updatedAt: new Date(),
        },
      });

      return tx.muskCoinWithdrawal.create({
        data: {
          userId,
          amountMusk,
          referenceUsd,
          feeUsdt: MUSK_COIN_WITHDRAWAL_FEE_USDT,
          network,
          walletAddress: cleanAddress,
          status: 'PENDING',
          transactionRef,
          idempotencyKey: cleanIdempotency,
        },
      });
    });
  }

  // === Admin Operations ===

  public static async getAdminCratesOverview() {
    await this.ensureSchemaAndSeeded();

    const [
      crateTypes,
      openingAggs,
      purchaseAggs,
      muskTotals,
      pendingMuskWithdrawalsUsd,
      recentOpenings,
      recentPurchases,
      muskWithdrawals,
      econSettings,
    ] = await Promise.all([
      prisma.crateType.findMany({
        orderBy: { tierOrder: 'asc' },
        include: {
          rewardPools: { orderBy: { sortOrder: 'asc' } },
          probabilityConfig: true,
        },
      }),
      prisma.crateOpening.groupBy({
        by: ['crateTypeId'],
        _count: { id: true },
        _sum: { amountPoops: true, amountMusk: true },
      }),
      prisma.cratePurchaseTransaction.groupBy({
        by: ['crateTypeId', 'status'],
        _count: { id: true },
        _sum: { priceUsdt: true },
      }),
      prisma.muskCoinBalance.aggregate({
        _sum: {
          balance: true,
          lockedBalance: true,
          lifetimeEarned: true,
          lifetimeWithdrawn: true,
        },
      }),
      prisma.muskCoinWithdrawal.aggregate({
        where: { status: { in: ['PENDING', 'APPROVED', 'PROCESSING'] } },
        _sum: { referenceUsd: true },
      }),
      prisma.crateOpening.findMany({
        take: 40,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { telegramId: true, username: true, firstName: true } },
          crateType: { select: { name: true } },
        },
      }),
      prisma.cratePurchaseTransaction.findMany({
        take: 40,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { telegramId: true, username: true, firstName: true } },
          crateType: { select: { name: true } },
        },
      }),
      prisma.muskCoinWithdrawal.findMany({
        take: 50,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { telegramId: true, username: true, firstName: true } },
        },
      }),
      this.getEconomicSettings(),
    ]);

    const openMap = new Map(openingAggs.map((o) => [o.crateTypeId, o]));
    let totalRevenueUsdt = 0;

    const crates = crateTypes.map((ct) => {
      const openStat = openMap.get(ct.id);
      const purchaseRows = purchaseAggs.filter((p) => p.crateTypeId === ct.id);
      const paidRows = purchaseRows.filter((p) => p.status === 'VERIFIED_READY' || p.status === 'OPENED');
      const paidCount = paidRows.reduce((s, r) => s + r._count.id, 0);
      const paidUsdt = paidRows.reduce((s, r) => s + Number(r._sum.priceUsdt || 0), 0);
      totalRevenueUsdt += paidUsdt;

      const muskPool = ct.rewardPools.find((r) => r.rewardType === 'MUSK_COIN');
      const totalActiveWeight = ct.rewardPools
        .filter((r) => r.isActive)
        .reduce((s, r) => s + Number(r.probabilityPct || 0), 0);
      const expectedTomCoins = ct.rewardPools
        .filter((r) => r.isActive && r.rewardType === 'TOM_COINS')
        .reduce(
          (s, r) => s + Number(r.amountPoops) * (totalActiveWeight > 0 ? Number(r.probabilityPct) / totalActiveWeight : 0),
          0
        );

      return {
        id: ct.id,
        slug: ct.slug,
        name: ct.name,
        tierOrder: ct.tierOrder,
        category: ct.category,
        description: ct.description,
        themeVariant: ct.themeVariant,
        priceUsdt: Number(ct.priceUsdt),
        isActive: ct.isActive,
        dailyResetHours: ct.dailyResetHours,
        requiredAdsCount: ct.requiredAdsCount,
        requiredReferrals: ct.requiredReferrals,
        muskCoinRefUsd: Number(ct.muskCoinRefUsd),
        muskCoinProbabilityPct: Number(muskPool?.probabilityPct ?? 0),
        expectedTomCoins,
        stats: {
          totalOpenings: openStat?._count.id || 0,
          totalTomDistributed: Number(openStat?._sum.amountPoops || 0),
          totalMuskDistributed: Number(openStat?._sum.amountMusk || 0),
          paidPurchaseCount: paidCount,
          paidRevenueUsdt: paidUsdt,
        },
        rewardPools: ct.rewardPools.map((rp) => ({
          id: rp.id,
          rewardKey: rp.rewardKey,
          rewardType: rp.rewardType,
          label: rp.label,
          amountPoops: Number(rp.amountPoops),
          amountMusk: Number(rp.amountMusk),
          probabilityPct: Number(rp.probabilityPct),
          isRare: rp.isRare,
          sortOrder: rp.sortOrder,
          isActive: rp.isActive,
        })),
      };
    });

    const totalOpeningsAll = crates.reduce((s, c) => s + c.stats.totalOpenings, 0);
    const totalTomDistributed = crates.reduce((s, c) => s + c.stats.totalTomDistributed, 0);
    const totalMuskDistributed = Number(muskTotals._sum.lifetimeEarned || 0);
    const totalMuskOutstanding = Number(muskTotals._sum.balance || 0);
    const totalMuskWithdrawnUsd = Number(muskTotals._sum.lifetimeWithdrawn || 0) * MUSK_COIN_REF_USD;
    const pendingWithdrawalsUsd = Number(pendingMuskWithdrawalsUsd._sum.referenceUsd || 0);

    const economics = computeEconomicSustainabilityMetrics({
      paidTiers: crates
        .filter((c) => c.category === 'PAID_PREMIUM')
        .map((c) => ({
          id: c.id,
          name: c.name,
          priceUsdt: c.priceUsdt,
          muskProbPct: c.muskCoinProbabilityPct,
          expectedTomCoins: c.expectedTomCoins,
          muskCoinRefUsd: c.muskCoinRefUsd,
        })),
      reserveUsdt: econSettings.reserveUsdt,
      totalRevenueUsdt,
      totalMuskDistributed,
      totalMuskOutstanding,
      totalMuskWithdrawnUsd,
      pendingWithdrawalsUsd,
      isGuaranteedRedemption: econSettings.isGuaranteedRedemption,
    });

    return {
      summary: {
        totalOpenings: totalOpeningsAll,
        totalTomDistributed,
        totalMuskDistributed,
        totalRevenueUsdt,
        pendingMuskWithdrawalsCount: muskWithdrawals.filter((w) => w.status === 'PENDING').length,
      },
      economics,
      crates,
      recentOpenings: recentOpenings.map((op) => ({
        id: op.id,
        crateTypeId: op.crateTypeId,
        crateName: op.crateType.name,
        telegramId: op.user.telegramId.toString(),
        username: op.user.username || op.user.firstName || 'Miner',
        rewardType: op.rewardType,
        rewardLabel: op.rewardLabel,
        amountPoops: Number(op.amountPoops),
        amountMusk: Number(op.amountMusk),
        probabilityUsed: Number(op.probabilityUsed),
        transactionRef: op.transactionRef,
        createdAt: op.createdAt.toISOString(),
      })),
      recentPurchases: recentPurchases.map((p) => ({
        id: p.id,
        crateTypeId: p.crateTypeId,
        crateName: p.crateType.name,
        telegramId: p.user.telegramId.toString(),
        username: p.user.username || p.user.firstName || 'Miner',
        priceUsdt: Number(p.priceUsdt),
        currency: p.currency,
        network: p.network,
        txHash: p.txHash,
        status: p.status,
        verifiedAt: p.verifiedAt?.toISOString() || null,
        openedAt: p.openedAt?.toISOString() || null,
        createdAt: p.createdAt.toISOString(),
      })),
      muskWithdrawals: muskWithdrawals.map((w) => ({
        id: w.id,
        userId: w.userId,
        telegramId: w.user.telegramId.toString(),
        username: w.user.username || w.user.firstName || 'Miner',
        amountMusk: Number(w.amountMusk),
        referenceUsd: Number(w.referenceUsd),
        feeUsdt: Number(w.feeUsdt),
        network: w.network,
        walletAddress: w.walletAddress,
        status: w.status,
        txHash: w.txHash,
        rejectionReason: w.rejectionReason,
        transactionRef: w.transactionRef,
        createdAt: w.createdAt.toISOString(),
      })),
    };
  }

  public static async updateAdminCrateConfig(
    crateTypeId: string,
    patch: {
      isActive?: boolean;
      priceUsdt?: number;
      dailyResetHours?: number;
      requiredAdsCount?: number;
      requiredReferrals?: number;
      rewardPools?: Array<{
        id?: string;
        rewardKey: string;
        label: string;
        amountPoops: number;
        amountMusk: number;
        probabilityPct: number;
        isActive?: boolean;
      }>;
    },
    adminId: string
  ) {
    await this.ensureSchemaAndSeeded();

    let totalPct = 100;
    if (patch.rewardPools) {
      const check = validateProbabilityDistribution(patch.rewardPools);
      if (!check.valid) {
        throw new Error(check.error || 'Invalid reward probability configuration.');
      }
      totalPct = check.totalPct;
    }

    return prisma.$transaction(async (tx) => {
      const existing = await tx.crateType.findUnique({
        where: { id: crateTypeId },
        include: { rewardPools: true },
      });
      if (!existing) {
        throw new Error('Crate tier not found.');
      }

      const updatedCrate = await tx.crateType.update({
        where: { id: crateTypeId },
        data: {
          ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
          ...(patch.priceUsdt !== undefined ? { priceUsdt: patch.priceUsdt } : {}),
          ...(patch.dailyResetHours !== undefined ? { dailyResetHours: patch.dailyResetHours } : {}),
          ...(patch.requiredAdsCount !== undefined ? { requiredAdsCount: patch.requiredAdsCount } : {}),
          ...(patch.requiredReferrals !== undefined ? { requiredReferrals: patch.requiredReferrals } : {}),
        },
      });

      if (patch.rewardPools) {
        for (const rp of patch.rewardPools) {
          await tx.crateRewardPool.updateMany({
            where: {
              crateTypeId,
              rewardKey: rp.rewardKey,
            },
            data: {
              label: rp.label,
              amountPoops: BigInt(Math.max(0, Math.round(rp.amountPoops))),
              amountMusk: rp.amountMusk,
              probabilityPct: rp.probabilityPct,
              isActive: rp.isActive !== false,
            },
          });
        }

        const muskEntry = patch.rewardPools.find(
          (r) => r.amountMusk > 0 || r.rewardKey.toLowerCase().includes('musk')
        );
        await tx.crateProbabilityConfig.upsert({
          where: { crateTypeId },
          create: {
            crateTypeId,
            muskCoinProbability: muskEntry?.probabilityPct ?? 0,
            totalProbabilityPct: totalPct,
            distributionJson: JSON.stringify(patch.rewardPools),
            updatedByAdminId: adminId,
          },
          update: {
            muskCoinProbability: muskEntry?.probabilityPct ?? 0,
            totalProbabilityPct: totalPct,
            distributionJson: JSON.stringify(patch.rewardPools),
            updatedByAdminId: adminId,
          },
        });
      }

      return updatedCrate;
    });
  }

  public static async updateEconomicSettings(
    patch: { reserveUsdt?: number; isGuaranteedRedemption?: boolean }
  ) {
    await this.ensureSchemaAndSeeded();
    const current = await this.getEconomicSettings();
    const next = {
      reserveUsdt: patch.reserveUsdt !== undefined ? Math.max(0, patch.reserveUsdt) : current.reserveUsdt,
      isGuaranteedRedemption:
        patch.isGuaranteedRedemption !== undefined
          ? patch.isGuaranteedRedemption
          : current.isGuaranteedRedemption,
    };

    await prisma.systemSetting.upsert({
      where: { key: CRATE_ECONOMIC_SETTINGS_KEY },
      create: {
        key: CRATE_ECONOMIC_SETTINGS_KEY,
        value: JSON.stringify(next),
        description: 'Crates prize reserve and Musk Coin redemption sustainability configuration',
      },
      update: {
        value: JSON.stringify(next),
      },
    });

    return next;
  }

  public static async reviewMuskWithdrawal(params: {
    withdrawalId: string;
    action: 'APPROVE' | 'PROCESSING' | 'COMPLETE' | 'REJECT';
    adminEmail: string;
    txHash?: string;
    rejectionReason?: string;
  }) {
    await this.ensureSchemaAndSeeded();
    const { withdrawalId, action, adminEmail } = params;

    return prisma.$transaction(async (tx) => {
      const wd = await tx.muskCoinWithdrawal.findUnique({ where: { id: withdrawalId } });
      if (!wd) throw new Error('Musk Coin withdrawal request not found.');

      const amountNum = Number(wd.amountMusk);

      if (action === 'APPROVE') {
        if (wd.status !== 'PENDING') throw new Error(`Cannot approve withdrawal in status ${wd.status}`);
        return tx.muskCoinWithdrawal.update({
          where: { id: withdrawalId },
          data: { status: 'APPROVED', reviewedBy: adminEmail, reviewedAt: new Date() },
        });
      }

      if (action === 'PROCESSING') {
        if (wd.status !== 'PENDING' && wd.status !== 'APPROVED') {
          throw new Error(`Cannot mark processing in status ${wd.status}`);
        }
        return tx.muskCoinWithdrawal.update({
          where: { id: withdrawalId },
          data: { status: 'PROCESSING', reviewedBy: adminEmail, reviewedAt: new Date() },
        });
      }

      if (action === 'COMPLETE') {
        if (!['PENDING', 'APPROVED', 'PROCESSING'].includes(wd.status)) {
          throw new Error(`Cannot complete withdrawal in status ${wd.status}`);
        }
        const cleanTx = params.txHash?.trim();
        if (!cleanTx || cleanTx.length < 10) {
          throw new Error('A valid blockchain txHash is required to complete payout.');
        }

        await tx.muskCoinBalance.updateMany({
          where: { userId: wd.userId, lockedBalance: { gte: amountNum } },
          data: {
            lockedBalance: { decrement: amountNum },
            lifetimeWithdrawn: { increment: amountNum },
          },
        });

        return tx.muskCoinWithdrawal.update({
          where: { id: withdrawalId },
          data: {
            status: 'COMPLETED',
            txHash: cleanTx,
            reviewedBy: adminEmail,
            reviewedAt: new Date(),
          },
        });
      }

      // REJECT: refund locked balance atomically back to available Musk balance
      if (wd.status === 'COMPLETED' || wd.status === 'REJECTED') {
        throw new Error(`Cannot reject withdrawal in status ${wd.status}`);
      }

      await tx.muskCoinBalance.updateMany({
        where: { userId: wd.userId, lockedBalance: { gte: amountNum } },
        data: {
          lockedBalance: { decrement: amountNum },
          balance: { increment: amountNum },
        },
      });

      return tx.muskCoinWithdrawal.update({
        where: { id: withdrawalId },
        data: {
          status: 'REJECTED',
          rejectionReason: params.rejectionReason?.trim() || 'Rejected by administrator',
          reviewedBy: adminEmail,
          reviewedAt: new Date(),
        },
      });
    });
  }
}
