import { MissionCategory } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import { DepositVerificationService } from '../payouts/depositVerificationService.js';

export const PROMOTION_FEE_USD = 1.0;
export const PROMOTION_MIN_VERIFIED_USD = 0.98; // 2% volatile tolerance
export const PROMOTION_NOTE_TAG = '[PROMOTION_LISTING]';
export const PROMOTION_QUEST_REWARD_POOPS = 250n;

const CONSUMED_DEPOSITS_SETTING_KEY = 'consumed_promotion_deposit_ids';
const PROMOTION_METADATA_SETTING_KEY = 'community_promotions_v1';

export type PromotionTargetType = 'BOT' | 'CHANNEL' | 'GROUP' | 'LINK';

export interface StoredPromotionRecord {
  missionId: string;
  promoterUserId: string;
  depositId: string;
  txHash?: string;
  targetType: PromotionTargetType;
  title: string;
  description: string;
  url: string;
  createdAt: string;
}

const DEPOSIT_VERIFIED_STATUSES = ['CREDITED', 'COMPLETED', 'CONFIRMED', 'SUCCESS'];

/**
 * Normalizes and validates user-submitted bot, channel, group, or external URLs.
 * Allows @handle, t.me/handle, or https:// URLs only (rejects unsafe schemes).
 */
export function normalizePromotionUrl(rawInput: string): { valid: boolean; normalizedUrl?: string; error?: string } {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter your bot, channel, or link URL.' };
  }

  // Reject unsafe URI schemes explicitly
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return { valid: false, error: 'Unsupported URL scheme.' };
  }

  let candidate = trimmed;
  if (candidate.startsWith('@')) {
    const handle = candidate.slice(1).trim();
    if (!/^[a-zA-Z0-9_]{3,64}$/.test(handle)) {
      return { valid: false, error: 'Invalid Telegram @username format.' };
    }
    candidate = `https://t.me/${handle}`;
  } else if (/^(t\.me|telegram\.me)\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  } else if (!/^https:\/\//i.test(candidate)) {
    return { valid: false, error: 'URL must start with https://, t.me/, or @username.' };
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: 'Only HTTPS links are allowed.' };
    }
    if (!parsed.hostname || parsed.hostname.length < 3 || !parsed.hostname.includes('.')) {
      return { valid: false, error: 'Please enter a valid domain or Telegram link.' };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return { valid: false, error: 'Invalid URL format.' };
  }
}

export function getPromotionIconForType(targetType: PromotionTargetType): string {
  switch (targetType) {
    case 'BOT':
      return 'Sparkles';
    case 'CHANNEL':
      return 'Send';
    case 'GROUP':
      return 'MessageCircle';
    case 'LINK':
    default:
      return 'Share2';
  }
}

export function computeAvailablePromoCredits<
  T extends { id: string; amountUsdt: number | string | { toString(): string } }
>(verifiedDeposits: T[], consumedIds: Set<string>): T[] {
  return verifiedDeposits.filter((d) => {
    const usd = typeof d.amountUsdt === 'number' ? d.amountUsdt : Number(d.amountUsdt.toString());
    return Number.isFinite(usd) && usd >= PROMOTION_MIN_VERIFIED_USD && !consumedIds.has(d.id);
  });
}

async function loadConsumedDepositIds(): Promise<string[]> {
  const setting = await prisma.systemSetting.findUnique({
    where: { key: CONSUMED_DEPOSITS_SETTING_KEY },
  });
  if (!setting) return [];
  try {
    const parsed = JSON.parse(setting.value);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

async function loadPromotionRecords(): Promise<StoredPromotionRecord[]> {
  const setting = await prisma.systemSetting.findUnique({
    where: { key: PROMOTION_METADATA_SETTING_KEY },
  });
  if (!setting) return [];
  try {
    const parsed = JSON.parse(setting.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function resolveTreasuryAddress(currency: string, network: string): Promise<string> {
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
  dbSettings.forEach((s) => {
    settingsMap[s.key] = s.value;
  });

  const evmAddr =
    settingsMap['TRUST_WALLET_EVM_ADDRESS'] ||
    env.TREASURY_EVM_ADDRESS ||
    env.TRUST_WALLET_EVM_ADDRESS ||
    '0xc25C9522eD01EC3C857d44133F33F7A765aB7eB1';
  const tronAddr =
    settingsMap['TRUST_WALLET_TRON_ADDRESS'] ||
    env.TREASURY_TRON_ADDRESS ||
    env.TRUST_WALLET_TRON_ADDRESS ||
    'TJLEgXHdGG3fxwn1UiHvpDoqz29FmJshCv';
  const tonAddr =
    tonConfig?.tonReceivingAddress ||
    settingsMap['TRUST_WALLET_TON_ADDRESS'] ||
    env.TREASURY_TON_ADDRESS ||
    env.TRUST_WALLET_TON_ADDRESS ||
    'UQBGdgDogsxtpbFIvzAFnIByU3E3PlXsdkt_xyuG4S-gzvgR';
  const solAddr =
    settingsMap['TRUST_WALLET_SOL_ADDRESS'] ||
    env.TREASURY_SOL_ADDRESS ||
    env.TRUST_WALLET_SOL_ADDRESS ||
    'ER74j5s2PgVPx9dsT7wqyMSM7RgY4LKrFt9c1NFp92Qk';

  const netUpper = network.toUpperCase();
  const currUpper = currency.toUpperCase();

  if (netUpper.includes('TON') || currUpper === 'TON' || currUpper.includes('TON')) {
    return tonAddr;
  }
  if (netUpper.includes('SOL') || currUpper === 'SOL' || currUpper.includes('SOLANA')) {
    return solAddr;
  }
  if (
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
    return evmAddr;
  }
  return tronAddr;
}

export class PromotionService {
  /**
   * Returns whether this user has an unused verified $1.00+ promotion payment ready to publish.
   */
  public static async getEligibility(userId: string) {
    const [deposits, consumedIdsArr, promoRecords] = await Promise.all([
      prisma.deposit.findMany({
        where: {
          userId,
          notes: { contains: PROMOTION_NOTE_TAG },
        },
        orderBy: { createdAt: 'desc' },
      }),
      loadConsumedDepositIds(),
      loadPromotionRecords(),
    ]);

    const consumedSet = new Set(consumedIdsArr);
    const verifiedDeposits = deposits.filter((d) => DEPOSIT_VERIFIED_STATUSES.includes(d.status));
    const verifiedUnusedDeposits = computeAvailablePromoCredits(verifiedDeposits, consumedSet).map((d) => ({
      id: d.id,
      amountUsdt: Number(d.amountUsdt),
      currency: d.currency,
      network: d.network,
      txHash: d.txHash || undefined,
      verifiedAt: d.verifiedAt?.getTime() || d.confirmedAt?.getTime() || d.createdAt.getTime(),
    }));

    const pendingDeposit = deposits.find(
      (d) =>
        ['WAITING_FOR_PAYMENT', 'HASH_SUBMITTED', 'VERIFYING', 'PAYMENT_DETECTED', 'AWAITING_CONFIRMATIONS', 'CONFIRMING'].includes(
          d.status
        )
    );

    const myPromotions = promoRecords.filter((p) => p.promoterUserId === userId);

    return {
      feeUsd: PROMOTION_FEE_USD,
      availableCredits: verifiedUnusedDeposits.length,
      verifiedUnusedDeposits,
      pendingDeposit: pendingDeposit
        ? {
            id: pendingDeposit.id,
            amountUsdt: Number(pendingDeposit.amountUsdt),
            currency: pendingDeposit.currency,
            network: pendingDeposit.network,
            depositAddress: pendingDeposit.depositAddress || '',
            paymentReference: pendingDeposit.paymentReference || '',
            expectedCryptoAmount: pendingDeposit.expectedCryptoAmount ? Number(pendingDeposit.expectedCryptoAmount) : 0,
            status: pendingDeposit.status,
            txHash: pendingDeposit.txHash || undefined,
          }
        : null,
      myPromotions,
    };
  }

  /**
   * Creates a $1.00 USD on-chain payment intent specifically tagged for Promotion listing.
   */
  public static async createPaymentIntent(userId: string, currency: string, network: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new Error('User not found');
    }

    const depositAddress = await resolveTreasuryAddress(currency, network);
    const uniqueSuffix = Math.random().toString(36).substring(2, 7).toUpperCase();
    const paymentReference = `PROMO-${user.telegramId}-${uniqueSuffix}`;

    const quote = await DepositVerificationService.calculateMultiChainQuote(
      PROMOTION_FEE_USD,
      currency,
      network,
      depositAddress,
      paymentReference
    );

    const requiredConfirmations = DepositVerificationService.getRequiredConfirmations(network);
    const depositData = {
      amountUsdt: PROMOTION_FEE_USD,
      amountPoops: 0n,
      currency: quote.currency,
      network,
      depositAddress,
      paymentReference,
      expectedCryptoAmount: quote.cryptoAmount,
      tokenContract: quote.tokenContract,
      requiredConfirmations,
      status: 'WAITING_FOR_PAYMENT' as const,
      notes: `${PROMOTION_NOTE_TAG} $1.00 Bot/Channel Promotion Fee (${quote.cryptoAmount} ${quote.currency})`,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    };

    // Reuse an unsubmitted promotion payment intent for this user to avoid spam rows
    const existingIntent = await prisma.deposit.findFirst({
      where: {
        userId,
        status: 'WAITING_FOR_PAYMENT',
        txHash: null,
        notes: { contains: PROMOTION_NOTE_TAG },
      },
      orderBy: { createdAt: 'desc' },
    });

    const deposit = existingIntent
      ? await prisma.deposit.update({
          where: { id: existingIntent.id },
          data: depositData,
        })
      : await prisma.deposit.create({
          data: {
            userId,
            ...depositData,
          },
        });

    return {
      id: deposit.id,
      telegramId: user.telegramId.toString(),
      amountUsdt: Number(deposit.amountUsdt),
      amountPoops: 0,
      currency: deposit.currency,
      network: deposit.network,
      depositAddress: deposit.depositAddress,
      paymentReference: deposit.paymentReference,
      expectedCryptoAmount: quote.cryptoAmount,
      cryptoPriceUsd: quote.cryptoPriceUsd,
      rawUnits: quote.rawUnits,
      decimals: quote.decimals,
      tokenContract: quote.tokenContract,
      keeperSupported: quote.walletLinks.keeperSupported,
      keeperUniversalUrl: quote.walletLinks.keeperUniversalUrl,
      keeperDeepLink: quote.walletLinks.keeperDeepLink,
      trustWalletSupported: quote.walletLinks.trustWalletSupported,
      trustWalletUrl: quote.walletLinks.trustWalletUrl,
      webLauncherUrl: quote.walletLinks.webLauncherUrl,
      walletLinks: quote.walletLinks,
      status: deposit.status,
      expiresAt: deposit.expiresAt?.getTime(),
      createdAt: deposit.createdAt.getTime(),
    };
  }

  /**
   * Publishes a promoted bot/channel/link AFTER verifying an unused $1.00+ promotion payment.
   */
  public static async publishPromotion(
    userId: string,
    input: {
      title: string;
      description?: string;
      targetType: PromotionTargetType;
      url: string;
      depositId?: string;
    }
  ) {
    const cleanTitle = (input.title || '').trim();
    if (cleanTitle.length < 3 || cleanTitle.length > 50) {
      throw new Error('Title must be between 3 and 50 characters.');
    }

    const urlCheck = normalizePromotionUrl(input.url);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      throw new Error(urlCheck.error || 'Invalid URL.');
    }
    const normalizedUrl = urlCheck.normalizedUrl;

    const cleanDescription =
      (input.description || '').trim() ||
      (input.targetType === 'BOT'
        ? 'Sponsored Telegram Bot — open and explore!'
        : input.targetType === 'CHANNEL'
        ? 'Sponsored Telegram Channel — join and check updates!'
        : input.targetType === 'GROUP'
        ? 'Sponsored Community Group — join the conversation!'
        : 'Featured Partner Link — visit to earn rewards!');

    const typeLabel =
      input.targetType === 'BOT'
        ? 'Promoted Bot'
        : input.targetType === 'CHANNEL'
        ? 'Promoted Channel'
        : input.targetType === 'GROUP'
        ? 'Promoted Group'
        : 'Promoted';

    return prisma.$transaction(async (tx) => {
      // 1. Verify an unused confirmed $1.00+ [PROMOTION_LISTING] deposit belongs to this user
      const candidateDeposits = await tx.deposit.findMany({
        where: {
          userId,
          ...(input.depositId ? { id: input.depositId } : {}),
          notes: { contains: PROMOTION_NOTE_TAG },
          status: { in: DEPOSIT_VERIFIED_STATUSES as any },
        },
        orderBy: { createdAt: 'asc' },
      });

      const consumedSetting = await tx.systemSetting.findUnique({
        where: { key: CONSUMED_DEPOSITS_SETTING_KEY },
      });
      let consumedIds: string[] = [];
      if (consumedSetting) {
        try {
          const parsed = JSON.parse(consumedSetting.value);
          if (Array.isArray(parsed)) consumedIds = parsed;
        } catch {}
      }
      const consumedSet = new Set(consumedIds);

      const eligibleDeposit = computeAvailablePromoCredits(candidateDeposits, consumedSet)[0];
      if (!eligibleDeposit) {
        const err = new Error('Verified $1.00 payment required before adding a promotion.');
        (err as any).statusCode = 402;
        (err as any).code = 'PAYMENT_REQUIRED';
        throw err;
      }

      // 2. Atomically consume the deposit credit
      const updatedConsumed = [...consumedIds, eligibleDeposit.id];
      await tx.systemSetting.upsert({
        where: { key: CONSUMED_DEPOSITS_SETTING_KEY },
        create: {
          key: CONSUMED_DEPOSITS_SETTING_KEY,
          value: JSON.stringify(updatedConsumed),
          description: 'Deposit IDs consumed by community $1.00 promotion listings',
        },
        update: { value: JSON.stringify(updatedConsumed) },
      });

      // 3. Create live Mission entry in DB so all players immediately see it in Quests -> Promotions
      const suffix = Math.random().toString(36).substring(2, 7);
      const missionId = `promo_${Date.now()}_${suffix}`;

      const createdMission = await tx.mission.create({
        data: {
          id: missionId,
          title: cleanTitle,
          description: cleanDescription.slice(0, 140),
          rewardPoops: PROMOTION_QUEST_REWARD_POOPS,
          category: MissionCategory.SOCIAL,
          verificationType: 'EXTERNAL_LINK',
          icon: getPromotionIconForType(input.targetType),
          badge: typeLabel,
          actionUrl: normalizedUrl,
          isActive: true,
        },
      });

      // 4. Record promotion metadata
      const metaSetting = await tx.systemSetting.findUnique({
        where: { key: PROMOTION_METADATA_SETTING_KEY },
      });
      let records: StoredPromotionRecord[] = [];
      if (metaSetting) {
        try {
          const parsed = JSON.parse(metaSetting.value);
          if (Array.isArray(parsed)) records = parsed;
        } catch {}
      }

      const newRecord: StoredPromotionRecord = {
        missionId,
        promoterUserId: userId,
        depositId: eligibleDeposit.id,
        txHash: eligibleDeposit.txHash || undefined,
        targetType: input.targetType,
        title: cleanTitle,
        description: cleanDescription.slice(0, 140),
        url: normalizedUrl,
        createdAt: new Date().toISOString(),
      };

      await tx.systemSetting.upsert({
        where: { key: PROMOTION_METADATA_SETTING_KEY },
        create: {
          key: PROMOTION_METADATA_SETTING_KEY,
          value: JSON.stringify([newRecord, ...records]),
          description: 'Community-submitted paid bot/channel promotions ($1.00 fee)',
        },
        update: { value: JSON.stringify([newRecord, ...records]) },
      });

      return {
        promotion: newRecord,
        mission: {
          id: createdMission.id,
          title: createdMission.title,
          description: createdMission.description,
          rewardPoops: Number(createdMission.rewardPoops),
          category: 'promotions' as const,
          icon: createdMission.icon,
          badge: createdMission.badge || typeLabel,
          actionUrl: createdMission.actionUrl || normalizedUrl,
          status: 'start' as const,
          progress: 0,
          total: 1,
        },
      };
    });
  }
}
