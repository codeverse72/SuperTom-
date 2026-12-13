import crypto from 'node:crypto';
import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import { DepositVerificationService } from '../payouts/depositVerificationService.js';
import { WorkshopAccountingService } from '../workshop/accountingService.js';
import { WorkshopAnalyticsService } from '../workshop/analyticsService.js';
import { WorkshopService } from '../workshop/workshopService.js';

function maskPlayerLabel(username?: string | null, firstName?: string | null, telegramId?: bigint | null): string {
  const raw = username ? `@${username}` : firstName || (telegramId ? `Player #${telegramId.toString().slice(-4)}` : 'Player');
  if (raw.startsWith('@')) {
    return raw.length <= 5 ? `${raw.slice(0, 2)}***` : `${raw.slice(0, 4)}***`;
  }
  return raw.length <= 4 ? raw : `${raw.slice(0, 4)}***`;
}

export class TrustService {
  /**
   * Public + Authenticated Trust & Transparency Center payload.
   * Strictly reads verified real database rows — zero fabricated receipts or metrics.
   */
  public static async getTrustOverview(userId?: string) {
    await WorkshopService.ensureInitialized();

    const [
      completedWithdrawals,
      completedMuskWithdrawals,
      withdrawalStatusCounts,
      reviewedCompletedWithdrawals,
      verifiedDepositsCount,
      failedDepositsCount,
      pendingDepositsCount,
      accounting,
    ] = await Promise.all([
      prisma.withdrawal.findMany({
        where: { status: 'COMPLETED' },
        take: 25,
        orderBy: { reviewedAt: 'desc' },
        include: {
          user: { select: { username: true, firstName: true, telegramId: true } },
        },
      }),
      prisma.muskCoinWithdrawal.findMany({
        where: { status: 'COMPLETED' },
        take: 15,
        orderBy: { reviewedAt: 'desc' },
        include: {
          user: { select: { username: true, firstName: true, telegramId: true } },
        },
      }),
      prisma.withdrawal.groupBy({
        by: ['status'],
        _count: { id: true },
        _sum: { amountUsdt: true },
      }),
      prisma.withdrawal.findMany({
        where: { status: 'COMPLETED', reviewedAt: { not: null } },
        take: 100,
        orderBy: { reviewedAt: 'desc' },
        select: { createdAt: true, reviewedAt: true },
      }),
      prisma.deposit.count({
        where: { status: { in: ['CREDITED', 'COMPLETED', 'CONFIRMED', 'SUCCESS', 'VERIFIED'] } },
      }),
      prisma.deposit.count({
        where: { status: { in: ['REJECTED', 'FAILED'] } },
      }),
      prisma.deposit.count({
        where: {
          status: { in: ['HASH_SUBMITTED', 'VERIFYING', 'AWAITING_CONFIRMATIONS', 'CONFIRMING', 'DETECTING', 'PENDING'] },
        },
      }),
      WorkshopAccountingService.getFinancialBreakdown(env.POOPS_PER_USDT),
    ]);

    // Real average withdrawal review latency
    let avgProcessingMinutes: number | null = null;
    if (reviewedCompletedWithdrawals.length > 0) {
      const totalMs = reviewedCompletedWithdrawals.reduce((acc, w) => {
        if (!w.reviewedAt) return acc;
        return acc + Math.max(0, w.reviewedAt.getTime() - w.createdAt.getTime());
      }, 0);
      avgProcessingMinutes = Math.round(totalMs / reviewedCompletedWithdrawals.length / 60_000);
    }

    const statusCountMap = new Map(withdrawalStatusCounts.map((s) => [s.status, s._count.id]));

    let myActivity: {
      deposits: any[];
      withdrawals: any[];
      orders: any[];
      complaints: any[];
    } | null = null;

    if (userId) {
      const [myDeps, myWds, myOrders, myTickets] = await Promise.all([
        prisma.deposit.findMany({
          where: { userId },
          take: 15,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.withdrawal.findMany({
          where: { userId },
          take: 15,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.workshopOrder.findMany({
          where: { userId },
          take: 15,
          orderBy: { createdAt: 'desc' },
          include: { product: { select: { name: true } } },
        }),
        prisma.supportComplaint.findMany({
          where: { userId },
          take: 15,
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      myActivity = {
        deposits: myDeps.map((d) => ({
          id: d.id,
          amountUsdt: Number(d.amountUsdt),
          currency: d.currency,
          network: d.network,
          status: d.status,
          txHash: d.txHash,
          explorerUrl: d.explorerUrl || (d.txHash ? DepositVerificationService.getExplorerUrl(d.network, d.txHash) : null),
          confirmations: d.confirmations,
          requiredConfirmations: d.requiredConfirmations,
          failureReason: d.failureReason,
          paymentReference: d.paymentReference,
          createdAt: d.createdAt.toISOString(),
        })),
        withdrawals: myWds.map((w) => ({
          id: w.id,
          amountPoops: Number(w.amountPoops),
          amountUsdt: Number(w.amountUsdt),
          network: w.network,
          walletAddress: w.walletAddress,
          status: w.status,
          txHash: w.txHash,
          rejectionReason: w.rejectionReason,
          createdAt: w.createdAt.toISOString(),
          reviewedAt: w.reviewedAt ? w.reviewedAt.toISOString() : null,
        })),
        orders: myOrders.map((o) => ({
          id: o.id,
          productName: o.product.name,
          priceStars: o.priceStars,
          currency: o.paymentCurrency,
          status: o.status,
          telegramPaymentChargeId: o.telegramPaymentChargeId,
          failureReason: o.failureReason,
          refundReason: o.refundReason,
          createdAt: o.createdAt.toISOString(),
        })),
        complaints: myTickets.map((c) => ({
          id: c.id,
          category: c.category,
          subject: c.subject,
          message: c.message,
          status: c.status,
          adminResponse: c.adminResponse,
          createdAt: c.createdAt.toISOString(),
        })),
      };
    }

    const supportHandle = process.env.SUPPORT_TELEGRAM_USERNAME || 'SuperTomCare';
    const cleanSupport = supportHandle.startsWith('@') ? supportHandle.slice(1) : supportHandle;

    return {
      generatedAt: new Date().toISOString(),
      completedWithdrawals: completedWithdrawals.map((w) => ({
        id: w.id,
        assetType: 'USDT',
        player: maskPlayerLabel(w.user.username, w.user.firstName, w.user.telegramId),
        amountUsdt: Number(w.amountUsdt),
        amountPoops: Number(w.amountPoops),
        network: w.network,
        txHash: w.txHash,
        explorerUrl: w.txHash ? DepositVerificationService.getExplorerUrl(w.network, w.txHash) : null,
        completedAt: (w.reviewedAt || w.createdAt).toISOString(),
      })),
      completedMuskWithdrawals: completedMuskWithdrawals.map((m) => ({
        id: m.id,
        assetType: 'MUSK',
        player: maskPlayerLabel(m.user.username, m.user.firstName, m.user.telegramId),
        amountMusk: Number(m.amountMusk),
        referenceUsd: Number(m.referenceUsd),
        feeUsdt: Number(m.feeUsdt),
        network: m.network,
        txHash: m.txHash,
        transactionRef: m.transactionRef,
        explorerUrl: m.txHash ? DepositVerificationService.getExplorerUrl(m.network, m.txHash) : null,
        completedAt: (m.reviewedAt || m.createdAt).toISOString(),
      })),
      processingStatus: {
        pendingCount: statusCountMap.get('PENDING') || 0,
        approvedCount: statusCountMap.get('APPROVED') || 0,
        processingCount: statusCountMap.get('PROCESSING') || 0,
        completedCount: statusCountMap.get('COMPLETED') || 0,
        rejectedCount: statusCountMap.get('REJECTED') || 0,
        avgProcessingMinutes,
      },
      paymentVerificationStats: {
        verifiedDepositsCount,
        pendingDepositsCount,
        failedDepositsCount,
        starsOrdersCompleted: accounting.realReceipts.completedStarsOrders,
        starsOrdersRefunded: accounting.realReceipts.refundedStarsOrders,
      },
      rewardAccounting: {
        poopsPerUsdt: env.POOPS_PER_USDT,
        valuationNote:
          '2,000 Poops = 1 USDT reflects SuperTom’s stated in-app conversion rate. It is not a guaranteed external market exchange rate, and Royal Workshop items do not promise guaranteed monetary profits.',
        withdrawalRequirements: [
          'Minimum withdrawal: 2,000 TomCoins ($1.00 USDT stated value).',
          'Referral rule: Invite at least 5 legitimate friends to unlock withdrawal submissions.',
          'Withdrawal pass: Activated by $1.00 deposit (3 requests), $3.00+ deposit (unlimited), Watch 17 Ads/Day for 5 Days, or Invite 10 Friends.',
          'All withdrawal requests enter manual administrative review (Pending -> Approved -> Processing -> Paid) to protect against fraud.',
        ],
      },
      support: {
        telegramUsername: `@${cleanSupport}`,
        telegramUrl: `https://t.me/${cleanSupport}`,
      },
      faqs: [
        {
          q: 'Why does a deposit stay on Awaiting Confirmations or Pending?',
          a: 'On-chain deposits require real blockchain confirmations before crediting: TON (1), Solana (1), BSC BEP20 (3), Ethereum (3), Base (6), and TRON TRC20 (19). Wait for finality or paste your txHash inside the Deposit modal.',
        },
        {
          q: 'How are Royal Workshop purchases paid and delivered?',
          a: 'Digital Workshop goods and Royal Guild Memberships are paid via official Telegram Stars (XTR) invoices and delivered strictly after Telegram dispatches a verified payment receipt to our backend.',
        },
        {
          q: 'What should I do if a crypto wallet failed to open in Telegram?',
          a: 'Use the Copy Link or Copy Address + Exact Amount buttons inside the Deposit dialog, transfer the exact quoted amount on the matching network, and submit or auto-verify your transaction hash.',
        },
        {
          q: 'How do withdrawals and refunds work?',
          a: 'Withdrawals are reviewed manually by administrators before on-chain dispatch. For Telegram Stars refund support, open a ticket below or message /paysupport in @SuperrTombot.',
        },
      ],
      troubleshooting: [
        'Wrong network sent? Always match TRC20 to TRON addresses (T...), BEP20/Base to 0x addresses, and include the Memo (DEP-...) on TON transfers.',
        'Sent less than the minimum ($1.00 USDT) or underpaid by more than 2%? Open a support ticket below with your txHash so admins can inspect it.',
        'Wallet link blocked by browser/device? Copy the payment link or transfer details manually, send from Trust Wallet or Tonkeeper, then tap Check Payment Status.',
      ],
      myActivity,
    };
  }

  public static async submitSupportTicket(params: {
    userId: string;
    category: 'DEPOSIT' | 'STARS_PAYMENT' | 'MEMBERSHIP' | 'WITHDRAWAL' | 'GENERAL';
    orderId?: string;
    depositId?: string;
    subject: string;
    message: string;
  }) {
    await WorkshopService.ensureInitialized();
    const ticket = await prisma.supportComplaint.create({
      data: {
        id: crypto.randomUUID(),
        userId: params.userId,
        category: params.category,
        orderId: params.orderId?.trim() || null,
        depositId: params.depositId?.trim() || null,
        subject: params.subject.trim().slice(0, 140),
        message: params.message.trim().slice(0, 2000),
        status: 'OPEN',
      },
    });

    if (params.category === 'STARS_PAYMENT' || params.category === 'MEMBERSHIP') {
      await WorkshopAnalyticsService.trackEvent({
        eventName: 'REFUND_REQUESTED',
        userId: params.userId,
        metadata: { ticketId: ticket.id, orderId: params.orderId, category: params.category },
      }).catch(() => {});
    }

    return ticket;
  }

  public static async getAdminTrustAnalytics() {
    await WorkshopService.ensureInitialized();

    const [
      verifiedDepositsAgg,
      failedDepositsCount,
      completedWithdrawalsAgg,
      pendingWithdrawalsAgg,
      reviewedWithdrawals,
      openTickets,
      totalTickets,
      accounting,
      analytics,
      recentComplaints,
    ] = await Promise.all([
      prisma.deposit.aggregate({
        where: { status: { in: ['CREDITED', 'COMPLETED', 'CONFIRMED', 'SUCCESS', 'VERIFIED'] } },
        _sum: { amountUsdt: true },
        _count: { id: true },
      }),
      prisma.deposit.count({ where: { status: { in: ['REJECTED', 'FAILED'] } } }),
      prisma.withdrawal.aggregate({
        where: { status: 'COMPLETED' },
        _sum: { amountUsdt: true },
        _count: { id: true },
      }),
      prisma.withdrawal.aggregate({
        where: { status: { in: ['PENDING', 'APPROVED', 'PROCESSING'] } },
        _sum: { amountUsdt: true },
        _count: { id: true },
      }),
      prisma.withdrawal.findMany({
        where: { status: 'COMPLETED', reviewedAt: { not: null } },
        take: 100,
        orderBy: { reviewedAt: 'desc' },
        select: { createdAt: true, reviewedAt: true },
      }),
      prisma.supportComplaint.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      prisma.supportComplaint.count(),
      WorkshopAccountingService.getFinancialBreakdown(),
      WorkshopAnalyticsService.getAdminAnalyticsSummary(),
      prisma.supportComplaint.findMany({
        take: 40,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { telegramId: true, username: true, firstName: true } } },
      }),
    ]);

    let avgProcessingHours = 0;
    if (reviewedWithdrawals.length > 0) {
      const totalMs = reviewedWithdrawals.reduce((acc, w) => {
        if (!w.reviewedAt) return acc;
        return acc + Math.max(0, w.reviewedAt.getTime() - w.createdAt.getTime());
      }, 0);
      avgProcessingHours = Number((totalMs / reviewedWithdrawals.length / 3_600_000).toFixed(2));
    }

    return {
      metrics: {
        totalVerifiedDepositsCount: verifiedDepositsAgg._count.id,
        totalVerifiedDepositsUsdt: Number(verifiedDepositsAgg._sum.amountUsdt || 0),
        totalCompletedWithdrawalsCount: completedWithdrawalsAgg._count.id,
        totalCompletedWithdrawalsUsdt: Number(completedWithdrawalsAgg._sum.amountUsdt || 0),
        pendingWithdrawalsCount: pendingWithdrawalsAgg._count.id,
        pendingWithdrawalsUsdt: Number(pendingWithdrawalsAgg._sum.amountUsdt || 0),
        failedTransactionsCount: failedDepositsCount + analytics.workshopFunnel.paymentFailed,
        avgProcessingHours,
        openComplaintsCount: openTickets,
        totalComplaintsCount: totalTickets,
      },
      accounting,
      analytics,
      complaints: recentComplaints.map((c) => ({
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
}
