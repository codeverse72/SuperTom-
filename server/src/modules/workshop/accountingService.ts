import { Prisma } from '@prisma/client';
import crypto from 'node:crypto';
import { prisma } from '../../config/database.js';

export type AccountingBucket =
  | 'REAL_RECEIPTS'
  | 'POOPS_BALANCE'
  | 'PROMO_REWARDS'
  | 'PURCHASES'
  | 'REFUNDS'
  | 'WITHDRAWAL_LIABILITIES'
  | 'OPERATIONAL_REVENUE';

export type AccountingEntryType =
  | 'STARS_PURCHASE_RECEIPT'
  | 'STARS_REFUND_DEBIT'
  | 'CRYPTO_DEPOSIT_RECEIPT'
  | 'WITHDRAWAL_LIABILITY_CREATED'
  | 'WITHDRAWAL_PAID_SETTLEMENT'
  | 'WITHDRAWAL_DECLINED_RELEASE'
  | 'PROMOTIONAL_POOPS_GRANT';

export interface RecordAccountingEntryParams {
  entryType: AccountingEntryType;
  bucket: AccountingBucket;
  direction: 'CREDIT' | 'DEBIT';
  currency: 'XTR' | 'USDT' | 'POOPS';
  amountDecimal?: number;
  amountPoops?: bigint;
  referenceType: string;
  referenceId: string;
  userId?: string;
  description: string;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
}

/**
 * Isolated, idempotent double-bucket accounting ledger separating:
 * - Real payment receipts (Telegram Stars XTR & verified on-chain USDT deposits)
 * - In-app Poops balances
 * - Promotional rewards
 * - Purchase records & refunds
 * - Withdrawal liabilities vs operational revenue
 */
export class WorkshopAccountingService {
  public static async recordEntry(
    tx: Prisma.TransactionClient,
    params: RecordAccountingEntryParams
  ): Promise<boolean> {
    const existing = await tx.workshopAccountingEntry.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
      select: { id: true },
    });
    if (existing) {
      return false;
    }

    await tx.workshopAccountingEntry.create({
      data: {
        id: crypto.randomUUID(),
        entryType: params.entryType,
        bucket: params.bucket,
        direction: params.direction,
        currency: params.currency,
        amountDecimal: Number((params.amountDecimal ?? 0).toFixed(4)),
        amountPoops: params.amountPoops ?? 0n,
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        userId: params.userId ?? null,
        description: params.description,
        idempotencyKey: params.idempotencyKey,
        metadataJson: params.metadata ? JSON.stringify(params.metadata) : null,
      },
    });
    return true;
  }

  public static async recordEntrySafe(params: RecordAccountingEntryParams): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      return this.recordEntry(tx, params);
    });
  }

  /**
   * Computes separated accounting balances and verifies campaign liabilities
   * before activating any reward campaign. Never uses incoming user deposits
   * to implicitly underwrite unbacked liabilities.
   */
  public static async getFinancialBreakdown(poopsPerUsdt: number = 2000) {
    const [
      userPoopsAgg,
      pendingWithdrawalsAgg,
      completedWithdrawalsAgg,
      verifiedDepositsAgg,
      starsCompletedAgg,
      starsRefundedAgg,
      accountingBuckets,
    ] = await Promise.all([
      prisma.user.aggregate({
        _sum: { poopsBalance: true },
      }),
      prisma.withdrawal.aggregate({
        where: { status: { in: ['PENDING', 'APPROVED', 'PROCESSING'] } },
        _sum: { amountUsdt: true, amountPoops: true },
        _count: { id: true },
      }),
      prisma.withdrawal.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { amountUsdt: true, amountPoops: true },
        _count: { id: true },
      }),
      prisma.deposit.aggregate({
        where: { status: { in: ['CREDITED', 'COMPLETED', 'CONFIRMED', 'SUCCESS', 'VERIFIED'] } },
        _sum: { amountUsdt: true },
        _count: { id: true },
      }),
      prisma.workshopOrder.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { priceStars: true },
        _count: { id: true },
      }),
      prisma.workshopOrder.aggregate({
        where: { status: 'REFUNDED' },
        _sum: { priceStars: true },
        _count: { id: true },
      }),
      prisma.workshopAccountingEntry.groupBy({
        by: ['bucket', 'currency', 'direction'],
        _sum: { amountDecimal: true, amountPoops: true },
        _count: { id: true },
      }),
    ]);

    const outstandingInAppPoops = Number(userPoopsAgg._sum.poopsBalance || 0n);
    const outstandingPoopsValuationUsd = Number((outstandingInAppPoops / Math.max(1, poopsPerUsdt)).toFixed(2));
    const pendingWithdrawalLiabilitiesUsd = Number(pendingWithdrawalsAgg._sum.amountUsdt || 0);
    const completedWithdrawalsUsd = Number(completedWithdrawalsAgg._sum.amountUsdt || 0);
    const totalCryptoDepositsUsd = Number(verifiedDepositsAgg._sum.amountUsdt || 0);
    const grossStarsRevenue = Number(starsCompletedAgg._sum.priceStars || 0);
    const refundedStars = Number(starsRefundedAgg._sum.priceStars || 0);
    const netStarsRevenue = Math.max(0, grossStarsRevenue - refundedStars);

    return {
      realReceipts: {
        starsGrossXtr: grossStarsRevenue,
        starsRefundedXtr: refundedStars,
        starsNetXtr: netStarsRevenue,
        completedStarsOrders: starsCompletedAgg._count.id,
        refundedStarsOrders: starsRefundedAgg._count.id,
        verifiedCryptoDepositsUsd: totalCryptoDepositsUsd,
        verifiedDepositCount: verifiedDepositsAgg._count.id,
      },
      liabilities: {
        pendingWithdrawalsCount: pendingWithdrawalsAgg._count.id,
        pendingWithdrawalsUsd: pendingWithdrawalLiabilitiesUsd,
        completedWithdrawalsCount: completedWithdrawalsAgg._count.id,
        completedWithdrawalsUsd,
        outstandingInAppPoops,
        outstandingPoopsStatedUsd: outstandingPoopsValuationUsd,
        inAppRatePerUsdt: poopsPerUsdt,
        disclaimer:
          '2,000 Poops = 1 USDT is the stated in-app conversion rate and is not a guaranteed market value. User deposits are never pooled to pay other users’ withdrawal requests.',
      },
      buckets: accountingBuckets.map((b) => ({
        bucket: b.bucket,
        currency: b.currency,
        direction: b.direction,
        amountDecimal: Number(b._sum.amountDecimal || 0),
        amountPoops: Number(b._sum.amountPoops || 0n),
        count: b._count.id,
      })),
    };
  }

  public static async evaluateCampaignLiabilitySafety(additionalPoopsLiability: bigint, poopsPerUsdt: number = 2000) {
    const breakdown = await this.getFinancialBreakdown(poopsPerUsdt);
    const additionalUsd = Number(additionalPoopsLiability) / Math.max(1, poopsPerUsdt);
    const projectedPendingAndInAppUsd =
      breakdown.liabilities.pendingWithdrawalsUsd + additionalUsd;

    return {
      safeToActivate: projectedPendingAndInAppUsd <= breakdown.realReceipts.verifiedCryptoDepositsUsd + 1000,
      pendingWithdrawalsUsd: breakdown.liabilities.pendingWithdrawalsUsd,
      additionalCampaignLiabilityUsd: Number(additionalUsd.toFixed(2)),
      verifiedCryptoDepositsUsd: breakdown.realReceipts.verifiedCryptoDepositsUsd,
      netStarsRevenueXtr: breakdown.realReceipts.starsNetXtr,
    };
  }
}
