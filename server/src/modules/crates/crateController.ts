import { Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../middleware/auth.js';
import { AuthenticatedAdminRequest, recordAuditLog } from '../../middleware/adminAuth.js';
import { sendSuccess, sendError } from '../../utils/apiResponse.js';
import { CrateService } from './crateService.js';

const openCrateSchema = z.object({
  crateTypeId: z.string().trim().min(2).max(64),
  idempotencyKey: z.string().trim().min(6).max(128).optional(),
});

const createPurchaseIntentSchema = z.object({
  crateTypeId: z.string().trim().min(2).max(64),
  currency: z.string().trim().min(2).max(32),
  network: z.string().trim().min(2).max(32),
});

const verifyPurchaseSchema = z.object({
  txHash: z.string().trim().min(6).max(200).optional(),
});

const requestMuskWithdrawalSchema = z.object({
  amountMusk: z.number().min(1, 'Minimum Musk Coin withdrawal is 1.00 MUSK').max(1000),
  network: z.string().trim().min(2).max(32),
  walletAddress: z.string().trim().min(10, 'Valid receiving wallet address is required').max(160),
  idempotencyKey: z.string().trim().min(6).max(128).optional(),
});

const adminUpdateCrateSchema = z.object({
  isActive: z.boolean().optional(),
  priceUsdt: z.coerce.number().finite().min(0).optional(),
  dailyResetHours: z.coerce.number().int().min(0).optional(),
  requiredAdsCount: z.coerce.number().int().min(0).optional(),
  requiredReferrals: z.coerce.number().int().min(0).optional(),
  rewardPools: z
    .array(
      z.object({
        id: z.string().optional(),
        rewardKey: z.string().min(1),
        label: z.string().min(1).max(120),
        amountPoops: z.coerce.number().finite().min(0),
        amountMusk: z.coerce.number().finite().min(0),
        probabilityPct: z.coerce.number().finite().min(0),
        isActive: z.boolean().optional(),
      })
    )
    .optional(),
});

const adminUpdateEconomicSchema = z.object({
  reserveUsdt: z.number().min(0).max(10_000_000).optional(),
  isGuaranteedRedemption: z.boolean().optional(),
});

const adminReviewWithdrawalSchema = z.object({
  action: z.enum(['APPROVE', 'PROCESSING', 'COMPLETE', 'REJECT']),
  txHash: z.string().trim().optional(),
  rejectionReason: z.string().trim().optional(),
});

export class CrateController {
  /**
   * GET /api/v1/crates/overview
   */
  public static async getOverview(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    try {
      const overview = await CrateService.getCratesOverview(userId);
      sendSuccess(res, overview);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load crates overview';
      sendError(res, msg, 500, 'CRATES_OVERVIEW_ERROR');
    }
  }

  /**
   * POST /api/v1/crates/open
   */
  public static async openCrate(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = openCrateSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid crate opening payload', 422, 'VALIDATION_ERROR', parsed.error.format());
      return;
    }

    try {
      const result = await CrateService.openCrate({
        userId,
        crateTypeId: parsed.data.crateTypeId,
        idempotencyKey: parsed.data.idempotencyKey,
      });
      sendSuccess(res, result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to open crate';
      sendError(res, msg, 400, 'CRATE_OPEN_FAILED');
    }
  }

  /**
   * POST /api/v1/crates/purchase/intent
   */
  public static async createPurchaseIntent(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = createPurchaseIntentSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid purchase parameters', 422, 'VALIDATION_ERROR', parsed.error.format());
      return;
    }

    try {
      const intent = await CrateService.createPurchaseIntent({
        userId,
        crateTypeId: parsed.data.crateTypeId,
        currency: parsed.data.currency,
        network: parsed.data.network,
      });
      sendSuccess(res, intent, 201);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to initiate crate purchase';
      sendError(res, msg, 400, 'CRATE_PURCHASE_INIT_FAILED');
    }
  }

  /**
   * POST /api/v1/crates/purchase/:purchaseId/verify
   */
  public static async verifyPurchasePayment(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = verifyPurchaseSchema.safeParse(req.body || {});
    if (!parsed.success) {
      sendError(res, 'Invalid verification parameters', 422, 'VALIDATION_ERROR', parsed.error.format());
      return;
    }

    try {
      const result = await CrateService.verifyPurchasePayment({
        userId,
        purchaseId: req.params.purchaseId,
        txHash: parsed.data.txHash,
      });
      sendSuccess(res, result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Payment verification failed';
      sendError(res, msg, 400, 'CRATE_PURCHASE_VERIFY_FAILED');
    }
  }

  /**
   * POST /api/v1/crates/musk/withdraw
   */
  public static async requestMuskWithdrawal(req: AuthenticatedRequest, res: Response): Promise<void> {
    const userId = req.user?.userId;
    if (!userId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = requestMuskWithdrawalSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid Musk Coin withdrawal payload', 422, 'VALIDATION_ERROR', parsed.error.format());
      return;
    }

    try {
      const withdrawal = await CrateService.requestMuskWithdrawal({
        userId,
        amountMusk: parsed.data.amountMusk,
        network: parsed.data.network,
        walletAddress: parsed.data.walletAddress,
        idempotencyKey: parsed.data.idempotencyKey,
      });

      sendSuccess(res, {
        id: withdrawal.id,
        amountMusk: Number(withdrawal.amountMusk),
        referenceUsd: Number(withdrawal.referenceUsd),
        feeUsdt: Number(withdrawal.feeUsdt),
        network: withdrawal.network,
        walletAddress: withdrawal.walletAddress,
        status: withdrawal.status,
        transactionRef: withdrawal.transactionRef,
        createdAt: withdrawal.createdAt.toISOString(),
        message: 'Musk Coin withdrawal request submitted (0.00 USDT fee). Pending administrative approval.',
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Musk Coin withdrawal request failed';
      sendError(res, msg, 400, 'MUSK_WITHDRAWAL_FAILED');
    }
  }

  // === Admin Handlers ===

  public static async getAdminOverview(_req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    try {
      const data = await CrateService.getAdminCratesOverview();
      sendSuccess(res, data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load admin crates overview';
      sendError(res, msg, 500, 'ADMIN_CRATES_ERROR');
    }
  }

  public static async updateAdminCrateConfig(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = adminUpdateCrateSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid crate configuration', 422, 'VALIDATION_ERROR', parsed.error.format());
      return;
    }

    try {
      const updated = await CrateService.updateAdminCrateConfig(
        req.params.crateTypeId,
        parsed.data,
        adminId
      );

      await recordAuditLog({
        adminId,
        action: 'CRATE_CONFIG_UPDATED',
        targetEntity: 'CrateType',
        targetId: req.params.crateTypeId,
        newValue: parsed.data,
        req,
      });

      sendSuccess(res, { crate: updated, message: `Updated ${updated.name} configuration successfully.` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update crate configuration';
      sendError(res, msg, 400, 'CRATE_CONFIG_UPDATE_FAILED');
    }
  }

  public static async updateAdminEconomics(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = adminUpdateEconomicSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid economic configuration', 422, 'VALIDATION_ERROR', parsed.error.format());
      return;
    }

    try {
      const next = await CrateService.updateEconomicSettings(parsed.data);

      await recordAuditLog({
        adminId,
        action: 'CRATE_ECONOMICS_UPDATED',
        targetEntity: 'SystemSetting',
        targetId: 'crate_economic_settings',
        newValue: next,
        req,
      });

      sendSuccess(res, { settings: next, message: 'Prize reserve & sustainability settings updated.' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update economic settings';
      sendError(res, msg, 400, 'CRATE_ECONOMICS_UPDATE_FAILED');
    }
  }

  public static async reviewAdminMuskWithdrawal(req: AuthenticatedAdminRequest, res: Response): Promise<void> {
    const adminId = req.admin?.adminId;
    if (!adminId) {
      sendError(res, 'Unauthorized', 401, 'UNAUTHORIZED');
      return;
    }

    const parsed = adminReviewWithdrawalSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 'Invalid withdrawal review action', 422, 'VALIDATION_ERROR', parsed.error.format());
      return;
    }

    try {
      const updated = await CrateService.reviewMuskWithdrawal({
        withdrawalId: req.params.id,
        action: parsed.data.action,
        adminEmail: req.admin?.email || adminId,
        txHash: parsed.data.txHash,
        rejectionReason: parsed.data.rejectionReason,
      });

      await recordAuditLog({
        adminId,
        action: `MUSK_WITHDRAWAL_${parsed.data.action}`,
        targetEntity: 'MuskCoinWithdrawal',
        targetId: req.params.id,
        newValue: {
          status: updated.status,
          txHash: updated.txHash,
          rejectionReason: updated.rejectionReason,
        },
        req,
      });

      sendSuccess(res, {
        id: updated.id,
        status: updated.status,
        txHash: updated.txHash,
        message: `Musk Coin withdrawal marked as ${updated.status}.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Withdrawal review failed';
      sendError(res, msg, 400, 'MUSK_WITHDRAWAL_REVIEW_FAILED');
    }
  }
}
