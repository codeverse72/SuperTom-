import crypto from 'node:crypto';
import { prisma } from '../../config/database.js';

export const ALLOWED_ANALYTICS_EVENTS = [
  'WORKSHOP_OPENED',
  'PRODUCT_VIEWED',
  'PRODUCT_DETAILS_OPENED',
  'CHECKOUT_INITIATED',
  'PAYMENT_COMPLETED',
  'PAYMENT_FAILED',
  'MEMBERSHIP_PURCHASED',
  'MEMBERSHIP_RENEWED',
  'REFUND_REQUESTED',
  'DEPOSIT_PAGE_VISITED',
  'WALLET_OPENED',
  'DEPOSIT_VERIFIED',
  'TRUST_CENTER_VIEWED',
] as const;

export type TrackedAnalyticsEvent = (typeof ALLOWED_ANALYTICS_EVENTS)[number];

export interface ExperimentVariantConfig {
  key: string;
  label: string;
  config: Record<string, unknown>;
}

const DEFAULT_AB_EXPERIMENTS = [
  {
    slug: 'workshop_checkout_layout',
    name: 'Workshop Checkout Presentation',
    surface: 'CHECKOUT_LAYOUT',
    variants: [
      {
        key: 'control',
        label: 'Standard Receipt Summary',
        config: { showSavingsTag: false, ctaText: 'Pay with Telegram Stars' },
      },
      {
        key: 'transparent_checklist',
        label: 'Benefit Checklist + Stars Guarantee',
        config: { showSavingsTag: true, ctaText: 'Unlock Instantly with Stars' },
      },
    ],
  },
  {
    slug: 'membership_presentation',
    name: 'Royal Membership Showcase Copy',
    surface: 'MEMBERSHIP_PRESENTATION',
    variants: [
      {
        key: 'control',
        label: 'Royal Guild Status',
        config: { badgeLabel: '30-Day Guild Pass', highlightPerksFirst: false },
      },
      {
        key: 'perks_first',
        label: 'Cosmetics & Quests First',
        config: { badgeLabel: 'Exclusive Crown & Quests', highlightPerksFirst: true },
      },
    ],
  },
  {
    slug: 'workshop_pricing_display',
    name: 'Product Description & Placement Framing',
    surface: 'PLACEMENT',
    variants: [
      {
        key: 'control',
        label: 'Golden Biscuits First',
        config: { featuredCategory: 'GOLDEN_BISCUITS' },
      },
      {
        key: 'upgrades_first',
        label: 'King Tom Upgrades First',
        config: { featuredCategory: 'KING_TOM_UPGRADES' },
      },
    ],
  },
];

export class WorkshopAnalyticsService {
  public static async seedDefaultExperiments(): Promise<void> {
    for (const exp of DEFAULT_AB_EXPERIMENTS) {
      const existing = await prisma.abExperiment.findUnique({ where: { slug: exp.slug } });
      if (!existing) {
        await prisma.abExperiment.create({
          data: {
            id: crypto.randomUUID(),
            slug: exp.slug,
            name: exp.name,
            surface: exp.surface,
            variantsJson: JSON.stringify(exp.variants),
            isActive: true,
          },
        });
      }
    }
  }

  public static async trackEvent(params: {
    eventName: TrackedAnalyticsEvent;
    userId?: string | null;
    sessionId?: string | null;
    productId?: string | null;
    experimentId?: string | null;
    variantKey?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await prisma.analyticsEvent.create({
      data: {
        id: crypto.randomUUID(),
        eventName: params.eventName,
        userId: params.userId ?? null,
        sessionId: params.sessionId ?? null,
        productId: params.productId ?? null,
        experimentId: params.experimentId ?? null,
        variantKey: params.variantKey ?? null,
        metadataJson: params.metadata ? JSON.stringify(params.metadata) : null,
      },
    });
  }

  /**
   * Deterministically assigns and persists active A/B test variants per user.
   */
  public static async getUserExperiments(userId: string) {
    const experiments = await prisma.abExperiment.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });

    const existingAssignments = await prisma.abAssignment.findMany({
      where: { userId },
    });
    const assignMap = new Map(existingAssignments.map((a) => [a.experimentId, a]));

    const result: Array<{
      experimentId: string;
      slug: string;
      name: string;
      surface: string;
      variantKey: string;
      variantConfig: Record<string, unknown>;
    }> = [];

    for (const exp of experiments) {
      let variants: ExperimentVariantConfig[] = [];
      try {
        variants = JSON.parse(exp.variantsJson) as ExperimentVariantConfig[];
      } catch {
        variants = [{ key: 'control', label: 'Control', config: {} }];
      }
      if (variants.length === 0) continue;

      let assignment = assignMap.get(exp.id);
      if (!assignment) {
        const digest = crypto
          .createHash('sha256')
          .update(`${exp.id}:${userId}`)
          .digest();
        const bucketIdx = digest[0] % variants.length;
        const chosen = variants[bucketIdx] || variants[0];

        assignment = await prisma.abAssignment.upsert({
          where: { experimentId_userId: { experimentId: exp.id, userId } },
          create: {
            id: crypto.randomUUID(),
            experimentId: exp.id,
            userId,
            variantKey: chosen.key,
          },
          update: {},
        });
      }

      const matched = variants.find((v) => v.key === assignment!.variantKey) || variants[0];
      result.push({
        experimentId: exp.id,
        slug: exp.slug,
        name: exp.name,
        surface: exp.surface,
        variantKey: matched.key,
        variantConfig: matched.config || {},
      });
    }

    return result;
  }

  /**
   * Real backend-computed Analytics, Conversion Funnel, Retention, and A/B Experiment Performance.
   */
  public static async getAdminAnalyticsSummary() {
    const [
      eventCounts,
      completedOrders,
      failedOrders,
      refundedOrders,
      experiments,
      assignments,
      openComplaintsCount,
      totalComplaintsCount,
    ] = await Promise.all([
      prisma.analyticsEvent.groupBy({
        by: ['eventName'],
        _count: { id: true },
      }),
      prisma.workshopOrder.findMany({
        where: { status: 'COMPLETED' },
        select: { userId: true, productId: true, priceStars: true, abExperimentId: true, abVariantKey: true, createdAt: true },
      }),
      prisma.workshopOrder.count({ where: { status: 'FAILED' } }),
      prisma.workshopOrder.findMany({
        where: { status: 'REFUNDED' },
        select: { userId: true, productId: true, priceStars: true, abExperimentId: true, abVariantKey: true },
      }),
      prisma.abExperiment.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.abAssignment.groupBy({
        by: ['experimentId', 'variantKey'],
        _count: { id: true },
      }),
      prisma.supportComplaint.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      prisma.supportComplaint.count(),
    ]);

    const eventMap: Record<string, number> = {};
    for (const row of eventCounts) {
      eventMap[row.eventName] = row._count.id;
    }

    // First-time vs Repeat Purchasers across Stars orders + crypto deposits
    const buyerOrderCounts = new Map<string, number>();
    for (const o of completedOrders) {
      buyerOrderCounts.set(o.userId, (buyerOrderCounts.get(o.userId) || 0) + 1);
    }

    let firstTimePurchasers = 0;
    let repeatPurchasers = 0;
    for (const count of buyerOrderCounts.values()) {
      if (count === 1) firstTimePurchasers++;
      else if (count > 1) repeatPurchasers++;
    }

    // Deposit conversion funnel (real records)
    const [totalUsers, depositVisitors, depositDepositors] = await Promise.all([
      prisma.user.count(),
      prisma.deposit.groupBy({ by: ['userId'], _count: { id: true } }),
      prisma.deposit.groupBy({
        by: ['userId'],
        where: { status: { in: ['CREDITED', 'COMPLETED', 'CONFIRMED', 'SUCCESS', 'VERIFIED'] } },
        _count: { id: true },
      }),
    ]);

    const experimentPerformance = await Promise.all(
      experiments.map(async (exp) => {
        let variants: ExperimentVariantConfig[] = [];
        try {
          variants = JSON.parse(exp.variantsJson);
        } catch {}

        const variantMetrics = variants.map((v) => {
          const assignedCount =
            assignments.find((a) => a.experimentId === exp.id && a.variantKey === v.key)?._count.id || 0;
          const variantOrders = completedOrders.filter(
            (o) => o.abExperimentId === exp.id && o.abVariantKey === v.key
          );
          const variantRefunds = refundedOrders.filter(
            (o) => o.abExperimentId === exp.id && o.abVariantKey === v.key
          );
          const starsNet =
            variantOrders.reduce((s, o) => s + o.priceStars, 0) -
            variantRefunds.reduce((s, o) => s + o.priceStars, 0);

          return {
            key: v.key,
            label: v.label,
            assignedUsers: assignedCount,
            completedPurchases: variantOrders.length,
            refunds: variantRefunds.length,
            conversionPct: assignedCount > 0 ? Number(((variantOrders.length / assignedCount) * 100).toFixed(2)) : 0,
            refundRatePct:
              variantOrders.length + variantRefunds.length > 0
                ? Number(((variantRefunds.length / (variantOrders.length + variantRefunds.length)) * 100).toFixed(2))
                : 0,
            netStarsRevenue: Math.max(0, starsNet),
          };
        });

        return {
          id: exp.id,
          slug: exp.slug,
          name: exp.name,
          surface: exp.surface,
          isActive: exp.isActive,
          variants: variantMetrics,
        };
      })
    );

    return {
      events: eventMap,
      workshopFunnel: {
        workshopOpened: eventMap['WORKSHOP_OPENED'] || 0,
        productViewed: eventMap['PRODUCT_VIEWED'] || 0,
        productDetailsOpened: eventMap['PRODUCT_DETAILS_OPENED'] || 0,
        checkoutInitiated: eventMap['CHECKOUT_INITIATED'] || 0,
        paymentCompleted: completedOrders.length,
        paymentFailed: failedOrders,
        refunded: refundedOrders.length,
        firstTimePurchasers,
        repeatPurchasers,
      },
      depositFunnel: {
        totalRegisteredUsers: totalUsers,
        depositPageVisitedEvents: eventMap['DEPOSIT_PAGE_VISITED'] || 0,
        walletOpenedEvents: eventMap['WALLET_OPENED'] || 0,
        uniqueIntentCreators: depositVisitors.length,
        uniqueVerifiedDepositors: depositDepositors.length,
        depositConversionPct:
          totalUsers > 0 ? Number(((depositDepositors.length / totalUsers) * 100).toFixed(2)) : 0,
      },
      complaints: {
        openCount: openComplaintsCount,
        totalCount: totalComplaintsCount,
      },
      experiments: experimentPerformance,
    };
  }
}
