import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { AuthenticatedRequest } from '../../middleware/auth.js';
import { AuthenticatedAdminRequest, recordAuditLog } from '../../middleware/adminAuth.js';
import { sendSuccess, sendError } from '../../utils/apiResponse.js';
import { WorkshopService } from './workshopService.js';
import {
  ALLOWED_ANALYTICS_EVENTS,
  TrackedAnalyticsEvent,
  WorkshopAnalyticsService,
} from './analyticsService.js';
import { TrustService } from '../trust/trustService.js';

const createOrderSchema = z.object({
  productId: z.string().trim().min(1),
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
  abExperimentId: z.string().trim().optional(),
  abVariantKey: z.string().trim().optional(),
});

const clientStatusSchema = z.object({
  status: z.enum(['paid', 'cancelled', 'failed', 'pending']),
});

const equipCosmeticSchema = z.object({
  equipped: z.boolean(),
});

const analyticsTrackSchema = z.object({
  eventName: z.enum(ALLOWED_ANALYTICS_EVENTS),
  sessionId: z.string().max(120).optional(),
  productId: z.string().max(120).optional(),
  experimentId: z.string().max(120).optional(),
  variantKey: z.string().max(120).optional(),
  metadata: z.record(z.unknown()).optional(),
});

const supportTicketSchema = z.object({
  category: z.enum(['DEPOSIT', 'STARS_PAYMENT', 'MEMBERSHIP', 'WITHDRAWAL', 'GENERAL']),
  orderId: z.string().max(120).optional(),
  depositId: z.string().max(120).optional(),
  subject: z.string().trim().min(3).max(140),
  message: z.string().trim().min(5).max(2000),
});

const adminProductSchema = z.object({
  id: z.string().optional(),
  slug: z.string().optional(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5).max(2000),
  imageUrl: z.string().trim().min(1).max(200_000), // Supports path, HTTPS URL, or uploaded data-URI image
  category: z.enum(['GOLDEN_BISCUITS', 'ROYAL_TREASURES', 'KING_TOM_UPGRADES', 'ROYAL_MEMBERSHIP']),
  productType: z.enum([
    'CONSUMABLE',
    'PERMANENT_COSMETIC',
    'PERMANENT_UPGRADE',
    'PROGRESSION_ACCESS',
    'MONTHLY_MEMBERSHIP',
  ]),
  priceStars: z.coerce.number().int().min(1).max(100_000),
  benefits: z.array(z.string().trim().min(1)).min(1),
  rewardPoops: z.coerce.number().int().min(0).optional(),
  miningBoostPerHour: z.coerce.number().int().min(0).optional(),
  cosmeticKey: z.string().trim().nullable().optional(),
  membershipDurationDays: z.coerce.number().int().min(1).max(365).nullable().optional(),
  membershipTier: z.enum(['BRONZE', 'SILVER', 'GOLD', 'DIAMOND']).nullable().optional(),
  purchaseLimitPerUser: z.coerce.number().int().min(0).optional(),
  stockLimit: z.coerce.number().int().min(0).optional(),
  minLevelRequired: z.coerce.number().int().min(1).optional(),
  expiresAt: z.string().nullable().optional(),
  sortOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
});

const adminRefundSchema = z.object({
  reason: z.string().trim().min(3).max(300),
});

const adminUpdateComplaintSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']),
  adminResponse: z.string().trim().max(1000).optional(),
});

const adminToggleExperimentSchema = z.object({
  isActive: z.boolean(),
});

export class WorkshopController {
  public static async getOverview(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    try {
      const overview = await WorkshopService.getWorkshopOverview(userId);
      sendSuccess(res, overview);
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Failed to load workshop', 500, 'WORKSHOP_ERROR');
    }
  }

  public static async createOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid checkout payload', 422, 'VALIDATION_ERROR', parsed.error.format());
      return;
    }

    try {
      const order = await WorkshopService.createStarsCheckoutOrder({
        userId,
        ...parsed.data,
      });

      sendSuccess(res, {
        orderId: order.id,
        productId: order.productId,
        productName: order.product.name,
        priceStars: order.priceStars,
        paymentCurrency: order.paymentCurrency,
        status: order.status,
        invoiceUrl: order.invoiceUrl,
        invoicePayload: order.invoicePayload,
      });
    } catch (err: unknown) {
      sendError(
        res,
        err instanceof Error ? err.message : 'Unable to start Stars checkout',
        400,
        'WORKSHOP_CHECKOUT_ERROR'
      );
    }
  }

  public static async getOrderStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    try {
      const order = await prisma.workshopOrder.findUnique({
        where: { id: req.params.id },
        include: { product: { select: { name: true, imageUrl: true, category: true } } },
      });

      if (!order || order.userId !== userId) {
        sendError(res, 'Order not found', 404, 'NOT_FOUND');
        return;
      }

      sendSuccess(res, {
        id: order.id,
        productId: order.productId,
        productName: order.product.name,
        status: order.status,
        priceStars: order.priceStars,
        paymentCurrency: order.paymentCurrency,
        telegramPaymentChargeId: order.telegramPaymentChargeId,
        failureReason: order.failureReason,
        refundReason: order.refundReason,
        fulfilledAt: order.fulfilledAt ? order.fulfilledAt.toISOString() : null,
        refundedAt: order.refundedAt ? order.refundedAt.toISOString() : null,
        receipt: order.receiptJson ? JSON.parse(order.receiptJson) : null,
      });
    } catch {
      sendError(res, 'Failed to fetch order status', 500, 'ORDER_STATUS_ERROR');
    }
  }

  public static async recordClientInvoiceStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = clientStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid invoice status', 422, 'VALIDATION_ERROR');
      return;
    }

    try {
      const updated = await WorkshopService.recordClientInvoiceStatus({
        userId,
        orderId: req.params.id,
        invoiceStatus: parsed.data.status,
      });
      sendSuccess(res, { id: updated.id, status: updated.status, failureReason: updated.failureReason });
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Failed to update order hint', 400, 'ORDER_UPDATE_ERROR');
    }
  }

  public static async cancelMembership(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    try {
      const updated = await WorkshopService.cancelUserMembership(userId);
      sendSuccess(res, {
        status: updated.status,
        cancelledAt: updated.cancelledAt?.toISOString(),
        message: 'Royal Membership auto-renewal has been cancelled.',
      });
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Cancellation failed', 400, 'MEMBERSHIP_CANCEL_FAILED');
    }
  }

  public static async equipCosmetic(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = equipCosmeticSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid cosmetic toggle', 422, 'VALIDATION_ERROR');
      return;
    }

    try {
      const own = await WorkshopService.equipCosmetic(userId, req.params.productId, parsed.data.equipped);
      sendSuccess(res, { productId: own.productId, isEquipped: own.isEquipped });
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Failed to update cosmetic', 400, 'COSMETIC_ERROR');
    }
  }

  public static async claimMemberDailyPerk(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    try {
      const resData = await WorkshopService.claimMemberDailyPerk(userId);
      sendSuccess(res, {
        ...resData,
        message: `Claimed +${resData.bonusPoops} TomCoins Royal Guild Member daily bonus!`,
      });
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Unable to claim member perk', 400, 'MEMBER_PERK_ERROR');
    }
  }

  public static async trackAnalyticsEvent(req: Request, res: Response): Promise<void> {
    const authReq = req as AuthenticatedRequest;
    const parsed = analyticsTrackSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid telemetry event', 422, 'VALIDATION_ERROR');
      return;
    }

    try {
      await WorkshopAnalyticsService.trackEvent({
        eventName: parsed.data.eventName as TrackedAnalyticsEvent,
        userId: authReq.user?.userId ?? null,
        sessionId: parsed.data.sessionId,
        productId: parsed.data.productId,
        experimentId: parsed.data.experimentId,
        variantKey: parsed.data.variantKey,
        metadata: parsed.data.metadata,
      });
      sendSuccess(res, { tracked: true });
    } catch {
      sendSuccess(res, { tracked: false });
    }
  }

  // === TRUST & TRANSPARENCY CENTER ===

  public static async getTrustOverview(req: Request, res: Response): Promise<void> {
    const authReq = req as AuthenticatedRequest;
    try {
      const data = await TrustService.getTrustOverview(authReq.user?.userId);
      sendSuccess(res, data);
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Failed to fetch Trust Center', 500, 'TRUST_ERROR');
    }
  }

  public static async verifyPublicPayout(req: Request, res: Response): Promise<void> {
    const q = (req.query.q as string) || '';
    try {
      const result = await TrustService.verifyPublicPayout(q);
      sendSuccess(res, result);
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Verification lookup failed', 400, 'TRUST_VERIFY_ERROR');
    }
  }

  public static async submitSupportTicket(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = supportTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Please enter a valid subject and message', 422, 'VALIDATION_ERROR', parsed.error.format());
      return;
    }

    try {
      const ticket = await TrustService.submitSupportTicket({
        userId,
        ...parsed.data,
      });
      sendSuccess(res, {
        id: ticket.id,
        status: ticket.status,
        message: 'Support ticket submitted! Our team will review your request promptly.',
      });
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Failed to submit ticket', 400, 'SUPPORT_TICKET_ERROR');
    }
  }

  // === ADMIN WORKSHOP & TRUST ANALYTICS ===

  public static async getAdminOverview(_req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    try {
      const [workshop, trustAnalytics] = await Promise.all([
        WorkshopService.getAdminWorkshopOverview(),
        TrustService.getAdminTrustAnalytics(),
      ]);
      sendSuccess(res, { workshop, trust: trustAnalytics });
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Failed to load admin workshop data', 500, 'ADMIN_WORKSHOP_ERROR');
    }
  }

  public static async upsertAdminProduct(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = adminProductSchema.safeParse({
      ...req.body,
      ...(req.params.id ? { id: req.params.id } : {}),
    });
    if (!parsed.success) {
      sendError(res, 'Invalid workshop product configuration', 422, 'VALIDATION_ERROR', parsed.error.format());
      return;
    }

    try {
      const product = await WorkshopService.upsertAdminProduct(parsed.data);

      await recordAuditLog({
        adminId,
        action: parsed.data.id ? 'WORKSHOP_PRODUCT_UPDATED' : 'WORKSHOP_PRODUCT_CREATED',
        targetEntity: 'WorkshopProduct',
        targetId: product.id,
        newValue: { name: product.name, priceStars: product.priceStars, isActive: product.isActive },
        req,
      });

      sendSuccess(res, {
        product: { ...product, rewardPoops: Number(product.rewardPoops) },
        message: `${product.name} saved successfully.`,
      });
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Failed to save product', 400, 'PRODUCT_SAVE_ERROR');
    }
  }

  public static async refundAdminOrder(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = adminRefundSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Refund reason (at least 3 characters) is required', 422, 'VALIDATION_ERROR');
      return;
    }

    try {
      const updated = await WorkshopService.refundStarsOrder({
        orderId: req.params.id,
        reason: parsed.data.reason,
        adminEmail: req.admin?.email || adminId,
      });

      await recordAuditLog({
        adminId,
        action: 'WORKSHOP_STARS_REFUNDED',
        targetEntity: 'WorkshopOrder',
        targetId: updated.id,
        newValue: { status: 'REFUNDED', priceStars: updated.priceStars, reason: parsed.data.reason },
        req,
      });

      sendSuccess(res, {
        id: updated.id,
        status: updated.status,
        message: `Refunded ${updated.priceStars} Telegram Stars successfully.`,
      });
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Refund failed', 400, 'REFUND_FAILED');
    }
  }

  public static async updateAdminComplaint(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = adminUpdateComplaintSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid ticket update', 422, 'VALIDATION_ERROR');
      return;
    }

    try {
      const updated = await prisma.supportComplaint.update({
        where: { id: req.params.id },
        data: {
          status: parsed.data.status,
          ...(parsed.data.adminResponse !== undefined ? { adminResponse: parsed.data.adminResponse } : {}),
        },
      });

      await recordAuditLog({
        adminId,
        action: 'SUPPORT_COMPLAINT_UPDATED',
        targetEntity: 'SupportComplaint',
        targetId: updated.id,
        newValue: { status: updated.status },
        req,
      });

      sendSuccess(res, { complaint: updated, message: 'Support complaint updated.' });
    } catch (err: unknown) {
      sendError(res, err instanceof Error ? err.message : 'Failed to update complaint', 400, 'COMPLAINT_UPDATE_FAILED');
    }
  }

  public static async toggleAdminExperiment(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = adminToggleExperimentSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid experiment status', 422, 'VALIDATION_ERROR');
      return;
    }

    try {
      const exp = await prisma.abExperiment.update({
        where: { id: req.params.id },
        data: { isActive: parsed.data.isActive },
      });

      await recordAuditLog({
        adminId,
        action: 'AB_EXPERIMENT_TOGGLED',
        targetEntity: 'AbExperiment',
        targetId: exp.id,
        newValue: { isActive: exp.isActive },
        req,
      });

      sendSuccess(res, { experiment: exp });
    } catch {
      sendError(res, 'Failed to update A/B experiment', 400, 'EXPERIMENT_ERROR');
    }
  }
}
