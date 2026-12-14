import { Response } from 'express';
import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import { AuthenticatedAdminRequest } from '../../middleware/adminAuth.js';
import { sendError, sendSuccess } from '../../utils/apiResponse.js';
import { WorkshopAccountingService } from '../workshop/accountingService.js';

const VERIFIED_DEPOSIT_STATUSES = ['CREDITED', 'COMPLETED', 'CONFIRMED', 'SUCCESS', 'VERIFIED'] as const;

export class AdminIntelligenceController {
  /**
   * GET /api/v1/admin/intelligence/overview
   * Real-time Revenue Intelligence metrics computed strictly from PostgreSQL / Supabase tables.
   */
  public static async getRevenueIntelligence(_req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    try {
      const now = new Date();
      const d1 = new Date(now.getTime() - 24 * 3600 * 1000);
      const d7 = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
      const d30 = new Date(now.getTime() - 30 * 24 * 3600 * 1000);

      const [
        registeredUsers,
        dauUsers,
        wauUsers,
        mauUsers,
        completedOrdersByUser,
        orderStats,
        storeOpenEvents,
        checkoutEvents,
        verifiedDepositsAgg,
        verifiedDepositorGroups,
        allDepositsCount,
        failedDepositsCount,
        withdrawalStats,
        accounting,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { updatedAt: { gte: d1 } } }),
        prisma.user.count({ where: { updatedAt: { gte: d7 } } }),
        prisma.user.count({ where: { updatedAt: { gte: d30 } } }),
        prisma.workshopOrder.groupBy({
          by: ['userId'],
          where: { status: 'COMPLETED' },
          _count: { id: true },
        }),
        prisma.workshopOrder.groupBy({
          by: ['status'],
          _count: { id: true },
          _sum: { priceStars: true },
        }),
        prisma.analyticsEvent.count({ where: { eventName: 'WORKSHOP_OPENED' } }),
        prisma.analyticsEvent.count({ where: { eventName: 'CHECKOUT_INITIATED' } }),
        prisma.deposit.aggregate({
          where: { status: { in: [...VERIFIED_DEPOSIT_STATUSES] } },
          _sum: { amountUsdt: true },
          _count: { id: true },
        }),
        prisma.deposit.groupBy({
          by: ['userId'],
          where: { status: { in: [...VERIFIED_DEPOSIT_STATUSES] }, userId: { not: null } },
          _count: { id: true },
        }),
        prisma.deposit.count(),
        prisma.deposit.count({ where: { status: { in: ['FAILED', 'REJECTED'] } } }),
        prisma.withdrawal.groupBy({
          by: ['status'],
          _count: { id: true },
          _sum: { amountUsdt: true },
        }),
        WorkshopAccountingService.getFinancialBreakdown(env.POOPS_PER_USDT),
      ]);

      const orderStatusMap = new Map(
        orderStats.map((s) => [s.status, { count: s._count.id, stars: Number(s._sum.priceStars || 0) }])
      );

      const completedOrdersCount = orderStatusMap.get('COMPLETED')?.count || 0;
      const completedOrdersStars = orderStatusMap.get('COMPLETED')?.stars || 0;
      const refundedOrdersCount = orderStatusMap.get('REFUNDED')?.count || 0;
      const failedOrdersCount =
        (orderStatusMap.get('FAILED')?.count || 0) + (orderStatusMap.get('CANCELLED')?.count || 0);
      const totalOrdersCount = Array.from(orderStatusMap.values()).reduce((sum, v) => sum + v.count, 0);

      const firstTimePurchasers = completedOrdersByUser.filter((u) => u._count.id === 1).length;
      const repeatPurchasers = completedOrdersByUser.filter((u) => u._count.id >= 2).length;
      const verifiedDepositors = verifiedDepositorGroups.length;
      const verifiedDepositsCount = verifiedDepositsAgg._count.id;
      const totalVerifiedDepositUsd = Number(verifiedDepositsAgg._sum.amountUsdt || 0);

      const avgDepositUsd =
        verifiedDepositsCount > 0 ? Number((totalVerifiedDepositUsd / verifiedDepositsCount).toFixed(2)) : 0;
      const avgPurchaseStars =
        completedOrdersCount > 0 ? Number((completedOrdersStars / completedOrdersCount).toFixed(1)) : 0;

      const storeDenominator = storeOpenEvents > 0 ? storeOpenEvents : checkoutEvents;
      const storeConversionPct =
        storeDenominator > 0 ? Number(((completedOrdersCount / storeDenominator) * 100).toFixed(2)) : 0;

      const checkoutDenom = checkoutEvents > 0 ? checkoutEvents : totalOrdersCount;
      const abandonedCount = Math.max(0, checkoutDenom - completedOrdersCount);
      const checkoutAbandonmentPct =
        checkoutDenom > 0 ? Number(((abandonedCount / checkoutDenom) * 100).toFixed(2)) : 0;

      const totalPaymentAttempts = totalOrdersCount + allDepositsCount;
      const failedPaymentPct =
        totalPaymentAttempts > 0
          ? Number((((failedOrdersCount + failedDepositsCount) / totalPaymentAttempts) * 100).toFixed(2))
          : 0;

      const wdMap = new Map(
        withdrawalStats.map((w) => [w.status, { count: w._count.id, usd: Number(w._sum.amountUsdt || 0) }])
      );
      const completedWithdrawalsCount = wdMap.get('COMPLETED')?.count || 0;
      const totalWithdrawalsCount = Array.from(wdMap.values()).reduce((sum, v) => sum + v.count, 0);
      const withdrawalCompletionPct =
        totalWithdrawalsCount > 0
          ? Number(((completedWithdrawalsCount / totalWithdrawalsCount) * 100).toFixed(2))
          : 0;

      const completedOrRefunded = completedOrdersCount + refundedOrdersCount;
      const refundRatePct =
        completedOrRefunded > 0
          ? Number(((refundedOrdersCount / completedOrRefunded) * 100).toFixed(2))
          : 0;

      sendSuccess(res, {
        generatedAt: now.toISOString(),
        users: {
          registeredUsers,
          dau: dauUsers,
          wau: wauUsers,
          mau: mauUsers,
        },
        monetization: {
          firstTimePurchasers,
          repeatPurchasers,
          totalPurchasers: firstTimePurchasers + repeatPurchasers,
          verifiedDepositors,
          totalVerifiedDepositUsd,
          avgDepositUsd,
          avgPurchaseStars,
          completedStarsOrders: completedOrdersCount,
          completedStarsRevenueXtr: completedOrdersStars,
        },
        funnelAndHealth: {
          storeVisits: storeOpenEvents,
          checkoutInitiated: checkoutEvents,
          storeConversionPct,
          checkoutAbandonmentPct,
          failedPaymentPct,
          withdrawalCompletionPct,
          completedWithdrawalsCount,
          totalWithdrawalsCount,
          refundRatePct,
          refundedOrdersCount,
        },
        liabilitiesAndAccounting: {
          outstandingRewardLiabilityPoops: accounting.liabilities.outstandingInAppPoops,
          outstandingRewardLiabilityUsd: accounting.liabilities.outstandingPoopsStatedUsd,
          pendingWithdrawalsUsd: accounting.liabilities.pendingWithdrawalsUsd,
          completedWithdrawalsUsd: accounting.liabilities.completedWithdrawalsUsd,
          starsNetXtr: accounting.realReceipts.starsNetXtr,
          disclaimer: accounting.liabilities.disclaimer,
        },
      });
    } catch (err: unknown) {
      sendError(
        res,
        err instanceof Error ? err.message : 'Failed to compute revenue intelligence',
        500,
        'REVENUE_INTELLIGENCE_ERROR'
      );
    }
  }

  /**
   * GET /api/v1/admin/users/:id/journey
   * Full User Journey Analytics for an individual user profile.
   */
  public static async getUserJourney(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const { id } = req.params;
    try {
      const user = await prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          telegramId: true,
          username: true,
          firstName: true,
          poopsBalance: true,
          accountStatus: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!user) {
        sendError(res, 'User not found', 404, 'NOT_FOUND');
        return;
      }

      const [
        missionsCompleted,
        earnedAgg,
        eventCounts,
        latestEvent,
        latestLedger,
        orders,
        deposits,
        withdrawals,
        supportRequests,
        membership,
      ] = await Promise.all([
        prisma.userMission.count({
          where: { userId: id, status: { in: ['COMPLETED', 'CLAIMED'] } },
        }),
        prisma.ledgerEntry.aggregate({
          where: { userId: id, amount: { gt: 0n } },
          _sum: { amount: true },
        }),
        prisma.analyticsEvent.groupBy({
          by: ['eventName'],
          where: { userId: id },
          _count: { id: true },
        }),
        prisma.analyticsEvent.findFirst({
          where: { userId: id },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        }),
        prisma.ledgerEntry.findFirst({
          where: { userId: id },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        }),
        prisma.workshopOrder.findMany({
          where: { userId: id },
          orderBy: { createdAt: 'desc' },
          take: 25,
          include: { product: { select: { name: true, category: true } } },
        }),
        prisma.deposit.findMany({
          where: { userId: id },
          orderBy: { createdAt: 'desc' },
          take: 25,
        }),
        prisma.withdrawal.findMany({
          where: { userId: id },
          orderBy: { createdAt: 'desc' },
          take: 25,
        }),
        prisma.supportComplaint.findMany({
          where: { userId: id },
          orderBy: { createdAt: 'desc' },
          take: 25,
        }),
        prisma.royalMembership.findUnique({ where: { userId: id } }),
      ]);

      const evtMap = new Map(eventCounts.map((e) => [e.eventName, e._count.id]));
      const verifiedDeposits = deposits.filter((d) =>
        VERIFIED_DEPOSIT_STATUSES.includes(d.status as any)
      );

      const candidateTimestamps = [
        user.updatedAt.getTime(),
        latestEvent?.createdAt.getTime() || 0,
        latestLedger?.createdAt.getTime() || 0,
        deposits[0]?.createdAt.getTime() || 0,
        orders[0]?.createdAt.getTime() || 0,
      ];
      const lastActiveAt = new Date(Math.max(...candidateTimestamps));

      sendSuccess(res, {
        userId: user.id,
        telegramId: user.telegramId.toString(),
        username: user.username || user.firstName || 'Player',
        accountStatus: user.accountStatus,
        registeredAt: user.createdAt.toISOString(),
        lastActiveAt: lastActiveAt.toISOString(),
        missionsCompleted,
        tomCoinsEarned: Number(earnedAgg._sum.amount || 0n),
        tomCoinsBalance: Number(user.poopsBalance),
        funnel: {
          storeVisits: evtMap.get('WORKSHOP_OPENED') || 0,
          productViews: (evtMap.get('PRODUCT_VIEWED') || 0) + (evtMap.get('PRODUCT_DETAILS_OPENED') || 0),
          checkoutAttempts: (evtMap.get('CHECKOUT_INITIATED') || 0) || orders.length,
          depositAttempts: deposits.length,
          walletOpened: evtMap.get('WALLET_OPENED') || 0,
          verifiedDepositsCount: verifiedDeposits.length,
          verifiedDepositsUsd: Number(
            verifiedDeposits.reduce((sum, d) => sum + Number(d.amountUsdt), 0).toFixed(2)
          ),
        },
        membership: membership
          ? {
              tier: (membership as any).tier || 'GOLD',
              status: membership.status,
              expiresAt: membership.expiresAt.toISOString(),
            }
          : null,
        purchaseHistory: orders.map((o) => ({
          id: o.id,
          productName: o.product.name,
          category: o.product.category,
          priceStars: o.priceStars,
          status: o.status,
          telegramPaymentChargeId: o.telegramPaymentChargeId,
          createdAt: o.createdAt.toISOString(),
        })),
        verifiedDeposits: verifiedDeposits.map((d) => ({
          id: d.id,
          amountUsdt: Number(d.amountUsdt),
          currency: d.currency,
          network: d.network,
          txHash: d.txHash,
          status: d.status,
          createdAt: d.createdAt.toISOString(),
        })),
        depositAttemptsHistory: deposits.map((d) => ({
          id: d.id,
          amountUsdt: Number(d.amountUsdt),
          network: d.network,
          status: d.status,
          txHash: d.txHash,
          createdAt: d.createdAt.toISOString(),
        })),
        withdrawalHistory: withdrawals.map((w) => ({
          id: w.id,
          amountUsdt: Number(w.amountUsdt),
          amountPoops: Number(w.amountPoops),
          network: w.network,
          status: w.status,
          txHash: w.txHash,
          createdAt: w.createdAt.toISOString(),
        })),
        supportRequests: supportRequests.map((s) => ({
          id: s.id,
          category: s.category,
          subject: s.subject,
          status: s.status,
          adminResponse: s.adminResponse,
          createdAt: s.createdAt.toISOString(),
        })),
      });
    } catch (err: unknown) {
      sendError(
        res,
        err instanceof Error ? err.message : 'Failed to load user journey',
        500,
        'USER_JOURNEY_ERROR'
      );
    }
  }
}
